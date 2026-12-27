"""Lettering and boards of the food and shop rooms: one 512 px picture per kind, public/interiors/furn/food_<kind>.webp.
Layout (picture space, top down): 0-128 the sign, 128-384 a board (prices or art), 384-512 a second strip.
In the room kit's v (0 at the bottom): sign [0, .75, 1, 1], board [0, .25, 1, .75], strip [0, 0, 1, .25].
usage: python3 tools/interiors/packs/signs_food.py"""
import os, json, math
import numpy as np
from PIL import Image, ImageDraw, ImageFont

HERE = os.path.dirname(os.path.abspath(__file__)) + '/'
OUT = HERE + '../../../public/interiors/furn/'
F = '/usr/share/fonts/truetype/liberation/'
def font(s, kind='b'):
    return ImageFont.truetype(F + {'b': 'LiberationSans-Bold.ttf', 'n': 'LiberationSansNarrow-Bold.ttf', 'i': 'LiberationSerif-BoldItalic.ttf',
                                   'r': 'LiberationSerif-Bold.ttf', 's': 'LiberationSans-BoldItalic.ttf', 'm': 'LiberationMono-Bold.ttf'}[kind], s)
R = np.random.default_rng(11)

def fit(d, text, size, kind, width):
    f = font(size, kind)
    while d.textlength(text, font=f) > width:
        size -= 2; f = font(size, kind)
    return f

def strip(d, y, text, bg, fg, kind='b', size=92, edge=None):
    d.rectangle([0, y, 511, y + 127], fill=bg)
    if edge: d.rectangle([8, y + 8, 503, y + 119], outline=edge, width=6)
    d.text((256, y + 64), text, font=fit(d, text, size, kind, 468), fill=fg, anchor='mm')

def prices(d, title, rows, bg, fg, hi, kind='b'):
    d.rectangle([0, 128, 511, 383], fill=bg)
    d.text((256, 154), title, font=fit(d, title, 40, kind, 480), fill=hi, anchor='mm')
    d.line([(40, 178), (472, 178)], fill=hi, width=3)
    for i, (n, p) in enumerate(rows):
        y = 206 + i * 36
        d.text((28, y), n, font=fit(d, n, 30, 'n', 340), fill=fg, anchor='lm')
        d.text((484, y), p, font=font(30, 'n'), fill=hi, anchor='rm')

# ---- little drawings for the boards ----
def star(d, x, y, r, c):
    d.polygon([(x + math.sin(i * math.pi / 5) * (r if i % 2 == 0 else r * .45), y - math.cos(i * math.pi / 5) * (r if i % 2 == 0 else r * .45)) for i in range(10)], fill=c)

def loaf(d, x, y, s):
    d.ellipse([x - s, y - s * .55, x + s, y + s * .55], fill=(196, 126, 52), outline=(110, 62, 20), width=3)
    for k in (-.45, 0, .45): d.line([(x + k * s - 8, y - s * .3), (x + k * s + 8, y + s * .1)], fill=(240, 196, 120), width=6)

def fish(d, x, y, s, c):
    d.ellipse([x - s, y - s * .42, x + s * .7, y + s * .42], fill=c)
    d.polygon([(x + s * .6, y), (x + s * 1.15, y - s * .4), (x + s * 1.15, y + s * .4)], fill=c)
    d.ellipse([x - s * .7, y - s * .14, x - s * .55, y + .01 * s], fill=(20, 20, 30))

def cone(d, x, y, s, c):
    d.polygon([(x - s * .55, y), (x + s * .55, y), (x, y + s * 1.3)], fill=(214, 164, 90))
    d.ellipse([x - s * .65, y - s * .9, x + s * .65, y + s * .25], fill=c)
    d.ellipse([x - s * .25, y - s * .7, x - s * .05, y - s * .5], fill=(255, 255, 255))

def flower(d, x, y, s, c):
    for i in range(6):
        a = i * math.pi / 3
        d.ellipse([x + math.cos(a) * s * .6 - s * .42, y + math.sin(a) * s * .6 - s * .42, x + math.cos(a) * s * .6 + s * .42, y + math.sin(a) * s * .6 + s * .42], fill=c)
    d.ellipse([x - s * .35, y - s * .35, x + s * .35, y + s * .35], fill=(250, 200, 40))

