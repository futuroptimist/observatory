"""Original Kepler observatory and crab: Blender 4.3 scene sources, export to glTF."""
import bpy, math, sys
from mathutils import Vector
from pathlib import Path
from math import pi, sin, cos
OUT=Path(__file__).resolve().parents[1]/'assets'
OUT.mkdir(exist_ok=True)

def clear():
    bpy.ops.object.select_all(action='SELECT'); bpy.ops.object.delete(use_global=False)
    for m in list(bpy.data.materials): bpy.data.materials.remove(m)

def material(name,color,metal=0,rough=.5,glow=0,alpha=1):
    m=bpy.data.materials.new(name); m.use_nodes=True
    p=m.node_tree.nodes.get('Principled BSDF')
    p.inputs['Base Color'].default_value=(*color,alpha)
    p.inputs['Metallic'].default_value=metal; p.inputs['Roughness'].default_value=rough
    if glow: p.inputs['Emission Color'].default_value=(*color,1); p.inputs['Emission Strength'].default_value=glow
    p.inputs['Alpha'].default_value=alpha
    m.diffuse_color=(*color,alpha)
    if alpha<1: m.surface_render_method='DITHERED'
    return m

def finish(o,name,mat):
    o.name=name
    if mat: o.data.materials.append(mat)
    return o

def box(name,loc,dims,mat,rot=0,bev=.045):
    bpy.ops.mesh.primitive_cube_add(size=1,location=loc,rotation=(0,0,rot))
    o=bpy.context.object; o.dimensions=dims
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    if bev:
        mod=o.modifiers.new('Chamfered corners','BEVEL'); mod.width=min(bev,min(dims)/4); mod.segments=1
        norm=o.modifiers.new('Weighted normals','WEIGHTED_NORMAL')
    return finish(o,name,mat)

def cyl(name,loc,r,depth,mat,verts=24,rot=(0,0,0)):
    bpy.ops.mesh.primitive_cylinder_add(vertices=verts,radius=r,depth=depth,location=loc,rotation=rot)
    return finish(bpy.context.object,name,mat)

def ball(name,loc,size,mat,sub=2):
    bpy.ops.mesh.primitive_ico_sphere_add(subdivisions=sub,radius=1,location=loc)
    o=bpy.context.object;o.scale=size
    bpy.ops.object.transform_apply(location=False,rotation=False,scale=True)
    return finish(o,name,mat)

def torus(name,loc,major,minor,mat,rot=(0,0,0),segments=48):
    bpy.ops.mesh.primitive_torus_add(major_segments=segments,minor_segments=6,location=loc,major_radius=major,minor_radius=minor,rotation=rot)
    return finish(bpy.context.object,name,mat)

def beam(name,a,b,r,mat,verts=8):
    a,b=Vector(a),Vector(b); delta=b-a
    o=cyl(name,(a+b)/2,r,delta.length,mat,verts)
    o.rotation_euler=delta.to_track_quat('Z','Y').to_euler()
    return o

def label(name,body,loc,size,mat,rot=(0,0,0),align='CENTER'):
    bpy.ops.object.text_add(location=loc,rotation=rot)
    o=bpy.context.object; o.data.body=body; o.data.size=size; o.data.align_x=align; o.data.extrude=.001
    o.data.materials.append(mat); o.name=name
    bpy.ops.object.convert(target='MESH'); return bpy.context.object

def render_export(name):
    bpy.ops.wm.save_as_mainfile(filepath=str(OUT/(name+'.blend')))
    # Preserve editable individual objects in the .blend, but batch static meshes
    # by material for mobile-friendly browser rendering.
    if name == 'observatory':
        groups={}
        for o in list(bpy.context.scene.objects):
            if o.type!='MESH' or len(o.data.materials)!=1: continue
            bpy.context.view_layer.objects.active=o
            for mod in list(o.modifiers):
                bpy.ops.object.modifier_apply(modifier=mod.name)
            groups.setdefault(o.data.materials[0].name,[]).append(o)
        for mat_name, objs in groups.items():
            bpy.ops.object.select_all(action='DESELECT')
            for o in objs:o.select_set(True)
            bpy.context.view_layer.objects.active=objs[0]
            if len(objs)>1:bpy.ops.object.join()
            bpy.context.object.name='Static_'+mat_name
    bpy.ops.export_scene.gltf(filepath=str(OUT/(name+'.glb')),export_format='GLB',export_apply=True,export_cameras=False,export_lights=False)

