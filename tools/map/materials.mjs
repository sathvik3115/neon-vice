// Says what every texture layer of the city is made of, from its name, its surface class and its colours, and writes
// src/world/materials/layers.js for the world shader (src/world/materials/index.js holds what the classes mean).
// usage: node tools/map/materials.mjs   (after build.mjs; reads .cache/texnames.json, manifest.json, tex/)
import fs from 'node:fs'
import { fileURLToPath } from 'node:url'

export const NAMES = ['plaster', 'asphalt', 'concrete', 'grass', 'sand', 'dirt', 'metal', 'wood', 'brick', 'tile', 'chrome', 'cloth', 'glass', 'roof', 'plant', 'water']
const M = Object.fromEntries(NAMES.map((n, i) => [n, i]))

// first match wins
const RULES = [
  ['water', /^SPAD_WATER|^STARWATER|WATERLILI|^POOL$|DT_POND_TOP/],
  ['glass', /GLASSBLOCK|GREEN_GLASS|GLASSPANEL|GLAS_WIN|MALLWIN_32|^GLASS|CARSHOWWIN|DT_GREENWINDOW|DT_BIG_GREEN|DT_SCYSCRAP|DT_BLUEYWIN|BIG_WIN|MALLWINDOW|OFFICEGLASS|GLASSOFFICE|AIRPORTWINDOWS/],
  ['chrome', /CHROME|DT_MARS_STEEL|ALUMINI?UM|ALUMOX|DIAMONDP|COF_METAL|BOW_BAR_METAL|FREEZERDOOR|LIFTDOOR|^FRIDGE|OVENFRONT|GOLD128/],
  ['cloth', /AWNING|CANOPY|CARPET|_SEAT|SEAT_|SEAT0|SOFA|VELVT|FUNCURT|FABRIC|SHIRT|FLAG|LEATHER|POOLCOVER|AMMU_CAMO|CARDBOX|WALLPAPER|BED_MATERIAL|SANDBAG|BACKDROP/],
  ['metal', /METAL|CORR(U|_)|CORUG|CORRR|RUST(?!OM)|STEEL|FRATE|SJMFRATE|CARGO|SHUT|GIRDER|SCRPYD_(CRANE|BALER|SHREDDER|WALL_CRGATED|TRK|HNGR|CYL|AXLE|ENGINE|CAR|BODY|SWITCH|DOOR|SHELVS|JUNK)|GARAGE ?DOOR|GRGDOOR|ROLLERDOOR|LOADING_?(BAY)?_?DOOR|LOADINGDOOR|LOADBAY|IND_DOOR|INDUSTDOOR|VENT|AIRCON|GENERATOR|ELECBOX|ELECTRICBOX|FUSEBOX|TANK|SKIP_|TRASHDUMP|CRANE|LADDER|LAMP?POST|PIPE|SHIP|BOAT|TAFFIC|MAILBOX|POSTBOX|PARKMETER|PETROLPUMP|AP_FUEL|VAN(BACK|SIDE)|BUS_STOP|TOOLBOX|TOOL_|BANDING|YELLOWSCUM|DOORPLATE|^IRON|CASTIRON|FENCE|RAIL|SCAFF|GATE|BARB|WIRE|^MC_FRAME|BRIDGE_(BLOCK|THING)|DT_COPPER|ELEVATOR|SAFE|LOCKER|TAXI|ROADSIGN|BRIDGESIGN|CHEV|STOPSIGN|TILL$|SPRINGBOARD|BIN|GRID|MESH|DT_FANVENT|TAR_?TANK|MP_BIGMETAL|WHEEL|^CAR\d|COMPOUND_ALARM/],
  ['wood', /WOOD|WD\d|PLANK|TIMBER|BOARDS|DECK|FNCEWUD|CRATE|WUD|_WD|SHACK|TIKI|REED1|HUT|PNTOON|JETTY|BARN|HOOS|CHIPBOARD|TELEPOLE|EST_TREE|LOUNGER|BENCH|PLANTER|CABINET|PORCHDOOR|BDOOR|CDOOR|HUSDR|MANSDOOR|SJMDR/],
  ['plant', /VEGETACIJA|HEDGE|IVY|FERN|SHRUB|BOOSH|FLOWER|^ROSES|PRODGRASS/],
  ['roof', /ROOF(?!BUILD|.*(DOOR|WIN))|AROOFBIT|SCHINDLE|SHINGLE|HUSRUF|PESHRUF|PESHUTRUF|SJMRUFHUS[23]|^RST256/],
  ['tile', /MARBLE|TILE|FLOOR|FLODR|FLR|MALLFLOOR|MOSAIC|HALL_|DINERFLOOR|TERRACOT|TERACOT|POSHHOTEL|POOLSIDE|POOLWALL|SWIMPOOL|POLLTILE|EST_CORR|CL_STATUE|DT_VAJ|DECOBUILDKB27|TENTRANCE|TILED|BLUEASH|LAKEBED/],
  ['brick', /BR(I)?CK|BRICK|COBBLE|STONE(?!DOOR)|ROCK(?!CITY|STAR)|MONOBLOC|CRAZYPAVE|BREEZE|DARKWALLB|SLABS$|BUMPTILE|WALLROT|GRIMEBRICK/],
]

