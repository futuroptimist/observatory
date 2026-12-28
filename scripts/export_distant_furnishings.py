"""Cold, source-derived exterior furnishings; never saves or modifies the editable .blend.

Usage: blender --background --factory-startup --disable-autoexec --python-exit-code 1
       assets/ROOM.blend --python scripts/export_distant_furnishings.py -- ROOM OUTPUT.glb RECEIPT.json
"""
import bpy
import hashlib
import json
import re
import sys
from pathlib import Path
from mathutils import Vector

MIN_REMOTE_SIZE=.12
CORE_SIZE=.60
EXPANSIONS={'orchard','fabrication','resource-loop','science-gallery','promenade'}
# Exact source semantics. New unknown authored components fail closed rather than
# accidentally exporting structural floors, walls, or a future private screen.
OBS_STRUCTURAL={
 'Amber perimeter nav','Central circular guide','Central inset','Central walkable mosaic',
 'Compass mark','Compass name','Compass tick','Deck fascia','Deck perimeter post','Docking label',
 'Edge bolt','Engineering deck inset','Floor runway marker','Glazed viewing bay','High window light',
 'Lounge rug','Luminous lower safety rim','Main circular deck','Mullion LED cap','Mullion collar',
 'Navigation floor ring','North wall base','Observation window mullion','Outer safety rim',
 'Radiating deck seam','Structural lower hull','Welcome text','Window sill','Window upper crown',
}
OBS_LABELS={
 'CI status','CI title','Fictional CI job status','Fictional monitor note','Fictional task note',
 'Kanban column DOING','Kanban column DONE','Kanban column TODO','Notebook scribble','Scope telemetry text',
 'Table coaster','Tiny note mark','Tycho dock label',
}
OBS_FURNITURE={
 'Altitude turret','Bench back cushion','Blue aperture lens','CI monitor arm','CI monitor base',
 'CI monitor glass','CI monitor housing','Cargo locker','Desk leg','Drawer pull','Engineer stool base',
 'Engineer stool seat','Engineer stool support','Floor lamp base','Kanban board stand','Kanban panel',
 'Kanban panel backing','Keyboard','Keyboard key','Lamp stem','Lens inner ring','Locker door pane',
 'Locker handle','Lounge bench base','Lounge bench seat','Lounge pillow','Lounge table leg',
 'Low lounge table','Low poly succulent leaf','Notebook','Optical aperture rim','Rear eyepiece',
 'Rear focuser','Scope HUD','Scope console base','Scope console desk','Scope declination support',
 'Scope toggle','Soil','Telescope circular equipment plinth','Telescope pedestal','Telescope plinth cyan rim',
 'Telescope porcelain main optical tube','Telescope rotating base','Terracotta planter','Tiny cocoa mug',
 'Tiny mug handle','Tube mounting band','Tycho antenna','Tycho antenna light','Tycho docking glow',
 'Tycho docking pad','Tycho eye','Tycho rover body','Tycho rover wheel','Tycho tinted face',
 'Walnut workbench','Warm lamp shade','Workbench underdrawer',
}

def classify(obj,room):
 if room=='observatory':
  name=re.sub(r'\.\d{3}$','',obj.name)
  if name in OBS_STRUCTURAL:return 'structural'
  if name in OBS_LABELS:return 'decorative-label'
  if name not in OBS_FURNITURE:raise RuntimeError('Unclassified original Observatory object: '+name)
 else:
  zone=obj.get('zone');parent=obj.parent
  if zone=='Structural_shell' and parent and parent.name==zone:return 'structural'
  if zone not in {f'Fixture_{i:02d}' for i in range(1,5)} or not parent or parent.name!=zone:
   raise RuntimeError('Unclassified source fixture: '+obj.name)
  if obj.get('module_id')!=room:raise RuntimeError('Source module mismatch: '+obj.name)
  if re.search(r'(^| )(lettering|label|text)$',obj.get('component',''),re.I):return 'decorative-label'
 return None

def world_bounds(obj):
 points=[obj.matrix_world@Vector(v) for v in obj.bound_box]
 # Exact Blender → Three.js Y-up mapping; preserve original local coordinates.
 xyz=[(v.x,v.z,-v.y) for v in points]
 lo=[min(v[i] for v in xyz) for i in range(3)];hi=[max(v[i] for v in xyz) for i in range(3)]
 return lo,hi

def empty(name,parent=None):
 obj=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(obj);obj.parent=parent;return obj