clear()
navy=material('Deep navy powdercoat',(.045,.085,.13),.7,.53)
midnight=material('Night cerulean tiles',(.085,.155,.22),.32,.68)
slate=material('Steel blue enamel',(.18,.29,.35),.55,.5)
silver=material('Brushed nickel',(.46,.57,.64),.65,.32)
offwhite=material('Porcelain shell',(.8,.88,.91),.18,.45)
teal=material('Mint status light',(.12,.82,.69),.16,.32,1.8)
blue=material('Blue accent',(.13,.35,.8),.32,.25,1)
amber=material('Amber guidance',(.99,.52,.17),.12,.55,1.4)
red=material('Cinnabar accent',(.8,.17,.11),.1,.5)
wood=material('Warm honey oak',(.52,.29,.14),.01,.7)
carpet=material('Indigo textile',(.085,.23,.27),0,.95)
screen=material('Instrument display',(.006,.036,.044),.5,.18)
glass=material('Subtle azure glazing',(.32,.59,.77),.18,.14,0,.12)
leaf=material('Succulent leaves',(.19,.47,.30),0,.9)
paper=material('Porcelain note cards',(.91,.87,.72),0,.85)
paperblue=material('Blue note cards',(.3,.62,.76),0,.85)
paperorange=material('Orange note cards',(.95,.57,.22),0,.8)
# low-profile structural decks
cyl('Structural lower hull',(0,0,-.66),10.1,.8,navy,64)
cyl('Deck fascia',(0,0,-.25),10.25,.21,slate,64)
cyl('Main circular deck',(0,0,-.10),10.05,.2,midnight,64)
torus('Luminous lower safety rim',(0,0,-.36),10.13,.06,teal,segments=96)
torus('Navigation floor ring',(0,0,.02),7.75,.024,silver,segments=64)
# Keep original illuminated safety rim except true pressure-hatch openings.
# Portal coordinates are authored in Three x,z, so Blender azimuth uses -z.
portal_angles=[math.atan2(-5.5,5.9)]
verts=[];faces=[];segments=128;minor_segments=6;major=9.64;minor=.035
for i in range(segments):
    a=2*pi*i/segments;b=2*pi*(i+1)/segments;mid=(a+b)/2
    if any(abs(math.atan2(sin(mid-p),cos(mid-p)))<math.asin(2.8/major)+pi/segments for p in portal_angles):continue
    start=len(verts)
    for angle in [a,b]:
        for j in range(minor_segments):
            t=2*pi*j/minor_segments;r=major+minor*cos(t);verts.append((r*cos(angle),r*sin(angle),.025+minor*sin(t)))
    for j in range(minor_segments):faces.append((start+j,start+(j+1)%minor_segments,start+minor_segments+(j+1)%minor_segments,start+minor_segments+j))
mesh=bpy.data.meshes.new('Outer safety rim with actual hatch gaps');mesh.from_pydata(verts,[],faces);mesh.update()
obj=bpy.data.objects.new('Outer safety rim',mesh);bpy.context.collection.objects.link(obj);obj.data.materials.append(amber)
# alternate structural floor seams, subtle
for j in range(24):
    a=2*pi*j/24
    beam('Radiating deck seam',(3.5*cos(a),3.5*sin(a),.005),(9.4*cos(a),9.4*sin(a),.005),.018,navy,4)
    cyl('Edge bolt',(9.48*cos(a),9.48*sin(a),.014),.06,.03,silver,8)
    if j%2==0: box('Floor runway marker',(8.9*cos(a),8.9*sin(a),.018),(.13,.38,.03),teal,a-pi/2,0)
# central compass and docking ring
cyl('Central walkable mosaic',(0,0,.015),2.75,.035,slate,48)
cyl('Central inset',(0,0,.04),2.45,.02,navy,48)
torus('Central circular guide',(0,0,.055),2.24,.035,teal,segments=64)
for j in range(12):
    a=j*pi/6
    box('Compass tick',(2.1*cos(a),2.1*sin(a),.059),(.12,.055,.025),offwhite,a,0)
