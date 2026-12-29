"""Original metal wall-mounted commons television, metric source, Blender 4.3.2."""
import bpy, sys
from pathlib import Path
out=Path(sys.argv[sys.argv.index("--")+1]); out.mkdir(parents=True,exist_ok=True)
bpy.ops.wm.read_factory_settings(use_empty=True)
scene=bpy.context.scene; scene.unit_settings.system="METRIC"; scene.unit_settings.scale_length=1
def material(name,rgb,rough,metal):
 m=bpy.data.materials.new(name); m.diffuse_color=(*rgb,1); m.use_nodes=True
 p=m.node_tree.nodes.get("Principled BSDF"); p.inputs["Base Color"].default_value=(*rgb,1);p.inputs["Roughness"].default_value=rough;p.inputs["Metallic"].default_value=metal
 return m
case=material("Midnight blue powdercoat",(.025,.075,.105),.54,.65)
edge=material("Brushed aluminium bezel",(.30,.42,.49),.32,.78)
black=material("Display backing",(.009,.016,.022),.52,.12)
def box(name,x,y,z,w,d,h,mat):
 bpy.ops.mesh.primitive_cube_add(size=1,location=(x,y,z));o=bpy.context.object;o.name=name;o.dimensions=(w,d,h)
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True);o.data.materials.append(mat)
# Blender +Y is back, glTF +Z faces viewer; three runtime screen plane sits just beyond the front.
box("Segment chassis",0,0,.268,5.18,.042,.516,case)
box("Segment bezel",0,-.022,.268,5.10,.006,.504,edge)
box("Display backing",0,-.026,.268,5.05,.004,.494,black)
scene.render.image_settings.file_format="PNG"
bpy.ops.wm.save_as_mainfile(filepath=str(out/"promenade-board-tv.blend"),compress=False)
