# Results of the physics tests

<!-- feel -->
## How driving feels (nv-move, 29 December 2026)

Arcade before realism: this replaces the targets for tyres, brakes and roll-over in PHYSICS.md. Real key presses and real frames, `tools/physics/feel.mjs`, a sedan unless named; "before" is commit b103198.

| What | Before | Now | Wanted |
| --- | --- | --- | --- |
| turn rate at 40 km/h | 0.72 rad/s | 2.18 rad/s | at least 1.6 |
| 40 km/h: 90 % of it after | 0.39 s | 0.2 s | at most 0.25 |
| 40 km/h: straight again after | 0.33 s | 0.13 s | at most 0.35 |
| 40 km/h: swings back by | 0 rad/s | 0 rad/s | below 0.1 |
| 40 km/h: slides at most | 3 deg | 12 deg |  |
| turn rate at 80 km/h | 0.56 rad/s | 1.24 rad/s | at least 1.2 |
| 80 km/h: 90 % of it after | 0.32 s | 0.15 s | at most 0.25 |
| 80 km/h: straight again after | 0.32 s | 0.15 s | at most 0.35 |
| 80 km/h: swings back by | 0.08 rad/s | 0 rad/s | below 0.1 |
| 80 km/h: slides at most | 5 deg | 1 deg |  |
| turn rate at 120 km/h | 0.47 rad/s | 0.86 rad/s | at least 0.75 |
| 120 km/h: 90 % of it after | 0.32 s | 0.13 s | at most 0.25 |
| 120 km/h: straight again after | 0.83 s | 0.13 s | at most 0.35 |
| 120 km/h: swings back by | 0.17 rad/s | 0.03 rad/s | below 0.1 |
| 120 km/h: slides at most | 7 deg | 3 deg |  |
| grass at 40 km/h: share of the road | 64 % | 89 % | at least 75 |
| grass at 80 km/h: share of the road | 77 % | 80 % | at least 75 |
| dirt at 40 km/h: share of the road | 69 % | 96 % | at least 80 |
| dirt at 80 km/h: share of the road | 80 % | 85 % | at least 80 |
| sand at 40 km/h: share of the road | 61 % | 81 % | at least 65 |
| sand at 80 km/h: share of the road | 82 % | 73 % | at least 65 |
| wet at 40 km/h: share of the road | 74 % | 94 % | at least 80 |
| wet at 80 km/h: share of the road | 84 % | 84 % | at least 80 |
| road: speed after 3 s from standing | 56 km/h | 71 km/h |  |
| grass: speed after 3 s from standing | 30 km/h | 70 km/h |  |
| sand: speed after 3 s from standing | 23 km/h | 68 km/h |  |
| climbs a grass slope of 20 degrees from standing, after 3.5 s | 15 km/h | 56 km/h | above 15 |
| 3.5 m aside at 162 km/h, two taps of 320 ms |  | 0.68 s | below 1.2 |
| most it went aside | 0.6 m | 7.7 m |  |
| points off its old way afterwards | 0.2 deg | 3 deg |  |
| handbrake turn from 65 km/h: 90 degrees after | never | 0.67 s | below 1 |
| turned in all | 70 deg | 95 deg |  |
| speed left 0.9 s later | 29 km/h | 23 km/h | above 20 |
| slide held on the throttle afterwards | 0.5 s | 1.23 s |  |
| 100 to 0 km/h | 35.5 m | 19.1 m | below 30 |
| off its line | 0 m | 0 m | below 0.3 |
| up a kerb of 16 cm, straight, 10 km/h: slowest | 10 km/h | 13 km/h | gets over |
| up a kerb of 16 cm, straight, 40 km/h: slowest | 40 km/h | 42 km/h | gets over |
| up a kerb of 16 cm, at an angle, 25 km/h: slowest | 25 km/h | 28 km/h | gets over |
| a parked small car is pushed, 4 s of throttle from standing | 10 m | 27.9 m | above 6 |
| 60 pictures a second: car against camera, steady at 100 km/h | 3.8 cm | 0.1 cm | below 1 |
| 60 pictures a second: worst picture | 4.1 cm | 0.1 cm |  |
| 60 pictures a second: pulling away through the gears | 9.1 cm | 0.2 cm | below 1 |
| 60 pictures a second: gears back while pulling | 0 | 0  | 0 |
| 40 pictures a second: car against camera, steady at 100 km/h | 1 cm | 0 cm | below 1 |
| 40 pictures a second: worst picture | 1.4 cm | 0 cm |  |
| 40 pictures a second: pulling away through the gears | 1.3 cm | 0.4 cm | below 1 |
| 40 pictures a second: gears back while pulling | 0 | 0  | 0 |
| uneven pictures: car against camera, steady at 100 km/h | 131.5 cm | 0.1 cm | below 1 |
| uneven pictures: worst picture | 132.8 cm | 0.1 cm |  |
| uneven pictures: pulling away through the gears | 72.9 cm | 1.7 cm (missed) | below 1 |
| uneven pictures: gears back while pulling | 0 | 0  | 0 |
| regent: full lock at 50, 90, 130 km/h leans at most | 1.6 deg | 3 deg | stays on its wheels |
| hauler: full lock at 50, 90, 130 km/h leans at most | 1.8 deg | 2.4 deg | stays on its wheels |
| gravelback: full lock at 50, 90, 130 km/h leans at most | 1.3 deg | 1.6 deg | stays on its wheels |
| bayline: full lock at 50, 90, 130 km/h leans at most | 1.1 deg | 1.5 deg | stays on its wheels |
| pico: turn rate at 40, 80, 120 km/h | 0.85 0.57 0.45 rad/s | 2.37 1.28 0.89 rad/s | after 0.2 0.13 0.13 s, straight after 0.13 0.13 0.12 s, slides 11 1 3 |
| stallion: turn rate at 40, 80, 120 km/h | 0.73 0.59 0.52 rad/s | 2.23 1.28 0.92 rad/s | after 0.23 0.17 0.15 s, straight after 0.12 0.15 0.3 s, slides 9 5 8 |
| kestrel: turn rate at 40, 80, 120 km/h | 0.79 0.58 0.47 rad/s | 2.41 1.27 0.88 rad/s | after 0.15 0.13 0.12 s, straight after 0.12 0.12 0.12 s, slides 9 2 3 |
| navaja: turn rate at 40, 80, 120 km/h | 0.81 0.62 0.49 rad/s | 2.4 1.28 0.89 rad/s | after 0.15 0.12 0.12 s, straight after 0.1 0.12 0.1 s, slides 7 1 3 |
| hauler: turn rate at 40, 80, 120 km/h | 0.68 0.52 0.44 rad/s | 1.87 1.22 0.86 rad/s | after 0.27 0.17 0.17 s, straight after 0.15 0.17 0.15 s, slides 13 1 3 |
| mirage: turn rate at 40, 80, 120 km/h | 0.72 0.58 0.5 rad/s | 1.98 1.21 0.88 rad/s | after 0.28 0.17 0.17 s, straight after 0.17 0.17 0.17 s, slides 13 3 5 |
| gravelback: turn rate at 40, 80, 120 km/h | 0.53 0.43 rad/s | 1.4 0.99 rad/s | after 0.25 0.22 s, straight after 0.2 0.22 s, slides 9 3 |
| bayline: turn rate at 40, 80, 120 km/h | 0.3 0.34 rad/s | 1.01 0.93 rad/s | after 0.33 0.27 s, straight after 0.2 0.23 s, slides 12 1 |
| razor: turn rate at 40, 80, 120 km/h | 0.54 0.25 0.18 rad/s | 2.28 1.19 0.79 rad/s | after 0.12 0.13 0.15 s, straight after 0.33 0.08 0.08 s, slides 9 5 3 |
| marrow: turn rate at 40, 80, 120 km/h | 0.51 0.26 0.16 rad/s | 2.19 1.14 0.76 rad/s | after 0.12 0.13 0.15 s, straight after 0.32 0.08 0.08 s, slides 9 5 3 |
| scooter: turn rate at 40, 80, 120 km/h | 0.51 0.27 rad/s | 2.33 1.23 rad/s | after 0.13 0.15 s, straight after 0.33 0.08 s, slides 9 5 |

