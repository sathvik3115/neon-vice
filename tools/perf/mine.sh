#!/bin/bash
# mine.sh: a private copy of the committed game with only the files listed in mine.txt laid over it; prints its folder
cd "$(dirname "$(readlink -f "$0")")/../.."
D=${TMPDIR:?}/mine B=$TMPDIR/now
if [ ! -d "$B" ]; then mkdir -p "$B"; git archive HEAD | tar -x -C "$B"; fi
[ -e "$B/node_modules" ] || ln -s "$PWD/node_modules" "$B/node_modules"
mkdir -p "$D"; rsync -a --delete "$B/" "$D/"
while read -r f; do [ -n "$f" ] && { mkdir -p "$D/$(dirname "$f")"; cp "$f" "$D/$f"; }; done < tools/perf/mine.txt
G=$D/src/game/Game.js
grep -q "gfx: effects, glow" "$G" || sed -i -e "s|^    const s = this.ui.settings$|&; this.renderer.applySettings(s); this.stage?.level(s.get('quality')) // gfx: effects, glow, film look, level|" \
  -e "s|this.renderer.focus = this._focus|this.renderer.around = this._focus|" -e "s|^import { World, SURF }|import { Stage } from '../core/Stage.js'\n&|" \
  -e "s|^    this.world = new World(.*|&\n    this.stage = new Stage(this)|" -e "s|^    if (!ui.bigMap?.covers) this.renderer.render(|    this.stage.update()\n&|" "$G"
echo "$D"
