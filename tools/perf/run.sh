#!/bin/bash
# run.sh <seconds> <node script and arguments>: waits for memory, starts vite on 3142 (PORT), runs one browser, always cleans up
# ROOT=<folder> serves another copy of the project; OLDROOT=<folder> serves a second one beside it on 3143, for gfx.mjs scenes
cd "$(dirname "$(readlink -f "$0")")/../.."
for i in $(seq 1 9); do a=$(free -m | awk '/Mem:/{print $7}'); [ "$a" -ge 2500 ] && break; echo "waiting, available $a"; sleep 10; done
[ "$a" -lt 2500 ] && { echo "not enough memory"; exit 3; }
curl -s -o /dev/null http://localhost:${PORT:-3142}/ && { echo "port ${PORT:-3142} is already in use"; exit 4; }
node node_modules/vite/bin/vite.js "${ROOT:-.}" --port ${PORT:-3142} --strictPort --config "$PWD/tools/perf/vite.quiet.mjs" > "${TMPDIR:-/tmp}/nv-perf-vite.log" 2>&1 & V=$!
O=
if [ -n "$OLDROOT" ]; then
  curl -s -o /dev/null http://localhost:3143/ && { echo "port 3143 is already in use"; kill $V; exit 4; }
  [ -e "$OLDROOT/node_modules" ] || ln -s "$PWD/node_modules" "$OLDROOT/node_modules"
  CACHE="${TMPDIR:-/tmp}/nv-vite-old" node node_modules/vite/bin/vite.js "$OLDROOT" --port 3143 --strictPort --config "$PWD/tools/perf/vite.quiet.mjs" > "${TMPDIR:-/tmp}/nv-perf-vite-old.log" 2>&1 & O=$!
  export OLD=http://localhost:3143/
fi
trap 'kill $V $O 2>/dev/null; wait $V $O 2>/dev/null' EXIT
trap 'exit 130' INT TERM
for i in $(seq 1 40); do curl -s -o /dev/null http://localhost:${PORT:-3142}/ && break; sleep 0.3; done
kill -0 $V 2>/dev/null || { echo "vite did not start"; exit 5; }
T=$1; shift
timeout -k 5 $T node "$@"; echo "exit $?"
