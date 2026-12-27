#!/bin/sh
# Cut and simplify the pack pieces again (all catalogue*.py), one at a time. usage: tools/interiors/packs/rebuild.sh
cd "$(dirname "$0")/../../.." && exec flock /tmp/nv-pack-items.lock sh -c 'python3 tools/interiors/packs/items.py && node tools/interiors/packs/reduce.mjs'
