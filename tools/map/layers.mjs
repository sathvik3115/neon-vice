// Classifies every layer of the world's array textures (window, shopfront, neon, sign, lamp, plant, wet ground)
// and finds the panes in each facade texture. Writes public/world/layers.json for src/systems/citylights.js.
// usage: node tools/map/layers.mjs [preview.png]   (run after build.mjs; reads texnames.json, manifest.json, tex/)
import fs from 'node:fs'
import sharp from 'sharp'

const C = new URL('./.cache/', import.meta.url).pathname
const OUT = new URL('../../public/world/', import.meta.url).pathname
const names = JSON.parse(fs.readFileSync(C + 'texnames.json'))
const manifest = JSON.parse(fs.readFileSync(OUT + 'manifest.json'))

// Sorted by eye from contact sheets of all 2200 layers; the names alone do not tell.
const SETS = {
  window:
    'YEL_STRIPE_WALL1|LITEGREYWIN1|TENSTRIPE256128|DT_GREENWINDOW|DT_SANDSTONE5|DT_YELLOWWIN1|DT_YELLOWWIN2|' +
    'CREAMWALL1|DT_FSTATION_WINDOW1|FIRESTATION_WINDOW3|DT_FSTATION_WINDOW2|WHITEWIN1|DT_SCYSCRAP6|DT_SCYSCRAP7|' +
    'DT_BIG_GREEN_WINDOW|MC_WINDOW1|SJMCWALL3|SJMCWALL2|SJMMWALL3|SJMBWALL2|SJMSCRUFF2|DT_SCYSCRAP_DOOR2|DT_BLUEYWIN|' +
    'DT_SHITWINDOWS|HOS105E|SJMSCRUFF4|SJMSCRUFF8|ANSJMB|SJMBLUE2|SJMBLUE3|SJMBLUE4|SJMBLUE1|SJMRUFHUS1|SJMFAD2|' +
    'SJMYEL2|SJMBRWN2|SJMNW4|SJMCWALL5|SJMDWIN1|SJMDWIN2|ASJMN1|SJMWINS|SJMSCRUFF1|GWALL256HI|GWALLB256HI|' +
    'RUFWALL256HI|ARUFWALL2256|SJMSCRUFF3|GREDR256HI|GREWIN256HI|' +
    'HATDR256HI|SJMHOT9C|SJMORAN1|SJMORAN3|LHAVBUILDTOPA256|DECOACWALL2B_256|DT_GRNWALL3|DT_GRNWALL2|' +
    'ROAD_DT_LITEBUILD_2|ALLEYWALLA_256|LITTLECAFEB256|ACFLATSWALLGREEN1_256|ACFLATSWALLGREEN2_256|MALLEXTTOPT01|' +
    'HOTELWIN2BLUE_256 COPY|MALLEXTMID01|ACFLATPINKMID3_256|ACWINDOW1256|HOSPITAL05_128|SHPFRNTS3WINDW02|' +
    'SHPFRNTS3WINDW01|MANSIONWIN1|DECOWINDOW1_1256|NB_HOTEL4WINDOW1_256|NB_HOTEL4TOP01_128|NB_HOTEL401_256|' +
    'NB_HOTEL704_256|NB_HOTEL701_256|NB_HOTEL707_256|NB_HOTEL703_256|NB_HOTEL702_256|NB_HOTEL06WALL02_256|' +
    'NB_HOTEL06WALL01_256|RESIDENTIALWIN6_128|BEACHHOUSE28_128|BEACHHOUSE26_128|NB_HOTEL402_256|NB_HOTEL4WINDOW2_256|' +
    'NBPOL02_64|NBPOL01_128|SHOPTOP01_128|ROOFBUILD10_128|ROOFBUILD04_128|ROOFBUILD06_128|ROOFBUILD08_128|' +
    'ROOFBUILD05_128|RESIDENTIALWIN5_128|ROOFBUILD07_128|DECODOOR3_1256|RESIDENTIAL1|GOLF_CLUB1|EST_MANSION_WINDOW|' +
    'PIZZATOP_128|HOSPITAL01_256|PILLARBUILD_128|SHOPWINDOWHIGH2_256|HOTELWIN2_256|RESIDENTIAL4|SHOPTOP02_128|' +
    'ROOFBUILD01_128|RESIDENTIAL2|RESIDENTIAL3|HOTELGREEN1_256|SPAD_BUILD1C2|SPAD_BUILD1C|DECOWALL4_128|' +
    'GLASSOFFICE1_256|WOK&ROLL2_128|BEACHHOUSE4_128|NBTHOTEL8WINDOW01|NBTHOTEL8WALL01|NBTHOTEL8WINDOW04|' +
    'HOSPITAL03_256|HOTELYELLOW1_256|CHARWIN1B|OS_WIN1|OD_BIGHOTWIN1|ARCH04_128|AIRPORTWIND06|AIRPORTWALL_1|' +
    'AIRPORTWINDOWSMALL1|SJMSCRUFF7|SMALLVILLA256128|YELLOWBUILDA256|YELLOWBUILDC256|TOPFLOOR2B256|ALLEYANDWINDOW256|' +
    'ORANGEBUILDWINDB256|WS_ALLEY1_256|SUITSHOP01_128|VILLAFRONT256|WINDORESIDENTIAL256|TOPFLOOR|HEALTHCEN01_128|' +
    'VILLADARKWIND512|DECOWINDOW1_2256|2WINDOWS|RESIDENTIALWIN1_256|DOOR1|POLICEHA01_128|' +
    'DOUBLEHAVWIND256|OFFICE01_128|AP_HOTEL2|AP_HOTEL4|AP_HOTEL3|ACFLATPINKBASE3_256|ACFLATPINKMID2_128|CARSHOWWIN1|' +
    'RESTWIN1|BEACHHOUSE5_128|BEACHHOUSE6_128|BEACHHOUSE9_128|BEACHHOUSE15_128|ACFLATPINKMID1_128|ACFLATPINKBASE1_256|' +
    'ARCH02_128|ALLEYWALLB_256|DECOWALL1256|BRIDGETOP01_128|BEACHHOUSE19_128|BEACHHOUSE22_128|BEACHHOUSE24_128|' +
    'BEACHHOUSE23_128|BEACHHOUSE20_128|BEACHHOUSE21_128|CGUARD_WIN4|CGUARD_WIN3|WAREWIN5|CGUARD_WIN2|PORTA_256128|' +
    'WAREWIN2|POSH1_128|CGUARD_WIN1|WAREWIN1|RESTAURANTOP1_256|POLICEHA02_128|VILLA ARCHED WINDOW 128|' +
    'VILLA LONG ARCHED WINDOW 128|VILLABIT256|RESIDENTIALWIN4_256|WALLWIND128|MAN_STUCCO_WIN_256|MAN_WALL_EXT3_256|' +
    'BEACHHOUSE2_128|GREENWALLWIN2|MARINADOOR1_256|TOPWALLAC3_256|HOTELQUARTER2_256|SHOPTOP04_128|BEACHHOTEL1256|' +
    'ARCH03_128|OS_WIN2|DECOBUILDKB7_BTM|DECOBUILDKB7_TOP|POLICE01_128|POLICE02_128|POLICE03_128|DECOACWALL2_256|' +
    'RESIDENTIALWIN3_256|HOTELRED1_256|MARINAWINDOW1_256|POSHBASE3_256|TOPWALLAC1_256|HIGHWALLBIG1_256|TOPWALLAC2_256|' +
    'HOTELBLUE1_256|GREENSHOPTOP1_256|HOTELWALL256|SCMGARAGE3_128|SCMGARAGE4_128|TOPWALL1_256|DECOBUILDKB11TOP_256|' +
    'ACFLATPINKBASE2_256|HOSP03_256|HOSPDOOR_128|ROAD_HOSP02_128|HOSPDOORTOP_256|HOSP01_128|HOTEL2BASE1_256|' +
    'MODERNBUILD6_128|WALLWIND256|POSHENTRANCE2_256|NEWXREFHSE128|APARTMENTWIN1_256|DISUSEDHIGH1_256|' +
    'ACDETAILWINDOW1_128|PINKBUILDMIDWALL2_256|PINKHIGHRISETOP1_256|ACMIDDLEWINDOW1_128|RESIMEXWIN4_256|' +
    'ACFLATSWALL2_256|PINKBUILDTOPWALL1_256|ACMIDDLEEND1_128|PINKHIGHRISEBOTM1_256|PINKBUILDBOTWALL1_256|' +
    'ACMIDDLEWINDOW1_256|LARGEWALL3_256|HOTELQUARTER1_256|WINDOWHAVB256|HARRYBOTMWIN3_256|HARRYDOORTOP_256|' +
    'HARRYBOTMWIN2_256|HARRYBOTMWIN4_256|POSHUPPER3_256|CLOSEDWIN1_256|WINDOWSSET1256|DECOBUILDKB20BTM_256|' +
    'DECOBUILDKB20TOP_256|HOSPITAL01BLUE_256|DECOBUILDKB15B_BTM|WS_ALLEY1_128|HARRYTOPWIN1_256|HARRYBOTMWINBL3_256|' +
    'DISUSEDJOIN1_256|PINKBUILDMIDWALL1_256|LARGEWALL2_256|LARGEWALL1_256|LARGEWALL4_256|BLANKWALLDOR1_256|' +
    'HOSPITAL01PINK_256|WASHDECOWALL1256|PHARMACY1_5256|TOPFLOOR2X256|HOTELWINDOW2|POSHBSEBLNK_256|SHOPTOP03_128|' +
    'DECOBUILDKB25_256|DECOBUILDKB9_256|HOTELQUARTER3_256|HOTELSIDE1_256|HOTELSIDE2_256|HOTELQUARTER4_256|' +
    'WINDDOOR_128|GLASSOFFICE2_256|HOTELWINDOW1|TIDEWIN1|CLOTHES2_256|DECOACWALL1_256|LARGEWIN1_256|WINDOW3256|' +
    'DECOWALL2256|DECOWALL2BLANK256|HOTELBASE1_256|POSHUPPEREND1_256|POSHUPPER1_256|POSHUPPER2_256|POSHBSEBLNK2_256|' +
    'ACFLATSWALL1_256|RESIDENTIALWIN2_256|CHURCHWALL1_256|APARTMENTWIN4_256|CHURCHWALL3_256|JEWBUILDWIN1_256|' +
    'JEWBUILDWIN2_256|PINKWIN3_256|YELBLUESTRIPED3_256|YELBLUESTRIPED2_256|PINKWIN1_128|RESIMEXWIN1_256|' +
    'CHURCHWALL6_256|PINKWALLTOPWIN128|DISUSEDJOIN2_256|POSHBASEBLUE1_256|RESIDENTIALWIN4_128|SPANISH-ISH_UPPER256|' +
    'ROAD_SPANISH-ISH_LOWER256|WS_PLAINWINDOW1|NSHOTELWIN2|SHPFRNTS3DOOR02|SMALL64|BEACHHOUSE11_128|BEACHHOUSE12_128|' +
    'BEACHHOUSE13_128|BEACHHOUSE14_128|BANK1_64|VILLA ARCHED WINDOW 64|DECO15RAIL|MBHUTWIN|' +
    'BAND01_64|HOSPITAL06_256|BPHQWINDOW2|GREENWIN1|HOSPITAL3|BIG_WIN2|GREYWALL2|CREAMWIN1|GREENWIN2|MIAMI014|' +
    'GREYWIN2|MIAMI000|TURQWIN1|DT_SCYSCRAP2|DECO_SCRAPERKB_1|ASJMHOT1|SJMHOT9B|MIAMI001|APARTMENTWIN2_256|' +
    'MODERNBUILD1|APARTMENTWIN5_256|APARTMENTWIN3_256|NB_HOTEL06WALL03_256|DT_SCYSCRAP1|ROAD_APARTMENTWIN6_256',
  shop:
    'SHOP6|DT_SHOP15|SFFRONT21_256|IND_FABRIC128|COINLAUNDRY4_256|DT_SCYSCRAP_DOOR1|DT_GENERIC_SHOP|SHOP4|MIAMI015|' +
    'IND_CLOTHES_256HI|SHOP3|SHOP1|DT_SANDSTONE6|DT_POSH_HOTEL_DOOR2|IND_PSYCHIC128|MIAMI016|DT_POSH_HOTEL_WINDOW|' +
    'DT_POSH_HOTEL_DOOR1|MIAMI006|GROCER1_KB256|FIRESTATION_DOOR_TEST|GRILSTEAKFRONT2256|SHOP2|SJMCWALL1|ITALY_CDS256|' +
    'PHARMACY1_1256|BOW_BAR_ENTRANCE_DOOR|DT_SCUM_GARAGE2|LHAVBEIGESHOP3256|GREENSHOPBASE1_256|DELIVERY_128|SJMNW2|' +
    'SJMFUNWIN2|SJMFUNWINPC|SHPTON256HIX|SHPCAM2561HI|SPDRAP256HI|SHPBILL256HIXVX|SJMSHP|SH256HICXC|SHPH3R1HICC|' +
    'SHPHR1HIX|SHPCIG256KIV|SHPSM256HIV|SHPBOT256HIXV|LHAV_SHOPS2_256|ASJM3|SJMSHOP2|SJMHOT9D|RUNDWN256HI|SJMCAF2|' +
    'SJMCAF1|SJMHOT9|CORPORATE1|GREENSHOP2_128|DT_MODERN_DOOR|DT_LITEBUILD_8|SHOPWINDOWLOW2_256|BOW_PIZZA_WIN|' +
    'BANANA_256|PHARMACY1_4256|SHOPNEWKB2_128|SHOPNEWKB_128_12|CORPORATE2|CORPORATE3|CLEARANCE01|STITCHUP01|' +
    'BEACHWEAR01|NB_HOTEL708_256|DECODOOR3_2256|BEACHSCOOTER1_1256|DECODOOR2256|GREENTILE1_128|' +
    'NB_HOTEL4ENTRANCE01_256|ARCH01_128|CORPORATE2B|GRILSTEAKFRONT1256|COINLAUNDRY3_256|ACHOTELDOOR1256|CHARWIN4|' +
    'CHARDOOR1|AIRPORTDOOR1|AIRPORTWINDOWS1|AIRPORTDOOR3|SJMMUS1|SJMMUS2|CIGARSHOP256|FLORISTS256|PARKING256|' +
    'SHOPREDCANOPY256|LHAV_SHOP7|SHOPCUBANA256|LHLIGHTSHOPA256|LHAVBUILDTOPBTMB256|LHAVBUILDTOPBTMA256|SHOPCUBANB256|' +
    'LHAV_SHOPS1_256|KEYSHOP256|LHAV_SHOPS5|LHAVSHOPSB256|POLICEDOOR256|PHARMACY1_2256|DIRTSHOPFRONTLHB256|' +
    'LAUNDRETTER256|TOPFLOORX256|HAVPOLDOOR01|LHAVBARBER256|CORPORATE3GREEN_128|LHAV_SHOPS4_256|WEESHOP256|PATIO1|' +
    'SUPERMARKETB256|COINLAUNDRY1_256|RESTRAUNTFRONT1_256|INT01_128|BEACHSCOOTER1_2256|WOK&ROLL1_128|CHANEL1_256|' +
    'COINLAUNDRY2_256|WOK&ROLL1_1256|LHAV_THEATREFRONT2256|LHSHOPH256|DECOBUILDKB11BTM_256|SJMSHOP5|SJMSHOP1|' +
    'GLASSENTRACE_256|MALLWINDOW2_256|MALLWINDOW1_256|INSIDEJEWLERS1_256|GARAGEWINDOWALL1_256|HERMES_256|JEWLERS1_256|' +
    'VERA1_256|ENTRYPHONE1256|RESTAUNTDOOR1_256|RESTAUNTDOOR2_256|DISUSEDDOOR1_256|PHARMACY1_3256|WOK&ROLL1_2256|' +
    'SHOPDOOR1_256|POSHBASE2_256|POSHBASE1_256|DIRTSHOPDOORLHB256|LHAV_SHOPS5NEW|POSHENTRANCE1_256|DISUSEDLOW1_256|' +
    'GRILLWALLLOW1_256|CLOTHES1_256|WASHDECOWALL2256|BEACHSCOOTER1_4256|HOT_DOORS|COLONY2DETAILS|PRADA_256|' +
    'JEWEL02_128|CLOSEDDOOR1_256|TOPWALL2_256|NEWSCAFEDETAILS|CARPARKDOOR4_256|COLONYDETAILS|CORPORATE2NARROW|' +
    'GLASSWIN3_128|CHURCHDOOR1_256|HOTELBASE3_256|OCEANVIEWDOORS|BIGPOSHSIDE1_256|RESTPINKDOOR|RESTPINKWIN2|' +
    'DISUSEDSTRIP_256|BIGPOSHSIDE2_256|BPHQRNDWINDOW_128|COLLINS_3|WOMENS03|COLLINS_1|WOMENS02|COLLINS_5|COLLINS_2|' +
    'COLLINS_4|COLLINS_6|COLLINS_9',
  inside:
    'RFG_1_256|SHOP_FRZR_1_256|SHOP_VEG_2_256|SHOP_VEG_1_256|FOOD13|CASH_REGISTER_128|GEN_TILL|CEILING1|DRUGS2GZ|' +
    'DRUGS1GZ|DRUGS5GZ|DRUGS4GZ|CRISPS_128|TOOL_CABINET|AMMUNITION_128|TOOL_CABINET2|AMMO_GUNBOARD|AMMU_GUNBOARD2|' +
    'AMMU_GUNBOARD4|AMMU_GUNBOARD3|AMMU_AMMO|AMMU_CLOTHES|PIZZAMENU_64|TILL|BOOTWALL_64',
  neon:
    'DT_LUVFISTA|DT_LUVFISTB|ROCKCITYSIGN|JOCKLOGO2|BOW_SHOPSIGNS_OTHER|DT_DEGBOARD|CARWASH_256|GAYGORDOS2_128|' +
    'RAFSIGN3_128|BOW_DRUG_NEON|WKCHARIOT|CL_NEONSIGN|OD_STANSIGN|COF_SIGN1|HOTELSIGNS2_ALFA|HOTELSIGNS1|' +
    'BEIGEHOTEL_128|COLLARCUFFS_128|GGSNEON_64|RAFAELWINDOW2_64|WENIFALL_WHITE',
  // boards lit from behind: the whole face glows, not only the letters
  board:
    'DT_ELECTRIC_SHOPNAME|DT_VROCKSIGN|VROCK_A|WAS_SCRPYD_SIGN_OIL|BIKERSHOP|TAXI01|BOW_BEDS_BIGSIGN|MALLNAME|' +
    'AP_LOGOS2|AP_LOGOS|BOW_LAUNDROMAT|COF_SIGN2|PIZZAFACE|DINER_128|SUNSHINEBILLBOARD|GARAGE_SIGNS|AP_HOTELSIGNS|' +
    'HOTELSIGN|FPBARDAY|AMMUNATION_64|ROCKSTAR64|OD_SHOPSIGNS1B|HANDJOB1_128|PIERBLUE_128|ALT_HOTSIGNS|' +
    'ALT_HOTSIGNS2|ALFA_CI_OLDSIGNS2',
  sign:
    'DT_BILLBOWL1|DT_BILLBOWL2|DT_MARS1|DT_MARS2|DT_VAJ1|DTN_HOSPITAL_SIGN|DT_ROXOR1|DT_AMMU_SIGN1|DT_VCN|DT_FIRE|' +
    'DT_BOWL_TEXTURE|DT_MOISTPALMS1|BIG_BLOCK3|PIZZA01_128|BB_GREASY_128|SJMNW3|HAITGANGWIN|SJMFUNSIG|SHPCIG2256KIX|' +
    'SHPSMX256HIX|SJMWALLHR|SJMWALLHR4|BOW_DRUG_PILLS|BOW_BEDS|CI_OLDAD1|CI_OLDAD5|MALLFLAG|DT_AMMU_SIGN2|SHAFT|' +
    'JOCKSPORT_128|GOLF_LOGO2|MATERIAL #109|SHADYPALMS|OTB_AWNINGNEW16COL|POSTER01|POSTER02|POLICE01|OS_STAND1|' +
    'BIG_BILLS_BOWLS|BOW_DRYCLEAN_PIGSKIN|BOW_DRYCLEAN_SPECIAL|SUPERMARKETA256|AP_SURFER5|AP_SURFBILL1|AP_SURFER3|' +
    'ROAD_AP_SURFER1|AP_SURFER2|AP_SURFER4|HOTRING|AMMUNATION128|VALENTINEPACKGING128|COF_AWNING1|GOTWOOD2|SCREWTHIS|' +
    'WESTHAVEN_128|POOL BOTTOM|STARFISH ESTATES|CHERRYWIN_128|GASHBOARD01|GASHBOARD03|BOW_DELI_CANOPY|' +
    'BOW_DELI_DRINKSIGN|FAREWELL|AP_TRANSPOL1_A|PETSTUFFERS|SUNSHINE_AUTOS_POST|SUNSHINEPOSTERS1|BEEFBANDIT|CANCAN1|' +
    'CANCAN2|EXPLODER|PORTAUTH02_128|STARVIEW|SPANDEX|BUNCHTOOLS|DBP_SECURITY_128|BUYAMERICAN|EXIT_NOEXIT128|' +
    'OCEANVIEW_256|SYNTHANDSON|MILITARY|AMMUNATION|FULLMOON|OCEANVIEW2|KNIFEAFTERDARK|GASSIGN1_256|KRLAWSIGNEW_128|' +
    'KRLAWSIGN2_128|BJSAUTO|SALESIGNS_128|HELIRIDES|DT_TACOGEDDON|DT_COPS|EDDIES01_64|EDDIES02_64|NEWSLOGO64|' +
    'BOW_DRYCLEAN_SHEETS|TAXICO1_64|CARPARK1_64|SPRAYSIGN2_128|SHIPSET7|NAILS|SCREWS|GOTWOOD|WSHCARPARK3_128|' +
    'WSHCARPARK1_128|WSHCARPARK2_128|WSHCRPRKUP2_64|WSHCRPRKUP1_64|WSHCRPRKOUT_64|WSHCRPRKOUT2_64|MC_INSIGNIA1|' +
    'OTB_EXTWIND|MC_H|MC_BASESIGN|FIRELOGO_128|APT_SIGN2|AP_APORTSIGN1|CORRUPTO1|APT_SIGN1|AP_ROADSIGNS1|' +
    'ALFA_HAMMERTIME_128|POLESIGN_128|BPHQBLACK|CASAGRANDEDETAILS|DT_STAD_PARKING_A|YELLOWCOPY|WENIFALL_BLACK',
  lamp:
    'GOLF_LAMP1|LIGHTTOP1|WOODDETAIL1_256|LIGHTLENS|DT_STRIPLIGHT|WAS_SCRPYD_LIGHT_YELLOW|LAMPHEAD|EXITGREEN_64|' +
    'AP_OVERLIGHT|NEONWHITE64|STRIPLIGHTS02|STRIPLIGHTS|CEILINGSPOT1_64|GLOW_CENTER|ML_GLASSWIN|SPOTLIGHTAC1_64|' +
    'CEILING_LIGHT64',
  veg:
    'VEGETACIJA20|SJMBOOSH1BMP|GOLF_HEDGE1|PRODGRASSA|ORNATEFENCE|ALFA_KB_IVY2_256|KB_BALCONY_FERNS|VEGETACIJA16|' +
    'VEGETACIJA2|VEGETACIJA7|VEGETACIJA12|VEGETACIJA8',
}