def main(room,out,receipt):
 if bpy.app.version[:3]!=(4,3,2):raise RuntimeError('Pinned Blender 4.3.2 required')
 if room not in {'observatory',*EXPANSIONS}:raise RuntimeError('Unknown room')
 source=Path(bpy.data.filepath).resolve()
 if source.name!=room+'.blend':raise RuntimeError('Wrong editable source')
 source_hash=hashlib.sha256(source.read_bytes()).hexdigest()
 selected=[];excluded=[]
 bpy.context.view_layer.update()
 for obj in sorted(bpy.context.scene.objects,key=lambda o:o.name):
  if obj.type!='MESH':continue
  reason=classify(obj,room);lo,hi=world_bounds(obj);span=max(b-a for a,b in zip(lo,hi))
  if reason is None and span<MIN_REMOTE_SIZE:reason='sub-resolution-microdetail'
  if reason is not None:excluded.append({'name':obj.name,'reason':reason});continue
  if len(obj.data.materials)!=1:raise RuntimeError('Expected one original material')
  layer='Core' if span>=CORE_SIZE else 'Detail'
  selected.append((obj,layer,{'name':obj.name,'layer':layer,'material':obj.data.materials[0].name,'min':lo,'max':hi}))
 if not selected or not any(layer=='Core' for _,layer,_ in selected):raise RuntimeError('No recognizable source furnishings')
 # Preserve source world matrices before removing any source parent hierarchy.
 groups={};keep={o for o,_,_ in selected}
 for obj,layer,_ in selected:
  bpy.ops.object.select_all(action='DESELECT');obj.select_set(True);bpy.context.view_layer.objects.active=obj
  for mod in list(obj.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
  if obj.data.uv_layers:obj.data.uv_layers[0].name='UVMap'
  mat=obj.matrix_world.copy();obj.parent=None;obj.matrix_world=mat
  if room=='observatory' and obj.name=='Lens inner ring':
   # Separate the remote-only closed ring/rim mating faces by 1mm.
   # Same axis, footprint and original active room source unchanged.
   direction=(obj.matrix_world.translation-bpy.data.objects['Optical aperture rim'].matrix_world.translation).normalized()
   obj.location+=direction*.001
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  groups.setdefault((layer,obj.data.materials[0].name),[]).append(obj)
 for obj in list(bpy.context.scene.objects):
  if obj not in keep:bpy.data.objects.remove(obj,do_unlink=True)
 root=empty('Distant_'+room)
 root['module_id']=room;root['source_blend_sha256']=source_hash;root['scope']='actual source furniture only, no structural deck/walls/private dynamic content'
 layers={v:empty('Distant'+v,root) for v in ('Core','Detail')}
 counts={v:0 for v in layers}
 for (layer,material),objects in sorted(groups.items()):
  bpy.ops.object.select_all(action='DESELECT')
  for obj in objects:obj.select_set(True)
  bpy.context.view_layer.objects.active=objects[0]
  if len(objects)>1:bpy.ops.object.join()
  obj=bpy.context.object;obj.name='Remote'+layer+'_'+material;obj.parent=layers[layer]
  for prop in list(obj.keys()):del obj[prop]
  obj.data.calc_loop_triangles();counts[layer]+=len(obj.data.loop_triangles)
 bpy.context.view_layer.update()
 out=Path(out).resolve();out.parent.mkdir(parents=True,exist_ok=True)
 bpy.ops.export_scene.gltf(filepath=str(out),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False,export_extras=True,export_animations=False)
 if hashlib.sha256(source.read_bytes()).hexdigest()!=source_hash:raise RuntimeError('Editable source changed')
 record={'room':room,'sourceSha256':source_hash,'glbSha256':hashlib.sha256(out.read_bytes()).hexdigest(),'bytes':out.stat().st_size,'sourceObjects':len(selected)+len(excluded),'selected':[x[2] for x in selected],'excluded':excluded,'materialBatches':len(groups),'triangles':counts,'minRemoteSizeM':MIN_REMOTE_SIZE,'coreSizeM':CORE_SIZE}
 Path(receipt).write_text(json.dumps(record,sort_keys=True,indent=2)+'\n')
 print('DISTANT_FURNISHINGS',room,'selected',len(selected),'excluded',len(excluded),'batches',len(groups),'triangles',counts,'bytes',out.stat().st_size,flush=True)

if __name__=='__main__':
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
 if len(args)!=3:raise SystemExit('ROOM OUTPUT.glb RECEIPT.json required')
 main(*args)
