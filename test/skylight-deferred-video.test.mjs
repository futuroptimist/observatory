import test from 'node:test';
import assert from 'node:assert/strict';
import {EventEmitter} from 'node:events';
import {jpegDimensions,VIDEO_LIMITS,screencastOptions,startDeferredVideo,planDeferredVideo,ffmpegArgs,assertEncodedWebm} from '../scripts/skylight-deferred-video.mjs';

// Synthetic marker fixture only, not a browser image or a visual artifact.
// Independent actual Chromium evidence uses original, full JPEG frames.
const view={width:390,height:844};
const jpeg=(w=view.width,h=view.height)=>Buffer.from([0xff,0xd8,0xff,0xc0,0,8,8,h>>8,h&255,w>>8,w&255,1,0xff,0xd9]);
const frame=(timestamp,receivedMs,over={})=>({jpeg:jpeg(),metadata:{timestamp,deviceWidth:view.width,deviceHeight:view.height,offsetTop:0,pageScaleFactor:1,scrollOffsetX:0,scrollOffsetY:0},sessionId:1,receivedMs,...over});
const rec=frames=>({frames,startedMs:0,stoppedMs:300,acked:frames.length,sourceBytes:frames.reduce((s,x)=>s+x.jpeg.length,0)});

test('exact original JPEG extent, complete stream and existing recorder quality',()=>{
 assert.deepEqual(jpegDimensions(jpeg()),view);
 for(const b of [Buffer.from('not JPEG'),jpeg().subarray(0,-2),Buffer.from([0xff,0xd8,0xff,0xe0,0,255,0,0,0xff,0xd9,0,0])])assert.throws(()=>jpegDimensions(b));
 assert.deepEqual(screencastOptions(view),{format:'jpeg',quality:90,maxWidth:390,maxHeight:844,everyNthFrame:1});
 assert.equal(VIDEO_LIMITS.fps,25);assert.equal(VIDEO_LIMITS.maxSourceBytes,256*1024*1024);
 assert.equal(VIDEO_LIMITS.maxFrames,16000);
 assert.deepEqual(ffmpegArgs(view,'motion.webm'),['-loglevel','error','-f','image2pipe','-framerate','25','-c:v','mjpeg','-i','pipe:0','-n','-an','-r','25','-c:v','vp8','-qmin','0','-qmax','50','-crf','8','-deadline','realtime','-speed','8','-b:v','1M','-threads','1','-vf','pad=390:844:0:0:gray,crop=390:844:0:0','motion.webm']);
 assert.throws(()=>ffmpegArgs({width:389,height:844},'x'));
});
test('preserve ordered original frames with pinned 25fps interval repeats, exact bounds and hashes',()=>{
 const fs=[frame(1000,100),frame(1000.08,180),frame(1000.16,260)];const r=rec(fs),p=planDeferredVideo(r,view);
 assert.equal(p.sourceFrames,3);assert.equal(p.encodedFrames,5);assert.equal(p.acked,3);
 assert.deepEqual(p.entries.map(e=>e.index),[0,1,2]);assert.deepEqual(p.entries.map(e=>e.repeats),[2,2,1]);
 assert.ok(p.entries.every(e=>/^[0-9a-f]{64}$/.test(e.sha256)&&e.width===390&&e.height===844));
 for(const invalid of [
  {...r,acked:2},{...r,sourceBytes:1},{...r,stoppedMs:VIDEO_LIMITS.maxDurationMs+1},{...r,startedMs:101},
  rec([fs[0],{...fs[1],jpeg:jpeg(389,844)},fs[2]]),
  rec([fs[0],{...fs[1],metadata:{...fs[1].metadata,timestamp:999.9}},fs[2]]),
  rec([fs[0],{...fs[1],receivedMs:99},fs[2]]),
  rec([fs[0],{...fs[1],sessionId:2},fs[2]]),
  rec([fs[0],{...fs[1],metadata:{...fs[1].metadata,deviceWidth:392}},fs[2]]),
  rec([fs[0],{...fs[1],metadata:{...fs[1].metadata,timestamp:1100}},fs[2]]),
  rec([fs[0],{...fs[1],metadata:{...fs[1].metadata,scrollOffsetX:NaN}},fs[2]])
 ])assert.throws(()=>planDeferredVideo(invalid,view));
});
class FixtureSession extends EventEmitter{
 calls=[];failAck=false;
 async send(method,params){
  this.calls.push({method,params});
  if(method==='Page.startScreencast')queueMicrotask(()=>this.emitOriginal(1000));
  if(method==='Page.screencastFrameAck'&&this.failAck)throw Error('fixture ACK failed');
  return {};
 }
 emitOriginal(timestamp,over={}){
  const f=frame(timestamp,0,over);
  this.emit('Page.screencastFrame',{data:f.jpeg.toString('base64'),metadata:f.metadata,sessionId:f.sessionId});
 }
}
test('deferred capture starts with real-event interface and ACKs all in order before stopping',async()=>{
 const cdp=new FixtureSession(),video=await startDeferredVideo(cdp,view);assert.equal(video.count(),1);
 cdp.emitOriginal(1000.08);cdp.emitOriginal(1000.16);assert.equal(video.count(),3);
 const r=await video.stop();const p=planDeferredVideo(r,view);
 assert.equal(r.acked,3);assert.equal(p.sourceFrames,3);
 assert.deepEqual(cdp.calls.map(x=>x.method),['Page.startScreencast','Page.screencastFrameAck','Page.screencastFrameAck','Page.screencastFrameAck','Page.stopScreencast']);
 assert.deepEqual(cdp.calls[0].params,screencastOptions(view));assert.equal(cdp.listenerCount('Page.screencastFrame'),0);
});
test('deferred capture rejects reversed frames or failed acknowledgements, never silently drops',async()=>{
 const cdp=new FixtureSession(),video=await startDeferredVideo(cdp,view);
 cdp.emitOriginal(999);assert.throws(()=>video.count(),/screencast time reversed/);await video.abort();
 const cdp2=new FixtureSession(),video2=await startDeferredVideo(cdp2,view);cdp2.failAck=true;
 cdp2.emitOriginal(1000.04);await new Promise(resolve=>setImmediate(resolve));
 assert.throws(()=>video2.count(),/fixture ACK failed/);await video2.abort();
});

