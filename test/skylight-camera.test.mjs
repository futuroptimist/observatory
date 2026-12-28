import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {scopeNeutral,adjustScope,scopePose,scopeLimits,scopeFov,wideFov,progress,easing,transitionPosition,transitionSample,SCOPE_TRANSITION_MS,SCOPE_MIN_LENS,SKYLIGHT_EYE,SKYLIGHT_TARGET} from '../src/skylight-camera.js';
import {makeTouchLook,touchPitchDelta} from '../src/controls.js';
test('scope starts inward through the fixed aperture and has aspect-sensitive magnification',()=>{
 for(const aspect of [.42,.8,1.2,1.8]){
  const normal=scopePose(scopeNeutral(),aspect);
  assert.deepEqual(normal.position,SKYLIGHT_EYE);assert.deepEqual(normal.target,SKYLIGHT_TARGET);assert.deepEqual(normal.up,[0,0,-1]);
  assert.equal(normal.fov,wideFov(aspect));assert.equal(scopeFov(SCOPE_MIN_LENS,aspect),16);
  for(const lens of [SCOPE_MIN_LENS,.5,1])for(const [dx,dy] of [[10,0],[0,10],[8,-8],[-8,8]]){
   const s=adjustScope(scopeNeutral(),dx,dy,lens,aspect),pose=scopePose(s,aspect);
   assert.ok(Math.hypot(s.x,s.y)<=scopeLimits(lens,aspect)+1e-9);
   // Every allowed aim ray still fits through the physical pressure glass.
   const f=(4.36-pose.position[1])/(pose.target[1]-pose.position[1]);
   const px=pose.position[0]+f*(pose.target[0]-pose.position[0]),pz=pose.position[2]+f*(pose.target[2]-pose.position[2]);
   assert.ok(Math.hypot(px,pz)<1.57);
   const camera=new T.PerspectiveCamera(pose.fov,aspect,.08,1250);camera.position.set(...pose.position);camera.up.set(...pose.up);camera.lookAt(...pose.target);camera.updateMatrixWorld(true);
   const projected=new T.Vector3(...SKYLIGHT_TARGET).project(camera);
   assert.ok(Math.abs(projected.x)<1&&Math.abs(projected.y)<1);
  }
 }
});
test('wide/optical adjustment rebases prior aim, wheel/pinch limits stay separate from roaming',()=>{
 const wide=adjustScope(scopeNeutral(),.4,.3,1,1.6);
 const tight=adjustScope(wide,0,0,.25,1.6);
 assert.ok(Math.hypot(tight.x,tight.y)<Math.hypot(wide.x,wide.y));
 assert.equal(tight.lens,.25);assert.equal(adjustScope(tight,0,0,20,1.6).lens,1);
 const touch=makeTouchLook();touch.add(1,0,0);touch.add(2,100,0);
 assert.equal(touch.move(2,200,0,1,.25,1).zoom,.5);
 assert.equal(touch.move(2,1000,0,.5,.25,1).zoom,.25);
 touch.remove(2);const drag=touch.move(1,0,20,.25,.25,1);
 assert.ok(touchPitchDelta(drag.dy,true)>0);assert.ok(touchPitchDelta(drag.dy,false)<0);
});
test('smooth camera route is continuous, crosses equipment above roof and uses viewport corridor',()=>{
 for(const original of [[0,6,12],[-9,2.7,-7],[9,15,10]]){
  for(const entering of [true,false]){
   const a=entering?original:SKYLIGHT_EYE,b=entering?SKYLIGHT_EYE:original;
   assert.deepEqual(transitionPosition(a,b,0),a);assert.deepEqual(transitionPosition(a,b,1),b);
   let prior=a;
   for(let i=1;i<=1000;i++){
    const p=transitionPosition(a,b,i/1000);
    assert.ok(Math.hypot(...p.map((v,j)=>v-prior[j]))<.15,'no position jump');
    if(Math.hypot(p[0]-prior[0],p[2]-prior[2])>.00001)assert.ok(p[1]>=5.5-1e-9,'lateral motion above equipment');
    prior=p;
   }
  }
 }
 assert.equal(progress(1000,999),0);assert.equal(progress(1000,1000+SCOPE_TRANSITION_MS),1);
 assert.equal(easing(0),0);assert.equal(easing(1),1);assert.equal(easing(.5),.5);
});
test('interrupted entry/exit begins from current position and quaternion slerp is finite',()=>{
 const initial=[6,5,8],inward=SKYLIGHT_EYE;
 const a=new T.PerspectiveCamera();a.position.set(...initial);a.up.set(0,1,0);a.lookAt(0,1,0);
 const b=new T.PerspectiveCamera();b.position.set(...inward);b.up.set(0,0,-1);b.lookAt(...SKYLIGHT_TARGET);
 for(const t of [.01,.15,.3,.6,.9]){
  const actual=transitionPosition(initial,inward,t);
  assert.deepEqual(transitionPosition(actual,initial,0),actual);
  assert.deepEqual(transitionPosition(actual,initial,1),initial);
  const rot=a.quaternion.clone().slerp(b.quaternion,easing(t));
  assert.ok(rot.toArray().every(Number.isFinite));assert.ok(Math.abs(rot.length()-1)<1e-8);
  const exit=rot.clone().slerp(a.quaternion,0);
  assert.ok(exit.angleTo(rot)<1e-7);
 }
});

