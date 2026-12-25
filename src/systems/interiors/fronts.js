// Fronts of our own on the walls of the city: fire stations and garages with a roller door that really moves, and the
// glass doors of the malls. Drawn only near the player. fronts.open(id, seconds) lifts or slides a door for a while;
// fronts.k(id) says how far it is open. Doors that are open show a room behind them that is painted by a shader.
import * as THREE from 'three'
import { mergeGeometries } from 'three/examples/jsm/utils/BufferGeometryUtils.js'
import { WORLD_FX } from '../../world/World.js'

const SEE = 190, SLATS = 22
const _c = new THREE.Color(), UP = new THREE.Vector3(0, 1, 0)
const sq = (x, z) => x * x + z * z

function box(list, col, x0, y0, z0, x1, y1, z1) {
  const g = new THREE.BoxGeometry(x1 - x0, y1 - y0, z1 - z0); g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2)
  _c.set(col); const n = g.attributes.position.count, c = new Float32Array(n * 3)
  for (let i = 0; i < n; i++) c.set([_c.r, _c.g, _c.b], i * 3)
  g.setAttribute('color', new THREE.BufferAttribute(c, 3)); g.deleteAttribute('uv'); list.push(g)
  return list
}

function sign(text, w, h, back, ink, face) {
  const cv = document.createElement('canvas'); cv.width = 1024; cv.height = Math.round(1024 * h / w)
  const c = cv.getContext('2d'), H = cv.height
  c.fillStyle = back; c.fillRect(0, 0, 1024, H); c.strokeStyle = ink; c.lineWidth = H * 0.05; c.strokeRect(H * 0.09, H * 0.09, 1024 - H * 0.18, H * 0.82)
  const rows = text.split('\n'); let px = H / rows.length * 0.66
  c.textAlign = 'center'; c.textBaseline = 'middle'
  for (;;) { c.font = `${face} ${px}px Impact, "Arial Narrow", sans-serif`; if (px < 20 || Math.max(...rows.map(r => c.measureText(r).width)) < 1024 - H * 0.42) break; px *= 0.94 }
  c.fillStyle = ink; rows.forEach((r, i) => c.fillText(r, 512, H * (0.5 + (i - (rows.length - 1) / 2) * 0.8 / rows.length) + px * 0.04))
  const t = new THREE.CanvasTexture(cv); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 4
  return t
}

// what each kind looks like: opening [width, height] in the middle, the wall round it, its sign
const KIND = {
  fire: { w: 4.5, h: 4.1, deep: 12, wide: 8, tint: 0x9a9890, slat: 0xb8241f, engine: 1 },
  garage: { w: 4.4, h: 3.5, deep: 9, wide: 7, tint: 0x8c9098, slat: 0x9aa0a4, engine: 0 },
  mall: { w: 4.2, h: 2.75, deep: 14, wide: 14, tint: 0xf2dcd0, glass: 1, engine: 0 },
}