def sleeve(d, x, y, w):
    cols = [(214, 62, 58), (240, 176, 48), (40, 120, 170), (62, 142, 92), (236, 232, 220), (232, 112, 150), (110, 70, 140), (30, 34, 44)]
    a, b = [cols[i] for i in R.choice(len(cols), 2, replace=False)]
    d.rectangle([x, y, x + w, y + w], fill=a)
    k = int(R.integers(4))
    if k == 0: d.ellipse([x + w * .15, y + w * .15, x + w * .85, y + w * .85], fill=b)
    elif k == 1: d.polygon([(x, y + w), (x + w * .5, y + w * .2), (x + w, y + w)], fill=b)
    elif k == 2:
        for i in range(4): d.rectangle([x, y + w * (.2 + i * .2), x + w, y + w * (.28 + i * .2)], fill=b)
    else: d.rectangle([x + w * .25, y + w * .25, x + w * .75, y + w * .75], fill=b)
    d.rectangle([x + w * .08, y + w * .06, x + w * .7, y + w * .14], fill=(250, 250, 244))

def build(kind, sign, board, under):
    im = Image.new('RGB', (512, 512), (20, 20, 24)); d = ImageDraw.Draw(im)
    strip(d, 0, *sign)
    board(d)
    strip(d, 384, *under)
    im.save(OUT + f'food_{kind}.webp', quality=82, method=6)
    a = (np.asarray(im).astype(float) / 255) ** 2.2
    return {'avg': [round(float(v), 3) for v in a.mean((0, 1))], 'cut': False}

def P(title, rows, bg, fg, hi, art=None):
    def f(d):
        prices(d, title, rows, bg, fg, hi)
        if art: art(d)
    return f

def A(bg, fn):
    def f(d):
        d.rectangle([0, 128, 511, 383], fill=bg); fn(d)
    return f

def t(d, x, y, s, size, c, kind='b', anchor='mm', width=480):
    d.text((x, y), s, font=fit(d, s, size, kind, width), fill=c, anchor=anchor)

K = {}
K['bakery'] = (('BAKERY', (122, 52, 30), (255, 232, 186), 'r', 104, (232, 190, 120)),
    P('FRESH FROM THE OVEN', [('Cuban bread', '1.20'), ('Butter croissant', '.90'), ('Guava pastry', '1.10'), ('Key lime cake', '8.00'), ('Coffee', '.50')], (46, 34, 28), (246, 236, 214), (250, 190, 90)),
    ('BAKED AT 4 AM, EVERY DAY', (236, 214, 170), (100, 44, 24), 'i', 50))
K['butcher'] = (('BUTCHER', (150, 24, 30), (255, 250, 240), 'r', 104, (255, 250, 240)),
    P("TODAY'S CUTS", [('Rib-eye steak /lb', '6.40'), ('Pork sausages /lb', '2.90'), ('Smoked ham /lb', '3.80'), ('Whole chicken', '4.50'), ('Beef jerky', '2.00')], (244, 240, 228), (60, 30, 30), (176, 30, 36)),
    ('PRIME MEAT - CUT TO ORDER', (30, 34, 40), (255, 220, 160), 'b', 44))
K['greengrocer'] = (('FRUIT & VEG', (34, 112, 56), (255, 250, 214), 'b', 92, (240, 220, 90)),
    P('PICKED THIS MORNING', [('Oranges, 6', '1.50'), ('Bananas /lb', '.60'), ('Mangoes, each', '.90'), ('Tomatoes /lb', '.80'), ('Watermelon', '2.50')], (30, 70, 44), (244, 240, 220), (250, 200, 60)),
    ('FLORIDA GROWN', (250, 190, 50), (30, 80, 40), 's', 62))
K['cornershop'] = (('CORNER STORE', (24, 60, 130), (255, 255, 255), 'n', 90, (250, 210, 60)),
    P('WE HAVE IT', [('Newspaper', '.35'), ('Milk, quart', '.90'), ('Soda', '.75'), ('Batteries, 4', '3.00'), ('Film, 24 shots', '4.00')], (240, 236, 220), (30, 40, 70), (200, 40, 40)),
    ('OPEN EARLY - CLOSE LATE', (220, 50, 46), (255, 245, 220), 'b', 48))
