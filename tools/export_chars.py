import bpy, sys, os
out = os.path.abspath("public/models")
TARGET_TRIS = 14000
def prep(name):
    ob = bpy.data.objects[name]
    rig = ob.parent
    # decimate first
    bpy.context.view_layer.objects.active = ob
    for o in bpy.data.objects: o.select_set(False)
    ob.select_set(True)
    me = ob.data
    tris = sum(len(p.vertices)-2 for p in me.polygons)
    ratio = min(1.0, TARGET_TRIS / tris)
    m = ob.modifiers.new("dec", 'DECIMATE'); m.ratio = ratio
    bpy.ops.object.modifier_move_to_index(modifier="dec", index=0)
    bpy.ops.object.modifier_apply(modifier="dec")
    print(name, "tris", tris, "->", sum(len(p.vertices)-2 for p in ob.data.polygons))
    return ob, rig
names = ["Boy","Girl","Bald"]
objs = {n: prep(n) for n in names}
# shrink textures
for img in bpy.data.images:
    if img.size[0] > 1024: img.scale(1024,1024)
for n,(ob,rig) in objs.items():
    for o in bpy.data.objects: o.select_set(False)
    ob.select_set(True); rig.select_set(True)
    bpy.context.view_layer.objects.active = rig
    # move to origin for export
    ol, rl = ob.location.copy(), rig.location.copy()
    rig.location = (0,0,0)
    bpy.ops.export_scene.gltf(filepath=os.path.join(out, n.lower()+".glb"), use_selection=True, export_format='GLB',
        export_image_format='JPEG', export_jpeg_quality=85, export_animations=False, export_skins=True, export_yup=True, export_apply=False)
    rig.location = rl
# rest data
rig = objs["Boy"][1]
print("=== REST (blender Z-up world)")
for b in rig.data.bones:
    print(b.name, [round(x,3) for x in b.head_local], [round(x,3) for x in b.tail_local])
# material info
for m in bpy.data.materials:
    print("MAT", m.name, [(n.type, n.image.name if n.type=='TEX_IMAGE' and n.image else '') for n in m.node_tree.nodes] if m.use_nodes else '')
