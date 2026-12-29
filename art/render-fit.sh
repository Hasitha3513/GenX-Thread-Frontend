#!/usr/bin/env bash
# From site root, build Blender shots and combine the frames into WebP sheets.
# Use 'bash art/render-fit.sh drive' to rebuild only the wheel revolutions.
set -eu
FIT_TMP=$(mktemp -d)
export FIT_TMP
trap 'rm -rf "$FIT_TMP"' EXIT
first=0
if [ "${1:-}" = drive ]; then first=33; fi
for name in bike car field freight quarry; do
  blender -b -t 7 --python-exit-code 1 -P art/fit.py -- "$name" "$first" 57
  if [ "$first" = 0 ]; then
    ffmpeg -loglevel error -y -start_number 1 -i "$FIT_TMP/$name/%d.webp" -vf 'tile=6x6:nb_frames=31:color=black@0' -frames:v 1 -c:v libwebp -quality 77 -compression_level 5 "public/fit/$name/roll.webp"
  fi
  ffmpeg -loglevel error -y -start_number 33 -i "$FIT_TMP/$name/%d.webp" -vf 'tile=6x4:nb_frames=24:color=black@0' -frames:v 1 -c:v libwebp -quality 77 -compression_level 5 "public/fit/$name/drive.webp"
done
