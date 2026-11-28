#!/bin/zsh
# Make (or refresh) the Remotion project for a video folder:  setup.sh <video_folder>
# Creates <video_folder>/motion with the template, installs packages, fixes Remotion's binary permissions
# and copies the Anakotmai fonts. Existing src/edit.json is kept.
set -e
export PATH=~/.local/bin:~/.local/node/bin:$PATH
SK=${0:A:h:h}
P="$1/motion"
mkdir -p "$P/src" "$P/public/fonts"
cp "$SK/assets/project/package.json" "$P/"
for f in Overlay.tsx Thumbnail.tsx EventIcon.tsx Root.tsx timeline.ts fonts.ts index.ts; do cp "$SK/assets/project/src/$f" "$P/src/"; done
for j in edit.json thumbnail.json; do [ -f "$P/src/$j" ] || cp "$SK/assets/project/src/$j" "$P/src/"; done
for f in Anakotmai-Light.ttf Anakotmai-Medium.ttf Anakotmai-Bold.ttf; do
  for d in ~/Library/Fonts /Library/Fonts; do [ -f "$d/$f" ] && cp "$d/$f" "$P/public/fonts/" && break; done
  [ -f "$P/public/fonts/$f" ] || { echo "missing font $f (install Anakotmai)"; exit 1; }
done
(cd "$P" && npm i --silent)
chmod +x "$P"/node_modules/@remotion/compositor-*/{ffmpeg,ffprobe,remotion} 2>/dev/null || true
echo "ready: $P  (edit $P/src/edit.json next)"
