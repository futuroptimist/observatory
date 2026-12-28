import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {inflateSync} from 'node:zlib';
const read=name=>fs.readFileSync(new URL('../src/'+name,import.meta.url));
function decodePNG(name,size){
 const bytes=read(name);assert.equal(bytes.subarray(0,8).toString('hex'),'89504e470d0a1a0a');
 assert.equal(bytes.readUInt32BE(16),size);assert.equal(bytes.readUInt32BE(20),size);
 assert.equal(bytes[24],8);assert.equal(bytes[25],6); // RGBA
 const chunks=[];for(let p=8;p<bytes.length;){const len=bytes.readUInt32BE(p),type=bytes.toString('ascii',p+4,p+8);if(type==='IDAT')chunks.push(bytes.subarray(p+8,p+8+len));p+=12+len;}
 const raw=inflateSync(Buffer.concat(chunks));assert.equal(raw.length,size*(size*4+1));
 const pixel=(x,y)=>raw.subarray(y*(size*4+1)+1+4*x,y*(size*4+1)+1+4*x+4).toString('hex');
 for(let y=0;y<size;y++)assert.equal(raw[y*(size*4+1)],0);
 return pixel;
}
test('favicon PNG native 16px and 32px are transparent original pixel art with exact integer scaling',()=>{
 const a=decodePNG('favicon-16.png',16),b=decodePNG('favicon-32.png',32);
 const colors=new Set();
 for(let y=0;y<16;y++)for(let x=0;x<16;x++){
  colors.add(a(x,y));
  for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++)assert.equal(b(x*2+dx,y*2+dy),a(x,y));
 }
 assert.ok(colors.has('00000000'));assert.ok(colors.has('fa805dff'));assert.ok(colors.has('f7fcf8ff'));assert.ok(colors.has('203047ff'));assert.ok(colors.has('95ebebff'));
 assert.equal(a(0,0),'00000000');assert.equal(a(15,15),'00000000');
 // Eye pupils, shell spot and phone stay separate and discernible at 16px.
 assert.equal(a(6,3),'203047ff');assert.equal(a(9,3),'203047ff');
 assert.equal(a(7,8),'f7fcf8ff');assert.equal(a(13,6),'95ebebff');
});
test('favicon SVG is a self-contained crisp 16-unit grid and HTML advertises both exact-size PNG fallbacks',()=>{
 const svg=read('favicon.svg').toString();
 assert.match(svg,/viewBox="0 0 16 16" shape-rendering="crispEdges"/);
 assert.doesNotMatch(svg,/<(?:script|image|foreignObject)\b|\bhref=|\bon\w+=/i);
 assert.match(svg,/<title>Kepler the crab<\/title>/);
 const html=read('index.html').toString();
 assert.match(html,/<link rel="icon" type="image\/png" sizes="16x16" href="\.\/favicon-16.png">/);
 assert.match(html,/<link rel="icon" type="image\/png" sizes="32x32" href="\.\/favicon-32.png">/);
 assert.match(html,/<link rel="icon" type="image\/svg\+xml" sizes="any" href="\.\/favicon.svg">/);
});
