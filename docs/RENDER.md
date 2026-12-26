# Rendering upgrade: who builds what

Goal: a visibly richer, more realistic picture (light, air, materials, weather) that still runs smoothly in a browser on
integrated graphics. Twelve areas were asked for; this file splits them into four work packages that do not share files.

## Decisions that are fixed

- **WebGL2 with three r168 stays.** No WebGPU: the city, the cars and the people rely on GLSL patched into three's
  materials and on multi-draw, none of which ports. Features need a WebGL2 fallback or a switch.
- **The city model stays.** Nothing regenerates streets or buildings. "Procedural" means variation on top: ground cover,
  material variation, weather, light.
- **Three levels.** `game.quality` (table in `src/core/Renderer.js`) has `atmo`, `surface`, `reflect`, `particles`,
  `cascades`, `grade`. Level 0 must cost next to nothing: low has no post-processing at all (`renderer.post` is null).
- **One pipeline.** Nobody builds a second renderer, a second particle system, a second sky or a second fog.
- **Look:** realistic light and air, but the place is still a neon city by the sea: warm low sun, pink dusk, saturated
  signs at night. No grey "realism" filter.
- **No new npm packages.** New shipped data goes through `fetchAsset`, at most 500 kB per package, and is reported so it
  can be added to the mirror warm-up list in `vite.config.js`. New workers are inlined (`?worker&inline`).

## Packages and files

| Package | Session | Owns (only this session edits these) | Areas of the request |
| --- | --- | --- | --- |
| A. Pipeline | nv-cars | `src/core/Renderer.js`, `src/core/Post.js`, `src/core/Behind.js`, `src/core/benchmark.js`, new `src/core/post/**`, shadow set-up, graphics settings in `src/ui/settings.js` (marked `// gfx:`), `tools/perf/**` | 3 bloom, 7 soft shadows, 12 colour grading, adaptive quality, test harness |
| B. Air | nv-env | `src/world/Sky.js`, new `src/world/atmo/**`, `src/systems/weather.js`, `src/systems/weather/fields.js` | 2 scattering, 8 light from the sky (environment map), 10 volumetric fog, 4 light shafts |
| C. Surfaces | nv-chars | material part of `src/world/World.js` (`makeWorldMaterial`, `WORLD_FX`), new `src/world/materials/**`, `src/world/Water.js`, material functions in `src/vehicles/CarModels.js`, `src/systems/citylights.js` and `citylights/**` | 6 materials, 9 reflections, 3 emissive surfaces, 1 variation, foliage in the wind |
| D. Particles | nv-traffic | `src/game/FX.js`, `src/systems/weather/Rain.js`, new `src/core/particles/**`, new system `src/systems/groundcover.js` | 5 GPU particles, 4 smoke, 11 environment effects, 1 instanced ground cover |

Anything outside your column: a marked one-line hook at most (`// gfx:`), listed in your report. `src/world/Batches.js`
and `src/world/worldWorker.js` are frozen in this wave; ask the main session if you need a change there.

## Interfaces between packages

**A provides, first thing** (before its own features, so the others can attach):

```js
// a picture of its own, mixed into the frame before bloom and grading
const layer = renderer.post.layer({
  name: 'fog', order: 10, scale: 0.5,          // size relative to the frame
  blend: 'over',                               // 'over': rgb premultiplied, a = how much it covers; 'add': light added
  draw(three, ctx) {},                         // ctx.target is bound; draw a full-screen quad or anything else
})
layer.on = false                               // costs nothing while off
// ctx: { scene (HDR colour texture), depth (DepthTexture of the frame), camera, size (Vector2 of the layer), time, target }
renderer.post.chunks.depth                     // GLSL: float viewZ(sampler2D depth, vec2 uv) and vec3 worldAt(vec2 uv)
renderer.grade.set({ exposure, contrast, saturation, vibrance, temperature, tint, lut, lutMix })   // eased, see below
renderer.effects.has(name)                          // false when the level, a setting, the governor or ?fx=-name switched it off
```

- `?fx=-fog,-rays,-grade` switches named effects off, `?fx=none` all new ones: every package registers its effects with
  `renderer.effects.add(name, { level, cost })` and asks `has()`. This is also how costs are measured (on and off in one run).
