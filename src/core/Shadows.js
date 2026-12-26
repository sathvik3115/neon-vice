// The shadows of the sun (or the moon, or the lamp of a room): two or three maps round the player, each a few times
// larger than the one before, so that they are sharp nearby and still there far away. Every material that three lights
// reads them, because the shared pieces of shader are replaced here before the first one is built.
import * as THREE from 'three'

const _f = new THREE.Vector3(), _d = new THREE.Vector3(), _p = new THREE.Vector4(), _q = new THREE.Vector4()
const AWAY = 300 // metres from the player to where the light is taken to stand

// reach: half the width of each map in metres. every, at: it is drawn once in so many pictures, and in which one.
// soft: width of the soft edge, push: how far a surface is moved along its normal, lift: towards the light, all in metres.
const SETS = {
  medium: { reach: [32, 150], every: [2, 4], at: [0, 1], soft: [0.08, 0.36], push: [0.05, 0.3], lift: [0.05, 0.3] },
  high: { reach: [18, 60, 170], every: [1, 2, 4], at: [0, 0, 1], soft: [0.035, 0.1, 0.36], push: [0.025, 0.07, 0.3], lift: [0.03, 0.08, 0.3] },
  one: { reach: [85], every: [2], at: [0], soft: [0.22], push: [0.2], lift: [0.2] },
  room: { reach: [11], every: [2], at: [0], soft: [0.03], push: [0.025], lift: [0.03] },
}

// Plain objects are handed to every material as they are, not copied, so these two serve all of them.
const sun = { count: 0, near: null, mid: null, far: null, midAt: new THREE.Vector4(), farAt: new THREE.Vector4(), soft: new THREE.Vector4(), lift: new THREE.Vector4() }
const push = { by: new THREE.Vector4(), edge: new THREE.Vector4() }

