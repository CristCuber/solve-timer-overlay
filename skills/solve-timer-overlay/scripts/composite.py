"""Lay the Remotion graphics over the untouched competition footage, join the segments and append the end screen.

    uv run --with av --with numpy --with opencv-python-headless python composite.py <project_dir> <output.mp4>
    ... composite.py <project_dir> --still 12.5 --still 40   # preview frames (JPEG), no encode

<project_dir> is the folder made by setup.sh: src/edit.json describes the cut, out/overlay/*.png are the
graphics rendered by `npx remotion render ... Overlay out/overlay --sequence --image-format=png`.
Media paths in edit.json are relative to the project's parent folder (the user's video folder).

No colour grading. Pixels without graphics keep their decoded values exactly:
- If any segment is HLG (iPhone HDR), the output is HEVC 10-bit HLG/BT.2020. SDR material (graphics, an SDR
  end screen, SDR segments) is placed into HLG at 75 % signal for SDR white (ITU-R BT.2408).
- Otherwise the output is HEVC 10-bit BT.709 SDR and 8-bit footage is carried over losslessly (value << 2).
PQ (HDR10) sources are refused: they need a different conversion than the one written here.
"""
import argparse
import collections
import json
import os
import subprocess
import sys
from fractions import Fraction

import av
import cv2
import numpy as np

OVL_FPS = 60  # Remotion composition fps (timeline.ts)
TB = Fraction(1, 60000)

# ---------------- colour maths ----------------
M709_2020 = np.array([[0.6274, 0.3293, 0.0433], [0.0691, 0.9195, 0.0114], [0.0164, 0.0880, 0.8956]], np.float32)
HA, HB, HC = 0.17883277, 0.28466892, 0.55991073
SDR_WHITE = 0.2650  # scene light that HLG encodes at 75 % (BT.2408 reference white)
K = {'2020': (0.2627, 0.0593), '709': (0.2126, 0.0722), '601': (0.299, 0.114)}


def hlg_oetf(e):
    e = np.clip(e, 0, 1)
    return np.where(e <= 1 / 12, np.sqrt(3 * e), HA * np.log(np.maximum(12 * e - HB, 1e-6)) + HC)


def sdr_to_hlg(rgb):
    """Gamma-encoded BT.709 R'G'B' (0..1) -> HLG BT.2020 R'G'B' (0..1)."""
    lin = np.power(np.clip(rgb, 0, 1), 2.4) @ M709_2020.T
    return hlg_oetf(lin * SDR_WHITE).astype(np.float32)


def rgb_to_ycc(rgb, m):
    kr, kb = K[m]
    y = kr * rgb[..., 0] + (1 - kr - kb) * rgb[..., 1] + kb * rgb[..., 2]
    return y, (rgb[..., 2] - y) / (2 * (1 - kb)), (rgb[..., 0] - y) / (2 * (1 - kr))


def ycc_to_rgb(y, cb, cr, m):
    kr, kb = K[m]
    r = y + 2 * (1 - kr) * cr
    b = y + 2 * (1 - kb) * cb
    return np.stack([r, (y - kr * r - kb * b) / (1 - kr - kb), b], -1)


