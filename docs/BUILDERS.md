# Building a feature for Neon Vice

Read this before adding anything. Several sessions work in this checkout at once; these rules keep them apart.

## House rules

- Touch only the paths your brief names. Never edit another builder's files; if you need something from them, use
  the documented API or report the gap.
- No git commands that change state (add, commit, checkout, stash, reset). No `npm install`, no `npm run build`.
  If you truly need a package, stop and say so in your report.
- Dev server: `npx vite --port <your port> --strictPort`. Ports 3000, 3100 and 3101 belong to the lead.
- WebGL only works in headless Chromium, and only on the Intel card: open every browser through `intel()` in
  `tools/cars/shot.mjs`. The NVIDIA card has hung the whole machine. Start heavy jobs through `tools/slot.sh`
  (three at a time, waits for memory; `-x` runs alone, for speed). Serve with `NO_HMR=1` while others edit.
  Frame rates measured here are not reliable (other heavy programs run on this machine); judge cost with
  `performance.now()` around your own update instead.
- Memory is tight. This machine has 15 GB and its out-of-memory daemon has killed the whole app (and every
  session with it) twice when many builders tested at once. So: run at most one headless browser at a time, close
  it as soon as you have your screenshots or numbers (within a minute or two), stop your dev server when you are
  not testing, never leave either running while you read or edit, run at most one helper subagent at a time, and
  check `free -m` first: if "available" is under 2500, wait a minute before launching a browser.
- Keep a short running note of what is finished and what is next in `tools/preview/out/<your-name>-progress.md`,
  so an interrupted session can pick up without redoing work.
- Quick start for tests: `/?solo=freeroam&pos=676,1000&hour=22&god=1` goes straight into a match.
  `window.__nv = { game, ui, input, net }`.
- Never open, list or read anything under `~/Documents/personal/redline-rush*`.
- British English, no em dashes, no emoji, minimal comments. Every string a player can read needs English and
  Dutch: register with `addStrings('en', {...})` and `addStrings('nl', {...})` from `src/ui/i18n.js`, read with
  `t('key', vars)`.
- Everything is generated in code or from the packs in `~/Downloads/assets-rr` and `~/Downloads/assets-vc`. No
  downloads from the internet. Final character and weapon models arrive in a later version, so keep model-facing
  code behind the existing interfaces.

## World conventions

1 unit = 1 metre, Y up, sea level y = 0, +X east, +Z south. Yaw 0 faces +Z; yaw increases towards +X.
Characters are about 1.98 m tall (`CHAR_SCALE` 1.1), vehicles are 1.2 times life size (`CAR_SCALE`), as in
Vice City. The city is 2.9 by 3.7 km and streams in 128 m tiles; geometry and collision exist only near players,
so anything far away must work from the navigation grid (`game.nav`) alone.

## A feature is a system

Drop a file in `src/systems/`. It is picked up automatically (no shared file to edit):

```js
export default class Weather {
  static id = 'weather'      // unique; also the network channel name
  static order = 50          // lower runs earlier
  constructor(game) { this.game = game }   // cheap: runs at page load
  async init() {}            // optional, once, after the world manifest is loaded
  start(info) {}             // a match begins: { mode, missionId }. Create what you need.
  update(dt) {}              // every frame while a match runs (also for dead or spectating players)
  stop() {}                  // match ended: remove every object, listener, interaction and DOM node you added
  onNet(from, msg) {}        // a message sent with game.sysSend(id, msg)
  snapshot() {}              // host: state for a player who joins late (plain JSON)
  restore(data) {}           // guest: apply that state
}
```

A system that throws in `update` is switched off for the rest of the match and logged; it must never break the frame.
Keep the per-frame cost of a system under 0.5 ms on a laptop, allocate nothing per frame, and scale work with
`game.quality` (`low`, `medium`, `high`: see `src/core/Renderer.js`).

## What the game gives you

