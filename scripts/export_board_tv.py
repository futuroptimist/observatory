import bpy,sys
out=sys.argv[sys.argv.index("--")+1]
assert bpy.app.version==(4,3,2)
bpy.ops.export_scene.gltf(filepath=out,export_format="GLB",export_yup=True,export_animations=False,export_cameras=False,export_lights=False,export_extras=False)
