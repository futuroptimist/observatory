"""Original five large Observatory interiors; Blender 4.3.2, editable sources and material-batched cold GLB export.

Run: blender --background --factory-startup --python scripts/create_expansion.py -- --generate
Then: blender --background --factory-startup --disable-autoexec assets/expansion/ROOM.blend \
      --python scripts/create_expansion.py -- --export /absolute/ROOM.glb

Authoring helpers use Three.js world-local (x,y,z) in metres and convert to Blender (x,-z,y).
These models contain no portal geometry, cameras, lights, gameplay state or external textures.
"""
import bpy, math, sys, json
from pathlib import Path
from mathutils import Vector
from math import pi, sin, cos
OUT=Path(__file__).resolve().parents[1]/'assets'/'expansion'
ROOMS={
 'orchard':('Atrium orchard','A',('CANOPY ORCHARD','SEED BANK','HARVEST BENCH','GREEN LOUNGE')),
 'fabrication':('Fabrication hall','B',('ADDITIVE FABRICATION','REPAIR GANTRY','PARTS SORTING','SPARE MACHINE STORE')),
 'resource-loop':('Water & resource lab','B',('WATER FILTRATION','AIR RECYCLING','RESOURCE SAMPLES','STORAGE TANKS')),
 'science-gallery':('Science gallery','A',('SPECTROMETER','PLANETS & MOONS','MICROSCOPY','READING DISPLAY')),
 'promenade':('Recreation promenade','A',('PANORAMIC SEAT','COMMUNAL TEA','EXERCISE STATION','QUIET READING')),
}
STATION_IDS={
 'orchard':('orchard-canopy','orchard-seed-bank','orchard-harvest'),
 'fabrication':('fab-additive','fab-gantry','fab-sort'),
 'resource-loop':('resource-water','resource-air','resource-sample'),
 'science-gallery':('science-spectrum','science-moons','science-micro'),
 'promenade':('promenade-window','promenade-tea','promenade-active'),
}
CENTERS=((-6.5,-5.5),(6.5,-5.5),(-6.5,5.5),(6.5,5.5))
ANCHORS=((-6.5,-2),(6.5,-2),(-6.5,9))
PORTS={'orchard':('south',),'fabrication':('east',),'resource-loop':('west','east','north','south','southwest'),'science-gallery':('north',),'promenade':('south',)}
PALETTE={
 'floor':('Night cerulean tiles',0x416278,.65,.24,0),
 'navy':('Deep navy powdercoat',0x132e43,.60,.65,0),
 'steel':('Steel blue enamel',0x718d9b,.5,.6,0),
 'metal':('Brushed nickel',0xa2b6c2,.32,.75,0),
 'teal':('Mint status light',0x68e8d1,.35,.15,0x1b9c88),
 'amber':('Amber guidance',0xf2b16b,.35,.15,0xb36c28),
 'white':('Porcelain shell',0xcbd9dc,.44,.1,0),
 'wood':('Warm honey oak',0xad8050,.7,.03,0),
 'fabric':('Indigo textile',0x4b8c91,.95,0,0),
 'leaf':('Succulent leaves',0x67b57c,.9,0,0),
 'screen':('Instrument display',0x052630,.2,.4,0),
 'blue':('Blue accent',0x437dbb,.45,.18,0x183862),
 'coral':('Cinnabar accent',0xce6b43,.6,.06,0),
 'darkleaf':('Orchard deep foliage',0x386b52,.86,0,0),
}
mats={}; origin=(0,0); group=None; root=None; serial=0; module_id=''
def linear(v):return v/12.92 if v<=.04045 else ((v+.055)/1.055)**2.4
def rgb(n):return tuple(linear(((n>>shift)&255)/255) for shift in (16,8,0))
def clear():
 for o in list(bpy.data.objects):bpy.data.objects.remove(o,do_unlink=True)
 for data in (bpy.data.meshes,bpy.data.curves,bpy.data.materials,bpy.data.cameras,bpy.data.lights):
  for item in list(data):
   if item.users==0:data.remove(item)
 bpy.context.scene.unit_settings.system='METRIC';bpy.context.scene.unit_settings.scale_length=1
def material(key):
 name,col,rough,metal,glow=PALETTE[key]
 m=bpy.data.materials.new(name);m.use_nodes=True;p=m.node_tree.nodes.get('Principled BSDF')
 p.inputs['Base Color'].default_value=(*rgb(col),1);p.inputs['Roughness'].default_value=rough;p.inputs['Metallic'].default_value=metal
 if glow:p.inputs['Emission Color'].default_value=(*rgb(glow),1);p.inputs['Emission Strength'].default_value=1
 m.diffuse_color=(*rgb(col),1);return m
def world(x,y,z):return Vector((origin[0]+x,-(origin[1]+z),y))
def finish(o,name,key):
 global serial
 serial+=1;o.name=f'{serial:03d}_{name}';o.parent=group;o['module_id']=module_id;o['component']=name
 if group:o['zone']=group.name
 o.data.materials.append(mats[key]);return o
