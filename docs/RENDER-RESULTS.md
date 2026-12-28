# Rendering upgrade: what was built and what it costs

Measured on 27 December 2026 by the main session, with all builder sessions stopped. Plan and rules: `docs/RENDER.md`.

## Pictures

| Before the wave, wet night, medium | After, same place and hour |
| --- | --- |
| ![before](img/old-wet-night.jpg) | ![after](img/new-wet-night.jpg) |

Clear day, medium, after: ![day](img/new-day.jpg)

## What each level has

| Area | Low | Medium | High |
| --- | --- | --- | --- |
| Sky by scattering, sun and moon light from the same model | yes | yes | yes |
| Haze with height and sun in-scatter, in every material | yes | yes | yes |
| Colour grading (ACES film curve, looks per hour and weather) | exposure, contrast, saturation | yes, with look-up table | yes |
| Bloom on real brightness | no | yes | yes |
| Shadows | none | 2 cascades (32 and 150 m) | 3 cascades (18, 60, 170 m), contact shadows |
| Light shafts | no | yes, while the sun or moon is near the picture | yes, also marched against the shadow map |
| Volumetric fog layer | no | no (moved, see below) | yes |
| Ambient occlusion from depth | no | no (moved, see below) | yes |
| Surfaces: relief, wear, no visible tiling, sun highlight, rooms behind windows | no | yes | yes, finer |
| Wet streets: puddles, rain rings, lamp streaks, sky reflections | as before the wave | yes, 8 nearest lamps | yes, 16 lamps and screen-space reflections |
| Light through leaves | no | no (moved, see below) | yes |
| Foliage in the wind | no | yes | yes |
| The sea: Fresnel, depth colour, foam | as before | yes | yes, with a mirror picture while the sea is in view |
| Car paint clear-coat, glass, chrome | no | yes | yes |
| GPU particles (rain, smoke, sparks, fire, explosions, dust) | 3,000, plain | 12,000 | 40,000 |
| Heat haze and distortion | no | yes | yes |
| Ground cover (grass, flowers, pebbles) | no | yes | yes, denser |
| Motion blur at speed | no | yes, strength in the settings | yes |
| Depth of field | no | staged moments only | staged moments only |

Levels change while playing, from the settings screen, without a reload.

**Not built, on purpose:** temporal anti-aliasing (people and cars have no motion vectors, so it would smear them; the
frame keeps 4x multisampling), WebGPU, a mirror picture for streets, and reflections on indoor floors (rooms use
materials outside this wave).

## Moved from medium to high after measuring

The first combined build was 2 to 21 fps slower than before on the Intel card. Three things were moved to high:
ambient occlusion (about 0.7 ms), the volumetric fog layer (0.5 to 0.7 ms; medium keeps the haze in the materials) and
light through leaves (0.5 to 0.8 ms). Smoke clouds on medium were made a little smaller, shorter and fewer, because
their size on the screen is what integrated graphics pays for.

## Frame rates: Intel UHD 730, 1920x1080, live play with the governor on

"Before" is commit `2fcb5c8` (the game as it was before the wave), run by turns with the new build in the same session
of the harness (`tools/perf/gfx.mjs scenes`). Raw tables: `tools/perf/results/`.

### Medium (before / now)

| Scene | fps | slowest 1 % of frames, ms | processor, ms | graphics card, ms | resolution scale |
| --- | --- | --- | --- | --- | --- |
| Dense city (Downtown) | 49.7 / 58.8 | 28.6 / 24.3 | 7.26 / 7.22 | 11.3 / 9.3 | 1.00 / 0.82 |
| Open road (causeway) | 49.6 / 52.5 | 29.4 / 28.1 | 6.43 / 6.81 | 11.3 / 10.0 | 0.82 / 0.82 |
| Open road (airport) | 56.4 to 56.9 / 52.9 to 53.4 | 23.3 to 24.6 / 22.3 to 22.5 | 3.5 / 3.8 | 10.0 / 11.0 | 1.00 / 1.00 |
| Fast driving (120 km/h) | 54.2 to 55.4 / 50.8 to 51.0 | 30.1 to 38.9 / 31.2 to 35.6 | 6.3 / 6.9 | 9.9 / 10.8 | 0.82 / 0.82 |
| Heavy rain at night | 54.0 / 52.2 | 27.0 / 24.6 | 5.75 / 6.97 | 9.8 / 10.0 | 0.82 / 0.82 |
| Firefight and explosions in rain | 45.0 to 55.9 / 43.7 to 44.2 | 21.5 to 31.4 / 33.9 to 34.7 | 6.5 / 7.4 | 9.8 to 13.6 / 13.3 to 13.7 | 0.67 to 0.82 / 0.82 |
| Wet Ocean Drive at night | 49.9 to 51.1 / 47.1 to 47.9 | 25.7 to 27.8 / 30.1 to 34.4 | 6.7 / 7.4 | 11.0 / 12.0 | 0.82 / 0.82 |
| The shore | 56.4 / 55.5 | 26.8 / 22.8 | 5.93 / 6.22 | 10.2 / 10.4 | 1.00 / 1.00 |

