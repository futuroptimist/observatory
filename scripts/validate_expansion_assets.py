"""Read-only qualification of actual material-batched GLBs for the five original expansion rooms."""
import hashlib,json,math,struct,sys
from pathlib import Path
ROOT=Path(__file__).resolve().parents[1];DIR=ROOT/'assets'/'expansion'
ROOMS={
 'orchard':('A',('orchard-canopy','orchard-seed-bank','orchard-harvest')),
 'fabrication':('B',('fab-additive','fab-gantry','fab-sort')),
 'resource-loop':('B',('resource-water','resource-air','resource-sample')),
 'science-gallery':('A',('science-spectrum','science-moons','science-micro')),
 'promenade':('A',('promenade-window','promenade-tea','promenade-active')),
}
CENTERS=[(-6.5,-5.5),(6.5,-5.5),(-6.5,5.5),(6.5,5.5)]
ANCHORS=[(-6.5,0,-2),(6.5,0,-2),(-6.5,0,9)]
EPS=2e-4
# Exact public-source edition preserves the reviewed v33 observatory and crab assets.
ORIGINAL={
 'observatory.blend':'c1e12364fdb8a95da8f318dd24554355f2b9d3c5c6454c6eb5351752f9cefc35',
 'observatory.glb':'3eec48f9543b3d3a0e980bf0d4c64992d345efe08ec6d9306995929cc19f872f',
 'crab.blend':'930334553b2c52c6a71407dc1e592f59b8da86d8016bab199df8a1fd47d843a4',
 'crab.glb':'ab8b6c95936b02c8686886b25a9e2f059e061512ce115d4a6991d04041224731',
}
def sha(path):return hashlib.sha256(path.read_bytes()).hexdigest()
def require(ok,why):
 if not ok:raise ValueError(why)
def read_glb(path):
 b=path.read_bytes();magic,ver,sz=struct.unpack_from('<III',b);require(magic==0x46546c67 and ver==2 and sz==len(b),'GLB header')
 n,kind=struct.unpack_from('<II',b,12);require(kind==0x4e4f534a,'JSON header');j=json.loads(b[20:20+n])
 n2,kind2=struct.unpack_from('<II',b,20+n);require(kind2==0x004e4942 and 28+n+n2==len(b),'BIN header')
 return j,b[28+n:]
def access(j,b,index):
 a=j['accessors'][index];v=j['bufferViews'][a['bufferView']];component=a['componentType'];arity={'VEC2':2,'VEC3':3,'SCALAR':1}[a['type']]
 typ={5126:'f',5125:'I',5123:'H',5121:'B'}[component];fmt='<'+typ*arity;size=struct.calcsize(fmt)
 offset=v.get('byteOffset',0)+a.get('byteOffset',0);stride=v.get('byteStride',size);count=a['count']
 require(count>0 and stride>=size and offset+(count-1)*stride+size<=len(b),'accessor bounds')
 return [struct.unpack_from(fmt,b,offset+i*stride) for i in range(count)]
