import * as T from 'three';
import {EXTERIOR_LAYOUT,travelSample} from './travel-cinematics.js';
import {makeCrabTransitScene} from '../../../src/crab-transit-scene.js';
import {passengerTimelineSample,transitWidening,travelEase} from './travel-sequence.js';
import {cameraPose,canonicalArrivalCamera,clearanceCurve,flightPose,applyTravelCamera} from './travel-camera.js';

const vec=a=>new T.Vector3(...a);
const lerp=(a,b,t)=>a.clone().lerp(b,t);
// Reuse the exact gameplay scene. Both local interiors temporarily share the
// same global registry, with only the target offset from the active local
// coordinate frame. No exported scene/camera swap or black fade occurs.
export function makePassengerTravelScene(route,crabTemplate,context){
 const {scene,camera:gameCamera,sourceGroup,destinationGroup,stationExterior,avatar,floorShadow,lightGroup,guideMesh,destination}=context;
 if(!scene||!gameCamera||!sourceGroup||!destinationGroup||!stationExterior||!avatar||!destination)throw Error('Missing shared station travel context');
 const origin=EXTERIOR_LAYOUT[route.source],target=EXTERIOR_LAYOUT[route.target],offset=[-origin[0],0,-origin[2]],destOffset=[target[0]-origin[0],0,target[2]-origin[2]];
 const startPose={position:gameCamera.position.toArray(),quaternion:gameCamera.quaternion.toArray(),fov:gameCamera.fov};
 const save={destinationPosition:destinationGroup.position.clone(),destinationParent:destinationGroup.parent,avatarPosition:avatar.position.clone(),avatarVisible:avatar.visible,shadowPosition:floorShadow?.position.clone(),shadowVisible:floorShadow?.visible,lightPosition:lightGroup?.position.clone(),guideVisible:guideMesh?.visible};
 const cabin=makeCrabTransitScene(crabTemplate),camera=new T.PerspectiveCamera(gameCamera.fov,gameCamera.aspect,.08,1250);
 const cabinRoot=cabin.cabinRoot;
 const startYaw=segmentYaw(route.points[0],route.points[1]),endYaw=segmentYaw(route.points.at(-2),route.points.at(-1));
 const cabinLight=new T.PointLight(0xffe3c9,5.5,4.5,2);cabinLight.position.set(0,1.85,-.6);cabinRoot.add(cabinLight);
 let disposed=false,projection=null;
 function segmentYaw(a,b){return Math.atan2(a[0]-b[0],a[2]-b[2]);}
 function setCabin(world,elapsed){
  // Orient each horizontal leg to its own pressure-tube axis. A wider
  // vertical shaft permits the cabin's smooth horizontal rotation.
  const u=travelEase(Math.max(0,Math.min(1,elapsed/route.duration))),turn=route.cross?travelEase((u-.32)/.36):0;
  const delta=Math.atan2(Math.sin(endYaw-startYaw),Math.cos(endYaw-startYaw)),yaw=startYaw+delta*turn;
  cabinRoot.rotation.y=yaw;
  // Cabin's actual footprint z=[−1.45,+2.65] is centred at +.60; its
  // independently measured radial cross section is centred at y=.80.
  const axisOffset=new T.Vector3(0,-.8,-.6).applyAxisAngle(new T.Vector3(0,1,0),yaw);
  cabinRoot.position.set(world[0]+offset[0],world[1],world[2]+offset[2]).add(axisOffset);cabinRoot.updateMatrixWorld(true);
 }
 const worldPoint=p=>cabinRoot.localToWorld(vec(p)).toArray();
 const localCamera=(phase,progress,aspect,wide=0)=>{
  const s=cabin.sample(phase,progress,aspect,{kind:route.kind,deckDelta:route.deckDelta});
  const p=[...s.cameraPosition],a=[...s.cameraAim];
  // Look continuously through the same pressure-conduit glazing. A widening
  // excursion lifts up and to one side; no separate exterior camera cut.
  p[0]+=19*wide;p[1]+=12*wide;p[2]-=16*wide;
  a[1]+=1.3*wide;
  return {pose:cameraPose(worldPoint(p),worldPoint(a),44+8*wide,aspect),grip:s.gripping,stage:s.stage};
 };
 function projectionFor(aspect){
  if(projection?.aspect===aspect)return projection;
  setCabin(route.start,0);const board=localCamera('board',0,aspect).pose;
  setCabin(route.end,route.duration);const exit=localCamera('exit',1,aspect).pose;
  const arrival=canonicalArrivalCamera(route.arrival,destination.floorY,aspect,destOffset);
  projection={aspect,board,exit,arrival,startCurve:clearanceCurve(startPose.position,board.position),endCurve:clearanceCurve(exit.position,arrival.position)};
  return projection;
 }
 function updateVisibility(stage,phase){
  // Approach/arrival keep one visible crab representation. The board/brace/
  // exit actor is a clone; the logical player remains at the source until commit.
  const stillSource=stage==='approach'&&phase<.64,atTarget=stage==='arrive'&&phase>=.32;
  avatar.visible=save.avatarVisible&&(stillSource||atTarget);
  cabin.crab.visible=!stillSource&&!atTarget;
  if(atTarget){avatar.position.set(route.arrival.x+destOffset[0],destination.floorY,route.arrival.z+destOffset[2]);if(floorShadow)floorShadow.position.set(route.arrival.x+destOffset[0],destination.floorY+.087,route.arrival.z+destOffset[2]);}
  else {avatar.position.copy(save.avatarPosition);if(floorShadow&&save.shadowPosition)floorShadow.position.copy(save.shadowPosition);}
  if(floorShadow)floorShadow.visible=!!save.shadowVisible&&(stillSource||atTarget);
 }
 function moveLighting(stage,phase,vehicle){
  if(!lightGroup||!save.lightPosition)return;
  const center=new T.Vector3(vehicle[0]+offset[0],vehicle[1]-2,vehicle[2]+offset[2]);
  const end=new T.Vector3(destOffset[0],destination.floorY,destOffset[2]);
  if(stage==='approach')lightGroup.position.copy(lerp(save.lightPosition,center,travelEase(phase)));
  else if(stage==='arrive')lightGroup.position.copy(lerp(center,end,travelEase(phase)));
  else lightGroup.position.copy(center);
 }
 function sample(elapsed,aspect){
  if(disposed)throw Error('Disposed passenger transit');
  const shot=passengerTimelineSample(route,elapsed),p=projectionFor(aspect);if(shot.complete)return shot;
  const vehicle=travelSample(route,shot.exteriorElapsed,aspect).vehicle;
  setCabin(vehicle,shot.exteriorElapsed);
  let pose,gripping=false,label=shot.label;
  if(shot.stage==='approach'){
   const local=localCamera('board',0,aspect);gripping=local.grip;pose=flightPose(startPose,p.board,p.startCurve,shot.phase);
  }else if(shot.stage==='board'){
   const local=localCamera('board',shot.phase,aspect);gripping=local.grip;pose=local.pose;
  }else if(shot.stage==='transit'){
   const wide=transitWidening(shot.phase),local=localCamera('brace',shot.phase,aspect,wide);gripping=local.grip;pose=local.pose;label=wide>.12?'In transit · reinforced conduit':'Bracing · left claw on handrail';
  }else if(shot.stage==='exit'){
   const local=localCamera('exit',shot.phase,aspect);gripping=local.grip;pose=local.pose;
  }else{
   const local=localCamera('exit',1,aspect);gripping=local.grip;pose=flightPose(p.exit,p.arrival,p.endCurve,shot.phase);
  }
  updateVisibility(shot.stage,shot.phase);moveLighting(shot.stage,shot.phase,vehicle);
  applyTravelCamera(camera,pose,aspect);
  return {...shot,label,scene,camera,gripping,visiblePassenger:cabin.crab.visible,visibleGameplayCrab:avatar.visible,vehicle};
 }
 function dispose(){
  if(disposed)return;disposed=true;
  try{cabin.dispose();}finally{
   destinationGroup.removeFromParent();destinationGroup.position.copy(save.destinationPosition);if(save.destinationParent)save.destinationParent.add(destinationGroup);
   avatar.position.copy(save.avatarPosition);avatar.visible=save.avatarVisible;
   if(floorShadow&&save.shadowPosition){floorShadow.position.copy(save.shadowPosition);floorShadow.visible=save.shadowVisible;}
   if(lightGroup&&save.lightPosition)lightGroup.position.copy(save.lightPosition);
   if(guideMesh)guideMesh.visible=save.guideVisible;
   stationExterior.setOmitted([route.source]);stationExterior.setHighlight?.(null);
  }
 }
 try{
  destinationGroup.position.set(destOffset[0],destination.floorY,destOffset[2]);scene.add(destinationGroup);scene.add(cabinRoot);
  stationExterior.setOmitted([route.source,route.target]);stationExterior.setHighlight?.(route);
  if(guideMesh)guideMesh.visible=false;projectionFor(gameCamera.aspect);setCabin(route.start,0);sample(0,gameCamera.aspect);
 }catch(error){dispose();throw error;}
 return {sample,dispose,cabin,scene,camera};
}
