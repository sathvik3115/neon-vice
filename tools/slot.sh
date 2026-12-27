#!/bin/bash
# One queue for heavy work on this machine: test browsers, Blender, model builds with several workers.
#   tools/slot.sh node tools/play.mjs basic      waits for one of three places and 2.5 GB of free memory, then runs
#   tools/slot.sh -x node tools/perf/...         alone: for measuring speed
# Ends a command after SLOT_MAX seconds (default 600). Dev servers do not need a place.
D=/tmp/nv-slots; mkdir -p $D; N=3; need=$N; [ "$1" = -x ] && shift || need=1
exec 9>$D/gate; flock 9
got=0; fds=()
while [ $got -lt $need ]; do
  for i in 1 2 3; do
    [ $got -ge $need ] && break; fd=$((10+i)); [[ " ${fds[*]} " == *" $fd "* ]] && continue
    eval "exec $fd>$D/$i"; if flock -n $fd; then fds+=($fd); got=$((got+1)); else eval "exec $fd>&-"; fi
  done
  [ $got -lt $need ] && sleep 1
done
until [ "$(awk '/MemAvailable/{print int($2/1024)}' /proc/meminfo)" -gt 2500 ]; do sleep 2; done
flock -u 9; exec 9>&-
timeout -k 10 "${SLOT_MAX:-600}" "$@" 11>&- 12>&- 13>&-