Old expectations changed in `vehicles.test.mjs`, because they only described realism: 100 to 0 km/h (was at least 30 m, now 16 to 43 m), the same in the wet (was 44 to 75 m, now 17 to 45 m), angle of a motorcycle in the tightest circle (was 20 degrees, now 26). In `ingame.mjs` the motorcycle is put back on the road before it pulls away again.
<!-- /feel -->

<!-- sound -->
## Sound (tools/physics/sound.mjs)

45 checks, 0 failed. Nobody has listened to these sounds; the numbers say that they differ, follow force and speed, and do not flood.

- Takes recognised as their own material by numbers alone: touch 142 of 144, hit 142 of 144, heavy 142 of 144.
- 113 different mixtures for 136 pairs of materials (before: 4 sounds for all things).
- Pile-up of 1430 contacts in 2 s: 58 sounds, at most 10 started within 0.1 s, 17 different ones.
- In the lab with the real solver a saloon into a wall at 5, 12, 25, 40 and 90 km/h starts with car/bump, car/bump, car/hit, car/crash, car/wreck.
<!-- /sound -->

<!-- vehicles -->
## Vehicles (nv-move)

`node tools/physics/vehicles.test.mjs --write`, without a browser: 154 of 154 pass.

### Straight on

| Test | | Result |
|---|---|---|
| pico: 0 to 100 km/h, top speed | pass | 7.1 s (cars.json 4.9), 167 km/h (169), 0 m off line |
| regent: 0 to 100 km/h, top speed | pass | 6.9 s (cars.json 6.5), 161 km/h (162), 0 m off line |
| palmetto: 0 to 100 km/h, top speed | pass | 7.7 s (cars.json 7.3), 150 km/h (151), 0 m off line |
| hauler: 0 to 100 km/h, top speed | pass | 9.1 s (cars.json 8.7), 139 km/h (140), 0 m off line |
| stallion: 0 to 100 km/h, top speed | pass | 5.7 s (cars.json 4.1), 189 km/h (191), 0 m off line |
| kestrel: 0 to 100 km/h, top speed | pass | 4.5 s (cars.json 3.7), 200 km/h (202), 0 m off line |
| navaja: 0 to 100 km/h, top speed | pass | 3.6 s (cars.json 3.1), 214 km/h (216), 0 m off line |
| mirage: 0 to 100 km/h, top speed | pass | 8.4 s (cars.json 7.8), 153 km/h (155), 0 m off line |
| gravelback: 0 to 81 km/h, top speed | pass | 13.5 s (cars.json 12.8), 108 km/h (108), 0 m off line |
| bayline: 0 to 78 km/h, top speed | pass | 14.6 s (cars.json 14.1), 105 km/h (104), 0 m off line |
| pico: 100 to 0 km/h | pass | 35.5 m in 2.9 s |
| regent: 100 to 0 km/h | pass | 36.3 m in 2.9 s |
| palmetto: 100 to 0 km/h | pass | 36.6 m in 2.9 s |
| hauler: 100 to 0 km/h | pass | 37.5 m in 2.9 s |
| stallion: 100 to 0 km/h | pass | 34.5 m in 2.6 s |
| kestrel: 100 to 0 km/h | pass | 33.1 m in 2.5 s |
| navaja: 100 to 0 km/h | pass | 32.7 m in 2.5 s |
| mirage: 100 to 0 km/h | pass | 43.6 m in 3.4 s |
| gravelback: 100 to 0 km/h | pass | 51.2 m in 4 s |
| bayline: 100 to 0 km/h | pass | 49.1 m in 3.8 s |
| regent: 100 to 0 km/h in the wet | pass | 50.3 m |
| top speed of all 35 cars and lorries | pass | within 6 % of cars.json |

### Slopes

| Test | | Result |
|---|---|---|
| regent, 8 degrees: rolls back, held by the brake, starts uphill | pass | -7.9 m, 0.01 m, 33.9 m in 4 s |
| regent, 8 degrees: stops from 54 km/h downhill and stays | pass | 12.7 m, then 0.01 m |
| regent, 15 degrees: rolls back, held by the brake, starts uphill | pass | -15.4 m, 0.02 m, 26.2 m in 4 s |
| regent, 15 degrees: stops from 54 km/h downhill and stays | pass | 15 m, then 0.01 m |
| regent, 25 degrees: rolls back, held by the brake, starts uphill | pass | -27.2 m, 0.03 m, 12.6 m in 4 s |
| regent, 25 degrees: stops from 54 km/h downhill and stays | pass | 30.9 m, then 0.03 m |
| gravelback, 8 degrees: rolls back, held by the brake, starts uphill | pass | -7.8 m, 0.01 m, 22.8 m in 4 s |
| gravelback, 8 degrees: stops from 54 km/h downhill and stays | pass | 19.1 m, then 0.01 m |
| gravelback, 15 degrees: rolls back, held by the brake, starts uphill | pass | -16.3 m, 0.02 m, 17.9 m in 4 s |
| gravelback, 15 degrees: stops from 54 km/h downhill and stays | pass | 24.1 m, then 0.02 m |
| gravelback, 25 degrees: rolls back, held by the brake, starts uphill | pass | -28.3 m, 0.03 m, 10.3 m in 4 s |
| gravelback, 25 degrees: stops from 54 km/h downhill and stays | pass | 48 m, then 0.01 m |

### Edges

| Test | | Result |
|---|---|---|
| front wheels over, centre 0.45 m before the edge: stays | pass | leans 8 degrees |
| front wheels over, centre 0.3 m past the edge: falls | pass | down to -7.1 m |
| one wheel over: stands on three | pass | leans 8.6 degrees |
| two left wheels over, centre 0.5 m inside: stays | pass | leans 12 degrees |
| two left wheels over, centre past the edge: falls | pass | down to -6.2 m |
| three wheels and the centre over: falls | pass | down to -8 m |
| slowly past the centre: tips once the centre is over | pass | at -0.02 m past the edge |

### Falls and bumps

