import * as T from 'three';
import {BOARD_TV_LOCATION,BOARD_TV_RECESS} from './board-tv-state.js';
import {dockPocket,DOCK_SEAM_GAP} from './dock-pocket.js';
// Subtract an oriented convex prism from the actual room mesh triangles in
// room-local coordinates. All vertex attributes are interpolated; only
// triangles touching the physical docking pocket / shallow floor band change.
// This is genuine geometry surgery, not depth bias, render order, or hiding.
const EPS=1e-8;
function planes(p){return [
 v=>DOCK_SEAM_GAP+((v.x-p.x)*p.ux+(v.z-p.z)*p.uz),
 v=>p.depth-((v.x-p.x)*p.ux+(v.z-p.z)*p.uz),
 v=>p.width-((v.x-p.x)*p.rx+(v.z-p.z)*p.rz),
 v=>p.width+((v.x-p.x)*p.rx+(v.z-p.z)*p.rz),
 v=>v.y+.45,v=>.10-v.y
];}
function lerp(a,b,t){return {p:a.p.clone().lerp(b.p,t),data:a.data.map((v,i)=>v.map((x,j)=>x+(b.data[i][j]-x)*t))};}
function split(poly,plane){
 const inside=[],outside=[];
 for(let i=0;i<poly.length;i++){const a=poly[i],b=poly[(i+1)%poly.length],fa=plane(a.p),fb=plane(b.p);
  if(fa>=-EPS)inside.push(a);else outside.push(a);
  if((fa>EPS&&fb< -EPS)||(fa< -EPS&&fb>EPS)){const c=lerp(a,b,fa/(fa-fb));inside.push(c);outside.push(c);}
  else if(Math.abs(fa)<=EPS&&fb< -EPS)outside.push(a);
  else if(fa< -EPS&&Math.abs(fb)<=EPS){inside.push(b);outside.push(b);}
 }
 return {inside,outside};
}
function subtract(poly,fs){
 if(fs.some(f=>poly.every(a=>f(a.p)<-EPS)))return [poly];
 let inside=poly;const out=[];
 for(const f of fs){if(inside.length<3)break;const s=split(inside,f);if(s.outside.length>=3)out.push(s.outside);inside=s.inside;}
 return out;
}
function trimGeometry(geo,transform,fs){
 const names=Object.keys(geo.attributes),attrs=names.map(n=>geo.getAttribute(n));const posIndex=names.indexOf('position'),idx=geo.index;
 if(posIndex<0)throw Error('Dock trim requires positions');
 const count=idx?idx.count:attrs[posIndex].count,arrays=attrs.map(()=>[]),positions=attrs[posIndex],vertex=id=>{
  const data=attrs.map(a=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(id,j)));return {p:new T.Vector3().fromBufferAttribute(positions,id).applyMatrix4(transform),data};
 };
 let changed=false;
 for(let i=0;i<count;i+=3){
  const t=[vertex(idx?idx.getX(i):i),vertex(idx?idx.getX(i+1):i+1),vertex(idx?idx.getX(i+2):i+2)];
  let polys=[t];for(const f of fs)polys=polys.flatMap(poly=>subtract(poly,f));
  if(polys.length!==1||polys[0]!==t)changed=true;
  for(const poly of polys)for(let j=1;j<poly.length-1;j++){
   const a=poly[0],b=poly[j],c=poly[j+1];if(new T.Vector3().subVectors(b.p,a.p).cross(new T.Vector3().subVectors(c.p,a.p)).lengthSq()<1e-17)continue;
   for(const v of [a,b,c])for(let k=0;k<attrs.length;k++)arrays[k].push(...v.data[k]);
  }
 }
 if(!changed)return null;
 const out=new T.BufferGeometry();for(let n=0;n<attrs.length;n++){const a=attrs[n],data=arrays[n];if(names[n]==='normal')for(let j=0;j<data.length;j+=3){const l=Math.hypot(data[j],data[j+1],data[j+2]);if(l){data[j]/=l;data[j+1]/=l;data[j+2]/=l;}}
  out.setAttribute(names[n],new T.Float32BufferAttribute(data,a.itemSize));}
 out.computeBoundingBox();out.computeBoundingSphere();return out;
}
// A clipped polygon may meet an untouched triangle at a T-junction. At
// Float32 deck coordinates the intermediate vertex can sit a sub-micrometre
// off the edge, creating a tiny genuine same-facing overlap. Weld the
// physical edge topology by splitting that triangle at the exact shared
// vertex, rather than tolerating the overlap or biasing its depth.
function weldFloorEdges(geo,transform){
 const names=Object.keys(geo.attributes),attrs=names.map(n=>geo.getAttribute(n)),pos=geo.attributes.position,count=pos.count,pi=names.indexOf('position');
 const data=id=>attrs.map(a=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(id,j)));
 const points=Array.from({length:count},(_,i)=>new T.Vector3().fromBufferAttribute(pos,i).applyMatrix4(transform));
 const uniques=new Map();for(let i=0;i<count;i++)if(Math.abs(points[i].y)<.000001)uniques.set([points[i].x,points[i].y,points[i].z].join(','),i);
 const candidates=[...uniques.values()],out=attrs.map(()=>[]),append=v=>v.forEach((a,i)=>out[i].push(...a));let changed=false;
 for(let i=0;i<count;i+=3){const ids=[i,i+1,i+2],poly=[];let splitEdge=false;
  if(ids.every(j=>Math.abs(points[j].y)<.000001)){
   for(let k=0;k<3;k++){const a=ids[k],b=ids[(k+1)%3],pa=points[a],pb=points[b],delta=pb.clone().sub(pa),len=delta.lengthSq(),hits=[];const va=data(a),vb=data(b);poly.push(va);
    if(len<1e-14)continue;
    for(const j of candidates){if(j===a||j===b)continue;const pj=points[j],t=pj.clone().sub(pa).dot(delta)/len;if(t<=.000001||t>=.999999)continue;
     if(pa.clone().addScaledVector(delta,t).distanceTo(pj)>0.000002)continue;
     hits.push({j,t});}
    hits.sort((a,b)=>a.t-b.t);let last=-Infinity;
    for(const {j,t} of hits){if(t-last<1e-7)continue;last=t;const v=va.map((a,k)=>a.map((x,z)=>x+(vb[k][z]-x)*t));v[pi]=data(j)[pi];poly.push(v);splitEdge=true;}
   }
  }
  if(!splitEdge){for(const id of ids)append(data(id));continue;}
  changed=true;const corners=ids.map(data),centroid=corners[0].map((x,k)=>x.map((_,j)=>(corners[0][k][j]+corners[1][k][j]+corners[2][k][j])/3));
  for(let j=0;j<poly.length;j++){append(centroid);append(poly[j]);append(poly[(j+1)%poly.length]);}
 }
 if(!changed)return geo;const next=new T.BufferGeometry();for(let k=0;k<attrs.length;k++)next.setAttribute(names[k],new T.Float32BufferAttribute(out[k],attrs[k].itemSize));next.computeBoundingBox();next.computeBoundingSphere();geo.dispose();return next;
}
// Resolve actual nominally coplanar rendered duplicate polygons across static
// authored rooms. The first physical surface owns its overlap and a later
// coincident face loses only that polygonal portion. Upward floor surfaces
// own the walkable deck. Opposed one-sided faces cannot compete and are left
// intact; opposed opaque double-sided faces can, and are physically unioned.
// Different depth planes, alpha, and moving geometry are never modified.
// This edits geometry, not depth bias or a report suppression; the strict
// audit still examines every resulting triangle.
const NOMINAL_PLANE=.0000008;
const triangleArea=poly=>{let sum=0;for(let i=1;i<poly.length-1;i++)sum+=poly[i].p.clone().sub(poly[0].p).cross(poly[i+1].p.clone().sub(poly[0].p)).length()/2;return sum;};
function triangleBounds(a){return new T.Box3().setFromPoints(a.map(x=>x.p));}
function planarOwnerPlanes(t,n){return t.map((a,i)=>{const edge=t[(i+1)%3].p.clone().sub(a.p),inward=n.clone().cross(edge).normalize();return p=>inward.dot(p.clone().sub(a.p));});}
function actualOverlap(poly,fs){let rem=poly;for(const f of fs){rem=split(rem,f).inside;if(rem.length<3)return false;}return triangleArea(rem)>1e-12;}
export function mergeRoomCoplanarSurfaces(model,{disposeOriginal=true}={}){
 model.updateMatrixWorld(true);const inverse=model.matrixWorld.clone().invert(),groups=new Map(),records=[],round=x=>Math.round(x*1e5),all=[];
 model.traverse(o=>{
  if(!o.isMesh||!o.geometry?.attributes?.position||Array.isArray(o.material)||o.material.transparent||o.material.depthWrite===false||![T.FrontSide,T.DoubleSide].includes(o.material.side))return;
  const geo=o.geometry,names=Object.keys(geo.attributes),attrs=names.map(n=>geo.getAttribute(n)),pi=names.indexOf('position'),transform=inverse.clone().multiply(o.matrixWorld),pos=attrs[pi],idx=geo.index,count=idx?.count??pos.count;
  const rec={o,geo,names,attrs,transform,triangles:[],changed:false};records.push(rec);
  const created=new Map(),vertex=id=>{if(created.has(id))return created.get(id);const a={p:new T.Vector3().fromBufferAttribute(pos,id).applyMatrix4(transform),data:attrs.map(a=>Array.from({length:a.itemSize},(_,j)=>a.getComponent(id,j)))};created.set(id,a);return a;};
  for(let i=0;i<count;i+=3){
   const t=[vertex(idx?idx.getX(i):i),vertex(idx?idx.getX(i+1):i+1),vertex(idx?idx.getX(i+2):i+2)],n=t[1].p.clone().sub(t[0].p).cross(t[2].p.clone().sub(t[0].p));
   const area=n.length()/2,tri={pieces:[t],t,rec};rec.triangles.push(tri);if(area<1e-12)continue;n.normalize();
   const offset=n.dot(t[0].p),sign=Math.abs(n.x)>1e-7?Math.sign(n.x):Math.abs(n.y)>1e-7?Math.sign(n.y):Math.sign(n.z),key=[round(n.x*sign),round(n.y*sign),round(n.z*sign),round(offset*sign)].join(','),box=triangleBounds(t).expandByScalar(NOMINAL_PLANE);
   // Exact upward deck tops own their floor plane, rather than subtracting
   // holes under furniture whose double-sided bottom shares that boundary.
   all.push({...tri,n,offset,key,box,double:o.material.side===T.DoubleSide,priority:n.y>.999999&&Math.abs(offset)<NOMINAL_PLANE?0:1,tri});
  }
 });
 // Preserve both renderable sides when a double-sided authored surface
 // meets a one-sided duplicate; then prefer the actual upward floor.
 all.sort((a,b)=>Number(b.double)-Number(a.double)||a.priority-b.priority);
 for(const a of all){const {tri,t,n,offset,key,box,rec}=a;let previous=groups.get(key);if(!previous)groups.set(key,previous=[]);
  for(const other of previous){
   const dot=n.dot(other.normal);
   if(!box.intersectsBox(other.box)||Math.abs(dot)<1-1e-12||dot<0&&!a.double&&!other.double||t.some(a=>Math.abs(other.normal.dot(a.p)-other.offset)>NOMINAL_PLANE)||other.t.some(a=>Math.abs(n.dot(a.p)-offset)>NOMINAL_PLANE))continue;
   const cut=[];for(const piece of tri.pieces){if(actualOverlap(piece,other.planes)){rec.changed=true;cut.push(...subtract(piece,other.planes));}else cut.push(piece);}tri.pieces=cut;if(!cut.length)break;
  }
  previous.push({t,normal:n,offset,box,planes:planarOwnerPlanes(t,n),double:a.double});
 }
 let changed=0;for(const rec of records){if(!rec.changed)continue;const {o,geo,names,attrs,transform}=rec,arrays=attrs.map(()=>[]);
  for(const {pieces}of rec.triangles)for(const poly of pieces)for(let k=1;k<poly.length-1;k++){const t=[poly[0],poly[k],poly[k+1]];if(triangleArea(t)<1e-12)continue;for(const v of t)for(let j=0;j<attrs.length;j++)arrays[j].push(...v.data[j]);}
  const g=new T.BufferGeometry();for(let j=0;j<attrs.length;j++)g.setAttribute(names[j],new T.Float32BufferAttribute(arrays[j],attrs[j].itemSize));g.computeBoundingBox();g.computeBoundingSphere();
  o.geometry=weldFloorEdges(g,transform);if(disposeOriginal)geo.dispose();changed++;
 }return changed;
}
function pocketLining(model,module,linerMaterial){
 const lining=new T.Group();lining.name='Actual recessed docking pocket edge faces';const points=[],uv=[];
 const material=linerMaterial??new T.MeshStandardMaterial({name:'Deep navy powdercoat',color:0x243e50,roughness:.76,metalness:.1,side:T.FrontSide});
 const round=module.bounds.kind==='circle',hx=round?10.05:module.kind==='expansion'?16:8,hz=round?10.05:module.kind==='expansion'?14:7,bottom=round?-.45:-.30;
 const vertex=(p,c,a,y)=>[p.x+c*p.rx+a*p.ux,y,p.z+c*p.rz+a*p.uz];
 const inside=point=>round?Math.hypot(point[0],point[2])<=hx:Math.abs(point[0])<=hx&&Math.abs(point[2])<=hz;
 const edge=(p,c)=>{let lo=0,hi=p.depth;if(!inside(vertex(p,c,0,0)))return 0;if(inside(vertex(p,c,hi,0)))return hi;for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(inside(vertex(p,c,mid,0)))lo=mid;else hi=mid;}return lo;};
 const face=(a,b,normal,name)=>{let verts=[a,[a[0],bottom,a[2]],b,[b[0],bottom,b[2]]];const ab=new T.Vector3().fromArray(verts[1]).sub(new T.Vector3().fromArray(verts[0])),ac=new T.Vector3().fromArray(verts[2]).sub(new T.Vector3().fromArray(verts[0]));
  const forward=ab.cross(ac).dot(new T.Vector3(...normal))>0,order=forward?[0,1,2,2,1,3]:[0,2,1,2,3,1];points.push(...order.flatMap(i=>verts[i]));uv.push(...order.flatMap(i=>[[0,1],[0,0],[1,1],[1,0]][i]));};
 for(const portal of module.portals){const p=dockPocket(portal);
  face(vertex(p,-p.width,-DOCK_SEAM_GAP,0),vertex(p,p.width,-DOCK_SEAM_GAP,0),[p.ux,0,p.uz],portal.id+' physical threshold edge');
  for(const side of [-1,1]){const c=side*p.width,length=edge(p,c);if(length>.002)face(vertex(p,c,-DOCK_SEAM_GAP,0),vertex(p,c,length,0),[-side*p.rx,0,-side*p.rz],portal.id+' recessed side wall '+side);}
 }const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(points,3));g.setAttribute('uv',new T.Float32BufferAttribute(uv,2));g.computeVertexNormals();const o=new T.Mesh(g,material);o.name='30 physical threshold edge and recess wall faces';lining.add(o);model.add(lining);
}
export function cutDockFloor(model,module,{disposeOriginal=true,linerMaterial=null,includeFixtures=true}={}){
 model.updateMatrixWorld(true);const inverse=model.matrixWorld.clone().invert(),fs=module.portals.map(p=>planes(dockPocket(p)));
 if(includeFixtures&&module.id==='promenade'){
  const {x,z}=BOARD_TV_LOCATION,r=BOARD_TV_RECESS;
  fs.push([v=>v.x-x+r.width/2,v=>x+r.width/2-v.x,v=>v.z-z-r.front,v=>z+r.back-v.z,v=>v.y+.45,v=>.10-v.y]);
 }
 let changed=0;model.traverse(o=>{if(!o.isMesh||!o.geometry?.attributes?.position)return;
  if(Array.isArray(o.material))throw Error('Dock trim requires single material meshes');
  const transform=inverse.clone().multiply(o.matrixWorld),geo=o.geometry,result=trimGeometry(geo,transform,fs);
  if(result){o.geometry=weldFloorEdges(result,transform);if(disposeOriginal)geo.dispose();changed++;}
 });pocketLining(model,module,linerMaterial);return changed;
}