label('Compass name','KEPLER',(0,.18,.075),.42,offwhite)
label('Compass mark','NIGHT SHIFT',(0,-.38,.075),.19,teal)
# window cutaway north half, camera can see all room from open south.
# Columns, clear panels and high segmented rail, no opaque roof over room.
for i in range(9):
    a=(.10+i*(pi-.20)/8)
    x,y=9.17*cos(a),9.17*sin(a)
    box('Observation window mullion',(x,y,1.95),(.22,.29,3.9),navy,a)
    box('Mullion collar',(x,y,.22),(.39,.38,.43),silver,a)
    box('Mullion LED cap',(x,y,3.78),(.26,.3,.09),teal,a)
    if i<8:
        b=.10+(i+1)*(pi-.20)/8
        x2,y2=9.17*cos(b),9.17*sin(b)
        mid=((x+x2)/2,(y+y2)/2); ang=math.atan2(y2-y,x2-x)
        d=math.hypot(x2-x,y2-y)
        box('North wall base',(*mid,.31),(d+.10,.32,.62),navy,ang)
        box('Glazed viewing bay',(*mid,1.98),(d-.24,.055,2.65),glass,ang,.008)
        box('Window upper crown',(*mid,3.68),(d+.10,.30,.22),slate,ang)
        box('Window sill',(*mid,.72),(d-.12,.42,.14),silver,ang) # true break at mullions; adjacent sill tops cannot overlap
        box('High window light',(*mid,3.57),(d-.2,.23,.045),teal,ang)
# short guardrails on outer south left/right with gap, no blocked sight.
for a in [pi*1.10,pi*1.27,pi*1.56,pi*1.90]:
    # Two original perimeter posts at 1.44π and 1.73π crossed the
    # engineering and habitat pressure-hatch corridors; leave actual openings.
    x,y=9.42*cos(a),9.42*sin(a)
    cyl('Deck perimeter post',(x,y,.33),.10,.66,slate,12)
    ball('Amber perimeter nav',(x,y,.68),(.10,.10,.08),amber,1)
# Telescope compound, north
tx,ty=-.65,5.55
cyl('Telescope circular equipment plinth',(tx,ty,.13),1.68,.26,navy,40)
torus('Telescope plinth cyan rim',(tx,ty,.265),1.52,.035,teal)
cyl('Telescope rotating base',(tx,ty,.4),.76,.31,slate)
cyl('Telescope pedestal',(tx,ty,1.05),.43,1.18,offwhite,12)
cyl('Altitude turret',(tx,ty,1.7),.63,.43,navy,16)
# pointing away and upward along +y
a=Vector((tx,ty-.83,1.48)); b=Vector((tx,ty+1.28,2.73))
beam('Telescope porcelain main optical tube',a,b,.47,offwhite,24)
axis=(b-a).normalized()
for name,p,r,d,mat in [
('Rear focuser',a-axis*.27,.27,.44,navy),('Rear eyepiece',a-axis*.5,.13,.20,amber),
('Tube mounting band',a+(b-a)*.43,.52,.17,navy),
('Optical aperture rim',b,.58,.32,navy),('Blue aperture lens',b+axis*.17,.45,.035,blue),
('Lens inner ring',b+axis*.2,.35,.08,slate)]:
    o=cyl(name,p,r,d,mat,24);o.rotation_euler=axis.to_track_quat('Z','Y').to_euler()
beam('Scope declination support',(tx-.55,ty,1.59),(tx+.55,ty,1.59),.13,slate)
# angled telemetry console beside telescope, clickable from front
cx,cy=2.2,5.25
box('Scope console base',(cx,cy,.40),(1.25,.8,.8),navy)
box('Scope console desk',(cx,cy,.85),(1.50,.97,.14),silver)
box('Scope HUD',(cx,cy+.18,1.1),(1.22,.15,.52),screen,0)
label('Scope telemetry text','NIGHT SKY',(cx,cy+.095,1.17),.13,teal,(pi/2,0,0))
for j in range(3): box('Scope toggle',(cx-.43+j*.36,cy-.21,.95),(.18,.15,.035),[teal,amber,blue][j])
# Engineering desk on right/east
dx,dy=5.8,1.0
box('Engineering deck inset',(dx,dy,.035),(3.7,3.25,.05),carpet,bev=.1)
for x in [dx-1.35,dx+1.35]:
    for y in [dy-.48,dy+.65]:
        box('Desk leg',(x,y,.50),(.17,.17,1),navy)
box('Walnut workbench',(dx,dy,1.04),(3.2,1.75,.21),wood,bev=.1)
box('Workbench underdrawer',(dx+1.06,dy-.01,.60),(.65,1.22,.75),slate)
for j in range(3):
    box('Drawer pull',(dx+1.06,dy-.64,.36+j*.24),(.28,.035,.042),silver,bev=.008)
