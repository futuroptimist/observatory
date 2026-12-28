import * as T from 'three';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
import {MODULES} from './station-modules.js';
import {CAPS,MODULE_CAP} from './station-cap-topology.js';
import {MODULE_POSES,portalDock,toWorld,uniquePhysicalRoutes,pressureSample,PRESSURE_RADIUS,PRESSURE_CLEARANCE_RADIUS,TETHER_SEPARATION,GUIDE_RADIUS,GUIDE_OFFSET,guideRailPoints} from './station-physical-layout.js';
import {cutDockFloor} from './dock-floor.js';
import {pressureWallSpans,localHatch} from './physical-hatch.js';
import {DOME_TOP,hullSize} from './travel-cinematics.js';
const v=p=>new T.Vector3(...p),Y=new T.Vector3(0,1,0),Z=new T.Vector3(0,0,1),I=new T.Quaternion();
const key=(a,b)=>[a,b].sort().join('|');
const dist=(a,b)=>a.distanceTo(b);
const radial=(frame,angle,radius)=>v(frame.point).addScaledVector(v(frame.up),Math.cos(angle)*radius).addScaledVector(new T.Vector3().crossVectors(v(frame.up),v(frame.tangent)).normalize(),Math.sin(angle)*radius);
export function physicalTubeGeometry(route,{compact=false,far=false,from=0,to=1}={}){
 // Use the exact canonical pressure sampler directly, not a different spline
 // hidden behind the render mesh. Chord spacing keeps visual tube error small.
 const sectors=far?12:compact?16:20,segments=Math.max(1,Math.ceil(route.pressureLength*(to-from)/(far?2.4:compact?1.5:1.2))),positions=[],normals=[],indices=[];
 for(let i=0;i<=segments;i++){const f=pressureSample(route,from+(to-from)*i/segments),p=v(f.point),t=v(f.tangent),up=v(f.up).addScaledVector(t,-v(f.up).dot(t)).normalize(),right=new T.Vector3().crossVectors(up,t).normalize();
  for(let k=0;k<sectors;k++){let a=k*Math.PI*2/sectors,n=up.clone().multiplyScalar(Math.cos(a)).addScaledVector(right,Math.sin(a));const point=p.clone().addScaledVector(n,PRESSURE_RADIUS);positions.push(...point.toArray());normals.push(...n.toArray());
   if(i<segments){const j=i*sectors+k,next=i*sectors+(k+1)%sectors;indices.push(j,next,next+sectors,j,next+sectors,j+sectors);}
  }
 }
 const geo=new T.BufferGeometry();geo.setAttribute('position',new T.Float32BufferAttribute(positions,3));geo.setAttribute('normal',new T.Float32BufferAttribute(normals,3));geo.setIndex(indices);return geo;
}
// Continuous structural sweeps share one exact ring of vertices at each
// welded joint. Independent overlapping cylinders create nearly coplanar
// exterior skin facets at every bend and can flicker at small angular sizes.
export function weldedRodGeometry(points,radius,sectors=6,closed=false){
 const ps=points.map(p=>p instanceof T.Vector3?p.clone():v(p)),n=ps.length;
 if(n<2)throw Error('Structural sweep needs two distinct points');
 const positions=[],normals=[],indices=[];let previous=null;
 for(let i=0;i<n;i++){
  const a=ps[i===0?(closed?n-1:0):i-1],b=ps[i],c=ps[i===n-1?(closed?0:n-1):i+1];
  const incoming=b.clone().sub(a).normalize(),outgoing=c.clone().sub(b).normalize(),t=incoming.add(outgoing).normalize();
  if(t.lengthSq()<.5)throw Error('Degenerate structural sweep tangent');
  let normal=previous?.clone().addScaledVector(t,-previous.dot(t));
  if(!normal||normal.lengthSq()<1e-10)normal=new T.Vector3().crossVectors(t,Math.abs(t.y)<.92?Y:Z);
  normal.normalize();previous=normal;const right=new T.Vector3().crossVectors(t,normal).normalize();
  for(let k=0;k<sectors;k++){const angle=2*Math.PI*k/sectors,dir=normal.clone().multiplyScalar(Math.cos(angle)).addScaledVector(right,Math.sin(angle));positions.push(...b.clone().addScaledVector(dir,radius).toArray());normals.push(...dir.toArray());}
  if(i<n-1||closed)for(let k=0;k<sectors;k++){const a=i*sectors+k,b=i*sectors+(k+1)%sectors,c=((i+1)%n)*sectors+(k+1)%sectors,d=((i+1)%n)*sectors+k;indices.push(a,b,c,a,c,d);}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(positions,3));g.setAttribute('normal',new T.Float32BufferAttribute(normals,3));g.setIndex(indices);return g;
}
function openSweep(b,edges,r,mat,loop=false){
 let run=[];const runs=[];
 for(const {a,z,open} of edges){if(open){if(run.length)runs.push(run);run=[];continue;}if(!run.length)run.push(a);run.push(z);}
 if(run.length)runs.push(run);
 if(loop&&runs.length===1&&runs[0].length===edges.length+1){runs[0].pop();b.polyline(runs[0],r,mat,true);return;}
 if(loop&&runs.length>1&&!edges[0].open&&!edges.at(-1).open){const first=runs.shift(),last=runs.pop();runs.unshift(last.concat(first.slice(1)));}
 for(const points of runs)if(points.length>1)b.polyline(points,r,mat);
}
function openingTest(module,a,b=a,c=a,r=PRESSURE_CLEARANCE_RADIUS){
 // A conservative triangle/rod bounding-ball against each actual doorway
 // tube ray. Allows pressure sleeves through the visible hull skin, including
 // the dome's lower band, instead of drawing the tube through glass/walls.
 const center=a.clone().add(b).add(c).multiplyScalar(1/3),bound=Math.max(dist(center,a),dist(center,b),dist(center,c));
 for(const p of module.portals){const d=localHatch(p),origin=v(d.threshold).addScaledVector(Y,.8),u=v(d.outward),delta=center.clone().sub(origin),along=delta.dot(u);if(along+bound<0)continue;
  if(delta.addScaledVector(u,-along).length()<r+bound)return true;
 }return false;
}
function ellipsoidPoint(a,e,w,d,base,top){return new T.Vector3(w/2*Math.cos(a)*Math.cos(e),base+(top-base)*Math.sin(e),d/2*Math.sin(a)*Math.cos(e));}
function openDome(module,w,d,base,top,compact,far){
 const count=far?28:compact?40:56,rows=far?10:compact?13:18,p=[];
 for(let i=0;i<count;i++)for(let j=0;j<rows;j++){
  const a=i*2*Math.PI/count,b=(i+1)*2*Math.PI/count,e=j*Math.PI/2/rows,f=(j+1)*Math.PI/2/rows;
  const q=[ellipsoidPoint(a,e,w,d,base,top),ellipsoidPoint(b,e,w,d,base,top),ellipsoidPoint(b,f,w,d,base,top),ellipsoidPoint(a,f,w,d,base,top)];
  for(const tri of [[0,2,1],[0,3,2]]){const [x,y,z]=tri.map(k=>q[k]);if(!openingTest(module,x,y,z))p.push(...x.toArray(),...y.toArray(),...z.toArray());}
 }
 const g=new T.BufferGeometry();g.setAttribute('position',new T.Float32BufferAttribute(p,3));g.computeVertexNormals();return g;
}
export function makePhysicalStationExterior({includeInhabited=true,includeCounterweight=true,includeTether=true,compact=false}={}){
 const group=new T.Group();group.name='Actual irregular tangent pressure station';
 const shellGroups=new Map(),routeGroups=new Map(),supportGroups=new Map(),resources=new Set(),instances=new Set();
 const own=x=>{resources.add(x);return x;};let disposed=false;
 const material=(color,opts={})=>own(new T.MeshStandardMaterial({color,metalness:.54,roughness:.48,...opts}));
 const metal=material(0x9aaab4),dark=material(0x243e50),skin=material(0x526e84),truss=material(0x6f8e9f),mint=own(new T.MeshBasicMaterial({color:0x9bdad5})),highlightMat=own(new T.MeshBasicMaterial({color:0x86f8d9}));
 const glass=own(new T.MeshPhysicalMaterial({color:0x77bccd,metalness:.04,roughness:.22,clearcoat:.38,transparent:true,opacity:.25,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}));
 const farGlass=material(0x77bccd,{metalness:.04,roughness:.22,transparent:true,opacity:.26,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 const box=own(new T.BoxGeometry(1,1,1)),rod=own(new T.CylinderGeometry(1,1,1,6,1,true)),rodFar=own(new T.CylinderGeometry(1,1,1,5,1,true)),cylinder=own(new T.CylinderGeometry(1,1,1,24)),ring=own(new T.TorusGeometry(1,.025,4,16)),ringFar=own(new T.TorusGeometry(1,.025,3,12));
 function batch(parent,far=false){const records=new Map(),sweeps=new Map();
  function add(geo,mat,pos,size,rotation=I){let mats=records.get(geo);if(!mats)records.set(geo,mats=new Map());let list=mats.get(mat);if(!list)mats.set(mat,list=[]);list.push(new T.Matrix4().compose(pos,rotation,size));}
  function line(a,b,r,mat){a=v(a);b=v(b);const d=b.clone().sub(a),l=d.length();if(l<1e-7)return;add(far?rodFar:rod,mat,a.clone().lerp(b,.5),new T.Vector3(r,l,r),new T.Quaternion().setFromUnitVectors(Y,d.normalize()));}
  function polyline(points,r,mat,closed=false){let list=sweeps.get(mat);if(!list)sweeps.set(mat,list=[]);list.push(weldedRodGeometry(points,r,far?5:6,closed));}
  function block(p,s,m){add(box,m,v(p),v(s));}
  function circular(p,r,axis,m){add(far?ringFar:ring,m,v(p),new T.Vector3(r,r,r),new T.Quaternion().setFromUnitVectors(Z,v(axis).normalize()));}
  function finish(){for(const [geo,mats]of records)for(const [mat,matrices]of mats){const mesh=new T.InstancedMesh(geo,mat,matrices.length);instances.add(mesh);matrices.forEach((matrix,i)=>mesh.setMatrixAt(i,matrix));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=false;parent.add(mesh);}
   for(const [mat,parts]of sweeps){const g=own(mergeGeometries(parts));for(const p of parts)p.dispose();const mesh=new T.Mesh(g,mat);mesh.name='Welded continuous structural sweep';parent.add(mesh);}
  }
  return {add,line,polyline,block,circular,finish};
 }
 function shell(m,parent,far){
  const g=new T.Group();g.name='Real tangent module shell · '+m.id;g.position.fromArray(MODULE_POSES[m.id].position);g.quaternion.fromArray(MODULE_POSES[m.id].quaternion);g.userData.moduleId=m.id;g.userData.navigable=true;parent.add(g);shellGroups.set(m.id,g);
  const [w,d]=hullSize(m),base=1.72,top=DOME_TOP[m.id],b=batch(g,far),round=m.bounds.kind==='circle';
  const slab=new T.Group();slab.name='Actual dock-notched exterior slab · '+m.id;
  const deck=new T.Mesh(own(round?new T.CylinderGeometry(w/2,w/2,.30,48):new T.BoxGeometry(w,.30,d)),skin);deck.position.y=-.15;slab.add(deck);
  cutDockFloor(slab,m,{disposeOriginal:false,linerMaterial:skin,includeFixtures:false});
  slab.updateMatrixWorld(true);const parts=[];slab.traverse(o=>{if(o.isMesh){const geo=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();geo.applyMatrix4(o.matrixWorld);parts.push(geo);own(o.geometry);}});
  const merged=own(mergeGeometries(parts));for(const p of parts)p.dispose();const deckMesh=new T.Mesh(merged,skin);deckMesh.name=slab.name;g.add(deckMesh);
  if(round){const r=w/2,edges=[];for(let i=0;i<40;i++){const a=i*Math.PI*2/40,z=(i+1)*Math.PI*2/40,aa=v([r*Math.cos(a),.65,r*Math.sin(a)]),bb=v([r*Math.cos(z),.65,r*Math.sin(z)]);edges.push({a:aa,z:bb,open:openingTest(m,aa,bb,bb)});}openSweep(b,edges,.28,skin,true);}
  else{
   for(const x of [-w/2,w/2])for(const [a,z]of pressureWallSpans(m,'x',x,-d/2,d/2)){b.block([x,.65,(a+z)/2],[.25,1.30,z-a],skin);b.block([x,1.365,(a+z)/2],[.3,.13,z-a],metal);}
   for(const z of [-d/2,d/2])for(const [a,x]of pressureWallSpans(m,'z',z,-w/2+.125,w/2-.125)){b.block([(a+x)/2,.65,z],[x-a,1.30,.25],skin);const lo=Math.max(a,-w/2+.15),hi=Math.min(x,w/2-.15);if(hi>lo)b.block([(lo+hi)/2,1.365,z],[hi-lo,.13,.30],metal);}
  }
  const canopy=new T.Mesh(own(openDome(m,w,d,base,top,compact,far)),far?farGlass:glass);canopy.name='Reinforced glass dome with physical socket apertures · '+m.id;g.add(canopy);
  const ribs=m.kind==='expansion'?10:8,steps=far?12:compact?16:20;
  // Real crown collar receives each meridian with finite angular spacing;
  // don't collapse separate rods onto one common, overlapping apex vertex.
  const crown=Math.acos(1.05/(Math.min(w,d)/2));
  for(let i=0;i<ribs;i++){const edges=[];for(let j=0;j<steps;j++){const a=i*2*Math.PI/ribs,p=ellipsoidPoint(a,j*crown/steps,w,d,base,top),q=ellipsoidPoint(a,(j+1)*crown/steps,w,d,base,top);edges.push({a:p,z:q,open:openingTest(m,p,q,q)});}openSweep(b,edges,.11,metal);}
  for(const elevation of [.22,.60,crown]){const edges=[];for(let i=0;i<36;i++){const p=ellipsoidPoint(i*2*Math.PI/36,elevation,w,d,base,top),q=ellipsoidPoint((i+1)*2*Math.PI/36,elevation,w,d,base,top);edges.push({a:p,z:q,open:openingTest(m,p,q,q)});}openSweep(b,edges,.09,truss,true);}
  // Exact visible collar on the same physical pressure door axis. Draw the
  // actual aperture instead of an imaginary closest-face socket.
  // The shared pressure tube owns one exact terminal flange per threshold.
  // Do not superimpose a second shell collar at the same plane.
  b.finish();return g;
 }
 function routeMesh(route,parent,far){
  const g=new T.Group();g.name='Physical local pressure tube · '+key(route.source,route.target);parent.add(g);
  const tube=new T.Mesh(own(physicalTubeGeometry(route,{compact,far})),far?farGlass:glass);tube.name='Reinforced transparent pressure conduit on exact route';g.add(tube);
  const b=batch(g,far),mark=new T.Group();mark.name='Actual route terminal/middle flanges';g.add(mark);const hi=batch(mark,far);
  const ribs=Math.max(2,Math.ceil(route.pressureLength/(far?8:5.3)));
  for(let i=0;i<=ribs;i++){const f=pressureSample(route,i/ribs);if(!far&&(i===0||i===ribs||i===Math.floor(ribs/2)))hi.circular(f.point,2.44,f.tangent,metal);else b.circular(f.point,2.44,f.tangent,metal);}
  const strands=far?3:4,segments=Math.ceil(route.pressureLength/(far?4:2.6));
  for(let k=0;k<strands;k++){const a=k*2*Math.PI/strands,points=[];for(let i=0;i<=segments;i++)points.push(radial(pressureSample(route,i/segments),a,2.48));b.polyline(points,.075,truss);}
  b.finish();hi.finish();
  routeGroups.set(key(route.source,route.target),{group:g,highlight:mark,tube,route});
 }
 function structure(parent,far){
  const cap=far?CAPS.far:CAPS.near,globalY=y=>far?TETHER_SEPARATION-y:y;
  const hub=new T.Group();hub.name='Central cap truss connection · '+cap.id;parent.add(hub);const h=batch(hub,far);
  h.add(cylinder,dark,v([0,globalY(25),0]),v([1.6,18,1.6]));h.circular([0,globalY(34),0],2.2,[0,1,0],metal);h.finish();
  const order=cap.modules.map(id=>MODULES[id]).sort((a,b)=>Math.atan2(MODULE_POSES[a.id].position[2],MODULE_POSES[a.id].position[0])-Math.atan2(MODULE_POSES[b.id].position[2],MODULE_POSES[b.id].position[0]));
  for(const [index,m] of order.entries()){
   const g=new T.Group();g.name='Radial tangent support · '+m.id;parent.add(g);supportGroups.set(m.id,g);const b=batch(g,far);
   const pads=m.id==='observatory'?[[-4.2,4.2,0],[4.2,4.2,0]]:[[-.44,DOME_TOP[m.id]+.08,0],[.44,DOME_TOP[m.id]+.08,0]];
   for(const [side,p] of pads.entries()){const end=v(toWorld(m.id,p)),above=v(toWorld(m.id,[p[0],p[1]+8,p[2]])),rim=above.clone();rim.y=globalY(Math.max(42,globalY(above.y)+10));
    const angle=-Math.PI+(index+(side+.5)/2)*2*Math.PI/order.length,start=new T.Vector3(2.2*Math.cos(angle),globalY(34),2.2*Math.sin(angle));b.polyline([start,rim,above,end],.14,truss);
   }b.finish();
  }
 }
 const makeCap=far=>{const spec=far?CAPS.far:CAPS.near,cap=new T.Group();cap.name='Inhabited physical cap · '+spec.id;cap.userData.capId=spec.id;group.add(cap);
  for(const id of spec.modules)shell(MODULES[id],cap,false);for(const route of uniquePhysicalRoutes().filter(r=>r.kind!=='tether'&&MODULE_CAP[r.source]===spec.id))routeMesh(route,cap,false);structure(cap,far);return cap;};
 const inhabitedGroup=includeInhabited?makeCap(false):null,counterweightGroup=includeCounterweight?makeCap(true):null;
 if(includeTether){
  const g=new T.Group();g.name='Central structural tether and unique guided shuttle track';group.add(g);const b=batch(g),r=uniquePhysicalRoutes().find(r=>r.kind==='tether'),terminal=4.25/r.pressureLength;
  b.line([0,34,0],[0,TETHER_SEPARATION-34,0],.22,metal);
  for(const [from,to] of [[0,terminal],[1-terminal,1]]){
   const sleeve=new T.Mesh(own(physicalTubeGeometry(r,{compact,from,to})),glass);sleeve.name='Sealed shuttle dock pressure sleeve';g.add(sleeve);
   const f=pressureSample(r,from===0?from:to);b.circular(f.point,2.44,f.tangent,metal);
  }
  const railPoints=guideRailPoints(r);b.polyline(railPoints,GUIDE_RADIUS,truss);
  for(let y=42;y<360;y+=18){b.line([0,y,0],[GUIDE_OFFSET,y,38],.07,truss);}
  b.finish();
 }
 function setOmitted(ids){const omitted=new Set(ids??[]);for(const [id,g]of shellGroups)g.visible=!omitted.has(id);for(const [id,g]of supportGroups)g.visible=!omitted.has(id);}
 function setHighlight(route){const k=route?key(route.source,route.target):null;for(const [name,g]of routeGroups)g.highlight.traverse(o=>{if(o.isMesh)o.material=name===k?highlightMat:metal;});}
 function dispose(){if(disposed)return;disposed=true;group.removeFromParent();for(const i of instances)i.dispose();for(const r of resources)r.dispose();instances.clear();resources.clear();group.clear();}
 return {group,inhabitedGroup,counterweightGroup,shellGroups,routeGroups,supportGroups,setOmitted,setHighlight,dispose};
}