def box(name,x,y,z,w,h,d,key,bevel=0,angle=0):
 bpy.ops.mesh.primitive_cube_add(size=1,location=world(x,y,z),rotation=(0,0,angle))
 o=bpy.context.object;o.dimensions=(w,d,h);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 if bevel:
  mod=o.modifiers.new('Small manufactured chamfer','BEVEL');mod.width=min(bevel,min(w,h,d)/4);mod.segments=1
  mod=o.modifiers.new('Weighted surface normals','WEIGHTED_NORMAL')
 return finish(o,name,key)
def cylinder(name,x,y,z,r,h,key,verts=16,r2=None,rot=(0,0,0)):
 bpy.ops.mesh.primitive_cone_add(vertices=verts,radius1=r,radius2=r if r2 is None else r2,depth=h,location=world(x,y,z),rotation=rot)
 return finish(bpy.context.object,name,key)
def sphere(name,x,y,z,rx,ry,rz,key,sub=1):
 bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=world(x,y,z))
 o=bpy.context.object;o.scale=(rx,rz,ry);bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return finish(o,name,key)
def pipe(name,a,b,r,key,verts=12):
 aa,bb=world(*a),world(*b);v=bb-aa;bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=v.length,location=(aa+bb)/2)
 o=bpy.context.object;o.rotation_euler=v.to_track_quat('Z','Y').to_euler();return finish(o,name,key)
def ring(name,x,y,z,r,t,key,vertical=False,segments=24):
 bpy.ops.mesh.primitive_torus_add(major_segments=segments,minor_segments=6,major_radius=r,minor_radius=t,location=world(x,y,z),rotation=(pi/2 if vertical else 0,0,0))
 return finish(bpy.context.object,name,key)
def text(name,body,x,y,z,size,key='white',maxwidth=5.6):
 bpy.ops.object.text_add(location=world(x,y,z),rotation=(pi/2,0,0))
 o=bpy.context.object;o.data.body=body;o.data.size=size;o.data.align_x='CENTER';o.data.align_y='CENTER';o.data.resolution_u=2;o.data.render_resolution_u=2;o.data.extrude=0.0
 bpy.context.view_layer.update()
 if o.dimensions.x>maxwidth:o.scale*=maxwidth/o.dimensions.x
 bpy.ops.object.convert(target='MESH');o=bpy.context.object
 bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
 return finish(o,name,key)
def sign(title,y=1.32,z=2.14):
 # Front-facing matte placard; physically inside the fixture proxy.
 box('Placard backing',0,y,z,4.8,.43,.09,'navy',.025)
 text('Placard lettering',title,0,y,z+.053,.26,'teal',4.52)
def empty(name,parent=None,location=None):
 o=bpy.data.objects.new(name,None);bpy.context.collection.objects.link(o);o.parent=parent
 if location:o.location=location
 return o
def begin_zone(index):
 global group,origin
 origin=CENTERS[index];group=empty(f'Fixture_{index+1:02d}',root);group['center_x']=origin[0];group['center_z']=origin[1];group['half_x']=3.2;group['half_z']=2.5
 group['theme']=ROOMS[module_id][2][index]
def floor_surface():
 # One contiguous top with coplanar, non-overlapping material regions. No
 # overlay trim in walking/portal paths. UV covers twice the old 16x14 floor.
 xs=[-16,-14.7,-3.4,-1.4,1.4,3.4,14.7,16];zs=[-14,-12.7,-8.3,-2.6,2.6,8.3,12.7,14]
 cells={k:[] for k in ('floor','navy','steel')}
 for i,(a,b) in enumerate(zip(xs,xs[1:])):
  for j,(c,d) in enumerate(zip(zs,zs[1:])):
   key='navy' if i in (0,len(xs)-2) or j in (0,len(zs)-2) else 'steel' if a==-1.4 and b==1.4 else 'floor'
   cells[key].append([(a,-c,0),(a,-d,0),(b,-d,0),(b,-c,0)])
 for key,quads in cells.items():
  verts=[];faces=[]
  for q in quads:faces.append(tuple(range(len(verts),len(verts)+4)));verts+=q
  mesh=bpy.data.meshes.new('Deck surface '+key);mesh.from_pydata(verts,[],faces);mesh.update()
  uv=mesh.uv_layers.new(name='Metre-scaled deck UV')
  for loop in mesh.loops:
   v=mesh.vertices[loop.vertex_index].co;uv.data[loop.index].uv=((v.x+16)/16,(-v.y+14)/14)
  ob=bpy.data.objects.new('Deck top '+key,mesh);bpy.context.collection.objects.link(ob);finish(ob,'Deck top '+key,key)
 # Four side faces and bottom, deliberately no overlapping top.
 verts=[(-16,-14,-.30),(16,-14,-.30),(16,14,-.30),(-16,14,-.30),(-16,-14,0),(16,-14,0),(16,14,0),(-16,14,0)]
 faces=[(3,2,1,0),(0,1,5,4),(1,2,6,5),(2,3,7,6),(3,0,4,7)]
 mesh=bpy.data.meshes.new('Deck structural slab');mesh.from_pydata(verts,[],faces);mesh.update()
 uv=mesh.uv_layers.new(name='Slab UV')
 for loop in mesh.loops:
  v=mesh.vertices[loop.vertex_index].co;uv.data[loop.index].uv=((v.x+16)/16,(v.y+14)/14)
 ob=bpy.data.objects.new('Deck structural slab',mesh);bpy.context.collection.objects.link(ob);finish(ob,'Deck structural slab','navy')