K['pizza'] = (('PIZZA', (30, 110, 60), (255, 250, 236), 's', 112, (220, 50, 40)),
    P('FROM THE WOOD OVEN', [('Slice', '1.50'), ('Margherita', '7.00'), ('Pepperoni', '8.50'), ('The Causeway', '9.00'), ('Soda pitcher', '2.50')], (38, 30, 28), (250, 240, 220), (240, 90, 60)),
    ('HOT IN 12 MINUTES', (208, 40, 36), (255, 250, 220), 's', 58))
K['burger'] = (('BURGERS', (206, 36, 40), (255, 224, 70), 's', 108, (255, 224, 70)),
    P('PICK YOURS', [('Classic burger', '2.95'), ('Double cheese', '3.95'), ('Fries', '1.10'), ('Shake', '1.80'), ('Combo meal', '4.75')], (250, 244, 226), (40, 30, 30), (206, 36, 40)),
    ('OPEN TILL 2 AM', (40, 36, 44), (110, 240, 220), 'b', 62))
K['icecream'] = (('ICE CREAM', (255, 186, 204), (110, 40, 110), 's', 100, (255, 255, 255)),
    A((198, 240, 232), lambda d: [cone(d, 60 + i * 98, 196 + (i % 2) * 14, 42, c) for i, c in enumerate([(250, 150, 170), (250, 226, 150), (150, 110, 80), (160, 220, 180), (190, 150, 220)])] + [t(d, 256, 340, 'SCOOP 90c - SUNDAE 2.50 - FLOAT 2.00', 30, (90, 30, 90), 'n')]),
    ('28 FLAVOURS', (120, 200, 220), (255, 255, 255), 's', 70))
K['liquor'] = (('LIQUOR', (20, 24, 50), (250, 90, 160), 'b', 110, (90, 220, 240)),
    P('THIS WEEK', [('Beer, 6 pack', '3.50'), ('Red wine', '6.00'), ('White rum', '9.50'), ('Tequila', '11.00'), ('Ice, bag', '1.00')], (24, 30, 36), (240, 240, 230), (250, 200, 70)),
    ('NO ID, NO SALE', (240, 180, 40), (20, 20, 24), 'b', 68))
def sushi(d):
    fish(d, 100, 196, 62, (220, 100, 80)); fish(d, 400, 210, 52, (90, 150, 190))
    t(d, 256, 250, 'SUSHI  .  SHRIMP  .  SNAPPER', 30, (30, 40, 60))
    for i in range(7):
        x = 46 + i * 70
        d.ellipse([x - 27, 290, x + 27, 344], fill=(24, 40, 30)); d.ellipse([x - 20, 297, x + 20, 337], fill=(245, 244, 236))
        d.ellipse([x - 9, 308, x + 9, 326], fill=[(240, 120, 70), (200, 40, 50), (120, 180, 80)][i % 3])
K['seafood'] = (('SUSHI & SEAFOOD', (16, 44, 66), (255, 244, 224), 'r', 70, (230, 80, 60)),
    A((232, 222, 198), sushi), ('THE BAY, ON A PLATE', (176, 36, 40), (255, 240, 220), 'i', 52))
K['pharmacy'] = (('PHARMACY', (236, 250, 244), (20, 120, 80), 'b', 96, (20, 150, 90)),
    P('PRESCRIPTIONS', [('Aspirin, 24', '1.90'), ('Bandages', '2.40'), ('Vitamins', '4.90'), ('First aid kit', '18.00'), ('Sun lotion', '3.20')], (250, 250, 246), (30, 60, 60), (20, 130, 90), lambda d: (d.rectangle([446, 142, 462, 170], fill=(206, 40, 48)), d.rectangle([440, 148, 468, 164], fill=(206, 40, 48)))),
    ('ASK OUR PHARMACIST', (20, 120, 90), (255, 255, 255), 'b', 50))