// The kind of shadow three is told to use only picks the shader: Basic has two maps, PCF three with softer edges. A
// renderer with another kind (chars/Preview.js) keeps three's own shadows.
const KIND = { medium: THREE.BasicShadowMap, high: THREE.PCFShadowMap }, OURS = 'defined( SHADOWMAP_TYPE_BASIC ) || defined( SHADOWMAP_TYPE_PCF )'
function teach() {
  const C = THREE.ShaderChunk
  if (C.shadowmap_pars_fragment.includes('NvSun')) return
  // each look is already the mean of four texels
  const look = (name, map, r) => `
	float ${name}( vec3 p ) {
		vec2 a = vec2( 0.38, 0.92 ) * ${r}, b = vec2( -a.y, a.x );
		float s = texture( ${map}, vec3( p.xy + a, p.z ) ) + texture( ${map}, vec3( p.xy - a, p.z ) ) + texture( ${map}, vec3( p.xy + b, p.z ) ) + texture( ${map}, vec3( p.xy - b, p.z ) );
		#ifdef SHADOWMAP_TYPE_PCF
		a = ( a + b ) * 0.36; b = vec2( -a.y, a.x );
		s = ( s + texture( ${map}, vec3( p.xy + a, p.z ) ) + texture( ${map}, vec3( p.xy - a, p.z ) ) + texture( ${map}, vec3( p.xy + b, p.z ) ) + texture( ${map}, vec3( p.xy - b, p.z ) ) ) * 0.5;
		#endif
		return s * 0.25;
	}`
  C.shadowmap_pars_fragment += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0 && ( ${OURS} )
	struct NvSun {
		int count;
		highp sampler2DShadow near; highp sampler2DShadow far;
		#ifdef SHADOWMAP_TYPE_PCF
		highp sampler2DShadow mid;
		#endif
		highp vec4 midAt; highp vec4 farAt; // from a place in the first map to the same place in this one: scale, shift of x, y, depth
		highp vec4 soft; highp vec4 lift;
	};
	uniform NvSun nvSun;
	float nvEdge( vec3 p ) { vec2 d = abs( p.xy - 0.5 ); return max( d.x, d.y ); }
	${look('nvNear', 'nvSun.near', 'nvSun.soft.x')}
	#ifdef SHADOWMAP_TYPE_PCF
	${look('nvMid', 'nvSun.mid', 'nvSun.soft.y')}
	#endif
	${look('nvFar', 'nvSun.far', 'nvSun.soft.z')}
	// Every map fades into the next one at its edge, the last one into light.
	float nvSunLight( highp vec3 p ) {
		if ( nvSun.count == 0 ) return 1.0;
		float k = smoothstep( 0.42, 0.48, nvEdge( p ) ), s = 1.0;
		if ( k < 1.0 ) s = nvNear( vec3( p.xy, p.z - nvSun.lift.x ) );
		if ( k == 0.0 ) return s;
		if ( nvSun.count == 1 ) return mix( s, 1.0, k );
		#ifdef SHADOWMAP_TYPE_PCF
		highp vec3 m = vec3( p.xy * nvSun.midAt.x + nvSun.midAt.yz, p.z + nvSun.midAt.w );
		float km = smoothstep( 0.42, 0.48, nvEdge( m ) );
		if ( km < 1.0 ) s = mix( s, nvMid( vec3( m.xy, m.z - nvSun.lift.y ) ), k );
		if ( km == 0.0 ) return s;
		k = km;
		#endif
		highp vec3 q = vec3( p.xy * nvSun.farAt.x + nvSun.farAt.yz, p.z + nvSun.farAt.w );
		float kf = smoothstep( 0.42, 0.49, nvEdge( q ) );
		if ( kf == 1.0 || q.z > 1.0 ) return mix( s, 1.0, k );
		return mix( s, mix( nvFar( vec3( q.xy, q.z - nvSun.lift.z ) ), 1.0, kf ), k );
	}
#endif
`
  const swap = (name) => { C[name] = C[name].replace(/getShadow\( directionalShadowMap\[ i \][^;]*?vDirectionalShadowCoord\[ i \] \)/, (was) => `\n#if ${OURS}\n nvSunLight( vDirectionalShadowCoord[ i ].xyz )\n#else\n ${was}\n#endif\n`) }
  swap('lights_fragment_begin'); swap('shadowmask_pars_fragment')
  C.shadowmap_pars_vertex += `
#if defined( USE_SHADOWMAP ) && NUM_DIR_LIGHT_SHADOWS > 0
	struct NvPush { highp vec4 by; highp vec4 edge; };
	uniform NvPush nvPush;
	// surfaces further out are read from a coarser map and have to be moved further
	float nvPushAt( vec3 p, float usual ) {
		#if ${OURS}
			vec2 d = abs( p.xy - 0.5 ); float e = max( d.x, d.y );
			return e < nvPush.edge.x ? nvPush.by.x : e < nvPush.edge.y ? nvPush.by.y : nvPush.by.z;
		#else
			return usual;
		#endif
	}
#endif
`
  C.shadowmap_vertex = C.shadowmap_vertex.replace('worldPosition + vec4( shadowWorldNormal * directionalLightShadows[ i ].shadowNormalBias, 0 )', 'worldPosition + vec4( shadowWorldNormal * nvPushAt( ( directionalShadowMatrix[ i ] * worldPosition ).xyz, directionalLightShadows[ i ].shadowNormalBias ), 0 )')
  for (const U of [THREE.UniformsLib.lights, ...Object.values(THREE.ShaderLib).map((s) => s.uniforms)]) if (U.directionalLightShadows) { U.nvSun = { value: sun }; U.nvPush = { value: push } }
}

export class Shadows {
  constructor(three, quality, effects) {
    this.r = three; this.effects = effects
    this.sun = null
    this.maps = []
    this.pictures = 0
    this.stats = { drawn: 0 }
    this.focus = new THREE.Vector3(); this.dir = new THREE.Vector3(0, 1, 0); this.inRoom = false; this.told = false
    teach()
    this.fit(quality)
    effects.add('cascades', { level: 1, cost: 0.4, change: () => { this.set = null } })
  }