const KIND = { none: 0, window: 1, shop: 2, inside: 3, neon: 4, sign: 5, lamp: 6, veg: 7, board: 5 }
// how a neon sign behaves: 0 steady, 1 faulty flicker, 2 slow blink, 3 chase
const BEHAVE = { 'GGSNEON_64': 1, 'BOW_DRUG_NEON': 1, 'CL_NEONSIGN': 0, 'BOW_WINDOW_SEETHRU': 2, 'GAYGORDOS2_128': 3, 'CARWASH_256': 2, 'WKCHARIOT': 1, 'HANDJOB1_128': 2, 'DINER_128': 1, 'DT_ELECTRIC_SHOPNAME': 1, 'OD_SHOPSIGNS1B': 1 }
// panes the picture hides (pale glass, coloured walls): boxes in 96ths of the texture, x y w h
const grid4 = (xs, ys, h) => ys.flatMap(y => xs.map(([x, w]) => [x, y, w, h]))
const BOXES = {
  TURQWIN1: grid4([[17, 13], [54, 27]], [7, 55], 26),
  APARTMENTWIN2_256: grid4([[8, 14], [31, 8], [41, 9], [64, 14]], [5, 29, 53, 76], 12),
  APARTMENTWIN4_256: grid4([[8, 14], [35, 15], [61, 10], [72, 12]], [6, 30, 54, 78], 13),
  MIAMI001: grid4([[0, 24], [24, 24], [48, 24], [72, 24]], [3, 15, 27, 39, 51, 63, 75], 6),
  ROAD_DT_LITEBUILD_2: [[14, 28, 78, 45]],
  DT_SANDSTONE5: [[10, 10, 74, 18]],
  OFFICE01_128: [[5, 12, 38, 20], [52, 12, 38, 20], [5, 42, 38, 44], [52, 42, 38, 44]],
  SPAD_BUILD1C2: grid4([[4, 42], [50, 42]], [4, 26, 48, 70], 20),
  TOPFLOOR2X256: [[6, 14, 86, 42]],
  POLICEHA02_128: [[2, 2, 92, 92]],
  ...Object.fromEntries(['HARRYBOTMWIN3_256', 'HARRYBOTMWIN4_256', 'HARRYBOTMWINBL3_256', 'CLOSEDWIN1_256'].map(n => [n, grid4([[8, 18], [29, 18], [50, 18], [71, 18]], [24], 62)])),
  HARRYBOTMWIN2_256: [[8, 24, 18, 62], [71, 24, 18, 62]],
  ...Object.fromEntries(['BEACHHOUSE11_128', 'BEACHHOUSE12_128', 'BEACHHOUSE13_128', 'BEACHHOUSE14_128'].map(n => [n, [[4, 4, 88, 88]]])),
  NEWSCAFEDETAILS: [[9, 51, 38, 42]],
  COLONYDETAILS: [[54, 62, 16, 27], [82, 62, 10, 27]],
  COLONY2DETAILS: [[54, 62, 16, 27], [82, 62, 10, 27]],
  ACDETAILWINDOW1_128: [[24, 7, 23, 50], [51, 7, 23, 50]],
  POSHBSEBLNK2_256: [[30, 16, 28, 26], [72, 16, 10, 10]],
}