// Synthetic EBML structure fixture only. Actual encoded bytes are checked by
// the same independent reader before a real browser video is accepted.
const ebml=(id,...parts)=>{
 const data=Buffer.concat(parts),n=data.length;
 assert.ok(n<16383,'small fixture extent');
 const size=n<127?Buffer.from([0x80|n]):Buffer.from([0x40|(n>>8),n&255]);
 return Buffer.concat([Buffer.from(id,'hex'),size,data]);
};
const uint=n=>{const bytes=[];do{bytes.unshift(n&255);n=Math.floor(n/256);}while(n);return Buffer.from(bytes);};
const webm=(over={})=>{
 const track=ebml('ae',ebml('83',uint(1)),ebml('d7',uint(1)),ebml('86',Buffer.from(over.codec??'V_VP8')),ebml('23e383',uint(40000000)),ebml('e0',ebml('b0',uint(over.width??390)),ebml('ba',uint(844))));
 const blocks=(over.times??[0,40]).map(t=>ebml('a3',Buffer.from([0x81,t>>8,t&255,over.flags??0x80,0x11])));
 return Buffer.concat([ebml('1a45dfa3'),ebml('18538067',ebml('1549a966',ebml('2ad7b1',uint(1000000))),ebml('1654ae6b',track),ebml('1f43b675',ebml('e7',uint(0)),...blocks))]);
};
test('independent WebM readback checks actual track dimensions, codec, unlaced packet count, ordered 25fps times',()=>{
 assert.deepEqual(assertEncodedWebm(webm(),view,2),{codec:'vp8',width:390,height:844,fps:25,frames:2});
 for(const bad of [webm({width:389}),webm({codec:'V_VP9'}),webm({times:[0,80]}),webm({times:[0,0]}),webm({times:[0]}),webm({flags:0x82}),webm().subarray(0,-1)])assert.throws(()=>assertEncodedWebm(bad,view,2));
});