def shell(title,deck):
 global group,origin
 origin=(0,0);group=empty('Structural_shell',root);floor_surface()
 for side,x in [('west',-15.80),('east',15.80)]:
  spans=[(-13.25,-2.65),(2.65,13.25)] if side in PORTS[module_id] else [(-13.25,13.25)]
  if side=='west' and 'southwest' in PORTS[module_id]:spans=[(a,min(b,9.8)) for a,b in spans if a<9.8]
  for a,b in spans:
   z=(a+b)/2;d=b-a
   box('Low perimeter wall',x,.40,z,.25,.80,d,'navy',.04)
   box('Rail cap',x,.84,z,.22,.08,d,'metal',.018)
  for z in [-12,-8,-4,4,8,12]:
   if not any(a+.15<=z<=b-.15 for a,b in spans):continue
   box('Low rail status bolt',x,.91,z,.20,.06,.28,'amber',.015)
 # Tall segmented north structural bays: open window framing, no opaque roof.
 for x in [-15.15,-11.35,-7.55,-3.75,0,3.75,7.55,11.35,15.15]:
  if x==0 and 'north' in PORTS[module_id]:continue
  box('Rear frame column',x,2.05,-13.5,.25,4.1,.38,'metal',.035)
  box('Rear frame collar',x,.27,-13.5,.42,.54,.48,'navy',.025)
 for a,b in zip([-15.15,-11.35,-7.55,-3.75,0,3.75,7.55,11.35],[-11.35,-7.55,-3.75,0,3.75,7.55,11.35,15.15]):
  mid=(a+b)/2;w=b-a
  box('Rear crown beam',mid,3.93,-13.5,w-.08,.31,.36,'navy',.028)
  box('Rear crown light',mid,3.74,-13.30,w-.35,.07,.08,'teal')
  if 'north' not in PORTS[module_id] or abs(mid)>2:
   box('Rear lower bay panel',mid,.4,-13.50,w-.12,.8,.22,'navy',.025)
   box('Rear sill',mid,.85,-13.36,w-.22,.11,.38,'steel',.02)
 for x in [-15.55,15.55]:
  if x<0 and 'southwest' in PORTS[module_id]:continue
  box('South cutaway corner pillar',x,.65,13.45,.40,1.3,.40,'navy',.025)
  box('South navigation light',x,1.34,13.45,.34,.09,.34,'amber',.02)
 box('Room name header',0,3.38,-13.18,10.5,.70,.11,'navy',.035)
 text('Room name',title.upper()+'  /  DECK '+deck,0,3.38,-13.11,.48,'teal',9.9)
def tree(x,z,scale=1):
 cylinder('Orchard trunk',x,1.55*scale,z,.13*scale,2.5*scale,'wood',10,.09*scale)
 for j in range(4):
  a=j*pi/2+.4;end=(x+.82*scale*cos(a),2.85*scale,z+.76*scale*sin(a))
  pipe('Branch',(x,1.9*scale,z),end,.075*scale,'wood',8)
  sphere('Leaf canopy',end[0],end[1],end[2],.74*scale,.68*scale,.68*scale,'leaf' if j%2==0 else 'darkleaf',2)
  sphere('Orchard fruit',end[0],end[1]-.43*scale,end[2]+.36*scale,.12*scale,.12*scale,.12*scale,'amber',1)
 sphere('Canopy crown',x,3.13*scale,z,.84*scale,.67*scale,.82*scale,'darkleaf',2)
def planter(name,x,z,w,d):
 box(name+' shell',x,.34,z,w,.68,d,'steel',.05)
 box(name+' soil',x,.70,z,w-.13,.05,d-.13,'wood',.01)
 box(name+' rim',x,.66,z,w+.04,.10,d+.04,'metal',.025)
 # Rim is separated top soil patch above deliberately; body stays inside zone.
def pot(x,z,y=.8,r=.23):
 cylinder('Pot',x,y+.15,z,r,.30,'wood',12,r*.86)
 sphere('Foliage',x,y+.49,z,r*1.4,r*1.5,r*1.3,'leaf',2)
 sphere('Leaf cluster',x+.14,y+.42,z+.10,r,r*1.2,r,'darkleaf',1)
def table(name,x,z,w,d,h=.92,key='wood'):
 for dx in [-w*.38,w*.38]:
  for dz in [-d*.35,d*.35]:box(name+' leg',x+dx,h*.46,z+dz,.20,h*.88,.20,'navy',.025)
 box(name+' top',x,h,z,w,.15,d,key,.045)
