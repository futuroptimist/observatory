// Genuine original browser screencast stream, encoded only AFTER the browser
// context closes. The pinned Playwright Chromium recorder uses the same
// JPEG90 full-viewport CDP stream and 25 fps VP8 encoding. Its live FFmpeg
// thread competes with software WebGL; defer this work without changing any
// app, screenshot, phase or input evidence. Never use these JPEGs as PNG stills.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {createRequire} from 'node:module';
import {readFileSync,statSync} from 'node:fs';
import {dirname,resolve} from 'node:path';
import {spawn} from 'node:child_process';
import {Readable} from 'node:stream';
import {pipeline} from 'node:stream/promises';

export const VIDEO_LIMITS=Object.freeze({fps:25,maxFrames:16000,maxFrameBytes:3*1024*1024,maxSourceBytes:256*1024*1024,maxDurationMs:20*60*1000,firstFrameTimeoutMs:30000,commandTimeoutMs:30000,encodeTimeoutMs:180000,maxOutputBytes:32*1024*1024});
const sha=data=>createHash('sha256').update(data).digest('hex');
export const screencastOptions=({width,height})=>({format:'jpeg',quality:90,maxWidth:width,maxHeight:height,everyNthFrame:1});
async function bounded(promise,timeoutMs,label){
 let timer;try{return await Promise.race([promise,new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error(label+' timed out')),timeoutMs);})]);}
 finally{clearTimeout(timer);}
}

// Read the ORIGINAL browser-provided JPEG SOF dimensions; no decoded,
// rescaled, padded or reconstructed image is accepted as a source frame.
export function jpegDimensions(b){
 assert.ok(Buffer.isBuffer(b)&&b.length>=12&&b[0]===0xff&&b[1]===0xd8&&b.at(-2)===0xff&&b.at(-1)===0xd9,'actual complete JPEG stream frame');
 for(let i=2;i<b.length;){
  assert.equal(b[i++],0xff,'invalid JPEG marker');
  while(b[i]===0xff)i++;const marker=b[i++];
  assert.ok(marker!==0xd9&&marker!==0xda,'JPEG has no SOF');
  assert.ok(i+2<=b.length,'truncated JPEG length');const n=b.readUInt16BE(i);
  assert.ok(n>=2&&i+n<=b.length,'truncated JPEG segment');
  if([0xc0,0xc1,0xc2,0xc3,0xc5,0xc6,0xc7,0xc9,0xca,0xcb,0xcd,0xce,0xcf].includes(marker)){
   assert.ok(n>=8&&b[i+2]===8,'unsupported JPEG SOF');
   const height=b.readUInt16BE(i+3),width=b.readUInt16BE(i+5);
   assert.ok(width>0&&height>0,'invalid JPEG extent');return {width,height};
  }
  i+=n;
 }
 throw Error('JPEG has no SOF');
}
function validateFrame(frame,view,prior){
 const {jpeg,metadata,sessionId,receivedMs}=frame;
 assert.ok(jpeg.length<=VIDEO_LIMITS.maxFrameBytes,'screencast frame size cap');
 assert.deepEqual(jpegDimensions(jpeg),{width:view.width,height:view.height},'actual browser screencast pixel extent');
 assert.ok(metadata&&Number.isFinite(metadata.timestamp)&&metadata.timestamp>0&&Number.isFinite(receivedMs)&&Number.isInteger(sessionId)&&sessionId>=0,'actual screencast clocks and session required');
 assert.equal(metadata.deviceWidth,view.width,'screencast device width');
 assert.equal(metadata.deviceHeight,view.height,'screencast device height');
 for(const k of ['offsetTop','pageScaleFactor','scrollOffsetX','scrollOffsetY'])assert.ok(Number.isFinite(metadata[k]),'actual screencast transform '+k);
 if(prior){assert.equal(sessionId,prior.sessionId,'screencast session changed');assert.ok(metadata.timestamp>=prior.metadata.timestamp&&receivedMs>=prior.receivedMs,'screencast time reversed; do not reorder');}
}

