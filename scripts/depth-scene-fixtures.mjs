// Headless geometry audit uses the exact runtime constructors and assets.
// Canvas shims only supply texture pixels, never substitute mesh geometry.
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {MODULES} from '../src/station-modules.js';
import {CAP_LINKS} from '../src/station-cap-topology.js';
import {MODULE_POSES,physicalRoute,routeSample} from '../src/station-physical-layout.js';
import {cutDockFloor,mergeRoomCoplanarSurfaces} from '../src/dock-floor.js';
import {moduleRoom,connectionGeometry} from '../src/module-geometry.js';
import {makeStationMonitors,attachCrabPhone} from '../src/monitor-geometry.js';
import {makeBoardTV} from '../src/board-tv.js';
import {makeSeasonalDecor} from '../src/seasonal-decor.js';
import {makeHolograms} from '../src/holograms.js';
import {chooseDiscovery,guideRibbon} from '../src/discovery-guide.js';
import {scopePose,scopeNeutral,adjustScope} from '../src/skylight-camera.js';
import {makeTetherView} from '../src/tether-view.js';
import {createFloorShadow,makeStationMarker,makeGuideTrail} from '../src/floor-overlays.js';
import {makeCrabRig} from '../src/crab-rig.js';
import {crabPose,neutralState} from '../src/crab-animation.js';
import {makePhysicalStationExterior} from '../src/station-physical-exterior.js';
import {DISTANT_AUTHORED_IDS,distantAssetPath,makeDistantFurnishings} from '../src/distant-furnishings.js';
import {enhanceSurfaces} from '../src/surfaces.js';
import {makePhysicalPassengerSequence} from '../src/physical-passenger-sequence.js';
import {extractVisibleSurfaces,overlappingSurfaces,sampleCameraExposure,minimumPlaneGap,depthTolerance} from './depth-audit.mjs';
const V=a=>new T.Vector3(...a),UP=new T.Vector3(0,1,0),ONE=new T.Vector3(1,1,1);
const ctx=new Proxy({measureText:t=>({width:t.length*15}),createRadialGradient:()=>({addColorStop(){}}),createLinearGradient:()=>({addColorStop(){}})},{get:(o,k)=>o[k]??(()=>{})});
export async function withCanvas(fn){const saved=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>ctx})};try{return await fn()}finally{if(saved===undefined)delete globalThis.document;else globalThis.document=saved}}
const load=async rel=>{const b=await readFile(new URL('../'+rel,import.meta.url));return (await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;};
const loadDistant=async(exterior,compact)=>{const far=makeDistantFurnishings({shellGroups:exterior.shellGroups,compact,authoredModels:new Map(await Promise.all(DISTANT_AUTHORED_IDS.map(async id=>[id,await load(distantAssetPath(id).slice(1))])))}),cache=new Map();for(const {root}of far.modules.values())enhanceSurfaces(root,cache,1);const dispose=far.dispose;far.dispose=()=>{dispose();for(const t of cache.values()){t.map.dispose();t.surface.dispose();}};return far;};
const world=id=>{const p=MODULE_POSES[id];return new T.Matrix4().compose(V(p.position),new T.Quaternion(...p.quaternion),ONE)};
const setTransform=(o,m)=>{o.matrixAutoUpdate=false;o.matrix.copy(m);o.updateMatrixWorld(true);return o;};
const meshSet=root=>{const out=new Set();root.traverse(o=>{if(o.isMesh)out.add(o)});return out;};
const isUnder=(mesh,root)=>{for(let o=mesh;o;o=o.parent)if(o===root)return true;return false};
const safeOverlap=(a,b,e)=>a.min.x<=b.max.x+e&&a.max.x+e>=b.min.x&&a.min.y<=b.max.y+e&&a.max.y+e>=b.min.y&&a.min.z<=b.max.z+e&&a.max.z+e>=b.min.z;
const nearDynamic=(list,dynamic,tol)=>{const box=new T.Box3();for(const x of dynamic)box.union(x.box);return list.filter(x=>safeOverlap(x.box,box,tol))};
const camerasForRoom=m=>{const results=[];for(const [id,p] of [['spawn',m.spawn],...m.portals.map(p=>[p.id,p]),...m.stations.map(p=>[p.id,p])])for(const yaw of [0,Math.PI/2,Math.PI,Math.PI*1.5]){
  // Actual game camera's canonical zoom/pitch and near/far, in room-local metres.
  const c=new T.PerspectiveCamera(54,1.3,.08,1250),zoom=10.7,pitch=.69,d=zoom*Math.cos(pitch),h=zoom*Math.sin(pitch);
  c.position.set(p.x-Math.sin(yaw)*d,h,p.z+Math.cos(yaw)*d);c.lookAt(p.x+Math.sin(yaw)*2.45,.95,p.z-Math.cos(yaw)*2.45);c.updateMatrixWorld(true);
  results.push({label:id+' yaw '+yaw.toFixed(3),camera:c});
 }return results;};
export async function makeAuditFixtures({cutRooms=true}={}){
 const models=new Map(),template=await load('assets/crab.glb'),tvPanel=await load('assets/promenade-board-tv.glb');
 for(const m of Object.values(MODULES)){
  const model=m.kind==='blender'?await load('assets/observatory.glb'):m.kind==='expansion'?await load(m.asset.slice(2)):moduleRoom(m);
  if(cutRooms){cutDockFloor(model,m);mergeRoomCoplanarSurfaces(model);}
  const root=new T.Group();root.name='Module '+m.id;model.name='Actual room model · '+m.id;root.add(model);
  if(m.id==='observatory'){root.add(makeStationMonitors());makeHolograms(root);}
  let tv;if(m.id==='promenade'){tv=makeBoardTV(tvPanel);root.add(tv.root);}
  const connections=connectionGeometry(m);connections.name='Physical connections · '+m.id;root.add(connections);
  for(const p of [...m.stations,...m.portals])root.add(makeStationMarker(p,0xffb16a).group);
  models.set(m.id,{m,root,model,hatches:connections.userData.hatches,tv});
 }
 function avatar(){const root=template.clone(true);root.name='Actual gameplay crab';root.scale.setScalar(.8);const rig=makeCrabRig(root);attachCrabPhone(root);rig.apply(crabPose(neutralState()));return {root,rig};}
 return {models,avatar};
}
const scopeCameras=matrix=>{const cameras=[];for(const aspect of [1.3,.65])for(const lens of [1,.25])for(const [x,y] of [[0,0],[1,0],[-1,0],[0,1],[0,-1]]){
 const p=scopePose(adjustScope(scopeNeutral(),x,y,lens,aspect),aspect),c=new T.PerspectiveCamera(p.fov,aspect,.08,1250);
 c.position.copy(V(p.position).applyMatrix4(matrix));c.up.copy(V(p.up).transformDirection(matrix));c.lookAt(V(p.target).applyMatrix4(matrix));
 cameras.push({label:'skylight:'+aspect+':'+lens+':'+x+','+y,camera:c});
 }return cameras;};
const summary=(label,r,exposure)=>({label,meshCount:r.meshCount,componentCount:r.componentCount,triangleCount:r.triangleCount,planeTolerance:r.planeTolerance,minArea:r.minArea,results:r.results,contacts:r.contacts,hidden:r.hidden,alphaLayers:r.alphaLayers,culledOpposing:r.culledOpposing,numericEdgeContacts:r.numericEdgeContacts,boundaryCovered:r.boundaryCovered,...(exposure?{exposure}:{} )});
export async function auditStation({routePhases=[0,.5,1],sampleCameras=true,includeExterior=true,includeRoutes=true,includeRooms=true,cutRooms=true,routeFilter,onCase=()=>{}}={}){
 return withCanvas(async()=>{
 const {models,avatar}=await makeAuditFixtures({cutRooms}),reports=[];let routeCount=0;
 const add=(label,r,exposure)=>{const report=summary(label,r,exposure);reports.push(report);onCase(report);return report};
 // Static exact fixtures, all ten module interiors and all current seasonal packs.
 if(includeRooms)for(const {m,root,hatches,tv} of models.values()){
  setTransform(root,new T.Matrix4());
  const roomCameras=sampleCameras?camerasForRoom(m):[];
  const addRoom=(label,r,all)=>add(label,r,sampleCameras?sampleCameraExposure(r,all,roomCameras):undefined);
  const surfaces=extractVisibleSurfaces(root),r=overlappingSurfaces(root,{surfaces});
  addRoom('room:'+m.id+':normal',r,surfaces);
  const plan=chooseDiscovery(m,m.spawn,new Set()),guide=makeGuideTrail(guideRibbon(m.spawn,plan.path??[],.105)),shadow=createFloorShadow();
  if(plan.path?.length){root.add(guide);shadow.position.set(m.spawn.x,.087,m.spawn.z);root.add(shadow);root.updateMatrixWorld(true);const dynamic=[...extractVisibleSurfaces(guide),...extractVisibleSurfaces(shadow)],set=new Set(dynamic);
   const all=[...surfaces,...dynamic];addRoom('overlay:'+m.id,overlappingSurfaces(root,{surfaces:all,pairFilter:(a,b)=>set.has(a)||set.has(b)}),all);guide.removeFromParent();shadow.removeFromParent();
  }
  if(m.id==='observatory'){const skylight=makeTetherView({externalStructure:true});skylight.visible=true;root.add(skylight);root.updateMatrixWorld(true);const dynamic=extractVisibleSurfaces(skylight),set=new Set(dynamic);
   const all=[...surfaces,...dynamic],r=overlappingSurfaces(root,{surfaces:all,pairFilter:(a,b)=>set.has(a)||set.has(b)});add('skylight:'+m.id,r,sampleCameras?sampleCameraExposure(r,all,scopeCameras(new T.Matrix4())):undefined);skylight.removeFromParent();}

  for(const season of ['christmas','newyear']){
   const decor=makeSeasonalDecor(m,season);root.add(decor);root.updateMatrixWorld(true);
   const dynamic=extractVisibleSurfaces(decor),dynamicSet=new Set(dynamic),all=[...surfaces,...dynamic];
   addRoom('season:'+m.id+':'+season,overlappingSurfaces(root,{surfaces:all,pairFilter:(a,b)=>dynamicSet.has(a)||dynamicSet.has(b)}),all);
   decor.removeFromParent();
  }
  const moving=new Set([...hatches.values()].flatMap(h=>[...meshSet(h.group)])),fixed=surfaces.filter(s=>!moving.has(s.mesh));
  for(const phase of [.25,.5,.75,1]){
   for(const h of hatches.values())h.setOpen(phase);root.updateMatrixWorld(true);
   const movingSurfaces=extractVisibleSurfaces(root,{filterMesh:o=>moving.has(o)}),movingSet=new Set(movingSurfaces),all=[...fixed,...movingSurfaces];
   addRoom('hatches:'+m.id+':'+phase,overlappingSurfaces(root,{surfaces:all,pairFilter:(a,b)=>movingSet.has(a)||movingSet.has(b)}),all);
  }
  for(const h of hatches.values())h.setOpen(0);
  if(tv){
   const tvMesh=meshSet(tv.root),fixed=surfaces.filter(s=>!tvMesh.has(s.mesh));
   // Exact phase breakpoints plus interior hinge/cover/lift samples.
   for(const phase of [.075,.15,.305,.46,.60,.73,.86,.96,1]){
    tv.update(phase);root.updateMatrixWorld(true);const dynamic=extractVisibleSurfaces(root,{filterMesh:o=>tvMesh.has(o)}),set=new Set(dynamic),all=[...fixed,...dynamic];
    addRoom('board-TV:'+phase,overlappingSurfaces(root,{surfaces:all,pairFilter:(a,b)=>set.has(a)||set.has(b)}),all);
   }tv.update(0);
  }
 }
 // Actual exterior high and compact geometry, both caps, tubes and 400 m tether.
 let exterior=null,exteriorFurnishings=null,exteriorSurfaces=[];
 if(includeExterior){
  for(const compact of [false,true]){
   const e=makePhysicalStationExterior({includeInhabited:true,includeCounterweight:true,includeTether:true,compact}),far=await loadDistant(e,compact);
   // Check both actual rendered LOD bounds. Full detail is the conservative
   // superset retained for dynamic route/remote pairs; core-only is separate.
   for(const v of far.modules.values())v.detail.visible=false;
   add('exterior:'+(compact?'compact':'desktop')+':core',overlappingSurfaces(e.group));
   for(const v of far.modules.values())v.detail.visible=true;
   const surfaces=extractVisibleSurfaces(e.group);
   add('exterior:'+(compact?'compact':'desktop'),overlappingSurfaces(e.group,{surfaces}));
   if(!compact){exterior=e;exteriorFurnishings=far;exteriorSurfaces=surfaces;}else{far.dispose();e.dispose();}

  }
 }
 // The real rig (including phone) in representative idle/stride/greet/blink poses.
 const actor=avatar();for(const pose of [neutralState(),{phase:0,time:1,stride:1,greeting:0},{phase:Math.PI/2,time:1,stride:1,greeting:0},{phase:Math.PI,time:1,stride:1,greeting:0},{phase:3*Math.PI/2,time:1,stride:1,greeting:0},{phase:0,time:4.72,stride:0,greeting:.675}]){
  actor.rig.apply(crabPose(pose));add('crab:'+JSON.stringify(pose),overlappingSurfaces(actor.root));
 }
 if(includeRoutes)for(const source of Object.values(MODULES))for(const portal of source.portals){
  if(routeFilter&&!routeFilter(source,portal))continue;
  const dest=MODULES[portal.destination],route=physicalRoute(source.id,portal.id),s=models.get(source.id),d=models.get(dest.id),sourceDoor=s.hatches.get(portal.id),targetDoor=d.hatches.get(route.targetPortalId);
  // Canonical-global rigid frame is equivalent to the actual source-local view;
  // no room, cabin or tube is translated independently or inferred from a screenshot.
  const srcMatrix=world(source.id),dstMatrix=world(dest.id),scene=new T.Scene();scene.name='Physical route '+source.id+' to '+dest.id;
  setTransform(s.root,srcMatrix);setTransform(d.root,dstMatrix);scene.add(s.root);
  const crab=avatar(),shadow=createFloorShadow();scene.add(crab.root,shadow);
  crab.root.position.copy(V([sourceDoor.layout.approach.x,0,sourceDoor.layout.approach.z]).applyMatrix4(srcMatrix));
  const gameCamera=new T.PerspectiveCamera(54,1.3,.08,1250);gameCamera.position.copy(crab.root.position).add(V([0,7,8.2]));gameCamera.lookAt(crab.root.position);
  const transfer=makePhysicalPassengerSequence({route,source,destination:dest,sourceDoor,targetDoor,sourcePosition:sourceDoor.layout.approach,sourceMatrix:srcMatrix,destinationMatrix:dstMatrix,sampleRoute:f=>routeSample(route,f),scene,gameCamera,avatar:crab.root,rig:crab.rig,floorShadow:shadow,destinationGroup:d.root});
  try{
   const moving=new Set([...meshSet(crab.root),shadow,...meshSet(sourceDoor.group),...meshSet(targetDoor.group),...meshSet(transfer.cabin.root)]);
   scene.updateMatrixWorld(true);
   const visibleExterior=exteriorSurfaces.filter(x=>!(exterior&&[source.id,dest.id].some(id=>isUnder(x.mesh,exterior.shellGroups.get(id))||isUnder(x.mesh,exterior.supportGroups.get(id)))));
   // The selected route changes the material of existing flange meshes;
   // it does not create or reveal duplicate geometry.
   if(exterior){exterior.setHighlight(route);exterior.group.updateMatrixWorld(true);}
   const staticSurfaces=[...extractVisibleSurfaces(scene,{filterMesh:o=>!moving.has(o)}),...visibleExterior];
   // Audit all stage boundaries and selected interiors in every directed route.
   // Static/static room and exterior pairs were already checked in their own frames.
   for(const stage of transfer.timeline.stages)for(const phase of (route.kind==='tether'&&stage.stage==='travel'?[...new Set([...routePhases,.25,.30,.40,.45,.55,.60,.70,.75])].sort((a,b)=>a-b):routePhases)){
    const elapsed=phase===1?(stage.end===transfer.duration?transfer.duration:stage.end-1e-5):stage.start+(stage.end-stage.start)*phase;
    const sample=transfer.sample(elapsed,1.3);scene.updateMatrixWorld(true);
    const dynamic=extractVisibleSurfaces(scene,{filterMesh:o=>moving.has(o)}),set=new Set(dynamic),tol=depthTolerance({near:sample.camera.near,far:sample.camera.far,distance:32});
    const all=[...nearDynamic(staticSurfaces,dynamic,tol),...dynamic],r=overlappingSurfaces(scene,{surfaces:all,planeTolerance:tol,pairFilter:(a,b)=>set.has(a)||set.has(b)});
    add('route:'+source.id+'->'+dest.id+':'+stage.stage+':'+phase,r,sampleCameras?sampleCameraExposure(r,all,[{label:sample.stage+' '+phase,camera:sample.camera}]):undefined);
   }routeCount++;
  }finally{transfer.dispose();s.root.removeFromParent();d.root.removeFromParent();}
 }
 exteriorFurnishings?.dispose();exterior?.dispose();
 if(models.size!==10||includeRoutes&&!routeFilter&&routeCount!==2*CAP_LINKS.length)throw Error('Incomplete Observatory module/route inventory');
 return {scope:{roomCount:includeRooms?models.size:0,loadedModuleCount:models.size,routeCount,routePhases,exteriorProfiles:includeExterior?2:0,distantLodProfiles:includeExterior?4:0,minimumPlaneGap,exposure:'actual sampled camera first-hit rays; unsampled/unproven are not cleared'},reports};
 });
}

// Exact camera samples for static external geometry, not an invented orbit.
// Route cameras come from the same passenger sequence used by the app; the
// skylight uses its actual lens/aim limits. Active shell visibility matches
// the application, and actual room/pod geometry participates as occluders.
export async function auditExteriorExposure({compact=false,onCamera=()=>{}}={}){
 return withCanvas(async()=>{
 const {models,avatar}=await makeAuditFixtures(),exterior=makePhysicalStationExterior({includeInhabited:true,includeCounterweight:true,includeTether:true,compact}),far=await loadDistant(exterior,compact),surfaces=extractVisibleSurfaces(exterior.group),report=overlappingSurfaces(exterior.group,{surfaces});
 let cameraCount=0,remaining=report.results,exposed=[];
 const sampleOne=pose=>{
  pose.camera.updateMatrixWorld(true);
  if(![...pose.camera.matrixWorld.elements,...pose.camera.projectionMatrix.elements].every(Number.isFinite))throw Error('Invalid actual exterior camera '+pose.label);
  cameraCount++;onCamera(pose.label);
  far.update(pose.camera,pose.camera.aspect<.8?844:900);
  if(!remaining.length)return;
  const omitted=new Set(pose.omitMeshes??[]);for(const {detail}of far.modules.values())if(!detail.visible)for(const m of meshSet(detail))omitted.add(m);pose={...pose,omitMeshes:omitted};
  const r=sampleCameraExposure({...report,results:remaining},surfaces,[pose],{maxSamples:1});exposed.push(...r.exposed);
  remaining=r.unproven.map(({cameraSamples,...finding})=>finding);
 };
 const observer=models.get('observatory'),observerMatrix=world('observatory');setTransform(observer.root,observerMatrix);observer.root.updateMatrixWorld(true);
 const glass=makeTetherView({externalStructure:true});glass.visible=true;setTransform(glass,observerMatrix);
 const scopeOccluders=remaining.length?[...extractVisibleSurfaces(observer.root),...extractVisibleSurfaces(glass)]:[],scopeOmitted=new Set([...meshSet(exterior.shellGroups.get('observatory')),...meshSet(exterior.supportGroups.get('observatory'))]);
 for(const p of scopeCameras(observerMatrix))sampleOne({...p,omitMeshes:scopeOmitted,extraOccluders:scopeOccluders});
 for(const source of Object.values(MODULES))for(const portal of source.portals){
  const dest=MODULES[portal.destination],route=physicalRoute(source.id,portal.id),s=models.get(source.id),d=models.get(dest.id),sourceDoor=s.hatches.get(portal.id),targetDoor=d.hatches.get(route.targetPortalId);
  const srcMatrix=world(source.id),dstMatrix=world(dest.id),scene=new T.Scene();scene.name='Exterior exposure '+source.id+' to '+dest.id;
  setTransform(s.root,srcMatrix);setTransform(d.root,dstMatrix);scene.add(s.root);
  const crab=avatar(),shadow=createFloorShadow();scene.add(crab.root,shadow);crab.root.position.copy(V([sourceDoor.layout.approach.x,0,sourceDoor.layout.approach.z]).applyMatrix4(srcMatrix));
  const gameCamera=new T.PerspectiveCamera(54,1.3,.08,1250);gameCamera.position.copy(crab.root.position).add(V([0,7,8.2]));gameCamera.lookAt(crab.root.position);
  const transfer=makePhysicalPassengerSequence({route,source,destination:dest,sourceDoor,targetDoor,sourcePosition:sourceDoor.layout.approach,sourceMatrix:srcMatrix,destinationMatrix:dstMatrix,sampleRoute:f=>routeSample(route,f),scene,gameCamera,avatar:crab.root,rig:crab.rig,floorShadow:shadow,destinationGroup:d.root});
  const omitted=new Set([source.id,dest.id].flatMap(id=>[...meshSet(exterior.shellGroups.get(id)),...meshSet(exterior.supportGroups.get(id))]));
  try{for(const stage of transfer.timeline.stages.filter(s=>['travel','approach','settle'].includes(s.stage)))for(const phase of stage.stage==='travel'?(route.kind==='tether'?[.25,.30,.40,.45,.5,.55,.60,.70,.75]:[.25,.5,.75]):[.5]){
   const sample=transfer.sample(stage.start+(stage.end-stage.start)*phase,1.3);scene.updateMatrixWorld(true);
   // Keep the exact room/pod/avatar geometry, bounded to camera-relevant
   // distances in the later ray broadphase. Capture snapshots before reuse.
   const extraOccluders=remaining.length?extractVisibleSurfaces(scene):[];
   const c=sample.camera.clone();c.updateMatrixWorld(true);
   sampleOne({label:'route:'+source.id+'->'+dest.id+':'+stage.stage+':'+phase,camera:c,omitMeshes:omitted,extraOccluders});
  }}finally{transfer.dispose();s.root.removeFromParent();d.root.removeFromParent();}
 }
 // One visible ray suffices to establish a real rendered overlap; uncertain
 // candidates retain their original coordinates and are NOT considered fixed.
 if(cameraCount!==20+2*CAP_LINKS.length*5+12)throw Error('Incomplete exterior camera inventory '+cameraCount);
 const exposure={exposed,unproven:remaining.map(finding=>({...finding,cameraSamples:[]}))};
 far.dispose();exterior.dispose();return {cameraCount,...summary('exterior camera sweep '+(compact?'compact':'desktop'),report,exposure)};
 });
}
