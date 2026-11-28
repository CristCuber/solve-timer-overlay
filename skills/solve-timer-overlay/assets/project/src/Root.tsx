import React from 'react';
import {Composition} from 'remotion';
import './fonts';
import {Overlay} from './Overlay';
import {Thumbnail, ThumbProps} from './Thumbnail';
import {FPS, H, MAIN_FRAMES, W} from './timeline';
import thumb from './thumbnail.json';

// Overlay: graphics only, on a transparent background, on the OUTPUT timeline (all segments joined).
// composite.py lays them over the untouched footage and appends the end screen.
// Thumbnail: YouTube thumbnail still (1280x720); text and frames come from thumbnail.json.
export const RemotionRoot: React.FC = () => (
  <>
    <Composition id="Overlay" component={Overlay} durationInFrames={MAIN_FRAMES} fps={FPS} width={W} height={H} />
    <Composition id="Thumbnail" component={Thumbnail} durationInFrames={1} fps={30} width={1280} height={720}
      defaultProps={thumb as unknown as ThumbProps} />
  </>
);
