import * as T from 'three';
import {makePhysicalTransitCabin,podStage,POD,POD_TIMING} from './physical-transit-cabin.js';
import {physicalWalkPath,sampleWalkPath,pathLength} from './physical-hatch.js';
import {crabPose,neutralState} from './crab-animation.js';
import {wideFov} from './skylight-camera.js';
import {tetherMidpointFraction} from './station-physical-layout.js';
const clamp=t=>Math.max(0,Math.min(1,t));
export const ease=t=>{t=clamp(t);return t*t*t*(t*(6*t-15)+10)};
// Keep the authored 18s tether timing and endpoint derivatives. A tiny,
// symmetric endpoint-flat correction aligns the restrained midpoint with the
// actual spin-axis crossing, not the approximate half-length of unequal bends.
export function passengerTravelFraction(route,phase,midpoint){
 const t=clamp(phase),p=ease(t);
 if(route.kind!=='tether')return p;
 const mid=midpoint??tetherMidpointFraction(route);
 // This bound keeps the corrected derivative positive throughout transit.
 if(!Number.isFinite(mid)||mid<.45||mid>.55)throw Error('Invalid tether midpoint');
 return p+(mid-.5)*64*t**3*(1-t)**3;
}
const v=p=>new T.Vector3(...p);

export function podQuaternion(tangent,up){
 const z=v(tangent).negate().normalize(),y=v(up).addScaledVector(z,-v(up).dot(z)).normalize();
 const x=new T.Vector3().crossVectors(y,z).normalize();
 return new T.Quaternion().setFromRotationMatrix(new T.Matrix4().makeBasis(x,y,z));
}
export function timeline(routeLength,approachLength,arrivalLength){
 const approach=Math.max(1.15,approachLength/1.7+.4),travel=Math.max(5,Math.min(18,routeLength/11)),settle=Math.max(1.55,arrivalLength/1.9+.5);
 const stages=[['approach',approach],['walk-in',POD_TIMING.entry],['grasp',POD_TIMING.grasp],['secure',POD_TIMING.secure],['travel',travel],['dock',POD_TIMING.doors],['release',POD_TIMING.release],['walk-out',POD_TIMING.exit],['settle',settle]];
 let time=0;const list=stages.map(([stage,d])=>({stage,start:time,end:time+=d*1000}));return {stages:list,duration:time};
}
export function timelineSample(line,elapsed){
 const t=Math.max(0,Math.min(line.duration,Number.isFinite(elapsed)?elapsed:0));
 const stage=line.stages.find(s=>t<s.end)??line.stages.at(-1);return {stage:stage.stage,phase:clamp((t-stage.start)/(stage.end-stage.start)),progress:t/line.duration,complete:t===line.duration};
}
// A presentation frame advances only a bounded amount of visible motion.
// 175 ms is one quarter of the existing shortest (.7 s) pressure stage.
// Slow rendering dilates playback rather than jumping over a physical stage;
// discarded wall-time debt is never caught up by unseen samples.
export const PASSENGER_FRAME_ADVANCE_MS=175;
export function startPassengerPlayback(now){
 if(!Number.isFinite(now))throw Error('Passenger playback requires a monotonic clock');
 return {elapsed:0,lastNow:now};
}
export function rebasePassengerPlayback(playback,now){
 return Number.isFinite(now)?{...playback,lastNow:Math.max(playback.lastNow,now)}:playback;
}
export function advancePassengerPlayback(playback,now,duration,visible=true){
 if(!Number.isFinite(now))return playback;
 if(!Number.isFinite(duration)||duration<=0||!Number.isFinite(playback.elapsed)||playback.elapsed<0||playback.elapsed>duration||!Number.isFinite(playback.lastNow))throw Error('Invalid passenger playback');
 const lastNow=Math.max(playback.lastNow,now),gap=lastNow-playback.lastNow;
 return {elapsed:visible?Math.min(duration,playback.elapsed+Math.min(PASSENGER_FRAME_ADVANCE_MS,gap)):playback.elapsed,lastNow};
}
export function samplePassengerPlayback(display,playback,now,aspect,visible=true){
 const next=advancePassengerPlayback(playback,now,display.duration,visible);
 return {playback:next,sample:display.sample(next.elapsed,aspect)};
}
function makePose(position,aim,up,fov,aspect){
 const c=new T.PerspectiveCamera(fov,aspect,.06,1250);c.position.copy(position);c.up.copy(up);c.lookAt(aim);return {position:c.position.clone(),quaternion:c.quaternion.clone(),fov};
}
function mixPose(a,b,t){const u=ease(t);return {position:a.position.clone().lerp(b.position,u),quaternion:a.quaternion.clone().slerp(b.quaternion,u),fov:a.fov+(b.fov-a.fov)*u};}
function canonicalPose(transfer,transform,aspect,outward){
 const zoom=10.7,pitch=.69,d=zoom*(aspect<.8?1.15:1),h=d*Math.sin(pitch),z=d*Math.cos(pitch),p=transfer.arrival;
 const position=v([p.x-outward[0]*z,Math.max(2.7,h),p.z-outward[2]*z]).applyMatrix4(transform),aim=v([p.x+outward[0]*2.45,.95,p.z+outward[2]*2.45]).applyMatrix4(transform),up=new T.Vector3(0,1,0).transformDirection(transform);
 return makePose(position,aim,up,wideFov(aspect),aspect);
}
function walkPose(distance,t){return crabPose({phase:distance*13,time:0,stride:Math.sin(Math.PI*clamp(t))**2,greeting:0});}
const labels={approach:'Approaching · opening dock hatch','walk-in':'Boarding · walking through the aligned hatch',grasp:'Boarding · reaching for handrail',secure:'Closing both pressure hatches',travel:'In transit · handrail secured',dock:'Docked · opening destination hatches',release:'Releasing grip · stowing handrail','walk-out':'Disembarking · walking through the aligned hatch',settle:'Arrival · walking to the destination'};
/**
 * Actual single-rig transfer. All supplied matrices map room local metres
 * (floor y=0) into one active scene; sampler returns the same exact physical
 * world-space path used by the pressure tube, with continuous endpoint frames.
 */
