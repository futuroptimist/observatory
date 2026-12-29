import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {makeSeasonalDecor} from '../src/seasonal-decor.js';
import {moduleRoom} from '../src/module-geometry.js';
import {MODULES} from '../src/station-modules.js';
// Minimal CanvasTexture fixture; real pixels and appearance are browser QA.
globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})};
test('all ten modules have independent visible pack geometry and an empty standard pack',()=>{
 for(const room of Object.values(MODULES)){
  for(const pack of ['christmas','newyear']){
   const group=makeSeasonalDecor(room,pack);let instances=0,drawables=0;
   group.traverse(o=>{if(o.isMesh)drawables++;if(o.isInstancedMesh)instances+=o.count;});
   assert.ok(instances>=10,room.id+' '+pack);
   assert.ok(drawables<=28,room.id+' '+pack+' excessive draw calls');
   assert.ok(new T.Box3().setFromObject(group).max.y<5.2);
   assert.equal(group.name,'Seasonal decorations / '+pack);
  }
  assert.equal(makeSeasonalDecor(room,'normal').children.length,0);
 }
});
test('new module fabrication is materially different, finite, and fits room shell',()=>{
 for(const id of ['commons','greenhouse']){
  const model=moduleRoom(MODULES[id]),box=new T.Box3().setFromObject(model);
  assert.ok(model.children.length>=9);assert.ok(box.min.x>=-8.2&&box.max.x<=8.2);
  assert.ok(box.max.y<=3.8&&box.min.y>=-.31);
  assert.ok(model.children.filter(mesh=>mesh.material?.isMeshStandardMaterial).length>=7);
 }
});