| Test | | Result |
|---|---|---|
| regent falls 1 m | pass | blow 0 m/s, lowest -0.18 m, bounces 0.04 m |
| navaja falls 1 m | pass | blow 2 m/s, lowest -0.16 m, bounces 0.04 m |
| gravelback falls 1 m | pass | blow 0 m/s, lowest -0.19 m, bounces 0.04 m |
| regent falls 3 m | pass | blow 6.6 m/s, lowest -0.16 m, bounces 0.04 m |
| navaja falls 3 m | pass | blow 6.6 m/s, lowest -0.16 m, bounces 0.05 m |
| gravelback falls 3 m | pass | blow 5.3 m/s, lowest -0.35 m, bounces 0.22 m |
| regent falls 8 m | pass | blow 12.8 m/s, lowest -0.15 m, bounces 0.06 m |
| navaja falls 8 m | pass | blow 12.8 m/s, lowest -0.15 m, bounces 0.07 m |
| gravelback falls 8 m | pass | blow 12.2 m/s, lowest -0.34 m, bounces 0.25 m |
| regent falls 20 m | pass | blow 33.2 m/s, lowest -0.1 m, bounces 0.4 m |
| navaja falls 20 m | pass | blow 33.4 m/s, lowest -0.07 m, bounces 0.38 m |
| gravelback falls 20 m | pass | blow 21.1 m/s, lowest -0.35 m, bounces 0.38 m |
| regent: six speed bumps at 29 km/h | pass | pitches 1.6 degrees, 0 m off line |
| regent: six speed bumps at 72 km/h | pass | pitches 0.6 degrees, 0 m off line |
| kestrel: six speed bumps at 50 km/h | pass | pitches 2.2 degrees, 0 m off line |
| bayline: six speed bumps at 43 km/h | pass | pitches 0.3 degrees, 0 m off line |
| regent: up a kerb of 15 cm at 22 km/h | pass | ends 41.2 m on, 0.15 m up |
| regent: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 79 km/h |
| regent: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 20 degrees, drives on at 69 km/h |
| regent: jump off a ramp of 25 degrees at 101 km/h | pass | 1.8 s in the air, tilts 28 degrees, drives on at 64 km/h |
| kestrel: jump off a ramp of 12 degrees at 79 km/h | pass | 1.2 s in the air, tilts 15 degrees, drives on at 92 km/h |
| kestrel: jump off a ramp of 18 degrees at 79 km/h | pass | 1.5 s in the air, tilts 22 degrees, drives on at 83 km/h |
| kestrel: jump off a ramp of 25 degrees at 101 km/h | pass | 1.9 s in the air, tilts 39 degrees, drives on at 77 km/h |
| stallion: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 85 km/h |
| stallion: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 20 degrees, drives on at 76 km/h |
| stallion: jump off a ramp of 25 degrees at 101 km/h | pass | 1.8 s in the air, tilts 28 degrees, drives on at 72 km/h |
| palmetto: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 74 km/h |
| palmetto: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 21 degrees, drives on at 62 km/h |
| palmetto: jump off a ramp of 25 degrees at 101 km/h | pass | 1.7 s in the air, tilts 28 degrees, drives on at 60 km/h |
| gravelback: jump off a ramp of 12 degrees at 79 km/h | pass | 0.9 s in the air, tilts 19 degrees, drives on at 62 km/h |
| gravelback: jump off a ramp of 18 degrees at 79 km/h | pass | 1.2 s in the air, tilts 22 degrees, drives on at 48 km/h |
| gravelback: jump off a ramp of 25 degrees at 101 km/h | pass | 1.6 s in the air, tilts 30 degrees, drives on at 43 km/h |
| marrow: jump off a ramp of 12 degrees at 79 km/h | pass | 1.2 s in the air, tilts 19 degrees, drives on at 94 km/h |
| marrow: jump off a ramp of 18 degrees at 79 km/h | pass | 1.5 s in the air, tilts 23 degrees, drives on at 85 km/h |
| marrow: jump off a ramp of 25 degrees at 101 km/h | pass | 1.9 s in the air, tilts 30 degrees, drives on at 79 km/h |

### Bends

| Test | | Result |
|---|---|---|
| pico: full lock at rising speed | pass | 29: 0.96 g, slides 14; 50: 1.01 g, slides 2; 72: 1.03 g, slides 3; 101: 1.04 g, slides 6 |
| regent: full lock at rising speed | pass | 29: 0.73 g, slides 10; 50: 0.9 g, slides 2; 72: 0.96 g, slides 4; 101: 0.98 g, slides 6 |
| palmetto: full lock at rising speed | pass | 29: 0.79 g, slides 11; 50: 0.89 g, slides 2; 72: 0.94 g, slides 4; 101: 0.96 g, slides 6 |
| hauler: full lock at rising speed | pass | 29: 0.73 g, slides 12; 50: 0.84 g, slides 2; 72: 0.9 g, slides 4; 101: 0.91 g, slides 7 |
| stallion: full lock at rising speed | pass | 29: 0.69 g, slides 9; 50: 0.9 g, slides 2; 72: 0.98 g, slides 4; 101: 0.85 g, slides 20 |
| kestrel: full lock at rising speed | pass | 29: 0.72 g, slides 6; 50: 0.98 g, slides 1; 72: 1.05 g, slides 4; 101: 1.08 g, slides 6 |
| navaja: full lock at rising speed | pass | 29: 0.76 g, slides 7; 50: 0.97 g, slides 1; 72: 1.05 g, slides 3; 101: 1.1 g, slides 5 |
| mirage: full lock at rising speed | pass | 29: 0.75 g, slides 13; 50: 0.85 g, slides 2; 72: 0.93 g, slides 5; 101: 0.91 g, slides 10 |
| gravelback: full lock at rising speed | pass | 29: 0.55 g, slides 8; 50: 0.65 g, slides 3; 72: 0.69 g, slides 6; 101: 0.71 g, slides 7 |
| bayline: full lock at rising speed | pass | 29: 0.42 g, slides 11; 50: 0.56 g, slides 2; 72: 0.66 g, slides 4; 101: 0.71 g, slides 6 |
| police: full lock at rising speed | pass | 29: 0.82 g, slides 12; 50: 0.93 g, slides 2; 72: 0.99 g, slides 3; 101: 1.01 g, slides 5 |
| regent: handbrake turn at 65 km/h | pass | 84 degrees in 1.2 s, steady 0 |
| regent: slalom at 94 km/h | pass | slides 8 degrees, straight again |
| kestrel: handbrake turn at 65 km/h | pass | 97 degrees in 1.2 s, steady 0 |
| kestrel: slalom at 94 km/h | pass | slides 9 degrees, straight again |
| stallion: handbrake turn at 65 km/h | pass | 93 degrees in 1.2 s, steady 0 |
| stallion: slalom at 94 km/h | pass | slides 9 degrees, straight again |
| hauler: handbrake turn at 65 km/h | pass | 86 degrees in 1.2 s, steady 0 |
| hauler: slalom at 94 km/h | pass | slides 8 degrees, straight again |
| gravelback: handbrake turn at 65 km/h | pass | 61 degrees in 1.2 s, steady 0 |
| gravelback: slalom at 94 km/h | pass | slides 7 degrees, straight again |
| stallion: power slide out of a slow bend | pass | slides 21 degrees |

### Walls

