---
name: solve-timer-overlay
description: Add solve-timer motion graphics to the user's own speedcubing competition footage (usually iPhone HDR clips) without touching the picture. It covers a running timer from start to stop, BLD memo and execution split cards, a result card with +2/DNF for a single, a results list and a WCA average/mean/best toast for 3- or 5-attempt rounds, then an end screen appended with a transition, plus a matching YouTube thumbnail, with the WCA event icon from icons.cubing.net. Use this whenever the user has a recording of themselves (or anyone) solving at a competition and wants a timer, times, splits, an Ao5/Mo3 average or an end screen put on it. Use it even if they only say "ใส่เวลาให้คลิปแข่ง", "ทำ motion graphic เวลาให้หน่อย", "บอกเวลาจำ/เวลาแก้", "ใส่ endscreen ต่อท้าย", "ตัดคลิป ao5", "ทำ thumbnail ให้คลิปแข่ง", or ask for a preview of such graphics first. Not for vertical storytelling Shorts with voice-over; turn-and-talk-shorts covers those.
---

# Solve timer overlay

You will produce a finished video of a competition round. It is the original footage with graphics laid on top and the user's end screen appended. The user cares about three things above all, and each came from a correction:

1. **The picture must not change.** No colour grading, contrast, LUT or tone mapping. iPhone footage is usually **HDR (HLG, BT.2020, 10-bit, Dolby Vision 8.4)**. Running it through Remotion's video pipeline (`OffthreadVideo`, then the Remotion encoder) treats it as SDR, and the result has visibly higher contrast. The user caught that and asked for "just overlay + append, nothing else". So Remotion renders **only the graphics** (transparent PNGs), and `scripts/composite.py` puts them on the decoded original frames. Pixels without graphics stay bit-exact before encoding, and the output stays HEVC 10-bit HLG. SDR footage stays SDR.
2. **The clock must end on the official time** from the scorecard, not on a frame estimate. If they give it, use it. If not, estimate from frames, say the estimate may be off by ±0.1 s, and ask for the official time.
3. **The approved look.** Keep the current design in `assets/project/src/Overlay.tsx` unless the user asks for changes. Each of these was a correction:
   - Don't scale the timer box up when the solve finishes; it only turns green/red with a glow.
   - No event icon in the timer box.
   - The timer box has **one fixed size for the whole video**. It never grows when a digit is added (9.91 → 11.58) or when the status changes (READY → SOLVING → SOLVED). Overlay.tsx's `Fixed` component lays every reading the video can show (from edit.json's times) in the same grid cell, so the box is sized for the widest one up front. Don't replace it with a `minWidth` guess.
   - In multi-attempt rounds, no per-attempt result card at bottom left. Each time is already on the timer and in the results list. Only the round toast (the average) appears there.

## Formats

| Attempts | `format` | Statistic (WCA) | Typical events |
|---|---|---|---|
| 1 | `single` | that result | one recorded attempt of anything |
| 3 | `bo3` | best non-DNF | 3BLD, 4BLD, 5BLD, FMC-style |
| 5 | `bo5` | best non-DNF | 3BLD (championship rounds with 5 attempts) |
| 3 | `mo3` | mean; any DNF → DNF | 6x6, 7x7 |
| 5 | `ao5` | drop best and worst (DNF = worst), mean of 3; 2+ DNF → DNF | 3x3, 2x2, OH, pyra, skewb, … |

If the user says "3 attempts" for a BLD event, use `bo3`; "best of 5" / 5 BLD attempts → `bo5` (toast "เวลาที่ดีที่สุด (Best of 5)", same best-non-DNF rule). For a big cube, use `mo3`. Ask if it isn't obvious. An attempt with a `blind` time gets the BLD graphics (memo/execution phases, split chips, memo card). Other attempts get a sighted SOLVING phase (and, for a single, a result card). Inspection is not shown (the user's choice).

## What the graphics do (all in Anakotmai)