# CI monitor (fictional), deliberately visible by camera from south
box('CI monitor base',(dx+.65,dy+.45,1.20),(.66,.51,.11),navy)
cyl('CI monitor arm',(dx+.65,dy+.56,1.51),.09,.52,silver,12)
box('CI monitor housing',(dx+.65,dy+.63,1.94),(1.56,.17,.93),navy,bev=.06)
box('CI monitor glass',(dx+.65,dy+.53,1.94),(1.40,.025,.76),screen,bev=.02)
label('CI title','CI CONTROL',(dx+.65,dy+.512,2.17),.13,offwhite,(pi/2,0,0))
label('CI status','GREEN-ISH',(dx+.65,dy+.512,1.92),.17,teal,(pi/2,0,0))
for j in range(5):
    box('Fictional CI job status',(dx+.23+j*.21,dy+.512,1.72),(.15,.022,.07),teal if j<4 else amber)
label('Fictional monitor note','SIMULATED',(dx+.65,dy+.51,1.61),.075,paper,(pi/2,0,0))
# keyboard and cards
box('Keyboard',(dx+.58,dy-.1,1.18),(.94,.27,.06),navy,bev=.017)
for i in range(10):
    for j in range(3): box('Keyboard key',(dx+.16+i*.08,dy-.18+j*.077,1.222),(.061,.055,.018),slate,bev=.004)
box('Notebook',(dx-1.0,dy-.36,1.18),(.50,.65,.055),paper,.11)
label('Notebook scribble','LOG',(dx-.99,dy-.40,1.213),.12,navy)
# Kanban panel with headings and colored cards; generic fictional
box('Kanban board stand',(dx-1.1,dy+.52,1.49),(.15,.16,.65),silver)
box('Kanban panel',(dx-.93,dy+.57,1.92),(1.43,.14,.80),slate)
box('Kanban panel backing',(dx-.93,dy+.484,1.92),(1.33,.021,.72),navy)
for j,h in enumerate(['TODO','DOING','DONE']):
    xx=dx-1.38+j*.45
    label('Kanban column '+h,h,(xx,dy+.467,2.18),.086,offwhite,(pi/2,0,0))
    for k in range(2 if j!=1 else 1):
        color=[paper,paperorange,teal][j]
        box('Fictional task note',(xx,dy+.466,2.01-k*.17),(.32,.03,.119),color,bev=.008)
        box('Tiny note mark',(xx,dy+.444,2.03-k*.17),(.20,.01,.015),navy,bev=0)
# operator stool
cyl('Engineer stool support',(dx,dy-1.70,.40),.09,.65,silver,12)
cyl('Engineer stool base',(dx,dy-1.70,.11),.42,.10,navy,16)
cyl('Engineer stool seat',(dx,dy-1.70,.77),.46,.20,carpet,16)
# lounge on west, cozy lamp and plants
lx,ly=-5.8,1.25
box('Lounge rug',(lx,ly,.035),(3.25,3.4,.05),carpet,bev=.15)
box('Lounge bench base',(lx,ly+.73,.40),(2.8,.94,.42),navy)
box('Lounge bench seat',(lx,ly+.73,.75),(2.86,1.04,.28),slate,bev=.13)
box('Bench back cushion',(lx,ly+1.14,1.28),(2.86,.29,.82),carpet,bev=.13)
for i in range(3): box('Lounge pillow',(lx-1+i,ly+.77,1.05),(.61,.28,.55),[teal,amber,slate][i],.1,bev=.12)
cyl('Low lounge table',(lx+.1,ly-1.1,.47),.67,.14,wood,20)
cyl('Lounge table leg',(lx+.1,ly-1.1,.23),.15,.35,navy,12)
cyl('Tiny cocoa mug',(lx-.05,ly-1.1,.61),.16,.18,offwhite,14)
torus('Tiny mug handle',(lx+.13,ly-1.1,.62),.09,.025,offwhite,(pi/2,0,0),16)
label('Table coaster','BREAK',(lx+.34,ly-1.1,.56),.10,navy)
cyl('Floor lamp base',(lx-1.7,ly+.9,.08),.31,.14,navy)
cyl('Lamp stem',(lx-1.7,ly+.9,1.15),.06,2.2,silver,12)
bpy.ops.mesh.primitive_cone_add(vertices=20,radius1=.46,radius2=.24,depth=.4,location=(lx-1.7,ly+.9,2.2))
finish(bpy.context.object,'Warm lamp shade',amber)
# succulent planters
for x,y in [(-7.8,4.1),(7.1,4.6),(-6.2,-2.8),(6.7,-2.7)]:
    bpy.ops.mesh.primitive_cone_add(vertices=9,radius1=.24,radius2=.38,depth=.49,location=(x,y,.245))
    finish(bpy.context.object,'Terracotta planter',wood)
    cyl('Soil',(x,y,.48),.34,.05,navy,10)
    for i in range(6):
        a=i*pi/3
        o=ball('Low poly succulent leaf',(x+.19*cos(a),y+.19*sin(a),.70+.06*(i%2)),(.14,.14,.31),leaf,1)
        o.rotation_euler=(.55*cos(a),.55*sin(a),0)