| Test | | Result |
|---|---|---|
| regent into a 4 cm wall, 20 km/h at 0 degrees | pass | blow 4.8 of 5.6 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 20 km/h at 45 degrees | pass | blow 2.7 of 3.9 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 20 km/h at 70 degrees | pass | blow 0 of 1.9 m/s, leaves with 7 km/h |
| regent into a 4 cm wall, 40 km/h at 0 degrees | pass | blow 12.3 of 11.1 m/s, leaves with 2 km/h |
| regent into a 4 cm wall, 40 km/h at 45 degrees | pass | blow 8.2 of 7.9 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 40 km/h at 70 degrees | pass | blow 2 of 3.8 m/s, leaves with 28 km/h |
| regent into a 4 cm wall, 60 km/h at 0 degrees | pass | blow 18.7 of 16.7 m/s, leaves with 5 km/h |
| regent into a 4 cm wall, 60 km/h at 45 degrees | pass | blow 12.5 of 11.8 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 60 km/h at 70 degrees | pass | blow 3.2 of 5.7 m/s, leaves with 43 km/h |
| regent into a 4 cm wall, 100 km/h at 0 degrees | pass | blow 31.4 of 27.8 m/s, leaves with 9 km/h |
| regent into a 4 cm wall, 100 km/h at 45 degrees | pass | blow 21.2 of 19.6 m/s, leaves with 16 km/h |
| regent into a 4 cm wall, 100 km/h at 70 degrees | pass | blow 5.6 of 9.5 m/s, leaves with 72 km/h |
| regent into a 4 cm wall, 200 km/h at 0 degrees | pass | blow 62.9 of 55.6 m/s, leaves with 19 km/h |
| regent into a 4 cm wall, 200 km/h at 45 degrees | pass | blow 42.4 of 39.3 m/s, leaves with 69 km/h |
| regent into a 4 cm wall, 200 km/h at 70 degrees | pass | blow 11.2 of 19 m/s, leaves with 136 km/h |
| regent into a thin post between its lamps, 50 km/h | pass | blow 15 m/s, turned 9 degrees |

### Car against car

| Test | | Result |
|---|---|---|
| regent and regent, into the back of a standing one | pass | change of speed 8.4 and 8.4 m/s, momentum kept to 0.12 m/s |
| regent and regent, head on | pass | change of speed 17 and 17 m/s, momentum kept to 0 m/s |
| pico and gravelback, small and heavy head on | pass | change of speed 29.5 and 4.3 m/s, momentum kept to 0.05 m/s |
| gravelback and pico, heavy into a small standing one | pass | change of speed 2.1 and 14.7 m/s, momentum kept to 0.12 m/s |
| regent and regent, head on at 108 km/h each | pass | change of speed 34 and 34 m/s, momentum kept to 0 m/s |
| regent into the side of another, off its middle | pass | the other one is turned 64 degrees |
| 20 light knocks in a row | pass | hardest 0.74 m/s, pushed 1.08 m |

### Turned over

| Test | | Result |
|---|---|---|
| hauler slides sideways into a kerb of 35 cm at 100 km/h | pass | rolls 179 degrees |
| regent on its side: lies still, can be pushed back | pass | lies at 103 degrees, up again after 1.4 s |
| regent on its roof: lies still, can be pushed back | pass | lies at 180 degrees, up again after 1.9 s |
| hauler on its side: lies still, can be pushed back | pass | lies at 90 degrees, up again after 1.4 s |
| hauler on its roof: lies still, can be pushed back | pass | lies at 180 degrees, up again after 2 s |
| navaja dropped on its side | pass | comes down on its wheels by itself |
| navaja on its roof: lies still, can be pushed back | pass | lies at 180 degrees, up again after 1.9 s |
| gravelback on its side: lies still, can be pushed back | pass | lies at 90 degrees, up again after 1.5 s |
| gravelback on its roof: lies still, can be pushed back | pass | lies at 180 degrees, up again after 2 s |
| bayline on its side: lies still, can be pushed back | pass | lies at 90 degrees, up again after 1.5 s |
| bayline on its roof: lies still, can be pushed back | pass | lies at 180 degrees, up again after 2 s |

### Motorcycles

| Test | | Result |
|---|---|---|
| razor: sprint, top speed, brakes | pass | 3.6 s to 100, 220 km/h, front wheel up 5 degrees, stops in 186 m |
| razor: bends | pass | 22: leans 38, 0.75 g; 50: leans 44, 0.89 g; 90: leans 44, 0.9 g |
| razor: fallen, slides and lies | pass | at 72 degrees after 34 m |
| marrow: sprint, top speed, brakes | pass | 5 s to 100, 167 km/h, front wheel up 2 degrees, stops in 89 m |
| marrow: bends | pass | 22: leans 36, 0.65 g; 50: leans 42, 0.82 g; 90: leans 42, 0.83 g |
| marrow: fallen, slides and lies | pass | at 61 degrees after 49 m |
| scooter: sprint, top speed, brakes | pass | 6.3 s to 73, 96 km/h, front wheel up 5 degrees, stops in 41 m |
| scooter: bends | pass | 22: leans 35, 0.7 g; 50: leans 44, 0.84 g; 90: leans 43, 0.85 g |
| scooter: fallen, slides and lies | pass | at 67 degrees after 33 m |
| classic: sprint, top speed, brakes | pass | 5.8 s to 100, 153 km/h, front wheel up 4 degrees, stops in 98 m |
| classic: bends | pass | 22: leans 35, 0.71 g; 50: leans 42, 0.85 g; 90: leans 42, 0.86 g |
| classic: fallen, slides and lies | pass | at 65 degrees after 35 m |
| naked: sprint, top speed, brakes | pass | 3.9 s to 100, 195 km/h, front wheel up 4 degrees, stops in 142 m |
| naked: bends | pass | 22: leans 38, 0.74 g; 50: leans 44, 0.88 g; 90: leans 44, 0.89 g |
| naked: fallen, slides and lies | pass | at 68 degrees after 36 m |
| quad: sprint, top speed, brakes | pass | 6.9 s to 73, 96 km/h, front wheel up 3 degrees, stops in 34 m |
| quad: bends | pass | 22: leans 0, 0.72 g; 50: leans 0, 0.96 g; 90: leans 0, 0.94 g |

### Damaged

| Test | | Result |
|---|---|---|
| bent steering pulls to one side | pass | 35.9 m in 4 s |
| bad brakes take longer | pass | 55 m against 19 m |
| without a front wheel it hangs over and drags | pass | leans 3.1 degrees, pulls 25.4 m |

### The clock

| Test | | Result |
|---|---|---|
| ten seconds of driving at 30, 60 and 144 pictures a second | pass | ends 0.26 and 0 m apart |
| nine cars driving in a heap | pass | 0.12 ms a step (with the slow triangle search of the lab) |
<!-- /vehicles -->

<!-- damage -->
## Damage and things (nv-peds)

### Damage on plain numbers

`node tools/physics/damage.test.mjs`: 35 of 35 pass.

