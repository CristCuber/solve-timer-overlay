"""Contact sheet of frames with timestamps, for pinning start / blindfold / stop moments.

    uv run --with av --with numpy --with opencv-python-headless python frames.py <video> <t0> <t1> <step> <out.jpg> [cols]

e.g. a coarse pass `0 60 2`, then a fine pass `4 6 0.15` around each moment. Uses PyAV, so it works with the
slim ffmpeg build (no fps/tile/drawtext filters). HLG footage looks flat here; that's expected.
"""
import sys

import av
import cv2
import numpy as np

path, t0, t1, step, out = sys.argv[1], float(sys.argv[2]), float(sys.argv[3]), float(sys.argv[4]), sys.argv[5]
cols = int(sys.argv[6]) if len(sys.argv) > 6 else 4
want = list(np.arange(t0, t1 + 1e-9, step))
c = av.open(path)
vs = c.streams.video[0]
c.seek(max(0, int((t0 - 1) / vs.time_base)), stream=vs)
tiles = []
for f in c.decode(video=0):
    if not want:
        break
    if f.time + 1e-6 < want[0]:
        continue
    while want and f.time + 1e-6 >= want[0]:
        want.pop(0)
    img = f.to_ndarray(format='bgr24')
    img = cv2.resize(img, (400, int(400 * img.shape[0] / img.shape[1])))
    cv2.rectangle(img, (0, 0), (110, 30), (0, 0, 0), -1)
    cv2.putText(img, f'{f.time:.2f}', (6, 22), cv2.FONT_HERSHEY_SIMPLEX, 0.7, (0, 255, 255), 2)
    tiles.append(img)
h, w = tiles[0].shape[:2]
rows = (len(tiles) + cols - 1) // cols
sheet = np.zeros((rows * h, cols * w, 3), np.uint8)
for i, t in enumerate(tiles):
    sheet[(i // cols) * h:(i // cols + 1) * h, (i % cols) * w:(i % cols + 1) * w] = t
cv2.imwrite(out, sheet, [cv2.IMWRITE_JPEG_QUALITY, 85])
print(out, len(tiles), 'frames')