const G = 32
const kinds = new Map()
for (const [k, list] of Object.entries(SETS)) for (const n of list.split('|')) kinds.set(n, KIND[k])
const boards = new Set(SETS.board.split('|'))

const lum = (r, g, b) => 0.299 * r + 0.587 * g + 0.114 * b
function otsu(v, lo, hi) {
  const h = new Float64Array(64)
  for (const x of v) h[Math.min(63, Math.max(0, Math.floor(((x - lo) / (hi - lo || 1)) * 64)))]++
  let n = v.length, sum = 0, sB = 0, wB = 0, best = -1, at = 32
  for (let i = 0; i < 64; i++) sum += i * h[i]
  for (let i = 0; i < 64; i++) {
    wB += h[i]
    if (!wB || wB === n) continue
    sB += i * h[i]
    const d = sB / wB - (sum - sB) / (n - wB), s = wB * (n - wB) * d * d
    if (s > best) { best = s; at = i }
  }
  return lo + ((at + 1) / 64) * (hi - lo)
}

// label the panes of one texture on a G x G grid: 0 = wall, 1.. = pane number
function panes(px, size, name, shop) {
  if (BOXES[name]) {
    const grid = new Uint8Array(G * G)
    BOXES[name].forEach(([bx, by, w, h], n) => {
      for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) if ((x + 0.5) * 3 >= bx && (x + 0.5) * 3 < bx + w && (y + 0.5) * 3 >= by && (y + 0.5) * 3 < by + h) grid[y * G + x] = n + 1
    })
    return { grid, count: BOXES[name].length, thr: 255 }
  }
  const S = 64, L = new Float32Array(S * S), blue = new Float32Array(S * S), k = size / S
  for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
    let r = 0, g = 0, b = 0, n = 0
    for (let j = 0; j < Math.max(1, k); j++) for (let i = 0; i < Math.max(1, k); i++) {
      const o = (Math.min(size - 1, Math.floor(y * k + j)) * size + Math.min(size - 1, Math.floor(x * k + i))) * 4
      r += px[o]; g += px[o + 1]; b += px[o + 2]; n++
    }
    L[y * S + x] = lum(r, g, b) / n; blue[y * S + x] = (b - r) / n
  }
  // glass is darker and bluer than the wall around it
  const med = [...blue].sort((a, b) => a - b)[S * S >> 1]
  const score = Float32Array.from(L, (l, i) => l - Math.max(-20, Math.min(60, blue[i] - med)) * 0.7)
  const sorted = [...score].sort((a, b) => a - b)
  const cut = otsu(score, sorted[40], sorted[sorted.length - 40])
  let on = Uint8Array.from(score, s => (s < cut ? 1 : 0))
  // close the glazing bars, then drop specks
  const pass = (src, r, want) => {
    const out = new Uint8Array(src.length)
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      let hit = 0
      for (let j = -r; j <= r && !hit; j++) for (let i = -r; i <= r; i++) {
        const X = x + i, Y = y + j
        if ((X < 0 || Y < 0 || X >= S || Y >= S ? 0 : src[Y * S + X]) === want) { hit = 1; break }
      }
      out[y * S + x] = hit ? want : 1 - want
    }
    return out
  }
  on = pass(pass(on, 1, 1), 1, 0)
  const ids = new Uint8Array(S * S), stack = []
  let next = 0
  const boxes = []
  for (let i = 0; i < S * S; i++) {
    if (!on[i] || ids[i]) continue
    const id = ++next
    if (id > 60) break
    let n = 0, x0 = S, x1 = 0, y0 = S, y1 = 0
    stack.push(i); ids[i] = id
    while (stack.length) {
      const c = stack.pop(), x = c % S, y = (c / S) | 0
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const X = x + dx, Y = y + dy
        if (X < 0 || Y < 0 || X >= S || Y >= S) continue
        const j = Y * S + X
        if (on[j] && !ids[j]) { ids[j] = id; stack.push(j) }
      }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    // thin streaks are ledges, gutters and shadows, not glass
    boxes[id] = n > 14 && w > 3 && h > 3 && n / (w * h) > 0.3
  }
  // long bands of glass read as one office each unless they are cut into bays
  const span = new Map()
  for (let i = 0; i < S * S; i++) if (ids[i] && boxes[ids[i]]) { const x = i % S; const s = span.get(ids[i]) || [S, 0]; s[0] = Math.min(s[0], x); s[1] = Math.max(s[1], x); span.set(ids[i], s) }
  const grid = new Uint8Array(G * G)
  const remap = new Map()
  for (let y = 0; y < G; y++) for (let x = 0; x < G; x++) {
    const votes = new Map()
    for (const [i, j] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const X = x * 2 + i, id = ids[(y * 2 + j) * S + X]
      if (!id || !boxes[id]) continue
      const s = span.get(id), wide = s[1] - s[0] + 1, bays = !shop && wide > 34 ? Math.round(wide / 16) : 1
      const key = id * 16 + Math.min(bays - 1, Math.floor(((X - s[0]) / wide) * bays))
      votes.set(key, (votes.get(key) || 0) + 1)
    }
    let best = 0, bn = 1
    for (const [key, n] of votes) if (n > bn) { best = key; bn = n }
    if (!best) continue
    if (!remap.has(best)) remap.set(best, remap.size + 1)
    grid[y * G + x] = shop ? 1 : remap.get(best)
  }
  // brightness that separates glass from its frame inside the panes
  const inside = []
  for (let i = 0; i < S * S; i++) if (ids[i] && boxes[ids[i]]) inside.push(L[i])
  inside.sort((a, b) => a - b)
  const thr = inside.length ? inside[Math.floor(inside.length * 0.7)] : 128
  return { grid, count: remap.size, thr }
}

