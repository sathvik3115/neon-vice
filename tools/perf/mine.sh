#!/bin/bash
# mine.sh: a private copy of the committed game with only the files listed in mine.txt laid over it; prints its folder
cd "$(dirname "$(readlink -f "$0")")/../.."
D=${TMPDIR:?}/mine B=$TMPDIR/base
if [ ! -d "$B" ]; then mkdir -p "$B"; git archive HEAD | tar -x -C "$B"; fi
[ -e "$B/node_modules" ] || ln -s "$PWD/node_modules" "$B/node_modules"
mkdir -p "$D"; rsync -a --delete "$B/" "$D/"
while read -r f; do [ -n "$f" ] && { mkdir -p "$D/$(dirname "$f")"; cp "$f" "$D/$f"; }; done < tools/perf/mine.txt
echo "$D"