// Capture one full context stream before navigation through the final scenario.
// Every delivered CDP frame is ACKed and retained in event order. No live
// encoding, frame resampling or image transformation occurs in this stage.
export async function startDeferredVideo(cdp,view){
 const startedMs=performance.now(),frames=[],pending=new Set();let totalBytes=0,failure=null,stopped=false,acked=0,firstResolve,firstReject;
 const first=new Promise((resolve,reject)=>{firstResolve=resolve;firstReject=reject;});
 // Keep rejection observed even if CDP start itself fails first.
 first.catch(()=>{});
 const fail=e=>{failure??=e;firstReject(failure);};
 const onFrame=event=>{
  try{
   assert.equal(stopped,false,'late screencast frame');
   // ACK immediately as the existing Chromium recorder does. Track every
   // acknowledgement; a failed or unfinished one invalidates this stream.
   const ack=cdp.send('Page.screencastFrameAck',{sessionId:event.sessionId});
   pending.add(ack);ack.then(()=>acked++,fail).finally(()=>pending.delete(ack));
   if(failure)return;
   assert.ok(typeof event.data==='string'&&event.data.length<=Math.ceil(VIDEO_LIMITS.maxFrameBytes/3)*4,'bounded screencast payload');
   const frame={jpeg:Buffer.from(event.data,'base64'),metadata:{...event.metadata},sessionId:event.sessionId,receivedMs:performance.now()};
   validateFrame(frame,view,frames.at(-1));
   assert.ok(frames.length<VIDEO_LIMITS.maxFrames&&totalBytes+frame.jpeg.length<=VIDEO_LIMITS.maxSourceBytes,'screencast source bounds');
   frames.push(frame);totalBytes+=frame.jpeg.length;firstResolve();
  }catch(e){fail(e);}
 };
 cdp.on('Page.screencastFrame',onFrame);
 const check=()=>{if(failure)throw failure;};
 const stop=async({validate=true}={})=>{
  if(stopped)throw Error('screencast already stopped');
  try{
   await bounded(cdp.send('Page.stopScreencast'),VIDEO_LIMITS.commandTimeoutMs,'stop actual screencast');
   // Stop boundary is the actual browser response, not time synthesized from
   // metadata. Include all frames delivered before this boundary.
   const stoppedMs=performance.now();stopped=true;cdp.off('Page.screencastFrame',onFrame);
   await bounded(Promise.allSettled([...pending]),VIDEO_LIMITS.commandTimeoutMs,'acknowledge actual screencast frames');
   if(validate){check();assert.equal(acked,frames.length,'all actual frames acknowledged');assert.ok(frames.length>=2,'actual full context recording required');}
   return {frames,startedMs,stoppedMs,acked,sourceBytes:totalBytes};
  }finally{stopped=true;cdp.off('Page.screencastFrame',onFrame);}
 };
 try{
  await bounded(cdp.send('Page.startScreencast',screencastOptions(view)),VIDEO_LIMITS.commandTimeoutMs,'start actual screencast');
  await bounded(first,VIDEO_LIMITS.firstFrameTimeoutMs,'initial genuine screencast frame');
  check();
  return {count(){check();return frames.length;},stop,abort:()=>stopped?Promise.resolve():stop({validate:false})};
 }catch(e){await stop({validate:false}).catch(()=>{});throw e;}
}

// The pinned recorder repeats each original JPEG according to its observed
// CDP metadata interval, with 25 fps integer rounding and at least one frame.
// Keep that exact behavior (no claimed pixel-to-pose clock equivalence).
// Validate all timing and dimensions again after the browser is closed.
export function planDeferredVideo(recording,view){
 const {frames,startedMs,stoppedMs,acked,sourceBytes}=recording;
 assert.ok(Array.isArray(frames)&&frames.length>=2&&frames.length<=VIDEO_LIMITS.maxFrames&&acked===frames.length,'actual acknowledged full recording');
 assert.ok(Number.isFinite(startedMs)&&Number.isFinite(stoppedMs)&&stoppedMs>startedMs&&stoppedMs-startedMs<=VIDEO_LIMITS.maxDurationMs,'bounded actual video duration');
 let countedBytes=0,encodedFrames=0;const entries=[];
 for(let i=0;i<frames.length;i++){
  const f=frames[i],next=frames[i+1];validateFrame(f,view,frames[i-1]);
  assert.ok(f.receivedMs>=startedMs&&f.receivedMs<=stoppedMs,'frame outside recording boundary');
  countedBytes+=f.jpeg.length;
  const seconds=next?next.metadata.timestamp-f.metadata.timestamp:(stoppedMs-f.receivedMs)/1000;
  assert.ok(Number.isFinite(seconds)&&seconds>=0&&seconds*1000<=VIDEO_LIMITS.maxDurationMs,'bounded original frame interval');
  const repeats=Math.max(1,Math.round(VIDEO_LIMITS.fps*seconds));encodedFrames+=repeats;
  entries.push({index:i,sessionId:f.sessionId,timestamp:f.metadata.timestamp,receivedMs:f.receivedMs,metadata:f.metadata,width:view.width,height:view.height,bytes:f.jpeg.length,sha256:sha(f.jpeg),repeats});
 }
 assert.ok(countedBytes===sourceBytes&&countedBytes<=VIDEO_LIMITS.maxSourceBytes,'exact bounded original stream bytes');
 assert.ok(encodedFrames<=VIDEO_LIMITS.maxDurationMs*VIDEO_LIMITS.fps/1000+VIDEO_LIMITS.maxFrames,'bounded encoded frame count');
 const metadataSpanMs=(frames.at(-1).metadata.timestamp-frames[0].metadata.timestamp)*1000;
 assert.ok(metadataSpanMs<=stoppedMs-startedMs+2000,'screencast wall-clock span inconsistent with monotonic recording');
 return {format:'jpeg',quality:90,fps:VIDEO_LIMITS.fps,startedMs,stoppedMs,sourceFrames:frames.length,sourceBytes,encodedFrames,acked,metadataSpanMs,entries};
}

