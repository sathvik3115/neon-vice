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
