"""Cold deterministic export of the original editable crab, Blender 4.3.2."""
import bpy,sys
assert bpy.app.version==(4,3,2)
out=sys.argv[sys.argv.index('--')+1]
bpy.ops.export_scene.gltf(filepath=out,export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)
