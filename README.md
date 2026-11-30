# solve-timer-overlay

A [Claude Code](https://claude.com/claude-code) skill that adds solve-timer motion graphics to speedcubing competition footage **without changing the picture**. iPhone HDR (HLG, 10-bit) stays HDR, and pixels without graphics stay bit-exact.

สกิลสำหรับ Claude ที่ใส่ motion graphic จับเวลาลงคลิปแข่งรูบิก โดยไม่แตะสีหรือคอนทราสต์ของภาพต้นฉบับ

## Features

- A running timer that ends exactly on the official scorecard time, with `READY → MEMO/SOLVING → EXECUTION → SOLVED/DNF`
- BLD memo/execution split cards and a progress bar
- +2 and DNF penalties (a DNF still shows the time the timer stopped on, `DNF(9.18)`)
- A results list and a WCA average/mean/best toast for `single`, `bo3`, `bo5`, `mo3` and `ao5` rounds
- An end screen appended with a blur-dissolve
- A matching 1280×720 YouTube thumbnail
- WCA event icons from [icons.cubing.net](https://icons.cubing.net/) (MIT)

## Install

In Claude Code:

```
/plugin marketplace add CristCuber/solve-timer-overlay
/plugin install solve-timer-overlay@cubing-skills
```

Or with [skills.sh](https://skills.sh):

```bash
npx skills add CristCuber/solve-timer-overlay
```

Or by hand, by copying `skills/solve-timer-overlay` to `~/.claude/skills/`.

## Requirements

- **macOS**: `setup.sh` uses zsh and macOS font folders, and `grab_frame.swift` (thumbnail frames) uses AVFoundation
- [Node.js](https://nodejs.org/) 18+ (Remotion)
- [uv](https://docs.astral.sh/uv/), which pulls in PyAV, NumPy and OpenCV on demand
- `ffmpeg` / `ffprobe` on `PATH`
- **The Anakotmai font** (Light, Medium, Bold) installed in `~/Library/Fonts` or `/Library/Fonts`. The font is **not included**: download and install it yourself under its own licence. To use another font, edit `assets/project/src/fonts.ts` and `scripts/setup.sh`.

## Usage

Put your competition clips (and an optional `EndScreen.mp4`) in a folder, open Claude Code there, and ask, for example:

> ใส่เวลาให้คลิปแข่ง 3BLD นี้หน่อย เวลาจริง 49.90

> Add an Ao5 timer overlay to these clips. Times: 9.18, 8.74, DNF, 10.02, 9.55

Claude pins the start, blindfold and stop moments from the frames, writes `motion/src/edit.json`, and shows preview stills. After you approve them, it renders `<Name>_final.mp4` and verifies it. See [`skills/solve-timer-overlay/SKILL.md`](skills/solve-timer-overlay/SKILL.md) for the full workflow.

## Licence

MIT, see [LICENSE](LICENSE). [Remotion](https://www.remotion.dev/license) has its own licence: individuals and small teams can use it for free, and larger companies need a company licence.
