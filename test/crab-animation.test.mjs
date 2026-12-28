import test from 'node:test';
import assert from 'node:assert/strict';
import {neutralState,stepCrab,crabPose} from '../src/crab-animation.js';
import {makeCrabRig} from '../src/crab-rig.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import * as THREE from 'three';
const advance=(state, count, dist, reduced=false)=>{
  for(let i=0;i<count;i++)state=stepCrab(state,.05,dist,reduced);return state;
};
test('idle breath without travel; all six limbs stationary',()=>{
 const a=advance(neutralState(),18,0),p=crabPose(a);
 assert.notEqual(p.bodyHeight,0);assert.equal(a.stride,0);assert.equal(a.phase,0);
 for(const leg of p.legs)assert.equal(Math.abs(leg.hipYaw)+Math.abs(leg.hipRoll)+Math.abs(leg.kneeRoll),0);
});
test('paired alternating legs animate with actual travel and settle smoothly at rest',()=>{
 let a=advance(neutralState(),8,.12),p=crabPose(a);
 assert.ok(a.stride>.7);assert.ok(Math.abs(p.legs[0].hipYaw)>.01);
 assert.ok(Math.abs(p.legs[0].hipYaw+p.legs[1].hipYaw)<1e-10);
 assert.ok(Math.abs(p.legs[0].hipYaw+p.legs[3].hipYaw)<1e-10);
 const phase=a.phase;a=advance(a,30,0);assert.equal(a.phase,phase);assert.ok(a.stride<.001);
});
test('greeting gives bounded claw lift and dissipates',()=>{
 let a=stepCrab(neutralState(),.05,0,false,true);a=advance(a,12,0);
 assert.ok(Math.abs(crabPose(a).arms[1].roll)>.4);
 a=advance(a,30,0);assert.equal(a.greeting,0);
});
test('reduced motion cancels walk, blink and greeting immediately',()=>{
 const a=advance(neutralState(),10,.16);
 const p=crabPose(stepCrab(a,.05,.16,true,true)),q=crabPose(neutralState());assert.deepEqual(p,q);
});
test('actual GLB named parts stay in identical rest transforms and follow hierarchical pivots',async()=>{
 const buffer=await readFile(new URL('../assets/crab.glb',import.meta.url));
 const data=buffer.buffer.slice(buffer.byteOffset,buffer.byteOffset+buffer.byteLength);
 const gltf=await new GLTFLoader().parseAsync(data,'');
 const root=gltf.scene;root.scale.setScalar(.8);root.updateMatrixWorld(true);
 const meshes=[];root.traverse(o=>{if(o.isMesh)meshes.push([o,o.matrixWorld.clone()]);});
 const rig=makeCrabRig(root);rig.apply(crabPose(neutralState()));root.updateMatrixWorld(true);
 for(const [o,m] of meshes)for(let i=0;i<16;i++)assert.ok(Math.abs(o.matrixWorld.elements[i]-m.elements[i])<1e-6,o.name);
 rig.apply(crabPose(advance(neutralState(),8,.12)));root.updateMatrixWorld(true);
 for(const name of ['Crab_shell','Crab_foot_L_1','Crab_claw+10_R']){
  const [o,m]=meshes.find(([o])=>o.name===name);assert.ok(o.matrixWorld.elements.some((v,i)=>Math.abs(v-m.elements[i])>.001),name);
 }
});
