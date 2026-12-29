"""Read-only verification of an editable saved room's exact source hierarchy and actual evaluated fixture bounds."""
import bpy,sys,json,hashlib
from pathlib import Path
from mathutils import Vector
if tuple(bpy.app.version)!=(4,3,2):raise RuntimeError('Pinned Blender 4.3.2 required')
CENTERS=[(-6.5,-5.5),(6.5,-5.5),(-6.5,5.5),(6.5,5.5)]
ANCHORS=[(-6.5,0,-2),(6.5,0,-2),(-6.5,0,9)]
IDS={
 'orchard':('orchard-canopy','orchard-seed-bank','orchard-harvest'),
 'fabrication':('fab-additive','fab-gantry','fab-sort'),
 'resource-loop':('resource-water','resource-air','resource-sample'),
 'science-gallery':('science-spectrum','science-moons','science-micro'),
 'promenade':('promenade-window','promenade-tea','promenade-active'),
}
p=Path(bpy.data.filepath);room=p.stem;before=hashlib.sha256(p.read_bytes()).hexdigest()
assert room in IDS and bpy.data.objects['Module_'+room]['floor_width_m']==32
deps=bpy.context.evaluated_depsgraph_get();fixtures=[]
for i,(cx,cz) in enumerate(CENTERS,1):
 g=bpy.data.objects[f'Fixture_{i:02d}'];assert g.parent.name=='Module_'+room and len(g.children)>8
 lo=[float('inf')]*3;hi=[-float('inf')]*3
 for o in g.children:
  assert o.type=='MESH' and o.parent==g and len(o.data.materials)==1
  ev=o.evaluated_get(deps)
  for c in ev.bound_box:
   v=ev.matrix_world@Vector(c);coords=(v.x,v.z,-v.y)
   for k,n in enumerate(coords):lo[k]=min(lo[k],n);hi[k]=max(hi[k],n)
 assert lo[0]>=cx-3.2-1e-5 and hi[0]<=cx+3.2+1e-5 and lo[2]>=cz-2.5-1e-5 and hi[2]<=cz+2.5+1e-5 and lo[1]>=-.001
 assert all(abs(x-y)<1e-5 for x,y in zip(lo,list(g['actual_bounds_min']))) and all(abs(x-y)<1e-5 for x,y in zip(hi,list(g['actual_bounds_max'])))
 fixtures.append({'index':i,'theme':g['theme'],'mesh_objects':len(g.children),'actual_min':lo,'actual_max':hi})
for i,(point,id) in enumerate(zip(ANCHORS,IDS[room]),1):
 a=bpy.data.objects[f'Anchor_POI_{i}'];v=a.matrix_world.translation
 assert a.type=='EMPTY' and a['station_id']==id and (v.x,v.z,-v.y)==point
assert hashlib.sha256(p.read_bytes()).hexdigest()==before
print('SOURCE_VERIFY_JSON '+json.dumps({'room':room,'source_sha256':before,'source_mesh_objects':len([o for o in bpy.context.scene.objects if o.type=='MESH']),'fixtures':fixtures}),flush=True)