def in_box(x,z,cx,cz):return abs(x-cx)<=3.2+EPS and abs(z-cz)<=2.5+EPS
def validate(room):
 path=DIR/(room+'.glb');source=DIR/(room+'.blend');require(source.is_file(),room+' source missing')
 j,b=read_glb(path)
 require(len(j.get('buffers',[]))==1 and not j['buffers'][0].get('uri'),'embedded buffer only')
 require(not j.get('images') and not j.get('textures') and not j.get('animations') and not j.get('cameras'),'no external textures/animations/cameras')
 require(not j.get('extensions',{}).get('KHR_lights_punctual'),'no authored lights')
 roots=j['scenes'][j.get('scene',0)]['nodes'];require(len(roots)==1,'single room root');root=j['nodes'][roots[0]]
 require(root['name']=='Module_'+room and not any(k in root for k in ('matrix','translation','rotation','scale')),'exact root')
 require(root['extras']['deck']==ROOMS[room][0] and root['extras']['floor_width_m']==32 and root['extras']['floor_depth_m']==28,'root metadata')
 children=[j['nodes'][i] for i in root['children']];nodes={n['name']:n for n in children};require(len(nodes)==len(children),'unique nodes')
 for i,(p,id) in enumerate(zip(ANCHORS,ROOMS[room][1]),1):
  n=nodes[f'Anchor_POI_{i}'];require(tuple(n['translation'])==p and n['extras']['station_id']==id and n['extras']['module_id']==room and 'mesh' not in n,'exact station anchor')
 meshes=[n for n in children if 'mesh' in n];require(1<=len(meshes)<=15 and len(meshes)==len(j['materials'])==len(j['meshes']),'one material batch per mesh, ≤15')
 require(len(children)==len(meshes)+3,'only room mesh batches and anchors')
 bounds=[math.inf]*3,[float('-inf')]*3;floorbounds=[math.inf,math.inf],[-math.inf,-math.inf];floorarea=0.;triangles=0;fixture_triangles=[0]*4
 for node in meshes:
  require(node['name'].startswith('Static_') and not any(k in node for k in ('matrix','translation','rotation','scale')),'exact batched world-local vertices')
  m=j['meshes'][node['mesh']];require(len(m['primitives'])==1,'one primitive per batch')
  q=m['primitives'][0];require(q.get('mode',4)==4 and 'POSITION' in q['attributes'] and 'TEXCOORD_0' in q['attributes'],'triangle positions and UV')
  require(j['materials'][q['material']]['name']==node['extras']['material_batch'],'original shared PBR material name')
  p=access(j,b,q['attributes']['POSITION']);ids=[v[0] for v in access(j,b,q['indices'])]
  require(len(ids)%3==0 and all(i<len(p) for i in ids),'triangle indices')
  for v in p:
   require(all(math.isfinite(n) for n in v),'finite position')
   for k,n in enumerate(v):bounds[0][k]=min(bounds[0][k],n);bounds[1][k]=max(bounds[1][k],n)
  triangles+=len(ids)//3
  for i in range(0,len(ids),3):
   a,c,d=(p[ids[i+j]] for j in range(3));xs=[a[0],c[0],d[0]];ys=[a[1],c[1],d[1]];zs=[a[2],c[2],d[2]]
   # Upward facing top triangles at y=0 only; excludes underside of furniture.
   cross_y=(c[2]-a[2])*(d[0]-a[0])-(c[0]-a[0])*(d[2]-a[2])
   if max(abs(y) for y in ys)<EPS and cross_y>EPS:
    floorarea+=cross_y/2
    floorbounds[0][0]=min(floorbounds[0][0],*xs);floorbounds[0][1]=min(floorbounds[0][1],*zs)
    floorbounds[1][0]=max(floorbounds[1][0],*xs);floorbounds[1][1]=max(floorbounds[1][1],*zs)
   # Every above-floor triangle intersecting the legal walkable rectangle
   # belongs wholly to one of the four fixture AABBs; no intervening solid
   # furniture, obstacle in a portal aisle or changed transforms from batching.
   if max(ys)<=.035 or max(xs)<-14.4 or min(xs)>14.4 or max(zs)<-12 or min(zs)>12:continue
   hits=[k for k,(cx,cz) in enumerate(CENTERS) if all(in_box(x,z,cx,cz) for x,z in zip(xs,zs))]
   require(len(hits)==1,room+' unexpected solid geometry outside collision proxy: '+str([a,c,d]))
   fixture_triangles[hits[0]]+=1
 require(triangles<=30000,'bounded room triangles')
 require(abs(floorarea-896)<.02 and all(abs(x-y)<EPS for x,y in zip(floorbounds[0]+floorbounds[1],[-16,-14,16,14])),room+' floor top union '+str((floorarea,floorbounds)))
 require(abs(bounds[0][0]+16)<EPS and abs(bounds[1][0]-16)<EPS and abs(bounds[0][2]+14)<EPS and abs(bounds[1][2]-14)<EPS and abs(bounds[0][1]+.3)<EPS and bounds[1][1]<4.5,'module outer dimensions')
 require(all(n>=100 for n in fixture_triangles),'meaningful geometry at every distinct fixture')
 return {'id':room,'source_sha256':sha(source),'glb_sha256':sha(path),'source_bytes':source.stat().st_size,'glb_bytes':path.stat().st_size,'mesh_batches':len(meshes),'materials':len(j['materials']),'triangles':triangles,'bounds':[list(x) for x in bounds],'floor_top_area_m2':floorarea,'fixture_triangles':fixture_triangles,'anchors':dict(zip(ROOMS[room][1],ANCHORS))}
def main():
 for f,d in ORIGINAL.items():require(sha(ROOT/'assets'/f)==d,'qualified public source asset changed '+f)
 rows=[validate(room) for room in ROOMS];require(len(set(r['glb_sha256'] for r in rows))==5,'distinct room meshes')
 receipt={'blender':'4.3.2','qualified_original_assets_unchanged':True,'rooms':rows,'total_glb_bytes':sum(r['glb_bytes'] for r in rows),'total_triangles':sum(r['triangles'] for r in rows)}
 print(json.dumps(receipt,indent=2))
 if len(sys.argv)==2:Path(sys.argv[1]).write_text(json.dumps(receipt,indent=2)+'\n')
if __name__=='__main__':main()
