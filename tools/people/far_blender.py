"""Distant bodies, step 1 (run in Blender): blender -b --factory-startup --python far_blender.py -- in.glb out.npz triangles
Welds the body, reduces it, lays out a new picture. Step 2 is far.py."""
import sys, json, struct
import numpy as np, bpy, bmesh
src, out, want = sys.argv[sys.argv.index('--') + 1:][:3]
b = open(src, 'rb').read(); n = struct.unpack('<I', b[12:16])[0]; j = json.loads(b[20:20 + n]); bn = b[28 + n:]
def acc(i):
    a = j['accessors'][i]; v = j['bufferViews'][a['bufferView']]; t = {5126: '<f4', 5125: '<u4', 5123: '<u2', 5121: 'u1'}[a['componentType']]; c = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[a['type']]
    return np.frombuffer(bn, t, a['count'] * c, v.get('byteOffset', 0) + a.get('byteOffset', 0)).reshape(-1, c)
p = j['meshes'][0]['primitives'][0]; P = acc(p['attributes']['POSITION']); I = acc(p['indices']).reshape(-1, 3)
bpy.ops.wm.read_factory_settings(use_empty=True)
m = bpy.data.meshes.new('far'); m.from_pydata(P.tolist(), [], I.tolist()); o = bpy.data.objects.new('far', m); bpy.context.collection.objects.link(o); bpy.context.view_layer.objects.active = o; o.select_set(True)
bm = bmesh.new(); bm.from_mesh(m); bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=.00006); bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=1e-5); bm.to_mesh(m); bm.free()
# heads and hands keep more
H = P[:, 1].max(); g = o.vertex_groups.new(name='keep'); xm = np.abs(P[:, 0]).max()
for v in m.vertices:
    x, y = abs(v.co.x), v.co.y; g.add([v.index], .25 if y > H * .87 and x < .16 else .55 if x > xm - .2 else 1., 'REPLACE')
tris = len(m.polygons); d = o.modifiers.new('d', 'DECIMATE'); d.ratio = min(1, int(want) / tris); d.vertex_group = 'keep'; d.vertex_group_factor = 1; d.use_collapse_triangulate = True; bpy.ops.object.modifier_apply(modifier='d')
bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT'); bpy.ops.uv.smart_project(angle_limit=1.15, island_margin=.006, area_weight=.4, correct_aspect=True, scale_to_bounds=False); bpy.ops.object.mode_set(mode='OBJECT')
m.calc_loop_triangles(); uv = m.uv_layers.active.data
np.savez(out, P=np.array([v.co[:] for v in m.vertices], 'f4'), T=np.array([t.vertices[:] for t in m.loop_triangles], 'i4'), L=np.array([[uv[l].uv[:] for l in t.loops] for t in m.loop_triangles], 'f4'))
print('  FAR', src[-8:-4], tris, '->', len(m.loop_triangles))
