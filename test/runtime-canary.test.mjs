import test from 'node:test';
import assert from 'node:assert/strict';
import {createWorker} from '../worker/index.js';
const get=(path,headers={},method='GET')=>new Request('https://observatory.example'+path,{method,headers});
const worker=createWorker({'/index.html':{type:'text/html',text:'scene'},'/server-clock.txt':{type:'text/plain',text:'Kepler station UTC clock v1\n'},'/x.glb':{type:'model/gltf-binary',base64:'AAEC/w=='}});
test('former canary and arbitrary secret names are inaccessible even with synthetic headers and populated bindings',async()=>{
 const env={foobar:'inert-test-fixture',FIXTURE_ONLY:'inert-secret-fixture'};
 for(const route of ['/api/runtime-canary','/api/runtime-secrets/FIXTURE_ONLY','/api/runtime-canary?key=foobar']){
  for(const headers of [{},{'oai-authenticated-user-id':'fixture-owner','Sec-Fetch-Site':'same-origin'}]){
   const r=await worker.fetch(get(route,headers),env);assert.equal(r.status,404);assert.equal(await r.text(),'Not found');
  }
 }
});
test('server-backed scene routes retain binary bytes, correct types, fresh no-cache clock and normal HEAD',async()=>{
 assert.equal(await (await worker.fetch(get('/'),{})).text(),'scene');
 const r=await worker.fetch(get('/x.glb'));assert.equal(r.headers.get('content-type'),'model/gltf-binary');assert.deepEqual([...new Uint8Array(await r.arrayBuffer())],[0,1,2,255]);
 const clock=await worker.fetch(get('/server-clock.txt?request=unique'));assert.equal((await clock.text()).trim(),'Kepler station UTC clock v1');assert.ok(Number.isFinite(Date.parse(clock.headers.get('Date'))));assert.match(clock.headers.get('cache-control'),/no-store/);
 assert.equal(await (await worker.fetch(get('/x.glb',{},'HEAD'))).text(),'');
 assert.equal((await worker.fetch(get('/x.glb',{},'POST'))).status,405);
});
