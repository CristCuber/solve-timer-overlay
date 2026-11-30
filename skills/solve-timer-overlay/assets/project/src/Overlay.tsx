import React from 'react';
import {interpolate, spring, useCurrentFrame, useVideoConfig} from 'remotion';
import {anakotmai} from './fonts';
import {EventIcon} from './EventIcon';
import {ATTEMPTS, Attempt, EDIT, fmt, fmtResult, ICON, SUMMARY} from './timeline';

const MEMO = '#3BA7FF', EXEC = '#FF8A1F', SOLVE = '#3BA7FF', DONE = '#2EE59D', DNF = '#FF4D5E', IDLE = '#9fb0c6';
// Solid-ish panels: the graphics are rendered on a transparent background, so a backdrop blur
// would have nothing to blur.
const glass: React.CSSProperties = {background: 'rgba(8,12,22,.8)'};
const MULTI = ATTEMPTS.length > 1;
const LAST = ATTEMPTS[ATTEMPTS.length - 1];
const SUMMARY_AT = LAST ? LAST.end + 0.6 : Infinity; // round toast (average/mean/best), shortly after the last stop. Multi-attempt rounds have no per-attempt result cards: the user reads each time on the timer and the results list

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// 0→1 springy pop starting at second `at`
const usePop = (at: number, damping = 13) => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  return spring({frame: f - Math.round(at * fps), fps, config: {damping, stiffness: 140, mass: 0.8}});
};

const resultColor = (a: Attempt) => (a.result == null ? DNF : DONE);
// a DNF keeps the time the timer showed, in WCA style: DNF(9.18)
const resultText = (a: Attempt) =>
  a.result == null ? `DNF(${fmt(a.raw)})` : a.penalty === '+2' ? `${fmtResult(a.result)}+` : fmtResult(a.result);
// draws a reading: the time inside a DNF is smaller and dimmer, so DNF stays the headline
const DnfTime: React.FC<{x: string; size: number}> = ({x, size}) => {
  const m = /^DNF\((.+)\)$/.exec(x);
  if (!m) return <>{x}</>;
  return <>DNF<span style={{fontSize: size, fontWeight: 500, color: '#fff', opacity: 0.75, marginLeft: size * 0.2}}>({m[1]})</span></>;
};

// Renders every candidate string in one grid cell and shows only `show`, so the cell is always as wide
// as the widest candidate: the box size is decided up front and never changes as digits are added.
const Fixed: React.FC<{items: string[]; show: string; style?: React.CSSProperties; render?: (x: string) => React.ReactNode}> = ({items, show, style, render}) => (
  <span style={{display: 'inline-grid', justifyItems: 'end', alignItems: 'baseline', ...style}}>
    {[...new Set([...items, show])].map((x) => (
      <span key={x} style={{gridArea: '1 / 1', visibility: x === show ? 'visible' : 'hidden'}}>{render ? render(x) : x}</span>
    ))}
  </span>
);
// every reading the clock can show in this video: the running time never has more digits than the final reading
const CLOCKS = ATTEMPTS.flatMap((a) => [fmt(a.raw), resultText(a), fmt(Math.floor(a.raw))]);
const PHASES = ['READY', 'SOLVING', 'MEMO', 'EXECUTION', 'SOLVED', 'DNF'].filter((x) =>
  ATTEMPTS.some((a) => x === 'READY' || x === 'SOLVED' || (x === 'DNF' ? a.result == null : x === 'SOLVING' ? !a.bld : a.bld)));
const ATTEMPT_LABELS = ATTEMPTS.map((a) => `ATTEMPT ${a.i + 1}/${ATTEMPTS.length}`);

