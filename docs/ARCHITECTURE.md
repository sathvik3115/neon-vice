# Neon Vice: architecture

Browser open-world action game in the GTA Vice City genre, set in a 1986 Miami-style city. Solo plus peer-to-peer
multiplayer for up to 10 players in two teams. Vite, three.js, PeerJS, plain JavaScript. Non-commercial.

World convention: 1 unit = 1 metre, Y up, sea level at y = 0. Characters and vehicles face +Z at yaw 0.
On the map +X is east and +Z is south.

## Layout

| Path | Purpose |
|------|---------|
| `src/main.js` | Boot: creates UI, input and game; wires menu and lobby events to `Game` and `Net` |
| `src/core/` | `Renderer` (quality tiers, bloom, dynamic resolution), `Input` (keyboard, mouse, touch) |
| `src/world/` | `World` (tile streaming, array-texture material, collision registry), `worldWorker` (tile and texture decode, BVH build), `Sky` and `Water`, `Nav` (2 m surface grid, zones, A* paths), `Collision` |
| `src/game/` | `Game` (loop, damage routing, HUD), `Player` (local control, weapons), `Body` (capsule physics), `CameraRig`, `Actor`, `Vehicles`, `NPCs`, `Pickups`, `Wanted`, `Missions`, `Net`, `FX`, `Weapons` |
| `src/physics/` | One solver, clock, material table and contact event for vehicles, things and people (`docs/PHYSICS.md`) |
| `src/chars/` | Animated humanoid and the modelled people drawn over it (`people/`), looks, weapon and pickup models |
| `src/vehicles/CarModels.js` | Vehicle catalogue; models are fetched when first needed and dropped again |
| `src/ui/` | Menus, lobby, HUD, minimap, big map, scoreboard, touch controls, English and Dutch strings |
| `src/audio/` | Synthesised sound effects, engines, ambience and radio |
| `public/world/` | Generated world: `manifest.json`, `tiles/*.bin`, `tex/*.webp`, `map.webp`, `nav.png` |
| `public/cars/` | Vehicle GLBs, `first.json` (needed to start), `cars.json` |
| `public/{people,animals,weapons,props,plants,interiors}/` | Converted models of the packs (`docs/ASSETS.md`) |
| `tools/map/` | Map pipeline (`extract.mjs`, `analyse.mjs`, `build.mjs`) and inspection helpers |
| `tools/cars/` | Vehicle pipeline |
| `tools/physics/`, `tools/perf/` | Physics lab and game tests; speed measurements |
| `tools/play.mjs`, `tools/mp.mjs`, `tools/shot.mjs` | Headless playtests: single player scenarios, two-browser multiplayer, screenshots |

## World pipeline

Source: six GLB chunks in `~/Downloads/assets-vc` (exported at 1:100, with two near-duplicate chunks).

1. `node tools/map/extract.mjs` scales to metres, drops duplicate meshes and caches unique geometry and textures
   in `tools/map/.cache` (not in git).
2. `node tools/map/analyse.mjs` measures texture usage (writes `texinfo.json` in the cache).
3. `node tools/map/build.mjs` writes `public/world/`:
   - 128 m tiles, each a gzip file of meshopt-compressed batches, one batch per texture sheet;
   - texture sheets (WebP grids, full and half resolution) that the client turns into array textures;
   - `map.webp` (top-down map for the minimap) and `nav.png` (surface class, wall flag and ground height per 2 m).

The client streams tiles around the focus point, decodes them in workers and builds a collision BVH per tile.
Total download for the whole city is about 23 MB; the first playable area needs 2 to 4 MB.

## Multiplayer

Star topology over WebRTC data channels (PeerJS, public broker for signalling). The host's browser owns NPCs,
pickups, missions, police and the clock. Every player owns their avatar and the car they drive. Hits are decided by
the shooter and applied by the victim (or by the host for NPCs). `Net.js` lists every message type.

## Modes and missions

`Missions.js` holds the data: Free Roam, three staged missions (go to, eliminate, collect, deliver, survive) and
Last Crew Standing (no respawns, shrinking zone, bots fill in for solo and co-op). Co-op shares a pool of lives;
rivals score per stage.

## Develop and test

```
npm install
npm run dev                         # http://localhost:3000
npm run build && npx vite preview --port 3101
node tools/play.mjs auto:heat http://localhost:3101/   # plays a mission to the end
node tools/mp.mjs http://localhost:3101/               # host plus guest
```

Deploy: push to `main` on GitHub (sathvik3115/neon-vice); Vercel builds and serves `dist`.
