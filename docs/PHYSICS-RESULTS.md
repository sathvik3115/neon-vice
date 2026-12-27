# Results of the physics tests

<!-- sound -->
## Sound (tools/physics/sound.mjs)

43 checks, 0 failed. Nobody has listened to these sounds; the numbers say that they differ, follow force and speed, and do not flood.

- Takes recognised as their own material by numbers alone: touch 142 of 144, hit 142 of 144, heavy 142 of 144.
- 113 different mixtures for 136 pairs of materials (before: 4 sounds for all things).
- Pile-up of 1430 contacts in 2 s: 58 sounds, at most 10 started within 0.1 s, 17 different ones.
- In the lab with the real solver a saloon into a wall at 5, 12, 25, 40 and 90 km/h starts with car/bump, car/bump, car/hit, car/crash, car/wreck.
<!-- /sound -->

<!-- vehicles -->
## Vehicles (nv-move)

`node tools/physics/vehicles.test.mjs --write`, without a browser: 153 of 153 pass.

### Straight on

| Test | | Result |
|---|---|---|
| pico: 0 to 100 km/h, top speed | pass | 7.2 s (cars.json 4.9), 167 km/h (169), 0 m off line |
| regent: 0 to 100 km/h, top speed | pass | 7 s (cars.json 6.5), 162 km/h (162), 0 m off line |
| palmetto: 0 to 100 km/h, top speed | pass | 7.7 s (cars.json 7.3), 151 km/h (151), 0 m off line |
| hauler: 0 to 100 km/h, top speed | pass | 9.1 s (cars.json 8.7), 140 km/h (140), 0 m off line |
| stallion: 0 to 100 km/h, top speed | pass | 5.6 s (cars.json 4.1), 189 km/h (191), 0 m off line |
| kestrel: 0 to 100 km/h, top speed | pass | 4.4 s (cars.json 3.7), 200 km/h (202), 0 m off line |
| navaja: 0 to 100 km/h, top speed | pass | 3.6 s (cars.json 3.1), 215 km/h (216), 0 m off line |
| mirage: 0 to 100 km/h, top speed | pass | 8.4 s (cars.json 7.8), 154 km/h (155), 0 m off line |
| gravelback: 0 to 81 km/h, top speed | pass | 13.5 s (cars.json 12.8), 109 km/h (108), 0 m off line |
| bayline: 0 to 78 km/h, top speed | pass | 14.6 s (cars.json 14.1), 105 km/h (104), 0 m off line |
| pico: 100 to 0 km/h | pass | 35.8 m in 2.9 s |
| regent: 100 to 0 km/h | pass | 36.9 m in 3 s |
| palmetto: 100 to 0 km/h | pass | 37.4 m in 2.9 s |
| hauler: 100 to 0 km/h | pass | 38.4 m in 3 s |
| stallion: 100 to 0 km/h | pass | 34.8 m in 2.6 s |
| kestrel: 100 to 0 km/h | pass | 33.6 m in 2.5 s |
| navaja: 100 to 0 km/h | pass | 33.1 m in 2.5 s |
| mirage: 100 to 0 km/h | pass | 44.3 m in 3.4 s |
| gravelback: 100 to 0 km/h | pass | 51.8 m in 4 s |
| bayline: 100 to 0 km/h | pass | 49.7 m in 3.8 s |
| regent: 100 to 0 km/h in the wet | pass | 51.3 m |

### Slopes

| Test | | Result |
|---|---|---|
| regent, 8 degrees: rolls back, held by the brake, starts uphill | pass | -8 m, 0.01 m, 35.5 m in 4 s |
| regent, 8 degrees: stops from 54 km/h downhill and stays | pass | 12.8 m, then 0.01 m |
| regent, 15 degrees: rolls back, held by the brake, starts uphill | pass | -15.6 m, 0.02 m, 27.8 m in 4 s |
| regent, 15 degrees: stops from 54 km/h downhill and stays | pass | 15.2 m, then 0.02 m |
| regent, 25 degrees: rolls back, held by the brake, starts uphill | pass | -27.5 m, 0.03 m, 14.8 m in 4 s |
| regent, 25 degrees: stops from 54 km/h downhill and stays | pass | 31.3 m, then 0.02 m |
| gravelback, 8 degrees: rolls back, held by the brake, starts uphill | pass | -7.9 m, 0.01 m, 22.3 m in 4 s |
| gravelback, 8 degrees: stops from 54 km/h downhill and stays | pass | 19 m, then 0 m |
| gravelback, 15 degrees: rolls back, held by the brake, starts uphill | pass | -16.3 m, 0.02 m, 17.4 m in 4 s |
| gravelback, 15 degrees: stops from 54 km/h downhill and stays | pass | 24.3 m, then 0.02 m |
| gravelback, 25 degrees: rolls back, held by the brake, starts uphill | pass | -28.4 m, 0.03 m, 9.3 m in 4 s |
| gravelback, 25 degrees: stops from 54 km/h downhill and stays | pass | 48.4 m, then 0.01 m |

