// Execute the actual app setup/update/toggle functions with real Three.js cameras.
// No compositor, physical device or synthetic browser-event claims.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {scopeNeutral,scopePose,adjustScope,wideFov,SKYLIGHT_TARGET,SKYLIGHT_EYE,transitionSample,
 startScopeFlight,redirectScopeFlight,rebaseScopeFlight,advanceScopeFlight,makeScopeSegment,sampleScopeSegment,easing,SCOPE_FLIGHT} from '../src/skylight-camera.js';
const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
const extract=(name,next)=>{const i=app.indexOf('function '+name+'('),j=app.indexOf(next,i);assert.ok(i>=0&&j>i,name);return app.slice(i,j);};
const v=a=>new T.Vector3(...a),q=a=>new T.Quaternion(...a);
function harness(aspect=1.6,{position=[0,4.7],yaw=0,pitch=.69,zoom=10.7}={}){
 const camera=new T.PerspectiveCamera(wideFov(aspect),aspect,.08,1250),ids=new Map();
 const get=id=>{if(!ids.has(id))ids.set(id,{classList:{toggle(){}},setAttribute(){},textContent:''});return ids.get(id);};
 const c={THREE:T,camera,poseCamera:new T.PerspectiveCamera(),targetCamera:new T.Vector3(),targetLook:new T.Vector3(),targetFov:54,
  currentModule:{id:'observatory',floorY:0},pos:{x:position[0],z:position[1]},yaw,pitch,zoom,
  skylight:false,scope:scopeNeutral(),dialog:false,tetherView:{visible:false},jump:{airborne:false},
  jumpRequested:false,cameraInitialized:false,cameraTransition:null,reducedMotion:{matches:false},document:{hidden:false},
  performance:{now:()=>c.now},now:0,$:get,clearInputs(){},syncScopeButton(){},canvas:{focus(){}},
  scopeNeutral,scopePose,adjustScope,wideFov,startScopeFlight,redirectScopeFlight,rebaseScopeFlight,advanceScopeFlight};
 runInNewContext(extract('toggleSkylight',"$('skylight-button').addEventListener")+'\n'+extract('setupView','function interpolateAngle('),c);
 const pose=()=>({time:c.now,position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov});
 c.updateCamera(0,0);
 return {c,pose,toggle(){c.toggleSkylight()},step(ms){c.now+=ms;c.updateCamera(c.now,Math.min(.075,ms/1000));return pose();},target(){c.setupView();return {position:c.targetCamera.toArray(),quaternion:c.poseCamera.quaternion.toArray(),fov:c.targetFov};}};
}
function omega(previous,next,dt){
 const d=q(next).multiply(q(previous).invert()).normalize();if(d.w<0)d.set(-d.x,-d.y,-d.z,-d.w);
 const sin=Math.hypot(d.x,d.y,d.z),angle=2*Math.atan2(sin,d.w);
 return sin<1e-12?new T.Vector3():new T.Vector3(d.x,d.y,d.z).multiplyScalar(angle/(sin*dt));
}
function measures(frames){
 let vel=new T.Vector3(),ang=new T.Vector3(),fovV=0,distance=0,maxV=0,maxA=0,maxW=0,maxWA=0,maxF=0,maxFA=0;
 for(let i=1;i<frames.length;i++){
  const before=frames[i-1],after=frames[i],dt=(after.time-before.time)/1000;assert.ok(dt>0);
  const delta=v(after.position).sub(v(before.position)),nextV=delta.clone().divideScalar(dt),nextW=omega(before.quaternion,after.quaternion,dt),nextF=(after.fov-before.fov)/dt;
  distance+=delta.length();maxV=Math.max(maxV,nextV.length());maxA=Math.max(maxA,nextV.clone().sub(vel).length()/dt);
  maxW=Math.max(maxW,nextW.length());maxWA=Math.max(maxWA,nextW.clone().sub(ang).length()/dt);maxF=Math.max(maxF,Math.abs(nextF));maxFA=Math.max(maxFA,Math.abs(nextF-fovV)/dt);
  vel=nextV;ang=nextW;fovV=nextF;
 }
 return {maxV,maxA,maxW,maxWA,maxF,maxFA,distance,durationMs:frames.at(-1).time-frames[0].time};
}
function clearance(frames){
 for(let i=1;i<frames.length;i++){
  const a=frames[i-1].position,b=frames[i].position;
  // Continuous curve crossings are tested independently below; the conservative
  // frame margin also keeps adjacent rendered endpoints above clearance.
  if(Math.hypot(a[0]-b[0],a[2]-b[2])>1e-7)
   assert.ok(Math.min(a[1],b[1]) >=SCOPE_FLIGHT.clearance-1e-8,'lateral camera motion below equipment clearance');
 }
}
function bound(m,braking=false){
 const b=SCOPE_FLIGHT,live=typeof braking==='number',clockA=braking?1.875/((live?braking:b.brakeMs)/1000):0,patch=live?b.retargetOpticalBudget:0;
 assert.ok(m.maxV<=b.peakSpeed+.1,'camera speed budget '+m.maxV);
 assert.ok(m.maxA<=b.peakAcceleration+b.peakSpeed*clockA+2,'camera acceleration budget '+m.maxA);
 assert.ok(m.maxW<=b.peakAngularSpeed*(1+patch)+.02,'camera angular speed '+m.maxW);
 assert.ok(m.maxWA<=b.peakAngularAcceleration*(1+patch)+b.peakAngularSpeed*clockA+.2,'camera angular acceleration '+m.maxWA);
 assert.ok(m.maxF<=b.peakFovSpeed*(1+patch)+.1,'lens slew '+m.maxF);
 assert.ok(m.maxFA<=b.peakFovAcceleration*(1+patch)+b.peakFovSpeed*clockA+2,'lens acceleration '+m.maxFA);
}
function endpoint(h,expected){
 const x=h.pose();assert.ok(v(x.position).distanceTo(v(expected.position))<1e-8);
 assert.ok(q(x.quaternion).angleTo(q(expected.quaternion))<1e-6);assert.ok(Math.abs(x.fov-expected.fov)<1e-8);
}
function screenMotion(frames,aspect){
 const camera=new T.PerspectiveCamera(54,aspect,.08,1250);let prior=null,visiblePairs=0,maxNdcSpeed=0;
 for(const frame of frames){camera.position.fromArray(frame.position);camera.quaternion.fromArray(frame.quaternion);camera.fov=frame.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);
  const point=v(SKYLIGHT_TARGET).project(camera),visible=Math.abs(point.x)<=1&&Math.abs(point.y)<=1&&Math.abs(point.z)<=1;
  if(visible&&prior?.visible){visiblePairs++;maxNdcSpeed=Math.max(maxNdcSpeed,Math.hypot(point.x-prior.point.x,point.y-prior.point.y)/((frame.time-prior.time)/1000));}
  prior={point,visible,time:frame.time};
 }
 return {visiblePairs,maxNdcSpeed};
}
function frameTargetProjection(h){
 const {camera}=h.c;camera.updateMatrixWorld(true);
 const t=v(SKYLIGHT_TARGET).project(camera);return {x:t.x,y:t.y,z:t.z};
}
function runFlight(h,step,actions=()=>{}){
 const frames=[h.pose()];let i=0;while(h.c.cameraTransition&&i++<1600){actions(h,i,frames);frames.push(h.step(typeof step==='function'?step(i):step));}
 assert.ok(!h.c.cameraTransition,'flight must finish');return frames;
}
function legacyFrames(start,end,rate){
 const frames=[{...start,time:0}];
 for(let i=1;i<=Math.ceil(1600*rate/1000);i++){
  const t=i*1000/rate,s=transitionSample(start.position,end.position,0,t);
  frames.push({position:s.position,quaternion:q(start.quaternion).slerp(q(end.quaternion),s.blend).toArray(),fov:T.MathUtils.lerp(start.fov,end.fov,s.blend),time:t});
 }return frames;
}
test('actual desktop/portrait app flight quantifies lower speed, acceleration and optical rate at 30/60/120 Hz',()=>{
 for(const aspect of [1.6,.462])for(const rate of [30,60,120]){
  const h=harness(aspect),start=h.pose();h.toggle();const target=h.target(),legacy=legacyFrames(start,target,rate),old=measures(legacy),frames=runFlight(h,1000/rate),next=measures(frames);
  bound(next);clearance(frames);endpoint(h,target);assert.ok(h.c.tetherView.visible);
  assert.ok(next.maxA<old.maxA*.25,'at least 75% reduction in representative peak translation acceleration');
  assert.ok(next.maxV<old.maxV*.60);assert.ok(next.maxW<old.maxW*.60);
  assert.ok(next.durationMs<=4200,'default shot remains bounded');
  const projected=frameTargetProjection(h);assert.ok(Math.abs(projected.x)<1e-6&&Math.abs(projected.y)<1e-6,'centered actual opposite target');
  const oldScreen=screenMotion(legacy,aspect),newScreen=screenMotion(frames,aspect);assert.ok(oldScreen.visiblePairs>0&&newScreen.visiblePairs>0);assert.ok(newScreen.maxNdcSpeed<oldScreen.maxNdcSpeed*.70,"bounded visible target screen speed");
  console.log('SKYLIGHT_FLIGHT_TRACE',JSON.stringify({aspect,rate,legacy:old,candidate:next,legacyScreenMotion:oldScreen,newScreenMotion:newScreen,finalTargetNdc:projected}));
  h.toggle();const back=h.target(),returnFrames=runFlight(h,1000/rate);bound(measures(returnFrames));clearance(returnFrames);endpoint(h,back);assert.equal(h.c.tetherView.visible,false);
 }
});
test('actual flight reverses without discontinuous stop; both new target and aperture recover',()=>{
 for(const rate of [30,60,120])for(const reverseAt of [350,1450,2600]){
  const h=harness(),initial=h.pose();h.toggle();let reversed=false;
  const frames=runFlight(h,1000/rate,(h)=>{if(!reversed&&h.c.now>=reverseAt){const before=h.pose();h.toggle();assert.deepEqual(h.pose(),before);reversed=true;}});
  assert.ok(reversed);clearance(frames);bound(measures(frames),true);endpoint(h,initial);assert.equal(h.c.tetherView.visible,false);
  console.log('SKYLIGHT_REVERSAL_TRACE',JSON.stringify({rate,reverseAt,...measures(frames)}));
 }
});
test('actual in-flight optical input and aspect change converge to latest target, with bounded angular/optical rates',()=>{
 const h=harness();h.toggle();let edited=false,aimDuringBrake=false;
 const frames=runFlight(h,1000/60,(h)=>{if(!edited&&h.c.now>=900){h.c.camera.aspect=.462;h.c.scope=adjustScope(h.c.scope,.12,-.08,.25,.462);edited=true;}const s=h.c.cameraTransition;if(s.brake?.optics){const old=sampleScopeSegment(s.segment,s.elapsed),target=h.target();if(q(old.quaternion).angleTo(q(target.quaternion))-q(h.pose().quaternion).angleTo(q(target.quaternion))>.002)aimDuringBrake=true;}});
 assert.ok(edited);bound(measures(frames),SCOPE_FLIGHT.retargetBrakeMs);clearance(frames);endpoint(h,h.target());
 assert.equal(h.c.camera.fov,16);const center=frameTargetProjection(h);assert.ok(Math.abs(center.x)<1&&Math.abs(center.y)<1);
 const p=scopePose(h.c.scope,.462),f=(4.36-p.position[1])/(p.target[1]-p.position[1]);assert.ok(Math.hypot(p.position[0]+f*(p.target[0]-p.position[0]),p.position[2]+f*(p.target[2]-p.position[2]))<1.57);
 const first=frames.find(x=>x.time>900&&Math.abs(x.fov-54)>.1);assert.ok(first&&first.time<1050,'new optics must visibly begin responding during brake');
 assert.ok(aimDuringBrake,'new requested aim contributes visible orientation during brake');
 console.log('SKYLIGHT_RETARGET_TRACE',JSON.stringify({firstOpticalResponseMs:first.time-900,...measures(frames),finalTargetNdc:center}));
});
test('optical retarget across the antipodal shortest-arc branch is continuous; reselecting that arc fails',()=>{
 const pose=angle=>({position:[0,7,0],quaternion:new T.Quaternion().setFromAxisAngle(new T.Vector3(0,0,1),angle).toArray(),fov:54});
 const initial=pose(0),first=pose(3.1);let state=startScopeFlight(initial,0),now=0,p=initial;const dt=1000/120,frames=[{...p,time:now}];
 for(let i=0;i<100;i++){now+=dt;const n=advanceScopeFlight(state,first,now);state=n.state;p=n.pose;frames.push({...p,time:now});}
 const newest=pose(2*Math.atan2(p.quaternion[2],p.quaternion[3])-Math.PI+.18),injected=[...frames];
 for(let i=0;i<40;i++){
  now+=dt;const n=advanceScopeFlight(state,newest,now);state=n.state;p=n.pose;frames.push({...p,time:now});
  // Reproduce the known defective moving-base shortest-arc branch selection.
  let bad=p;
  if(state?.brake?.optics){const base=sampleScopeSegment(state.segment,state.elapsed),b=state.brake;bad={...p,quaternion:q(base.quaternion).slerp(q(b.optics.target.quaternion),b.optics.angle*easing(b.elapsed/b.duration)).toArray()};}
  injected.push({...bad,time:now});
 }
 bound(measures(frames),SCOPE_FLIGHT.retargetBrakeMs);
 assert.throws(()=>bound(measures(injected),SCOPE_FLIGHT.retargetBrakeMs),/camera angular speed|camera angular acceleration/);
 console.log('SKYLIGHT_ANTIPODAL_TRACE',JSON.stringify({actual:measures(frames),injected:measures(injected)}));
});
test('playhead ignores long wall-clock debt, hidden frames, backwards clocks; reduced motion remains instant',()=>{
 const h=harness();h.toggle();h.step(16);const prev=h.pose(),old=h.c.cameraTransition.elapsed;h.step(2000);
 assert.ok(h.c.cameraTransition.elapsed-old<=SCOPE_FLIGHT.visibleAdvanceMs);assert.ok(v(h.pose().position).distanceTo(v(prev.position))<=SCOPE_FLIGHT.peakSpeed*SCOPE_FLIGHT.visibleAdvanceMs/1000+1e-6);
 h.c.document.hidden=true;h.c.cameraTransition=rebaseScopeFlight(h.c.cameraTransition,h.c.now);const hidden=h.pose();h.step(10000);
 assert.deepEqual(h.pose().position,hidden.position);assert.deepEqual(h.pose().quaternion,hidden.quaternion);
 h.c.document.hidden=false;h.c.cameraTransition=rebaseScopeFlight(h.c.cameraTransition,h.c.now);h.step(16);
 assert.ok(v(h.pose().position).distanceTo(v(hidden.position))<.2);
 const state=h.c.cameraTransition,back=advanceScopeFlight(state,h.target(),h.c.now-100);assert.equal(back.state.elapsed,state.elapsed);
 h.c.reducedMotion.matches=true;h.step(16);assert.equal(h.c.cameraTransition,null);endpoint(h,h.target());h.toggle();assert.equal(h.c.cameraTransition,null);assert.equal(h.c.tetherView.visible,false);
 assert.match(app,/if\(cameraTransition\)cameraTransition=rebaseScopeFlight\(cameraTransition,now\)/);
 assert.match(app,/visible:!document.hidden,reducedMotion:reducedMotion.matches/);
});
test('continuous production corridor is C2 and clearance-safe for offset, elevated, near-coincident and reversed endpoints',()=>{
 const target={position:[...SKYLIGHT_EYE],quaternion:[0,0,0,1],fov:54};
 for(const position of [[-9,2.7,-7],[9,15,10],[.421,2.7,.55],[.43,6.5,.55],[0,15,0],[.42,2.7,.55],[2,5.5,4]]){
  const from={position,quaternion:[0,0,0,1],fov:72};
  for(const [a,b] of [[from,target],[target,from]]){
   const seg=makeScopeSegment(a,b),n=2500;let prior=sampleScopeSegment(seg,0).position;
   assert.ok(seg.duration<12000,'finite useful duration');
   for(let i=1;i<=n;i++){
    const p=sampleScopeSegment(seg,seg.duration*i/n).position;assert.ok(p.every(Number.isFinite));
    if(Math.hypot(p[0]-prior[0],p[2]-prior[2])>1e-10)assert.ok(Math.min(p[1],prior[1])>=5.5-1e-5,'continuous lateral clearance');
    prior=p;
   }
   const frames=Array.from({length:801},(_,i)=>({...sampleScopeSegment(seg,seg.duration*i/800),time:seg.duration*i/800}));bound(measures(frames));
  }
 }
});
test('repeated real toggle and aim/lens changes coalesce through brake, retain latest target and finish',()=>{
 const h=harness();h.toggle();let switches=0,edits=0;
 const frames=runFlight(h,1000/60,(h,i)=>{
  if(switches===0&&h.c.now>=750||switches===1&&h.c.now>=900){h.toggle();switches++;}
  if(h.c.skylight&&h.c.now>=1050&&h.c.now<2100&&i%2===0){h.c.scope=adjustScope(h.c.scope,.012,-.008,.25+.75*Math.max(0,1-(h.c.now-1050)/1050),h.c.camera.aspect);edits++;}
 });
 assert.equal(switches,2);assert.ok(edits>10);clearance(frames);bound(measures(frames),SCOPE_FLIGHT.retargetBrakeMs);endpoint(h,h.target());assert.ok(h.c.tetherView.visible);
 const targetProjection=frameTargetProjection(h);assert.ok(Math.abs(targetProjection.x)<1&&Math.abs(targetProjection.y)<1);
 console.log('SKYLIGHT_REPEATED_RETARGET',JSON.stringify({switches,edits,...measures(frames),targetProjection}));
});
test('irregular visible frames and long stalls remain clearance-safe and bounded per rendered sample',()=>{
 const h=harness(.462);h.toggle();const step=i=>[16,33,8,50,1000,24,12,75][i%8];
 const frames=runFlight(h,step);clearance(frames);endpoint(h,h.target());
 for(let i=1;i<frames.length;i++){const a=frames[i-1],b=frames[i],dt=Math.min(SCOPE_FLIGHT.visibleAdvanceMs,b.time-a.time)/1000;assert.ok(v(a.position).distanceTo(v(b.position))<=SCOPE_FLIGHT.peakSpeed*dt+1e-5,'no discarded wall-time catch-up');}
 console.log('SKYLIGHT_IRREGULAR_TRACE',JSON.stringify({samples:frames.length,wallDurationMs:frames.at(-1).time}));
});
test('negative controls reject old fixed duration and direct under-clearance trajectory',()=>{
 const h=harness();const a=h.pose();h.toggle();const b=h.target();
 assert.throws(()=>bound(measures(legacyFrames(a,b,60))),/camera speed budget|acceleration budget/);
 const direct=Array.from({length:101},(_,i)=>({position:a.position.map((x,j)=>T.MathUtils.lerp(x,b.position[j],i/100))}));
 assert.throws(()=>clearance(direct),/below equipment/);
 const seg=makeScopeSegment(a,b);const bad=Array.from({length:97},(_,i)=>({...sampleScopeSegment({...seg,duration:1600,opticsDuration:1600},i*1600/96),time:i*1600/96}));
 assert.throws(()=>bound(measures(bad)),/camera speed budget|acceleration budget/);
 // Inject an instantaneous stop-and-replan at full speed while keeping pose
 // continuous. Position continuity alone must not pass the reversal gate.
 const reset=harness();reset.toggle();const samples=[reset.pose()];
 while(reset.c.now<1200)samples.push(reset.step(1000/120));
 const current=reset.pose();reset.toggle();
 reset.c.cameraTransition=startScopeFlight(current,reset.c.now);
 samples.push(...runFlight(reset,1000/120).slice(1));
 assert.throws(()=>bound(measures(samples),true),/camera acceleration budget|camera angular acceleration/);
});
test('actual original Observatory model has no opaque triangle intersection on default camera flights',async()=>{
 const raw=readFileSync(new URL('../assets/observatory.glb',import.meta.url));const {scene}=await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'');
 scene.updateMatrixWorld(true);scene.traverse(n=>{if(n.isMesh){for(const m of [n.material].flat())m.side=T.DoubleSide;}});
 for(const aspect of [1.6,.462]){
  const h=harness(aspect);h.toggle();const frames=runFlight(h,1000/120);h.toggle();frames.push(...runFlight(h,1000/120).slice(1));
  for(let i=1;i<frames.length;i++){
   const a=v(frames[i-1].position),b=v(frames[i].position),delta=b.clone().sub(a),d=delta.length();if(d<1e-8)continue;
   const hits=new T.Raycaster(a,delta.normalize(),1e-7,d).intersectObject(scene,true).filter(hit=>!hit.object.material.transparent);
   assert.equal(hits.length,0,'camera ray intersects opaque '+hits.map(x=>x.object.name).join(','));
  }
 }
});
