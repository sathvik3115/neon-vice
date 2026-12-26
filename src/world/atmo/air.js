// Light in the air: sunlight scattered once by gas (Rayleigh) and by haze (Mie), dimmed by ozone, plus a rough share for
// light scattered more than once. The same model twice: in JavaScript for the light on the city, in GLSL (AIR_GLSL) for
// the picture of the sky. Whoever changes a number changes both, which is why the numbers live here only.
// Kilometres; directions as sine of the height above the horizon and cosine of the angle to the sun.
export const A = {
  R: 6360, top: 60, eye: 0.12,
  ray: [0.0058, 0.0136, 0.0331], rayH: 8,
  mie: 0.0026, mieOut: 0.0029, mieH: 1.3, g: 0.72,
  ozone: [0.0013, 0.0034, 0.00014], ozoneAt: 25, ozoneBy: 15,
  sun: 21, again: 0.42, soften: 0.32, steps: 14,
}
const f = (n) => (Number.isInteger(n) ? n + '.0' : String(n)), v3 = (a) => `vec3( ${a.map(f).join(', ')} )`

export const AIR_GLSL = `
const vec3 airRay = ${v3(A.ray)}, airOz = ${v3(A.ozone)};
// thickness of a layer of air of scale height H from height h to the sun, seen under sine mu (after Schueler's fit)
float airChap( float h, float mu, float H ) {
  float X = ( ${f(A.R)} + h ) / H, c = 1.2533 * sqrt( X ), a = c / ( ( c - 1.0 ) * abs( mu ) + 1.0 );
  if ( mu < 0.0 ) { float s = sqrt( max( 1.0 - mu * mu, 0.0 ) ), x0 = X * s; a = 2.0 * 1.2533 * sqrt( x0 ) * exp( min( X - x0, 40.0 ) ) - a; }
  return min( a * exp( -h / H ) * H, 1e5 );
}
vec3 airDepth( float h, float mu ) {
  float q = ( ${f(A.R)} + h ) / ${f(A.R + A.ozoneAt)}, m = sqrt( max( 1.0 - q * q * ( 1.0 - mu * mu ), 0.0016 ) );
  return airRay * airChap( h, mu, ${f(A.rayH)} ) + ${f(A.mieOut)} * airChap( h, mu, ${f(A.mieH)} ) + airOz * ${f(A.ozoneBy)} * ( 1.0 - smoothstep( 10.0, 40.0, h ) ) / m;
}
vec3 airSky( float up, float sun, float mu ) {
  // the shadow of the earth is a dark wall at the horizon after sunset: softened, the haze would never match it
  up = max( up, 0.0 ); float e = clamp( -sun * 4.0, 0.0, 0.3 ); up = sqrt( up * up + e * e );
  float r = ${f(A.R + A.eye)}, b = r * up, len = sqrt( b * b + ${f((A.R + A.top) ** 2)} - r * r ) - b, was = 0.0;
  float pr = 0.0596831 * ( 1.0 + mu * mu ), gg = ${f(A.g * A.g)}, pm = 0.1193662 * ( 1.0 - gg ) * ( 1.0 + mu * mu ) / ( ( 2.0 + gg ) * pow( 1.0 + gg - ${f(2 * A.g)} * mu, 1.5 ) );
  vec3 od = vec3( 0.0 ), sum = vec3( 0.0 );
  for ( int i = 0; i < ${A.steps}; i++ ) {
    float k = ( float( i ) + 1.0 ) / ${f(A.steps)}, to = len * k * k, dt = to - was, t = was + dt * 0.5; was = to;
    float rr = sqrt( r * r + t * t + 2.0 * r * t * up ), h = rr - ${f(A.R)};
    // the sun stands lower or higher over the horizon of the place the ray has reached
    float ms = clamp( ( r * sun + t * mu ) / rr, -1.0, 1.0 );
    float dr = exp( -h / ${f(A.rayH)} ), dm = exp( -h / ${f(A.mieH)} ), dz = max( 0.0, 1.0 - abs( h - ${f(A.ozoneAt)} ) / ${f(A.ozoneBy)} );
    vec3 ext = airRay * dr + ${f(A.mieOut)} * dm + airOz * dz, half_ = od + ext * dt * 0.5, s = airDepth( h, ms );
    vec3 one = exp( -half_ - s ), many = exp( -half_ - s * ${f(A.soften)} ) * ${f(A.again)} * 0.0795775;
    sum += ( ( airRay * dr * pr + ${f(A.mie)} * dm * pm ) * one + ( airRay * dr + ${f(A.mie)} * dm ) * many ) * dt;
    od += ext * dt;
  }
  return sum * ${f(A.sun)};
}
// From light to picture: the eye opens up at twilight, bright haze is held back, and the hour lends its colours
// (uWarm low on the side of the sun, uCool above) without changing how bright the model says it is.
uniform vec4 uTune; // gain, saturation, share of the hour's colours, share of the weather's grey
uniform vec3 uWarm, uCool, uNightLow, uNightTop, uGreyLow, uGreyTop;
vec3 airGrade( vec3 c, float up, float side ) {
  const vec3 L = vec3( 0.2126, 0.7152, 0.0722 );
  c *= uTune.x; c /= 1.0 + dot( c, L ) * 0.62;
  float l = dot( c, L ), low = exp( -up * 4.5 ) * ( 0.3 + 0.7 * side );
  c = max( mix( vec3( l ), c, uTune.y ), 0.0 );
  c = mix( c, mix( uCool, uWarm, low ) * l, uTune.z );
  c += mix( uNightLow, uNightTop, sqrt( min( up * 1.25, 1.0 ) ) );
  return mix( c, mix( uGreyLow, uGreyTop, pow( smoothstep( 0.0, 0.75, up ), 0.55 ) ), uTune.w );
}`