def bench(x,z,w,d=1.0,angle=0):
 # axis-aligned seating only, rotated examples use a short square seat
 box('Seat plinth',x,.29,z,w,.58,d,'navy',.04,angle)
 box('Seat cushion',x,.64,z,w-.08,.16,d-.06,'fabric',.04,angle)
 box('Seat back',x,1.02,z-d*.40,w,.55,.17,'fabric',.045,angle)
def shelf(x,z,w,d=1.15,h=2.7):
 for dx in [-w*.47,w*.47]:box('Shelf upright',x+dx,h/2,z,.14,h,d,'metal',.018)
 # Uprights form the rack's front/back edge. Recess the shelf decks by
 # 20 mm on both faces; the top deck also seats 40 mm below the post tops.
 # Structurally joined interiors may overlap, but no exposed surfaces
 # share a plane. Shelf positions supporting stored items stay unchanged.
 for y in [.20,h*.36,h*.68,h-.10]:box('Shelf deck',x,y,z,w,.12,d-.04,'steel',.02)
def screen(x,y,z,w=.85,h=.48,key='screen'):
 box('Display frame',x,y,z,w+.10,h+.10,.16,'navy',.025)
 box('Display glass',x,y,z+.087,w,h,.018,key,.004)
 for j in range(3):box('Display status line',x-w*.23,y+(j-1)*h*.22,z+.101,w*.42,.025,.010,'teal')
def crate(x,y,z,w=.62,h=.45,d=.55,key='steel'):
 box('Storage case',x,y+h/2,z,w,h,d,key,.035)
 box('Case latch',x,y+h*.6,z+d/2+.022,w*.32,.09,.045,'metal',.008)
def orchard(i):
 if i==0:
  planter('Orchard raised trough',0,-.25,5.7,3.6)
  for x in [-1.35,1.35]:tree(x,-.25,.98)
  for x in [-2.62,2.62]:box('Grow-light support',x,2.21,-1.6,.14,3.0,.14,'metal')
  box('Orchard light canopy',0,3.67,-1.6,5.45,.15,.30,'steel',.04)
  box('Warm grow strip',0,3.56,-1.58,5.20,.07,.18,'amber')
  sign('CANOPY ORCHARD',1.0)
 elif i==1:
  shelf(0,-1.05,5.65,1.35,2.85)
  for j,y in enumerate([.35,1.16,2.06]):
   for x in [-2.1,-1.4,-.7,0,.7,1.4,2.1]:
    cylinder('Seed canister',x,y+.22,-1.0,.19,.44,'white' if j!=1 else 'blue',12)
    cylinder('Seed lid',x,y+.46,-1.0,.205,.07,'amber' if j==0 else 'teal',12)
  table('Seed sorting counter',0,.85,4.8,1.1,.92,'steel')
  for x in [-1.4,-.45,.5,1.4]:crate(x,1.0,.85,.68,.27,.55,'wood')
  sign('SEED BANK',1.35)
 elif i==2:
  table('Harvest worktop',0,-.1,5.65,2.35,1.0)
  for x in [-1.9,-.65,.65,1.9]:
   crate(x,1.08,-.15,.95,.32,.92,'wood')
   for j in [-.23,.23]:
    for dz in [-.20,.20]:sphere('Harvest produce',x+j,1.49,-.15+dz,.18,.17,.18,'amber' if x>0 else 'leaf',2)
  for x in [-1.8,1.8]:crate(x,.08,-.20,1.15,.48,.78,'navy')
  pipe('Harvest bench handle',(-2.65,1.12,-.95),(2.65,1.12,-.95),.04,'metal',8)
  sign('HARVEST BENCH')
 else:
  bench(-1.25,-1.30,3.1,1.05);bench(1.65,-1.30,2.45,1.05)
  cylinder('Lounge pedestal',0,.31,.65,.24,.62,'navy')
  cylinder('Lounge table',0,.67,.65,.85,.12,'wood',20)
  for x,z in [(-2.55,1.38),(2.55,1.38)]:pot(x,z,.12,.31)
  cylinder('Lounge floor lamp foot',2.48,.08,-1.04,.32,.16,'navy')
  pipe('Lounge lamp pole',(2.48,.13,-1.04),(2.48,2.05,-1.04),.06,'metal')
  cylinder('Lamp shade',2.48,2.15,-1.04,.38,.37,'amber',16,.23)
  sign('GREEN LOUNGE',1.18)