export function makePhysicalPassengerSequence({route,source,destination,sourceDoor,targetDoor,sourcePosition,sourceMatrix,destinationMatrix,sampleRoute,scene,gameCamera,avatar,rig,floorShadow,lightGroup,stationExterior,guideMesh,destinationGroup}){
 if(!avatar||!rig||!sourceDoor||!targetDoor||!scene||!gameCamera||!sampleRoute)throw Error('Physical transfer context incomplete');
 const sourceApproach=sourceDoor.layout.approach,targetApproach=targetDoor.layout.approach;
 const sourcePath=physicalWalkPath(source,sourcePosition,sourceApproach),targetPath=physicalWalkPath(destination,targetApproach,route.arrival);
 if(!sourcePath||!targetPath)throw Error('No collision-safe route to physical dock');
 const line=timeline(route.length,pathLength(sourcePath),pathLength(targetPath));
 const midpoint=route.kind==='tether'?tetherMidpointFraction(route):undefined;
 const cabin=makePhysicalTransitCabin({sealed:route.kind==='tether',guideSide:route.source==='habitat'?-1:1}),camera=new T.PerspectiveCamera(gameCamera.fov,gameCamera.aspect,.06,1250);
 const startPose={position:gameCamera.position.clone(),quaternion:gameCamera.quaternion.clone(),fov:gameCamera.fov};
 const old={avatarPosition:avatar.position.clone(),avatarQuaternion:avatar.quaternion.clone(),avatarVisible:avatar.visible,shadowPosition:floorShadow?.position.clone(),shadowQuaternion:floorShadow?.quaternion.clone(),shadowVisible:floorShadow?.visible,light:lightGroup?.position.clone(),guideVisible:guideMesh?.visible,destinationParent:destinationGroup?.parent,destinationMatrix:destinationGroup?.matrix.clone(),destinationAuto:destinationGroup?.matrixAutoUpdate,destPosition:destinationGroup?.position.clone(),destQuaternion:destinationGroup?.quaternion.clone(),destScale:destinationGroup?.scale.clone()};
 let disposed=false;
 const destinationQuat=new T.Quaternion().setFromRotationMatrix(destinationMatrix),sourceQuat=new T.Quaternion().setFromRotationMatrix(sourceMatrix);
 const floorUp=(qt)=>new T.Vector3(0,1,0).applyQuaternion(qt);
 function cabinFrame(f){
  const s=sampleRoute(f);const orientation=podQuaternion(s.cabinFacing??s.tangent,s.up),origin=v(s.point).addScaledVector(v(s.up),-POD.axisHeight);
  cabin.root.position.copy(origin);cabin.root.quaternion.copy(orientation);cabin.alignGuide(s.tangent,orientation);cabin.root.updateMatrixWorld(true);return {origin,orientation,up:floorUp(orientation),gRatio:s.gRatio};
 }
 const cabPose=(local,rotation,cab)=>({position:v(local).applyQuaternion(cab.orientation).add(cab.origin),quaternion:cab.orientation.clone().multiply(rotation)});
 const yawQ=y=>new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),y);
 function pathActor(path,matrix,basis,t,startRotation,endRotation){
  const u=ease(t),s=sampleWalkPath(path,u),pos=v([s.x,0,s.z]).applyMatrix4(matrix);
  let rotation=basis.clone().multiply(yawQ(s.yaw));
  if(startRotation&&t<.22)rotation=startRotation.clone().slerp(rotation,ease(t/.22));
  if(endRotation&&t>.78)rotation.slerp(endRotation,ease((t-.78)/.22));
  return {position:pos,quaternion:rotation,pose:walkPose(s.distance,t)};
 }
 function cabinCamera(cab,actor,offset,aspect,fov=49){
  const p=v(offset).applyQuaternion(cab.orientation).add(cab.origin),target=actor.position.clone().addScaledVector(cab.up,.67);
  return makePose(p,target,cab.up,aspect<.8?Math.min(84,fov+24):fov,aspect);
 }
 const rearOffset=[.70,1.80,5.8],sideOffset=[-.75,2.60,-1.25],frontOffset=[.70,1.80,-5.8];
 function updateActor(a,up){
  // One existing avatar, same parent throughout the trip; no clone, mask or teleport.
  avatar.position.copy(a.position);avatar.quaternion.copy(a.quaternion);avatar.visible=true;rig.apply(a.pose);avatar.updateMatrixWorld(true);
  let minFoot=Infinity;const point=new T.Vector3();for(const side of ['L','R'])for(let i=0;i<3;i++){const foot=avatar.getObjectByName('Crab_foot_'+side+'_'+i);if(!foot?.isMesh)continue;const attr=foot.geometry.attributes.position;for(let j=0;j<attr.count;j++)minFoot=Math.min(minFoot,point.fromBufferAttribute(attr,j).applyMatrix4(foot.matrixWorld).sub(a.position).dot(up));}
  if(minFoot<0)avatar.position.addScaledVector(up,-minFoot+.0005);
  // Match the physical floor in whichever room or moving car contains the actor.
  if(floorShadow){floorShadow.position.copy(a.position).addScaledVector(up,.087);floorShadow.quaternion.copy(a.quaternion).multiply(new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2));floorShadow.visible=!!old.shadowVisible;}
 }
 function sample(elapsed,aspect){
  if(disposed)throw Error('Physical passenger sequence disposed');
  const s=timelineSample(line,elapsed),{stage,phase:t}=s;
  let frame=0;if(stage==='travel')frame=passengerTravelFraction(route,t,midpoint);else if(['dock','release','walk-out','settle'].includes(stage))frame=1;
  const cab=cabinFrame(frame);let body,cam,pod;
  const cabinActor=(p)=>({...cabPose(p.position,new T.Quaternion(),cab),pose:p.pose});
  if(stage==='approach'){
   pod=podStage('dock-open',t,route);body=pathActor(sourcePath,sourceMatrix,sourceQuat,t,old.avatarQuaternion,cab.orientation);
   const b=cabinActor(podStage('walk-in',0,route));cam=mixPose(startPose,cabinCamera(cab,b,rearOffset,aspect),t);
  }else if(stage==='walk-in'){
   pod=podStage(stage,t,route);body=cabinActor(pod);cam=cabinCamera(cab,body,rearOffset,aspect);
  }else if(stage==='grasp'){
   pod=podStage(stage,t,route);body=cabinActor(pod);
   const off=v(rearOffset).lerp(v(sideOffset),ease(t)).toArray();cam=cabinCamera(cab,body,off,aspect,49-5*ease(t));
  }else if(stage==='secure'){
   pod=podStage(stage,t,route);body=cabinActor(pod);cam=cabinCamera(cab,body,sideOffset,aspect,44);
  }else if(stage==='travel'){
   pod=podStage(stage,t,route);body=cabinActor(pod);
   const wide=Math.sin(Math.PI*t)**2,off=v(sideOffset).add(v([-4,23,3]).multiplyScalar(wide)).toArray();
   if(route.kind==='tether'){
    // First reveal the real station at natural scale, then return for the
    // low-g restrained pose; no artificial scaling or sky replacement.
    const pulse=(x,center,width)=>{const d=Math.abs((x-center)/width);return d>=1?0:Math.cos(d*Math.PI/2)**4;},vista=Math.max(pulse(t,.30,.20),pulse(t,.70,.20)),close=pulse(t,.5,.17);
    const localUp=cab.up,across=new T.Vector3(1,0,0).applyQuaternion(cab.orientation),target=body.position.clone().addScaledVector(localUp,.67);
    const detail=cabinCamera(cab,body,[-2.7,1.4,-2.7],aspect,53),stationMid=v(sampleRoute(.5).point),far=stationMid.clone().addScaledVector(across,-Math.max(450,320/Math.max(.5,aspect)));
    const establishing=makePose(far,stationMid,new T.Vector3(0,1,0).applyQuaternion(sourceQuat),aspect<.8?78:65,aspect);
    cam=mixPose(cabinCamera(cab,body,off,aspect,44+10*wide),establishing,vista);
    cam=mixPose(cam,detail,close);
   }else cam=cabinCamera(cab,body,off,aspect,44+10*wide);
  }else if(stage==='dock'){
   pod=podStage(stage,t,route);body=cabinActor(pod);cam=cabinCamera(cab,body,v(sideOffset).lerp(v(frontOffset),ease(t)).toArray(),aspect,44+5*ease(t));
  }else if(stage==='release'||stage==='walk-out'){
   pod=podStage(stage,t,route);body=cabinActor(pod);cam=cabinCamera(cab,body,frontOffset,aspect);
  }else{
   const exiting=podStage('walk-out',1,route),a=cabinActor(exiting);
   pod=podStage('close',t,route);
   body=pathActor(targetPath,destinationMatrix,destinationQuat,t,cab.orientation,destinationQuat);
   cam=mixPose(cabinCamera(cab,a,frontOffset,aspect),canonicalPose(route,destinationMatrix,aspect,targetDoor.layout.outward),t);
  }
  cabin.apply(pod);
  sourceDoor.setOpen(pod.rear);targetDoor.setOpen(pod.front);
  const up=stage==='approach'?floorUp(sourceQuat):stage==='settle'?floorUp(destinationQuat):cab.up;
  updateActor(body,up);
  if(lightGroup)lightGroup.position.copy(body.position);
  camera.aspect=aspect;camera.fov=cam.fov;camera.position.copy(cam.position);camera.quaternion.copy(cam.quaternion);camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  return {...s,label:route.kind==='tether'&&stage==='travel'&&Number.isFinite(cab.gRatio)?'Tether shuttle · '+cab.gRatio.toFixed(1)+' g centrifugal · handrail secured':labels[stage],gRatio:cab.gRatio,scene,camera,gripping:pod.gripping,visiblePassenger:false,visibleGameplayCrab:true,actorCount:1,doors:{source:pod.rear,target:pod.front},actorPosition:avatar.position.toArray(),vehicle:cab.origin.toArray()};
 }
 function dispose(){
  if(disposed)return;disposed=true;try{cabin.dispose();}finally{sourceDoor.setOpen(0);targetDoor.setOpen(0);avatar.position.copy(old.avatarPosition);avatar.quaternion.copy(old.avatarQuaternion);avatar.visible=old.avatarVisible;
   if(floorShadow){floorShadow.position.copy(old.shadowPosition);floorShadow.quaternion.copy(old.shadowQuaternion);floorShadow.visible=old.shadowVisible;}
   if(lightGroup)lightGroup.position.copy(old.light);if(guideMesh)guideMesh.visible=old.guideVisible;
   if(destinationGroup){destinationGroup.removeFromParent();destinationGroup.matrixAutoUpdate=old.destinationAuto;destinationGroup.matrix.copy(old.destinationMatrix);destinationGroup.position.copy(old.destPosition);destinationGroup.quaternion.copy(old.destQuaternion);destinationGroup.scale.copy(old.destScale);if(old.destinationParent)old.destinationParent.add(destinationGroup);}
   stationExterior?.setOmitted([route.source]);stationExterior?.setHighlight(null);
  }
 }
 try{if(destinationGroup){destinationGroup.matrixAutoUpdate=false;destinationGroup.matrix.copy(destinationMatrix);scene.add(destinationGroup);}scene.add(cabin.root);
  stationExterior?.setOmitted([route.source,route.target]);stationExterior?.setHighlight(route);if(guideMesh)guideMesh.visible=false;sample(0,gameCamera.aspect);
 }catch(e){dispose();throw e;}
 return {sample,dispose,cabin,scene,camera,duration:line.duration,timeline:line};
}
