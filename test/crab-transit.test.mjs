import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {crabTransitPose,crabTransitCamera,TRANSIT_RAIL,TRANSIT_GRIP,TRANSIT_CABIN,TRANSIT_CRAB_SCALE} from '../src/crab-transit.js';
import {makeCrabTransitScene,measureCrabRail} from '../src/crab-transit-scene.js';
const raw=await readFile(new URL('../assets/crab.glb',import.meta.url)),exact='ab8b6c95936b02c8686886b25a9e2f059e061512ce115d4a6991d04041224731';
const load=async()=> (await new GLTFLoader().parseAsync(raw.buffer.slice(raw.byteOffset,raw.byteOffset+raw.byteLength),'')).scene;
const near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<=tol,`${a} != ${b}`);
function comparePose(a,b){
 for(let i=0;i<3;i++)near(a.position[i],b.position[i]);near(a.yaw,b.yaw);
 for(const k of ['bodyHeight','bodyRoll','bodyPitch','blink'])near(a.pose[k],b.pose[k]);
 for(let i=0;i<6;i++)for(const k of ['hipYaw','hipRoll','kneeRoll'])near(a.pose.legs[i][k],b.pose.legs[i][k]);
 for(let i=0;i<2;i++)for(const k of ['yaw','roll','pinch'])near(a.pose.arms[i][k],b.pose.arms[i][k]);
}
test('pure cabin choreography opens, reaches, closes, braces, releases and disembarks continuously',()=>{
 const b=crabTransitPose('board',1),c=crabTransitPose('brace',0,{kind:'lift',deckDelta:-5}),d=crabTransitPose('brace',1,{kind:'lift',deckDelta:-5}),e=crabTransitPose('exit',0);
 comparePose(b,c);comparePose(c,d);comparePose(d,e);
 assert.equal(b.gripping,true);assert.equal(e.gripping,true);
 assert.equal(crabTransitPose('board',0).stage,'boarding');assert.equal(crabTransitPose('board',.62).stage,'opening-claw');assert.equal(crabTransitPose('board',.78).stage,'reaching-rail');near(crabTransitPose('board',.78).leftPinch,TRANSIT_GRIP.openPinch);
 assert.equal(crabTransitPose('board',.93).stage,'closing-claw');near(b.leftPinch,TRANSIT_GRIP.pinch);
 assert.equal(crabTransitPose('exit',.10).stage,'releasing');assert.equal(crabTransitPose('exit',.28).stage,'withdrawing');assert.equal(crabTransitPose('exit',.75).stage,'disembarking');assert.equal(crabTransitPose('exit',1).stage,'disembarked');assert.ok(crabTransitPose('exit',1).position[2]>1.5);
 assert.ok(Math.abs(crabTransitPose('brace',.5,{kind:'lift'}).pose.legs[0].hipYaw)>Math.abs(crabTransitPose('brace',.5,{kind:'hatch'}).pose.legs[0].hipYaw));
 for(const [phase,points] of [['board',[.52,.68,.86]],['exit',[.20,.38,.50]]])for(const t of points)comparePose(crabTransitPose(phase,t-1e-7),crabTransitPose(phase,t+1e-7));
 assert.throws(()=>crabTransitPose('other',.2),/Unknown/);
 for(const aspect of [.42,1,1.9]){const b=crabTransitCamera('board',1,aspect),c=crabTransitCamera('brace',0,aspect),d=crabTransitCamera('brace',1,aspect),e=crabTransitCamera('exit',0,aspect);assert.deepEqual(b,c);assert.deepEqual(c,d);assert.deepEqual(d,e);}
});
test('actual original GLB grip, no rail/floor/solid penetration in every sampled phase, movable pod frame and owned cleanup',async()=>{
 assert.equal(createHash('sha256').update(raw).digest('hex'),exact);const template=await load();template.updateMatrixWorld(true);
 const original=[];template.traverse(o=>{if(o.isMesh)original.push({name:o.name,o,g:o.geometry,m:o.material,matrix:o.matrixWorld.clone()})});
 const c=makeCrabTransitScene(template);c.cabinRoot.updateWorldMatrix(true,true);assert.equal(c.crab.scale.x,TRANSIT_CRAB_SCALE);
 for(const m of original){const o=c.crab.getObjectByName(m.name);assert.notEqual(o,m.o);assert.equal(o.geometry,m.g);assert.equal(o.material,m.m);}
 assert.equal(template.getObjectByName('Animated body'),undefined);assert.equal(template.getObjectByName('Kepler smartphone'),undefined);let phones=0;c.crab.traverse(o=>{if(o.name==='Kepler smartphone')phones++});assert.equal(phones,1);
 let radial=0;for(const o of c.cabinRoot.children)if(o.isMesh){const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld);radial=Math.max(radial,Math.hypot(v.x,v.y-.8));}}assert.ok(radial<2.1);
 c.sample('board',1,1);const fit=measureCrabRail(c.crab,TRANSIT_RAIL,c.cabinRoot);
 assert.ok(fit.left.clearance>=0&&fit.left.clearance<.0005);assert.ok(fit.right.clearance>=0&&fit.right.clearance<.0005);assert.ok(fit.opposing<-.95);near(fit.left.distance,.0267402677013003,1e-7);near(fit.right.distance,.0268861861377799,1e-7);
 const railMatrix=c.rail.matrixWorld.clone(),grip=['Crab_claw-10_L','Crab_claw+10_L'].map(n=>c.crab.getObjectByName(n).matrixWorld.clone());
 let worst=Infinity,minFloor=Infinity;const solids=c.cabinRoot.children.filter(o=>o.isMesh&&!['Cabin floor slab','Cabin side guidance stripe','Fixed handrail grip'].includes(o.name)).map(o=>[o,new T.Box3().setFromObject(o,true)]);
 for(const phase of ['board','brace','exit'])for(let i=0;i<=300;i++){
  const s=c.sample(phase,i/300,1,{kind:'lift',deckDelta:-5}),m=measureCrabRail(c.crab,TRANSIT_RAIL,c.cabinRoot),clear=Math.min(m.left.clearance,m.right.clearance,m.otherClearance);worst=Math.min(worst,clear);assert.ok(clear>=-1e-7,`${phase} ${i}: rail penetration ${clear}`);
  const bb=new T.Box3().setFromObject(c.crab,true);minFloor=Math.min(minFloor,bb.min.y);
  assert.ok(bb.min.y>=-1e-6&&bb.min.x>-TRANSIT_CABIN.halfWidth&&bb.max.x<TRANSIT_CABIN.halfWidth&&bb.min.z>TRANSIT_CABIN.zFront&&bb.max.z<TRANSIT_CABIN.zBack,`${phase} ${i} cabin bounds`);
  for(const [o,box] of solids)assert.ok(!bb.intersectsBox(box),`${phase} ${i} solid ${o.name}`);
  if(phase==='brace')for(const [j,n] of ['Crab_claw-10_L','Crab_claw+10_L'].entries())assert.ok(c.crab.getObjectByName(n).matrixWorld.elements.every((v,k)=>Math.abs(v-grip[j].elements[k])<1e-8),'grip cannot slide');
  assert.ok(c.rail.matrixWorld.elements.every((v,k)=>Math.abs(v-railMatrix.elements[k])<1e-8));
 }
 assert.ok(minFloor>.005&&worst>=0);console.log('CRAB_RAIL_CONTACT',JSON.stringify({radius:TRANSIT_RAIL.radius,left:fit.left.clearance,right:fit.right.clearance,opposing:fit.opposing,worst,minFloor,radial}));
 const pod=new T.Group();pod.position.set(20,-5,8);pod.rotation.y=1.2;pod.add(c.cabinRoot);pod.updateMatrixWorld(true);c.sample('brace',.5,.55,{kind:'lift',deckDelta:5});const moved=measureCrabRail(c.crab,TRANSIT_RAIL,c.cabinRoot);near(moved.left.clearance,fit.left.clearance,1e-7);near(moved.right.clearance,fit.right.clearance,1e-7);near(c.crab.position.y,0);
 for(const m of original){assert.equal(m.o.geometry,m.g);assert.equal(m.o.material,m.m);assert.ok(m.o.matrixWorld.elements.every((v,k)=>v===m.matrix.elements[k]));}
 let orig=0,owned=0;const shared=new Set(original.flatMap(m=>[m.g,...(Array.isArray(m.m)?m.m:[m.m])]));for(const r of shared)r.addEventListener('dispose',()=>orig++);
 const own=new Set();c.cabinRoot.traverse(o=>{if(o.isMesh)for(const r of [o.geometry,...(Array.isArray(o.material)?o.material:[o.material])])if(!shared.has(r))own.add(r);});for(const r of own)r.addEventListener('dispose',()=>owned++);
 c.dispose();c.dispose();assert.equal(orig,0);assert.equal(owned,own.size);assert.equal(c.cabinRoot.parent,null);assert.throws(()=>c.sample('board',0),/Disposed/);
});
test('actual original crab, carried phone and rail remain in camera frame at mobile and desktop aspects',async()=>{
 const c=makeCrabTransitScene(await load());try{for(const aspect of [.42,.75,1.8])for(const phase of ['board','brace','exit'])for(const t of [0,.25,.5,.75,1]){
  c.sample(phase,t,aspect);c.camera.updateMatrixWorld(true);c.cabinRoot.updateWorldMatrix(true,true);
  for(const node of [c.crab,c.rail])node.traverse(o=>{if(!o.isMesh)return;const p=o.geometry.attributes.position;for(let i=0;i<p.count;i++){const v=new T.Vector3().fromBufferAttribute(p,i).applyMatrix4(o.matrixWorld).project(c.camera);assert.ok(Math.abs(v.x)<=.995&&Math.abs(v.y)<=.995,`${phase} ${t} a=${aspect} clipped ${o.name} ${v.toArray()}`);}});
 }}finally{c.dispose()}
});