- **Timer, top right:**
  - Shows `READY` → `MEMO`/`SOLVING` → `EXECUTION` (BLD) → `SOLVED`/`DNF`.
  - While running it shows the stackmat reading. At the stop it shows the official result (`4.98+` for +2; for a DNF, `DNF` in red with the timer's reading beside it in smaller, dimmer type: `DNF(9.18)`).
  - BLD attempts get a memo/execution progress bar. Multi-attempt rounds show `ATTEMPT 2/5`.
  - The box size is fixed for the whole video (see "The approved look"), and it has no event icon.
- **BLD:**
  - A "ปิดตา! ใช้เวลาจำไป" card for 3.2 s when the blindfold goes down. It then becomes a small "จำ" chip under the timer, and an "แก้" chip joins it at the stop.
  - Single only: at the stop, an "แก้เสร็จ! ใช้เวลา execute" card with the total and the split.
- **Sighted, single only:** at the stop, an "แก้เสร็จ! ใช้เวลา" card. A +2 explains the raw time plus 2 s. A DNF says "ผลไม่นับ" and still shows the time the timer stopped on, `DNF (9.18 วินาที)`. The BLD single card says "ผลครั้งนี้ DNF · จับเวลาได้ 49.90 วินาที".
- **Multi-attempt:**
  - No result card after each attempt. The timer shows SOLVED and the time, and the results list at top left fills in as each attempt finishes. Once the round is complete, the ao5 best and worst get brackets.
  - 0.6 s after the last stop, the round toast pops up at bottom left and stays until the end screen: "ค่าเฉลี่ย (Average of 5)", "Mean of 3" or "เวลาที่ดีที่สุด (Best of 3/5)", with all results listed. It must not fade out and come back.
- **Event icon** (WCA icon from [icons.cubing.net](https://icons.cubing.net/), MIT): only in the results-list title and the thumbnail pill, not in the timer box. It is drawn as a one-colour mask, so it follows the panel colours.
- **End screen:** a 0.75 s blur-dissolve with a gentle zoom into it. Audio fades out across the transition. The end screen's own audio is mixed in if it has any.

## Tools

- If node, uv or ffmpeg live in `~/.local/bin` / `~/.local/node/bin`, run `export PATH=~/.local/bin:~/.local/node/bin:$PATH` in every shell.
- The installed ffmpeg may be a slim build (no `overlay`, `xfade`, `fps`, `drawtext` or `tile` filters, no rawvideo pipe). That's why frame work goes through **PyAV**, which bundles its own FFmpeg:
  `uv run -q --with av --with numpy --with opencv-python-headless python -I <script>`.
- An `objc ... implemented in both` warning from cv2/av is harmless. Filter it with `grep -v objc`.
- Scripts in this skill (`<skill>` = this skill's folder):
  - `zsh scripts/setup.sh <video_folder>` (a zsh script: `bash` fails on `${0:A:h:h}`) creates `<video_folder>/motion/` from the template, runs `npm i`, fixes Remotion's binary permissions and copies the fonts. It keeps an existing `src/edit.json`.
  - `scripts/frames.py <video> <t0> <t1> <step> <out.jpg>` makes a timestamped contact sheet.
  - `scripts/get_icon.sh <event_id> <motion_dir>` downloads the event icon to `public/icons/<id>.svg` from `raw.githubusercontent.com/cubing/icons/main/src/svg/event/` (the SVGs behind icons.cubing.net).
  - `scripts/grab_frame.swift <video> <dir> <t...>` grabs frames with Apple's own HDR→SDR rendering, for thumbnails.
  - `scripts/composite.py <motion_dir> <output.mp4>` runs the final composite. `--still T` (repeatable) renders preview JPEGs at output time T with no encode.

## Workflow

### 1. Look at what you have
- List the folder.
- For each clip, `ffprobe` the codec, size, frame rate, duration and `color_transfer` (`arib-std-b67` = HLG). PyAV shows frame timestamps; iPhone clips are often variable frame rate, and composite.py keeps each frame's own timestamp.
- Find the end screen (e.g. `EndScreen.mp4`). Sizes other than 1920×1080 are fine for the end screen. Segments should match `size` in edit.json.

Ask in one message only for what you can't see: the event, the format, the official times and penalties from the scorecard, which file is the end screen, and the competition name (for the thumbnail headline).

### 2. Pin the moments
For each attempt, use `frames.py`: a coarse pass over the whole clip (step 1–2 s), then a fine pass of 0.15 s around each moment. Read the sheets.

Faster with several clips (worked well on a 5-clip Bo5, ~8 min of footage):
- Run all coarse passes in parallel (`&` … `wait`) with step 3 s and 8 columns; it's enough to bracket every moment.
- With the official `time` known, `end` is what matters. Fine-pass only `end` (0.2 s) and `blind` (0.3 s) windows, all clips in parallel. `start` = `end − time`, checked against the coarse sheet.
- BLD: the judge holding up the scrambled-cube sheet beside the solver marks the execution phase, which helps place `blind` on the coarse sheet. Memo length varies a lot between attempts (25–60 s here), so don't assume one window; widen the fine pass if the blindfold is still up at its end.
- `end`: the cube goes down, then the hands hit the mat ~0.15–0.2 s later. Use the slap frame.

| moment | what to look for |
|---|---|
| `start` | hands leave the stackmat (BLD: memo begins; sighted: after inspection, hands lift) |
| `blind` | BLD only: blindfold fully down over the eyes |
| `end` | hands slap the stackmat (cube put down just before) |

When `time` (official stackmat reading, without the +2) is set, the clock is anchored at `end` and runs exactly `time` seconds. `start` from the frames is then only a sanity check. With a blindfold, the memo split = `blind − (end − time)`.

### 3. Choose segments (one long clip or one file per attempt)
- A segment is `{src, in, out}` in source seconds. Segments are joined with hard cuts and 15 ms audio fades.
- For one long clip, make one segment per attempt from the same `src`. That cuts out scrambling and waiting.
- Defaults:
  - `in`: about 1.5–2 s before `start`.
  - `out`: about 3–4 s after `end`, or up to the clip's end if the camera then turns to the stackmat display (worth keeping). A single needs at least 4 s (result card). In a multi-attempt round, the other attempts need about 1.5 s (the SOLVED readout), and the **last** needs at least 3.5 s, since the round toast appears 0.6 s after the stop and has to stay readable before the end screen. composite.py warns when an attempt is short.
- If the clip ends sooner, say so. Don't fake extra footage.
- A clip of one attempt that the user wants in full can just be `in: 0, out: <duration>`.
- One file per attempt (e.g. `3bld_1.MOV` … `3bld_5.MOV`): iPhone clips often end by panning to the stackmat display. Set `out` ≈ the clip duration − 0.05 to keep that shot.

### 4. Get the event icon and write `motion/src/edit.json`
Run `<skill>/scripts/get_icon.sh <event_id> motion`. It needs network access. If the download fails, say so and leave `event_id` out; the graphics then just have no icon. Event ids:

| id | event | id | event | id | event |
|---|---|---|---|---|---|
| `333` | 3x3 | `333oh` | 3x3 one-handed | `minx` | Megaminx |
| `222` | 2x2 | `333bf` | 3x3 blindfolded | `pyram` | Pyraminx |
| `444` | 4x4 | `444bf` | 4x4 blindfolded | `skewb` | Skewb |
| `555` | 5x5 | `555bf` | 5x5 blindfolded | `sq1` | Square-1 |
| `666` | 6x6 | `333mbf` | multi-blind | `clock` | Clock |
| `777` | 7x7 | `333fm` | fewest moves | | |

```json
{
  "event": "3x3",                       // shown on the results list; optional
  "event_id": "333",                    // WCA event id: icon public/icons/333.svg; optional
  "format": "ao5",                      // single | bo3 | bo5 | mo3 | ao5
  "size": [1920, 1080],
  "segments": [ {"src": "IMG_1.MOV", "in": 3.2, "out": 21.0}, ... ],   // paths relative to the video folder
  "attempts": [
    {"segment": 0, "start": 5.1, "end": 14.3, "time": 9.18, "penalty": null},
    {"segment": 1, "start": 4.0, "blind": 26.9, "end": 54.5, "time": 49.90, "penalty": "+2"}   // penalty: null | "+2" | "DNF"
  ],
  "endscreen": "EndScreen.mp4",         // or null
  "xfade_frames": 45
}
```
Remove the comments. One attempt per segment. `segment` is the index into `segments`. For a DNF, still give `time` (what the timer showed): the clock runs, then switches to DNF, and that time stays visible next to every DNF (timer, results list, round toast, single result card), written WCA-style as `DNF(9.18)`. Only a DNF average/mean has no time.

### 5. Preview before the full render
The user likes to see the graphics before anything is encoded, especially for a new format or layout. From `motion/`, run:

`uv run ... python -I <skill>/scripts/composite.py . --still 12 --still 30 ...`

Pick times on the **output** timeline (segments joined), e.g. mid-memo, just after the blindfold, after each stop, and on the final card. Look at the stills yourself, then show them. HLG stills look flat on an SDR screen: that's the raw signal, not a problem. Tell the user, so they don't think the colours are off.

### 6. Render
Run both steps in the background (`run_in_background`). Expect a few minutes per minute of footage.

```bash
cd <video_folder>/motion
npx remotion render src/index.ts Overlay out/overlay --sequence --image-format=png --log=error
uv run -q --with av --with numpy --with opencv-python-headless python -I <skill>/scripts/composite.py . ../<Name>_final.mp4
```

composite.py prints the output space (`hlg`/`sdr`) and whether each segment is copied exactly. Expect `True` when the segment's kind matches the output.

### 7. Verify before you say it's done
- `ffprobe` the output: hevc, `yuv420p10le`, `arib-std-b67`/`bt2020` for HDR sources, the expected duration, and an audio stream.
- Compare a few frames against the source outside the graphics (decode both with PyAV). The mean Y should match, and the mean absolute difference should be only compression noise (about 2/1023). This is the check that would have caught the contrast bug.
- Crop the timer before and after a stop to confirm the readout and that the box doesn't change size.
- Report the numbers you checked. Say what you couldn't check, e.g. that you haven't watched it on an HDR screen.

### 8. Deliver and tidy
- Name the result `<Name>_final.mp4`. When re-rendering after feedback, write a new file, check it, then move the old one to `~/.Trash/<Folder>_old_<HHMMSS>/` and rename the new one. Use `mv` to the Trash, never `rm`.
- When the user is happy and asks to clean up, keep the final video, the source clips, and `motion/{src,public/fonts,package.json,package-lock.json}` plus a short `motion/README.md` with the rebuild commands. Move `node_modules`, `out`, `build` and any preview files to the Trash.
- Retiming later means editing `src/edit.json` and running step 6 again.

## YouTube thumbnail (1280×720)

Offer one with every video. It is the `Thumbnail` composition in the same Remotion project, with settings in `src/thumbnail.json`. The user picked this layout and corrected the rest:
- **Layout:** dark panel on the left with the event pill (event icon + text; set `eventId` in thumbnail.json, same id as edit.json), a short label, a huge result number and a yellow headline. The solver fills the right side.
- **One frame, taken mid-solve.** Use the solver working the cube; for BLD, blindfolded with the cube visible and nothing blocking the face, such as the judge's sheet. Don't use a celebration frame, and don't use a split or collage.
- **Only the result:** the single time, or for 3/5-attempt rounds the average/mean/best. `timeLabel` is just the short WCA name: `"Ao5"`, `"Mo3"`, `"Bo3"` or `"Bo5"` (the user removed "ค่าเฉลี่ย"); leave it out for a single. Don't show memo/execution splits or a separate total.
- **Headline = the competition name**, as the user writes it (e.g. `"Vietnam Championship 2026"`), not a Thai catchphrase. If you don't know the competition, ask for it in the step-1 message along with the times. A banner in the footage (e.g. "THAILAND CHAMPIONSHIP") plus the clip date makes a good suggested option, but still confirm it.
- **Picture unchanged.** The user rejected the contrast twice. Don't write your own HDR→SDR curve: an OOTF/gamma plus a roll-off looked harsh, and even a "correct" BT.2408 mapping did. Use Apple's rendering:
  ```bash
  swift <skill>/scripts/grab_frame.swift <clip> <dir> 28.3 31.0 35.5     # candidates → apple_<t>.png
  sips -m "/System/Library/ColorSync/Profiles/sRGB Profile.icc" -s format png <dir>/apple_28.3.png --out motion/public/thumb/frame.png
  ```
  The panel gradient is the only thing drawn over the photo. SDR clips go through the same commands unchanged.
- **Frame choice:** grab ~6 candidates in one `grab_frame.swift` call from the attempt that counts (the best result), just after the blindfold goes down, before the judge's sheet comes up. Tile them into one sheet to compare.
- **Position:** set `srcFaceX` (the face's x position in the source frame, 0..1) and `frameX` (where it lands, default 0.73). The user asked for the solver further right than the first render. Optional `scale` (default 1.35) zooms in. `left` may now go positive: the photo is pushed right and its left edge fades into the dark panel, so any `frameX` works without zooming more. Then check the hands and the cube: pushing too far right cut the cube off at the edge, and `frameX` 0.665 with `scale` 1.6 kept both the face on the right and the cube in frame. If the face sits too far right for the cube to fit, back off `frameX` rather than cropping the cube.
- **Long numbers:** a time in `m:ss.cc` (e.g. `1:13.56`) gets a smaller font automatically (175 px instead of 250 px), and headlines over 22 characters drop to 56 px, so the text doesn't run over the face.
- Render it. Save as JPEG (YouTube limit 2 MB):
  `npx remotion still src/index.ts Thumbnail out/thumb.png` → `<video_folder>/Thumbnail.jpg` (quality 92 with cv2).
- Look at it, then show it. If the user asks for options, vary the frame or headline, not the layout.

## Changing the look
Edit `motion/src/Overlay.tsx` in the project, not the skill's template, unless the user wants the change kept for future videos. Then also update `assets/project/src/Overlay.tsx`.
- Sizes are in output pixels for 1920×1080.
- The palette: memo blue `#3BA7FF`, execution orange `#FF8A1F`, done green `#2EE59D`, DNF red `#FF4D5E`, and panels in `rgba(8,12,22,.8)`. The panels are solid-ish because the graphics are rendered without the video behind them, so a backdrop blur would have nothing to blur.