| Test | | Result |
|---|---|---|
| 1 m/s is step 0 | pass |  |
| 3 m/s is step 1 | pass |  |
| 7 m/s is step 2 | pass |  |
| 12 m/s is step 3 | pass |  |
| 18 m/s is step 4 | pass |  |
| 1.4 m/s leaves nothing | pass |  |
| 4 m/s: dents only, no part suffers | pass | parts 0.000 |
| 8 m/s: the engine keeps running | pass | engine 0.049 |
| 14 m/s: radiator leaks nearly always | pass | 100 % |
| engine dead: hardly at 14, likely above 17, surely at 23 | pass | 0 % 54 % 100 % |
| 20 knocks of 2 m/s | pass | hp 962, dent 0.14 |
| 20 knocks of 3.5 m/s: worn, still runs | pass | hp 600 |
| one of 14 costs more than eight of 4 | pass | 451 against 234 |
| a door hit spares radiator and engine | pass |  |
| a blow from behind reaches the tank | pass | 0.30 |
| off centre: the wheel on that side suffers | pass | 1.07 against 0.04 |
| corner dent is stored for the corner | pass | 0.42 |
| landing wears all four springs, no dent in the roof | pass | 0.04 0.03 0.02 0.04 |
| roof blow breaks glass | pass |  |
| engine behind (kestrel): the nose does not protect or lose it | pass | 0.00 |
| a fire engine takes 8 m/s better than a compact | pass | 20 against 176 |
| a whole car has neutral numbers | pass |  |
| front left flat pulls left | pass | pull 0.45 |
| front right flat pulls right | pass |  |
| half an engine: less power | pass | 0.71 |
| dead engine: none | pass |  |
| worn brakes | pass |  |
| repair makes it whole | pass |  |
| a torn tank burns sometimes | pass | 0.24 |
| no fire from a dented wing | pass |  |
| 16 m/s head on: fire is rare | pass | 0.0 % |
| a garage mends by part | pass |  |
| all parts mended is whole | pass |  |
| what is sent arrives | pass | 63 characters |
| every vehicle of cars.json takes blows from all sides | pass | 50 |

### From the crash to the damage, real cars in the lab

`node tools/physics/crash.test.mjs`: 8 of 8 pass.

| Test | | Result |
|---|---|---|
| two equal cars suffer alike | pass | 14.82 and 14.82 |
| small against heavy: the small one pays | pass | 21.13 against 1.98 m/s, hp 1 and 1000 |
| 20 knocks at 8 km/h: scratched, runs | pass | hp 959, dent 0.11 |
| plain driving, braking and steering costs nothing | pass | hp 1000 |
| a jump of 1 m costs nothing, 3 m little, 8 m a lot, 20 m the car | pass | 1000 917 670 126 |
| 20 km/h: lamps and small dents | pass |  |
| 40 km/h: hurt, drives on | pass |  |
| 100 km/h: finished | pass |  |

| car | what | delta-v | hp | engine | radiator | where |
|---|---|---|---|---|---|---|
| regent | 20 km/h wall | 4.86 | 952 | runs 1 | 0 | front |
| regent | 40 km/h wall | 11.69 | 681 | runs 0.9 | 0.36 | front |
| regent | 60 km/h wall | 17.82 | 291 | runs 0.45 | 0.71 | front |
| regent | 100 km/h wall | 30.28 | 1 | dead | 0.71 | front |
| pico | 40 km/h wall | 11.2 | 655 | runs 0.88 | 0.39 | front |
| pico | 60 km/h wall | 17.11 | 232 | runs 0.36 | 0.71 | front |
| firetruck | 40 km/h wall | 12.04 | 942 | runs 1 | 0 | front |
| firetruck | 60 km/h wall | 18.17 | 856 | runs 0.99 | 0.11 | front |
| regent | 60 km/h, wall at 30 degrees | 5.73 | 928 | runs 1 | 0 | right |
| regent | 60 km/h, wall at 60 degrees | 15.96 | 422 | runs 0.63 | 0.64 | front |
| regent | head on, both 50 km/h | 14.82 | 497 | runs | 0.57 |  |
| pico | head on with a fire engine, 40 km/h | 21.13 | 1 | dead |  |  |
| firetruck | the same crash | 1.98 | 1000 | runs |  |  |
| regent | fall of 1 m | 0 | 1000 | runs 1 |  |  springs 0 0 0 0 |
| regent | fall of 3 m | 10.7 | 917 | runs 1 |  | floor springs 0.06 0.05 0.04 0.05 |
| regent | fall of 8 m | 20.05 | 670 | runs 0.99 |  | floor springs 0.31 0.28 0.3 0.19 |
| regent | fall of 20 m | 33.25 | 126 | runs 0.63 |  | floor springs 0.58 0.52 0.38 0.5 |

### What things hold and what they cost a car, lab

`node tools/physics/things.test.mjs`: 12 of 12 pass.

| Test | | Result |
|---|---|---|
| lamp post, 1.5 m/s: it stands, the car stops | pass | v after 0 |
| lamp post, 8 m/s: it falls, the car loses about 5200 Ns | pass | lost 3 m/s, keeps 3.69 |
| lamp post, 15 m/s: it falls, the car loses about 5200 Ns | pass | lost 3.05 m/s, keeps 9.68 |
| lamp post, 25 m/s: it falls, the car loses about 5200 Ns | pass | lost 3.11 m/s, keeps 18.36 |
| engine alone against a post it already touches | pass | nothing |
| a fire engine hardly notices the post | pass | keeps 6.73 |
| sign: snapped off, hardly any speed lost | pass | keeps 12.01 of 12.24 |
| big tree or wall of a post: stops the car | pass | v after -0.4 |
| crate: in pieces, car goes on | pass | keeps 10.47 of 10.49 |
| barrel: flies ahead, car loses little | pass | car 10.31 of 10.49, barrel 9.93 at 19.71 m |
| dumpster: shoved, felt | pass | keeps 8.67 |
| crate nudged at walking pace stays whole | pass |  |

### Every kind of thing dropped, struck, on a slope, in a pile, in water, lab

`node tools/physics/objects.test.mjs`: 23 of 23 pass.

| Test | | Result |
|---|---|---|
| kinds read from the table | pass | 39 |
| dropped 1 m: only glass breaks, all come to rest above the ground | pass |  |
| dropped 6 m: wood, card and glass give way | pass |  |
| dropped 6 m: metal and plastic do not | pass |  |
| every blow is told once or a few times, never in a stream | pass | 5 |
| 4 m take 0.90 s, for a can as for a dumpster | pass | 0.9 0.9 against 0.9 |
| crate: holds at 15 degrees, slides at 38 | pass | 0.1 m, 18.22 m |
| ball rolls off at 5 degrees | pass | 5.03 m |
| five crates on top of each other stand | pass | top at 2.94 m |
| a barrel knocks the pile over, all rest again | pass | top at 2.3 m, awake 0 |
| a heap of 24 comes to rest, none below the ground | pass | 0 awake, 0.21 ms a step |
| crate swims | pass | -0.04 m, splash |
| barrel swims | pass | 0.06 m, splash |
| ball swims | pass | 0.04 m, splash |
| hydrant sinks | pass | -5.61 m, splash |
| stone sinks | pass | -5.8 m, splash |
| bottle sinks | pass | -5.85 m, splash |
| chair struck by a barrel at 9 m/s | pass | break break 22 |
| crate struck by a barrel at 9 m/s | pass | break break 64 |
| sign struck by a barrel at 9 m/s | pass | stands bend 227 |
| meter struck by a barrel at 9 m/s | pass | stands bend 227 |
| hydrant struck by a barrel at 9 m/s | pass | stands  |
| bench struck by a barrel at 9 m/s | pass | stands bend 231 |