- The governor in A switches the dearest effects off before it lowers the resolution below 0.8, and back on later.
- Emissive convention: anything meant to glow writes more than 1.0 into the HDR frame (lamps 2 to 6, neon 3 to 8, the sun
  disc more). Bloom picks by brightness only; nobody adds glow sprites to fake it.
- A keeps a copy of the depth of solid things for soft particles on levels that can afford it: `ctx.depth` is also given
  to materials through `renderer.post.solidDepth` (null where there is none; particles then fade by height instead).

**B provides:** `game.sky.atmo`, uniforms every material may bind: `uSunDir`, `uSunColor`, `uSkyColor`, `uFogColor`,
`uFogDensity`, `uFogHeight`, `uFogFall`, `uInscatter`. The fog of all materials changes in one place: B replaces three's
`fog_pars_*` and `fog_*` shader chunks before the first material is built, so a material with `fog: true` gets height
fog and sun in-scatter without knowing. B also owns `scene.environment` and how it follows the hour and the weather,
and calls `renderer.grade.set()` with the profile of the hour and weather.

**C provides:** `game.surfaces.wet` (0 to 1, from the weather), puddle and wetness in the world material, and the mirror
picture: `game.mirror.texture` and `.matrix` for anything that wants to show a reflection (the sea uses it itself).

**D provides:** `game.particles.emit(kind, pos, opts)` and `game.particles.emitter(kind, opts)` (returns `{ pos, rate, on,
remove() }`); `game.fx.*` keeps working for every existing caller and runs on the new system.

Wind is `game.sky.wx.wind` (Vector2, metres a second) for everybody.

## Budgets (this machine is the mid-range target: Intel UHD 730, 1920x1080, medium)

- Whole game with everything on: 55 fps or more in the five standard views (`tools/perf`), day, night and storm.
- Added graphics-card time on medium, measured as on minus off in the same run: A 1.0 ms, B 1.5 ms, C 2.0 ms, D 1.0 ms
  (D may reach 2.5 ms in a storm with an explosion).
- Low: at most 1 fps lost, still under 90 draw calls. Triangle limits stay (260,000 medium, ordinary day); the mirror
  picture is counted on its own and exists on high only.
- Loading: no new stall. Every new shader is in `renderer.warm`; no texture is built on the main thread for more than
  8 ms at a time.
- Memory: at most 24 MB of new textures per package on medium.
- Four sessions share one graphics card, so absolute frame rates lie while others measure. Report differences (on and
  off, alternating, in one run); the main session measures absolute numbers at the end with everything else stopped.
- High cannot be tried on a strong card here. It must run and look right; say what you could not measure.

## Working rules

- Build on what exists; read the hand-over of your area first (`perf-handover.md`, `environment-handover.md`,
  `city-handover.md`, `cars-handover.md`, `combat-handover.md`).
- Real techniques: lighting maths in shaders, depth-aware effects, GPU-side simulation. No screen overlays that only
  tint the picture.
- Every effect works at day, dusk, night, rain, storm, mist and indoors (`sky.indoor`), on foot, in a car, in a
  helicopter and under water level.
- Guests in multiplayer see the same weather and time: nothing here may depend on host-only state.
- User-facing strings in English and Dutch.
- Commit nothing. Stop your own servers. Report: what works and how it was checked, measured costs, what is not
  checked, every file touched, every hook outside your column, new data files.

## Additions after the owner's review (27 December 2026)

### Audit of ten further features

