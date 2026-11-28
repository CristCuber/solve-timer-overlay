// Everything is driven by edit.json (shared with composite.py). Times in edit.json are seconds in
// each segment's own source file; this file converts them to the output timeline.
import edit from './edit.json';

export const FPS = 60;
export type Penalty = '+2' | 'DNF' | null;
export type Format = 'single' | 'bo3' | 'bo5' | 'mo3' | 'ao5';
type Segment = {src: string; in: number; out: number};
type RawAttempt = {segment: number; start: number; end: number; blind?: number | null; time?: number | null; penalty?: Penalty};
export const EDIT = edit as unknown as {event?: string; event_id?: string; format: Format; size?: [number, number]; segments: Segment[]; attempts: RawAttempt[]};

// WCA event icon from cubing/icons, downloaded by scripts/get_icon.sh into public/icons/
export const ICON = EDIT.event_id ? `icons/${EDIT.event_id}.svg` : null;

export const W = EDIT.size?.[0] ?? 1920;
export const H = EDIT.size?.[1] ?? 1080;

const offsets: number[] = [];
let acc = 0;
for (const s of EDIT.segments) {
  offsets.push(acc);
  acc += s.out - s.in;
}
export const MAIN_SEC = acc;
export const MAIN_FRAMES = Math.ceil(MAIN_SEC * FPS);
const toOut = (seg: number, t: number) => offsets[seg] + t - EDIT.segments[seg].in;

export type Attempt = {
  i: number; // 0-based
  segFrom: number; segTo: number; // output seconds of this attempt's segment
  start: number; end: number; blind?: number; // output seconds
  raw: number; // what the stackmat showed
  result: number | null; // raw (+2 added); null = DNF
  penalty: Penalty;
  bld: boolean;
  memo?: number; exec?: number;
};

const cs = (x: number) => Math.round(x * 100 + 1e-6) / 100;

export const ATTEMPTS: Attempt[] = EDIT.attempts.map((a, i) => {
  const end = toOut(a.segment, a.end);
  // the official timer reading wins over the frame-picked start, so the clock ends on the real number
  const raw = cs(a.time ?? a.end - a.start);
  const start = end - raw;
  const blind = a.blind != null ? toOut(a.segment, a.blind) : undefined;
  const penalty = a.penalty ?? null;
  return {
    i, segFrom: offsets[a.segment], segTo: offsets[a.segment] + EDIT.segments[a.segment].out - EDIT.segments[a.segment].in,
    start, end, blind, raw, penalty, bld: blind != null,
    result: penalty === 'DNF' ? null : penalty === '+2' ? cs(raw + 2) : raw,
    memo: blind != null ? cs(blind - start) : undefined,
    exec: blind != null ? cs(end - blind) : undefined,
  };
});

export const fmt = (s: number) => {
  if (s < 60) return s.toFixed(2);
  const m = Math.floor(s / 60);
  return `${m}:${(s - m * 60).toFixed(2).padStart(5, '0')}`;
};
export const fmtResult = (r: number | null) => (r == null ? 'DNF' : fmt(r));

// WCA round statistics
export const SUMMARY = (() => {
  const rs = ATTEMPTS.map((a) => a.result);
  const v = (r: number | null) => (r == null ? Infinity : r);
  const f = EDIT.format;
  const bracket = new Set<number>();
  let value: number | null;
  if (f === 'ao5' && rs.length === 5) {
    const order = rs.map((r, i) => [v(r), i] as const).sort((a, b) => a[0] - b[0]);
    bracket.add(order[0][1]);
    bracket.add(order[4][1]);
    const mid = order.slice(1, 4).map((x) => x[0]);
    value = mid.some((x) => x === Infinity) ? null : cs(mid.reduce((a, b) => a + b, 0) / 3);
  } else if (f === 'mo3') {
    value = rs.some((r) => r == null) ? null : cs((rs as number[]).reduce((a, b) => a + b, 0) / rs.length);
  } else {
    const ok = rs.filter((r): r is number => r != null);
    value = ok.length ? Math.min(...ok) : null;
  }
  const label = {ao5: 'Average of 5', mo3: 'Mean of 3', bo3: 'Best of 3', bo5: 'Best of 5', single: 'Single'}[f];
  const thai = {ao5: 'ค่าเฉลี่ย', mo3: 'ค่าเฉลี่ย', bo3: 'เวลาที่ดีที่สุด', bo5: 'เวลาที่ดีที่สุด', single: 'เวลา'}[f];
  return {value, bracket, label, thai};
})();