def fabrication(i):
 if i==0:
  box('Additive cell skid',0,.26,-.05,5.7,.52,4.1,'navy',.06)
  box('Additive build platform',0,.72,-.05,3.6,.30,2.8,'steel',.04)
  for x in [-2.5,2.5]:
   for z in [-1.8,1.7]:box('Printer frame post',x,2.02,z,.20,3.0,.20,'metal',.03)
   box('Printer longitudinal top rail',x,3.53,-.05,.26,.22,3.75,'steel',.025)
  box('Printer gantry cross beam',0,3.40,-.35,5.05,.20,.22,'metal',.025)
  box('Printer carriage',.55,3.12,-.35,.48,.44,.52,'amber',.035)
  cylinder('Printer nozzle',.55,2.82,-.35,.12,.20,'metal',12,.06)
  for j in range(9):box('Printed stepped prototype',.55,1.00+j*.06,-.35,1.4-j*.075,.055,1.2-j*.065,'teal',.006)
  for x in [-1.85,1.85]:ring('Feed spool',x,1.85,-1.72,.38,.12,'coral',True,24)
  screen(1.85,1.55,1.8,.72,.43);sign('ADDITIVE FABRICATION',1.12)
 elif i==1:
  table('Repair surface',0,-.05,5.55,2.75,.94,'metal')
  for x in [-2.45,2.45]:box('Gantry support',x,2.17,-1.5,.23,2.55,.32,'metal',.025)
  # The rail is seated inside the wider support profile, not flush-coplanar.
  box('Gantry rail',0,3.45,-1.5,5.0,.28,.28,'amber',.035)
  box('Rail carriage',.6,3.13,-1.50,.55,.38,.48,'navy',.03)
  pipe('Tool suspension',(.6,2.94,-1.5),(.6,1.97,-.25),.08,'metal')
  box('Service tool',.6,1.84,-.25,.37,.37,.56,'steel',.025)
  box('Open fixture',-1.3,1.19,-.15,1.45,.33,.92,'navy',.035)
  cylinder('Fixture spindle',-1.3,1.45,-.15,.31,.23,'amber',16)
  for x,z in [(-2.0,.8),(1.7,.8)]:crate(x,1.03,z,.72,.38,.70,'coral')
  sign('REPAIR GANTRY')
 elif i==2:
  table('Sorting bench',0,.2,5.6,2.35,.96,'steel')
  shelf(0,-1.63,5.65,.75,2.45)
  for j,y in enumerate([.4,1.15,1.92]):
   for k,x in enumerate([-2.1,-1.27,-.43,.43,1.27,2.1]):crate(x,y,-1.63,.68,.36,.57,['navy','teal','amber'][(j+k)%3])
  for x in [-1.65,-.65,.45,1.5]:
   crate(x,1.04,.25,.84,.33,1.05,'navy')
   for q in [-.20,.20]:cylinder('Sorted spare rings',x+q,1.44,.25,.15,.09,'metal',16)
  sign('PARTS SORTING')
 else:
  shelf(0,-1.25,5.7,1.75,2.9)
  for j,y in enumerate([.32,1.36,2.30]):
   for k,x in enumerate([-1.85,0,1.85]):
    crate(x,y,-1.28,1.52,.62,1.25,'steel' if (k+j)%2 else 'navy')
  for x in [-2,0,2]:
   box('Spare side panel skid',x,.23,1.12,1.5,.46,1.36,'navy',.04)
   for j in range(3):box('Replacement machine panel',x,.52+j*.16,1.12,1.37,.12,1.15,'metal',.025)
  sign('SPARE MACHINE STORE',1.3)
def tank(x,z,r=.76,h=2.50,key='blue'):
 cylinder('Tank foot',x,.15,z,r+.10,.30,'navy',20)
 cylinder('Tank vessel',x,.30+h/2,z,r,h,key,20)
 for y in [.38,.3+h*.45,.3+h-.05]:cylinder('Tank retaining band',x,y,z,r+.035,.10,'metal',20)
 cylinder('Tank crown',x,.32+h,z,r+.06,.16,'steel',20)
 cylinder('Tank valve',x,.50+h,z,.18,.21,'amber',12)