def elec(d):
    for i, (x, c) in enumerate([(14, (90, 200, 255)), (182, (255, 120, 170)), (350, (120, 255, 190))]):
        d.rounded_rectangle([x, 144, x + 148, 260], 12, fill=(40, 40, 48)); d.rectangle([x + 10, 154, x + 118, 248], fill=c)
        d.polygon([(x + 12, 246), (x + 50, 190), (x + 80, 246)], fill=(30, 60, 90))
        for q in range(3): d.ellipse([x + 126, 160 + q * 26, x + 142, 176 + q * 26], fill=(180, 180, 176))
    t(d, 256, 300, 'VIDEO . HI-FI . HOME COMPUTERS', 34, (255, 230, 90))
    t(d, 256, 352, 'NOW: 64K FOR 299', 40, (110, 240, 220))
K['electronics'] = (('SPARK ELECTRIC', (18, 18, 40), (110, 230, 255), 'n', 80, (255, 90, 160)),
    A((28, 24, 52), elec), ('TRADE IN YOUR OLD SET', (255, 90, 120), (255, 255, 255), 'b', 46))
def recs(d):
    for i in range(5):
        for j in range(2): sleeve(d, 14 + i * 100, 140 + j * 120, 92)
K['records'] = (('RECORDS & TAPES', (30, 24, 34), (255, 210, 70), 's', 74, (255, 90, 140)),
    A((20, 20, 26), recs), ('NEW: SYNTH . SALSA . FUNK', (240, 70, 120), (255, 255, 255), 'b', 44))
