# Pieces from the old bar, food bar, old school cafe and clothing store packs (fork "upg").
B = 'old-bar'; FB = 'food-bar'; CF = 'old-school-cafe-3d-motel'; CL = 'clothing-store'
SCALE = {B: 0.01, FB: 0.0026, CF: 1.0, CL: 0.01}
_wood = 'a4b9a15d.png'
MATS = {
    B: {19: _wood, 33: 'ce459ff1.png', 24: 'c44b2f65.png', 29: 'b04dc09b.png', 30: 'b04dc09b.png', 32: 'cf87bcbf.png', 34: 'cf87bcbf.png',
        43: 'cf87bcbf.png', 49: '_4cc8088.png', 39: '_b14503d.png', 54: '_38c6069.png', 10: _wood, 52: _wood,
        2: {'kit': 'white', 'tint': 0x2f6a3a, 'gloss': 0.8}, 3: {'kit': 'white', 'tint': 0xa06a20, 'gloss': 0.8}, 5: {'kit': 'white', 'tint': 0x28606a, 'gloss': 0.8},
        36: {'kit': 'white', 'tint': 0x8a2a50, 'gloss': 0.8}, 0: {'kit': 'white', 'tint': 0x8a2a20, 'gloss': 0.8}, 27: {'kit': 'metal', 'tint': 0xa0a4a8},
        28: {'kit': 'wood', 'tint': 0x8a6a40}, 44: {'kit': 'metal', 'tint': 0x3a3a44}, 50: {'kit': 'metal', 'tint': 0xc8a050}, 31: {'kit': 'wood', 'tint': 0x6a4020}},
    FB: {1: '_96fa564.png', 3: '_96fa564.png', 5: '_c823dee.png', 19: 'fef158eb.png', 23: '_4542a6c.png', 10: '_8ad421b.png', 21: '_8ad421b.png',
         25: '_9c705b7.png', 27: {'kit': 'metal', 'tint': 0x909090}, 18: 'IMG_3744.png', 2: '_e849490.png', 13: '_bd1af09.png', 20: 'c3277b5e.png',
         8: '_28c3e44.png', 22: 'bb411e65.png', 24: '_bd1af09.png', 26: {'kit': 'white', 'tint': 0x2f7a5a}, 7: {'kit': 'wood', 'tint': 0xb89060},
         0: '_96fa564.png', 4: '_96fa564.png', 6: {'kit': 'white', 'tint': 0x70202a, 'gloss': 0.9}, 16: {'kit': 'white', 'tint': 0x3a5a30, 'gloss': 0.9},
         17: {'kit': 'metal', 'tint': 0xc8a060}, 15: {'kit': 'metal', 'tint': 0xc8ccd0}},
    CF: {30: {'kit': 'vinyl', 'tint': 0xb02a34}, 31: {'kit': 'wood', 'tint': 0x7a4a2a}, 32: {'kit': 'white', 'tint': 0xe8e4da}, 33: {'kit': 'white', 'tint': 0xc04030},
         34: {'kit': 'white', 'tint': 0xd8d0c0}, 17: {'kit': 'metal', 'tint': 0xd8dce0}, 18: {'kit': 'wood', 'tint': 0x9a6a40}, 25: {'kit': 'metal', 'tint': 0x5a5a60},
         27: {'kit': 'fabric', 'tint': 0xc85a50}, 28: {'kit': 'fabric', 'tint': 0xc85a50}},
}
_f = {'pic': 'cloth_dress', 'box': 0.6, 'tint': 0xf0eee8}; _m = {'kit': 'metal', 'tint': 0xb8bcc4}; _w = {'kit': 'wood', 'tint': 0xb08050}; _sk = {'kit': 'white', 'tint': 0xd8c8b4, 'gloss': 0.45}
_r = {'pic': 'cloth_rack', 'box': 1.0}
_rail = {0: _r, 1: _r, 2: _m, 3: _r, 4: _m, 5: _w}
def _dress(c): return {'pic': 'cloth_dress', 'box': 0.7, 'tint': c}
ITEMS = {
    'u_bar_back': (B, 2, {'tris': 1200, 'scale': 0.0072}),
    'u_bar_table': (B, 25, {'tris': 500}), 'u_bar_chair': (B, 35, {'rot': 135, 'tris': 420}), 'u_bar_stool': (B, 47, {'tris': 300}),
    'u_bar_tap': (B, 27, {'tris': 500, 'scale': 0.0055, 'col': False}), 'u_bar_till': (B, 44, {'tris': 300, 'scale': 0.008, 'col': False}),
    'u_bar_phone': (B, 37, {'rot': 90, 'tris': 300, 'col': False}), 'u_bar_plant': (B, 28, {'tris': 103}), 'u_bar_seats': (B, 17, {'tris': 700}),
    'u_bar_bottles': (B, 74, {'tris': 150, 'col': False}),
    'u_fb_chair': (FB, 22, {'rot': 90, 'tris': 384}), 'u_fb_stool': (FB, 42, {'tris': 300}), 'u_fb_table': (FB, 10, {'tris': 40}),
    'u_fb_grinder': (FB, 9, {'tris': 900, 'col': False}), 'u_fb_mill': (FB, 51, {'tris': 600, 'col': False}), 'u_fb_till': (FB, 52, {'tris': 400, 'col': False}),
    'u_fb_case': (FB, 28, {'rot': 90, 'tris': 700, 'col': False}), 'u_fb_cake': (FB, 55, {'tris': 240, 'col': False}), 'u_fb_pie': (FB, 62, {'tris': 126, 'col': False}),
    'u_fb_urn': (FB, 63, {'tris': 250, 'col': False}), 'u_fb_fruit': (FB, 41, {'tris': 700, 'col': False}), 'u_fb_bowl': (FB, 50, {'tris': 500, 'col': False}),
    'u_fb_counter': (FB, 1, {'rot': 90, 'tris': 839}), 'u_fb_menu': (FB, 4, {'tris': 300, 'col': False}), 'u_fb_frame': (FB, 13, {'tris': 200, 'col': False}),
    'u_cf_booth': (CF, 17, {'tris': 900}), 'u_cf_stool': (CF, 56, {'tris': 400}), 'u_cf_fan': (CF, 46, {'tris': 600, 'col': False}),
    'u_cf_curtain': (CF, 24, {'tris': 800, 'col': False}),
    'u_cl_rail': (CL, 0, {'rot': 90, 'tris': 2400, 'mats': _rail}), 'u_cl_wall': (CL, 1, {'rot': -90, 'tris': 1500, 'mats': _rail}), 'u_cl_tier': (CL, 3, {'rot': -90, 'tris': 1500, 'mats': _rail}),
    'u_cl_dresses': (CL, 9, {'rot': 90, 'tris': 1500, 'mats': {0: _r, 4: _r, 5: _w}}), 'u_cl_trousers': (CL, 12, {'tris': 1200, 'mats': {0: _dress(0x4a5a80), 2: _w, 4: _m}}),
    'u_cl_shirts': (CL, 14, {'rot': -90, 'tris': 900, 'mats': {1: _r, 4: _m}}),
    'u_cl_man_a': (CL, 6, {'rot': 90, 'tris': 900, 'mats': {2: _sk}}), 'u_cl_man_b': (CL, 8, {'rot': 90, 'tris': 700, 'mats': {2: _sk}}), 'u_cl_man_c': (CL, 10, {'tris': 700, 'mats': {2: _sk}}),
    'u_cl_man_dress': (CL, 7, {'tris': 900, 'mats': {2: _sk, 5: _dress(0xd8486a)}}), 'u_cl_torso': (CL, 24, {'tris': 700, 'mats': {4: _sk, 5: _dress(0x3a9a98)}, 'col': False}),
    'u_cl_folded': (CL, 54, {'tris': 120, 'mats': {5: _f}, 'col': False}), 'u_cl_heel': (CL, 69, {'tris': 150, 'mats': {5: _f}, 'col': False}),
    'u_cl_shoe': (CL, 83, {'tris': 150, 'mats': {3: {'kit': 'vinyl', 'tint': 0xf0f0f0}}, 'col': False}),
}