const R = A.R, C = 1.2533
const step = (a, b, x) => { x = Math.min(1, Math.max(0, (x - a) / (b - a))); return x * x * (3 - 2 * x) }
function chap(h, mu, H) {
  const X = (R + h) / H, c = C * Math.sqrt(X)
  let a = c / ((c - 1) * Math.abs(mu) + 1)
  if (mu < 0) { const x0 = X * Math.sqrt(Math.max(1 - mu * mu, 0)); a = 2 * C * Math.sqrt(x0) * Math.exp(Math.min(X - x0, 40)) - a }
  return Math.min(a * Math.exp(-h / H) * H, 1e5)
}
const _s = [0, 0, 0]
function depth(h, mu, out) {
  const q = (R + h) / (R + A.ozoneAt), m = Math.sqrt(Math.max(1 - q * q * (1 - mu * mu), 0.0016))
  const a = chap(h, mu, A.rayH), b = A.mieOut * chap(h, mu, A.mieH), o = A.ozoneBy * (1 - step(10, 40, h)) / m
  for (let i = 0; i < 3; i++) out[i] = A.ray[i] * a + b + A.ozone[i] * o
  return out
}

// up, sun: sine of the height of the view and of the sun; mu: cosine between them. Writes red, green, blue to out.
export function airSky(up, sun, mu, out) {
  const e = Math.max(0, Math.min(0.3, -sun * 4)); up = Math.sqrt(Math.max(up, 0) ** 2 + e * e)
  const r = R + A.eye, b = r * up, len = Math.sqrt(b * b + (R + A.top) ** 2 - r * r) - b, gg = A.g * A.g
  const pr = 0.0596831 * (1 + mu * mu), pm = 0.1193662 * (1 - gg) * (1 + mu * mu) / ((2 + gg) * Math.pow(1 + gg - 2 * A.g * mu, 1.5))
  let was = 0, o0 = 0, o1 = 0, o2 = 0, s0 = 0, s1 = 0, s2 = 0
  for (let i = 0; i < A.steps; i++) {
    const k = (i + 1) / A.steps, to = len * k * k, dt = to - was, t = was + dt * 0.5
    was = to
    const rr = Math.sqrt(r * r + t * t + 2 * r * t * up), h = rr - R, ms = Math.max(-1, Math.min(1, (r * sun + t * mu) / rr))
    const dr = Math.exp(-h / A.rayH), dm = Math.exp(-h / A.mieH), dz = Math.max(0, 1 - Math.abs(h - A.ozoneAt) / A.ozoneBy)
    depth(h, ms, _s)
    for (let c = 0; c < 3; c++) {
      const e = A.ray[c] * dr + A.mieOut * dm + A.ozone[c] * dz, od = (c ? c > 1 ? o2 : o1 : o0) + e * dt * 0.5
      const one = Math.exp(-od - _s[c]), many = Math.exp(-od - _s[c] * A.soften) * A.again * 0.0795775
      const v = ((A.ray[c] * dr * pr + A.mie * dm * pm) * one + (A.ray[c] * dr + A.mie * dm) * many) * dt
      if (!c) { s0 += v; o0 += e * dt } else if (c < 2) { s1 += v; o1 += e * dt } else { s2 += v; o2 += e * dt }
    }
  }
  out[0] = s0 * A.sun; out[1] = s1 * A.sun; out[2] = s2 * A.sun
  return out
}