def shelfbooks(d):
    for r in range(2):
        x = 16
        while x < 490:
            w = int(R.integers(14, 30)); h = int(R.integers(70, 104)); c = [(150, 40, 40), (40, 70, 120), (44, 100, 70), (190, 140, 60), (96, 60, 110), (220, 210, 190)][int(R.integers(6))]
            y = 144 + r * 120
            d.rectangle([x, y + 104 - h, x + w - 2, y + 104], fill=c); d.line([(x + w // 2, y + 110 - h), (x + w // 2, y + 126 - h)], fill=(240, 224, 180), width=3); x += w
        d.rectangle([8, 248 + r * 120, 504, 258 + r * 120], fill=(110, 76, 46))
K['books'] = (('BOOKS', (38, 70, 58), (250, 232, 180), 'r', 104, (250, 232, 180)),
    A((52, 36, 26), shelfbooks), ('QUIET, PLEASE. MOSTLY.', (236, 226, 200), (50, 40, 30), 'i', 48))
def toyart(d):
    for i in range(16): star(d, int(R.integers(20, 492)), int(R.integers(140, 370)), int(R.integers(10, 26)), [(255, 90, 120), (255, 210, 60), (60, 200, 220), (120, 220, 110)][i % 4])
    d.rectangle([150, 230, 362, 330], fill=(40, 90, 200))
    for i in range(3): d.rectangle([170 + i * 64, 246, 216 + i * 64, 286], fill=(250, 250, 240))
    d.rectangle([250, 190, 340, 232], fill=(220, 50, 50)); d.rectangle([176, 204, 214, 232], fill=(40, 40, 46))
    for x in (182, 256, 330): d.ellipse([x - 22, 310, x + 22, 354], fill=(24, 24, 28)); d.ellipse([x - 9, 323, x + 9, 341], fill=(200, 200, 196))
K['toys'] = (('TOY BOX', (240, 60, 110), (255, 250, 110), 's', 108, (80, 220, 230)),
    A((255, 240, 200), toyart), ('WIND UP . ZOOM . GIGGLE', (40, 170, 190), (255, 255, 255), 'b', 46))
def jewels(d):
    for i in range(3):
        x = 96 + i * 160
        d.ellipse([x - 44, 190, x + 44, 278], outline=(232, 196, 100), width=10)
        d.polygon([(x - 22, 184), (x, 160), (x + 22, 184), (x, 206)], fill=[(190, 230, 255), (240, 90, 120), (120, 220, 170)][i])
    t(d, 256, 320, 'WATCHES . RINGS . PEARLS', 30, (232, 210, 150), 'r')
    t(d, 256, 360, 'Repairs while you wait', 26, (200, 190, 170), 'i')
K['jeweller'] = (('JEWELLERS', (20, 22, 28), (232, 196, 100), 'r', 92, (232, 196, 100)),
    A((30, 26, 44), jewels), ('FINE GOLD SINCE 1961', (232, 214, 170), (50, 36, 20), 'i', 46))
K['furniture'] = (('FURNITURE', (60, 40, 30), (245, 222, 180), 'n', 96, (210, 150, 80)),
    P('SPRING CLEARANCE', [('Sofa, 3 seats', '449'), ('Armchair', '189'), ('Double bed', '379'), ('Dining set', '299'), ('Lamp', '35')], (246, 236, 214), (60, 44, 34), (196, 70, 40)),
    ('FREE DELIVERY IN TOWN', (196, 70, 40), (255, 244, 220), 'b', 46))
def sport(d):
    d.ellipse([30, 160, 170, 300], fill=(232, 120, 40)); d.line([(100, 160), (100, 300)], fill=(60, 30, 10), width=5); d.line([(30, 230), (170, 230)], fill=(60, 30, 10), width=5)
    d.ellipse([200, 170, 310, 280], fill=(240, 240, 240))
    for a in range(0, 360, 72): d.ellipse([255 + math.cos(math.radians(a)) * 34 - 14, 225 + math.sin(math.radians(a)) * 34 - 14, 255 + math.cos(math.radians(a)) * 34 + 14, 225 + math.sin(math.radians(a)) * 34 + 14], fill=(30, 30, 34))
    d.ellipse([350, 165, 480, 295], outline=(60, 200, 120), width=10)
    for i in range(1, 5): d.line([(350 + i * 26, 175), (350 + i * 26, 285)], fill=(230, 230, 230), width=2); d.line([(360, 165 + i * 26), (470, 165 + i * 26)], fill=(230, 230, 230), width=2)
    d.line([(440, 280), (490, 370)], fill=(60, 200, 120), width=16)
    t(d, 220, 344, 'RUN . JUMP . SWEAT', 44, (255, 255, 255), 's')
K['sports'] = (('SPORTS', (20, 70, 150), (255, 255, 255), 's', 108, (255, 200, 40)),
    A((30, 40, 70), sport), ('TEAM GEAR IN STOCK', (255, 200, 40), (20, 40, 90), 'b', 50))
def surf(d):
    for y in range(128, 384): k = (y - 128) / 256; d.line([(0, y), (511, y)], fill=(int(255 - 60 * k), int(150 - 40 * k), int(90 + 60 * k)))
    d.ellipse([300, 150, 420, 270], fill=(255, 224, 130))
    for i, c in enumerate([(30, 140, 170), (20, 110, 150), (14, 80, 120)]):
        pts = [(x, 270 + i * 34 + math.sin(x / 46 + i * 2) * 18) for x in range(0, 521, 20)]
        d.polygon(pts + [(511, 383), (0, 383)], fill=c)
    d.ellipse([90, 160, 128, 330], fill=(250, 244, 230)); d.line([(109, 166), (109, 324)], fill=(220, 60, 90), width=8)
K['surfshop'] = (('SURF SHACK', (20, 140, 160), (255, 246, 190), 's', 90, (255, 130, 90)),
    A((255, 150, 90), surf), ('BOARDS . WAX . SHADES', (60, 36, 26), (255, 220, 140), 'b', 50))
def flw(d):
    cols = [(232, 60, 80), (250, 170, 200), (250, 220, 90), (160, 110, 220), (250, 250, 240), (250, 130, 50)]
    for i in range(34): flower(d, int(R.integers(20, 492)), int(R.integers(142, 370)), int(R.integers(14, 34)), cols[int(R.integers(6))])
K['florist'] = (('FLOWERS', (246, 226, 232), (150, 30, 90), 'i', 104, (80, 140, 80)),
    A((46, 92, 62), flw), ('SAY IT WITH ORCHIDS', (150, 30, 90), (255, 240, 244), 'i', 52))
K['pawnshop'] = (('PAWN & LOAN', (240, 200, 30), (20, 20, 24), 'b', 90, (20, 20, 24)),
    P('WE BUY', [('Gold, any form', 'CASH'), ('Watches', 'CASH'), ('Guitars & amps', 'CASH'), ('TVs that work', 'CASH'), ('No questions', 'ALMOST')], (24, 22, 20), (240, 234, 214), (250, 190, 40)),
    ('90 DAYS TO BUY IT BACK', (170, 40, 34), (255, 240, 200), 'b', 46))
def tools_(d):
    for y in range(128, 384, 16):
        for x in range(0, 512, 16): d.ellipse([x + 6, y + 6, x + 10, y + 10], fill=(120, 100, 70))
    k = (50, 50, 56); r = (200, 50, 40)
    d.rectangle([40, 170, 56, 330], fill=(190, 140, 80)); d.rectangle([22, 150, 90, 178], fill=k)                     # hammer
    d.rectangle([130, 200, 148, 340], fill=r); d.rectangle([136, 150, 142, 200], fill=(180, 186, 190))                  # screwdriver
    d.polygon([(190, 170), (300, 200), (300, 236), (190, 250)], fill=(190, 196, 200)); d.rectangle([300, 190, 344, 250], fill=(190, 140, 80))  # saw
    for i in range(10): d.polygon([(196 + i * 10, 250 - i * 1.4), (201 + i * 10, 262 - i * 1.4), (206 + i * 10, 248 - i * 1.4)], fill=(190, 196, 200))
    d.ellipse([370, 150, 430, 210], outline=(180, 186, 190), width=16); d.rectangle([392, 200, 408, 340], fill=(180, 186, 190))  # spanner
    d.ellipse([200, 290, 280, 370], outline=(250, 200, 40), width=22)                                                  # tape
    d.rectangle([446, 170, 470, 260], fill=k); d.rectangle([436, 260, 480, 350], fill=r)                                # torch
K['hardware'] = (('HARDWARE', (200, 90, 30), (255, 250, 240), 'b', 98, (30, 30, 34)),
    A((214, 180, 128), tools_), ('KEYS CUT WHILE U WAIT', (30, 34, 40), (250, 210, 90), 'n', 56))
K['laundrette'] = (('WASH & FOLD', (60, 160, 200), (255, 255, 255), 's', 90, (255, 255, 255)),
    P('HOW IT WORKS', [('Washer, one load', '1.00'), ('Big washer', '2.00'), ('Dryer, 10 min', '.25'), ('Soap powder', '.50'), ('Please empty pockets', '!')], (238, 248, 250), (30, 60, 80), (30, 120, 170), lambda d: [d.ellipse([x, y, x + s, y + s], outline=(90, 180, 220), width=3) for x, y, s in [(440, 136, 26), (470, 160, 14), (30, 140, 18), (52, 160, 10)]]),
    ('OPEN 24 HOURS', (240, 90, 130), (255, 255, 255), 'b', 66))

meta = {f'food_{k}': build(k, *v) for k, v in K.items()}

# surfboards: four painted boards side by side (each 128 x 512), laid on the shaped boards of the surf shop
im = Image.new('RGB', (512, 512)); d = ImageDraw.Draw(im)
for i, (base, a, b) in enumerate([((250, 244, 230), (220, 60, 90), (30, 140, 170)), ((60, 200, 200), (255, 240, 180), (240, 90, 60)),
                                  ((255, 190, 60), (60, 40, 110), (250, 250, 240)), ((40, 40, 60), (250, 90, 160), (110, 240, 220))]):
    x = i * 128
    d.rectangle([x, 0, x + 127, 511], fill=base); d.rectangle([x + 58, 0, x + 70, 511], fill=a)
    d.polygon([(x, 150), (x + 128, 210), (x + 128, 270), (x, 210)], fill=b); d.ellipse([x + 36, 330, x + 92, 386], fill=a); d.ellipse([x + 50, 344, x + 78, 372], fill=b)
im.save(OUT + 'food_boards.webp', quality=82, method=6)
a = (np.asarray(im).astype(float) / 255) ** 2.2
meta['food_boards'] = {'avg': [round(float(v), 3) for v in a.mean((0, 1))], 'cut': False}
json.dump(meta, open(HERE + 'extra_food.json', 'w'))
Image.new('RGB', (1, 1))
sheet = Image.new('RGB', (512 * 6, 512 * 4), (60, 60, 60))
for i, k in enumerate(list(K) + ['boards']): sheet.paste(Image.open(OUT + f'food_{k}.webp'), (i % 6 * 512, i // 6 * 512))
sheet.resize((1536, 1024)).save(HERE + '.cache/signs_food.jpg', quality=85)
print(len(meta), 'pictures', sum(os.path.getsize(OUT + f) for f in os.listdir(OUT) if f.startswith('food_')) // 1024, 'kB')