# Tycho companion, playful little astronomical rover in lounge-front
px,py=-3.9,-3.2
cyl('Tycho docking pad',(px,py,.075),.79,.15,navy,24)
torus('Tycho docking glow',(px,py,.16),.68,.035,teal)
ball('Tycho rover body',(px,py,.49),(.43,.37,.42),offwhite)
ball('Tycho tinted face',(px,py-.28,.56),(.31,.13,.20),screen)
for xx in [-.10,.10]: ball('Tycho eye',(px+xx,py-.392,.59),(.055,.026,.055),teal,1)
for xx in [-.40,.40]: cyl('Tycho rover wheel',(px+xx,py,.34),.17,.13,navy,14,(0,pi/2,0))
beam('Tycho antenna',(px,py,.82),(px+.16,py,1.05),.025,silver)
ball('Tycho antenna light',(px+.16,py,1.06),(.065,.065,.065),amber,1)
label('Tycho dock label','TYCHO',(px,py-.65,.17),.13,offwhite)
# cargo/suit lockers on east far rail
for i in range(3):
    x=4.1+i*.76; y=6.65-i*.35
    box('Cargo locker',(x,y,.69),(.68,.73,1.38),slate,.15)
    box('Locker door pane',(x,y-.37,.77),(.5,.045,1.02),navy,.15)
    box('Locker handle',(x+.14,y-.4,.75),(.05,.045,.22),amber)
# Floor lettering on the open deck between compass and entry portal pads.
label('Docking label','ORBITAL OBSERVATORY',(2.65,-3.48,.024),.29,offwhite)
label('Welcome text','EXPLORE  /  OBSERVE  /  REST',(2.65,-3.93,.023),.16,teal)
render_export('observatory')
if '--observatory-only' in sys.argv:
    sys.exit(0)
# crab independent origin at floor level, front is +Y in Blender (maps to -Z)
clear()
shell=material('Kepler vermilion',(.90,.14,.11),.1,.43)
body=material('Kepler warm coral',(.95,.26,.12),.05,.48)
belly=material('Kepler buttercream',(.97,.73,.38),.05,.6)
dark=material('Eye black',(.015,.022,.028),0,.28)
white=material('Eye porcelain',(.98,.98,.92),0,.5)
mint=material('Space badge',(.12,.85,.68),.1,.3,1)
# body from back and front
ball('Crab_shell',(0,0,.42),(.72,.49,.36),shell,2)
ball('Crab_belly',(0,.12,.30),(.62,.39,.22),belly,2)
ball('Crab_face',(0,.27,.40),(.49,.26,.24),body,2)
for sign,side in [(-1,'L'),(1,'R')]:
    x=.26*sign
    beam('Crab_stalk_'+side,(x,.2,.55),(x,.30,.85),.085,shell)
    ball('Crab_eye_'+side,(x,.31,.88),(.15,.11,.14),white)
    ball('Crab_pupil_'+side,(x,.405,.90),(.065,.04,.085),dark)
    # limb group named; individual lower limbs orig around midpoint for local animation
    for i in range(3):
        y=.10-i*.23
        a=(.52*sign,y,.35); b=((.86+.025*i)*sign,y-.03,.21); c=((1.03+.03*i)*sign,y-.08,.07)
        beam('Crab_leg_%s_%d_upper'%(side,i),a,b,.075,shell,8)
        beam('Crab_leg_%s_%d_lower'%(side,i),b,c,.059,body,8)
        ball('Crab_foot_%s_%d'%(side,i),c,(.072,.072,.06),shell,1)
    beam('Crab_arm_'+side,(.49*sign,.22,.42),(.91*sign,.49,.47),.12,body)
    ball('Crab_claw_'+side,(1.04*sign,.60,.50),(.27,.28,.145),shell)
    for shift in [-.10,.10]:
        o=ball('Crab_claw%+d_%s'%(int(shift*100),side),(1.03*sign+shift,.78,.5),(.12,.16,.10),body,1)
        o.rotation_euler[2]=shift*2
# little mint tracking badge
ball('Kepler_badge',(0,-.14,.726),(.17,.20,.055),mint,2)
render_export('crab')