// glass is square: a pane found with ragged edges becomes the box around it
function square(g) {
  const seen = new Uint8Array(g.length), stack = []
  for (let i = 0; i < g.length; i++) {
    const id = g[i]
    if (!id || seen[i]) continue
    let n = 0, x0 = G, x1 = 0, y0 = G, y1 = 0
    stack.push(i); seen[i] = 1
    while (stack.length) {
      const c = stack.pop(), x = c % G, y = Math.floor(c / G)
      n++; x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y)
      for (const [a, b] of [[x - 1, y], [x + 1, y], [x, y - 1], [x, y + 1]]) if (a >= 0 && b >= 0 && a < G && b < G && !seen[b * G + a] && g[b * G + a] === id) { seen[b * G + a] = 1; stack.push(b * G + a) }
    }
    const w = x1 - x0 + 1, h = y1 - y0 + 1
    if (n / (w * h) < 0.55 || w * h > G * G * 0.7) continue
    for (let y = y0; y <= y1; y++) for (let x = x0; x <= x1; x++) if (!g[y * G + x]) { g[y * G + x] = id; seen[y * G + x] = 1 }
  }
  return g
}

// run lengths of pane numbers: "2x7" is seven cells of pane 2, "x7" is wall
const rle = (g) => { let s = '', i = 0; while (i < g.length) { let n = 1; while (i + n < g.length && g[i + n] === g[i]) n++; s += (s ? ',' : '') + (g[i] || '') + (n > 1 ? 'x' + n : ''); i += n } return s }

