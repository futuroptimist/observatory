import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {makeDistantFurnishings,DISTANT_AUTHORED_IDS} from '../src/distant-furnishings.js';
import {makePhysicalStationExterior} from '../src/station-physical-exterior.js';
import {MODULE_POSES,uniquePhysicalRoutes} from '../src/station-physical-layout.js';
import {extractVisibleSurfaces,overlappingSurfaces} from '../scripts/depth-audit.mjs';
const sha=x=>createHash('sha256').update(x).digest('hex');
async function models(){
 const map=new Map();
 for(const id of DISTANT_AUTHORED_IDS){
  const b=await readFile(new URL('../assets/distant/'+id+'.glb',import.meta.url));
  const r=JSON.parse(await readFile(new URL('../assets/distant/'+id+'.receipt.json',import.meta.url)));
  assert.equal(r.glbSha256,sha(b));assert.equal(r.bytes,b.length);
  const source=await readFile(new URL('../assets/'+(id==='observatory'?'':'expansion/')+id+'.blend',import.meta.url));
  assert.equal(r.sourceSha256,sha(source));assert.equal(r.selected.length+r.excluded.length,r.sourceObjects);
  const model=(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;
  assert.equal(model.getObjectByName('Distant_'+id).userData.source_blend_sha256,r.sourceSha256);
  map.set(id,model);
 }
 return map;
}
for(const compact of [false,true])test('actual remote furniture depth and shared shell ownership '+(compact?'compact':'desktop'),async()=>{
 const exterior=makePhysicalStationExterior({compact}),far=makeDistantFurnishings({shellGroups:exterior.shellGroups,authoredModels:await models(),compact});
 assert.equal(far.modules.size,10);
 for(const [id,{root,core,detail}]of far.modules){
  assert.equal(root.parent,exterior.shellGroups.get(id));
  assert.deepEqual(root.parent.position.toArray(),MODULE_POSES[id].position);
  assert.ok(root.parent.quaternion.angleTo(new T.Quaternion(...MODULE_POSES[id].quaternion))<1e-6);
  let count=0;root.traverse(o=>{if(o.isMesh){count++;assert.equal(o.castShadow,false);assert.equal(o.receiveShadow,true)}});
  assert.ok(count>0);assert.equal(core.visible,true);
  for(const visible of [true,false]){detail.visible=visible;const r=overlappingSurfaces(root.parent);assert.deepEqual(r.results,[],id+' LOD='+visible);}
 }
 for(const route of uniquePhysicalRoutes()){
  exterior.setOmitted([route.source,route.target]);for(const [id,v]of far.modules)assert.equal(v.root.parent.visible,!([route.source,route.target].includes(id)));
 }
 exterior.setOmitted([]);const cam=new T.PerspectiveCamera(54,1.3,.08,1250);
 cam.position.set(0,800,0);far.update(cam,500);assert.ok([...far.modules.values()].every(v=>!v.detail.visible));
 const module=far.modules.get('orchard');cam.position.copy(module.root.parent.position).add(new T.Vector3(0,0,2));far.update(cam,900);assert.equal(module.detail.visible,true);
 // Aggregate scene, two LOD bounds, every cap and tube in actual positions.
 for(const visible of [false,true]){for(const v of far.modules.values())v.detail.visible=visible;const all=extractVisibleSurfaces(exterior.group);const r=overlappingSurfaces(exterior.group,{surfaces:all});assert.deepEqual(r.results,[],'aggregate LOD='+visible);console.log('REMOTE_FULL_STATION',compact,visible,r.triangleCount,r.meshCount);}
 far.dispose();for(const shell of exterior.shellGroups.values())assert.ok(!shell.children.some(o=>o.name.startsWith('Actual distant furnishings')));
 exterior.dispose();
});
