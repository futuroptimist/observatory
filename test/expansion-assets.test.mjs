import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {zstdDecompressSync} from 'node:zlib';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {EXPANSION_MODULES} from '../src/expansion-modules.js';
const near=(a,b,t=.003)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`);
const hash=b=>createHash('sha256').update(b).digest('hex');
test('five original Blender rooms have genuine distinct GLB geometry, exact floor area, POI anchors and safe walkable clearance',async()=>{
 const digests=new Set();
 for(const m of Object.values(EXPANSION_MODULES)){
  const blend=await readFile(new URL('../assets/expansion/'+m.id+'.blend',import.meta.url));
  const unpacked=blend.subarray(0,4).toString('hex')==='28b52ffd'?zstdDecompressSync(blend,{maxOutputLength:20000000}):blend;
  assert.equal(unpacked.subarray(0,7).toString(),'BLENDER',m.id+' editable source');
  const bytes=await readFile(new URL('../assets/expansion/'+m.id+'.glb',import.meta.url));
  assert.equal(bytes.subarray(0,4).toString(),'glTF');assert.equal(bytes.readUInt32LE(4),2);assert.equal(bytes.readUInt32LE(8),bytes.length);digests.add(hash(bytes));
  const json=JSON.parse(bytes.subarray(20,20+bytes.readUInt32LE(12)).toString());assert.ok(!json.images?.length,'no external texture assets');assert.ok(!json.buffers.some(b=>b.uri),'binary-only GLB');
  const scene=(await new GLTFLoader().parseAsync(bytes.buffer.slice(bytes.byteOffset,bytes.byteOffset+bytes.byteLength),'')).scene;
  scene.updateMatrixWorld(true);
  const overall=new T.Box3().setFromObject(scene);near(overall.min.x,-16,.05);near(overall.max.x,16,.05);near(overall.min.z,-14,.05);near(overall.max.z,14,.05);near(overall.min.y,-.3,.02);assert.ok(overall.max.y<5.8,m.id);
  for(const [i,station] of m.stations.entries()){
   const anchor=scene.getObjectByName('Anchor_POI_'+(i+1));assert.ok(anchor,m.id+' missing anchor');
   assert.equal(anchor.userData.station_id,station.id);const pos=anchor.getWorldPosition(new T.Vector3());near(pos.x,station.x);near(pos.z,station.z);near(pos.y,0,.05);
  }
  let triangles=0,meshes=0,floorArea=0,violations=0;const point=new T.Vector3(),a=new T.Vector3(),b=new T.Vector3(),c=new T.Vector3(),normal=new T.Vector3(),edge=new T.Vector3(),floor=new T.Box3();
  scene.traverse(o=>{
   if(!o.isMesh)return;meshes++;const g=o.geometry;triangles+=(g.index?.count??g.attributes.position.count)/3;
   // The actual top face is a non-overlapping union of floor material regions.
   // Sum only upward-facing triangles on the y=0 plane and their extents.
   const at=i=>g.index?g.index.getX(i):i,total=g.index?.count??g.attributes.position.count;
   for(let i=0;i<total;i+=3){
    a.fromBufferAttribute(g.attributes.position,at(i)).applyMatrix4(o.matrixWorld);
    b.fromBufferAttribute(g.attributes.position,at(i+1)).applyMatrix4(o.matrixWorld);
    c.fromBufferAttribute(g.attributes.position,at(i+2)).applyMatrix4(o.matrixWorld);
    if(Math.max(Math.abs(a.y),Math.abs(b.y),Math.abs(c.y))>.001)continue;
    normal.subVectors(b,a).cross(edge.subVectors(c,a));if(normal.y<=0)continue;
    floorArea+=normal.y/2;floor.expandByPoint(a);floor.expandByPoint(b);floor.expandByPoint(c);
   }
   // Within standing height, anything solid in the legal interior must be
   // contained by a corresponding fixture collision box. Tiny floor markings
   // and high overhead decorations remain outside this walking-height audit.
   if(o.material?.transparent)return;
   for(let i=0;i<g.attributes.position.count;i++){
    point.fromBufferAttribute(g.attributes.position,i).applyMatrix4(o.matrixWorld);
    if(point.y<=.12||point.y>=1.5||Math.abs(point.x)>m.bounds.hx||Math.abs(point.z)>m.bounds.hz)continue;
    if(!m.obstacles.some(b=>Math.abs(point.x-b.x)<=b.hx+.015&&Math.abs(point.z-b.z)<=b.hz+.015))violations++;
   }
  });
  near(floorArea,896,.05);near(floor.min.x,-16,.02);near(floor.max.x,16,.02);near(floor.min.z,-14,.02);near(floor.max.z,14,.02);near(floor.max.y,0,.02);
  assert.ok(meshes<=15&&meshes>=6,m.id+' mesh batches '+meshes);
  assert.ok(triangles>=3000&&triangles<=30000,m.id+' triangles '+triangles);
  assert.equal(violations,0,m.id+' non-colliding solid vertices in walkable interior');
 }
 assert.equal(digests.size,5);
});