### Edges

| Test | | Result |
|---|---|---|
| front wheels over, centre 0.45 m before the edge: stays | pass | leans 8 degrees |
| front wheels over, centre 0.3 m past the edge: falls | pass | down to -7.5 m |
| one wheel over: stands on three | pass | leans 8.7 degrees |
| two left wheels over, centre 0.5 m inside: stays | pass | leans 12 degrees |
| two left wheels over, centre past the edge: falls | pass | down to -8 m |
| three wheels and the centre over: falls | pass | down to -8 m |
| slowly past the centre: tips once the centre is over | pass | at 0.14 m past the edge |

### Falls and bumps

| Test | | Result |
|---|---|---|
| regent falls 1 m | pass | blow 0 m/s, lowest -0.18 m, bounces 0.04 m |
| navaja falls 1 m | pass | blow 1.6 m/s, lowest -0.14 m, bounces 0.04 m |
| gravelback falls 1 m | pass | blow 0 m/s, lowest -0.19 m, bounces 0.04 m |
| regent falls 3 m | pass | blow 6.6 m/s, lowest -0.17 m, bounces 0.04 m |
| navaja falls 3 m | pass | blow 7.3 m/s, lowest -0.06 m, bounces 0.02 m |
| gravelback falls 3 m | pass | blow 5.3 m/s, lowest -0.35 m, bounces 0.22 m |
| regent falls 8 m | pass | blow 12.8 m/s, lowest -0.16 m, bounces 0.06 m |
| navaja falls 8 m | pass | blow 12.8 m/s, lowest -0.16 m, bounces 0.07 m |
| gravelback falls 8 m | pass | blow 12.2 m/s, lowest -0.35 m, bounces 0.26 m |
| regent falls 20 m | pass | blow 21.7 m/s, lowest -0.1 m, bounces 0.37 m |
| navaja falls 20 m | pass | blow 21.7 m/s, lowest -0.07 m, bounces 0.36 m |
| gravelback falls 20 m | pass | blow 21.1 m/s, lowest -0.37 m, bounces 0.45 m |
| regent: six speed bumps at 29 km/h | pass | pitches 2 degrees, 0 m off line |
| regent: six speed bumps at 72 km/h | pass | pitches 0.7 degrees, 0 m off line |
| kestrel: six speed bumps at 50 km/h | pass | pitches 2.4 degrees, 0 m off line |
| bayline: six speed bumps at 43 km/h | pass | pitches 0.5 degrees, 0 m off line |
| regent: up a kerb of 15 cm at 22 km/h | pass | ends 40.6 m on, 0.15 m up |
| regent: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 80 km/h |
| regent: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 21 degrees, drives on at 68 km/h |
| regent: jump off a ramp of 25 degrees at 101 km/h | pass | 1.8 s in the air, tilts 29 degrees, drives on at 64 km/h |
| kestrel: jump off a ramp of 12 degrees at 79 km/h | pass | 1.2 s in the air, tilts 15 degrees, drives on at 93 km/h |
| kestrel: jump off a ramp of 18 degrees at 79 km/h | pass | 1.5 s in the air, tilts 22 degrees, drives on at 81 km/h |
| kestrel: jump off a ramp of 25 degrees at 101 km/h | pass | 1.9 s in the air, tilts 29 degrees, drives on at 80 km/h |
| stallion: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 84 km/h |
| stallion: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 21 degrees, drives on at 75 km/h |
| stallion: jump off a ramp of 25 degrees at 101 km/h | pass | 1.8 s in the air, tilts 29 degrees, drives on at 71 km/h |
| palmetto: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 14 degrees, drives on at 75 km/h |
| palmetto: jump off a ramp of 18 degrees at 79 km/h | pass | 1.4 s in the air, tilts 22 degrees, drives on at 62 km/h |
| palmetto: jump off a ramp of 25 degrees at 101 km/h | pass | 1.7 s in the air, tilts 29 degrees, drives on at 55 km/h |
| gravelback: jump off a ramp of 12 degrees at 79 km/h | pass | 1 s in the air, tilts 16 degrees, drives on at 63 km/h |
| gravelback: jump off a ramp of 18 degrees at 79 km/h | pass | 1.3 s in the air, tilts 24 degrees, drives on at 50 km/h |
| gravelback: jump off a ramp of 25 degrees at 101 km/h | pass | 1.6 s in the air, tilts 30 degrees, drives on at 43 km/h |
| marrow: jump off a ramp of 12 degrees at 79 km/h | pass | 1.1 s in the air, tilts 25 degrees, drives on at 81 km/h |
| marrow: jump off a ramp of 18 degrees at 79 km/h | pass | 1.5 s in the air, tilts 32 degrees, drives on at 69 km/h |
| marrow: jump off a ramp of 25 degrees at 101 km/h | pass | 1.7 s in the air, tilts 31 degrees, drives on at 69 km/h |