// ---------- running timer (top right) ----------
const Timer: React.FC<{t: number; a: Attempt}> = ({t, a}) => {
  const done = t >= a.end;
  const el = Math.min(Math.max(t - a.start, 0), a.raw);
  let phase = 'READY', col = IDLE;
  if (done) [phase, col] = [a.result == null ? 'DNF' : 'SOLVED', resultColor(a)];
  else if (a.bld && t >= a.blind!) [phase, col] = ['EXECUTION', EXEC];
  else if (t >= a.start) [phase, col] = [a.bld ? 'MEMO' : 'SOLVING', a.bld ? MEMO : SOLVE];
  const pulse = t >= a.start && !done ? 0.25 + 0.75 * (Math.cos((t - a.start) * Math.PI * 2) * 0.5 + 0.5) : 1;
  const intro = usePop(a.segFrom + 0.2, 16);
  const glow = usePop(a.end, 9);
  // the clock shows the stackmat reading while running, then the official result (+2 / DNF with its time)
  const clock = done ? resultText(a) : fmt(el);
  return (
    <div style={{position: 'absolute', top: 61, right: 61, padding: '21px 35px 25px', borderRadius: 23, ...glass,
      border: `3px solid ${done ? col : 'rgba(255,255,255,.12)'}`, textAlign: 'right',
      boxShadow: done ? `0 0 ${58 * glow}px ${col}66` : 'none',
      opacity: intro, transform: `translateY(${(1 - intro) * -30}px)`}}>
      <div style={{fontSize: 22, fontWeight: 500, letterSpacing: 5, display: 'flex', justifyContent: MULTI ? 'space-between' : 'flex-end', alignItems: 'center', gap: 24}}>
        {MULTI && <Fixed items={ATTEMPT_LABELS} show={ATTEMPT_LABELS[a.i]} style={{color: IDLE, justifyItems: 'start'}} />}
        <span style={{color: col, display: 'flex', alignItems: 'center', gap: 12}}>
          <span style={{width: 15, height: 15, borderRadius: '50%', background: col, opacity: pulse}} />
          <Fixed items={PHASES} show={phase} />
        </span>
      </div>
      <div style={{display: 'flex', justifyContent: 'flex-end', alignItems: 'center', gap: 24, marginTop: 8}}>
        <div style={{fontSize: 104, fontWeight: 700, color: done && a.result == null ? DNF : '#fff', lineHeight: 1, fontVariantNumeric: 'tabular-nums'}}>
          <Fixed items={CLOCKS} show={clock} render={(x) => <DnfTime x={x} size={48} />} />
        </div>
      </div>
      {a.bld && (
        <div style={{height: 10, marginTop: 19, borderRadius: 10, background: 'rgba(255,255,255,.12)', overflow: 'hidden', display: 'flex'}}>
          <i style={{display: 'block', height: '100%', width: `${(Math.min(el, a.memo!) / a.raw) * 100}%`, background: MEMO}} />
          <i style={{display: 'block', height: '100%', width: `${(Math.max(el - a.memo!, 0) / a.raw) * 100}%`, background: EXEC}} />
        </div>
      )}
    </div>
  );
};

const Chip: React.FC<{at: number; color: string; label: string; value: string}> = ({at, color, label, value}) => {
  const p = usePop(at);
  return (
    <div style={{display: 'flex', gap: 23, alignItems: 'baseline', padding: '12px 25px', borderRadius: 15, ...glass,
      borderLeft: `9px solid ${color}`, color, fontSize: 29, fontWeight: 500,
      opacity: Math.min(1, p * 1.4), transform: `translateX(${(1 - p) * 77}px)`}}>
      {label} <b style={{fontSize: 38, fontWeight: 700, color: '#fff', fontVariantNumeric: 'tabular-nums'}}>{value}</b>
    </div>
  );
};

// ---------- results list (top left, multi-attempt rounds) ----------
const Row: React.FC<{a: Attempt; t: number; allDone: boolean}> = ({a, t, allDone}) => {
  const p = usePop(a.end + 0.3);
  const br = allDone && SUMMARY.bracket.has(a.i);
  const txt = resultText(a);
  return (
    <div style={{display: 'flex', justifyContent: 'space-between', gap: 40, fontSize: 34, padding: '4px 0',
      opacity: Math.min(1, p * 1.4), transform: `translateX(${(1 - p) * -60}px)`}}>
      <span style={{color: IDLE, fontWeight: 500}}>{a.i + 1}</span>
      <b style={{fontWeight: 700, color: a.result == null ? DNF : '#fff', fontVariantNumeric: 'tabular-nums', opacity: br ? 0.6 : 1}}>
        {br && '('}<DnfTime x={txt} size={26} />{br && ')'}
      </b>
    </div>
  );
};