export function classify(name, surf, cutout) {
  for (const [c, re] of RULES.slice(0, 2)) if (re.test(name)) return M[c]
  if (surf === 1 || (surf === 7 && !/WALL|PILLAR|DOOR|GATE|NOPARK|POLICE|LINE_TEX/.test(name)) || /^ROAD(1256|2_256)$|ROAD_.*(TARMAC|_TAR_|ROADJUNCT|ROADCORN|DT_ROAD)|SJMCARGR|SJMRUFRD|SJMSEW|BOW_ROAD|PLANE ROAD|PINKROAD/.test(name)) return M.asphalt
  if (surf === 3) return /CARPET/.test(name) ? M.cloth : /HEDGE/.test(name) ? M.plant : M.grass
  if (surf === 4 && !/SANDSTONE|SANDBAG/.test(name)) return M.sand
  if (surf === 5 && /GRVL|GRAVEL|DIRT(?!Y)|GROUND|MUD|EARTH/.test(name)) return M.dirt
  for (const [c, re] of RULES.slice(2)) if (re.test(name)) return M[c]
  if (surf === 2 || /^ROAD_|^RMBL_|CONC|CNC|PAVE|SLAB|DOCK|BRIDGE|STEP|STAIR|PATIO|KERB|GROUND|STADIUM|SEA_?WALL/.test(name)) return M.concrete
  if (surf === 5) return M.dirt
  return M.plaster
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { default: sharp } = await import('sharp')
  const ROOT = new URL('../../', import.meta.url).pathname
  const names = JSON.parse(fs.readFileSync(ROOT + 'tools/map/.cache/texnames.json')), manifest = JSON.parse(fs.readFileSync(ROOT + 'public/world/manifest.json'))
  const strips = [], count = NAMES.map(() => 0)
  let even = 0
  for (const [i, s] of manifest.strips.entries()) {
    const { data, info } = await sharp(`${ROOT}public/world/tex/s${i}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
    let row = ''
    for (let j = 0; j < s.n; j++) {
      const c = classify(names[i][j], s.surf[j], s.cutout)
      count[c]++
      // a picture without marks, edges or a pattern may be laid over itself at another size to hide its repeat
      let loose = 0
      if ([M.asphalt, M.concrete, M.grass, M.sand, M.dirt].includes(c) && !s.cutout) {
        const N = 6, mean = new Float64Array(N * N * 3), z = s.size, ox = (j % s.cols) * z, oy = Math.floor(j / s.cols) * z, k = z * z / N / N
        for (let y = 0; y < z; y++) for (let x = 0; x < z; x++) { const o = ((oy + y) * info.width + ox + x) * 4, b = (Math.min(N - 1, Math.floor(y * N / z)) * N + Math.min(N - 1, Math.floor(x * N / z))) * 3; for (let q = 0; q < 3; q++) mean[b + q] += data[o + q] / k }
        let worst = 0
        for (let q = 0; q < 3; q++) { const v = [...mean].filter((_, n) => n % 3 === q); worst = Math.max(worst, Math.max(...v) - Math.min(...v)) }
        loose = worst < (c === M.asphalt || c === M.concrete ? 17 : 34) ? 1 : 0
        // joints between slabs are thin and do not show in the means
        if (/SLAB|TILE|BLOCK|PAVE|CORNER|LINE|CROSS|CHEVRON|PARKING|TENN|JUNC|BRICK/.test(names[i][j])) loose = 0
        even += loose
      }
      row += String.fromCharCode(65 + c + (loose ? 32 : 0))
    }
    strips.push(row)
  }
  fs.writeFileSync(ROOT + 'src/world/materials/layers.js', `// Written by tools/map/materials.mjs: one letter per texture layer, A plaster, B asphalt and so on (CLASSES in index.js);\n// small letters may be mixed with themselves.\nexport const LAYERS = ${JSON.stringify(strips).replace(/","/g, '",\n  "')}\n`)
  console.log(NAMES.map((n, i) => `${n} ${count[i]}`).join(', '), '| loose', even)
}