// what is left of sunlight on its way to the ground
export function airSun(sun, out) { depth(A.eye, sun, out); for (let i = 0; i < 3; i++) out[i] = Math.exp(-out[i]); return out }

// The hour's colours by height of the sun in degrees: gain, saturation, share, then warm and cool as red, green, blue.
// Night is not in here: it is light of its own (Sky.js) that is always there and only shows when the sun is gone.
const HOURS = [
  [-14, 9, 1.0, 0.7, 1.0, 0.30, 0.55, 0.30, 0.24, 0.80],
  [-6, 7, 1.1, 0.78, 1.0, 0.26, 0.48, 0.32, 0.20, 0.82],
  [-2.5, 2.3, 1.2, 0.86, 1.0, 0.22, 0.40, 0.48, 0.18, 0.78],
  [0.5, 0.84, 1.35, 0.88, 1.0, 0.25, 0.30, 0.60, 0.20, 0.74],
  [5, 0.46, 1.4, 0.84, 1.0, 0.33, 0.25, 0.56, 0.26, 0.80],
  [11, 0.46, 1.42, 0.64, 1.0, 0.47, 0.22, 0.36, 0.43, 0.95],
  [22, 0.58, 1.44, 0.36, 1.0, 0.86, 0.74, 0.26, 0.52, 1.0],
  [40, 0.66, 1.45, 0.5, 0.55, 0.82, 1.0, 0.24, 0.52, 1.0],
  [70, 0.66, 1.45, 0.55, 0.46, 0.78, 1.0, 0.24, 0.52, 1.0],
]
const lum = (r, g, b) => r * 0.2126 + g * 0.7152 + b * 0.0722
// el in radians; t.a: Vector4 for uTune, t.warm, t.cool: colours at luminance 1
export function airTune(el, t) {
  const d = Math.max(-14, Math.min(70, el * 57.2958))
  let i = 0
  while (i < HOURS.length - 2 && HOURS[i + 1][0] <= d) i++
  const p = HOURS[i], q = HOURS[i + 1], k = step(p[0], q[0], d), at = (n) => p[n] + (q[n] - p[n]) * k
  t.a.x = at(1); t.a.y = at(2); t.a.z = at(3)
  const wl = 1 / lum(at(4), at(5), at(6)), cl = 1 / lum(at(7), at(8), at(9))
  t.warm.setRGB(at(4) * wl, at(5) * wl, at(6) * wl); t.cool.setRGB(at(7) * cl, at(8) * cl, at(9) * cl)
}
// the same as airGrade in the shader, on an array
export function airGrade(c, up, side, t) {
  const a = t.a
  let l = 1 + lum(c[0], c[1], c[2]) * a.x * 0.62
  for (let i = 0; i < 3; i++) c[i] *= a.x / l
  l = lum(c[0], c[1], c[2])
  const low = Math.exp(-up * 4.5) * (0.3 + 0.7 * side), n = Math.sqrt(Math.min(up * 1.25, 1)), g = Math.pow(step(0, 0.75, up), 0.55)
  for (let i = 0; i < 3; i++) {
    const k = i ? i > 1 ? 'b' : 'g' : 'r', hue = t.cool[k] + (t.warm[k] - t.cool[k]) * low
    let v = Math.max(l + (c[i] - l) * a.y, 0)
    v += (hue * l - v) * a.z
    v += t.nightLow[k] + (t.nightTop[k] - t.nightLow[k]) * n
    c[i] = v + (t.greyLow[k] + (t.greyTop[k] - t.greyLow[k]) * g - v) * a.w
  }
  return c
}