const require=createRequire(import.meta.url);
function pinnedFfmpeg(){
 // The Chromium capture job installs this same pinned Playwright dependency.
 // Resolve its exact bundled codec tool, never system ffmpeg or a new version.
 const pkg=require.resolve('playwright-core/package.json'),root=dirname(pkg);
 const version=JSON.parse(readFileSync(pkg,'utf8')).version;
 const fw=JSON.parse(readFileSync(resolve(root,'browsers.json'),'utf8')).browsers.find(b=>b.name==='ffmpeg');
 assert.equal(version,'1.54.2','review pinned recorder contract on dependency changes');
 assert.equal(fw?.revision,'1011','review pinned ffmpeg contract on dependency changes');
 const {registry}=require(resolve(root,'lib/server/registry/index.js'));
 const executable=registry.findExecutable('ffmpeg').executablePathOrDie('javascript');
 return {executable,version,revision:fw.revision};
}
export function ffmpegArgs(view,path){
 const {width:w,height:h}=view;assert.ok(Number.isInteger(w)&&Number.isInteger(h)&&w>0&&h>0&&w%2===0&&h%2===0,'exact even viewport');
 // This is the existing pinned Playwright recorder's VP8 configuration. The
 // pad/crop filter is necessarily a no-op: every original JPEG passed exact
 // pixel dimensions; keep it for fidelity with that recorder.
 // Deferred input has an explicit rate and normal probing. The live recorder's
 // direct/short-probe path lost a packet in the pinned encoder fixture.
 return ['-loglevel','error','-f','image2pipe','-framerate',String(VIDEO_LIMITS.fps),'-c:v','mjpeg','-i','pipe:0','-n','-an','-r',String(VIDEO_LIMITS.fps),'-c:v','vp8','-qmin','0','-qmax','50','-crf','8','-deadline','realtime','-speed','8','-b:v','1M','-threads','1','-vf','pad='+w+':'+h+':0:0:gray,crop='+w+':'+h+':0:0',path];
}