test('translation uses the same eased distance fraction as attitude and lens; no interior pauses, overshoot or end skew',()=>{
 const initial=[-8,2.7,10], inward=SKYLIGHT_EYE;
 const startQ=new T.Quaternion(),endQ=new T.Quaternion().setFromEuler(new T.Euler(1.7,.4,.2));
 for(const [a,b] of [[initial,inward],[inward,initial]]){
   let last=a,total=0;const lengths=[];
   for(let i=1;i<=1000;i++){const p=transitionPosition(a,b,i/1000);const d=Math.hypot(...p.map((v,j)=>v-last[j]));lengths.push(d);total+=d;last=p;}
   // Arc-length traversal moves continuously even at the old corner-cut times.
   assert.ok(Math.min(...lengths)>total/1000*.96);
   assert.ok(Math.max(...lengths)<total/1000*1.04);
   for(const t of [.01,.1,.19,.37,.5,.63,.81,.9,.99]){
    const f=transitionSample(a,b,1000,1000+t*SCOPE_TRANSITION_MS);
    assert.ok(Math.abs(f.blend-easing(t))<1e-12);
    assert.deepEqual(f.position,transitionPosition(a,b,f.blend));
    assert.equal(f.complete,false);assert.ok(f.blend>0&&f.blend<1);
    const q=startQ.clone().slerp(endQ,f.blend);
    assert.ok(Math.abs(startQ.angleTo(q)/startQ.angleTo(endQ)-f.blend)<1e-7);
    assert.ok(Math.abs((T.MathUtils.lerp(72,16,f.blend)-72)/(16-72)-f.blend)<1e-12);
   }
   assert.deepEqual(transitionSample(a,b,1000,1000),{position:a,blend:0,complete:false});
   assert.deepEqual(transitionSample(a,b,1000,1000+SCOPE_TRANSITION_MS),{position:b,blend:1,complete:true});
   assert.deepEqual(transitionSample(a,b,1000,1000,true),{position:b,blend:1,complete:true});
 }
});
test('partial-flight reversal retains exact instantaneous pose, then converges to updated input target',()=>{
 const a=[-8,2.7,10],b=SKYLIGHT_EYE;
 for(const elapsed of [50,250,800,1250,1570]){
  const frame=transitionSample(a,b,0,elapsed);
  const next=transitionSample(frame.position,a,elapsed,elapsed);
  assert.deepEqual(next.position,frame.position);assert.equal(next.blend,0);
  const userAdjusted=[2,4,-8];
  const end=transitionSample(frame.position,userAdjusted,elapsed,elapsed+SCOPE_TRANSITION_MS);
  assert.deepEqual(end.position,userAdjusted);assert.equal(end.blend,1);
 }
 assert.deepEqual(transitionPosition(b,b,.5),b);
});
