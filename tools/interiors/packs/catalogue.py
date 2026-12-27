# name: (pack, piece number on the split sheet (or a list), { rot, scale, tris, mats, drop, col })
SCALE = {'policestation': 0.0085, 'hospital-furnitures-collection': 1.0, 'simple-shops-interiors-demo-scene': 0.52, 'retro-office-pack': 0.18}

P = 'policestation'; H = 'hospital-furnitures-collection'; S = 'simple-shops-interiors-demo-scene'; O = 'retro-office-pack'
_pc = 'Pc & Boxes_Pc_BaseColor.png'; _scr = 'Pc & Boxes_Pc_Screen_BaseColor.png'; _kb = 'Pc & Boxes_Keyboards_BaseColor.png'; _kc = 'Pc & Boxes_Keybinds_BaseColor.png'
_wall = 'Wall Props & Cabinet_standardSurface4_BaseColor.tga.png'; _box = 'boxes & stand_standardSurface1_BaseColor.tga.png'
MATS = {
    P: {0: _box, 1: _wall, 3: 'chair and desk_standardSurface4_BaseColor.tga.png', 4: _pc, 5: _wall, 6: _scr, 7: 'pc_Pc_Screen_BaseColor.tga.png',
        8: 'Counter_standardSurface4_BaseColor.tga.png', 10: _box, 12: 'Chair & Table_standardSurface4_BaseColor.tga.png', 14: _wall,
        17: 'FRAMES_standardSurface4_BaseColor.tga.png', 18: _kb, 19: _kc},
    H: {0: 'reception_counter.png', 1: 'chair.png', 2: 'bench_diffuse.png', 3: 'locker_diffuse.png', 4: 'chair.png', 5: 'sofa1_diffuse.png',
        6: 'Wcam.png', 7: 'Wcam.png', 8: 'shower_diffuse.png', 9: 'wall_bumper.png', 10: 'switch_and_vents.png', 11: 'switch_and_vents.png',
        13: 'wheelchair_diffuse.png', 14: {'kit': 'metal', 'tint': 0xc8ccd0}, 15: 'operating_light_diffuse.png', 16: 'operating_table_diffuse.png',
        17: 'lights_inside.png', 18: 'operating_light_diffuse.png', 19: 'medical_cabinet_large__diffuse.png', 20: 'medical_cabinet_large__diffuse.png',
        21: {'kit': 'vinyl', 'tint': 0x3a6a8a}, 22: 'exam_chair_diffuse.png', 23: 'bed2_diffuse.png', 24: 'tv__diffuse.png', 25: 'sofa1_diffuse.png',
        26: 'overbed_table_diffuse.png', 27: {'kit': 'fabric', 'tint': 0x8accc0}, 28: {'kit': 'metal', 'tint': 0xd8dce0}, 29: {'kit': 'metal', 'tint': 0x707880},
        30: 'bed1_diffuse.png', 31: 'table_diffuse.png', 32: 'PC_counter.png', 33: {'tex': 'plant.png', 'tint': 0x4a8a3a}, 34: {'kit': 'metal', 'tint': 0x404448},
        35: {'kit': 'metal', 'tint': 0xc8ccd0}, 36: {'kit': 'metal', 'tint': 0x808890}, 37: {'kit': 'fabric', 'tint': 0xd8e8e0}, 12: {'kit': 'white', 'tint': 0xe8e8e8}},
    S: {m: 'SimpleShopInterior_Texture.png' for m in range(7)},
    O: {m: 'Furnature_2_L_DefaultMaterial_BaseColor.png' for m in range(11)},
}

