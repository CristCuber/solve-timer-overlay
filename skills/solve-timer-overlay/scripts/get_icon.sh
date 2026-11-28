#!/bin/zsh
# Download a WCA event icon from cubing/icons (https://icons.cubing.net/, MIT licence) into the project:
#   get_icon.sh <event_id> <motion_dir>      ->  <motion_dir>/public/icons/<event_id>.svg
# event ids: 333 222 444 555 666 777 333bf 333fm 333oh clock minx pyram skewb sq1 444bf 555bf 333mbf
set -e
id="$1"; P="$2"
case "$id" in
  333|222|444|555|666|777|333bf|333fm|333oh|clock|minx|pyram|skewb|sq1|444bf|555bf|333mbf|333ft|333mbo|magic|mmagic) ;;
  *) echo "unknown WCA event id: $id"; exit 1 ;;
esac
mkdir -p "$P/public/icons"
out="$P/public/icons/$id.svg"
curl -fsSL "https://raw.githubusercontent.com/cubing/icons/main/src/svg/event/$id.svg" -o "$out.tmp"
grep -q '<svg' "$out.tmp" || { echo "download did not return an SVG"; rm -f "$out.tmp"; exit 1; }
mv "$out.tmp" "$out"
echo "icon: $out"