| Thing | Use |
|-------|-----|
| `game.scene`, `game.camera`, `game.renderer.three` | three.js scene, camera, WebGLRenderer |
| `game.time`, `game.sky.hour` (0 to 24), `game.sky.night` (0 to 1), `game.sky.sunDir` | clocks and light |
| `game.world.raycast(origin, dir, max, out)`, `.ground(x, z, fromY, maxDrop, out)`, `.ready(x, z, r)` | streamed collision; `ready` says whether tiles around a point are loaded |
| `game.nav.surfAt(x, z)`, `.heightAt`, `.isOpen(x, z, mask)`, `.findNear(x, z, r0, r1, mask)`, `.path(x0, z0, x1, z1)`, `.zoneAt` | whole-city 2 m grid: surface class (`SURF`, `MASK` in `src/world/Nav.js`), ground height, walls, A* |
| `game.player` (Actor), `game.local` (LocalPlayer: `body`, `inv`, `cash`), `game.playerList()`, `game.remotePlayers` | players |
| `game.npcs.spawn(kind, x, y, z, opts)`, `.list`, `.remove(npc)`, `npc.brain = (npc, dt, npcs) => {}`, `npcs.move / approach / face / sees` | NPCs (host only). A custom brain replaces the default behaviour. |
| `game.vehicles.spawn(carId, x, y, z, yaw, opts)`, `.list`, `.nearest`, `vehicle.controller = { control(v, dt) { return { throttle, steer, handbrake } } }` | vehicles; a controller drives a car the host owns |
| `game.pickups.add(kind, x, y, z, opts)` | pickups |
| `game.hurt(target, amount, { by, dir, zone, weapon })`, `game.hurtVehicle(v, amount, by)`, `game.wanted.crime(actor, points)` | damage and police heat |
| `game.events.on(name, fn)` | `matchStart`, `matchStop`, `npcHurt`, `npcKilled`, `playerHurt`, `playerDied`, `playerRespawn`, `shot`, `noise`, `vehicleEnter`, `vehicleExit`, `vehicleImpact`, `vehicleExploded`, `pickupTaken`, `wantedChanged`, `zoneChanged`, `cash`. `on` returns an unsubscribe function. You may emit your own events. |
| `game.interact.add({ pos, radius, label, canUse, onUse, hold, inVehicle })` | an "E" prompt at a place; returns a handle with `remove()` |
| `game.modal.open(id, { onClose })`, `.close()`, `.isOpen` | take the mouse and keyboard for a panel (shop, phone, dialogue). Escape closes it. |
| `game.addCash(n)`, `game.spend(n)` | money |
| `game.save.register(id, { get, set })`, `.write()` | progress in localStorage (solo and host) |
| `game.blipSources.add(fn)` | `fn(list)` pushes `{ x, z, kind, label }` onto the minimap each refresh |
| `game.sysSend(id, msg, to?)` | send to the same system on other machines (no-op in solo) |
| `game.isHost` | true in solo and for the room host: the host owns NPCs, traffic, pickups, missions, weather, time |
| `game.ui.hud.notify / banner / subtitle`, `game.ui.root` | HUD messages; mount your own panel under `ui.root` from a file in `src/ui/ext/` |
| `game.audio?.play(name, { pos, volume })` | sound; unknown names are silent, so call the name you want and report it |
| `game.fx` | particles, tracers, markers (`src/game/FX.js`) |

### Built in Phase 1 (read the code before relying on details)

| Thing | Use |
|-------|-----|
| `game.roads` (`src/world/Roads.js`) | lane graph: `nearestLane`, `laneAhead`, `route(from, to)`, `randomLanePoint`, `parkingSpot`, `junctions`, `crossings`, `lightState(junctionId, approach)` |
| `game.systems.get('traffic')` | AI traffic: `eject(vehicle, byActor)`, `adopt(vehicle, driverNpc)`, `release(vehicle)`; event `driverLeftCar` |
| `game.weather` | `state` (`clear|cloudy|overcast|rain|storm|fog`), `rain`, `wetness`, `wind`, `visibility`, `set(name, { seconds, hold })` (host), `release()`; events `weatherChanged`, `lightning` |
| `game.local.mover` | player movement: `ragdoll(impulse)`, `stagger(dirWorld, seconds)`, `state`, `stamina`, `breath`, `scripted` (true while an entry or scripted move plays), `armed` |
| `game.cam` | `cinematic({ from, to, lookAt, seconds, fov })` (promise), `release()`, `impulse(dir, amount)`, `underwater` |
| `game.knockDown(npc, impulse)` | host: floor an NPC as a ragdoll; it gets up again if alive. `npc.downT` is set while down. |
| character rig (`actor.vis`) | emotes, `sit`, `carry`, `limp`, `ride`, `lookAt`, one-shots (`vault`, `mantle`, `roll`, `stagger`, `reach`, `kick`, `block`, `dodge`, `getUp`), `ragdoll` (see `src/chars/poses.js`) |
| vehicles (`src/vehicles/CarModels.js`) | 25 models: `listCars('all')` or `listCars({ kind, service })`, `allVehiclesReady()`, `carParts`, `setCarPart`, `detachCarPart`, `setCarLights`, `setCarDamage`, `repairCar`, `carImpactZone`, `carSmokePoint`, `setCarLod`; `def.kind` is `car|bike|truck|bus|boat|heli` |
| interface | `ui.menuPanel.open({ title, items, onPick, onClose })`, `ui.phone`, `ui.hud.subtitle(speaker, text, seconds)`, `ui.hud.fade(toBlack, seconds)`, `ui.hud.letterbox(on)`, `ui.bigMap.setRoute(points)`; open `game.modal` first for panels |
| sound | many new names (`bark`, `glass`, `metal`, `wood`, `doorBuilding`, `till`, `atm`, ...), held sounds with `{ loop: true }`, `audio.setEnvironment('street'|'interior'|'hall'|'club')` |
| `game.world.addCollider(geometry, { surf })`, `.removeCollider(c)` | extra world-space collision (interiors, big props) used by every ray and capsule test |
| events | also `shove`, `horn`, `crimeWitnessed { npc, kind, pos, suspect }`, `weatherChanged`, `lightning`, `driverLeftCar` |