// Independent bounded EBML readback of actual encoded bytes. Require a
// single VP8 video track at the exact viewport and one unlaced block for
// every planned output frame, in original order at the exact 25 fps times.
// Do not infer evidence from the encoder process exit or configured extent.
function vint(b,at,id=false){
 assert.ok(at<b.length&&b[at]!==0,'invalid WebM variable integer');let mask=0x80,n=1;
 while(!(b[at]&mask)){mask>>=1;n++;}
 assert.ok(n<=(id?4:8)&&at+n<=b.length,'truncated WebM integer');
 let v=BigInt(id?b[at]:b[at]&~mask);for(let i=1;i<n;i++)v=(v<<8n)|BigInt(b[at+i]);
 const unknown=!id&&v===(1n<<BigInt(7*n))-1n;
 assert.ok(unknown||v<=BigInt(Number.MAX_SAFE_INTEGER),'oversized WebM integer');
 return {value:Number(v),next:at+n,unknown};
}
function elements(b,start,end,allowSegment=false){
 const out=[];let p=start;
 while(p<end){
  const id=vint(b,p,true),size=vint(b,id.next);const dataStart=size.next;
  assert.ok(dataStart<=end&&(!size.unknown||(allowSegment&&id.value===0x18538067)),'invalid WebM unknown element extent');
  const dataEnd=size.unknown?end:dataStart+size.value;assert.ok(dataEnd<=end,'truncated WebM element');
  out.push({id:id.value,start:dataStart,end:dataEnd});p=dataEnd;
 }
 return out;
}
const children=(b,e)=>elements(b,e.start,e.end);
function one(es,id,name){const xs=es.filter(e=>e.id===id);assert.equal(xs.length,1,name);return xs[0];}
function uint(b,e){assert.ok(e.end>e.start&&e.end-e.start<=8,'invalid WebM unsigned value');let x=0n;for(let i=e.start;i<e.end;i++)x=(x<<8n)|BigInt(b[i]);assert.ok(x<=BigInt(Number.MAX_SAFE_INTEGER),'oversized WebM unsigned value');return Number(x);}
export function assertEncodedWebm(b,view,encodedFrames){
 assert.ok(Buffer.isBuffer(b)&&b.length>4&&b.length<=VIDEO_LIMITS.maxOutputBytes,'bounded actual WebM bytes');
 const roots=elements(b,0,b.length,true);assert.equal(roots[0].id,0x1a45dfa3,'actual WebM header');
 const segment=children(b,one(roots,0x18538067,'actual WebM segment'));
 const info=children(b,one(segment,0x1549a966,'actual WebM info'));
 const scale=uint(b,one(info,0x2ad7b1,'actual WebM timestamp scale'));assert.ok(scale>0,'positive WebM timestamp scale');
 const tracks=children(b,one(segment,0x1654ae6b,'WebM track inventory'));
 const track=children(b,one(tracks,0xae,'single actual WebM video track'));
 assert.equal(uint(b,one(track,0x83,'WebM track type')),1,'actual video track');
 const trackNo=uint(b,one(track,0xd7,'WebM track number'));
 const codec=one(track,0x86,'actual WebM codec');assert.equal(b.subarray(codec.start,codec.end).toString(),'V_VP8');
 const video=children(b,one(track,0xe0,'actual WebM video dimensions'));
 assert.equal(uint(b,one(video,0xb0,'actual WebM pixel width')),view.width);
 assert.equal(uint(b,one(video,0xba,'actual WebM pixel height')),view.height);
 const periodNs=1e9/VIDEO_LIMITS.fps;
 const durations=track.filter(e=>e.id===0x23e383);
 if(durations.length){assert.equal(durations.length,1,'WebM default duration count');assert.equal(uint(b,durations[0]),periodNs,'WebM default frame period');}
 let blocks=0;
 for(const cluster of segment.filter(e=>e.id===0x1f43b675)){
  const fields=children(b,cluster),base=uint(b,one(fields,0xe7,'WebM cluster timestamp'));
  for(const f of fields){
   const block=f.id===0xa3?f:f.id===0xa0?one(children(b,f),0xa1,'WebM block group'):null;if(!block)continue;
   const trackId=vint(b,block.start);assert.ok(!trackId.unknown&&trackId.value===trackNo&&trackId.next+3<block.end,'actual WebM block track and data');
   assert.equal(b[trackId.next+2]&0x06,0,'unexpected WebM lacing');
   const ticks=base+b.readInt16BE(trackId.next);
   assert.equal(ticks*scale,blocks*periodNs,'actual WebM frame timing/order mismatch');
   blocks++;
  }
 }
 assert.equal(blocks,encodedFrames,'encoded frame count mismatch');
 return {codec:'vp8',width:view.width,height:view.height,fps:VIDEO_LIMITS.fps,frames:blocks};
}
export async function encodeDeferredVideo(recording,view,path){
 const plan=planDeferredVideo(recording,view),tool=pinnedFfmpeg(),args=ffmpegArgs(view,path);
 const child=spawn(tool.executable,args,{stdio:['pipe','ignore','pipe']});let stderr='',timer;
 child.stderr.on('data',b=>{stderr=(stderr+b.toString()).slice(-8192);});
 const exit=new Promise((resolve,reject)=>{
  child.once('error',reject);
  child.once('close',(code,signal)=>code===0?resolve():reject(Error('pinned FFmpeg failed: '+code+'/'+signal+' '+stderr)));
 });
 const chunks=function*(){for(const e of plan.entries)for(let i=0;i<e.repeats;i++)yield recording.frames[e.index].jpeg;};
 const input=pipeline(Readable.from(chunks()),child.stdin);
 try{
  await Promise.race([Promise.all([input,exit]),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('pinned FFmpeg encode timed out')),VIDEO_LIMITS.encodeTimeoutMs);})]);
 }catch(e){child.kill('SIGKILL');await Promise.allSettled([input,exit]);throw e;}
 finally{clearTimeout(timer);}
 assert.ok(statSync(path).size<=VIDEO_LIMITS.maxOutputBytes,'bounded actual WebM bytes');
 const readback=assertEncodedWebm(readFileSync(path),view,plan.encodedFrames);
 return {...plan,encodedReadback:readback,encoder:{playwright:tool.version,ffmpegRevision:tool.revision,codec:'vp8',quality:'existing pinned Playwright configuration',args:args.slice(0,-1)}};
}