def resource(i):
 if i==0:
  for x,key in [(-1.83,'blue'),(0,'steel'),(1.83,'blue')]:tank(x,-.65,.72,2.55,key)
  for a,b in [((-1.83,2.42,-.65),(0,2.42,-.65)),((0,1.2,-.65),(1.83,1.2,-.65))]:pipe('Recirculation line',a,b,.12,'teal')
  box('Filter pump housing',0,.38,1.05,3.9,.76,1.12,'navy',.045)
  for x in [-1.2,0,1.2]:cylinder('Filter pump cap',x,.90,1.05,.34,.28,'white',16)
  for x in [-1.83,1.83]:pipe('Tank outlet',(x,.48,-.05),(x,.48,.70),.12,'metal')
  sign('WATER FILTRATION',1.45)
 elif i==1:
  box('Scrubber plinth',0,.24,-.2,5.65,.48,3.8,'navy',.05)
  tank(0,-.45,1.0,2.65,'steel')
  for x in [-1.95,1.95]:
   box('Air filter cassette',x,1.43,-.4,1.42,1.9,1.95,'white',.045)
   box('Filter frame',x,1.42,.61,1.30,1.48,.11,'navy',.025)
   for y in [.84,1.14,1.44,1.74,2.04]:box('Vent louver',x,y,.70,1.08,.07,.08,'metal',.012)
   pipe('Air duct',(x,2.5,-.4),(0,2.5,-.4),.20,'steel')
  ring('Turbine round grille',0,1.73,.65,.57,.08,'metal',True)
  for a in range(6):
   angle=a*pi/3;pipe('Fan grille strut',(0,1.73,.71),(.50*cos(angle),1.73+.50*sin(angle),.71),.055,'navy',8)
  sign('AIR RECYCLING',1.10)
 elif i==2:
  table('Sample preparation bench',0,-.15,5.65,2.5,1.0,'white')
  for x in [-1.95,-.85,.25,1.35]:
   box('Tube rack',x,1.14,-.53,.85,.15,1.0,'navy',.015)
   for dx in [-.24,.24]:
    for dz in [-.25,.25]:
     cylinder('Sample tube',x+dx,1.39,-.53+dz,.09,.38,'blue' if x<0 else 'teal',12)
     cylinder('Tube cap',x+dx,1.61,-.53+dz,.105,.065,'white',12)
  box('Balance base',1.8,1.16,.74,.85,.18,.65,'steel',.03);cylinder('Balance pan',1.80,1.31,.74,.31,.09,'metal',20)
  screen(-1.80,1.65,.72,.74,.44)
  sign('RESOURCE SAMPLES')
 else:
  tank(-1.65,-.30,1.08,2.65,'blue');tank(1.65,-.30,1.08,2.65,'steel')
  pipe('Storage manifold',(-1.65,.60,.76),(1.65,.60,.76),.17,'metal')
  for x in [-1.65,1.65]:
   ring('Manifold control',x,.87,1.12,.18,.045,'amber',True,16)
  box('Monitor housing',0,.54,1.38,1.55,1.08,.95,'navy',.04);screen(0,1.25,1.40,.92,.54)
  sign('STORAGE TANKS',1.60)
def microscope(x,z):
 box('Microscope stand foot',x,1.11,z,.85,.16,.72,'navy',.03)
 pipe('Microscope upright',(x,1.17,z+.24),(x,1.78,z+.24),.12,'metal')
 box('Sample stage',x,1.42,z,.60,.09,.52,'steel',.016)
 pipe('Optical arm',(x,1.78,z+.24),(x,1.88,z-.13),.12,'white')
 pipe('Microscope optical tube',(x,1.91,z-.13),(x,2.28,z+.10),.15,'white',16)
 cylinder('Objective barrel',x,1.59,z-.13,.08,.23,'metal',12)
def science(i):
 if i==0:
  table('Optical bench',0,-.3,5.75,2.7,.96,'metal')
  box('Spectrometer base',0,1.18,-.4,4.7,.27,1.5,'navy',.035)
  for x in [-1.75,-.45,.85,1.75]:
   box('Optical stage',x,1.40,-.4,.57,.21,.72,'steel',.018)
   pipe('Optical mount',(x,1.47,-.4),(x,1.96,-.4),.06,'metal')
   ring('Optical aperture',x,1.97,-.4,.21,.045,'amber' if x<0 else 'teal',True,20)
  cylinder('Source enclosure',-1.75,1.96,-.4,.25,.65,'white',16,rot=(0,pi/2,0))
  cylinder('Prism',0,1.82,-.4,.34,.31,'blue',3)
  box('Sensor enclosure',1.75,1.96,-.4,.44,.42,.48,'screen',.025)
  screen(1.75,1.46,.80,1.15,.57)
  sign('SPECTROMETER')
 elif i==1:
  cylinder('Orrery plinth',0,.19,-.15,2.25,.38,'navy',32)
  cylinder('Orrery table',0,.42,-.15,2.18,.12,'steel',32)
  for rr in [.62,1.14,1.67,2.04]:ring('Orbital reference ring',0,.55,-.15,rr,.029,'metal',False,32)
  pipe('Exhibit central staff',(0,.5,-.15),(0,1.40,-.15),.12,'metal')
  sphere('Planet exhibit central body',0,1.66,-.15,.71,.70,.71,'blue',2)
  for j,(rr,a,r) in enumerate([(1.14,.73,.24),(1.67,3.1,.32),(2.04,5.2,.19)]):
   x=rr*cos(a);z=-.15+rr*sin(a);pipe('Moon orbit support',(x,.5,z),(x,1.06+j*.12,z),.035,'metal',8)
   sphere('Exhibit moon',x,1.23+j*.12,z,r,r,r,'white' if j!=1 else 'amber',2)
  ring('Tilted planetary band',0,1.66,-.15,.96,.048,'teal',True,32)
  sign('PLANETS & MOONS',1.02)
 elif i==2:
  table('Microscopy workbench',0,-.15,5.7,2.65,.96,'white')
  for x in [-1.65,.0,1.65]:microscope(x,-.40)
  for x in [-1.65,0,1.65]:
   box('Specimen tray',x,1.10,.80,.78,.10,.49,'navy',.016)
   for dx in [-.22,0,.22]:box('Specimen slide',x+dx,1.18,.8,.14,.025,.29,'teal',.004)
  sign('MICROSCOPY')
 else:
  shelf(0,-1.35,5.75,1.0,2.65)
  for y in [.33,1.12,1.96]:
   for j in range(14):box('Reference volume',-2.4+j*.37,y+.17,-1.30,.24,.34,.50,['coral','blue','teal','white'][j%4],.012)
  bench(-1.25,.65,2.45,1.05)
  table('Reading display',1.75,.48,1.65,1.1,.88,'wood')
  screen(1.75,1.53,.39,1.2,.7)
  sign('READING DISPLAY',1.25)