const WET = [0, 255, 235, 110, 120, 140, 0, 255] // by surface class, see SURF in World.js
const strips = [], masks = [], preview = []
const count = {}
for (let s = 0; s < manifest.strips.length; s++) {
  const d = manifest.strips[s]
  const { data, info } = await sharp(`${OUT}tex/s${s}.webp`).ensureAlpha().raw().toBuffer({ resolveWithObject: true })
  const rows = []
  for (let i = 0; i < d.n; i++) {
    const name = names[s][i], kind = kinds.get(name) || 0
    let amount = 0, mode = 0, mask = 0, thr = 128
    // flat paving the surface classes miss still gets wet
    let wet = WET[d.surf[i]] || (/^ROAD_|^RMBL_|^GRVL_|ROOF|CONC|STEPS|PATIO|DECK/.test(name) ? 170 : 40)
    if (d.cutout) wet = 30
    if (kind === KIND.window || kind === KIND.shop) {
      const px = Buffer.alloc(d.size * d.size * 4), ox = (i % d.cols) * d.size, oy = Math.floor(i / d.cols) * d.size
      for (let y = 0; y < d.size; y++) data.copy(px, y * d.size * 4, ((oy + y) * info.width + ox) * 4, ((oy + y) * info.width + ox + d.size) * 4)
      const p = panes(px, d.size, name, kind === KIND.shop)
      thr = Math.round(p.thr)
      amount = kind === KIND.shop ? 200 : 105
      if (p.count) { masks.push(rle(square(p.grid))); mask = masks.length }
      if (process.argv[2]) preview.push({ px, size: d.size, grid: p.grid, name, label: `${s}:${i} ${p.count}` })
    } else if (kind === KIND.neon) { amount = 255; mode = BEHAVE[name] || 0 } else if (kind === KIND.sign) { amount = boards.has(name) ? 190 : 110; mode = BEHAVE[name] || 0 }
    else if (kind === KIND.lamp) amount = 255
    else if (kind === KIND.inside) amount = 150
    count[kind] = (count[kind] || 0) + 1
    rows.push([kind, amount, wet, mode, mask, thr])
  }
  strips.push(rows)
}
fs.writeFileSync(OUT + 'layers.json', JSON.stringify({ v: manifest.v, grid: G, strips: strips.map(r => r.map(a => a.join(' ')).join('|')), masks }))
console.log('kinds', count, 'masks', masks.length, (fs.statSync(OUT + 'layers.json').size / 1e3).toFixed(0), 'kB')

