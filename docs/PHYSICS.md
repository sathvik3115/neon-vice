# Physics, damage and sound of impacts (contract, 28 December 2026)

Asked for by the owner: weight, suspension, traction, momentum, believable crashes, progressive damage, materials, matching sound. Browser game on low-end machines, so a hybrid:
rigid bodies for cars near a player and for loose objects, simple movement for everything far away, dents where a car is hit. No soft bodies.

## What the audit found
| Part | Before |
|---|---|
| Cars `game/Vehicles.js` | glued to the ground at a blended angle; leave it only when fewer than two probes find ground; springs only drawn (`_suspend`); in the air level again by themselves; never roll |
| Forces | grip as a cap, no load on wheels, no gearbox force, slope gravity 22, falling 24 |
| Walls | spheres along the length, one push, spin guessed; car to car 2D |
| Damage | hp 1000, `(impact - 3.5) * 16`; at 0 always fire, then explosion |
| Loose objects `systems/props/solver.js` | real rigid bodies (box, cylinder, ball), contacts, friction, sleep; gravity 16; 7 materials with 4 sounds |
| Sound | one `crash` for every vehicle impact; `wood`, `metal`, `glass`, `thud` for objects |
| Step | follows the frame rate |

## Decisions
1. No other engine. `props/solver.js` moves to `src/physics/` and becomes the one solver; cars become bodies in it. The world stays the BVH of `world/Collision.js`.
2. One clock: fixed steps of 1/60 s, cars near a player with 2 to 4 inner steps, at most 4 steps per frame, drawing between two states. One gravity for cars and things: 9.81. Player jumps keep theirs.
3. One material table and one contact event. Nobody plays a sound or adds damage from an impact by another way.
4. Fields others read stay: `pos quat vel yaw speed slip steer grounded gear throttle brake spin hp wrecked fallen`, `simulate(dt, ctl)`, `state()/applyState()`, `events 'vehicleImpact'`. `yaw` is now read from `quat`. New: `angVel`, `wheels[i] {load, travel, contact, slipLong, slipLat, surf}`, `rpm`.

## Files and owners
| File | Holds | Owner |
|---|---|---|
| `src/physics/clock.js` | fixed steps, drawing between them | nv-move |
| `src/physics/materials.js` | wood metal sheet glass concrete stone plastic rubber dirt sand asphalt grass water plants cloth card flesh: density, friction, bounce, strength, how it breaks, sound family | nv-move |
| `src/physics/contacts.js` | `emit({ a, b, matA, matB, pos, normal, speed, slide, impulse, energy, sizeA, sizeB, kind })`, kind: touch hit scrape roll break shatter crumple topple splash | nv-move |
| `src/physics/solver.js`, `body.js` | rigid bodies, sleep, broad phase, swept test for fast things | nv-move |
| `src/physics/car.js` | wheels, springs, tyres, engine, gearbox, brakes, hull contacts | nv-move |
| `src/physics/specs.js` | numbers per class and per vehicle, from mass, size, wheelbase in `cars.json` | nv-move |
| `src/game/vehicles/Damage.js`, `src/physics/injury.js` | damage of cars by part and stage | nv-peds |
| `src/systems/props/**` | things: strengths, breaking, bending, toppling, wind, water | nv-peds |
| `src/audio/**`, `src/systems/soundscape/**`, `src/audio/impacts.js` | sound of contacts and cars | nv-audio |
| people hit, falling, getting up, slopes and stairs | `chars/Ragdoll.js`, `game/Body.js`, `game/move/**` | nv-chars |

nv-move publishes the three small files (`clock`, `materials`, `contacts`) first, so that the others can start at once.

