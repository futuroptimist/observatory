import assert from 'node:assert/strict';
import {readFile,readdir} from 'node:fs/promises';
import worker from '../dist/server/index.js';
import {EXPANSION_MODULES} from '../src/expansion-modules.js';
import {DISTANT_AUTHORED_IDS} from '../src/distant-furnishings.js';
assert.deepEqual((await readdir(new URL('../dist/',import.meta.url))).sort(),['server']);
assert.equal(typeof worker.fetch,'function');
const names=(await readdir(new URL('../src/',import.meta.url))).map(f=>[f,'src/'+f]);
for(const f of ['observatory.glb','crab.glb','promenade-board-tv.glb',...Object.keys(EXPANSION_MODULES).map(id=>'expansion/'+id+'.glb'),...DISTANT_AUTHORED_IDS.map(id=>'distant/'+id+'.glb')])names.push(['assets/'+f,'assets/'+f]);
for(const f of ['build/three.module.min.js','build/three.core.min.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','LICENSE'])names.push(['vendor/'+f,'node_modules/three/'+f]);
names.push(['vendor/stats.js/Stats.js','node_modules/stats.js/src/Stats.js'],['vendor/stats.js/LICENSE','node_modules/stats.js/LICENSE']);
for(const [route,file] of names){
 const response=await worker.fetch(new Request('https://observatory.example/'+route));
 assert.equal(response.status,200,route);
 if(route.endsWith('.glb'))assert.equal(response.headers.get('content-type'),'model/gltf-binary');
 if(route.startsWith('favicon')){
  assert.equal(response.headers.get('content-type'),route.endsWith('.png')?'image/png':'image/svg+xml');
  const head=await worker.fetch(new Request('https://observatory.example/'+route,{method:'HEAD'}));
  assert.equal(head.status,200);assert.equal(await head.text(),'');
  const post=await worker.fetch(new Request('https://observatory.example/'+route,{method:'POST'}));
  assert.equal(post.status,405);
 }
 assert.deepEqual(Buffer.from(await response.arrayBuffer()),await readFile(new URL('../'+file,import.meta.url)),route);
}

for(const id of Object.keys(EXPANSION_MODULES)){const hidden=await worker.fetch(new Request('https://observatory.example/assets/expansion/'+id+'.blend'));assert.equal(hidden.status,404,'Editable source is not a runtime asset');}
for(const id of DISTANT_AUTHORED_IDS)for(const suffix of ['.blend','.receipt.json']){const r=await worker.fetch(new Request('https://observatory.example/assets/distant/'+id+suffix));assert.equal(r.status,404,'Distant source/provenance remains unserved');}
const oldRoute=await worker.fetch(new Request('https://observatory.example/api/runtime-canary',{headers:{'oai-authenticated-user-id':'fixture'}}),{foobar:'inert-fixture',FIXTURE_ONLY:'inert-secret'});
assert.equal(oldRoute.status,404);assert.equal(await oldRoute.text(),'Not found');
console.log('Built Worker serves all '+names.length+' exact assets; former diagnostic route is absent.');