Each builder left a hand-over note with exact signatures in the shared notes folder
`~/.config/Claude/side-session-notes/local_3c6e5512-b952-4cad-8332-e108f3c1c5e9/` (`traffic-handover.md`,
`movement-conventions.md`, `chars-handover.md`, `ui-handover.md`, `audio-handover.md`, `cars-handover.md`,
`peds-handover.md`, `props-handover.md`, `police-handover.md`, `interiors-handover.md`, `economy-handover.md`, `combat-handover.md`, `city-handover.md`, `jobs-handover.md`). Read the ones you depend on, and leave your own there when you finish.

### Built in Phases 2 and 3 (live since commit 48f2abf)

| Thing | Where | Note to read |
| --- | --- | --- |
| Vehicle damage, fire, fuel, locks, lids, blinkers; bikes, trucks, bus, boats, helicopters; `vehicles.repair(v)`, `vehicles.refuel(v, amount)`, `game.roads.fuelStations` (`pay` hook) | `src/game/Vehicles.js`, `src/game/vehicles/`, `src/systems/traffic/places.js` | `traffic-handover.md` |
| Physical props: `game.props` (`spawn`, `impulse`, `explode`, `adopt`, `nearest`), carry, throw, drag, sit; event `propHit`; `npcs.heard(x, z, r)` for quiet noises | `src/systems/props.js`, `props/` | `props-handover.md` |
| Police and wanted level: `game.wanted` (`add`, `set`, `clear`, `info`), six stars, units, roadblocks, helicopter, arrest (`busted` event), bribes, respray call; `game.places.stations/hospitals`; ambulance and fire crews | `src/game/Wanted.js`, `src/systems/police.js`, `police/`, `src/systems/emergency.js` | `police-handover.md` |
| Interiors: `game.interiors` (`list`, `enter`, `exit`, `current`, `load`, `anchors`, `handle(kind, fn)`, `setPart`, `placeAt`), events `interiorEntered`, `interiorLeft`, `sleep`, `wardrobe` | `src/systems/interiors.js`, `interiors/`, `public/interiors/` | `interiors-handover.md` |

### Built in Phases 3 and 4 (live since commit 8d156c0)

| Thing | Where | Note to read |
| --- | --- | --- |
| Economy: bank, shops, property, garage, owned cars, phone apps (`game.phoneApps.add`), `game.skills.get(id)`, saving (`game.save.register`, written by `save.js` only) and Continue | `src/systems/economy.js`, `economy/`, `save.js`, `skills.js` | `economy-handover.md` |
| Combat: `game.combat`, events `shot` (count with `first`), `shotSeen`, `melee`, `enemyCall`, `killcam`; `game.local.handsFull`; `fires.add`, `grenades.launch`, `brains.cover`; enemies of kind `enemy` get a cover-using mind unless `npc.brain` is set | `src/systems/combat.js`, `combat/`, `src/game/Weapons.js` | `combat-handover.md` |
| City: routines (`game.routines.isOpen`), gangs and turf, `game.rep.get(faction)`, memory, `game.worldEvents.start(kind, at)`, event `worldEvent`, `gangFight` | `src/systems/city.js`, `gangs.js`, `routines.js`, `events.js` and folders | `city-handover.md` |
| Jobs and races: `game.jobs` (`active`, `start`, `quit`, `toggle`), `game.races` (`list`, `start`, `quit`), `game.progress`, `game.guide.show/hide/busy`, events `jobStarted`, `jobDone`, `raceFinished`, `packageFound`, `jumpDone`, `carDelivered` | `src/systems/jobs.js`, `races.js`, `activities.js` and folders | `jobs-handover.md` |

