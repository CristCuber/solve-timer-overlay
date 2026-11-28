import React from 'react';
import {staticFile} from 'remotion';

// One-colour cubing/icons SVG drawn as a CSS mask, so it can take any colour.
export const EventIcon: React.FC<{src: string | null | undefined; size: number; color?: string; style?: React.CSSProperties}> = ({src, size, color = '#fff', style}) => {
  if (!src) return null;
  const url = `url(${staticFile(src)})`;
  return (
    <div style={{width: size, height: size, flexShrink: 0, backgroundColor: color,
      WebkitMaskImage: url, maskImage: url, WebkitMaskSize: 'contain', maskSize: 'contain',
      WebkitMaskRepeat: 'no-repeat', maskRepeat: 'no-repeat', WebkitMaskPosition: 'center', maskPosition: 'center', ...style}} />
  );
};