# lighter copies of hospital pieces that stand many times in one room
H = 'hospital-furnitures-collection'
ITEMS.update({
    'u_hos_bed': (H, 4, {'tris': 800}), 'u_hos_iv': (H, 22, {'tris': 180, 'col': False}), 'u_hos_medcab': (H, 31, {'rot': 180, 'tris': 200}),
    'u_hos_seats': (H, 13, {'tris': 600}), 'u_hos_wheel': (H, 25, {'tris': 800}), 'u_hos_reception': (H, 1, {'rot': 180, 'tris': 1100}),
    'u_hos_optable': (H, 6, {'tris': 900}), 'u_hos_cart': (H, 23, {'tris': 500}), 'u_hos_oplight': (H, 5, {'tris': 700, 'col': False}),
    'u_hos_machine': (H, 7, {'tris': 700}), 'u_hos_sink': (H, 35, {'rot': 180, 'tris': 350}), 'u_hos_plant': (H, 21, {'tris': 450, 'col': False}),
})

# lighter shop pieces for the supermarket, where each stands many times
S = 'simple-shops-interiors-demo-scene'
ITEMS.update({
    'u_aisle_b': (S, 45, {'tris': 880}), 'u_aisle_c': (S, 46, {'tris': 880}),
    'u_bottles_a': (S, 144, {'tris': 700}), 'u_bottles_b': (S, 145, {'tris': 700}), 'u_bottles_c': (S, 146, {'tris': 600}),
    'u_produce': (S, 62, {'tris': 1200}), 'u_checkout': (S, 60, {'tris': 900}), 'u_checkout_b': (S, 61, {'tris': 900}),
})

# lighter copies for the malls
ITEMS.update({
    'u_l_tier': (CL, 3, {'rot': -90, 'tris': 500, 'mats': _rail}), 'u_l_shirts': (CL, 14, {'rot': -90, 'tris': 350, 'mats': {1: _r, 4: _m}}),
    'u_l_man_a': (CL, 6, {'rot': 90, 'tris': 400, 'mats': {2: _sk}}), 'u_l_man_dress': (CL, 7, {'tris': 450, 'mats': {2: _sk, 5: _dress(0x6a7ac8)}}),
    'u_l_heel': (CL, 69, {'tris': 60, 'mats': {5: _f}, 'col': False}), 'u_l_shoe': (CL, 83, {'tris': 60, 'mats': {3: {'kit': 'vinyl', 'tint': 0xf0f0f0}}, 'col': False}),
    'u_l_claw': (S, 106, {'tris': 700}), 'u_l_claw_b': (S, 107, {'tris': 700}),
})
