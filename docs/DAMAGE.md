# What vehicles stand (28 December 2026)

Owner's wish: tough and fun to crash. This replaces the damage stages of `PHYSICS.md`. Model: `src/physics/injury.js`; showing it: `src/game/vehicles/Damage.js`.

- Condition 1000. Up to 10 m/s change of speed (a wall at about 35 km/h) a blow leaves scratches and never brings a car under 700.
- A wall at 60 km/h takes about 12 %, at 100 km/h 27 %. Everything within 0.8 s is one crash.
- Over 500: drives as new. 500 to 250: light smoke, mild wear. Under 250: dark smoke, less power, leaks. At 0: always flames, a warning, 16 to 24 s to get out. No other way to catch fire by crashing.
- Tyres burst and wheels come off only under 500, wheels only above 24 m/s.
- Cars of the game lose 1.4 times as much. One that a player rams loses something at low speed too, so that chases can be won. Aircraft 2.5 times.
- Landings from 5 m, kerbs of 25 cm at 90 km/h, hard cornering and pushing against a wall cost nothing.

## Before and after, saloon unless named (five runs each; `-` = never in 6 to 30 crashes)

| The same crash again and again | condition after 1 | light smoke at crash | dark smoke | less power | wheel flat or lost | flames |
|---|---|---|---|---|---|---|
| wall 20 km/h, 30 times | 957 -> **997** | 14 -> **-** | 17 -> **-** | 15 -> **-** | - -> **-** | - -> **-** |
| wall 30 km/h, 30 times | 849 -> **991** | 4 -> **-** | 5 -> **-** | 3 -> **-** | - -> **-** | - -> **-** |
| corner 30 km/h, 30 times | 842 -> **991** | 4 -> **-** | 5 -> **-** | 3 -> **-** | - -> **-** | - -> **-** |
| wall 40 km/h | 720 -> **973** | 3 -> **-** | 3 -> **-** | 1 -> **-** | - -> **-** | - -> **-** |
| wall 60 km/h | 371 -> **881** | 1 -> **4-5** | 2 -> **6-7** | 1 -> **6-7** | 1-2 -> **-** | 2-12 -> **8-9** |
| corner 60 km/h | 341 -> **874** | 1 -> **4** | 2 -> **6** | 1 -> **6** | 1-2 -> **-** | 2-12 -> **8** |
| wall at 30 degrees, 60 km/h | 867 -> **992** | 6-9 -> **-** | 8-11 -> **-** | 7-10 -> **-** | - -> **-** | - -> **-** |
| wall 100 km/h | 1 -> **733** | 1 -> **2** | 1 -> **3** | 1 -> **3** | 1-2 -> **2-3** | 1 -> **4** |
| corner 100 km/h | 1 -> **737** | 1 -> **2** | 1 -> **3** | 1 -> **3** | - -> **-** | 1 -> **4** |
| wall 140 km/h | 1 -> **609** | 1 -> **2** | 1 -> **2** | 1 -> **2** | 1-2 -> **2-3** | 1 -> **3** |
| compact, wall 60 km/h | 335 -> **873** | 1 -> **4** | 2 -> **6** | 1 -> **6** | 1-2 -> **-** | 2-12 -> **8** |
| fire engine, wall 60 km/h | 863 -> **992** | 5 -> **-** | 6 -> **-** | 4 -> **-** | - -> **-** | - -> **-** |
| traffic saloon, wall 60 km/h | 371 -> **833** | 1 -> **3** | 2 -> **5** | 1 -> **5** | 1-2 -> **-** | 2-12 -> **6** |

Repeat: `node tools/physics/tough.test.mjs` (add `INJURY=<old injury.js>` for another model). With real keys in traffic: `tools/physics/tough.play.mjs`.
