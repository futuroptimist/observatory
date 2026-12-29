import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';import {createHash} from 'node:crypto';
import {MODULES} from '../src/station-modules.js';import {makeSeasonalDecor} from '../src/seasonal-decor.js';
import {withCanvas,makeAuditFixtures} from '../scripts/depth-scene-fixtures.mjs';
import {extractVisibleSurfaces,overlappingSurfaces,assertNoDepthConflicts} from '../scripts/depth-audit.mjs';
const oldNewYear={
 observatory:'1f1a16bc8ff42bbfc9b19fc3c83a6c96cea17b419094155d0dc9dcb80e171559',
 habitat:'7a20af38637f118c8342b79f597f70ad7c7241313cdb56c948530de58b317521',
 engineering:'7a20af38637f118c8342b79f597f70ad7c7241313cdb56c948530de58b317521',
 greenhouse:'7a20af38637f118c8342b79f597f70ad7c7241313cdb56c948530de58b317521',
 commons:'b9d196b55273e2a14d21045962673ab6ebdbd4f4ba6ff85dc7fede6c2df12769',
 orchard:'8fb3628837e6a8012b21a28a16801b1c2ef49ccc3136d4efa5c7d9353ce93faf',
 fabrication:'8fb3628837e6a8012b21a28a16801b1c2ef49ccc3136d4efa5c7d9353ce93faf',
 'resource-loop':'8fb3628837e6a8012b21a28a16801b1c2ef49ccc3136d4efa5c7d9353ce93faf',
 'science-gallery':'8fb3628837e6a8012b21a28a16801b1c2ef49ccc3136d4efa5c7d9353ce93faf',
 promenade:'8fb3628837e6a8012b21a28a16801b1c2ef49ccc3136d4efa5c7d9353ce93faf'
};
function exactGeometryDigest(group){
 const hash=createHash('sha256');group.updateMatrixWorld(true);
 const bytes=a=>hash.update(Buffer.from(a.buffer,a.byteOffset,a.byteLength));
 group.traverse(o=>{if(!o.isMesh)return;hash.update(JSON.stringify([o.type,o.material.type,o.material.color?.getHex(),o.material.roughness,o.material.metalness,o.matrixWorld.elements,o.count]));for(const a of Object.values(o.geometry.attributes))bytes(a.array);if(o.geometry.index)bytes(o.geometry.index.array);if(o.isInstancedMesh)bytes(o.instanceMatrix.array);});return hash.digest('hex');
}
test('old shared garland junction duplicate is a real triangle-overlap positive control; corrected Christmas packs do not overlap actual rooms or own geometry',async()=>withCanvas(async()=>{
 const pack=makeSeasonalDecor(MODULES.habitat,'christmas'),junction=new T.Vector3(-2.6,3.44,-6.35),matrix=new T.Matrix4(),pos=new T.Vector3(),scale=new T.Vector3(),q=new T.Quaternion();
 let actual=null,count=0;pack.traverse(o=>{if(!o.isInstancedMesh)return;for(let i=0;i<o.count;i++){o.getMatrixAt(i,matrix);matrix.decompose(pos,q,scale);
  if(pos.distanceTo(junction)<1e-5&&Math.abs(scale.x-.20)<1e-5&&Math.abs(scale.y-.15)<1e-5&&Math.abs(scale.z-.16)<1e-5){actual={mesh:o,matrix:matrix.clone()};count++}
 }});
 assert.equal(count,1,'one exact shared foliage endpoint is retained');assert.ok(actual);
 // Historical arc loops both emitted this identical endpoint. Reproduce
 // from the same actual authored geometry, material and matrix (not a proxy).
 const legacy=new T.InstancedMesh(actual.mesh.geometry,actual.mesh.material,2);legacy.name='old duplicate shared garland junction';legacy.setMatrixAt(0,actual.matrix);legacy.setMatrixAt(1,actual.matrix);
 const positive=overlappingSurfaces(legacy);assert.ok(positive.results.some(r=>r.area>.1),'actual duplicate sphere has significant overlap');
 const {models}=await makeAuditFixtures();
 for(const {m,root} of models.values()){
  const decor=makeSeasonalDecor(m,'christmas');root.add(decor);root.updateMatrixWorld(true);
  const fixed=extractVisibleSurfaces(root,{filterMesh:o=>{for(let n=o;n;n=n.parent)if(n===decor)return false;return true}}),season=extractVisibleSurfaces(decor),set=new Set(season);
  const report=overlappingSurfaces(root,{surfaces:[...fixed,...season],pairFilter:(a,b)=>set.has(a)||set.has(b)});
  assertNoDepthConflicts('actual '+m.id+' Christmas geometry vs room',report);decor.removeFromParent();
  console.log('CHRISTMAS_DEPTH_CLEAR',m.id,season.length,report.triangleCount);
 }
}));
test('all ten New Year mesh geometry, instance matrices, transforms and material values are exactly unchanged from original',async()=>withCanvas(async()=>{
 for(const m of Object.values(MODULES))assert.equal(exactGeometryDigest(makeSeasonalDecor(m,'newyear')),oldNewYear[m.id],m.id);
}));