const Results: React.FC<{t: number}> = ({t}) => {
  const intro = usePop(0.2, 16);
  const shown = ATTEMPTS.filter((a) => t >= a.end + 0.3);
  const allDone = t >= LAST.end + 0.3;
  return (
    <div style={{position: 'absolute', top: 61, left: 61, minWidth: 300, padding: '22px 32px 20px', borderRadius: 23, ...glass,
      border: '3px solid rgba(255,255,255,.12)', opacity: intro, transform: `translateY(${(1 - intro) * -30}px)`}}>
      <div style={{fontSize: 22, fontWeight: 500, letterSpacing: 4, color: IDLE, marginBottom: 8, display: 'flex', alignItems: 'center', gap: 12}}>
        <EventIcon src={ICON} size={30} color={IDLE} />
        {(EDIT.event ? `${EDIT.event} · ` : '') + SUMMARY.label.toUpperCase()}
      </div>
      {shown.map((a) => <Row key={a.i} a={a} t={t} allDone={allDone} />)}
    </div>
  );
};

// ---------- big announcement card (lower left) ----------
const Card: React.FC<{t: number; from: number; to: number; color: string; icon: React.ReactNode; title: string; value: number | null; dnfTime?: number; suffix?: string; sub: React.ReactNode; swapIn?: boolean; swapOut?: boolean; countFrom?: number}> = ({t, from, to, color, icon, title, value, dnfTime, suffix = '', sub, swapIn = false, swapOut = false, countFrom}) => {
  // swapIn/swapOut: this card replaces (or is replaced by) another in the same spot, so no pop-in / fade-out
  const pop = usePop(from);
  const p = swapIn ? 1 : pop;
  const out = swapOut ? 1 : interpolate(t, [to - 0.3, to], [1, 0], clamp);
  if (t < from || t > to) return null;
  const shine = swapIn ? 100 : interpolate(t - from, [0.25, 1.35], [-100, 100], clamp);
  // count-up of the big number during the first 0.6 s
  const k = interpolate(t - from, [0, 0.6], [0.55, 1], {...clamp, easing: (x) => 1 - Math.pow(1 - x, 3)});
  return (
    <div style={{position: 'absolute', left: 77, bottom: 115, padding: '31px 54px 36px 46px', borderRadius: 27, overflow: 'hidden', ...glass,
      opacity: Math.min(1, p * 1.5) * out, transform: `translateY(${(1 - p) * 58 + (1 - out) * 20}px) scale(${0.96 + 0.04 * p})`, transformOrigin: 'left bottom'}}>
      <div style={{position: 'absolute', left: 0, top: 0, bottom: 0, width: 13, background: color}} />
      <div style={{position: 'absolute', inset: 0, background: 'linear-gradient(100deg, transparent 30%, rgba(255,255,255,.18) 50%, transparent 70%)', transform: `translateX(${shine}%)`}} />
      <div style={{fontSize: 31, fontWeight: 500, color, letterSpacing: 2, display: 'flex', alignItems: 'center', gap: 15}}>
        <svg viewBox="0 0 24 24" width={42} height={42} fill="none" stroke="currentColor" strokeWidth={2}>{icon}</svg>{title}
      </div>
      <div style={{fontSize: 138, fontWeight: 700, color: value == null ? DNF : '#fff', lineHeight: 1.05, fontVariantNumeric: 'tabular-nums'}}>
        {value == null ? 'DNF' : fmt(countFrom != null ? countFrom + (value - countFrom) * (k - 0.55) / 0.45 : value * k) + suffix}
        {value != null && <small style={{fontSize: 54, fontWeight: 500, opacity: 0.75, marginLeft: 12}}>วินาที</small>}
        {value == null && dnfTime != null && (
          <small style={{fontSize: 54, fontWeight: 500, color: '#fff', opacity: 0.75, marginLeft: 16}}>({fmt(dnfTime)} วินาที)</small>
        )}
      </div>
      <div style={{fontSize: 27, fontWeight: 300, color: '#c5d0de', marginTop: 6}}>{sub}</div>
    </div>
  );
};