| kind | mat | kg | from 1 m | sound 1 | ok | y | from 6 m | sound 6 |
|---|---|---|---|---|---|---|---|---|
| crate | wood | 12 | lies still | 2 | true | 0.33 | breaks | 1 |
| fruit | wood | 6 | lies still | 2 | true | 0.13 | breaks | 1 |
| box | card | 2.5 | lies still | 2 | true | 0.21 | breaks | 1 |
| carton | card | 1 | lies still | 2 | true | 0.14 | breaks | 1 |
| flat | card | 1 | lies still | 2 | true | 0.03 | lies still | 2 |
| barrel | sheet | 26 | lies still | 2 | true | 0.44 | lies still | 3 |
| fuel | sheet | 34 | lies still | 2 | true | 0.44 | breaks | 1 |
| cone | plastic | 2.2 | lies still | 2 | true | 0.36 | lies still | 8 |
| pallet | wood | 13 | lies still | 2 | true | 0.07 | breaks | 1 |
| sack | cloth | 5 | lies still | 2 | true | 0.27 | breaks | 1 |
| bottle | glass | 0.6 | breaks | 1 | true | 0.2 | breaks | 1 |
| can | sheet | 0.25 | lies still | 2 | true | 0.06 | lies still | 3 |
| plank | wood | 1.8 | lies still | 5 | true | 0.02 | breaks | 1 |
| trolley | metal | 17 | lies still | 2 | true | 0.49 | lies still | 2 |
| board | wood | 6 | lies still | 2 | true | 0.44 | breaks | 1 |
| barrier | wood | 11 | lies still | 2 | true | 0.5 | breaks | 1 |
| meter | metal | 16 | lies still | 4 | true | 0.09 | lies still | 4 |
| hydrant | metal | 70 | lies still | 2 | true | 0.39 | lies still | 2 |
| sign | metal | 13 | lies still | 4 | true | 0.06 | lies still | 4 |
| ball | rubber | 0.5 | lies still | 3 | true | 0.17 | lies still | 4 |
| bench | wood | 42 | lies still | 2 | true | 0.49 | breaks | 1 |
| bin | sheet | 13 | lies still | 2 | true | 0.46 | lies still | 3 |
| newsbox | sheet | 30 | lies still | 2 | true | 0.54 | lies still | 2 |
| lounger | wood | 8 | lies still | 2 | true | 0.24 | breaks | 1 |
| parasol | cloth | 5 | lies still | 2 | true | 1.25 | lies still | 3 |
| phone | metal | 130 | lies still | 2 | true | 1.27 | lies still | 2 |
| busstop | metal | 320 | lies still | 2 | true | 1.33 | lies still | 3 |
| kiosk | wood | 220 | lies still | 2 | true | 1.24 | breaks | 1 |
| cafe | wood | 14 | lies still | 2 | true | 0.47 | lies still | 3 |
| table | wood | 9 | lies still | 2 | true | 0.41 | breaks | 1 |
| chair | wood | 4 | lies still | 2 | true | 0.49 | breaks | 1 |
| shade | cloth | 5 | lies still | 4 | true | 0.06 | lies still | 4 |
| pane | glass | 14 | breaks | 1 | true | 1.05 | breaks | 1 |
| dumpster | sheet | 260 | lies still | 2 | true | 0.66 | lies still | 4 |
| fix_lamp | metal | 130 | lies still | 2 | true | 3 | lies still | 4 |
| fix_sign | metal | 16 | lies still | 4 | true | 0.06 | lies still | 4 |
| fix_stub | metal | 45 | lies still | 2 | true | 0.5 | lies still | 4 |
| fix_tree | wood | 70 | lies still | 2 | true | 2.5 | lies still | 4 |
| stone | concrete | 150 | lies still | 2 | true | 0.2 | breaks | 1 |

### A car against things in the street

`in the game, headless, Intel card`: 18 of 18 pass.

| Test | | Result |
|---|---|---|
| lamp at 14 m/s (holds 5856) | pass | loose, blow cost the car 3.29 m/s, hp 983 [["hit","fix_signal","car",11.7,5856,3.29],["break","fix_signal","car",36.1,5856,3.29],["hit","fix_signal","car",8.5,676,0.38]] |
| sign at 12 m/s (holds 280) | pass | loose, blow cost the car 0.16 m/s, hp 1000 [["hit","sign","car",9.6,280,0.16],["break","sign","car",21.5,280,0.16],["hit","sign","car",9.4,123,0.07]] |
| hydrant at 12 m/s (holds 1100) | pass | loose, blow cost the car 0.62 m/s, hp 1000 [["hit","hydrant","car",8.6,1100,0.62],["break","hydrant","car",15.7,1100,0.62],["hit","hydrant","car",7.9,345,0.19]] |
| meter at 10 m/s (holds 300) | pass | loose, blow cost the car 0.17 m/s, hp 1000 [["hit","meter","car",7.1,300,0.17],["break","meter","car",18.8,300,0.17],["hit","meter","car",6.9,78,0.04]] |
| meter, slowly at 0.5 m/s (holds 300) | pass | stands, blow cost the car 0 m/s, hp 1000 [] |
| bench at 12 m/s (holds 260) | pass | gone, blow cost the car 0.12 m/s, hp 1000 [["hit","bench","car",8.9,217,0.12],["break","bench","car",8.9,217,0.12],["hit","plank","car",5.6,11,0.01]] |
| crate at 17 m/s (holds 0) | pass | gone, blow cost the car 0.02 m/s, hp 1000 [["hit","crate","car",13.2,41,0.02],["break","crate","car",13.2,41,0.02]] |
| crate, slowly at 1.5 m/s (holds 0) | pass | loose, blow cost the car 0 m/s, hp 1000 [] |
| fruit at 17 m/s (holds 0) | pass | gone, blow cost the car 0.01 m/s, hp 1000 [["hit","fruit","car",12.6,23,0.01],["break","fruit","car",12.6,23,0.01]] |
| chair at 12 m/s (holds 0) | pass | gone, blow cost the car 0.01 m/s, hp 1000 [["hit","chair","car",8.9,13,0.01],["break","chair","car",8.9,13,0.01]] |
| carton at 12 m/s (holds 0) | pass | loose, blow cost the car 0 m/s, hp 1000 [["hit","carton","car",8.2,4,0],["hit","carton","asphalt",4.6,2,0],["hit","carton","car",1.1,1,0]] |
| barrel at 14 m/s (holds 0) | pass | loose dent 1, blow cost the car 0.09 m/s, hp 1000 [["hit","barrel","car",10.7,158,0.09],["crumple","barrel","concrete",6.1,158,0],["hit","barrel","asphalt",4.1,81,0]] |
| dumpster at 10 m/s (holds 0) | pass | loose, blow cost the car 0.63 m/s, hp 1000 [["hit","dumpster","car",7.4,1117,0.63],["hit","dumpster","car",1.1,753,0.42],["hit","dumpster","asphalt",3.7,790,0]] |
| bus shelter at 16 m/s (holds 3200) | pass | loose, blow cost the car 1.8 m/s, hp 980 [["hit","busstop","car",14.3,3200,1.8],["break","busstop","car",10,3200,1.8],["hit","busstop","car",12.5,3769,2.12]] |
| kiosk at 16 m/s (holds 1800) | pass | gone, blow cost the car 0.6 m/s, hp 1000 [["hit","kiosk","car",14.3,1064,0.6],["break","kiosk","car",14.3,1064,0.6],["hit","plank","bottle",1.1,0,0.29]] |
| cone at 12 m/s (holds 0) | pass | loose, blow cost the car 0.01 m/s, hp 1000 [["hit","cone","car",8.6,11,0.01],["hit","cone","car",2,10,0.01],["hit","cone","asphalt",3.2,11,0]] |
| trolley at 12 m/s (holds 0) | pass | loose, blow cost the car 0.05 m/s, hp 1000 [["hit","trolley","car",8.9,92,0.05],["hit","trolley","car",2.1,68,0.04],["hit","trolley","asphalt",4.5,52,0]] |
| bottle at 6 m/s (holds 0) | pass | loose, blow cost the car 0 m/s, hp 1000 [["hit","cone","cone",1.2,2,0.72]] |

