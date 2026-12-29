// Fail-closed standalone source and generated-artifact privacy guard.
// Exact private deny-list review is separately performed outside the public tree.
import assert from 'node:assert/strict';
import {readFileSync,readdirSync,lstatSync,existsSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
import {resolve,relative,extname} from 'node:path';
import {BOARD_SNAPSHOT} from '../src/board-tv-data.js';
const root=resolve(import.meta.dirname,'..');
const pathPattern=/(^|\/)(\.git|\.env(?:\..*)?|\.openai|node_modules|\.build|\.sites-preview[^/]*)(\/|$)|\.(?:blend[12]|log|sqlite3?|db|pem|key|p12|pfx|tar|zip)$/i;
const patterns=[
 ['private hosting identity',new RegExp('appg'+'(?:prj|dep|ver)_[a-z0-9]+','i')],
 ['private hosted Site URL',new RegExp('chatgpt'+String.raw`(?:\\?\.)site`,'i')],
 ['channel/account identifier',/\b[CTUWB](?=[A-Z0-9]{9,13}\b)(?=[A-Z0-9]*\d)[A-Z0-9]{9,13}\b/],
 ['real board card ID',new RegExp('\\bK'+'-\\d{2,}\\b')],
 ['private channel URL',new RegExp('sl'+'ack'+String.raw`(?:\\?\.)com(?:\\?\/)(?:archives|api)`,'i')],
 ['named messaging destination',/(?:sending|sent|posting|posted) (?:to|in|via) #[a-z0-9][a-z0-9_-]+/i],
 ['provider-specific mock field',new RegExp('sl'+'ack(?:Url|_rejected)','i')],
 ['local personal filesystem path',new RegExp('/(?:Us'+'ers|work'+'space/scratch)/')],
 ['credential-shaped string',new RegExp('(?:xo'+'x[baprs]-[\\w-]{10,}|gh[pousr]_[A-Za-z0-9]{20,}|s'+'k-[A-Za-z0-9]{20,}|-----BEGIN [A-Z ]*PRIVATE KEY-----)')]
];
function verifyText(name,text){for(const [label,pattern] of patterns){assert.ok(!pattern.test(text),`${name}: ${label}`);}}
// Synthetic negative controls prove the deny patterns without embedding real private values.
for(const sample of ['appg'+'prj_example','https://fixture.'+'chatgpt'+'.site','C0'+'EXAMPLE1234','K'+'-987','https://fixture.'+'sl'+'ack'+'.com/archives/example','/Us'+'ers/sample/secret','xo'+'xb-synthetic-fixture','Sending to '+'#fictional-destination','sl'+'ackUrl'])assert.throws(()=>verifyText('synthetic negative control',sample));
verifyText('safe synthetic control','EXAMPLE-001 · local educational scene');
function inspectGlb(name,bytes){assert.equal(bytes.subarray(0,4).toString(),'glTF',name);assert.equal(bytes.readUInt32LE(8),bytes.length,name);const n=bytes.readUInt32LE(12);assert.equal(bytes.readUInt32LE(16),0x4e4f534a,name);const metadata=JSON.parse(bytes.subarray(20,20+n).toString());verifyText(name,JSON.stringify(metadata));function walk(v){if(!v||typeof v!=='object')return;for(const [k,x] of Object.entries(v)){if(k==='uri')assert.ok(typeof x==='string'&&x.startsWith('data:'),`${name}: external resource URI`);walk(x);}}walk(metadata);}
const list=execFileSync('git',['ls-files','--cached','--others','--exclude-standard','-z'],{cwd:root}).toString().split('\0').filter(Boolean);const paths=[...new Set(list)].sort();let scanned=0,assets=0;const textExt=new Set(['.js','.mjs','.md','.json','.html','.css','.py','.txt','.svg','.yml','.yaml']);
for(const name of paths){assert.ok(!pathPattern.test(name),`unexpected source path ${name}`);const p=resolve(root,name),st=lstatSync(p);assert.ok(st.isFile()&&!st.isSymbolicLink(),name);const b=readFileSync(p),ext=extname(name);if(ext==='.glb'){inspectGlb(name,b);assets++;}else if(ext==='.blend'||ext==='.png'||ext==='.jpg'||ext==='.webp'){assets++;}else if(textExt.has(ext)){verifyText(name,b.toString('utf8'));}else if(name==='.gitattributes'){assert.equal(b.toString('utf8'),'*.blend filter=lfs diff=lfs merge=lfs -text\n');}else assert.ok(name==='.gitignore'||name==='LICENSE',`unreviewed source type ${name}`);scanned++;}
assert.equal(BOARD_SNAPSHOT.mode,'synthetic-demo');assert.ok(BOARD_SNAPSHOT.cards.every(c=>/^EXAMPLE-\d{3}$/.test(c.id)));assert.equal(existsSync(resolve(root,'worker/sl'+'ack-relay.js')),false);assert.equal(existsSync(resolve(root,'.openai')),false);assert.equal(existsSync(resolve(root,'drizzle')),false);
if(process.argv.includes('--built')){const d=resolve(root,'dist');assert.deepEqual(readdirSync(d),['server']);assert.deepEqual(readdirSync(resolve(d,'server')),['index.js']);const bundle=readFileSync(resolve(d,'server/index.js'),'utf8');for(const [label,pattern] of patterns.filter(([k])=>k!=='channel/account identifier'))assert.ok(!pattern.test(bundle),`generated Worker: ${label}`);const worker=(await import('../dist/server/index.js')).default;for(const file of readdirSync(resolve(root,'src')).filter(n=>/\.(?:js|html|css|svg|txt)$/.test(n))){const r=await worker.fetch(new Request('https://example.invalid/'+file));assert.equal(r.status,200,file);verifyText('generated route '+file,await r.text());}
const result=await worker.fetch(new Request('https://example.invalid/api/relay/config'),new Proxy({}, {get(){throw Error('runtime binding accessed')}}));assert.equal(result.status,503);assert.deepEqual(await result.json(),{configured:false,connected:false,error:'relay_not_configured'});}
console.log('PUBLIC_BOUNDARY_PASS',JSON.stringify({sourcePaths:scanned,assets,generated:process.argv.includes('--built'),note:'Binary editable/raster manual review and private exact deny-list gate are separate required checks.'}));
