import {test} from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {MODULES} from '../src/station-modules.js';
import {moduleRoom} from '../src/module-geometry.js';
import {localHatch} from '../src/physical-hatch.js';
test('actual original/expanded room triangles leave all eighteen physical hatch crossing volumes clear',async()=>{
 const saved=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})};
 const loader=new GLTFLoader();let checked=0;
 try{for(const m of Object.values(MODULES)){
  let model;if(m.kind==='blender'||m.kind==='expansion'){const b=await readFile(new URL('../'+(m.kind==='blender'?'assets/observatory.glb':m.asset.slice(2)),import.meta.url));model=(await loader.parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}else model=moduleRoom(m);
  model.updateMatrixWorld(true);
  for(const p of m.portals){
   const h=localHatch(p),orient=new T.Quaternion().setFromAxisAngle(new T.Vector3(0,1,0),Math.atan2(h.outward[0],h.outward[2])),inv=new T.Matrix4().compose(new T.Vector3(...h.threshold),orient,new T.Vector3(1,1,1)).invert(),box=new T.Box3(new T.Vector3(-1.27,.055,-1.42),new T.Vector3(1.27,1.48,2.20));let hits=[];
   model.traverse(o=>{if(!o.isMesh||o.material.transparent)return;const g=o.geometry,a=g.attributes.position,ix=g.index,mat=inv.clone().multiply(o.matrixWorld),b=new T.Box3();if(!g.boundingBox)g.computeBoundingBox();b.copy(g.boundingBox).applyMatrix4(mat);if(!box.intersectsBox(b))return;
    for(let i=0;i<(ix?.count??a.count);i+=3){const vv=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(a,ix?ix.getX(i+j):i+j).applyMatrix4(mat));if(box.intersectsTriangle(new T.Triangle(...vv))){hits.push(o.name||o.material.name);break;}}
   });assert.deepEqual(hits,[],m.id+' '+p.id+' intersects actual mesh corridor');checked++;
  }
 }}finally{globalThis.document=saved;}assert.equal(checked,18);
});