### Wind, limits, fences, debris

`in the game, headless, Intel card`: 6 of 6 pass.

| Test | | Result |
|---|---|---|
| a breeze moves nothing | pass | [0,0,0,0,0] |
| a storm moves cartons, not crates and barrels | pass | [99,99,26.99,0,0] |
| 90 things at once: never more than 40 awake, 120 pieces of debris | pass | {"most":40,"deb":120,"awake":1,"still":false} |
| debris is gone after 20 s out of sight | pass | [120,0] |
| fence: one panel lies, the others stand | pass | [11,{"up":0,"rest":true,"tris":[9,12,18,12,18,12,12,18,12,18,11]}] |
| broken pieces of the city can be put back | pass | [11,{"tiles":10,"standing":370,"out":0,"young":30,"felled":0,"bent":0,"broken":1}] |

### Bullets, fire, garage, sending

`in the game, headless, Intel card`: 11 of 11 pass.

| Test | | Result |
|---|---|---|
| pistol: engine dead after about 40 hits, on fire a few later, up in smoke before 75 | pass | dead 40.0, fire 41.3, end 63.9 hits |
| a rocket in a whole car: one of 1200 ends it, as before | pass | [false,true] |
| fire burns 20 to 60 s, explodes often but not always, always warns | pass | {"boom":0.9,"lo":20.73705715564902,"hi":58.916415438827045,"warn":true} |
| a torn radiator boils the engine after minutes | pass | 100 s, water left 0.36 |
| what is sent arrives, and a repair as well | pass | {"same":true,"pull":[0.1575,0.1575],"whole":true,"size":68} |
| garage: part by part to a whole car | pass | [549,[["Engine",105],["Radiator",69],["Steering",28],["Brakes",24],["Wheels and springs",48],["Bodywork and glass",91]],200,[632,770,801,825,870,1000]] |
| a stored car keeps its damage | pass |  |
| an engine that is finished: lost, not wrecked; a mission can get it going again | pass | [false,true,false,120,false,0.629379769408151] |
| a roof struck five times: the panes are heard once, and a door that comes off once | pass | [[1,1,1,1,1],1] |
| a lost wheel is gone at every level, also when the model is built anew, and back after a repair | pass | {"regent0@0":["fl",0,1,"fl","none",0],"regent1@1":["fr",0,1,"fr","none",1],"regent2@2":["rl",2,1,"rl","none",2],"gravelback2@1":["rl",0,1,"rl","none",1],"razor0@1":["f",0,1,"f","none",1]} |
| motorcycle: a jump is ridden out, a lorry throws the rider | pass | {"drop 1.5 m":0,"drop 3 m":0,"drop 12 m":1,"into a lorry":1} |

### Two browsers

`in the game, headless, Intel card`: 13 of 13 pass.

| Test | | Result |
|---|---|---|
| both play | pass |  |
| the same number is the same post on both | pass | [true,true,true,true] |
| post bent by the host | pass | [{"root":4685,"up":0.96,"x":679.1,"z":1007.1,"out":true,"dent":0},{"root":5856,"up":0.96,"x":679.1,"z":1007.1,"out":true,"dent":0}] |
| post felled by the host | pass | [{"root":0,"up":0,"x":688.9,"z":957.5,"out":true,"dent":0},{"root":0,"up":0,"x":688.9,"z":957.5,"out":true,"dent":0}] |
| post run down by the guest | pass | [{"root":0,"up":0,"x":753.6,"z":1003.3,"out":true,"dent":0},{"root":0,"up":0,"x":753.6,"z":1003.3,"out":true,"dent":0},[["fix_lamp",6018,3.38],["fix_lamp",785,0.44],["fix_lamp",439,0.25],["fix_lamp",465,0.26]]] |
| the guest's wreck looks the same to the host | pass | [{"hp":350,"pack":"[47,0,0,0,0,0,14,0,0,21,50,0,0,13,8,9,0,11,0,0,0,0,0,16,2,3,0,16,0,0]","owner":"eca2ab44-7b5f-45bb-a6bc-5fc94c890e74","off":1},{"hp":350,"pack":"[47,0,0,0,0,0,14,0,0,21,50,0,0,13,8,9,0,11,0,0,0,0,0,16,2,3,0,16,0 |
| joins again | pass |  |
| post 1 for who joins late | pass | [{"root":4685,"up":0.96,"x":679.1,"z":1007.1,"out":true,"dent":0},{"root":5856,"up":0.96,"x":679.1,"z":1007.1,"out":true,"dent":0}] |
| post 2 for who joins late | pass | [{"root":0,"up":0,"x":688.9,"z":957.5,"out":true,"dent":0},{"root":0,"up":0,"x":688.9,"z":957.5,"out":true,"dent":0}] |
| post 3 for who joins late | pass | [{"root":0,"up":0,"x":753.6,"z":1003.3,"out":true,"dent":0},{"root":0,"up":0,"x":753.6,"z":1003.3,"out":true,"dent":0}] |
| and the wreck | pass | [350,350] |
| host: nothing broken | pass | [] |
| guest: nothing broken | pass | [] |

### Eight minutes of city, police, ramming

`in the game, headless, Intel card`: 4 of 4 pass.

| Test | | Result |
|---|---|---|
| traffic left to itself does not wreck itself | pass | {"lampBroken":1,"vehicleImpact":5} |
| hardly a post is run down by traffic | pass | 1 |
| police: units on the road, most of them whole | pass | {"stars":4,"units":4,"lost":0,"hp":[1082,1038,2200,1100],"near":2,"n":{"vehicleImpact":6,"lampBroken":1}} |
| vigilante: 2 to 8 rams at 40 km/h stop a car of the first level | pass | [[4,319],[4,319],[4,319],[4,319],[4,319],[4,319]] |

### Cost of a frame: 40 things and 8 cars (low: 20 and 4)

`in the game, headless, Intel card`: 6 of 6 pass.

| Test | | Result |
|---|---|---|
| medium: physics under 3 ms on average | pass | 1.48 ms |
| medium: under 6 ms in 99 of 100 frames | pass | p99 3.1 ms, worst 7.2 ms |
| debris within its limit | pass | 120 |
| low: physics under 3 ms on average | pass | 1.44 ms |
| low: under 6 ms in 99 of 100 frames | pass | p99 3.3 ms, worst 5.9 ms |
| debris within its limit | pass | 60 |

<!-- /damage -->

<!-- ingame -->
## Vehicles in the real game (nv-move)

`tools/physics/ingame.mjs`, medium quality.