class Space:
    """Output signal space: 'hlg' (BT.2020 HLG) or 'sdr' (BT.709)."""

    def __init__(self, mode, w, h):
        self.mode, self.w, self.h = mode, w, h
        self.m = '2020' if mode == 'hlg' else '709'

    def from_sdr(self, rgb):  # SDR R'G'B' -> output R'G'B'
        return sdr_to_hlg(rgb) if self.mode == 'hlg' else rgb.astype(np.float32)

    def half(self, a):
        return cv2.resize(a, (self.w // 2, self.h // 2), interpolation=cv2.INTER_AREA)

    def full(self, a):
        return cv2.resize(a, (self.w, self.h), interpolation=cv2.INTER_LINEAR)

    def to_planes(self, rgb):
        y, cb, cr = rgb_to_ycc(rgb, self.m)
        q = lambda a, lo, hi: np.clip(np.rint(a), lo, hi).astype(np.uint16)
        return q(64 + 876 * y, 64, 940), q(512 + 896 * self.half(cb), 64, 960), q(512 + 896 * self.half(cr), 64, 960)

    def to_rgb(self, y, u, v):
        yy = (y.astype(np.float32) - 64) / 876
        return ycc_to_rgb(yy, self.full((u.astype(np.float32) - 512) / 896), self.full((v.astype(np.float32) - 512) / 896), self.m)


# ---------------- frame IO ----------------
def raw_planes(f):
    """Planes of a yuv420p / yuv420p10le frame as arrays (no conversion)."""
    dt = np.uint16 if f.format.name.endswith('10le') else np.uint8
    sz = [(f.width, f.height), (f.width // 2, f.height // 2), (f.width // 2, f.height // 2)]
    out = []
    for p, (w, h) in zip(f.planes, sz):
        out.append(np.frombuffer(p, dt).reshape(h, p.line_size // dt().itemsize)[:, :w].copy())
    return out


def describe(path):
    c = av.open(path)
    v = c.streams.video[0]
    f = next(c.decode(video=0))
    trc = (v.codec_context.color_trc if hasattr(v.codec_context, 'color_trc') else None)
    info = {'w': f.width, 'h': f.height, 'fmt': f.format.name, 'range': int(f.color_range), 'cs': int(f.colorspace),
            'trc': trc, 'audio': bool(c.streams.audio)}
    c.close()
    # PyAV may not expose the transfer; ask ffprobe-compatible metadata through PyAV's stream metadata as fallback
    if info['trc'] is None:
        try:
            out = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=color_transfer',
                                  '-of', 'csv=p=0', path], capture_output=True, text=True).stdout.strip()
            info['trc'] = {'arib-std-b67': 18, 'smpte2084': 16}.get(out, 1)
        except FileNotFoundError:
            info['trc'] = 1
    return info


def kind(info):
    if info['trc'] == 18:
        return 'hlg'
    if info['trc'] == 16:
        sys.exit('PQ/HDR10 source found: this script only handles HLG and SDR. Convert the clip or extend sdr_to_hlg for PQ.')
    return 'sdr'


class Converter:
    """Turns decoded source frames into output-space 10-bit planes, exactly when possible."""

    def __init__(self, info, space):
        self.info, self.sp = info, space
        self.src_kind = kind(info)
        self.exact = info['w'] == space.w and info['h'] == space.h and (
            (self.src_kind == 'hlg' and space.mode == 'hlg') or (self.src_kind == 'sdr' and space.mode == 'sdr' and info['range'] != 2))
        # matrix of the source: 9 = bt2020nc, 1 = bt709, 5/6 = bt601, else guess by size
        cs = info['cs']
        self.m = '2020' if cs == 9 else '601' if cs in (5, 6) else '709'
        self.full_range = info['range'] == 2

    def planes(self, f):
        p = raw_planes(f)
        if self.exact:
            return p if p[0].dtype == np.uint16 else [x.astype(np.uint16) << 2 for x in p]
        return self.sp.to_planes(self.rgb(f, p))

    def rgb(self, f, p=None):
        """Source frame -> output-space R'G'B' float (used for conversions and the transition)."""
        p = p or raw_planes(f)
        scale = 4.0 if p[0].dtype == np.uint16 else 1.0
        y, u, v = (x.astype(np.float32) / scale for x in p)
        if self.full_range:
            y, u, v = y / 255, (u - 128) / 255, (v - 128) / 255
        else:
            y, u, v = (y - 16) / 219, (u - 128) / 224, (v - 128) / 224
        u = cv2.resize(u, (f.width, f.height), interpolation=cv2.INTER_LINEAR)
        v = cv2.resize(v, (f.width, f.height), interpolation=cv2.INTER_LINEAR)
        rgb = ycc_to_rgb(y, u, v, self.m)
        if (f.width, f.height) != (self.sp.w, self.sp.h):
            rgb = cv2.resize(rgb, (self.sp.w, self.sp.h), interpolation=cv2.INTER_AREA)
        return rgb if self.src_kind == self.sp.mode else self.sp.from_sdr(rgb)


def make_frame(planes, sp):
    f = av.VideoFrame(sp.w, sp.h, 'yuv420p10le')
    for p, a in zip(f.planes, planes):
        buf = np.zeros((a.shape[0], p.line_size // 2), np.uint16)
        buf[:, : a.shape[1]] = a
        p.update(buf.tobytes()[: p.buffer_size])
    return f


def composite(planes, png, sp):
    if png is None or not os.path.exists(png):
        return planes
    ov = cv2.imread(png, cv2.IMREAD_UNCHANGED)
    alpha = ov[..., 3].astype(np.float32) / 255
    if alpha.max() == 0:
        return planes
    oy, ocb, ocr = rgb_to_ycc(sp.from_sdr(ov[..., 2::-1].astype(np.float32) / 255), sp.m)
    y, u, v = planes
    ah = sp.half(alpha)
    q = lambda a, lo, hi: np.clip(np.rint(a), lo, hi).astype(np.uint16)
    ny = np.where(alpha > 0, q(alpha * (64 + 876 * oy) + (1 - alpha) * y, 64, 940), y)  # untouched pixels stay bit-exact
    nu = np.where(ah > 0, q(sp.half(alpha * (512 + 896 * ocb)) + (1 - ah) * u, 64, 960), u)
    nv = np.where(ah > 0, q(sp.half(alpha * (512 + 896 * ocr)) + (1 - ah) * v, 64, 960), v)
    return ny, nu, nv


def zoom_blur(img, scale, sigma, sp):
    m = cv2.getRotationMatrix2D((sp.w / 2, sp.h / 2), 0, scale)
    img = cv2.warpAffine(img, m, (sp.w, sp.h), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_REFLECT)
    return cv2.GaussianBlur(img, (0, 0), sigma) if sigma > 0.3 else img


def ease(x):
    return 4 * x ** 3 if x < 0.5 else 1 - (-2 * x + 2) ** 3 / 2


# ---------------- main ----------------
def load(project):
    edit = json.load(open(os.path.join(project, 'src/edit.json')))
    base = os.path.dirname(os.path.abspath(project.rstrip('/')))
    path = lambda p: p if os.path.isabs(p) else os.path.join(base, p)
    for s in edit['segments']:
        s['path'] = path(s['src'])
    edit['endscreen_path'] = path(edit['endscreen']) if edit.get('endscreen') else None
    return edit


def overlay_png(project, t):
    n = int(round(t * OVL_FPS))
    d = os.path.join(project, 'out/overlay')
    for name in (f'element-{n:04d}.png', f'element-{n:05d}.png', f'element-{n:03d}.png'):
        if os.path.exists(os.path.join(d, name)):
            return os.path.join(d, name)
    files = sorted(os.listdir(d)) if os.path.isdir(d) else []
    return os.path.join(d, files[min(n, len(files) - 1)]) if files else None


def frames_in(path, t0, t1):
    c = av.open(path)
    c.seek(max(0, int((t0 - 1) / c.streams.video[0].time_base)), stream=c.streams.video[0])
    for f in c.decode(video=0):
        if f.time is None or f.time < t0 - 1e-6:
            continue
        if f.time >= t1 - 1e-6:
            break
        yield f
    c.close()


def stills(project, edit, sp, convs, times):
    os.makedirs(os.path.join(project, 'out/stills'), exist_ok=True)
    off = 0.0
    segs = []
    for s in edit['segments']:
        segs.append((off, s))
        off += s['out'] - s['in']
    build = os.path.join(project, 'out/build')
    subprocess.run(['npx', 'remotion', 'bundle', 'src/index.ts', f'--out-dir={build}', '--log=error'], cwd=project, check=True,
                   stdout=subprocess.DEVNULL)
    for T in times:
        n = int(round(T * OVL_FPS))
        png = os.path.join(project, f'out/stills/ovl_{n}.png')
        subprocess.run(['npx', 'remotion', 'still', build, 'Overlay', os.path.abspath(png), f'--frame={n}', '--log=error'],
                       cwd=project, check=True, stdout=subprocess.DEVNULL)
        o, s = max((x for x in segs if x[0] <= T), key=lambda x: x[0])
        i = edit['segments'].index(s)
        f = next(frames_in(s['path'], s['in'] + T - o, s['out']))
        planes = composite(convs[i].planes(f), png, sp)
        rgb = sp.to_rgb(*planes)
        out = os.path.join(project, f'out/stills/still_{T:.2f}.jpg')
        # HLG signal shown as-is: looks flat on an SDR screen, which is expected
        cv2.imwrite(out, np.clip(rgb[..., ::-1] * 255, 0, 255).astype(np.uint8))
        print('still', out)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('project')
    ap.add_argument('output', nargs='?')
    ap.add_argument('--still', type=float, action='append', default=[])
    ap.add_argument('--crf', default='14')
    args = ap.parse_args()
    project = os.path.abspath(args.project)
    edit = load(project)
    w, h = edit.get('size', [1920, 1080])
    infos = [describe(s['path']) for s in edit['segments']]
    mode = 'hlg' if any(kind(i) == 'hlg' for i in infos) else 'sdr'
    sp = Space(mode, w, h)
    convs = [Converter(i, sp) for i in infos]
    print(f'output space: {mode}; segments exact copy: {[c.exact for c in convs]}', flush=True)
    n = len(edit['attempts'])
    for k, a in enumerate(edit['attempts']):  # cards need time on screen after the stop
        # single: result card; multi: no per-attempt cards, only the round toast 0.6 s after the last stop
        need = 4.0 if n == 1 else 3.5 if k == n - 1 else 1.5
        left = edit['segments'][a['segment']]['out'] - a['end']
        if left < need:
            what = 'its result card' if n == 1 else 'the round toast' if k == n - 1 else 'the SOLVED readout'
            print(f'WARNING attempt {k + 1}: only {left:.1f}s after the stop (want >= {need:.1f}s); '
                  f'{what} will be cut short', flush=True)
    if args.still:
        return stills(project, edit, sp, convs, args.still)
    if not args.output:
        sys.exit('give an output path or --still')

    xf = int(edit.get('xfade_frames', 45)) if edit['endscreen_path'] else 0
    tmp_v, tmp_a = os.path.join(project, 'out/_video.mp4'), os.path.join(project, 'out/_audio.m4a')
    out = av.open(tmp_v, 'w')
    st = out.add_stream('libx265', rate=60)
    st.width, st.height, st.pix_fmt = w, h, 'yuv420p10le'
    st.time_base = st.codec_context.time_base = TB
    vui = 'colorprim=bt2020:transfer=arib-std-b67:colormatrix=bt2020nc' if mode == 'hlg' else 'colorprim=bt709:transfer=bt709:colormatrix=bt709'
    st.options = {'crf': args.crf, 'preset': 'fast', 'x265-params': f'{vui}:range=limited:log-level=error'}
    last_pts = [-1]

    def emit(planes, t):
        f = make_frame(planes, sp)
        pts = max(int(round(t / TB)), last_pts[0] + 1)
        last_pts[0] = pts
        f.pts, f.time_base = pts, TB
        for pkt in st.encode(f):
            out.mux(pkt)

    # main body: segments back to back (hard cuts); keep the last xf frames for the transition
    tail = collections.deque()
    off = 0.0
    n = 0
    for i, s in enumerate(edit['segments']):
        last = i == len(edit['segments']) - 1
        for f in frames_in(s['path'], s['in'], s['out']):
            t = off + f.time - s['in']
            planes = composite(convs[i].planes(f), overlay_png(project, t), sp)
            if last and xf:
                tail.append((planes, t))
                if len(tail) > xf:
                    emit(*tail.popleft())
            else:
                emit(planes, t)
            n += 1
            if n % 300 == 0:
                print(f'frame {n}  t={t:.1f}s', flush=True)
        off += s['out'] - s['in']
    main_end = off

    total = main_end
    if edit['endscreen_path']:
        ec = av.open(edit['endscreen_path'])
        e_info = describe(edit['endscreen_path'])
        econv = Converter(e_info, sp)
        efps = float(ec.streams.video[0].average_rate or 60)
        x0 = tail[0][1] if tail else main_end
        frames = ec.decode(video=0)
        for k, (planes, t) in enumerate(tail):  # blur-dissolve with a gentle zoom
            p = ease(k / len(tail))
            a = zoom_blur(sp.to_rgb(*planes), 1 + 0.08 * p, 18 * p, sp)
            b = zoom_blur(econv.rgb(next(frames)), 1.08 - 0.08 * p, 18 * (1 - p), sp)
            emit(sp.to_planes(p * b + (1 - p) ** 2 * a), t)
        t = (last_pts[0] * TB) + 1 / efps
        t = float(t)
        for f in frames:
            emit(econv.planes(f), t)
            t += 1 / efps
        total = t
        tail_start = x0
    else:
        tail_start = main_end
    for pkt in st.encode():
        out.mux(pkt)
    out.close()

    # audio: segments joined with 15 ms fades at the cuts, faded out across the transition,
    # end-screen audio (if any) from the transition start
    sr = 48000
    res = lambda: av.AudioResampler(format='fltp', layout='stereo', rate=sr)

    def read_audio(path, t0, t1):
        c = av.open(path)
        if not c.streams.audio:
            return np.zeros((2, int(round((t1 - t0) * sr))), np.float32)
        r = res()
        chunks = []
        for fr in c.decode(audio=0):
            for o in r.resample(fr):
                chunks.append(o.to_ndarray())
        for o in r.resample(None):
            chunks.append(o.to_ndarray())
        a = np.concatenate(chunks, 1).astype(np.float32)
        s0, s1 = int(round(t0 * sr)), int(round(t1 * sr))
        a = a[:, s0:s1]
        return np.pad(a, ((0, 0), (0, max(0, s1 - s0 - a.shape[1]))))

    parts = []
    for s in edit['segments']:
        a = read_audio(s['path'], s['in'], s['out'])
        r = min(int(0.015 * sr), a.shape[1] // 2)
        if r:
            ramp = np.linspace(0, 1, r, dtype=np.float32)
            a[:, :r] *= ramp
            a[:, -r:] *= ramp[::-1]
        parts.append(a)
    a = np.concatenate(parts, 1)
    tt = np.arange(a.shape[1]) / sr
    x1 = tail_start + xf / 60
    a *= np.clip((x1 - tt) / max(x1 - (tail_start - 0.5), 1e-3), 0, 1).astype(np.float32)
    n_total = int(round(total * sr))
    a = np.pad(a[:, :n_total], ((0, 0), (0, max(0, n_total - a.shape[1]))))
    if edit['endscreen_path'] and describe(edit['endscreen_path'])['audio']:
        e = read_audio(edit['endscreen_path'], 0, total - tail_start)
        s0 = int(round(tail_start * sr))
        seg = a[:, s0:s0 + e.shape[1]]
        seg += e[:, : seg.shape[1]]
    ao = av.open(tmp_a, 'w')
    ast = ao.add_stream('aac', rate=sr)
    ast.layout, ast.bit_rate = 'stereo', 320000
    for s0 in range(0, a.shape[1], 1024):
        fr = av.AudioFrame.from_ndarray(np.ascontiguousarray(a[:, s0:s0 + 1024], dtype=np.float32), format='fltp', layout='stereo')
        fr.sample_rate, fr.pts = sr, s0
        for pkt in ast.encode(fr):
            ao.mux(pkt)
    for pkt in ast.encode():
        ao.mux(pkt)
    ao.close()

    tags = ['-color_primaries', 'bt2020', '-color_trc', 'arib-std-b67', '-colorspace', 'bt2020nc'] if mode == 'hlg' else \
        ['-color_primaries', 'bt709', '-color_trc', 'bt709', '-colorspace', 'bt709']
    subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', tmp_v, '-i', tmp_a, '-map', '0:v', '-map', '1:a', '-c', 'copy', '-tag:v', 'hvc1',
                    *tags, '-color_range', 'tv', '-movflags', '+faststart', os.path.abspath(args.output)], check=True)
    print(f'done {args.output}  {total:.2f}s  ({mode})')


if __name__ == '__main__':
    main()
