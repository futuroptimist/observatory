import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {MODULES,ALL_STATIONS,traversePortal} from './fixtures/v32-illustrative/station-modules.js';
import {EXTERIOR_LAYOUT,PRESSURE_TUBE_RADIUS,LIFT_SHAFT_RADIUS,travelRoute,travelDecision} from './fixtures/v32-illustrative/travel-cinematics.js';
import {travelTimeline} from './fixtures/v32-illustrative/travel-sequence.js';
import {canonicalArrivalCamera} from './fixtures/v32-illustrative/travel-camera.js';
import {makePassengerTravelScene} from './fixtures/v32-illustrative/passenger-travel.js';

function countVisible(scene,name){let n=0;scene.traverse(o=>{if(o.name!==name)return;for(let p=o;p;p=p.parent)if(!p.visible)return;n++});return n;}
const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
function sameQuaternion(a,b,tol=1e-5){assert.ok(Math.min(distance(a,b),distance(a,b.map(x=>-x)))<tol);}
test('all 30 routes render one shared game scene and one visible crab, with exact camera handoff and cleanup',async()=>{
 const bytes=await readFile(new URL('../assets/crab.glb',import.meta.url)),data=bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength);
 const {scene:template}=await new GLTFLoader().parseAsync(data,'');template.updateMatrixWorld(true);
 const before=new Map();let disposedShared=0;
 template.traverse(o=>{before.set(o,{matrix:o.matrixWorld.toArray(),name:o.name,parent:o.parent});if(o.isMesh){o.geometry.addEventListener('dispose',()=>disposedShared++);o.material.addEventListener('dispose',()=>disposedShared++);}});
 const routes=Object.values(MODULES).flatMap(m=>m.portals.map(p=>[m,p]));assert.equal(routes.length,30);
 for(const [m,p] of routes){
  const r=travelRoute(m,p),t=travelTimeline(r),destination=MODULES[p.destination],scene=new T.Scene(),sourceGroup=new T.Group(),destinationGroup=new T.Group(),avatar=template.clone(true),floorShadow=new T.Group(),lightGroup=new T.Group(),guideMesh=new T.Group();
  sourceGroup.position.y=m.floorY;destinationGroup.position.y=destination.floorY;avatar.position.set(p.x,m.floorY,p.z);
  scene.add(sourceGroup,avatar,floorShadow,lightGroup,guideMesh);
  const camera=new T.PerspectiveCamera(54,1.6,.08,1250);camera.position.set(p.x,m.floorY+6,p.z+6);camera.lookAt(p.x,m.floorY+.9,p.z-2.45);camera.updateMatrixWorld(true);
  let omitted=[],highlight=null;const stationExterior={setOmitted(ids){omitted=ids},setHighlight(route){highlight=route}};
  const show=makePassengerTravelScene(r,template,{scene,camera,sourceGroup,destinationGroup,avatar,floorShadow,lightGroup,guideMesh,stationExterior,destination});
  assert.deepEqual(omitted,[r.source,r.target]);assert.equal(highlight,r);assert.equal(destinationGroup.parent,scene);assert.equal(guideMesh.visible,false);
  const initial=show.sample(0,1.6);assert.equal(initial.scene,scene);assert.deepEqual(initial.camera.position.toArray(),camera.position.toArray());sameQuaternion(initial.camera.quaternion.toArray(),camera.quaternion.toArray());assert.equal(initial.camera.fov,camera.fov);
  for(const stage of t.stages){
   const s=show.sample(stage.start+stage.duration*.56,1.6);
   assert.equal(s.scene,scene);assert.equal(s.camera,initial.camera);assert.ok(s.camera.position.toArray().every(Number.isFinite));assert.ok(s.camera.quaternion.toArray().every(Number.isFinite));
   assert.equal(s.stage,stage.name);assert.equal(countVisible(scene,'Crab_shell'),1);assert.equal(s.visibleGameplayCrab!==s.visiblePassenger,true);
   if(stage.name==='transit'){assert.equal(s.gripping,true);assert.equal(countVisible(scene,'Kepler smartphone'),1);}
   if(stage.start){const old=show.sample(stage.start-.01,1.6),oldPose=old.camera.position.toArray(),oldQ=old.camera.quaternion.toArray(),oldFov=old.camera.fov;
    const next=show.sample(stage.start+.01,1.6);assert.ok(distance(oldPose,next.camera.position.toArray())<.025,r.portalId+' camera cut '+stage.name);sameQuaternion(oldQ,next.camera.quaternion.toArray(),.025);assert.ok(Math.abs(oldFov-next.camera.fov)<.025);}
  }
  const transit=t.stages[2];
  for(const phase of r.cross?[.1,.5,.9]:[.5]){
   const s=show.sample(transit.start+transit.duration*phase,1.6),o=EXTERIOR_LAYOUT[r.source],center=new T.Vector3(s.vehicle[0]-o[0],s.vehicle[1],s.vehicle[2]-o[2]);
   const vertical=r.cross&&phase===.5;
   const a=phase<.5?r.points[0]:r.points.at(-2),b=phase<.5?r.points[1]:r.points.at(-1);
   const axis=vertical?new T.Vector3(0,1,0):new T.Vector3().fromArray(b).sub(new T.Vector3().fromArray(a)).normalize();
   show.cabin.cabinRoot.updateMatrixWorld(true);let radial=0;const v=new T.Vector3();
   show.cabin.cabinRoot.traverse(mesh=>{if(!mesh.isMesh)return;const p=mesh.geometry.attributes.position;for(let i=0;i<p.count;i++){v.fromBufferAttribute(p,i).applyMatrix4(mesh.matrixWorld).sub(center);radial=Math.max(radial,v.addScaledVector(axis,-v.dot(axis)).length());}});
   assert.ok(radial<(vertical?LIFT_SHAFT_RADIUS:PRESSURE_TUBE_RADIUS)-.05,r.portalId+' cabin exceeds '+(vertical?'shaft':'tube')+' clearance: '+radial);
  }
  const offset=[EXTERIOR_LAYOUT[r.target][0]-EXTERIOR_LAYOUT[r.source][0],0,EXTERIOR_LAYOUT[r.target][2]-EXTERIOR_LAYOUT[r.source][2]],end=canonicalArrivalCamera(r.arrival,destination.floorY,1.6,offset);
  const almost=show.sample(t.duration-.01,1.6);assert.ok(distance(end.position,almost.camera.position.toArray())<.025);sameQuaternion(end.quaternion,almost.camera.quaternion.toArray(),.025);
  assert.equal(show.sample(t.duration,1.6).complete,true);
  assert.deepEqual(traversePortal(m,p,p.id).pos,r.arrival);
  // Explicitly dispose mid-phase as well, exactly once. The original local
  // group/actor and render scope return to their pre-transit identity.
  show.sample(t.duration*.44,1.6);show.dispose();show.dispose();
  assert.equal(destinationGroup.parent,null);assert.deepEqual(destinationGroup.position.toArray(),[0,destination.floorY,0]);
  assert.deepEqual(avatar.position.toArray(),[p.x,m.floorY,p.z]);assert.equal(avatar.visible,true);
  assert.equal(guideMesh.visible,true);assert.deepEqual(omitted,[r.source]);assert.equal(highlight,null);assert.equal(countVisible(scene,'Crab_shell'),1);
 }
 assert.equal(ALL_STATIONS.length,28);assert.equal(disposedShared,0);
 assert.equal(countVisible(template,'Crab_shell'),1);assert.equal(countVisible(template,'Kepler smartphone'),0);assert.equal(countVisible(template,'Animated body'),0);
 template.updateMatrixWorld(true);for(const [o,v] of before){assert.deepEqual(o.matrixWorld.toArray(),v.matrix);assert.equal(o.name,v.name);assert.equal(o.parent,v.parent);}
 assert.equal(travelDecision(true,true),'instant');assert.equal(travelDecision(false,false),'instant');
});
