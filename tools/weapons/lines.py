# Applies the lines the new weapons need in files of other packages: lines.py <project folder>. Each is replaced once or reported.
import sys
R=sys.argv[1]+'/src/'
L=[
('chars/Humanoid.js',"const grip = armed ? WEAPON_GRIP[this.weapon] : null","const grip = armed ? this.weaponMesh?.userData.grip || WEAPON_GRIP[this.weapon] : null"),
('chars/Humanoid.js',"this._muzzle.fromArray(WEAPON_GRIP[this.weapon].muzzle)","this._muzzle.fromArray((this.weaponMesh.userData.grip || WEAPON_GRIP[this.weapon]).muzzle)"),
('systems/combat.js',"import { Marks } from","import { dress } from './combat/skins.js'\nimport { Marks } from"),
('systems/combat.js',"    for (const p of g.playerList()) wearSkins(p)\n","    for (const p of g.playerList()) wearSkins(p)\n    for (const n of g.npcs.list) if (n.vis.weaponMesh) dress(n)\n"),
('game/move/netState.js',"Math.max(0, SKINS.indexOf(a.skin || null)) * 256","skinBits(a.skin)"),
('game/move/netState.js',"actor.skin = SKINS[(f >> 8) & 3]","actor.skin = SKINS[((f >> 8) & 3) | ((f >> 10) & 60)]"),
('game/move/netState.js',"export function packMove(local) {","// the shape of the weapon: its two low bits at 256, the others from 4096 up\nconst skinBits = (s) => { const i = Math.max(0, SKINS.indexOf(s || null)); return (i & 3) * 256 + (i >> 2) * 4096 }\n\nexport function packMove(local) {"),
('game/move/netState.js',"2048 the gun is put away","2048 the gun is put away, 4096-32768 the rest of the shape"),
('game/Player.js',"    o.armed = aiming && !input.aim\n","    o.armed = aiming && !input.aim\n    o.zoom = isGun && !gun.away && !gun.swap ? w.zoom || 0 : 0\n"),
('game/CameraRig.js',"const k = this.sens * (mode === 'aim' ? 0.6 : 1)","const k = this.sens * (mode === 'aim' ? 0.6 * Math.min(1, this.camera.fov / (this.baseFov - 16)) : 1)"),
('game/CameraRig.js',"8 - (mode === 'aim' ? 16 : 0)) }\n","8 - (mode === 'aim' ? 16 : 0)) }\n    if (mode === 'aim' && opts.zoom) fov = Math.max(14, fov - opts.zoom)\n"),
('systems/combat/melee.js',"MOVES[w.id] || MOVES.fist","MOVES[likeOf(w.id)] || MOVES.fist"),
('systems/combat/melee.js',"mv.shot === 8 ? 'kick' : id === 'bat' ? 'block'","mv.shot === 8 ? 'kick' : likeOf(id) === 'bat' ? 'block'"),
('systems/combat/melee.js',"mv.shot === 8 || id === 'bat' ? 0.35","mv.shot === 8 || likeOf(id) === 'bat' ? 0.35"),
('systems/combat/melee.js',"w.id === 'bat' ? 45 : 12","likeOf(w.id) === 'bat' ? 45 : 12"),
('systems/combat/melee.js',"w.id === 'bat' ? 'wood' : 'block'","likeOf(w.id) === 'bat' ? 'wood' : 'block'"),
('systems/combat/melee.js',"knife: w.id === 'knife'","knife: likeOf(w.id) === 'knife'"),
('systems/combat.js',"w.id === 'rifle' ? 1.2","likeOf(w.id) === 'rifle' ? 1.2"),
('systems/combat.js',"import { WEAPONS, WEAPON_ORDER }","import { WEAPONS, WEAPON_ORDER, likeOf }"),
('systems/soundscape/fight.js',"weapon?.id === 'rifle'","likeOf(weapon?.id) === 'rifle'"),
('systems/soundscape/fight.js',"id = WEAPONS[weapon]?.id","id = WEAPONS[weapon] && likeOf(weapon)"),
('systems/economy/shops.js',"if (id === 'fist' || !w) continue","if (id === 'fist' || !w || w.find) continue"),
('ui/icons.js',"\nexport function icon(name) {","\nObject.assign(W, WEAPON_ICONS)\n\nexport function icon(name) {"),
('ui/icons.js',"  if (UI[n]) return icon(n)\n","  if (UI[n]) return icon(n)\n  if (WEAPON_ICONS[n]) return weaponIcon(n)\n"),
('ui/link.js',"export const WHEEL = ['fist', 'knife', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'grenade', 'molotov']\nconst KIND = { fist: 'melee', knife: 'melee', bat: 'melee', grenade: 'thrown', molotov: 'thrown' }\nconst DRIVE_BY = new Set(['pistol', 'smg'])",
"""// the places of the ring; weapons of one sort share a place
export const WHEEL = ['fist', 'knife', 'bat', 'pistol', 'smg', 'shotgun', 'rifle', 'grenade', 'molotov']
const kindOf = (id) => (WEAPONS[id].thrown ? 'thrown' : WEAPONS[id].melee ? 'melee' : 'gun')
const DRIVE_BY = new Set(WEAPON_ORDER.filter((id) => WEAPONS[id].driveBy))"""),
('ui/link.js',"    return WHEEL.map((id) => {\n      const it = inv?.items?.[id]\n      const kind = KIND[id] || 'gun'","    return WEAPON_ORDER.map((id) => {\n      const it = inv?.items?.[id]\n      const kind = kindOf(id)"),
('ui/link.js',"  choose(id) {","""  // One entry for each place: the weapon in the hand, else the one last taken from there, else the first there is.
  ring() {
    const all = this.weapons()
    return WHEEL.map((id) => {
      const sort = all.filter((w) => likeOf(w.id) === id && w.usable)
      const w = sort.find((x) => x.current) || sort.find((x) => x.id === this.took[id]) || sort[0] || all.find((x) => x.id === id)
      return Object.assign(w, { sort })
    })
  }

  choose(id) {
    this.took[likeOf(id)] = id"""),
('ui/link.js',"    this.near = false\n","    this.near = false\n    this.took = {}\n"),
('ui/link.js',"import { t, hasKey } from './i18n.js'\n","import { t, hasKey } from './i18n.js'\nimport { WEAPONS, WEAPON_ORDER, likeOf } from '../game/Weapons.js'\n"),
('ui/wheel.js',"this.list = this.ui.link.weapons()","this.list = this.ui.link.ring()"),
('ui/wheel.js',"  _turn(d) {\n    let i = this.sel\n","""  _turn(d) {
    let i = this.sel
    // first through the weapons that share this place
    const w = this.list[i], next = w?.sort[w.sort.indexOf(w) + d]
    if (next) {
      next.sort = w.sort
      this.list[i] = next
      this.cells[i].firstChild.replaceWith(weaponIcon(next.id))
      const small = this.cells[i].querySelector('small')
      if (small && next.clip !== null) small.textContent = next.clip + '/' + next.reserve
      this.sel = -1
      return this._select(i)
    }
"""),
('ui/wheel.js',"this.name.textContent = w ? w.name : ''","this.name.textContent = !w ? '' : w.sort.length > 1 ? `${w.name} ${w.sort.indexOf(w) + 1}/${w.sort.length}` : w.name"),
]
IMP=[('systems/combat/melee.js','Weapons.js'),('systems/soundscape/fight.js','Weapons.js')]
import re,io
F={}
def get(f):
    if f not in F: F[f]=open(R+f).read()
    return F[f]
for f,a,b in L:
    s=get(f)
    if b in s and a not in s.replace(b,''): print('there',f,a[:50]);continue
    if s.count(a)!=1: print('NOT APPLIED',s.count(a),f,a[:70]);continue
    F[f]=s.replace(a,b)
for f,_ in IMP:
    s=get(f)
    if 'likeOf }' not in s: F[f],n=re.subn(r"import \{ ([^}]*WEAPONS[^}]*?) \} from ('[^']*Weapons\.js')",r"import { \1, likeOf } from \2",s,1);print(f,'import',n)
s=get('ui/icons.js')
if 'weaponIcons.js' not in s: i=s.index('import ') if 'import ' in s else 0;F['ui/icons.js']=s[:i]+"import { WEAPON_ICONS } from '../chars/weaponIcons.js'\n"+s[i:]
for f,s in F.items(): open(R+f,'w').write(s)