ITEMS = {
    # police station
    'pol_counter': (P, 0, {'tris': 4000}), 'pol_board': (P, 20, {'tris': 500}), 'pol_easel': (P, 2, {'tris': 700}), 'pol_table': (P, 3, {'tris': 1400}),
    'pol_desk_a': (P, 7, {'rot': 90, 'tris': 2400}), 'pol_desk_b': (P, 14, {'rot': 90, 'tris': 2400}), 'pol_desk_c': (P, 21, {'tris': 2000}), 'pol_desk_d': (P, 31, {'tris': 2000}),
    'pol_boxes_a': (P, 4, {'tris': 900}), 'pol_boxes_b': (P, 35, {'tris': 300}), 'pol_box': (P, 100, {'tris': 140}), 'pol_shelf': (P, 36, {'tris': 260}),
    'pol_shelves': (P, 27, {'tris': 420}), 'pol_swivel': (P, 46, {'rot': -135, 'tris': 900}), 'pol_armchair': (P, 43, {'rot': -135, 'tris': 600}), 'pol_visitor': (P, 52, {'rot': -90, 'tris': 600}),
    'pol_bench': (P, 41, {'rot': -90, 'tris': 700}), 'pol_lowtable': (P, 77, {'tris': 260}), 'pol_frame': (P, 74, {'tris': 180, 'col': False}), 'pol_poster': (P, 93, {'tris': 180, 'col': False}),
    # hospital
    'hos_reception': (H, 1, {'rot': 180, 'tris': 2600}), 'hos_bed_iv': (H, 4, {'tris': 2200}), 'hos_bed': (H, 2, {'rot': 90, 'tris': 3000}), 'hos_examchair': (H, 3, {'tris': 1800}),
    'hos_optable': (H, 6, {'tris': 2400}), 'hos_oplight': (H, 5, {'tris': 1500, 'col': False}), 'hos_machine': (H, 7, {'tris': 1800}), 'hos_sofa': (H, 8, {'tris': 1200}),
    'hos_sofa_b': (H, 10, {'tris': 900}), 'hos_seats': (H, 13, {'tris': 1600}), 'hos_desk': (H, 14, {'tris': 700}), 'hos_cupboard': (H, 17, {'rot': 180, 'tris': 500}),
    'hos_locker': (H, 19, {'rot': 180, 'tris': 300}), 'hos_bench': (H, 20, {'tris': 500}), 'hos_plant': (H, 21, {'tris': 800, 'col': False}), 'hos_cart': (H, 23, {'tris': 1200}),
    'hos_coffee': (H, 24, {'tris': 400}), 'hos_wheelchair': (H, 25, {'tris': 2400}), 'hos_cabinet': (H, 26, {'rot': 180, 'tris': 700}), 'hos_armchair': (H, 27, {'tris': 800}),
    'hos_overbed': (H, 28, {'tris': 700}), 'hos_chair': (H, 30, {'rot': 180, 'tris': 1100}), 'hos_medcab': (H, 31, {'rot': 180, 'tris': 600}), 'hos_tv': (H, 32, {'rot': 180, 'tris': 300, 'col': False}),
    'hos_toilet': (H, 33, {'rot': 180, 'tris': 900}), 'hos_monitor': (H, 34, {'tris': 500}), 'hos_sink': (H, 35, {'rot': 180, 'tris': 700}), 'hos_stool': (H, 37, {'tris': 800}),
    'hos_bin': (H, 40, {'tris': 200}), 'hos_iv': (H, 22, {'tris': 600, 'col': False}), 'hos_rail': (H, 0, {'tris': 1200, 'col': False}), 'hos_blind': (H, 11, {'tris': 120, 'col': False}),
    # shops
    'shp_aisle_a': (S, 40, {'tris': 2600}), 'shp_aisle_b': (S, 45, {'tris': 2400}), 'shp_aisle_c': (S, 46, {'tris': 2400}), 'shp_longshelf': (S, 9, {'tris': 9000}),
    'shp_produce': (S, 62, {'tris': 3000}), 'shp_checkout': (S, 60, {'tris': 1800}), 'shp_checkout_b': (S, 61, {'tris': 1600}), 'shp_rack': (S, 63, {'tris': 900}),
    'shp_claw': (S, 106, {'tris': 1500}), 'shp_claw_b': (S, 107, {'tris': 1500}), 'shp_airhockey': (S, 76, {'tris': 304}), 'shp_counter': (S, 77, {'tris': 397}),
    'shp_counter_b': (S, 79, {'tris': 629}), 'shp_shelf_a': (S, 85, {'rot': 90, 'tris': 1500}), 'shp_shelf_b': (S, 86, {'tris': 1500}), 'shp_table': (S, 90, {'tris': 484}),
    'shp_table_b': (S, 110, {'tris': 516}), 'shp_guitarwall': (S, 92, {'tris': 582}), 'shp_guitars': (S, 97, {'tris': 1000}), 'shp_booth': (S, 94, {'tris': 660}),
    'shp_booth_b': (S, 96, {'tris': 656}), 'shp_kiosk': (S, 100, {'tris': 508}), 'shp_clothes_a': (S, 114, {'tris': 1100}), 'shp_clothes_b': (S, 115, {'tris': 1100}),
    'shp_clothes_c': (S, 120, {'tris': 1200}), 'shp_goods': (S, 116, {'tris': 894}), 'shp_goods_b': (S, 118, {'tris': 876}), 'shp_arcade_a': (S, 117, {'tris': 684}),
    'shp_display': (S, 119, {'tris': 444}), 'shp_bench': (S, 139, {'tris': 92}), 'shp_bookcase': (S, 142, {'tris': 726}), 'shp_bottles': (S, 144, {'tris': 1998}),
    'shp_bottles_b': (S, 145, {'tris': 1998}), 'shp_bottles_c': (S, 146, {'tris': 1550}), 'shp_trays': (S, 151, {'tris': 346}), 'shp_trays_b': (S, 152, {'tris': 346}),
    'shp_planter': (S, 163, {'tris': 284}), 'shp_pinball': (S, 167, {'tris': 324}), 'shp_arcade_b': (S, 161, {'tris': 382}), 'shp_arcade_c': (S, 162, {'tris': 382}),
    'shp_arcade_d': (S, 169, {'tris': 382}), 'shp_arcade_e': (S, 187, {'tris': 354}), 'shp_arcade_f': (S, 190, {'tris': 326}), 'shp_arcade_g': (S, 188, {'tris': 330}),
    'shp_pictures': (S, 173, {'tris': 98, 'col': False}), 'shp_counter_c': (S, 174, {'tris': 88}), 'shp_case': (S, 175, {'tris': 716}), 'shp_cart': (S, 180, {'tris': 500}),
    'shp_cart_b': (S, 195, {'tris': 500}), 'shp_drums': (S, 66, {'tris': 602}), 'shp_console': (S, 67, {'tris': 813}), 'shp_service': (S, 70, {'tris': 740}),
    'shp_busts': (S, 71, {'tris': 764}), 'shp_bakecounter': (S, 75, {'tris': 997}), 'shp_moto_a': (S, 73, {'rot': -90, 'tris': 832}), 'shp_moto_b': (S, 74, {'rot': -90, 'tris': 832}),
    'shp_toyride': (S, 134, {'tris': 660}), 'shp_fastfood': (S, 172, {'tris': 508}), 'shp_sign_clothing': (S, 127, {'col': False}), 'shp_sign_jewelry': (S, 128, {'rot': 90, 'col': False}),
    'shp_sign_fastfood': (S, 129, {'rot': -90, 'col': False}), 'shp_sign_bakery': (S, 130, {'col': False}),
    # office
    'off_cabinet': (O, 0, {'tris': 500}), 'off_cabinet_b': (O, 3, {'tris': 500}), 'off_desk_full': (O, 1, {'tris': 1400}), 'off_plantbin': (O, 2, {'tris': 700}),
    'off_table_fans': (O, 5, {'tris': 1600}), 'off_bookcase': (O, 4, {'tris': 500}), 'off_execchair': (O, 8, {'rot': -90, 'tris': 800}), 'off_cooler': (O, 9, {'tris': 500}),
    'off_chair': (O, 10, {'rot': -90, 'tris': 700}), 'off_chair_b': (O, 11, {'rot': -90, 'tris': 700}), 'off_snakeplant': (O, 14, {'tris': 600, 'col': False}), 'off_coffee': (O, 15, {'tris': 300, 'col': False}),
    'off_clock': (O, 18, {'tris': 100, 'col': False}),
}
