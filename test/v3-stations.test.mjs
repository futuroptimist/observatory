import test from 'node:test';
import assert from 'node:assert/strict';
import {texturePixels,textureResolution,enhanceSurfaces,MAX_FLOOR_ANISOTROPY} from '../src/surfaces.js';
import {initialConsole,stationAction,consoleView} from '../src/station-actions.js';
import * as THREE from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
test('local maps repeat deterministically, with distinct material roughness',()=>{
 for(const k of ['metal','wood','fabric','tile','shell','powder']){
   const t=texturePixels(k),again=texturePixels(k);assert.deepEqual(t,again);
   assert.equal(t.size,textureResolution(k));assert.equal(t.color.length,t.size*t.size*4);assert.equal(t.surface.length,t.color.length);
   assert.ok(new Set(t.surface.filter((v,i)=>i%4===1)).size>10);
 }
});
test('original Blender materials receive bounded shared maps and glazing stays transparent',async()=>{
 const b=await readFile(new URL('../assets/observatory.glb',import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const cache=enhanceSurfaces(gltf.scene,new Map(),16);assert.ok(cache.size>=4&&cache.size<=9);
 const mats={};gltf.scene.traverse(o=>{if(o.isMesh)mats[o.material.name]=o.material});
 assert.ok(mats['Brushed nickel'].map&&mats['Brushed nickel'].roughnessMap&&mats['Brushed nickel'].bumpMap);
 assert.equal(mats['Subtle azure glazing'].opacity,.13);
 const floor=mats['Night cerulean tiles'];
 assert.equal(floor.map.image.width,512);assert.equal(floor.bumpMap.image.width,512);
 assert.equal(floor.map.anisotropy,MAX_FLOOR_ANISOTROPY);assert.equal(floor.bumpMap.anisotropy,MAX_FLOOR_ANISOTROPY);
 assert.equal(floor.map.repeat.x,3);assert.equal(floor.map.repeat.y,3);
 assert.equal(floor.map.minFilter,THREE.LinearMipmapLinearFilter);assert.ok(floor.map.generateMipmaps);
 assert.equal(mats['Brushed nickel'].map.image.width,128);assert.equal(mats['Brushed nickel'].map.anisotropy,1);
});
test('fictional telescope and desk state cycle independently, no state mutated',()=>{
 const initial=initialConsole(),scope=stationAction(initial,'telescope'),desk=stationAction(scope,'desk');
 assert.deepEqual(initial,{target:0,review:0});assert.equal(scope.target,1);
 assert.equal(desk.target,1);assert.equal(desk.review,1);assert.equal(consoleView(desk,'desk').checks.filter(Boolean).length,5);
 assert.equal(consoleView(desk,'telescope').kind,'sky');assert.equal(consoleView(desk,'tycho'),null);
 assert.deepEqual(stationAction(stationAction(stationAction(initial,'desk'),'desk'),'desk'),initial);
});

test('actual exported welcome lettering is clear of travel pads, obstacles and the compass',async()=>{
 const {MODULES,moduleLegal}=await import('../src/station-modules.js');
 const b=await readFile(new URL('../assets/observatory.glb',import.meta.url));
 const {scene}=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 scene.updateMatrixWorld(true);const module=MODULES.observatory;
 // Actual text mesh world bounds, plus a small tolerance for the bevel.
 for(const [material,bounds] of [['Porcelain shell',[.9,4.4,3.23,3.53]],['Mint status light',[1.5,3.8,3.76,3.96]]]){
  const [x0,x1,z0,z1]=bounds,points=[],old=[];
  scene.traverse(o=>{
   if(!o.isMesh||o.material.name!==material)return;
   const a=o.geometry.attributes.position;
   for(let i=0;i<a.count;i++){
    const v=new THREE.Vector3().fromBufferAttribute(a,i).applyMatrix4(o.matrixWorld);
    if(v.y>.020&&v.y<.029&&v.x>x0&&v.x<x1&&v.z>z0&&v.z<z1)points.push(v);
    if(v.y>.020&&v.y<.029&&Math.abs(v.x)<1.7&&v.z>6.84&&v.z<7.58)old.push(v);
   }
  });
  assert.ok(points.length>1000,material+' actual exported text vertices');assert.equal(old.length,0);
  for(const v of points){
   assert.ok(moduleLegal(module,v.x,v.z,.1));
   assert.ok(Math.hypot(v.x,v.z)>2.75+.25); // central circular mosaic
   for(const p of module.portals)assert.ok(Math.hypot(v.x-p.x,v.z-p.z)>1.5); // pad + arch clearance
  }
 }
 // Other modular signs are vertical scene meshes, not floor text.
 const source=await readFile(new URL('../src/module-geometry.js',import.meta.url),'utf8');
 assert.match(source,/function textLabel\(/);
 const geometry=await readFile(new URL('../scripts/create_scene.py',import.meta.url),'utf8');
 assert.match(geometry,/label\('Docking label','ORBITAL OBSERVATORY',\(2\.65,-3\.48,\.024\)/);
 assert.match(geometry,/label\('Welcome text','EXPLORE  \/  OBSERVE  \/  REST',\(2\.65,-3\.93,\.023\)/);
});