Rays that must see only the city skip colliders with `props === true`. `vehicleExploded` already triggers the
props explosion: do not call `props.explode` for a car as well. Distance tests that feed positions must be
written so NaN fails them (`if (!(d <= r)) continue`), because the city mesh has zero-area triangles.

Multiplayer rule: decide on the host, show everywhere. NPCs and vehicles spawned through `game.npcs` and
`game.vehicles` are already mirrored to guests. Anything else that guests must see goes through `sysSend`,
`snapshot` and `restore`. A feature that only makes sense for the local player (camera, HUD) needs none of that.

### Built in wave 4 (live since commit 413e972)

| Thing | Where | Note to read |
| --- | --- | --- |
| Story: `game.story` (`begin`, `quit`, `skip`, `retry`, `run`, `done`, `flags`, `open`, `cinema.active`, `grant`), mission and scene script format, cast | `src/systems/story.js`, `story/`, `src/chars/cast.js`, `src/game/missionTexts.js`, `tools/story.mjs` | `story-handover.md` |
| Interface: `hud.setZone`, `minimap.addArea`, map filters, weapon wheel, text fields with `strip`, previous save, statistics page | `src/ui/**` | `ui-handover.md` |
| Sound: room beds, radio stations (`]` next, `[` previous), 71 new sound names with their triggers, mix and voice budget | `src/audio/**`, `src/systems/soundscape.js`, `soundscape/` | `audio-handover.md` |
| Performance: `renderer.instances.add(scene, mesh, { far, reach })`, `game.room(job, patience)`, `world.addCollider`, `World.near`, system `settle()` and `warm()`, `renderer.height`, `QUALITY` caps, `helper.run` worker | `src/core/Instances.js`, `Post.js`, `bodies.js`, `helper.js`, `benchmark.js`, `src/world/Batches.js`, `src/game/Figures.js`, `tools/perf/` | `perf-handover.md` |

Budget since wave 4: a street view at medium is about 100 to 150 draw calls and 180,000 to 290,000 triangles.
New work may add about 15 calls and 25,000 triangles to a view and 0.3 ms script per frame. Hand an
InstancedMesh to `renderer.instances` instead of adding it to the scene, and ask `game.room` before a job
that could wait. Replace a collider by removing and adding it, never by writing into `world.colliders`.

Names: districts, brands and people are our own. Use Neonport, Neon Point, Flamingo Beach, Palm Links,
Coral Island, Pelican Island, Bayside International, Marlin Memorial Stadium and NVPD; take nothing from
an existing game or a real company.

### Built in wave 5 (live since commit 6d1de35)

| Thing | Where | Note to read |
| --- | --- | --- |
| Road works: `game.roadworks` (`sites`, `works`, `fleet`, `stats()`), `game.traffic.closures.add/remove/shut/covers`, `game.traffic.jams.stats()`, eight machinery vehicle kinds | `src/systems/roadworks.js`, `roadworks/`, `src/systems/traffic/**`, `tools/map/sites.mjs` | `roadworks-handover.md` |
| Weather events and calendar: `game.weatherEvents` (`start`, `stop`, `active`, `darkAt`, `depthAt`), `game.weather.heat`, `game.seasons` (`day`, `active`, `is`, `crowd`, `setDay`), `game.adverts`, events `season`, `weatherEvent`, `roadClosed`, `firework`; flags `?day=` and `?event=` | `src/systems/weatherEvents.js`, `seasons.js`, `adverts.js` and folders, `public/world/boards.json` | `seasons-handover.md` |
| Indoors: fire stations (`game.places.fireStations`), malls (`mall-1`, `mallSmall-1`), rooms with floors (`room.route`), police indoors, doorbells, garage doors, indoor camera, gait per surface | `src/systems/interiors/**`, `police/indoors.js`, `src/game/move/gait.js`, `CameraRig.js` | `interiors-handover.md` |
| Street life: `game.vendors`, `game.residents` (420 records that become actors near a player), conversations, chases without the player, guests' reputation | `src/systems/vendors.js`, `residents.js` and folders, `src/systems/peds/**` | `peds-handover.md` |

### Built in the polish wave