## Cars
- Body with real inertia from mass and size, centre of mass per class (sports 0.45 m, saloon 0.55, SUV 0.7, van 0.85, truck and bus 1.1 to 1.3).
- Each wheel: ray or short sweep from its mount, spring and damper by corner load (body 1.2 to 1.8 Hz, damping 0.25 to 0.5 of critical), anti-roll bars, bump stops. Force acts where the wheel touches. A wheel without ground carries nothing: a car over an edge tips when its centre of mass has passed the support, not before and not after.
- Tyres: slip angle and slip ratio, one friction circle, grip falls gently with load, table by surface and wetness. Front, rear or all-wheel drive. Understeer, power slide, lift-off, handbrake turn, locked wheels, wheel spin.
- Engine: torque curve, 4 to 6 gears with shift time, engine braking, rolling and air drag; may not hold a slope, then rolls back. Top speed and 0 to 100 come out near `cars.json`.
- Hull: 8 to 14 contact points and a box against the world, box against box between cars, momentum shared by mass, spin from the point of impact. Rolls and lies on its roof. Turned over and still: the player can push it back (hold a key, near the car, EN and NL).
- Helps for keyboard and touch are allowed and written down: steering slower at speed, light counter-steer, traction and brake help for normal cars, off or weaker for drift. The feel decides: easy to drive at 80, honest at the limit.
- Bikes keep lean control, get the same wheels and tyres; the rider falls when it tips or hits. Trailers, boats, helicopters: forces of their own, contacts through the same events.
- Traffic on rails far away; near a player within 45 m or touched: full body until it has settled and nobody is near.
- Network: owner simulates, sends rotation speed as well; guests draw between states.

## Damage
Speed change of the body (delta-v, m/s) and energy at the place of impact, reduced by glancing angle. Zones: front, rear, sides, roof, four corners.
| Delta-v | Effect on a healthy saloon |
|---|---|
| under 1.5 | scratch or nothing |
| 1.5 to 5 | small dents, a lamp or bumper corner |
| 5 to 10 | clear dents, bumper hanging, glass cracked, wheel out of line possible |
| 10 to 17 | parts come off, radiator, steering, suspension damage |
| over 17 | engine dead likely; heavy smoke |
Parts with their own state: engine, radiator, fuel tank, gearbox, steering, brakes, four suspensions, four tyres, panels, glass, lamps, mirrors. They act: less power, pull to a side, wheel wobble, long braking, overheating after minutes.
Fire only from a hit tank or an engine burning after critical damage, chance not certainty, 20 to 60 s with warning before an explosion. Explosion otherwise only from explosives. Bullets and rockets keep their game balance. Repair shops restore by part.

## Things
Strength per kind in newton seconds, not one speed. Wood splinters along the grain, glass falls in shards, sheet metal keeps a bend (bent copy of the model), concrete gives chunks and dust, plastic cracks and slides, card crushes. Signs, lamp posts, fences, gates, small trees break off or bend by weight and speed of what hits them; big trees and walls stop a car. Wind moves only light things. Deco stays static until touched.

## Sound
`impacts.js` listens to `contacts`: pair of materials, energy to loudness, pitch and layer (light, middle, heavy), size to pitch, 4 or more takes with small changes, held sounds for scrape, slide and roll that follow speed, cool-down per pair and body, voices by distance. Cars: engine by revs and load per class, shift, intake and exhaust, tyres by surface and slip, brakes, springs, loose parts, failing engine. Doppler, muffling behind walls, rooms with their own echo. All sounds are made in code by the present bank, so all are our own.

## Budgets (medium, laptop)
Physics at most 3 ms per frame on average and 6 ms at worst with the player's car, 8 cars and 40 awake things; low half of that count. Debris 120 pieces, gone after 20 s out of sight. No allocation per step. Sounds: present memory limits.

## Tests: `tools/physics/`
Repeatable, headless, numbers written to `docs/PHYSICS-RESULTS.md`: hill up and down, start on a slope, brake on a slope, edge with one, two and three wheels and slowly past the centre, falls of 1, 3, 8 and 20 m, bumps, 0 to 100, 100 to 0, circle at rising speed, handbrake turn, wall at 20, 40, 60, 100 km/h straight and at an angle, car to car (small against heavy), roll-over and righting, 20 light hits in a row, things of every material dropped and hit, slope, pile, debris at rest, sound events per test, two browsers.
A thing counts as done when it is in the game and its test passes.