| Test | | Result |
|---|---|---|
| the lab measures the same vehicles as the game drives | pass | 26 vehicles,  different  none |
| a car on its roof: prompt, push, back on its wheels | pass | lies -0.9999999874671237, said E  Hold  push it back onto its wheels, up 0.9999999498918546, on 4, hp 999.6738159618916, rest sleep |
| boat: planes, turns, is stopped by the shore | pass | s 17.3, y -0.3, turn 1.01, hit 20.4, end [210.1, -0.6, -877.2], up 1, hp 1 |
| helicopter: climbs, flies, hovers, lands whole | pass | up 53.2, s 18.9, still 2.64, landed true, hp 974, tilt 1, y 0 |
| motorcycle: stands, leans, throws its rider, is picked up again | pass | stand -0.27, s 20.9, up 1, lean -0.81, thrown true, fallen -1, lies 0.32, dead true, again 1, v2 14.1 |
| tow truck pulls a car | pass | hooked true, moved 41.4, gap 1.5, up 1, v 15.4, hp 1000, seat true, gas 0.7, gear 3, rpm 4987, power 1, wheel 38/38/39.8/39.8, touch  |
| an exploding car shoves its neighbour | pass | pushed 8.24, top 0.15, wrecked true, broken 0 |
| cost with nine cars and 40 things in motion: 3 ms on average, 6 ms at worst | pass | avg 0.81, p99 2.3, worst 4.5, cars 12, things 48, contacts 92, over 0, over6 0, frames 300 |
<!-- /ingame -->

<!-- play -->
## Playing on the new physics (nv-move, 28 December 2026)

Bots at the wheel, in the real game. A bot drives like an opponent, not like a person.

| What | Result |
|---|---|
| Story, `tools/story.mjs play all` | 19 of 19 missions pass on the final code |
| Missions heat, runway, sting | played to the results screen |
| Side jobs | all ten finished at least once. On the final code: medic 3 of 3, taxi 1 of 1, pizza 1 of 3 and courier 0 of 2, because the bot falls off the motorcycle (courier was finished in an earlier run) |
| Races | Neon Mile 2nd of 6 (on the final code once more: engine broken after crashes, not finished), Hotel Loop 3rd of 6, Coast Run 3rd of 6, Bay Buoys 2nd of 4, Sky Rings flown in 81 s. Havana Blocks: not finished in five tries (time, or the engine broke after several crashes). Causeway, downtown, docks, cross and reef not raced in the game; the first four are driven through in the lab |
| Chase, 2 stars | got away after 33 s |
| Chase, 3 and 4 stars | not shaken off in 150 s; police within 40 m for 85 % and 58 % of the time, 2 of 3 police cars broken at 3 stars, none at 4 |
| Traffic near a player, 60 s at three places | 0, 4 and 0 bumps, and none at all in a later round of 40 s each; nothing tipped over |
| Two players | same places to 1 cm, a car that rolls on one machine rolls on the other |
| Cost alone on the machine, nine cars and 46 things, medium | 1.4 to 1.5 ms on average, 99 % of frames under 4.6 ms, slowest frame 5.3 and 6.1 ms (limit 6). With other work running 9.2 ms was seen once |

### A person's hands, in the lab

Decides eight times a second, a quarter of a second late, on the Neon Mile course at up to 83 km/h, vehicles at the size of the game. Keys know only full left, nothing and full right.

| Hands | Vehicle | Off its line on average | At most |
|---|---|---|---|
| keys | pico | 0.67 m | 4.4 m |
| keys | regent | 0.75 m | 3.1 m |
| keys | stallion | 1.36 m | 4.9 m |
| keys | kestrel | 1 m | 3.6 m |
| keys | navaja | 0.7 m | 4.1 m |
| keys | hauler | 0.62 m | 2.9 m |
| keys | gravelback | 0.71 m | 4.4 m |
| keys | razor | 3.77 m | 16.8 m |
| keys | scooter | 2.83 m | 6.8 m |
| stick | pico | 0.52 m | 1.9 m |
| stick | regent | 0.59 m | 2.2 m |
| stick | stallion | 1 m | 4.2 m |
| stick | kestrel | 0.7 m | 2.8 m |
| stick | navaja | 0.5 m | 1.9 m |
| stick | hauler | 0.45 m | 1.8 m |
| stick | gravelback | 0.28 m | 2.3 m |
| stick | razor | 1.73 m | 5.3 m |
| stick | scooter | 1.6 m | 4.9 m |
<!-- /play -->

## People (nv-chars, 28 December 2026)
`node tools/physics/people.test.mjs` (lab, no browser), `people.game.mjs [hit|rise|slope|fall|cost]` and `people.two.mjs` (two browsers): all pass. `PIC=1` saves pictures of a hit and of feet on a slope and stairs.

A blow counts by the change of speed the person gets (`src/physics/people.js`): mass, closing speed, which side. Under 1.1 m/s nothing, to 2.6 a stumble without harm, above that a fall. The vehicle itself then carries the body: the ragdoll meets it as a sloping bonnet and a cabin.

| Saloon at | 18 km/h | 29 | 40 | 50 | 72 |
|---|---|---|---|---|---|
| thrown, middle of 60 people | 1.7 m | 5.2 m | 9.8 m | 14.6 m | 28.7 m |
| highest hips of the 60 | 1.0 m | 1.1 m | 1.2 m | 1.3 m | 1.7 m |
| somersaults of 60 | 0 | 0 | 0 | 0 | 2 |

| | Before | Now |
|---|---|---|
| Ragdoll at a wall | through it (residents) | stops before it |
| On a slope or stairs | on a flat step per limb | on the slope, every contact point has its own ground |
| The same fall at 30, 60 and 240 frames a second and with steps of 1/5000 s | 2.5, 2.5, 2.6 and 3.4 m | 2.5 m each time |
| Lying on a car that drives off | stayed in the air | falls; whoever is left on a roof rolls off before getting up |
| Resident hit by a guest's car | hurt but standing | falls on both machines |
| Shoe more than 6 cm in the ground, walking up a ramp of 22 degrees | 50 of 90 frames | 0 |
| the same on stairs | 41 of 48 | 7 |
| Jog from standing, and to a stop | 0.27 s, 0.24 s (worked out) | 0.33 s, 0.33 s |

Cost: falling body 0.07 to 0.13 ms a frame, feet on the ground 0.013 ms a person (nearest 7, on low 3).
Walking, `Mover._steer` in m/s2, before and now: setting off 17 and 13, stopping 19 and 14, above 5 m/s 11 and 10, aiming 26 and 24, from standstill or along a wall 17 and 14.
An aeroplane is its fuselage for people: wings neither strike nor push (tested in the lab with the measures of the kestrelair; in the game only after the merge).
`people.gone.mjs`: residents removed while their shaders are still being built. Before: 59 errors `isReady` in 93 builds, and 59 waits without end; now none (`people/Person.js`: materials go when the build has ended).
Left as it was: who is knocked over by blows, thrown things and explosions (combat, props), and the riders' own throw (`throwRiders`).

## Speed after the driving and walking fixes (29 December 2026)
Medium, 1920 x 1080, Intel card, old (61a53e5) and new by turns, mean of the rounds: fast driving 49.1 / 48.4 fps, wet Ocean Drive 47.3 / 44.6, Downtown 57.8 / 54.3.
Reading the shape of a vehicle for people on foot (`src/game/move/cars.js`): rays took 100 to 150 ms once per model, cutting the triangles takes 1 to 11 ms (`tools/perf/carshape.mjs`).
