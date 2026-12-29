import test from 'node:test';
import assert from 'node:assert/strict';
import * as THREE from 'three';
import {makeHolograms,updateHolograms} from '../src/holograms.js';
test('four rim diagrams use at most three drawables apiece and freeze in reduced motion',()=>{
 const scene=new THREE.Scene(),h=makeHolograms(scene);
 assert.equal(h.length,4);for(const group of scene.children){
  assert.ok(Math.hypot(group.position.x,group.position.z)>8);
  let count=0;group.traverse(x=>{if(x.isLine||x.isPoints)count++});assert.equal(count,3);
 }
 updateHolograms(h,2,false);assert.ok(h.some(x=>x.inner.position.y!==x.baseY));
 updateHolograms(h,2,true);assert.ok(h.every(x=>x.inner.position.y===x.baseY&&x.mat.opacity===.66));
});