function frame(kind, small) {
  const l = [], K = KIND[kind], a = K.w / 2, D = 0.3
  if (kind === 'fire') {
    const br = 0xa4553f, st = 0xe9dcc4
    box(l, br, -3.4, 0, 0, -a - 0.36, 4.1, D - 0.06); box(l, st, -a - 0.36, 0, 0, -a, 4.1, D); box(l, st, a, 0, 0, a + 0.36, 4.1, D)
    box(l, br, a + 0.36, 0, 0, 4.1, 4.1, D - 0.06); box(l, br, 5.5, 0, 0, 6.2, 4.1, D - 0.06); box(l, br, 4.1, 2.5, 0, 5.5, 4.1, D - 0.06)
    box(l, br, -3.4, 4.1, 0, 6.2, 5.5, D - 0.06); box(l, st, -3.5, 4.06, 0, 6.3, 4.22, D + 0.04); box(l, st, -3.5, 5.42, 0, 6.3, 5.64, D + 0.1); box(l, 0x6a5a50, -3.45, 0, 0, -a, 0.35, D + 0.02); box(l, 0x6a5a50, a, 0, 0, 4.1, 0.35, D + 0.02); box(l, 0x6a5a50, 5.5, 0, 0, 6.25, 0.35, D + 0.02)
    // the door for people
    box(l, 0xc4242a, 4.1, 0, 0, 4.2, 2.5, D); box(l, 0xc4242a, 5.4, 0, 0, 5.5, 2.5, D); box(l, 0xc4242a, 4.1, 2.4, 0, 5.5, 2.52, D); box(l, 0xb02025, 4.2, 0, 0, 5.4, 2.4, 0.1); box(l, 0x20303a, 4.38, 1.15, 0.1, 5.22, 2.15, 0.115); box(l, 0xd8c070, 5.18, 0.95, 0.1, 5.28, 1.12, 0.2)
    for (const s of [-1, 1]) box(l, 0xf0c020, s * (a + 0.16) - 0.08, 0, D, s * (a + 0.16) + 0.08, 1.1, D + 0.02)
    box(l, 0x3a3a3e, 4.6, 2.72, D - 0.1, 5.0, 2.8, D + 0.4)
  } else if (kind === 'garage') {
    const st = 0x6c7074
    box(l, st, -a - 0.28, 0, 0, -a, K.h, 0.24); box(l, st, a, 0, 0, a + 0.28, K.h, 0.24); box(l, st, -a - 0.28, K.h, 0, a + 0.28, K.h + 0.5, 0.36)
    for (const s of [-1, 1]) box(l, 0xe8b824, s * (a + 0.14) - 0.1, 0, 0.24, s * (a + 0.14) + 0.1, 0.9, 0.27)
  } else {
    const w = 0xf6efe6, p = small ? 0xffa070 : 0xff8fb4, q = small ? 0x46b8b0 : 0x58c8c8
    for (const s of [-1, 1]) { box(l, w, s > 0 ? a : -a - 0.4, 0, 0, s > 0 ? a + 0.4 : -a, 3.0, D); box(l, p, s > 0 ? a + 0.1 : -a - 0.3, 0, D, s > 0 ? a + 0.3 : -a - 0.1, 3.0, D + 0.05) }
    box(l, w, -a - 0.4, K.h, 0, a + 0.4, 3.0, D); box(l, q, -a - 0.7, 3.0, 0, a + 0.7, 3.16, 1.5); box(l, p, -a - 0.7, 3.16, 0, a + 0.7, 3.3, 1.44)
    box(l, w, -a - 0.4, 3.3, 0, a + 0.4, 4.42, 0.16)
  }
  const g = mergeGeometries(l); for (const x of l) x.dispose(); return g
}

// the metal round one glass leaf of one by one
function leafBars() {
  const l = [], c = 0x3c4248
  for (const s of [-1, 1]) { box(l, c, s * 0.48 - 0.02, -0.5, -0.01, s * 0.48 + 0.02, 0.5, 0.03); box(l, c, -0.5, s * 0.48 - 0.02, -0.01, 0.5, s * 0.48 + 0.02, 0.03) }
  box(l, c, -0.5, -0.14, 0, 0.5, -0.11, 0.03)
  const g = mergeGeometries(l); for (const x of l) x.dispose(); return g
}

// slats from the top down, so that the ones that have rolled up can be left out of the drawing
function shutter(K) {
  const l = [], h = K.h / SLATS, a = K.w / 2
  for (let i = 0; i < SLATS; i++) { const y = K.h - (i + 1) * h; box(l, K.slat, -a, y, 0.09, a, y + h * 0.8, 0.13); box(l, _c.set(K.slat).multiplyScalar(0.55).getHex(), -a, y + h * 0.8, 0.09, a, y + h, 0.115) }
  const g = mergeGeometries(l); for (const x of l) x.dispose(); return g
}