def promenade(i):
 if i==0:
  # Faceted sweeping bench, long clear path outside its footprint.
  for j in range(5):
   x=(j-2)*1.06;z=-1.1+.11*(j-2)**2;angle=-.12*(j-2)
   box('Panorama seat base',x,.31,z,1.08,.62,.98,'navy',.035,angle)
   box('Panorama cushion',x,.69,z,1.04,.16,.94,'fabric',.04,angle)
   box('Panorama back',x,1.02,z-.42,1.02,.55,.16,'fabric',.035,angle)
  for x in [-2.56,2.56]:pot(x,.55,.12,.26)
  cylinder('Side table stem',0,.3,1.02,.15,.58,'metal')
  cylinder('Side table',0,.67,1.02,.61,.14,'wood',20)
  sign('PANORAMIC SEAT',1.14)
 elif i==1:
  cylinder('Tea table pedestal',0,.44,-.3,.42,.87,'navy',20)
  cylinder('Tea table top',0,.93,-.3,1.48,.15,'wood',32)
  for a in [0,pi/2,pi,3*pi/2]:
   x=2.12*cos(a);z=-.30+1.78*sin(a)
   cylinder('Tea stool base',x,.24,z,.34,.48,'navy',16)
   cylinder('Tea stool cushion',x,.56,z,.39,.15,'fabric',16)
  sphere('Teapot body',0,1.24,-.3,.34,.24,.31,'white',2)
  cylinder('Teapot lid',0,1.49,-.3,.20,.055,'metal',16)
  pipe('Teapot spout',(.30,1.23,-.30),(.62,1.42,-.30),.07,'white',12)
  ring('Teapot handle',-.31,1.26,-.30,.17,.045,'white',True,20)
  for x,z in [(-.8,-.2),(.8,-.2),(0,-1.0),(0,.42)]:
   cylinder('Tea cup',x,1.10,z,.12,.20,'white',16)
   cylinder('Tea saucer',x,1.017,z,.20,.025,'metal',20)
  sign('COMMUNAL TEA',1.25)
 elif i==2:
  box('Exercise treadmill skid',-1.55,.20,-.2,2.55,.40,3.3,'navy',.04)
  box('Treadmill running belt',-1.55,.43,-.40,2.12,.09,2.62,'screen',.025)
  for x in [-2.65,-.45]:pipe('Treadmill handles',(x,.25,-1.45),(x,1.35,-1.3),.08,'metal')
  pipe('Treadmill hand bar',(-2.65,1.35,-1.3),(-.45,1.35,-1.3),.085,'metal')
  screen(-1.55,1.50,-1.34,.8,.38)
  box('Exercise mat',1.56,.04,-.1,2.5,.07,2.9,'fabric',.018)
  for x in [.65,2.35]:
   for z in [-1.2,1.0]:
    pipe('Hand weight grip',(x-.18,.22,z),(x+.18,.22,z),.055,'metal',10)
    for dx in [-.24,.24]:cylinder('Hand weight plate',x+dx,.22,z,.18,.13,'navy',12,rot=(0,pi/2,0))
  sign('EXERCISE STATION',1.12)
 else:
  bench(-1.25,-.75,2.7,1.10);bench(-1.25,.62,2.7,1.10)
  shelf(1.75,-.95,2.15,1.22,2.55)
  for y in [.33,1.10,1.82]:
   for j in range(6):box('Reading books',.93+j*.32,y+.18,-.93,.22,.36,.55,['coral','teal','white','blue'][j%4],.01)
  cylinder('Reading lamp base',2.42,.08,1.05,.34,.16,'navy')
  pipe('Reading light pole',(2.42,.14,1.05),(2.42,2.05,1.05),.055,'metal')
  cylinder('Reading lamp shade',2.42,2.16,1.05,.34,.34,'amber',16,.19)
  table('Book table',-.35,1.52,1.2,.85,.65,'wood')
  for y,w in [(.76,.61),(.82,.52),(.88,.44)]:box('Books on table',-.35,y,1.52,w,.05,.40,'blue' if y>.8 else 'coral',.01)
  sign('QUIET READING',1.32)
