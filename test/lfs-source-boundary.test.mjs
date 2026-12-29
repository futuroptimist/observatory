import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {execFileSync} from 'node:child_process';

const sources = [
 ['assets/crab.blend',816956,'930334553b2c52c6a71407dc1e592f59b8da86d8016bab199df8a1fd47d843a4'],
 ['assets/expansion/fabrication.blend',202616,'a79c97ebab5bb618b593d5dbdf0dc779b6305cdd99c4ea254cab376310c1fa2e'],
 ['assets/expansion/orchard.blend',204337,'0f796818fdbb99664e8ec9e60b335a857c432f4591fffa6017e8d946e6ef9e27'],
 ['assets/expansion/promenade.blend',202801,'6a67284ed6fd2125e788b08d477547c0eeaed7788aa4aa8b275d770f6323e387'],
 ['assets/expansion/resource-loop.blend',201305,'de7b784100de92f697eb6f440801a4f2eee8b217dc404ba6ec169a1bc6241232'],
 ['assets/expansion/science-gallery.blend',210615,'5b970c72028cbe9d4abd92d9ef5aa866d62d8479607644ada6615d2b32ad9055'],
 ['assets/observatory.blend',4479572,'c1e12364fdb8a95da8f318dd24554355f2b9d3c5c6454c6eb5351752f9cefc35'],
 ['assets/promenade-board-tv.blend',483736,'406de356a08f7f2f1b269be82fe25d276c5a8f267b4ed18a4e41f3b2e8cf5123'],
];
const git=(...args)=>execFileSync('git',args).toString();
test('original editable Blender sources use exact LFS pointers, with real hydrated bytes; runtime GLBs remain ordinary Git',()=>{
 const tracked=git('ls-files','-z','*.blend').split('\0').filter(Boolean);
 assert.deepEqual(tracked.sort(),sources.map(([p])=>p).sort());
 for(const [path,size,oid] of sources){
  assert.equal(git('show',':'+path),`version https://git-lfs.github.com/spec/v1\noid sha256:${oid}\nsize ${size}\n`);
  assert.equal(git('check-attr','filter','--',path).trim(),`${path}: filter: lfs`);
  const data=readFileSync(path);
  assert.equal(data.length,size,path+' must be hydrated');
  assert.equal(createHash('sha256').update(data).digest('hex'),oid,path);
 }
 const glbs=git('ls-files','-z','*.glb').split('\0').filter(Boolean);
 assert.equal(glbs.length,14);
 for(const path of glbs){
  assert.equal(git('check-attr','filter','--',path).trim(),`${path}: filter: unspecified`);
  assert.equal(readFileSync(path).subarray(0,4).toString(),'glTF',path);
  assert.equal(git('hash-object','--no-filters',path).trim(),git('rev-parse',':'+path).trim(),path+' ordinary Git bytes');
 }
});