  // maps for this quality level, also after the graphics card lost everything
  fit(quality) {
    this.q = quality; this.on = quality.shadows > 0
    for (const m of this.maps) { m.target.depthTexture.dispose(); m.target.dispose() }
    this.maps = []; this.set = null; this.used = 0; sun.count = 0
    this.r.shadowMap.enabled = this.on
    if (!this.on) return
    this.r.shadowMap.type = KIND[quality.name] ?? THREE.BasicShadowMap
    this.count = Math.max(1, Math.min(3, quality.cascades))
    for (let i = 0; i < this.count; i++) this._map(i)
    // a slot of the shader must never be empty: WebGL then refuses to draw at all
    sun.near = sun.mid = sun.far = this.maps[0].target.depthTexture
    const light = this.sun
    this.sun = null
    if (light) this.attach(light)
  }

  // the light whose shadows these are. Not needed: the first light with a shadow is taken.
  attach(light) {
    if (!this.on || this.sun === light) return
    this.sun = light
    light.castShadow = true
    const S = light.shadow, me = this
    S.mapSize.set(this.q.shadows, this.q.shadows)
    S.updateMatrices = function () { me._aim(this) }
    S.camera.near = 1; S.camera.far = AWAY * 2
    S.map = this.maps[0].target
  }

  _map(i) {
    const n = this.q.shadows, depthTexture = new THREE.DepthTexture(n, n, THREE.UnsignedShortType)
    depthTexture.compareFunction = THREE.LessEqualCompare
    depthTexture.minFilter = depthTexture.magFilter = THREE.LinearFilter
    const target = new THREE.WebGLRenderTarget(n, n, { depthTexture, format: THREE.RedFormat, minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter })
    this.r.initRenderTarget(target)
    this.maps[i] = { target, reach: 1, M: new THREE.Matrix4(), dir: new THREE.Vector3(), at: new THREE.Vector3(), anchor: new THREE.Vector3(1e9, 0, 0), drawn: false }
  }

  // where the player is and where the light comes from (both copied); before every picture
  update(focus, dir) { this.told = true; this.focus.copy(focus); this.dir.copy(dir).normalize() }

  // inside a building there is one small, sharp map. o: anything or null
  indoor(o) { this.told = true; this.inRoom = !!o }

  // Which maps are used at the moment
  _pick() {
    const name = this.inRoom ? 'room' : this.effects.has('cascades') && this.count > 1 ? this.q.name : 'one'
    if (this.set === name) return
    this.set = name
    const S = SETS[name], n = this.used = Math.min(S.reach.length, this.maps.length), last = n - 1, w = (k) => S.soft[k] / (2 * S.reach[k]), z = (k) => S.lift[k] / (AWAY * 2 - 1), full = (i) => (i === last && n > 1 ? 2 : i)
    for (let i = 0; i < n; i++) { this.maps[i].reach = S.reach[i]; this.maps[i].drawn = false }
    // in the shader the last of several is always "far"
    sun.near = this.maps[0].target.depthTexture; sun.mid = this.maps[n > 2 ? 1 : 0].target.depthTexture; sun.far = this.maps[last].target.depthTexture
    for (let i = 0; i < n; i++) { const k = full(i); sun.soft.setComponent(k, w(i)); sun.lift.setComponent(k, z(i)) }
    push.by.set(S.push[0], S.push[Math.min(1, last)], S.push[last], 0)
    push.edge.set(0.45, n > 2 ? 0.45 * S.reach[1] / S.reach[0] : n > 1 ? 1e6 : 1e6, 0, 0)
    sun.count = 0
  }

