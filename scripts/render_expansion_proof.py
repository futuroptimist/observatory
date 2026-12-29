"""Genuine geometry preview of the actual exported GLB, using Blender 4.3.2 Workbench material colors.
This is development evidence only; it does not save or modify the authored sources or runtime GLBs.
"""
import bpy,sys
from pathlib import Path
from mathutils import Vector
if tuple(bpy.app.version)!=(4,3,2):raise RuntimeError('Pinned Blender 4.3.2 required')
args=sys.argv[sys.argv.index('--')+1:];assert len(args)==2
source,output=map(Path,args)
bpy.ops.wm.read_factory_settings(use_empty=True);bpy.ops.import_scene.gltf(filepath=str(source.resolve()))
scene=bpy.context.scene
for material in bpy.data.materials:
 if material.use_nodes and material.node_tree:
  bsdf=next((n for n in material.node_tree.nodes if n.type=='BSDF_PRINCIPLED'),None)
  if bsdf:material.diffuse_color=bsdf.inputs['Base Color'].default_value
bpy.ops.object.camera_add(location=(37,-41,38))
camera=bpy.context.object;camera.rotation_euler=(Vector((0,0,0))-camera.location).to_track_quat('-Z','Y').to_euler()
camera.data.type='ORTHO';camera.data.ortho_scale=50;scene.camera=camera
scene.render.engine='BLENDER_WORKBENCH'
s=scene.display.shading;s.light='STUDIO';s.studio_light='paint.sl';s.color_type='MATERIAL';s.show_shadows=True;s.show_cavity=True;s.cavity_type='BOTH';s.cavity_ridge_factor=1.3;s.cavity_valley_factor=1.0;s.curvature_ridge_factor=1.3;s.curvature_valley_factor=1.0
s.background_type='WORLD'
if scene.world is None:scene.world=bpy.data.worlds.new('Proof backdrop')
scene.world.color=(.045,.085,.12)
scene.render.resolution_x=1200;scene.render.resolution_y=900;scene.render.resolution_percentage=100
scene.render.image_settings.file_format='PNG';scene.render.filepath=str(output.resolve());scene.render.film_transparent=False
bpy.ops.render.render(write_still=True)
