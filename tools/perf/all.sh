#!/bin/bash
# all.sh <seconds> <script...>: run.sh on a snapshot of the shared folder as it is now, so that a half-saved file cannot spoil the run
cd "$(dirname "$(readlink -f "$0")")/../.."
D=${TMPDIR:?}/all; mkdir -p "$D"
rsync -a --delete --exclude node_modules --exclude .git --exclude dist --exclude tools/preview --exclude tools/cars/.cache ./ "$D/"
[ -e "$D/node_modules" ] || ln -s "$PWD/node_modules" "$D/node_modules"
ROOT=$D exec tools/perf/run.sh "$@"