### Bends

| Test | | Result |
|---|---|---|
| pico: full lock at rising speed | pass | 29: 0.94 g, slides 13; 50: 1.01 g, slides 2; 72: 1.03 g, slides 4; 101: 1.03 g, slides 6 |
| regent: full lock at rising speed | pass | 29: 0.68 g, slides 7; 50: 0.91 g, slides 1; 72: 0.96 g, slides 5; 101: 0.98 g, slides 7 |
| palmetto: full lock at rising speed | pass | 29: 0.74 g, slides 9; 50: 0.89 g, slides 1; 72: 0.93 g, slides 5; 101: 0.95 g, slides 7 |
| hauler: full lock at rising speed | pass | 29: 0.66 g, slides 10; 50: 0.84 g, slides 2; 72: 0.9 g, slides 5; 101: 0.92 g, slides 8 |
| stallion: full lock at rising speed | pass | 29: 0.66 g, slides 7; 50: 0.92 g, slides 1; 72: 0.98 g, slides 5; 101: 0.86 g, slides 20 |
| kestrel: full lock at rising speed | pass | 29: 0.77 g, slides 5; 50: 0.99 g, slides 2; 72: 1.04 g, slides 5; 101: 1.07 g, slides 7 |
| navaja: full lock at rising speed | pass | 29: 0.75 g, slides 5; 50: 0.97 g, slides 1; 72: 1.05 g, slides 3; 101: 1.1 g, slides 5 |
| mirage: full lock at rising speed | pass | 29: 0.68 g, slides 11; 50: 0.86 g, slides 2; 72: 0.92 g, slides 6; 101: 0.98 g, slides 10 |
| gravelback: full lock at rising speed | pass | 29: 0.52 g, slides 6; 50: 0.66 g, slides 4; 72: 0.7 g, slides 6; 101: 0.72 g, slides 7 |
| bayline: full lock at rising speed | pass | 29: 0.49 g, slides 11; 50: 0.6 g, slides 1; 72: 0.67 g, slides 4; 101: 0.72 g, slides 6 |
| police: full lock at rising speed | pass | 29: 0.77 g, slides 9; 50: 0.94 g, slides 2; 72: 0.99 g, slides 3; 101: 1.01 g, slides 6 |
| regent: handbrake turn at 65 km/h | pass | 95 degrees in 1.2 s, steady 0 |
| regent: slalom at 94 km/h | pass | slides 9 degrees, straight again |
| kestrel: handbrake turn at 65 km/h | pass | 109 degrees in 1.2 s, steady 0 |
| kestrel: slalom at 94 km/h | pass | slides 11 degrees, straight again |
| stallion: handbrake turn at 65 km/h | pass | 105 degrees in 1.2 s, steady 0 |
| stallion: slalom at 94 km/h | pass | slides 11 degrees, straight again |
| hauler: handbrake turn at 65 km/h | pass | 96 degrees in 1.2 s, steady 0 |
| hauler: slalom at 94 km/h | pass | slides 9 degrees, straight again |
| gravelback: handbrake turn at 65 km/h | pass | 70 degrees in 1.2 s, steady 0 |
| gravelback: slalom at 94 km/h | pass | slides 7 degrees, straight again |
| stallion: power slide out of a slow bend | pass | slides 22 degrees |

### Walls

| Test | | Result |
|---|---|---|
| regent into a 4 cm wall, 20 km/h at 0 degrees | pass | blow 4.8 of 5.6 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 20 km/h at 45 degrees | pass | blow 2.8 of 3.9 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 20 km/h at 70 degrees | pass | blow 0 of 1.9 m/s, leaves with 8 km/h |
| regent into a 4 cm wall, 40 km/h at 0 degrees | pass | blow 12.3 of 11.1 m/s, leaves with 2 km/h |
| regent into a 4 cm wall, 40 km/h at 45 degrees | pass | blow 8.1 of 7.9 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 40 km/h at 70 degrees | pass | blow 2 of 3.8 m/s, leaves with 30 km/h |
| regent into a 4 cm wall, 60 km/h at 0 degrees | pass | blow 18.8 of 16.7 m/s, leaves with 5 km/h |
| regent into a 4 cm wall, 60 km/h at 45 degrees | pass | blow 12.7 of 11.8 m/s, leaves with 0 km/h |
| regent into a 4 cm wall, 60 km/h at 70 degrees | pass | blow 3.3 of 5.7 m/s, leaves with 44 km/h |
| regent into a 4 cm wall, 100 km/h at 0 degrees | pass | blow 31.4 of 27.8 m/s, leaves with 9 km/h |
| regent into a 4 cm wall, 100 km/h at 45 degrees | pass | blow 21.8 of 19.6 m/s, leaves with 1 km/h |
| regent into a 4 cm wall, 100 km/h at 70 degrees | pass | blow 5.7 of 9.5 m/s, leaves with 74 km/h |
| regent into a 4 cm wall, 200 km/h at 0 degrees | pass | blow 63 of 55.6 m/s, leaves with 21 km/h |
| regent into a 4 cm wall, 200 km/h at 45 degrees | pass | blow 46.3 of 39.3 m/s, leaves with 31 km/h |
| regent into a 4 cm wall, 200 km/h at 70 degrees | pass | blow 11.4 of 19 m/s, leaves with 142 km/h |
| regent into a thin post between its lamps, 50 km/h | pass | blow 14.8 m/s, turned 15 degrees |