const HOLE_V = 'varying vec3 vP; varying vec3 vE; void main() { vP = position; vE = ( inverse( modelMatrix ) * vec4( cameraPosition, 1.0 ) ).xyz; gl_Position = projectionMatrix * modelViewMatrix * vec4( position, 1.0 ); }'
const HOLE_F = `varying vec3 vP; varying vec3 vE; uniform vec3 uTint, uRoom; uniform float uEngine, uLit, uShops;
#include <common>
void main() {
  vec3 d = normalize( vP - vE ), o = vP - vec3( 0.0, 0.0, 0.0 );
  vec3 lo = vec3( - uRoom.x * 0.5, 0.0, - uRoom.z ), hi = vec3( uRoom.x * 0.5, uRoom.y, 0.0 );
  vec3 e = max( ( lo - o ) / d, ( hi - o ) / d ); float k = min( e.x, min( e.y, e.z ) );
  vec3 p = o + d * k, col = uTint;
  if ( k == e.y ) col *= p.y < 0.1 ? 0.62 : 0.85; else if ( k == e.x ) col *= 0.8;
  if ( k == e.y && p.y > 0.1 ) col += 1.4 * step( abs( abs( p.x ) - uRoom.x * 0.25 ), 0.18 ) * step( 0.35, fract( p.z * 0.4 ) );
  if ( k == e.y && p.y < 0.1 ) col = mix( col, vec3( 0.7, 0.5, 0.08 ), uEngine * step( abs( abs( p.x ) - 1.8 ), 0.06 ) );
  // rows of lit shop windows on both sides and at the end
  if ( uShops > 0.5 ) {
    if ( k == e.y && p.y < 0.1 ) col *= 0.75 + 0.35 * mod( floor( p.x ) + floor( p.z ), 2.0 );
    else if ( k != e.y ) {
      float a = k == e.x ? p.z : p.x + 40.0, n = floor( a / 3.4 ) + step( 0.0, p.x ) * 3.0, q = fract( a / 3.4 );
      vec3 c = 0.55 + 0.45 * cos( vec3( 0.0, 2.1, 4.2 ) + n * 1.9 );
      if ( p.y < 2.5 && q > 0.12 && q < 0.88 ) col = c * ( 0.5 + 0.5 * step( 0.35, fract( p.y * 1.7 ) ) * step( 0.2, fract( q * 9.0 ) ) ); else if ( p.y > 2.6 && p.y < 3.2 ) col = c * 1.5;
    }
  }
  col *= 0.45 + 0.55 * exp( p.z * 0.08 );
  // the engine that waits in there: a red nose with a windscreen and two lamps
  vec3 a = ( vec3( -1.4, 0.45, -11.0 ) - o ) / d, b = ( vec3( 1.4, 3.0, -2.4 ) - o ) / d, n = min( a, b ), f = max( a, b );
  float t0 = max( n.x, max( n.y, n.z ) ), t1 = min( f.x, min( f.y, f.z ) );
  if ( uEngine > 0.5 && t0 > 0.0 && t0 < t1 ) {
    vec3 q = o + d * t0; col = vec3( 0.55, 0.03, 0.03 ) * ( t0 == n.z ? 1.0 : 0.6 );
    if ( t0 == n.z ) { if ( q.y > 1.7 && q.y < 2.6 && abs( q.x ) < 1.2 ) col = vec3( 0.05, 0.08, 0.1 ); if ( q.y < 0.8 ) col = vec3( 0.4 ); if ( length( vec2( abs( q.x ) - 1.05, q.y - 1.15 ) ) < 0.16 ) col = vec3( 0.9 ); }
  }
  gl_FragColor = vec4( col * uLit, 1.0 );
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}`

// our own name over the borrowed one on the big mall: [x, z, yaw] of the six panels, all 7 by 8 m
const PANELS = [[891.1, -1359.6, Math.PI / 2], [789.5, -1227.4, 0], [860.2, -1228.4, 0], [757.8, -1358.9, -Math.PI / 2], [860, -1494.1, Math.PI], [789.6, -1494.4, Math.PI]]

export class Fronts {
  constructor(sys) {
    this.sys = sys; this.game = sys.game; this.list = []; this.byId = new Map(); this.t = 0; this.tex = []; this.geo = {}
    for (const p of sys.list) {
      const kind = p.type === 'fireStation' ? 'fire' : p.type === 'garage' ? 'garage' : p.type === 'mall' || p.type === 'mallSmall' ? 'mall' : null
      if (!kind) continue
      const f = { id: p.id, place: p, kind, at: p.bay || p.at, k: 0, until: 0, home: true, show: null }
      this.list.push(f); this.byId.set(p.id, f)
    }
  }

  k(id) { return this.byId.get(id)?.k || 0 }
  // everybody sees it: said by whoever opens it
  open(id, seconds = 6, tell = true) {
    const f = this.byId.get(id), now = this.sys.time
    if (!f) return
    if (f.until < now) this.game.audio?.play(f.kind === 'mall' ? 'doorSlide' : 'bayDoor'/* nv-audio */, { pos: { x: f.at[0], y: f.at[1] + 2, z: f.at[2] }, volume: f.kind === 'mall' ? 0.4 : 0.8 })
    f.until = Math.max(f.until, now + seconds)
    if (tell) this.sys.tell({ f: id, t: seconds })
  }
  engine(id, home) { const f = this.byId.get(id); if (f) f.home = home }

