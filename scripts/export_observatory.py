"""Cold deterministic export of the existing authored observatory, Blender 4.3.2."""
import bpy,sys
assert bpy.app.version==(4,3,2)
out=sys.argv[sys.argv.index('--')+1]
groups={}
for o in list(bpy.context.scene.objects):
    if o.type!='MESH' or len(o.data.materials)!=1: continue
    bpy.context.view_layer.objects.active=o
    for mod in list(o.modifiers): bpy.ops.object.modifier_apply(modifier=mod.name)
    groups.setdefault(o.data.materials[0].name,[]).append(o)
for mat_name,objs in groups.items():
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:o.select_set(True)
    bpy.context.view_layer.objects.active=objs[0]
    if len(objs)>1:bpy.ops.object.join()
    bpy.context.object.name='Static_'+mat_name
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)
