"""What is what in the packs. SKIP: model files that are walls, floors or whole copies of the scene. GAP: how close parts must be to
count as one piece. textures(pack): model file -> texture file."""
SKIP = {
    'policestation': (2, 13),
    'old-bar': (6, 7, 9, 11, 18, 22, 58, 61, 62, 63, 65, 67),
    'food-bar': (9, 11, 12, 14, 28, 29, 30),
    'clothing-store': (6,),
    'old-school-cafe-3d-motel': (3, 4, 6, 7, 8, 9, 10),
}
GAP = {'policestation': 0.0006, 'old-bar': 0.0006, 'food-bar': 0.0006, 'hospital-furnitures-collection': 0.001, 'simple-shops-interiors-demo-scene': 0.0006,
       'clothing-store': 0.001, 'retro-office-pack': 0.0015, '60-s-office-props': 0.002, 'simple-indoor-assets-pack': 0.0004, 'old-school-cafe-3d-motel': 0.0001, 'garage': 0.002}

def textures(pack):
    return TEX.get(pack, {})

TEX = {
    'simple-shops-interiors-demo-scene': {m: 'SimpleShopInterior_Texture.png' for m in range(7)},
    'retro-office-pack': {m: 'Furnature_2_L_DefaultMaterial_BaseColor.png' for m in range(11)},
}
BIG = {'simple-shops-interiors-demo-scene': 0.14, 'policestation': 0.25, 'hospital-furnitures-collection': 0.5}