  _build(f) {
    const g = this.game, K = KIND[f.kind], small = f.place.type === 'mallSmall', key = f.kind + (small ? 's' : ''), G = this.geo[key] ??= { frame: frame(f.kind, small), door: K.glass ? null : shutter(K), hole: new THREE.PlaneGeometry(K.w, K.h).translate(0, K.h / 2, 0.02) }
    this.mat ??= new THREE.MeshLambertMaterial({ vertexColors: true })
    const o = f.show = new THREE.Group(), m = new THREE.Mesh(G.frame, this.mat)
    o.name = 'front-' + f.id; m.castShadow = g.quality.shadows > 0; m.receiveShadow = true
    o.add(m); o.position.set(f.at[0], f.at[1], f.at[2]); o.rotation.y = f.at[3]
    f.hole = new THREE.Mesh(G.hole, new THREE.ShaderMaterial({ vertexShader: HOLE_V, fragmentShader: HOLE_F, uniforms: { uTint: { value: new THREE.Color(K.tint) }, uRoom: { value: new THREE.Vector3(K.wide, K.glass ? 4.2 : K.h + 0.9, K.deep) }, uEngine: { value: 0 }, uShops: { value: K.glass ? 1 : 0 }, uLit: { value: 0.5 } } }))
    o.add(f.hole)
    if (K.glass) {
      this.glass ??= new THREE.MeshLambertMaterial({ color: 0x9fd0d8, transparent: true, opacity: 0.34, depthWrite: false }); this.leaf ??= new THREE.PlaneGeometry(1, 1)
      f.leaves = [-1, 1].map(s => { const q = new THREE.Mesh(this.leaf, this.glass); q.scale.set(K.w / 2, K.h, 1); q.position.set(s * K.w / 4, K.h / 2, 0.14); o.add(q); const b = new THREE.Mesh(this.bars ??= leafBars(), this.mat); b.position.z = 0.01; q.add(b); return q })
    } else { f.door = new THREE.Mesh(G.door, this.mat); f.door.receiveShadow = true; o.add(f.door) }
    const put = (text, w, h, x, y, z, back, ink, face = 'bold') => {
      const map = sign(text, w, h, back, ink, face), q = new THREE.Mesh(new THREE.PlaneGeometry(w, h), new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 }))
      q.position.set(x, y, z); o.add(q); (f.signs ??= []).push(q)
    }
    if (f.kind === 'fire') { put('FIRE STATION', 6.4, 0.95, 0.6, 4.83, 0.26, '#a01c1c', '#fff2d8'); f.lamp = new THREE.Mesh(new THREE.SphereGeometry(0.16, 10, 8), new THREE.MeshBasicMaterial({ color: 0x501010 })); f.lamp.position.set(4.8, 2.92, 0.5); o.add(f.lamp) } else if (f.kind === 'mall') {
      put(small ? 'PALMETTO ARCADE' : 'NEON POINT GALLERIA', ...(small ? [4.9, 0.98, 0, 3.86, 0.18] : [7, 1.4, 0, 5.6, 1.6]), small ? '#0f5f62' : '#3a1d5c', small ? '#ffd9a0' : '#ffb3dc')
    }
    f.solid = null
    if (f.kind === 'fire' && g.world.ready(f.at[0], f.at[2], 6)) { o.updateMatrixWorld(true); const l = []; for (const [a, b] of [[-3.4, -2.25], [2.25, 6.2]]) { const q = new THREE.BoxGeometry(b - a, 4.1, 0.26); q.translate((a + b) / 2, 2.05, 0.12); l.push(q) } const q = mergeGeometries(l).applyMatrix4(o.matrixWorld); f.solid = g.world.addCollider(q) }
    g.scene.add(o)
    this._pose(f)
  }

  _panels(on) {
    const g = this.game
    if (!on) { if (this.board) { g.scene.remove(this.board); this.board.geometry.dispose(); for (const m of this.board.material) { m.map?.dispose(); m.dispose() } this.board = null } return }
    const map = sign('NEON\nPOINT\nGALLERIA', 7.3, 9, '#3a1d5c', '#ffb3dc', 'bold'), l = []
    for (const [x, z, yaw] of PANELS) { const b = new THREE.BoxGeometry(7.3, 9, 1.9); b.rotateY(yaw); b.translate(x, 20.1, z); l.push(b) }
    const q = mergeGeometries(l); for (const b of l) b.dispose()
    for (let i = 0; i < PANELS.length; i++) for (let k = 0; k < 6; k++) q.addGroup(i * 36 + k * 6, 6, k === 4 || k === 5 ? 0 : 1)
    this.board = new THREE.Mesh(q, [new THREE.MeshLambertMaterial({ map, emissive: 0xffffff, emissiveMap: map, emissiveIntensity: 0.2 }), new THREE.MeshLambertMaterial({ color: 0x3a1d5c })])
    this.board.name = 'mall-signs'; g.scene.add(this.board)
  }

  _drop(f) {
    this.game.scene.remove(f.show)
    f.hole.material.dispose(); f.lamp?.geometry.dispose(); f.lamp?.material.dispose()
    for (const q of f.signs || []) { q.geometry.dispose(); q.material.map.dispose(); q.material.dispose() }
    if (f.solid) { this.game.world.removeCollider(f.solid); f.solid.geometry.dispose() }
    f.show = f.hole = f.door = f.leaves = f.lamp = f.signs = f.solid = null
  }

  _pose(f) {
    const K = KIND[f.kind], k = f.k * f.k * (3 - 2 * f.k)
    f.hole.visible = K.glass ? true : f.k > 0.01
    if (f.door) { const n = Math.min(SLATS, Math.floor(k * SLATS + 0.001)), per = f.door.geometry.index.count / SLATS; f.door.position.y = k * K.h; f.door.geometry.setDrawRange(0, Infinity); f.door.visible = n < SLATS; f.skip = n * per } else for (const [i, q] of f.leaves.entries()) q.position.x = (i ? 1 : -1) * K.w * (0.25 + 0.23 * k)
    // the shutters of one kind share their mesh: each says for itself which slats are left
    if (f.door) f.door.onBeforeRender = (r, s, c, geo) => { geo.drawRange.start = f.skip; geo.drawRange.count = geo.index.count - f.skip }
  }

  update(dt) {
    const g = this.game, now = this.sys.time, me = g.player.pos
    if ((this.t -= dt) <= 0) {
      this.t = 0.25
      const night = WORLD_FX.uNvNight.value, far = me.y < 300 ? sq(824 - me.x, -1360 - me.z) : 0, see = far < 520 * 520 && this.sys.byId.has('mall-1')
      if (see !== !!this.board && (see || far > 560 * 560)) this._panels(see)
      if (this.board) this.board.material[0].emissiveIntensity = 0.16 + night * 0.85
      for (const f of this.list) {
        const d = me.y > 300 ? 1e9 : sq(f.at[0] - me.x, f.at[2] - me.z)
        if (!f.show && d < SEE * SEE) { this._build(f); break }
        if (f.show && !(d < (SEE + 25) ** 2) && me.y < 300) this._drop(f)
        if (!f.show) continue
        if (f.signs) for (const q of f.signs) q.material.emissiveIntensity = 0.16 + night * 0.85
        f.hole.material.uniforms.uLit.value = KIND[f.kind].glass ? 0.5 + night * 0.25 : 0.42
        f.hole.material.uniforms.uEngine.value = f.kind === 'fire' && f.home ? 1 : 0
        // sliding doors see whoever stands in front of them
        if (f.kind === 'mall' && d < 60 * 60 && this.sys.game.routines?.isOpen?.(f.place) !== false && this._any(f, 2.6)) this.open(f.id, 1.6, false)
      }
    }
    for (const f of this.list) {
      const to = f.until > now ? 1 : 0
      if (f.k !== to) { const s = dt / (f.kind === 'mall' ? 0.7 : 2.1); f.k = to > f.k ? Math.min(1, f.k + s) : Math.max(0, f.k - s); if (f.show) this._pose(f) }
      if (f.lamp) f.lamp.material.color.setHex(f.until > now && Math.sin(now * 9) > 0 ? 0xff2a1a : 0x501010)
    }
  }

  _any(f, r) {
    const x = f.at[0] + Math.sin(f.at[3]), z = f.at[2] + Math.cos(f.at[3]), y = f.at[1], g = this.game
    for (const p of g.playerList()) if (sq(p.pos.x - x, p.pos.z - z) < r * r && Math.abs(p.pos.y - y) < 3) return true
    for (const p of g.npcs.list) if (p.alive && sq(p.pos.x - x, p.pos.z - z) < r * r && Math.abs(p.pos.y - y) < 3) return true
    return false
  }

  stop() { this._panels(false); for (const f of this.list) if (f.show) this._drop(f); for (const k in this.geo) for (const n of ['frame', 'door', 'hole']) this.geo[k][n]?.dispose(); this.mat?.dispose(); this.glass?.dispose(); this.leaf?.dispose(); this.bars?.dispose(); this.geo = {} }
}
