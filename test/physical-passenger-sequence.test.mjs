import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';import {makeCrabRig} from '../src/crab-rig.js';import {attachCrabPhone} from '../src/monitor-geometry.js';
import {MODULES} from '../src/station-modules.js';import {makePhysicalHatch} from '../src/physical-hatch.js';import {makePhysicalPassengerSequence,podQuaternion,timeline,timelineSample,startPassengerPlayback,samplePassengerPlayback,passengerTravelFraction} from '../src/physical-passenger-sequence.js';
const V=a=>new T.Vector3(...a),Y=new T.Vector3(0,1,0);
test('continuous real original actor crosses both aligned station and pod apertures, no clone or hiding; camera stable at stage seams',async()=>{
 const bytes=await readFile(new URL('../assets/crab.glb',import.meta.url));const {scene:actor}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const source=MODULES.observatory,destination=MODULES.habitat,portal=source.portals[0],reverse=destination.portals.find(p=>p.destination===source.id),sDoor=makePhysicalHatch(portal),dDoor=makePhysicalHatch(reverse);
 const out=V(sDoor.layout.outward),sThreshold=V(sDoor.layout.threshold),a=sThreshold.clone().addScaledVector(out,2).addScaledVector(Y,.8),b=a.clone().addScaledVector(out,40);
 const sourceMatrix=new T.Matrix4(),destOut=V(dDoor.layout.outward),destQ=new T.Quaternion().setFromUnitVectors(destOut,out.clone().negate()),localDock=V(dDoor.layout.threshold).addScaledVector(destOut,2).addScaledVector(Y,.8);
 const destCenter=b.clone().sub(localDock.applyQuaternion(destQ)),destinationMatrix=new T.Matrix4().compose(destCenter,destQ,new T.Vector3(1,1,1));
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(54,1.3);camera.position.set(0,7,11);camera.lookAt(0,1,0);actor.scale.setScalar(.8);actor.position.set(sDoor.layout.approach.x,0,sDoor.layout.approach.z);const rig=makeCrabRig(actor);attachCrabPhone(actor);scene.add(actor,sDoor.group);
 const destGroup=new T.Group();destGroup.add(dDoor.group);const route={source:source.id,target:destination.id,arrival:portal.arrival,length:40,kind:'hatch'};
 const transfer=makePhysicalPassengerSequence({route,source,destination,sourceDoor:sDoor,targetDoor:dDoor,sourcePosition:sDoor.layout.approach,sourceMatrix,destinationMatrix,sampleRoute:f=>({point:a.clone().lerp(b,f).toArray(),tangent:out.toArray(),up:Y.toArray()}),scene,gameCamera:camera,avatar:actor,rig,destinationGroup:destGroup});
 let before=transfer.sample(0,1.3);assert.ok(before.camera.position.distanceTo(camera.position)<1e-8);assert.ok(Math.abs(before.camera.quaternion.dot(camera.quaternion))>1-1e-8);
 try{for(const stage of transfer.timeline.stages){
  for(let i=0;i<=40;i++){
   const s=transfer.sample(stage.start+(stage.end-stage.start)*i/40,1.3);assert.equal(s.actorCount,1);assert.equal(actor.visible,true);assert.equal(s.visiblePassenger,false);assert.equal(s.visibleGameplayCrab,true);assert.equal(actor.parent,scene);assert.ok(s.actorPosition.every(Number.isFinite));
   if(s.stage==='travel')assert.deepEqual(s.doors,{source:0,target:0});
  }
  if(stage.end<transfer.duration){const a=transfer.sample(stage.end-.001,1.3),pa=a.camera.position.clone(),qa=a.camera.quaternion.clone(),aa=V(a.actorPosition);const b=transfer.sample(stage.end,1.3);
   assert.ok(pa.distanceTo(b.camera.position)<.002,stage.stage+' camera seam');assert.ok(Math.abs(qa.dot(b.camera.quaternion))>1-1e-5,stage.stage+' orientation seam');assert.ok(aa.distanceTo(V(b.actorPosition))<.002,stage.stage+' actor seam');
  }
 }
 // Repeat through the actual model and route using sparse presentation frames.
 // The production helper must sample each physical stage, not just emit labels.
 let clock=startPassengerPlayback(0),now=0,stages=[],end;
 while(clock.elapsed<transfer.duration){now+=2000;const next=samplePassengerPlayback(transfer,clock,now,1.3,true);clock=next.playback;end=next.sample;
  if(stages.at(-1)!==end.stage)stages.push(end.stage);
  assert.equal(end.actorCount,1);assert.equal(actor.visible,true);assert.equal(actor.parent,scene);assert.ok(end.actorPosition.every(Number.isFinite));
  if(end.stage==='travel')assert.deepEqual(end.doors,{source:0,target:0});
 }
 assert.deepEqual(stages,transfer.timeline.stages.map(s=>s.stage));assert.equal(end.complete,true);assert.ok(V(end.actorPosition).distanceTo(V([portal.arrival.x,0,portal.arrival.z]).applyMatrix4(destinationMatrix))<.001);
 }finally{transfer.dispose();}
 assert.equal(actor.parent,scene);assert.equal(actor.visible,true);assert.equal(destGroup.parent,null);
});
import {physicalRoute,routeSample,MODULE_POSES,fromWorld,toWorld} from '../src/station-physical-layout.js';import {DOME_TOP,hullSize} from '../src/travel-cinematics.js';
test('all eighteen actual tangent layouts produce stationary aligned boarding, continuous real single-rig seams and exact destination frames',async()=>{
 const bytes=await readFile(new URL('../assets/crab.glb',import.meta.url));const {scene:template}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const world=id=>{const p=MODULE_POSES[id];return new T.Matrix4().compose(V(p.position),new T.Quaternion(...p.quaternion),new T.Vector3(1,1,1));};
 let routes=0,cameraHits=[],hatchSightHits=[];
 for(const source of Object.values(MODULES))for(const portal of source.portals){
  const destination=MODULES[portal.destination],r=physicalRoute(source.id,portal.id),reverse=destination.portals.find(p=>p.id===r.targetPortalId),sDoor=makePhysicalHatch(portal),dDoor=makePhysicalHatch(reverse);
  const globalToScene=new T.Matrix4().makeTranslation(0,source.floorY,0).multiply(world(source.id).invert()),sceneToGlobal=globalToScene.clone().invert(),sMatrix=globalToScene.clone().multiply(world(source.id)),dMatrix=globalToScene.clone().multiply(world(destination.id));
  const sampleRoute=t=>{const x=routeSample(r,t);return {point:V(x.point).applyMatrix4(globalToScene).toArray(),tangent:V(x.tangent).transformDirection(globalToScene).toArray(),up:V(x.up).transformDirection(globalToScene).toArray(),cabinFacing:V(x.cabinFacing??x.tangent).transformDirection(globalToScene).toArray()};};
  const actor=template.clone(true);actor.scale.setScalar(.8);actor.position.copy(V([sDoor.layout.approach.x,0,sDoor.layout.approach.z]).applyMatrix4(sMatrix));const rig=makeCrabRig(actor);attachCrabPhone(actor);
  const scene=new T.Scene(),gameCamera=new T.PerspectiveCamera(54,1.3),destGroup=new T.Group();destGroup.add(dDoor.group);sDoor.group.position.y+=source.floorY;scene.add(actor,sDoor.group);gameCamera.position.copy(actor.position).add(V([0,7.0,8.2]));gameCamera.lookAt(actor.position);
  const tr=makePhysicalPassengerSequence({route:r,source,destination,sourceDoor:sDoor,targetDoor:dDoor,sourcePosition:sDoor.layout.approach,sourceMatrix:sMatrix,destinationMatrix:dMatrix,sampleRoute,scene,gameCamera,avatar:actor,rig,destinationGroup:destGroup});
  try{for(const stage of tr.timeline.stages){
   for(let i=0;i<=20;i++){const s=tr.sample(stage.start+(stage.end-stage.start)*i/20,1.3);assert.equal(s.actorCount,1);assert.equal(actor.visible,true);assert.equal(actor.parent,scene);
    const cameraGlobal=s.camera.position.clone().applyMatrix4(sceneToGlobal);
    if(s.stage==='walk-in'||s.stage==='release'||s.stage==='walk-out'||s.stage==='settle'){
     scene.updateMatrixWorld(true);const target=actor.position.clone().add(V([0,.65,0]).applyQuaternion(actor.quaternion)),dir=target.clone().sub(s.camera.position),distance=dir.length();const ray=new T.Raycaster(s.camera.position,dir.normalize(),.06,distance-.08);
     const occluders=[...ray.intersectObjects([sDoor.group,dDoor.group,tr.cabin.root],true)].filter(h=>!h.object.material?.transparent);
     if(occluders.length)hatchSightHits.push({route:r.key,stage:s.stage,hit:occluders[0].object.name});
    }
    for(const m of Object.values(MODULES)){if(m.id===source.id||m.id===destination.id)continue;const p=fromWorld(m.id,cameraGlobal.toArray()),[w,d]=hullSize(m);if(Math.abs(p[0])<w/2&&Math.abs(p[2])<d/2&&p[1]>-.3&&p[1]<DOME_TOP[m.id])cameraHits.push({route:r.key,stage:s.stage,room:m.id,point:p});}
   }
   if(stage.end<tr.duration){const a=tr.sample(stage.end-.001,1.3),pa=a.camera.position.clone(),qa=a.camera.quaternion.clone(),aa=V(a.actorPosition),b=tr.sample(stage.end,1.3);
    assert.ok(pa.distanceTo(b.camera.position)<.003,r.portalId+' '+stage.stage+' camera seam');assert.ok(Math.abs(qa.dot(b.camera.quaternion))>1-1e-5,r.portalId+' '+stage.stage+' optical seam');assert.ok(aa.distanceTo(V(b.actorPosition))<.003,r.portalId+' '+stage.stage+' actor seam');}
  }
  if(r.kind==='tether'){
   const stage=tr.timeline.stages.find(s=>s.stage==='travel');
   for(let i=0;i<=100;i++){
    const t=i/100,elapsed=stage.start+(stage.end-stage.start)*t,s=tr.sample(elapsed,1.3);
    const f=passengerTravelFraction(r,t),frame=sampleRoute(f),bearing=tr.cabin.guideRoot;
    bearing.updateMatrixWorld(true);
    const axis=V([0,0,1]).transformDirection(bearing.matrixWorld);
    assert.ok(Math.abs(axis.dot(V(frame.tangent)))>1-1e-7,'gimbaled carriage really follows guide tangent');
    const expected=V(routeSample(r,f).point).add(V([2.07,0,0])).applyMatrix4(globalToScene),actual=bearing.getWorldPosition(new T.Vector3());
    assert.ok(actual.distanceTo(expected)<1e-6,'carriage centered on actual guide');
   }
   // A genuine rendered line-of-sight proof: actual opaque first-hit
   // triangles of three lifted feet and the fixed restraint are visible
   // through the sealed car's glazing in the low-g detail shot.
   for(const aspect of [.462,1.6]){
    const {camera}=tr.sample((stage.start+stage.end)/2,aspect);scene.updateMatrixWorld(true);const targets=[...['L','R'].flatMap(side=>Array.from({length:3},(_,i)=>actor.getObjectByName('Crab_foot_'+side+'_'+i))),tr.cabin.root.getObjectByName('Fixed gripping handle')],seen=[];
    for(const target of targets){const a=target.geometry.attributes.position,ix=target.geometry.index;let visible=false;
     for(let i=0;i<(ix?.count??a.count);i+=3){const points=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(a,ix?ix.getX(i+j):i+j).applyMatrix4(target.matrixWorld)),p=points[0].add(points[1]).add(points[2]).multiplyScalar(1/3),ndc=p.clone().project(camera);
      if(Math.abs(ndc.x)>.98||Math.abs(ndc.y)>.98||ndc.z< -1||ndc.z>1)continue;const direction=p.clone().sub(camera.position),distance=direction.length(),hits=new T.Raycaster(camera.position,direction.normalize(),.06,distance+.003).intersectObjects([actor,tr.cabin.root],true).filter(h=>!h.object.material?.transparent);
      if(hits[0]?.object===target){visible=true;break;}
     }if(visible)seen.push(target.name);
    }
    assert.ok(seen.filter(n=>n.startsWith('Crab_foot_')).length>=3&&seen.includes('Fixed gripping handle'),r.portalId+' actual low-g visible feet and restraint '+aspect+' '+seen.join(','));
    console.log('TETHER_ACTUAL_LOW_G_SIGHT',r.portalId,aspect,seen.join(','));
   }
   for(const aspect of [.462,1.6])for(const phase of [.30,.70]){
    const {camera}=tr.sample(stage.start+(stage.end-stage.start)*phase,aspect);camera.updateMatrixWorld(true);
    for(const m of Object.values(MODULES)){const [w,d]=hullSize(m);for(const x of [-w/2-.45,w/2+.45])for(const z of [-d/2-.45,d/2+.45])for(const y of [-.3,DOME_TOP[m.id]+.35]){const ndc=V(toWorld(m.id,[x,y,z])).applyMatrix4(globalToScene).project(camera);assert.ok(Math.abs(ndc.x)<.96&&Math.abs(ndc.y)<.96&&ndc.z>=-1&&ndc.z<=1,'both complete real cap hull envelopes visible in '+r.portalId+' '+aspect+' '+phase+' '+m.id+' '+ndc.toArray());}}
   }
  }
 const end=tr.sample(tr.duration,1.3),target=V([portal.arrival.x,0,portal.arrival.z]).applyMatrix4(dMatrix);assert.ok(V(end.actorPosition).distanceTo(target)<.001,r.portalId);
  assert.ok(end.complete);
  }finally{tr.dispose();}routes++;
 }
 console.log('PHYSICAL_CAMERA_OBB',JSON.stringify({routes,hits:cameraHits.length,first:cameraHits.slice(0,6)}));assert.equal(cameraHits.length,0,'camera must not pass through unrelated room envelope');
 console.log('PHYSICAL_HATCH_SIGHT',JSON.stringify({hits:hatchSightHits.length,first:hatchSightHits.slice(0,6)}));assert.equal(hatchSightHits.length,0,'walk-in, release and walk-out camera see the real crab through open hatches');assert.equal(routes,18);
});