Reading it:

- Five scenes are level with before or faster; fast driving, the airport and wet Ocean Drive are about 3 fps slower,
  for about 1 ms more graphics-card time.
- In the firefight the old build's 55.9 fps was reached at resolution scale 0.67. At the same scale as the new build
  (0.82) it ran at 45.0 fps, level with the new one. The new governor switches effects off before it lowers resolution.
- Processor time rose by 0.0 to 1.2 ms a frame (limit: 1 ms; rain at night is over it by 0.2 ms).
- **The target of 55 fps in every scene on medium is not met**, and was not met before the wave either on this card:
  six of eight scenes were below 55 before, six are now. The slowest 1 percent of frames is under 25 ms in four scenes.
- Draw calls stay under 100, triangles under 190,000.

### Low (before / now)

| Scene | fps | slowest 1 % of frames, ms | graphics card, ms | draws |
| --- | --- | --- | --- | --- |
| Dense city (Downtown) | 59.9 / 59.9 | 24.0 / 23.1 | 5.9 / 7.6 | 51 / 67 |
| Open road (causeway) | 60.0 / 60.0 | 19.6 / 19.6 | 7.5 / 8.2 | 43 / 46 |
| Open road (airport) | 60.0 / 60.0 | 17.8 / 18.6 | 5.6 / 6.5 | 28 / 27 |
| Fast driving (120 km/h) | 60.0 / 59.6 | 20.5 / 31.4 | 6.8 / 7.6 | 51 / 50 |
| Heavy rain at night | 59.9 / 60.0 | 21.7 / 19.0 | 6.6 / 7.2 | 45 / 54 |
| Firefight and explosions in rain | 59.3 / 56.8 | 26.8 / 25.0 | 8.6 / 9.9 | 61 / 57 |
| Wet Ocean Drive at night | 60.0 / 59.9 | 17.3 / 21.8 | 7.2 / 7.8 | 59 / 56 |
| The shore | 60.0 / 60.0 | 19.5 / 17.2 | 5.8 / 6.5 | 23 / 24 |

Low holds 60 fps in seven of eight scenes, as before. The firefight loses 2.5 fps, which is over the limit of 1 fps
for that one scene. The picture costs 0.6 to 1.7 ms more on the graphics card, inside the room a 60 fps frame leaves.
Draw calls stay under 90.

### High

Not measured by the main session. The pipeline builder measured it on the laptop's NVIDIA RTX 4050 before the
incident below: about 60 fps in all eight scenes at 1920x1080, except one rain run at 51.6 fps with a single hitch;
the picture cost 0.6 to 1.7 ms more than before the wave. On the Intel card high ran at about 30 fps in one look.
These numbers are a builder's report, taken while other sessions shared the machine.

## Incident: black screen during testing

At 05:32 the NVIDIA card's firmware stopped answering as the card powered down after the builders' last high-level
test (kernel log: Xid 119, GSP timeout after UNLOADING_GUEST_DRIVER, then Xid 154, reset required). The display
server then waited on the dead card and the screen went black until the owner power-cycled at 06:28. The Intel
measurements were not the cause. All tools now open their browser with `intel()` of `tools/cars/shot.mjs`, which cannot reach that card
(29 December 2026, after a third fault). Do not start and stop headless tests on it.

## Regression checks on the released build

- `play.mjs` basic, drive and fight; `auto:heat` and `auto:sting` to the results screen; `story.mjs` anchor, vault and
  cross; `mp.mjs` host and guest; `voice.mjs` 48 checks: all pass. `game.systems.broken` empty, 34 systems.
- `mp.mjs` used to pick any driverless car for the guest, including one in traffic that drove off; it now picks a
  standing one.
- Builders' own checks (not repeated by the main session): each graphics setting changes its effect; textures and
  buffers return to where they were after switching every effect and level three times; a lost graphics context
  recovers; processor time for particles stays flat from 1,000 to 20,000 live particles (0.039, 0.048, 0.052 ms).

## Not checked

- High on any card by the main session; any level on a phone or tablet; Safari and Firefox.
- A rare hang of 1 to 7 s in the firefight on medium, seen by the pipeline builder in 2 of 16 runs and not again in 11
  runs with logging. Cause unknown.
- Plant shadows do not sway with the plants; tree crowns cast no shadow (the shadow mesh leaves cut-out sheets out).
- Bullet hits on wood, glass and metal and helicopter exhaust haze were not judged close up.
- A mipmap warning from the graphics driver appears now and then on a level change, with no visible effect.