if (process.argv[2]) {
  const S = 96, cols = 18, H = S + 12
  const COL = [[255, 80, 80], [80, 255, 80], [90, 140, 255], [255, 230, 60], [255, 80, 255], [60, 255, 255], [255, 150, 40]]
  const per = cols * 9
  for (let part = 0; part * per < preview.length; part++) {
    const set = preview.slice(part * per, (part + 1) * per), over = []
    for (let k = 0; k < set.length; k++) {
      const p = set[k], x0 = (k % cols) * S, y0 = Math.floor(k / cols) * H + 12
      over.push({ input: await sharp(p.px, { raw: { width: p.size, height: p.size, channels: 4 } }).resize(S - 2, S - 2).png().toBuffer(), left: x0, top: y0 })
      const m = Buffer.alloc(G * G * 4)
      for (let i = 0; i < G * G; i++) if (p.grid[i]) { const c = COL[p.grid[i] % 7]; m[i * 4] = c[0]; m[i * 4 + 1] = c[1]; m[i * 4 + 2] = c[2]; m[i * 4 + 3] = 120 }
      over.push({ input: await sharp(m, { raw: { width: G, height: G, channels: 4 } }).resize(S - 2, S - 2, { kernel: 'nearest' }).png().toBuffer(), left: x0, top: y0 })
    }
    const text = set.map((p, k) => `<text x="${(k % cols) * S}" y="${Math.floor(k / cols) * H + 10}" font-size="10" font-family="monospace" fill="#ff0">${p.label}</text>`).join('')
    over.push({ input: Buffer.from(`<svg width="${cols * S}" height="${9 * H}">${text}</svg>`), left: 0, top: 0 })
    await sharp({ create: { width: cols * S, height: 9 * H, channels: 3, background: '#000' } }).composite(over).jpeg().toFile(process.argv[2].replace(/\.\w+$/, '') + part + '.jpg')
  }
}