PROPS={'orchard':orchard,'fabrication':fabrication,'resource-loop':resource,'science-gallery':science,'promenade':promenade}
def check_fixture_bounds():
 deps=bpy.context.evaluated_depsgraph_get()
 for idx,(cx,cz) in enumerate(CENTERS):
  g=bpy.data.objects[f'Fixture_{idx+1:02d}'];lo=[float('inf')]*3;hi=[-float('inf')]*3
  for o in g.children:
   if o.type!='MESH':continue
   q=o.evaluated_get(deps)
   for corner in q.bound_box:
    v=q.matrix_world@Vector(corner);p=(v.x,v.z,-v.y)
    for k,n in enumerate(p):lo[k]=min(lo[k],n);hi[k]=max(hi[k],n)
  if not (lo[0]>=cx-3.2-1e-5 and hi[0]<=cx+3.2+1e-5 and lo[2]>=cz-2.5-1e-5 and hi[2]<=cz+2.5+1e-5 and lo[1]>=-.001):
   raise RuntimeError(f'{module_id} fixture {idx+1} exceeds collision proxy: {lo} {hi}')
  g['actual_bounds_min']=lo;g['actual_bounds_max']=hi
  print('FIXTURE_BOUNDS',module_id,idx+1,[round(v,4) for v in lo],[round(v,4) for v in hi],flush=True)
def generate(room):
 global mats,origin,group,root,module_id,serial
 clear();serial=0;module_id=room;origin=(0,0);mats={k:material(k) for k in PALETTE};root=empty('Module_'+room)
 root['floor_width_m']=32.;root['floor_depth_m']=28.;root['deck']=ROOMS[room][1];root['source_generator']='scripts/create_expansion.py';root['blender_version']='4.3.2';root['scope']='original fictional Observatory expansion'
 title,deck,labels=ROOMS[room];shell(title,deck)
 for i in range(4):begin_zone(i);PROPS[room](i)
 origin=(0,0);group=empty('POI_anchors',root)
 for i,(x,z) in enumerate(ANCHORS,1):
  a=empty(f'Anchor_POI_{i}',group,world(x,0,z));a['title']=labels[i-1];a['station_id']=STATION_IDS[room][i-1];a['module_id']=room;a['reach_origin']='standing player floor anchor'
 bpy.context.view_layer.update();check_fixture_bounds()
 bpy.context.preferences.filepaths.save_version=0;OUT.mkdir(parents=True,exist_ok=True)
 bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(room+'.blend')),compress=True)
 print('SOURCE_SAVED',room,len([o for o in bpy.context.scene.objects if o.type=='MESH']),flush=True)
def export(path):
 # Each cold export is from the unmodified editable source. Batch all
 # original meshes by exact material; retain named root and POI markers.
 source=bpy.context.scene;roots=[o for o in source.objects if o.type=='EMPTY' and o.name.startswith('Module_')]
 if len(roots)!=1:raise RuntimeError('Expected one authored module root')
 r=roots[0];meshes=sorted([o for o in source.objects if o.type=='MESH'],key=lambda o:o.name)
 groups={}
 for o in meshes:
  if len(o.data.materials)!=1:raise RuntimeError('Exactly one material per authored mesh required')
  bpy.ops.object.select_all(action='DESELECT');o.select_set(True);bpy.context.view_layer.objects.active=o
  for mod in list(o.modifiers):bpy.ops.object.modifier_apply(modifier=mod.name)
  if o.data.uv_layers:o.data.uv_layers[0].name='UVMap'
  matrix=o.matrix_world.copy();o.parent=None;o.matrix_world=matrix
  bpy.ops.object.transform_apply(location=True,rotation=True,scale=True)
  groups.setdefault(o.data.materials[0].name,[]).append(o)
 for key,objects in sorted(groups.items()):
  bpy.ops.object.select_all(action='DESELECT')
  for o in objects:o.select_set(True)
  bpy.context.view_layer.objects.active=objects[0]
  if len(objects)>1:bpy.ops.object.join()
  o=bpy.context.object;o.name='Static_'+key;o.parent=r
  for prop in list(o.keys()):del o[prop]
  o['material_batch']=key
 # Preserve only the room and its three explicit world-coordinate anchors as
 # exported empties. Source fixture/group hierarchy remains in the .blend.
 for o in list(source.objects):
  if o.type=='EMPTY' and o.name.startswith('Anchor_POI_'):
   matrix=o.matrix_world.copy();o.parent=r;o.matrix_world=matrix
 for o in list(source.objects):
  if o.type=='EMPTY' and o!=r and not o.name.startswith('Anchor_POI_'):bpy.data.objects.remove(o,do_unlink=True)
 bpy.context.view_layer.update()
 if len(groups)>15:raise RuntimeError('Material batch budget exceeded')
 bpy.ops.export_scene.gltf(filepath=str(Path(path).resolve()),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False,export_extras=True,export_animations=False)
 print('GLB_EXPORTED',r.name,len(groups),flush=True)
if __name__=='__main__':
 if tuple(bpy.app.version)!=(4,3,2):raise RuntimeError('Pinned Blender 4.3.2 required')
 args=sys.argv[sys.argv.index('--')+1:] if '--' in sys.argv else []
 if args==['--generate']:
  for room in ROOMS:generate(room)
 elif len(args)==2 and args[0]=='--generate-room' and args[1] in ROOMS:generate(args[1])
 elif len(args)==2 and args[0]=='--export':export(args[1])
 else:raise SystemExit('Use --generate, --generate-room ROOM or --export OUTPUT.glb')
