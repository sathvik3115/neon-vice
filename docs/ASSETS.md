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

# Second wave (28 December 2026)

Sources, unpacked: `~/Downloads/neon-vice-wave2/src/<pack>` (assets-vc zips of 28 December, `bikes`, and `rr-full`, `rr-hyper`, `rr-wrecked`, `rr-traffic` of assets-rr).
Numbered pictures of every model, with the whole pack as it stands: `~/Downloads/neon-vice-wave2/sheets/<pack>.jpg`; `scripts/sheet.py y|z pack` draws one again.
The packs have no material files: textures are matched by name. Never open `~/Documents/personal/redline-rush*`.

## F. All cars of `assets-rr` (owner's priority) - nv-cars
In use before: 11 different cars. Wanted: every complete, distinct car of full, hyper, wrecked and traffic; then the ones left of 1950s and the detailed ones of Traffic Cars.
Leave out only true duplicates, loose parts and models broken beyond repair, each named in the hand-over with the reason. Same quality as the present ones: doors, bonnet, boot, lamps, glass, wheels,
seats, damage, three distances. Invented names, no real badge, plate or logo. The open racing cars: at the races and parked in rich garages, not in daily traffic.

## G. Bikes pack, all of it (owner's priority) - nv-vehicles
In use before: 6 of about 24. Every complete one: turning wheels, steering fork, springs front and rear, lamps, indicators, stand where it has one, dash glow, exhaust point, rider's hands on the grips and feet on the pegs, pillion.
Then in this order: H.

## H. Other vehicles - nv-vehicles, after G
| Pack | Becomes |
|---|---|
| different-vehicles-pack | fire truck (firetruck), helicopter (dragonfly, airone), speedboat (squall), small plane (sky and airport), backhoe, tractor, tuk-tuk, bicycle, flatbed; jets and tank only as things standing at the military base; the two jet packs are left out |
| australian-vehicle-pack | coast guard boat, patrol boat, rubber boat (skipper or new), fire or rescue plane at the airport |
| madiz-yacht | yacht at anchor off Ocean Beach, reduced hard, deck to walk on; cabins only if cheap |
| construction packs (two) | the machines of roadworks (tumbler, stilts, whisk, burrow, ramhorn, flatfoot, grumble, heron) and new ones; the seated workers are not used, ours sit in them |

## I. Animals, grenades, beach - nv-env
dogs (both packs), cats, seagull (12 poses of one flight), birds (130 poses of one flight); grenade pack for grenade, smoke, flash (molotov stays unless one fits);
psx-beach pack: loungers, parasols, lifeguard tower, beach hut, jetty pieces; payphone `old-bar` 39; cafe tables and chairs of `old-school-cafe-3d-motel`.

## J. Rooms - nv-surfaces (houses the city's inside life)
The owner wants as many rooms as possible, true to life, from the interior packs in `assets-vc`; what is missing we build with real textures. This replaces "room shapes stay": a pack that is a whole room (police station, old bar, food bar,
clothing store, simple shops, old school cafe, garage) becomes that room, fitted to the cell system, with anchors, people, uses and doors working as before.
1. Existing 18 kinds first, with the pack furniture: safehouse, garage, policeStation, hospital, cafe, bar, diner, clothes, supermarket, mall, mallSmall, office, hotel, gunshop, nightclub, gym, bank, fireStation.
2. **Safehouse with parking garage**: walk or drive in, 4 to 10 bays by price of the house, the player's stored cars and bikes really stand there (`economy/garage.js`), workbench, door to the flat.
3. **Repair garage**: lift, tool walls, tyres, paint corner; the car being repaired is seen.
4. New kinds, each with people, a use and hours: law office, newspaper office, estate agent, travel agent, call centre, detective; bakery, butcher, greengrocer, corner shop, pizza, burger bar, ice cream, liquor store, sushi or seafood;
   pharmacy, clinic, dentist, barber, beauty salon, tattoo; electronics, records, books, toys, jeweller, furniture, sports, surf shop, florist, pawn shop, hardware, laundrette; arcade, cinema foyer, pool hall, casino room;
   motel room and reception, flats of three price levels, church, library, courtroom, radio studio, warehouse, boat shop, car showroom, underground car park.
   Not one room copied under many names: several layouts and colours per kind, seeded per door.
5. More doors in the city, on fronts that fit the trade, spread over all districts.
Budget: each room fetched at its door, at most 1.2 MB, textures shared in the kit; all rooms together at most 30 MB. Real brands out. EN and NL for every sign, name and use.

## K. Built by ourselves - nv-env
Molotov (bottle with label, liquid that moves, cloth wick with flame) and newspaper box (steel, glass door, papers, coin slot, worn paint), both with real textures at the quality of the pack models.

## Rules for all
- Start of the game: not one byte more than now. New models are fetched when first needed and dropped again; memory limits per kind. A missing file never breaks the game.
- Medium at most 10% slower than 705a05f. Hard total for `public/`: 160 MB; largest single file 4 MB.
- Real brands, badges, plates, agency names and flags of real services are painted out.

# Results (28 December 2026)

| Section | In the game | Left out, with the reason |
|---|---|---|
| F cars | 72 new cars; every complete, distinct car of `rr-full`, `rr-hyper`, `rr-wrecked` and `rr-traffic`, 5 more of the 1950s pack, 6 of Traffic Cars. 163 vehicles in all | full 14/46 (same as venado), 38/80 (no sides or roof), 84 (loose tyres); traffic 14 to 19 (copies of 0 to 5), sedan of 5 (same as 8), gun carrier of 4; Traffic Cars: about 15 shells with painted-on windows, one whose picture is a copyrighted photograph, loose parts |
| G bikes | all 24 complete ones and a bicycle: fork, swing arm, side stand, lamps, wheels move | number 7 is only a wheel |
| H other vehicles | fire engine, helicopters, boats, yacht, aeroplane, tractor, tuk-tuk, car carrier, 13 working machines with moving arms; tank and jet standing at the airfield | second construction pack (more of the same, lying inside each other), jet packs, yacht cabins (200,000 triangles), Australian off-roader and bus |
| I animals, grenades, beach | 27 dogs, 14 cats, gulls, pigeons, 8 grenade shapes, loungers, parasols, lifeguard chairs, payphone, cafe tables | beach hut and jetty pieces: the map has its own, baked in. Smoke, flash and five more grenades are shapes only |
| J rooms | 67 kinds, 104 layouts, 176 places; home garage with the player's own cars | |
| K own work | molotov, newspaper box | |

How each group is built and rebuilt: headers of `tools/cars/build.mjs`, `tools/animals/`, `tools/weapons/thrown.mjs`, `tools/props/more.py`, `tools/interiors/build.mjs`.

## Joined and measured (28 December 2026)
Medium, 1920 x 1080, Intel card, old (705a05f) and new by turns, three rounds, best round each: causeway 35.8 / 36.0 fps, Downtown 58.9 / 59.0, wet Ocean Drive 46.2 / 47.3.
Script takes 1 to 4 ms more a picture. Start on the same laptop: 17.2 s before, 20.3 s now; 9.1 MB before, 13.4 to 13.8 MB now (not compressed), so the rule "not one byte more" was not kept.
After a release the file mirror refuses some files (403) for a few minutes; the game then takes them from Vercel. Ask it for every file of `public/` once.