const EYE = <><path d="M2 12s4-7 10-7 10 7 10 7-4 7-10 7S2 12 2 12z" /><circle cx="12" cy="12" r="3" /></>;
const BOLT = <path d="M13 2 3 14h9l-1 8 10-12h-9l1-8z" />;
const TROPHY = <><path d="M8 21h8M12 17v4M7 4h10v5a5 5 0 0 1-10 0V4z" /><path d="M17 5h3v2a3 3 0 0 1-3 3M7 5H4v2a3 3 0 0 0 3 3" /></>;
const b = (x: string) => <b style={{color: '#fff', fontWeight: 700}}>{x}</b>;

const AttemptGraphics: React.FC<{t: number; a: Attempt}> = ({t, a}) => {
  const isLast = a.i === ATTEMPTS.length - 1;
  const resultTo = MULTI && isLast ? SUMMARY_AT : 1e9; // the summary card takes over in the same spot
  const penaltyNote = a.penalty === '+2' ? <> (เวลาจริง {fmt(a.raw)} + ปรับ 2 วินาที)</> : null;
  return (
    <>
      <Timer t={t} a={a} />
      {a.bld && (
        <div style={{position: 'absolute', top: 296, right: 61, display: 'flex', flexDirection: 'column', gap: 13, alignItems: 'flex-end'}}>
          {t >= a.blind! + 3.2 && <Chip at={a.blind! + 3.2} color={MEMO} label="จำ" value={fmt(a.memo!)} />}
          {t >= a.end && <Chip at={a.end} color={EXEC} label="แก้" value={fmt(a.exec!)} />}
        </div>
      )}
      {a.bld && (
        <Card t={t} from={a.blind!} to={a.blind! + 3.2} color={MEMO} icon={EYE} title="ปิดตา! ใช้เวลาจำไป" value={a.memo!}
          sub="ต่อจากนี้แก้โดยไม่เห็นลูกรูบิกเลย" />
      )}
      {MULTI ? null : a.bld ? (
        <Card t={t} from={a.end + 0.3} to={resultTo} swapOut={MULTI && isLast} color={EXEC} icon={BOLT} title="แก้เสร็จ! ใช้เวลา execute" value={a.exec!}
          sub={<>{a.result == null ? <>ผลครั้งนี้ {b('DNF')} · จับเวลาได้ {b(fmt(a.raw))} วินาที</> : <>รวมทั้งหมด {b(resultText(a))} วินาที</>} (จำ {fmt(a.memo!)} + แก้ {fmt(a.exec!)}){penaltyNote}</>} />
      ) : (
        <Card t={t} from={a.end + 0.3} to={resultTo} swapOut={MULTI && isLast} color={resultColor(a)} icon={BOLT}
          title={(MULTI ? `ครั้งที่ ${a.i + 1} ` : '') + (a.result == null ? 'ผลไม่นับ' : 'แก้เสร็จ! ใช้เวลา')} value={a.result} dnfTime={a.raw} suffix={a.penalty === '+2' ? '+' : ''}
          sub={a.result == null ? 'จับเวลาได้แต่ไม่นับเวลา (DNF)' : penaltyNote ?? (MULTI ? `ครั้งที่ ${a.i + 1} จาก ${ATTEMPTS.length}` : EDIT.event ?? '')} />
      )}
    </>
  );
};

export const Overlay: React.FC = () => {
  const f = useCurrentFrame();
  const {fps} = useVideoConfig();
  const t = f / fps;
  const a = ATTEMPTS.find((x) => t >= x.segFrom && t < x.segTo);
  return (
    <div style={{position: 'absolute', inset: 0, fontFamily: anakotmai}}>
      {a && <AttemptGraphics key={a.i} t={t} a={a} />}
      {MULTI && <Results t={t} />}
      {MULTI && (
        <Card t={t} from={SUMMARY_AT} to={1e9} color={SUMMARY.value == null ? DNF : DONE} icon={TROPHY}
          title={`${SUMMARY.thai} (${SUMMARY.label})`} value={SUMMARY.value}
          sub={ATTEMPTS.map((x) => (SUMMARY.bracket.has(x.i) ? `(${resultText(x)})` : resultText(x))).join('   ')} />
      )}
    </div>
  );
};