### Car against car

| Test | | Result |
|---|---|---|
| regent and regent, into the back of a standing one | pass | change of speed 8.4 and 8.4 m/s, momentum kept to 0.12 m/s |
| regent and regent, head on | pass | change of speed 17 and 17 m/s, momentum kept to 0 m/s |
| pico and gravelback, small and heavy head on | pass | change of speed 29.5 and 4.3 m/s, momentum kept to 0.04 m/s |
| gravelback and pico, heavy into a small standing one | pass | change of speed 2.2 and 14.8 m/s, momentum kept to 0.12 m/s |
| regent and regent, head on at 108 km/h each | pass | change of speed 34 and 34 m/s, momentum kept to 0 m/s |
| regent into the side of another, off its middle | pass | the other one is turned 80 degrees |
| 20 light knocks in a row | pass | hardest 0.73 m/s, pushed 0.78 m |

### Turned over

| Test | | Result |
|---|---|---|
| hauler slides sideways into a kerb of 35 cm at 75 km/h | pass | rolls 180 degrees |
| regent on its side: lies still, can be pushed back | pass | lies at 104 degrees, up again after 1.4 s |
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
| razor: sprint, top speed, brakes | pass | 4.3 s to 100, 214 km/h, front wheel up 16 degrees, stops in 224 m |
| razor: bends | pass | 22: leans 37, 0.74 g; 50: leans 44, 0.88 g; 90: leans 45, 0.88 g |
| razor: fallen, slides and lies | pass | at 79 degrees after 35 m |
| marrow: sprint, top speed, brakes | pass | 5.9 s to 100, 167 km/h, front wheel up 2 degrees, stops in 102 m |
| marrow: bends | pass | 22: leans 36, 0.69 g; 50: leans 43, 0.82 g; 90: leans 43, 0.83 g |
| marrow: fallen, slides and lies | pass | at 67 degrees after 38 m |
| scooter: sprint, top speed, brakes | pass | 7.1 s to 73, 96 km/h, front wheel up 5 degrees, stops in 50 m |
| scooter: bends | pass | 22: leans 34, 0.7 g; 50: leans 44, 0.84 g; 90: leans 43, 0.85 g |
| scooter: fallen, slides and lies | pass | at 73 degrees after 33 m |
| classic: sprint, top speed, brakes | pass | 6.3 s to 100, 153 km/h, front wheel up 6 degrees, stops in 119 m |
| classic: bends | pass | 22: leans 35, 0.71 g; 50: leans 43, 0.84 g; 90: leans 43, 0.85 g |
| classic: fallen, slides and lies | pass | at 71 degrees after 36 m |
| naked: sprint, top speed, brakes | pass | 4.7 s to 100, 196 km/h, front wheel up 6 degrees, stops in 182 m |
| naked: bends | pass | 22: leans 37, 0.74 g; 50: leans 45, 0.87 g; 90: leans 45, 0.87 g |
| naked: fallen, slides and lies | pass | at 74 degrees after 35 m |
| quad: sprint, top speed, brakes | pass | 6.8 s to 73, 96 km/h, front wheel up 4 degrees, stops in 35 m |
| quad: bends | pass | 22: leans 0, 0.69 g; 50: leans 0, 0.93 g; 90: leans 0, 0.89 g |

### Damaged

| Test | | Result |
|---|---|---|
| bent steering pulls to one side | pass | 21.8 m in 4 s |
| bad brakes take longer | pass | 55 m against 20 m |
| without a front wheel it hangs over and drags | pass | leans 3 degrees, pulls 23.5 m |

### The clock

| Test | | Result |
|---|---|---|
| ten seconds of driving at 30, 60 and 144 pictures a second | pass | ends 0.25 and 0 m apart |
| nine cars driving in a heap | pass | 0.36 ms a step (with the slow triangle search of the lab) |
<!-- /vehicles -->