| Feature | In the game before this wave | Decision |
| --- | --- | --- |
| Ambient occlusion from the depth picture | no | **Add** (A, effect `ao`): half size, normals from depth, 6 to 8 samples on medium, depth-aware blur, darkens sky light only, applied before fog. 0.8 ms on medium or it moves to high only. |
| Screen-space reflections | no | **Add, narrowly** (C with a hook from A, effect `ssr`): wet streets, puddles and polished floors only, high only, read from the previous frame (`renderer.post.last`). Never a full-screen pass over everything. |
| Mirror picture (planar) | no | **Sea only**, high only, drawn only while the sea is in view. Streets do not get one: they are not one plane. |
| Temporal anti-aliasing | no; the frame has 4x multisampling on medium and high, the canvas its own on low | **Not as the anti-aliasing.** People and cars have no motion vectors, so it would smear them; multisampling stays. Allowed instead: blending half-size effects (occlusion, fog, shafts) over time by re-projecting with the camera only, with rejection by depth. |
| Contact shadows | no | Already in A: high, and medium if it fits. People and cars must stand on the ground, not float. |
| Day and night | yes: one game minute a second, key colours | B makes light, sky and environment follow one model, without steps. |
| Foliage in the wind | no | Already in C. |
| Weather transitions | yes: cross-fades with easing, the same for guests | Keep. Every new effect reads the blended values in `sky.wx`, never the name of the state, so nothing switches hard. |
| Heat haze and distortion | no | **Add** (A gives a layer with `blend: 'distort'`: red and green are the shift in pixels; D emits into it: explosions, fires, hot exhausts, and the road on hot afternoons). Costs nothing while nothing emits. Medium and high. |
| Motion blur | no | **Add, modest** (A, effect `motion`): camera movement only, from depth, only above a speed (fast driving, falling), 4 to 6 samples, strength in the settings, off on low. 0.4 ms on medium or high only. |
| Depth of field | no | **Add for staged moments only** (A, `renderer.focus({ distance, range, strength })`, null ends it): story talks, the character screen, results and wasted cameras. Never in ordinary play. Costs nothing while off. |

### One pipeline: rules for integration

1. **Order of a frame**, owned by A, everybody else fits in: shadow maps; mirror picture (when in view); solid things; copy of solid depth (and half-size depth, once, shared: `ctx.halfDepth`); transparent things and particles; then layers in this order: occlusion (multiplies), fog and volumetrics (over), light shafts (add), distortion; bloom; motion blur and depth of field; grading and tone mapping; interface.
2. **Nothing twice.** One half-size depth, one copy of the previous frame, one set of noise textures (`renderer.post.noise`), one shadow set-up, one sky map. Who needs one of these asks A's interface; nobody makes a private copy.
3. **Lifecycle.** Every render target, texture, geometry and material a package creates follows the frame size (`layer` does this for you), is released when its effect is switched off for good or the level changes, and survives a lost graphics context (`webglcontextlost` and `restored`).
4. **Settings are real.** Each graphics setting switches or scales the effect it names, and a test proves it (cost or picture differs).
5. **Levels change while playing.** `renderer.setQuality(level)` (A) applies a new level without leaving the match and emits `game.events` `quality`; every package rebuilds what depends on the level when it hears that. A short hitch at the moment of switching is acceptable; a reload is not.
6. **Local cost.** Effects run only where they show: the mirror while the sea is in view, volumetric fog while there is fog to march, splashes near the player, reflections while streets are wet, depth of field in staged moments, distortion while something emits.
7. **Particles are simulated on the graphics card**: motion is computed in the shader from the start state and age. No loop over live particles on the processor each frame; D proves it by showing processor time stays flat from 1,000 to 20,000 particles.
8. **Volumetric fog stays cheap**: quarter or half size, at most 12 steps on medium, jittered with noise and blended over time, joined back with depth in mind. A grid of cells (froxels) only if measured cheaper.

### Targets, measured by the main session at the end with everything else stopped

Machine: Intel UHD 730, 1920x1080. Scenes: dense city (Downtown), open road with distant scenery (causeway and airport), fast driving, heavy rain at night, many particle effects at once (firefight and explosion in rain), many reflecting surfaces (wet Ocean Drive at night, the shore).

| Level | Target |
| --- | --- |
| Low | within 1 fps of before the wave in every scene, under 90 draw calls |
| Medium | average 55 fps or more and the slowest 1 percent of frames no longer than 25 ms in every scene; resolution scale not below 0.8; processor time per frame at most 1 ms above before the wave |
| High | runs without errors and looks right; its numbers are recorded, not promised, because no strong card is available here |

Results, with the numbers from before the wave beside them, go to `docs/RENDER-RESULTS.md`. No statement about speed without a measurement.
