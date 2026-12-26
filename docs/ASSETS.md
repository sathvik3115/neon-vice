# Assets wave: every provided model into the game (27 December 2026)

Owner's request: put all provided model assets into the game (vehicles, people, characters, vegetation, weapons, props).
"Dont just randomly place anything": study what is there, then replace it with the matching new asset, in every group.
Branch `assets-wave`, base 705a05f (live). Pictures of all packs: `docs/asset-review/`. The city model itself stays.

## Rules for everybody
1. Replace, do not scatter. A new model takes the place, size and job of an existing one. Additions only where the table says so.
2. Behind the existing interfaces (`Humanoid`, `CarModels`, `WeaponModels`, `props/kinds`, tiles). Game rules, saves and network messages keep working; ids that are stored or sent stay valid.
3. Real scale: `CHAR_SCALE` 1.1 for people, `CAR_SCALE` 1.2 for vehicles, 1.0 for plants and props that stand in the city (compare with a door and a person).
4. No real names, badges or logos: repaint them. Known: NPC 12 "Los Santos" shirt, NPC 7 team logo (done in the refined version), police badges and lettering, motorbike brands, number plates.
5. Not used: `Source Engine Vehicles.zip` (a plate and liveries match commercial games; our seven rebuilt service vehicles replace it). Nothing from Redline Rush folders; `assets-rr` packs only as before.
6. Files: meshopt or quantised geometry, WebP textures, everything through `fetchAsset`. Loaded when needed, never before the first picture: at most 6 MB extra before the player can walk, about 45 MB extra in total.
7. Speed: medium on the Intel card at most 10 percent slower than 705a05f in the scenes of `docs/RENDER-RESULTS.md`. Every group has near, middle and far versions; far plants and people are instanced. Never test on the NVIDIA card.
8. If a new model fails to load, the old one is drawn. Nothing may stop the game from starting.
9. Before and after pictures from the same spot for every group. A swap that looks worse than before goes back, and is reported.

## A. Plants (existing ones are triangles baked into the tiles, told apart by texture only)
Survey: `tools/map/plants/survey.py` and `join.py` (numbers below come from them; texture ids from `.cache/textures.json`).

| Existing | Count | New |
|---|---|---|
| Trunk 189, 1999 with a two-picture broadleaf crown (172), 12 to 30 m | about 1,260 trees | palms. Beach and promenade: coconut (tall, small, leaning variety). Boulevards and hotel fronts, in rows: one kind per row, date or fan. Parks and gardens: mixed. Lengthen the trunk, never the crown; nothing above about 20 m |
| Broadleaf clumps without trunk 172 | about 3,700 clumps, 3 to 12 m | above 5 m: broadleaf trees of the Gravel Rally pack, summer only, warm-climate shapes; below: its bushes |
| Dense shrub 190, orange tree 2235 | 350, 180 | bushes, small round tree |
| Fan palm clump 229 | 1,140 | low fan palms, strap-leaf plants |
| Big-leaf plant 500 | 140 | banana, monstera |
| Reeds 1092, grasses 176, flowers 940, 1126, 1276, 903 | 350 clumps | grass tufts, ferns; flower beds keep their pictures if nothing matches |
| Ivy 193, 1693, hedges 34, 82, 1560, 1556, 1249 | walls | stay (they are wall surfaces) |
| `groundcover` system | generated | grass tuft and fern models close to the camera |

No spruce, pine, bare or snowy trees: wrong climate. Same position, turned at random but fixed per plant; wind as now; trunks keep their collision. The nav grid, map picture and atlas do not change.

## B. Street props (`streetlife`, `props/kinds`, `vendors`, `citylights` lamp posts baked in tiles stay)
Hydrant, parking meter, bench, bin, dumpster, newsbox, bus stop, kiosk and food carts, sign, barrier, cone, pallet, barrel, crate: use the model from City Props, Street Objects or Arabic Street (first two preferred, American look). Same `kind` ids, sizes within 15 percent so that physics stays right. New kinds allowed where the city has none and they belong: post box, planter with a plant, bollards at promenades, cash machine at shop fronts, A-board. Clearly Middle Eastern items only as single food carts.

## C. People
| Role | New |
|---|---|
| Playable characters (12 ids in `presets.js`) and matching story people | the ten refined people, `~/Downloads/neon-vice-chars`, with outfits, accessories, cloth near the camera. Ids stay; two presets without a match share a person in another outfit |
| Pedestrians, tourists, office, shoppers, gangs | the other ten of the 20 NPC pack (1, 2, 3, 5, 10, 12, 16 and the ten refined ones in other outfits), rigged with the same rig scripts |
| Police | 18, 19, 20 with invented badges |
| Medics, fire crew, builders, waiters, vendors, cleaners, sport | the matching people of the 100 Retro pack (paramedic 42, nurse 43, surgeon 44, firefighter 41, builders 21, 33, 50, chef 78, waitress 76, postman 80, taxi driver 61 and so on) |
| Crowd beyond about 25 m | 100 Retro pack, one instanced mesh with baked motion |
| Left out | fantasy figures of the Retro pack (3, 4, 7, 8, 10, 24, 45, 52) except at the costume event or docks (diver) |

Period suits, vests, caps and masks of Modular enemies and Special Agent: gang and guard clothing if time allows; report if not.

## D. Vehicles
| Existing id | New |
|---|---|
| bayline, ambulance, swat, packhorse, tumbler or gravelback where they match | bus, ambulance, policevan, boxtruck, garbage of `~/Downloads/neon-vice-vehicles/final` |
| new ids | semi with trailer, towtruck (jobs and roadworks may use it) |
| razor, marrow | best matching sport bike and chopper; new ids: scooter, classic, naked, quad |
| new class `classic` | 1950s Car Variety Pack (convertibles, wagons, old taxi, mail jeep, caravan parked) in traffic at a low rate: rich, beach, Little Havana |
| far traffic beyond about 80 m | Traffic Cars shells if lighter than the present far versions, else keep |
| cars from `assets-rr` | stay |

## E. Weapons (`docs/asset-review/weapons-lowpoly-pro.jpg`, numbers from 0)
pistol 23, smg 24, shotgun 16, rifle 21, bat 5, knife 13. New: revolver 19, heavy pistol 6, sawn-off 18, sniper rifle 20, machete 15, sword 12, axe 7, hammer 10, spade 29 as grave-digger tool, police baton 27, pan 25 as a joke find. Police: pistol 8, rifle 28. The other rifles as rare variants (skin of `rifle`), no new rules. Grenade and molotov stay generated. The pack has one texture only (the bat): materials are assigned by part.
