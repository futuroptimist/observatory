import * as T from 'three';
import {makeCrabRig} from './crab-rig.js';
import {attachCrabPhone} from './monitor-geometry.js';
import {crabTransitPose,crabTransitCamera,TRANSIT_CRAB_SCALE,TRANSIT_RAIL,TRANSIT_CABIN} from './crab-transit.js';
const sq=v=>v*v;
const p2cross=(a,b,c)=>(b[0]-a[0])*(c[1]-a[1])-(b[1]-a[1])*(c[0]-a[0]);
function clipDepth(poly,z,sign){
 const out=[];
 for(let i=0;i<poly.length;i++){
  const a=poly[i],b=poly[(i+1)%poly.length],da=sign*(a[2]-z),db=sign*(b[2]-z);
  if(da>=0)out.push(a);
  if((da>=0)!==(db>=0)){const t=da/(da-db);out.push(a.map((n,k)=>n+t*(b[k]-n)));}
 }
 return out;
}
function closestTrianglePoint(x,y,t){
 const points=t.map(v=>[v[0],v[1]]),q=[x,y],area=p2cross(...points);
 const signs=points.map((a,i)=>p2cross(a,points[(i+1)%3],q));
 if(Math.abs(area)>1e-12&&(signs.every(v=>v>=-1e-12)||signs.every(v=>v<=1e-12)))return {distance:0,point:q};
 let best={distance:Infinity,point:null};
 for(let i=0;i<3;i++){
  const a=points[i],b=points[(i+1)%3],dx=b[0]-a[0],dy=b[1]-a[1],den=sq(dx)+sq(dy);
  const k=den?Math.max(0,Math.min(1,((x-a[0])*dx+(y-a[1])*dy)/den)):0;
  const px=a[0]+k*dx,py=a[1]+k*dy,distance=Math.hypot(px-x,py-y);
  if(distance<best.distance)best={distance,point:[px,py]};
 }
 return best;
}
// QA geometry proof: clip every actual triangle to the finite handrail's
// depth span, then measure the exact closest point in its circular XY cross
// section. This includes end-cap crossing, not just a loose mesh AABB.
export function measurePartRail(mesh,rail=TRANSIT_RAIL,frame=null){
 const transform=frame?new T.Matrix4().multiplyMatrices(new T.Matrix4().copy(frame.matrixWorld).invert(),mesh.matrixWorld):mesh.matrixWorld;
 const g=mesh.geometry,p=g.attributes.position,ix=g.index,v=Array.from({length:p.count},(_,i)=>new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(transform).toArray());
 let best={distance:Infinity,point:null};
 for(let i=0;i<(ix?.count??v.length);i+=3){
  let t=[v[ix?ix.getX(i):i],v[ix?ix.getX(i+1):i+1],v[ix?ix.getX(i+2):i+2]];
  t=clipDepth(clipDepth(t,rail.zFront,1),rail.zBack,-1);
  for(let j=1;j+1<t.length;j++){
   const a=closestTrianglePoint(rail.x,rail.y,[t[0],t[j],t[j+1]]);if(a.distance<best.distance)best=a;
  }
 }
 return {...best,clearance:best.distance-rail.radius};
}
export function measureCrabRail(crab,rail=TRANSIT_RAIL,frame=null){
 if(frame)frame.updateWorldMatrix(true,true);else crab.updateWorldMatrix(true,true);const mesh=name=>{const o=crab.getObjectByName(name);if(!o?.isMesh)throw Error('Missing original pincer '+name);return o};
 const left=measurePartRail(mesh('Crab_claw-10_L'),rail,frame),right=measurePartRail(mesh('Crab_claw+10_L'),rail,frame);
 const a=left.point?left.point.map((x,i)=>x-[rail.x,rail.y][i]):null,b=right.point?right.point.map((x,i)=>x-[rail.x,rail.y][i]):null;
 const opposing=a&&b&&left.distance>0&&right.distance>0?(a[0]*b[0]+a[1]*b[1])/(left.distance*right.distance):null;
 let otherClearance=Infinity,otherName=null;
 crab.traverse(o=>{if(!o.isMesh||['Crab_claw-10_L','Crab_claw+10_L'].includes(o.name))return;
  const measured=measurePartRail(o,rail,frame);if(measured.clearance<otherClearance){otherClearance=measured.clearance;otherName=o.name;}});
 return {left,right,opposing,otherClearance,otherName};
}
export function makeCrabTransitScene(crabTemplate){
 if(!crabTemplate?.isObject3D||crabTemplate.getObjectByName('Animated body')||crabTemplate.getObjectByName('Kepler smartphone'))throw Error('Expected original unrigged crab template');
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(44,1,.035,60),resources=new Set();
 scene.name='Pressurized transit cabin proof wrapper';scene.background=new T.Color(0x102b3c);
 const cabinRoot=new T.Group();cabinRoot.name='Pressurized transit cabin cutaway';scene.add(cabinRoot);
 const mat=(name,color,roughness=.55,metalness=.22,emissive=0)=>{const m=new T.MeshStandardMaterial({name,color,roughness,metalness,emissive,emissiveIntensity:emissive?1.1:0});resources.add(m);return m};
 const navy=mat('Deep navy powdercoat',0x203e52,.65,.35),steel=mat('Steel blue enamel',0x718d9b,.48,.50),nickel=mat('Brushed nickel',0xa2b6c2,.30,.76),floor=mat('Night cerulean tiles',0x426174,.84,.12),teal=mat('Mint status light',0x75e7d2,.35,.14,0x1b8a79),amber=mat('Amber guidance',0xf2b16b,.4,.16,0x9b4f17),black=mat('Instrument display',0x123243,.38,.45),seat=mat('Indigo textile',0x446f7c,.90,.05);
 const add=(geometry,material,name,x,y,z)=>{resources.add(geometry);const mesh=new T.Mesh(geometry,material);mesh.name=name;mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;cabinRoot.add(mesh);return mesh;};
 const box=(name,x,y,z,w,h,d,m)=>add(new T.BoxGeometry(w,h,d),m,name,x,y,z);
 const cylinder=(name,x,y,z,r,length,m,alongZ=false)=>{const o=add(new T.CylinderGeometry(r,r,length,20),m,name,x,y,z);if(alongZ)o.rotation.x=Math.PI/2;return o;};
 const {halfWidth,zFront,zBack,wallHeight}=TRANSIT_CABIN,depth=zBack-zFront,center=(zFront+zBack)/2;
 box('Cabin floor slab',0,-.085,center,2*halfWidth,.17,depth,floor);
 // Flush inlay-like, noncolliding status strips outside the actual scuttle.
 for(const x of [-1.50,1.50])box('Cabin side guidance stripe',x,.012,center,.075,.018,depth-.20,teal);
 // Opaque rear bulkhead and two coherent side returns. Front and most of
 // the sides remain cut away specifically for the cinematic camera.
 box('Pressure bulkhead',0,wallHeight/2,zBack+.04,2*halfWidth,wallHeight,.12,navy);
 box('Bulkhead crown',0,wallHeight-.09,zBack-.032,2*halfWidth,.18,.17,nickel);
 for(const x of [-1.55,1.55]){
  box('Pressure frame pillar',x,1.01,zBack-.08,.20,2.02,.16,steel);
  box('Short cutaway side wall',x,.365,1.58,.16,.73,1.60,navy);
  box('Side wall handguard',x,.75,1.58,.15,.08,1.60,nickel);
 }
 // Authentic closed hatch visual; clipping door/cutaway separate from the
 // gameplay room registry, nothing in this group navigates the station.
 box('Rear hatch frame',0,.93,zBack-.035,1.62,1.80,.07,nickel);
 box('Hatch dark recess',0,.93,zBack-.082,1.43,1.64,.04,black);
 for(const x of [-.35,.35])box('Hatch pressure leaf',x,.93,zBack-.11,.69,1.58,.04,steel);
 for(const x of [-.72,.72])box('Hatch status strip',x,.98,zBack-.14,.055,1.22,.025,amber);
 box('Hatch lintel indicator',0,1.91,zBack-.10,.48,.065,.04,teal);
 // Side bench kept outside the crab's entire path and shoulder envelope.
 for(const x of [-1.46,1.46]){
  box('Moulded side seat',x,.31,1.74,.35,.62,1.04,navy);
  box('Side seat cushion',x,.66,1.74,.33,.12,1.00,seat);
  box('Side seat back',x,.97,2.22,.34,.60,.13,seat);
  box('Cabin panel',x,1.48,zBack-.08,.36,.64,.08,black);
  for(let j=0;j<3;j++)box('Cabin panel indicator',x-.11+j*.11,1.50,zBack-.135,.075,.095,.025,j===2?amber:teal);
 }
 // Fixed, floor-mounted pressure-cabin grab rail. Its useful horizontal
 // cylindrical end is measured against the actual left pincer triangles.
 // A stanchion anchors the forward end; no moving or magnetized prop.
 const r=TRANSIT_RAIL;
 const rail=cylinder('Fixed handrail grip',r.x,r.y,(r.zFront+r.zBack)/2,r.radius,r.zBack-r.zFront,nickel,true);
 cylinder('Handrail floor stanchion',r.x,r.y/2,r.zFront,.048,r.y,nickel);
 cylinder('Handrail mounting foot',r.x,.025,r.zFront,.115,.05,navy);
 cylinder('Handrail status collar',r.x,.073,r.zFront,.069,.045,amber);
 add(new T.SphereGeometry(.049,12,8),nickel,'Handrail welded elbow',r.x,r.y,r.zFront);
 // Light rig operates only on this new scene; shared crab geometry and
 // materials are never mutated/disposed. Only the phone and cabin are owned.
 scene.add(new T.HemisphereLight(0xc8e5f5,0x243d52,2.25));
 const key=new T.DirectionalLight(0xffead8,3.0);key.position.set(2,4,-3.5);scene.add(key);
 const fill=new T.DirectionalLight(0x79c8ed,1.45);fill.position.set(-3,2,-2);scene.add(fill);
 const crab=crabTemplate.clone(true);crab.name='Transit crab original GLB clone';crab.scale.setScalar(TRANSIT_CRAB_SCALE);cabinRoot.add(crab);crab.updateWorldMatrix(true,true);
 const rig=makeCrabRig(crab),phone=attachCrabPhone(crab);
 phone.traverse(o=>{if(o.isMesh){resources.add(o.geometry);for(const m of Array.isArray(o.material)?o.material:[o.material])resources.add(m)}});
 let disposed=false;
 const footNames=Array.from({length:6},(_,i)=>'Crab_foot_'+(i<3?'L':'R')+'_'+(i%3));
 function sample(phase,progress,aspect=1,options={}){
  if(disposed)throw Error('Disposed crab transit scene');
  const s=crabTransitPose(phase,progress,options),frame=crabTransitCamera(phase,progress,aspect);
  crab.position.set(...s.position);crab.rotation.y=s.yaw;rig.apply(s.pose);crab.updateWorldMatrix(true,true);
  // The original walking rig can approach floor contact at a stride apex.
  // Only correct downward penetration, never slide the calibrated grip.
  let minFoot=Infinity;const inverse=new T.Matrix4().copy(cabinRoot.matrixWorld).invert(),matrix=new T.Matrix4(),v=new T.Vector3();
  for(const name of footNames){const foot=crab.getObjectByName(name),p=foot.geometry.attributes.position;matrix.multiplyMatrices(inverse,foot.matrixWorld);for(let i=0;i<p.count;i++)minFoot=Math.min(minFoot,v.fromBufferAttribute(p,i).applyMatrix4(matrix).y);}
  const floorCorrection=Math.max(0,-minFoot+.0005);if(floorCorrection>0){crab.position.y+=floorCorrection;crab.updateWorldMatrix(true,true);}
  camera.aspect=frame.aspect;camera.fov=frame.fov;camera.position.set(...frame.position);camera.lookAt(...frame.aim);camera.updateProjectionMatrix();
  return {...s,position:crab.position.toArray(),floorCorrection,railName:rail.name,stage:s.stage,cameraPosition:camera.position.toArray(),cameraAim:frame.aim};
 }
 function dispose(){if(disposed)return;disposed=true;for(const r of resources)r.dispose();resources.clear();cabinRoot.removeFromParent();cabinRoot.clear();scene.clear();}
 sample('board',0,1);
 return {scene,cabinRoot,camera,sample,dispose,crab,rail};
}