| Thing | Where | Note to read |
| --- | --- | --- |
| Character customisation: 28 options (`src/chars/custom.js`), editor on the character screen, barbers and tattoo parlours, looks saved and sent to other players | `src/chars/**`, `src/ui/screens/customise.js`, `src/systems/economy/parlours.js` | `chars-handover.md` |
| Mission places that vary, story scenes cleared of weather and calendar events, match teams named Flamingos and Kingfishers | `src/game/Missions.js`, `src/systems/story/**` | `story-handover.md` |
| Hold-ups: `economy.holdups` (tills decided by the host, saved and shared), events `holdUp` (start, alarm, gun) and `robbed` with `alarm`; officers answer talk; ice cream van in traffic | `src/systems/economy/holdups.js`, `vendors/**`, `city/talk.js`, `police/beat.js` | `peds-handover.md` |
| Engine heat (`vehicle.temp`, 1 is boiling), ropes (`game.ropes`: tow trucks, crane loads, signs, mooring lines), pooled effects (`src/core/Slots.js`), police after roadblocks | `src/game/vehicles/Engine.js`, `src/game/Ropes.js`, `src/systems/ropes.js` | `perf-handover.md`, second pass |
| Sound: buffers made on demand and dropped when unheard (`src/audio/bank.js`), wave 5 and story sounds, music moods `scene`, `tension`, `chase`, `finale` | `src/audio/**`, `src/systems/soundscape/**` | `audio-handover.md` |
| Interface: inventory (`ui.bag`, key `I`), news and calendar on the phone, map icons for wave 5 places, engine heat bar, results in each player's language | `src/ui/**` | `ui-handover.md` |

### Built after the polish wave

| Thing | Where | Note to read |
| --- | --- | --- |
| Loading that survives a cold mirror: `fetchAsset` retries in rounds, `slow.on` notice, build warms the mirror (`nv-warm-mirror`); add every new file loaded at start to that list | `src/core/assets.js`, `src/main.js`, `vite.config.js` | this file |
| Property viewing: `economy.property.view(p)`, event `propertyViewed` | `src/systems/economy/property.js` | `economy-handover.md` |
| Group voice: `net.voice` (`src/game/Voice.js`), full mesh of media calls, mic off by default, own team only in rivals, keys Y and U, settings `voice`, `voicePtt`; guests cannot send host-only messages (`HOST_ONLY` in `Net.js`) | `src/game/Voice.js`, `src/audio/comms.js`, `src/ui/voice.js`, `tools/voice.mjs` | `audio-handover.md`, Voice |
| City map and minimap: Atlas tiles from `public/world/atlas.json` (rebuild with `node tools/map/atlas.mjs`), layers, search, markers, routes; old calls kept (`minimap.addArea` takes `layer`) | `src/ui/map/**`, `tools/map/**` | `ui-handover.md` |
| Walkers: bumps are forgotten (`grid.block(x, z, now)`, `grid.forget`), `grid.hold/release/keep/unkeep`, `peds.things` for round obstacles, stands need 4 m of pavement | `src/systems/peds/**`, `src/systems/vendors/**` | `peds-handover.md` |
| Triangle budget: city cells behind buildings are not drawn (`src/core/Behind.js`, `renderer.behind.hides(box)`, movers marked in `Vehicles.js`), vehicles share `quality.carTris` nearest first (`vehicle.most`) | `src/core/Behind.js`, `src/world/Batches.js`, `src/game/Vehicles.js`, `tools/perf/**` | `perf-handover.md`, third pass |
| Rendering wave: pipeline (`renderer.post.layer`, `renderer.effects`, `renderer.grade`, `renderer.setQuality`), air (`game.sky.atmo`), surfaces (`game.surfaces`, `game.mirror`), particles (`game.particles`), ground cover | `src/core/post/**`, `src/core/Shadows.js`, `src/core/effects.js`, `src/world/atmo/**`, `src/world/materials/**`, `src/core/particles/**`, `src/systems/groundcover.js` | `docs/RENDER.md`, `docs/RENDER-RESULTS.md`, `render-pipeline.md` |

## Reporting

End with: what works (and how you checked it), what does not, every file you touched, every hook you needed that
was missing, new sound names and new strings.

## Physics, impacts and damage

One solver, one clock, one material table: `src/physics/`, contract in `docs/PHYSICS.md`, measured in `docs/PHYSICS-RESULTS.md`.

- Report an impact with `contacts.emit({ kind, a, b, matA, matB, pos, normal, speed, impulse })`. Damage, sound and particles listen
  to that; never play a crash sound or take health for a collision yourself. `v.damage()` is for bullets and blasts.
- Something new that moves or breaks: give it a material and a strength in newton seconds (`src/systems/props/kinds.js`).
- Vehicles are bodies on wheels. Lead one along a road with `v.rail = true`; `v.place()` puts one down.
- `public/world/fixtures.json` lists the posts and fences baked in the map: run `node tools/physics/fixtures.mjs` when tiles change.
- Tests without a browser: `node tools/physics/vehicles.test.mjs`, `drivers.mjs`, `things.test.mjs`; in the game: `ingame.mjs`, `two.mjs`.
