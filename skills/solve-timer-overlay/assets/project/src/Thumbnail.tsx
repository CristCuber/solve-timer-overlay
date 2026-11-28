import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {EventIcon} from './EventIcon';
import {anakotmai} from './fonts';

// YouTube thumbnail, 1280x720 (settings in thumbnail.json).
// The background is ONE mid-solve frame converted to SDR by Apple's own HDR rendering
// (scripts/grab_frame.swift + sips to sRGB): no contrast or colour changes of our own.
// Show only the result: the single time, or the average/mean for multi-attempt rounds.
export type ThumbProps = {
  eventId?: string; // WCA event id; icon from public/icons/<id>.svg (scripts/get_icon.sh)
  frame: string; // image in public/, e.g. "thumb/frame.png"
  frameX: number; // where the solver's face should sit horizontally, 0..1 of the thumbnail (default 0.73)
  srcFaceX: number; // where the face is in the source frame, 0..1
  tag: string; // event pill, e.g. "3x3 ปิดตา"
  time: string; // e.g. "49.90"
  timeLabel?: string; // "Ao5" / "Mo3" / "Bo3" / "Bo5" for rounds; omit for a single
  headline: string; // the competition name
  scale?: number; // background zoom (default 1.35)
};

const BLUE = '#3BA7FF', YELLOW = '#FFD23F';
const W = 1280, H = 720;

export const Thumbnail: React.FC<ThumbProps> = (p) => {
  const SCALE = p.scale ?? 1.35;
  const iw = W * SCALE, ih = H * SCALE;
  const timeSize = p.time.length > 5 ? 175 : 250; // m:ss.cc is wider
  const headSize = p.headline.length > 22 ? 56 : 64;
  // left may go positive (image pushed right); its left edge then fades into the dark panel
  const left = Math.min(W * 0.3, Math.max(W - iw, (p.frameX ?? 0.73) * W - p.srcFaceX * iw));
  const fade = left > 0 ? {WebkitMaskImage: 'linear-gradient(90deg, transparent 0, #000 160px)', maskImage: 'linear-gradient(90deg, transparent 0, #000 160px)'} : {};
  return (
    <AbsoluteFill style={{fontFamily: anakotmai, background: '#0b1020', overflow: 'hidden'}}>
      <Img src={staticFile(p.frame)} style={{position: 'absolute', width: iw, height: ih, left, top: -(ih - H) * 0.15, ...fade}} />
      {/* dark panel for the text only; the photo itself is untouched */}
      <AbsoluteFill style={{background: 'linear-gradient(90deg, rgba(6,10,24,.92) 0%, rgba(6,10,24,.8) 36%, rgba(6,10,24,0) 60%)'}} />
      <div style={{position: 'absolute', left: 58, top: 92}}>
        <div style={{display: 'inline-flex', alignItems: 'center', gap: 16, background: BLUE, color: '#0b1020', fontWeight: 700, fontSize: 46, borderRadius: 18,
          padding: p.eventId ? '6px 26px 10px 18px' : '6px 26px 10px', boxShadow: '0 6px 0 rgba(0,0,0,.3)'}}>
          <EventIcon src={p.eventId ? `icons/${p.eventId}.svg` : null} size={50} color="#0b1020" style={{marginTop: 4}} />
          {p.tag}
        </div>
        {p.timeLabel && <div style={{fontSize: 50, fontWeight: 700, color: '#fff', marginTop: 28, textShadow: '0 4px 0 rgba(0,0,0,.4)'}}>{p.timeLabel}</div>}
        <div style={{fontSize: timeSize, fontWeight: 700, color: '#fff', lineHeight: 0.9, marginTop: p.timeLabel ? 4 : 34, letterSpacing: -4,
          fontVariantNumeric: 'tabular-nums', textShadow: '0 8px 0 rgba(0,0,0,.35), 0 0 40px rgba(0,0,0,.45)'}}>{p.time}</div>
        <div style={{fontSize: headSize, fontWeight: 700, color: YELLOW, marginTop: 26, textShadow: '0 5px 0 rgba(0,0,0,.4)'}}>{p.headline}</div>
      </div>
    </AbsoluteFill>
  );
};
