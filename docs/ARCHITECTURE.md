# Neon Vice — Architecture

Browser open-world action game, GTA Vice City genre, Miami 1986 setting.
Stack: Vite + vanilla JS + Three.js + PeerJS. Non-commercial.

## Systems

| File | Purpose |
|------|---------|
| `Engine.js` | Orchestrator — creates all systems, runs the game loop |
| `World.js` | Loads 6 GLB map chunks (assets-vc), BVH collision |
| `Player.js` | Local player: walk/run/jump/shoot, state serialisation |
| `RemotePlayer.js` | Interpolated remote player representation |
| `Camera.js` | Third-person spring-arm camera |
| `Input.js` | Keyboard + mouse (pointer lock) |
| `TouchControls.js` | Virtual joystick + buttons for mobile |
| `Vehicle.js` | VehicleManager + Vehicle: arcade drive, enter/exit |
| `Combat.js` | Raycast shooting, hit detection, bullet decals |
| `NetManager.js` | PeerJS host/client, state sync at 20 Hz |
| `Protocol.js` | Message type constants |
| `MissionManager.js` | Mission state machine, objectives, NPC spawning |
| `HUD.js` | Health bar, ammo, mission text, kill feed, chat |
| `Minimap.js` | Canvas 2D minimap |
| `Lobby.js` | Pre-game host/join UI |
| `Utils.js` | Math helpers, shared constants |

## Map

6 GLB chunks from `~/Downloads/assets-vc/bolum1-6.glb`.
Served from `public/maps/` via symlinks (created by `tools/setup.sh`).
Each chunk covers a Vice City district; all share world-space coordinates and stitch at origin.

| File | District |
|------|---------|
| bolum1.glb | Viceport / Escobar International |
| bolum2.glb | Ocean Beach |
| bolum3.glb | Leaf Links |
| bolum4.glb | Washington Beach |
| bolum5.glb | Little Haiti |
| bolum6.glb | Little Havana |

## Vehicles

OBJ models extracted from `~/Downloads/assets-rr/rr-cars-*.zip`.
6 car types served from `public/vehicles/`.
Rendered with metallic MeshStandardMaterial (car-paint colours).

## Networking

Peer-to-peer via PeerJS (public broker for WebRTC signalling).
Host browser is authoritative. Players broadcast position/state at 20 Hz.
Shoot events: sender → host validates → host relays damage to target.
Up to 10 players; two teams (A vs B).

## Missions

State machine in `MissionManager.js`. Each mission is an array of objectives:
- `reach` — move within radius of a waypoint
- `eliminate` — kill N targets
- `collect` — pick up an object
- `survive` — stay alive for N seconds

Both co-op (one team) and rival (two teams) modes use the same objective list.

## Asset pipeline

```
bash tools/setup.sh
```

Creates symlinks in `public/maps/` and `public/vehicles/`.
Large GLBs are tracked via Git LFS (`.gitattributes`).

## Dev

```
npm install
bash tools/setup.sh
npm run dev        # http://localhost:3000
```

## Deploy

GitHub (sathvik3115/neon-vice) → Vercel (auto-deploy on push to main).
GLBs served via Git LFS (Vercel fetches LFS objects at build time).
