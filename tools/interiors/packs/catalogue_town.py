# Home and 60s-office pieces for the "town" rooms. These packs have few or no picture coordinates, so their parts take kit
# surfaces and colours instead of pack pictures.
SCALE = {'simple-indoor-assets-pack': 1.0, '60-s-office-props': 1.0}
I = 'simple-indoor-assets-pack'; R = '60-s-office-props'
_fab = lambda c: {'kit': 'fabric', 'tint': c}
_wood = lambda c: {'kit': 'wood', 'tint': c}
_met = lambda c: {'kit': 'metal', 'tint': c}
_pnt = lambda c: {'kit': 'white', 'tint': c}
MATS = {
    I: {0: _wood(0x6a4a30), 1: _wood(0x8a5a34), 2: _pnt(0x3a6a3a), 3: _wood(0x9a6a40), 4: _pnt(0x6a5a8a), 5: _pnt(0x202428), 6: _pnt(0xd87090),
        7: _pnt(0xf2f0ea), 9: _pnt(0x2a2c30), 10: _pnt(0x1c1c20), 11: _pnt(0x26262c), 12: _wood(0x7a5030), 15: _met(0xc8ccd0), 17: _pnt(0xe8e6e0),
        18: _pnt(0xd8c8a8), 20: _fab(0xc8c0b4), 21: _fab(0xb8b0a4), 22: _wood(0x3a2a1c), 23: _wood(0x9a6a40), 24: _pnt(0x3a3a40), 25: _pnt(0x88909a),
        26: _pnt(0x505860), 27: _met(0x9aa0a8), 28: _wood(0x6a4830), 29: {'kit': 'panel', 'tint': 0xe8e0d0}, 30: _pnt(0xd8d8d8), 31: _met(0xd8dce0),
        32: _met(0xb8bcc0), 33: _wood(0x8a5a34), 34: _met(0xc8a050), 35: _pnt(0xeae6da), 36: _met(0xc8ccd0), 37: _pnt(0xb8b4aa), 38: _pnt(0x3a3a3e),
        39: _wood(0x8a6040), 40: _wood(0x9a6a40), 41: _wood(0x6a4a30), 42: _wood(0x7a5236), 43: _fab(0xf2eee6), 44: _fab(0xd8d0c0), 54: _fab(0xf0e2c4),
        55: _met(0xc8a050), 56: _pnt(0x30343a), 59: _met(0xc8ccd0), 61: _pnt(0x1a1a1e), 62: _pnt(0x5a5e66), 63: _pnt(0x2a2c30), 64: _pnt(0x1c1e22),
        69: _fab(0xc8c0b4), 70: _fab(0xc8c0b4), 71: _pnt(0x2a2c30), 72: _met(0x3a3c40), 85: _met(0xd8dce0), 87: _fab(0x3a3c44)},
    R: {0: _pnt(0x26262a), 1: _pnt(0xe8e4da), 2: _met(0x6a7a68), 3: _fab(0x7a5a3a), 4: _pnt(0xf4f0e4), 5: _pnt(0xe8e0cc), 6: _met(0xc8ccd0),
        7: _met(0x8a9098), 8: _wood(0x6a4a2c), 9: _pnt(0x3a5a50), 10: _pnt(0xc03a30), 11: _pnt(0xf4f4f0), 12: _met(0x7a8a70), 13: _wood(0x5a3a24),
        14: _met(0x9aa098), 15: _met(0x8a9088), 16: _met(0xb8bcc0), 17: _pnt(0x30343a), 18: _wood(0x6a4426), 19: _pnt(0xf0f0ec), 20: _pnt(0xf2ece0),
        22: _pnt(0x202024), 24: _wood(0x8a5a34), 25: _met(0x505860), 27: _pnt(0xbfe0f0), 28: _met(0xc8a050), 34: _pnt(0x5a3020)},
}
ITEMS = {
    # home
    't_sofa': (I, 12, {'scale': 0.82, 'tris': 700}), 't_sofa_b': (I, 6, {'scale': 0.8, 'tris': 700}), 't_sofa_l': (I, 2, {'scale': 0.8, 'tris': 900}),
    't_bed': (I, 5, {'scale': 0.8, 'rot': -90, 'tris': 700}), 't_mattress': (I, 7, {'scale': 0.8, 'rot': -90, 'tris': 400}), 't_bath': (I, 8, {'scale': 0.75, 'tris': 500, 'mats': {7: _pnt(0xf6f6f2)}}),
    't_wardrobe': (I, 9, {'scale': 0.87, 'tris': 350}), 't_kitchen': (I, 3, {'tris': 1800}), 't_sideboard': (I, 13, {'rot': 90, 'tris': 300}),
    't_fridge': (I, 20, {'tris': 250}), 't_tvunit': (I, 18, {'tris': 700}), 't_desk': (I, 19, {'scale': 0.8, 'tris': 200}), 't_table_round': (I, 25, {'tris': 260}),
    't_table_oval': (I, 33, {'tris': 260}), 't_officechair': (I, 26, {'scale': 0.72, 'tris': 600}), 't_stove': (I, 27, {'scale': 0.86, 'tris': 700}),
    't_sink': (I, 29, {'scale': 0.8, 'tris': 400}), 't_toilet': (I, 30, {'scale': 0.82, 'rot': 180, 'tris': 400}), 't_chair': (I, 36, {'scale': 0.84, 'tris': 200}), 't_foldchair': (I, 37, {'scale': 0.9, 'tris': 300}),
    't_coatstand': (I, 22, {'tris': 400, 'col': False}), 't_speaker': (I, 34, {'tris': 300}), 't_lamps': (I, 32, {'tris': 500, 'col': False}),
    't_phone': (I, 53, {'scale': 0.55, 'tris': 250, 'col': False}), 't_cabinet': (I, 39, {'tris': 250}), 't_cupboard': (I, 41, {'tris': 250}),
    't_lowbench': (I, 23, {'tris': 400}), 't_stool_table': (I, 45, {'tris': 120}),
    # 60s office
    't_typewriter': (R, 12, {'scale': 0.55, 'rot': -45, 'tris': 350, 'col': False}), 't_typewriter_b': (R, 11, {'scale': 0.55, 'rot': 45, 'tris': 350, 'col': False}),
    't_reels': (R, 2, {'scale': 0.8, 'tris': 600}), 't_reels_b': (R, 3, {'scale': 0.8, 'tris': 600}), 't_execchair': (R, 4, {'scale': 0.7, 'rot': 25, 'tris': 500}), 't_cooler': (R, 5, {'scale': 0.7, 'tris': 450}),
    't_filecab': (R, 7, {'scale': 0.8, 'tris': 300}), 't_deskchair': (R, 8, {'scale': 0.7, 'rot': 40, 'tris': 450}), 't_coffee': (R, 10, {'scale': 0.5, 'rot': -45, 'tris': 250, 'col': False}),
    't_papers': (R, 13, {'scale': 0.55, 'tris': 120, 'col': False}), 't_clock60': (R, 24, {'scale': 0.75, 'tris': 120, 'col': False}),
}
