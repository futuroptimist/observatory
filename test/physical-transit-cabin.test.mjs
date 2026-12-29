import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {POD,podStage,makePhysicalTransitCabin} from '../src/physical-transit-cabin.js';
const stages=['dock-open','walk-in','grasp','secure','travel','dock','release','walk-out','close'];
test('through-car staged pose continuity, closed doors throughout transit and no clone/masking state',()=>{
 for(let i=1;i<stages.length;i++){const a=podStage(stages[i-1],1),b=podStage(stages[i],0);assert.deepEqual(a.position,b.position);assert.ok(Math.abs(a.rear-b.rear)<1e-7);assert.ok(Math.abs(a.front-b.front)<1e-7);assert.ok(Math.abs(a.rail-b.rail)<1e-7);}
 for(let i=0;i<=100;i++){const t=i/100,s=podStage('travel',t);assert.equal(s.rear,0);assert.equal(s.front,0);assert.equal(s.gripping,true);assert.equal(s.rail,1);assert.deepEqual(s.position,[0,0,0]);}
 assert.equal(podStage('walk-in',.5).rear,1);assert.equal(podStage('walk-out',.5).front,1);assert.equal(podStage('walk-out',.5).rail,0);
});
test('actual articulated leaves open inward and stationary grip stows below floor after release',()=>{
 const c=makePhysicalTransitCabin();
 try{for(const stage of stages)for(let i=0;i<=100;i++){const p=podStage(stage,i/100);c.apply(p);c.root.updateMatrixWorld(true);
   for(const k of ['rear','front']){const door=c.doors[k];for(const {hinge} of door.leaves){const b=new T.Box3().setFromObject(hinge);assert.ok(b.min.x>=-1.55&&b.max.x<=1.55);assert.ok(b.min.z>=-2.09&&b.max.z<=2.09);} }
   if(stage==='walk-in'||stage==='walk-out'){const door=stage==='walk-in'?c.doors.rear:c.doors.front;for(const {hinge,side} of door.leaves){const b=new T.Box3().setFromObject(hinge);assert.ok(side<0?b.max.x< -1.38:b.min.x>1.38,'open aperture must remain clear');}}
  }
  c.apply(podStage('walk-out',0));c.root.updateMatrixWorld(true);assert.ok(new T.Box3().setFromObject(c.railRoot).max.y<0);
 }finally{c.dispose();}
});
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';import {makeCrabRig} from '../src/crab-rig.js';import {attachCrabPhone} from '../src/monitor-geometry.js';import {measureCrabRail} from '../src/crab-transit-scene.js';
test('single actual crab and phone clear real open apertures and grip measured original handrail',async()=>{
 const bytes=await readFile(new URL('../assets/crab.glb',import.meta.url));const {scene:actor}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const c=makePhysicalTransitCabin();c.root.add(actor);actor.scale.setScalar(.8);const rig=makeCrabRig(actor);attachCrabPhone(actor);
 let nearest=Infinity,minY=Infinity,gripSamples=0,maxWidth=0;
 try{for(const stage of stages){for(let i=0;i<=100;i++){
  const s=podStage(stage,i/100);c.apply(s);actor.position.fromArray(s.position);rig.apply(s.pose);c.root.updateMatrixWorld(true);
  const bb=new T.Box3().setFromObject(actor);maxWidth=Math.max(maxWidth,bb.max.x-bb.min.x);minY=Math.min(minY,bb.min.y);
  // Entire crab + phone fits within the clear opening whenever any part
  // intersects the two pressure door plane slabs.
  for(const [name,z] of [['rear',2],['front',-2]])if(bb.min.z<=z+.04&&bb.max.z>=z-.04){
   assert.equal(s[name],1,'actor crosses only when '+name+' door fully open');
   assert.ok(bb.min.x>-POD.openingWidth/2+.04&&bb.max.x<POD.openingWidth/2-.04,'crab width through aperture');
   assert.ok(bb.max.y<POD.openingHeight-.04,'crab height through aperture');
   nearest=Math.min(nearest,POD.openingWidth/2-Math.max(Math.abs(bb.min.x),Math.abs(bb.max.x)));
  }
  // Calibrated handrail contact when closed grip is maintained on actual mesh.
  if(s.gripping){const r=measureCrabRail(actor);assert.ok(r.left.clearance>=-1e-5&&r.right.clearance>=-1e-5);assert.ok(r.left.clearance<.001&&r.right.clearance<.001);assert.ok(r.opposing<-.98);gripSamples++;}
  if(stage==='walk-out')assert.equal(s.rail,0);
 }}
 assert.ok(gripSamples>200);assert.ok(nearest>.15);assert.ok(maxWidth<2.9);assert.ok(minY>-.005);
 }finally{actor.removeFromParent();c.dispose();}
});
test('actual sealed pod fits the rigid swept bend envelope including render chord error',()=>{
 const c=makePhysicalTransitCabin();let radius=0,longitudinal=0;
 try{c.apply(podStage('travel',.5));c.root.updateMatrixWorld(true);
  c.root.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position;for(let i=0;i<a.count;i++){
   const p=new T.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);radius=Math.max(radius,Math.hypot(p.x,p.y-POD.axisHeight));longitudinal=Math.max(longitudinal,Math.abs(p.z));
  }});
  assert.ok(longitudinal<=2.0001);assert.ok(radius<2.105);
  // Lowest independently sampled centerline bend radius 10.9915m. Bound the
  // rigid pod end deflection and the compact tube mesh chord sagitta separately.
  const curvature=10.9915,sagitta=(span)=>curvature-Math.sqrt(curvature**2-span**2);
  const clearance=2.34-radius-sagitta(longitudinal)-sagitta(.75);
  console.log('PHYSICAL_POD',JSON.stringify({radius,longitudinal,conservativeClearance:clearance}));assert.ok(clearance>.02);
 }finally{c.dispose();}
});

test('actual sealed tether cabin retains both opposed claw surfaces while all six real feet lift at low-g midpoint',async()=>{
 const bytes=await readFile(new URL('../assets/crab.glb',import.meta.url)),{scene:actor}=await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'');
 const c=makePhysicalTransitCabin({sealed:true});c.root.add(actor);actor.scale.setScalar(.8);const rig=makeCrabRig(actor);const midpoint=podStage('travel',.5,{kind:'tether'});rig.apply(midpoint.pose);c.apply(midpoint);c.root.updateMatrixWorld(true);
 try{let min=Infinity;for(const side of ['L','R'])for(let i=0;i<3;i++){const f=actor.getObjectByName('Crab_foot_'+side+'_'+i),a=f.geometry.attributes.position;for(let j=0;j<a.count;j++)min=Math.min(min,new T.Vector3().fromBufferAttribute(a,j).applyMatrix4(f.matrixWorld).y);}
 assert.ok(min>.10,'actual six feet physically clear deck by at least 10cm');const grip=measureCrabRail(actor);assert.ok(grip.left.clearance<.001&&grip.right.clearance<.001&&grip.opposing<-.98);assert.equal(midpoint.rear,0);assert.equal(midpoint.front,0);assert.equal(midpoint.gripping,true);assert.ok(c.root.getObjectByName('Sealed transparent pressure roof'));assert.ok(c.root.getObjectByName('Tether guide bearing'));
 console.log('TETHER_ACTUAL_HOVER',JSON.stringify({minimumFootClearance:min,leftGrip:grip.left.clearance,rightGrip:grip.right.clearance}));
 }finally{actor.removeFromParent();c.dispose();}
});