  // called in place of three's own drawing of the shadow maps; draw() is that, for one map
  render(lights, draw) {
    if (!this.on) return
    if (!this.sun) this.attach(lights.find((l) => l.isDirectionalLight) || lights[0])
    const L = this.sun
    if (!this.told) { // Sky.js as it was: it moves the light and its box itself
      this.focus.setFromMatrixPosition(L.target.matrixWorld)
      this.dir.setFromMatrixPosition(L.matrixWorld).sub(this.focus).normalize()
      this.inRoom = L.shadow.camera.right < 20 && L.shadow.camera.right > 1
    }
    this._pick()
    const S = SETS[this.set], n = this.pictures++, all = lights.length
    let drawn = 0
    for (let i = 0; i < this.used; i++) {
      const m = this.maps[i], every = i ? S.every[i] : this.q.shadowEvery, stale = !m.drawn || m.dir.dot(this.dir) < 0.99995 || m.at.distanceToSquared(this.focus) > (m.reach * 0.12) ** 2
      if (!stale && n % every !== S.at[i] % every) continue
      this.now = m
      L.shadow.map = m.target
      draw(all === 1 ? lights : [L], i)
      m.drawn = true; drawn++
    }
    this.stats.drawn += drawn
    L.shadow.map = this.maps[0].target
    if (drawn) this._join()
  }

  // Looks along the light at the player. The map moves in whole texels, counted from a place nearby: counted from the
  // middle of the city they would slide as the sun turns.
  _aim(S) {
    const m = this.now, r = m.reach, c = S.camera, t = r * 2 / this.q.shadows, z = _z.copy(this.dir), x = _x.set(0, 1, 0).cross(z).normalize(), y = _y.copy(z).cross(x), A = m.anchor, F = this.focus
    if (A.distanceToSquared(F) > 1e6) A.copy(F)
    _d.copy(F).sub(A)
    const i = Math.round(_d.dot(x) / t) * t, j = Math.round(_d.dot(y) / t) * t
    if (_d.lengthSq() > 900) A.addScaledVector(x, i).addScaledVector(y, j).addScaledVector(z, _d.dot(z)), _d.set(0, 0, 0)
    const cx = _d.lengthSq() ? i : 0, cy = _d.lengthSq() ? j : 0
    _f.copy(A).addScaledVector(x, cx).addScaledVector(y, cy).addScaledVector(z, _d.dot(z) + AWAY)
    c.matrixAutoUpdate = false
    c.matrix.makeBasis(x, y, z).setPosition(_f)
    c.position.copy(_f); c.quaternion.setFromRotationMatrix(c.matrix)
    c.matrixWorld.copy(c.matrix); c.matrixWorldInverse.copy(c.matrix).invert(); c.matrixWorldNeedsUpdate = false
    c.projectionMatrix.makeOrthographic(-r, r, r, -r, 1, AWAY * 2, c.coordinateSystem); c.projectionMatrixInverse.copy(c.projectionMatrix).invert()
    S.matrix.multiplyMatrices(c.projectionMatrix, c.matrixWorldInverse)
    S.getFrustum().setFromProjectionMatrix(S.matrix)
    m.M.copy(HALF).multiply(S.matrix)
    m.dir.copy(z); m.at.copy(F)
  }

  // how to get from a place in the first map to the same place in the others
  _join() {
    const [a, b, c] = this.maps, F = this.focus
    this.sun.shadow.matrix.copy(a.M)
    _p.set(F.x, F.y, F.z, 1).applyMatrix4(a.M)
    const to = (m, out) => { const s = a.reach / m.reach; _q.set(F.x, F.y, F.z, 1).applyMatrix4(m.M); out.set(s, _q.x - _p.x * s, _q.y - _p.y * s, _q.z - _p.z) }
    if (this.used > 2) to(b, sun.midAt)
    if (this.used > 1) to(this.used > 2 ? c : b, sun.farAt)
    sun.count = this.used
  }
}
const HALF = new THREE.Matrix4().set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1)
const _x = new THREE.Vector3(), _y = new THREE.Vector3(), _z = new THREE.Vector3()
