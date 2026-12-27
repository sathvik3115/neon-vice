"""Lettering boards, posters and glass for the "town" rooms: public/interiors/furn/town_*.webp and extra_town.json.
Boards are four strips a picture (4:1), posters four to a picture (2 x 2). All names are made up.
usage: python3 tools/interiors/packs/signs_town.py"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont, ImageFilter
HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
OUT = HERE + '../../../public/interiors/furn/'
F = '/usr/share/fonts/truetype/liberation/'
def font(n, s): return ImageFont.truetype(F + {'b': 'LiberationSans-Bold.ttf', 'n': 'LiberationSansNarrow-Bold.ttf', 'i': 'LiberationSerif-BoldItalic.ttf', 's': 'LiberationSans-BoldItalic.ttf', 'r': 'LiberationSerif-Bold.ttf', 'm': 'LiberationMono-Bold.ttf'}[n], s)
R = np.random.default_rng(11)
meta = {}

def save(name, im):
    im = im.convert('RGB')
    im.save(OUT + name + '.webp', quality=82, method=6)
    a = (np.asarray(im).astype(float) / 255) ** 2.2
    meta[name] = {'avg': [round(float(v), 3) for v in a.mean((0, 1))], 'cut': False}

def fit_text(d, box, text, fk, fill, size=96):
    x0, y0, x1, y1 = box
    while size > 12 and d.textlength(text, font=font(fk, size)) > (x1 - x0) * 0.9: size -= 2
    d.text(((x0 + x1) / 2, (y0 + y1) / 2), text, font=font(fk, size), fill=fill, anchor='mm')

def boards(name, lst):
    im = Image.new('RGB', (1024, 1024), (0, 0, 0)); d = ImageDraw.Draw(im)
    for k, (text, fk, bg, fg, rim) in enumerate(lst):
        y = k * 256
        d.rectangle([0, y, 1023, y + 255], fill=bg)
        if rim: d.rectangle([12, y + 12, 1011, y + 243], outline=rim, width=8)
        fit_text(d, (0, y, 1024, y + 256), text, fk, fg, 150)
    save(name, im.resize((512, 512), Image.LANCZOS))

navy, cream, gold, red, green, black, white = (24, 34, 58), (242, 236, 220), (206, 170, 90), (170, 36, 40), (30, 84, 62), (18, 18, 22), (250, 250, 246)
boards('town_sign1', [('LAW OFFICES', 'r', green, gold, gold), ('THE NEONPORT HERALD', 'r', cream, black, black), ('HARBOUR REALTY', 'b', navy, white, None), ('SUNLINE TRAVEL', 's', (250, 120, 90), white, None)])
boards('town_sign2', [('CLINIC', 'b', white, (30, 130, 140), (30, 130, 140)), ('DENTIST', 'b', (210, 236, 240), navy, None), ('BARBER SHOP', 'r', white, red, navy), ('BEAUTY SALON', 'i', (250, 208, 220), (110, 30, 70), None)])
boards('town_sign3', [('INK PARLOUR', 's', black, (240, 80, 110), None), ('ARCADE', 'b', (40, 16, 70), (90, 250, 240), (255, 90, 200)), ('NOW SHOWING', 'b', red, (255, 230, 150), (255, 230, 150)), ('POOL & DARTS', 'r', green, cream, gold)])
boards('town_sign4', [('CHIPS & CASH', 'r', black, gold, gold), ('MOTEL OFFICE', 'b', (30, 90, 120), (255, 240, 180), None), ('PUBLIC LIBRARY', 'r', (90, 50, 30), cream, None), ('COURTROOM 2', 'r', navy, gold, gold)])
boards('town_sign5', [('ON AIR', 'b', (150, 20, 24), (255, 240, 230), (255, 200, 190)), ('LOADING BAY 3', 'n', (240, 180, 40), black, black), ('MARINE SUPPLY', 'b', (20, 70, 110), white, None), ('PALM MOTORS', 's', white, (180, 30, 50), navy)])
boards('town_sign6', [('LEVEL P1', 'b', (240, 190, 40), black, None), ('EXIT  >', 'b', (20, 110, 60), white, None), ('QUIET PLEASE', 'r', cream, (80, 40, 30), (80, 40, 30)), ('M. SABLE, INVESTIGATIONS', 'm', (200, 186, 160), black, black)])

def posters(name, draws):
    im = Image.new('RGB', (1024, 1024), cream)
    for k, fn in enumerate(draws):
        p = Image.new('RGB', (512, 512), white); fn(ImageDraw.Draw(p)); im.paste(p, (k % 2 * 512, k // 2 * 512))
    save(name, im.resize((512, 512), Image.LANCZOS))

def film(title, sky, ground, shape):
    def f(d):
        for y in range(512):
            t = y / 511; d.line([(0, y), (512, y)], fill=tuple(int(a * (1 - t) + b * t) for a, b in zip(sky, ground)))
        shape(d)
        d.rectangle([0, 396, 511, 511], fill=black); fit_text(d, (0, 400, 512, 472), title, 'n', (255, 236, 170), 76); fit_text(d, (0, 468, 512, 508), 'A NEONPORT PICTURE', 'r', (180, 180, 170), 26)
    return f
def sun(d): d.ellipse([150, 90, 362, 302], fill=(255, 214, 110)); d.polygon([(0, 396), (170, 250), (300, 396)], fill=(30, 24, 60))
def hat(d): d.ellipse([190, 130, 330, 290], fill=(20, 16, 20)); d.rectangle([150, 140, 370, 168], fill=(20, 16, 20)); d.polygon([(120, 396), (256, 260), (392, 396)], fill=(20, 16, 20))
def car(d): d.rounded_rectangle([80, 250, 440, 330], 26, fill=(230, 40, 60)); d.polygon([(160, 252), (220, 196), (330, 196), (380, 252)], fill=(230, 40, 60)); [d.ellipse([x, 300, x + 70, 370], fill=black) for x in (120, 330)]
def shark(d): d.polygon([(120, 300), (330, 120), (300, 300)], fill=(210, 220, 230)); [d.arc([x, 290, x + 120, 340], 180, 360, fill=white, width=8) for x in range(0, 512, 110)]
posters('town_post1', [film('SUNSET DRIVE', (255, 140, 120), (90, 30, 110), sun), film('THE LAST CLUE', (60, 90, 120), (20, 24, 40), hat), film('FAST PALMS', (250, 190, 80), (200, 70, 40), car), film('DEEP LAGOON', (80, 180, 190), (10, 40, 90), shark)])

def travel(title, sub, sky, sea, art):
    def f(d):
        d.rectangle([0, 0, 511, 300], fill=sky); d.rectangle([0, 300, 511, 400], fill=sea); art(d)
        d.rectangle([0, 400, 511, 511], fill=white); fit_text(d, (0, 402, 512, 470), title, 's', (180, 40, 60), 80); fit_text(d, (0, 466, 512, 508), sub, 'b', navy, 30)
    return f
def palm(d): d.line([(130, 400), (160, 200)], fill=(110, 70, 40), width=16); [d.line([(160, 200), (160 + math.cos(a) * 110, 200 + math.sin(a) * 60)], fill=green, width=18) for a in (-2.6, -1.9, -1.2, -0.3, 0.4, 2.9)]
def plane(d): d.ellipse([140, 130, 420, 175], fill=white); d.polygon([(250, 150), (300, 60), (330, 60), (310, 152)], fill=white); d.polygon([(150, 150), (130, 90), (160, 90), (195, 140)], fill=(200, 40, 60))
def peak(d): d.polygon([(60, 300), (240, 80), (420, 300)], fill=(120, 130, 170)); d.polygon([(190, 140), (240, 80), (290, 140)], fill=white)
def boat(d): d.polygon([(150, 330), (380, 330), (340, 370), (190, 370)], fill=white); d.polygon([(270, 100), (270, 320), (150, 320)], fill=(250, 240, 230)); d.polygon([(280, 160), (280, 320), (370, 320)], fill=(230, 80, 70))
posters('town_post2', [travel('CORAL KEYS', '3 nights from $189', (140, 210, 240), (40, 170, 180), palm), travel('FLY SOUTH', 'daily from Neonport', (90, 150, 230), (60, 110, 190), plane), travel('HIGH SNOWS', 'ski week $420', (170, 200, 240), (220, 230, 240), peak), travel('SAIL AWAY', 'island hopping', (250, 190, 130), (30, 90, 150), boat)])

def flash(d):
    d.rectangle([0, 0, 511, 511], fill=(236, 226, 200)); d.rectangle([14, 14, 497, 497], outline=black, width=6)
    for k in range(9):
        x, y = 40 + k % 3 * 150, 40 + k // 3 * 150
        c = [(180, 30, 40), (30, 80, 130), (40, 110, 60)][k % 3]
        if k % 3 == 0: d.polygon([(x + 60, y + 118), (x, y + 44), (x + 30, y + 8), (x + 60, y + 38), (x + 90, y + 8), (x + 120, y + 44)], fill=c, outline=black)
        elif k % 3 == 1: d.line([(x + 60, y + 10), (x + 60, y + 110)], fill=c, width=12); d.arc([x + 10, y + 30, x + 110, y + 120], 0, 180, fill=c, width=12); d.ellipse([x + 46, y, x + 74, y + 28], outline=c, width=8)
        else: pts = [(x + 60 + math.sin(i * 0.628) * (58 if i % 2 == 0 else 24), y + 62 - math.cos(i * 0.628) * (58 if i % 2 == 0 else 24)) for i in range(10)]; d.polygon(pts, fill=c, outline=black)
def chart(d):
    d.rectangle([0, 0, 511, 511], fill=white)
    for k, (l, s) in enumerate([('E', 110), ('F P', 80), ('T O Z', 62), ('L P E D', 46), ('P E C F D', 34), ('E D F C Z P', 26)]):
        d.text((256, 40 + sum([110, 80, 62, 46, 34, 26][:k]) * 1.15 + s / 2), l, font=font('b', s), fill=black, anchor='mm')
def teeth(d):
    d.rectangle([0, 0, 511, 511], fill=(214, 236, 244)); fit_text(d, (0, 20, 512, 100), 'BRUSH TWICE A DAY', 'b', navy, 40)
    d.ellipse([136, 130, 376, 300], fill=white, outline=(120, 150, 170), width=6); d.polygon([(160, 250), (200, 430), (240, 300), (272, 300), (312, 430), (352, 250)], fill=white, outline=(120, 150, 170))
    for x in (210, 300): d.ellipse([x - 14, 190, x + 14, 220], fill=navy)
    d.arc([220, 200, 292, 262], 20, 160, fill=navy, width=7)
def townmap(d):
    d.rectangle([0, 0, 511, 511], fill=(220, 210, 180)); d.polygon([(300, 0), (511, 0), (511, 511), (260, 511), (330, 300), (280, 160)], fill=(120, 170, 200))
    for k in range(14): d.line([(0, 20 + k * 36), (290 + R.uniform(-30, 30), 20 + k * 36 + R.uniform(-20, 20))], fill=(150, 130, 100), width=3)
    for k in range(9): d.line([(20 + k * 32, 0), (20 + k * 32 + R.uniform(-30, 30), 511)], fill=(150, 130, 100), width=3)
    for x, y in ((90, 130), (200, 260), (120, 380), (230, 90)): d.ellipse([x - 10, y - 10, x + 10, y + 10], fill=red); d.line([(x, y), (200, 260)], fill=red, width=4)
posters('town_post3', [flash, chart, teeth, townmap])

# stained glass: coloured panes round a sun, no emblem of any faith
def glass():
    im = Image.new('RGB', (1024, 1024), (26, 22, 30)); d = ImageDraw.Draw(im)
    pal = [(40, 80, 170), (190, 50, 60), (230, 170, 50), (40, 140, 110), (130, 60, 140), (220, 120, 60), (90, 150, 210)]
    for y in range(0, 1024, 92):
        x = -46 if (y // 92) % 2 else 0
        while x < 1024:
            c = pal[int(R.integers(len(pal)))]; d.polygon([(x + 46, y + 4), (x + 88, y + 46), (x + 46, y + 88), (x + 4, y + 46)], fill=c)
            x += 92
    for k in range(16):
        a = k * math.pi / 8; d.polygon([(512, 400), (512 + math.cos(a - .12) * 330, 400 + math.sin(a - .12) * 330), (512 + math.cos(a + .12) * 330, 400 + math.sin(a + .12) * 330)], fill=(250, 200, 80) if k % 2 else (240, 140, 60))
    d.ellipse([392, 280, 632, 520], fill=(255, 236, 160), outline=(26, 22, 30), width=14)
    for x in (0, 340, 684, 1016): d.rectangle([x, 0, x + 8, 1023], fill=(26, 22, 30))
    save('town_glass', im.resize((512, 512), Image.LANCZOS))
glass()

# the seal of a made-up county court: a scale in a laurel ring
def seal():
    im = Image.new('RGB', (1024, 1024), (58, 36, 24)); d = ImageDraw.Draw(im)
    d.ellipse([40, 40, 984, 984], fill=(206, 170, 90)); d.ellipse([90, 90, 934, 934], fill=(24, 40, 66))
    for k in range(48):
        a = math.pi * 0.5 + (k + 0.5) / 48 * math.tau; x, y = 512 + math.cos(a) * 372, 512 + math.sin(a) * 372
        if 6 <= k <= 41: d.ellipse([x - 26, y - 14, x + 26, y + 14], fill=(206, 170, 90))
    d.rectangle([500, 300, 524, 730], fill=gold); d.rectangle([380, 724, 644, 752], fill=gold); d.rectangle([300, 330, 724, 352], fill=gold)
    for x in (310, 714):
        d.line([(x, 340), (x - 80, 520)], fill=gold, width=8); d.line([(x, 340), (x + 80, 520)], fill=gold, width=8); d.pieslice([x - 90, 470, x + 90, 590], 0, 180, fill=gold)
    fit_text(d, (200, 780, 824, 850), 'NEONPORT COUNTY', 'r', gold, 60)
    save('town_seal', im.resize((512, 512), Image.LANCZOS))
seal()

# a roulette wheel and a felt layout, seen from above
def wheel():
    im = Image.new('RGB', (1024, 1024), (30, 96, 60)); d = ImageDraw.Draw(im)
    d.ellipse([20, 20, 1003, 1003], fill=(120, 70, 36))
    for k in range(37):
        d.pieslice([80, 80, 944, 944], k * 360 / 37, (k + 1) * 360 / 37, fill=(30, 130, 70) if k == 0 else (170, 30, 36) if k % 2 else (20, 20, 24), outline=gold)
    d.ellipse([250, 250, 774, 774], fill=(150, 96, 50), outline=gold, width=14); d.ellipse([440, 440, 584, 584], fill=gold)
    save('town_wheel', im.resize((512, 512), Image.LANCZOS))
    im = Image.new('RGB', (1024, 1024), (24, 100, 66)); d = ImageDraw.Draw(im)
    for r in range(12):
        for c in range(3):
            n = r * 3 + c + 1; x0, y0 = 40 + r * 70, 330 + c * 110
            d.rectangle([x0, y0, x0 + 70, y0 + 110], outline=cream, width=4, fill=(170, 30, 36) if n % 2 else (22, 22, 26))
            d.text((x0 + 35, y0 + 55), str(n), font=font('b', 40), fill=cream, anchor='mm')
    fit_text(d, (40, 690, 880, 790), '1st 12      2nd 12      3rd 12', 'b', cream, 56)
    d.arc([200, 40, 824, 300], 0, 180, fill=cream, width=6); fit_text(d, (200, 120, 824, 220), 'BLACKJACK PAYS 3 TO 2', 'r', gold, 44)
    save('town_felt', im.resize((512, 512), Image.LANCZOS))
wheel()

json.dump(meta, open(HERE + 'extra_town.json', 'w'))
print(len(meta), 'pictures,', sum(os.path.getsize(OUT + n + '.webp') for n in meta) // 1024, 'kB')
