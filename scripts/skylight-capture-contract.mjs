// Offline validation for original public browser motion evidence. No browser,
// renderer, source or clock mutation lives here.
import assert from 'node:assert/strict';
export const CAPTURE_LIMITS=Object.freeze({
 initialPosition:.03,initialAngle:.012,initialFov:.1,initialSpin:.25,
 fixedInputMs:800,inputToleranceMs:175,pairInputToleranceMs:175,
 actionPointPixelTolerance:2,maxScreenshotSampleGapMs:450,
 midLow:.30,midHigh:.70,midSpan:.24,midPosition:2.0,midAngle:.40,midFov:2,midBracketMs:450,
 stablePosition:.02,stableAngle:.01,stableFov:.1,stableBracketMs:1500,
 maxTraceSamples:8000,maxVideoBytes:32*1024*1024,maxPngBytes:3*1024*1024});
// Additional pre-capture readiness, not a substitute for screenshot brackets.
// The production renderer reduces its backing scale after eight slow frames.
// Require a full window of nine actual initialized RAF observations before
// starting the first capture; there is no override or fabricated clock.
export const CAPTURE_WARMUP=Object.freeze({framesRequired:9,maxGapMs:CAPTURE_LIMITS.maxScreenshotSampleGapMs,timeoutMs:60000});
// The pinned Chromium protocol supports faster lossless PNG encoding.
// Keep the true full viewport surface and the existing PNG size limit.
export const CAPTURE_PNG_OPTIONS=Object.freeze({format:'png',fromSurface:true,captureBeyondViewport:false,optimizeForSpeed:true});

// This function runs in the browser context via page.evaluate. It only
// samples the preexisting read-only observer from genuine RAF callbacks.
// Record all warmup restart counts for diagnostics, and fail within a
// bounded window if a stable, sufficiently sampled backing is unavailable.
export function observeWarmupCadence({framesRequired,maxGapMs,timeoutMs}){
 return new Promise((resolve,reject)=>{
  const startedAt=performance.now(),keys=['width','height','cssWidth','cssHeight'];let frames=[],observed=0,resizeRestarts=0,gapRestarts=0,stateRestarts=0,maxObservedGapMs=0,previous=null,done=false;
  const diagnostics=()=>({startedAt,endedAt:performance.now(),observed,resizeRestarts,gapRestarts,stateRestarts,maxObservedGapMs,frames});
  const fail=message=>{done=true;clearTimeout(timer);reject(Error(message+': '+JSON.stringify(diagnostics())));};
  const timer=setTimeout(()=>fail('capture renderer cadence unavailable within warmup bound'),timeoutMs);
  const sample=()=>{
   if(done)return;
   if(performance.now()-startedAt>timeoutMs)return fail('capture renderer cadence unavailable within warmup bound');
   let p;try{p=window.__captureEvidence.observe();}catch{return fail('capture warmup observation failed');}observed++;
   if(!p||!Number.isFinite(p.time)||!p.canvas||!keys.every(k=>Number.isInteger(p.canvas[k])&&p.canvas[k]>0)||p.orbitRate!==0||p.orbitTime!==0||p.skylight!==false||p.transitioning!==false||!(p.drawCalls>0&&p.triangles>0)){
    stateRestarts++;frames=[];previous=null;
   }else{
    const gap=previous===null?0:p.time-previous.time;maxObservedGapMs=Math.max(maxObservedGapMs,gap);
    if(previous!==null&&(gap<=0||gap>maxGapMs)){gapRestarts++;frames=[];}
    if(previous!==null&&keys.some(k=>previous.canvas[k]!==p.canvas[k])){resizeRestarts++;frames=[];}
    frames.push(p);previous=p;
    if(frames.length===framesRequired){
     const result=diagnostics();if(result.endedAt-startedAt>timeoutMs)return fail('capture renderer cadence unavailable within warmup bound');
     done=true;clearTimeout(timer);resolve(result);return;
    }
   }
   requestAnimationFrame(sample);
  };
  requestAnimationFrame(sample);
 });
}
export const distance=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
export const quaternionAngle=(a,b)=>2*Math.acos(Math.max(0,Math.min(1,Math.abs(a.reduce((s,x,i)=>s+x*b[i],0)))));
export const spinDistance=(a,b)=>Math.abs(Math.atan2(Math.sin(a-b),Math.cos(a-b)));
function finiteVec(a,n,name){assert.ok(Array.isArray(a)&&a.length===n&&a.every(Number.isFinite),name);}
export function assertPose(p){
 assert.ok(p&&Number.isFinite(p.time)&&Number.isFinite(p.fov)&&Number.isFinite(p.skyAngle)&&Number.isFinite(p.orbitTime), 'invalid pose scalar');
 finiteVec(p.position,3,'position');finiteVec(p.quaternion,4,'quaternion');finiteVec(p.actor,2,'actor');
 assert.ok(Math.abs(Math.hypot(...p.quaternion)-1)<1e-5,'non-unit camera quaternion');
 assert.equal(p.module,'observatory');assert.equal(p.visited,0);assert.equal(p.orbitRate,0);assert.ok(Math.abs(p.orbitTime)<1e-6,'orbit must be paused/reset through GUI');
 assert.equal(p.shadow,'off');assert.equal(p.shadowEffective,false);assert.equal(p.season,'newyear');assert.equal(p.seasonPreview,true);
 assert.ok(typeof p.skylight==='boolean'&&typeof p.transitioning==='boolean');
 assert.ok(p.canvas&&['width','height','cssWidth','cssHeight'].every(k=>Number.isInteger(p.canvas[k])&&p.canvas[k]>0),'actual canvas readback');
 assert.ok(Number.isInteger(p.drawCalls)&&p.drawCalls>=0&&Number.isInteger(p.triangles)&&p.triangles>=0,'actual renderer count readback');assert.ok(p.fov>=16-1e-6&&p.fov<=72+1e-6);
}
export function assertSamePose(a,b,{position=CAPTURE_LIMITS.initialPosition,angle=CAPTURE_LIMITS.initialAngle,fov=CAPTURE_LIMITS.initialFov}={}){
 assertPose(a);assertPose(b);assert.ok(distance(a.position,b.position)<=position,'camera position mismatch');
 assert.ok(quaternionAngle(a.quaternion,b.quaternion)<=angle,'camera attitude mismatch');
 assert.ok(Math.abs(a.fov-b.fov)<=fov,'camera FOV mismatch');assert.ok(distance(a.actor,b.actor)<.001,'actor mismatch');
}
export function assertSameCanvas(a,b){
 assertPose(a);assertPose(b);assert.deepEqual(a.canvas,b.canvas,'measured canvas backing/CSS extent mismatch');
}
// Independently verify the browser's accepted warmup window, including
// actual elapsed time, pose, extent, rendered scene and every frame gap.
export function assertWarmupCadence(receipt){
 const {framesRequired,maxGapMs,timeoutMs}=CAPTURE_WARMUP;
 assert.ok(receipt&&Array.isArray(receipt.frames)&&receipt.frames.length===framesRequired,'actual warmup frame count');
 const {startedAt,endedAt,observed,resizeRestarts,gapRestarts,stateRestarts,maxObservedGapMs,frames}=receipt;
 assert.ok([startedAt,endedAt,maxObservedGapMs].every(Number.isFinite)&&endedAt>=startedAt&&endedAt-startedAt<=timeoutMs,'actual bounded warmup time');
 assert.ok(Number.isInteger(observed)&&observed>=framesRequired&&[resizeRestarts,gapRestarts,stateRestarts].every(n=>Number.isInteger(n)&&n>=0&&n<=observed),'warmup restart diagnostics');
 const first=frames[0],last=frames.at(-1);let maxGap=0;
 for(let i=0;i<frames.length;i++){
  const p=frames[i];assertPose(p);assert.equal(p.skylight,false);assert.equal(p.transitioning,false);
  assert.ok(p.drawCalls>0&&p.triangles>0,'warmup requires actual rendered scene');
  assert.ok(p.time>=startedAt&&p.time<=endedAt,'warmup frame outside observed interval');
  assertSameCanvas(first,p);assertSamePose(first,p,{position:CAPTURE_LIMITS.stablePosition,angle:CAPTURE_LIMITS.stableAngle,fov:CAPTURE_LIMITS.stableFov});
  if(i){const gap=p.time-frames[i-1].time;assert.ok(gap>0&&gap<=maxGapMs,'warmup frame cadence gap');maxGap=Math.max(maxGap,gap);}
 }
 assert.ok(maxObservedGapMs>=maxGap,'warmup gap diagnostic inconsistent');
 return {frames:framesRequired,windowMs:last.time-first.time,maxSampleGapMs:maxGap,elapsedMs:endedAt-startedAt,canvas:{...last.canvas}};
}
export function assertInitialPair(a,b){
 assertSamePose(a,b);assertSameCanvas(a,b);for(const p of [a,b]){assert.equal(p.skylight,false);assert.equal(p.transitioning,false);}
 assert.ok(spinDistance(a.skyAngle,b.skyAngle)<=CAPTURE_LIMITS.initialSpin,'initial spin mismatch');
}
export function phase(p,start,target){
 const span=quaternionAngle(start.quaternion,target.quaternion);assert.ok(span>.2,'nontrivial intended angle');
 return quaternionAngle(start.quaternion,p.quaternion)/span;
}
export function assertScreenshotBracket(before,after,{kind,start,target}){
 assertPose(before);assertPose(after);
 const dt=after.time-before.time;assert.ok(dt>=0,'nonmonotonic screenshot');assertSameCanvas(before,after);
 if(kind==='mid'){
  assert.equal(before.transitioning,true);assert.equal(after.transitioning,true);
  const a=phase(before,start,target),b=phase(after,start,target);const l=CAPTURE_LIMITS;
  assert.ok(a>=l.midLow&&a<=l.midHigh&&b>=l.midLow&&b<=l.midHigh,'midshot phase outside declared interval');
  assert.ok(Math.abs(b-a)<=l.midSpan,'phase drift across screenshot');assert.ok(dt<=l.midBracketMs,'midshot timestamp bracket too broad');
  assert.ok(distance(before.position,after.position)<=l.midPosition,'midshot translation drift');
  assert.ok(quaternionAngle(before.quaternion,after.quaternion)<=l.midAngle,'midshot angular drift');
  assert.ok(Math.abs(before.fov-after.fov)<=l.midFov,'midshot FOV drift');
  return {kind,phase:[a,b],bracketMs:dt};
 }
 assert.equal(kind,'stable');assert.equal(before.transitioning,false);assert.equal(after.transitioning,false);assert.equal(before.skylight,after.skylight,'stable mode changed');
 assert.ok(dt<=CAPTURE_LIMITS.stableBracketMs,'stable screenshot bracket too broad');
 assertSamePose(before,after,{position:CAPTURE_LIMITS.stablePosition,angle:CAPTURE_LIMITS.stableAngle,fov:CAPTURE_LIMITS.stableFov});
 return {kind,bracketMs:dt};
}
// Surface captures are bracketed by all observed RAF states, not just two
// endpoint snapshots. A slow/unsampled or transiently displaced pose fails.
export function assertContinuousBracket(before,after,frames,options){
 const result=assertScreenshotBracket(before,after,options);
 assert.ok(Array.isArray(frames)&&frames.length<=CAPTURE_LIMITS.maxTraceSamples,'screenshot sample count');
 const all=[before,...frames,after];let maxGap=0;
 for(let i=1;i<all.length;i++){
  const gap=all[i].time-all[i-1].time;
  assert.ok(Number.isFinite(gap)&&gap>=0&&gap<=CAPTURE_LIMITS.maxScreenshotSampleGapMs,'screenshot sample gap');
  maxGap=Math.max(maxGap,gap);
 }
 for(const p of frames){
  assertScreenshotBracket(before,p,options);assertScreenshotBracket(p,after,options);
 }
 return {...result,samples:all.length,maxSampleGapMs:maxGap};
}
export function assertActionPoint(point,id,viewport){
 assert.ok(point&&point.id===id&&point.hitId===id&&point.enabled===true&&point.visible===true,'visible enabled hit-tested action required');
 assert.ok([point.x,point.y,point.time,point.skyAngle].every(Number.isFinite),'invalid action point');
 assert.ok(point.x>=0&&point.x<viewport.width&&point.y>=0&&point.y<viewport.height,'action point outside viewport');
}
// The transport delay alone is not the correctness criterion: the same
// synchronous trusted event must still hit the live actionable target.
export function assertLiveHitReceipt(point,event,id,viewport){
 assertActionPoint(point,id,viewport);
 assert.ok(event&&event.id===id&&event.trusted===true&&Number.isFinite(event.time),'actual trusted input required');
 const live=event.live;assertActionPoint(live,id,viewport);
 assert.equal(live.eventHitId,id,'actual event hit target mismatch');
 const age=event.time-point.time;
 assert.ok(age>=0&&live.time>=event.time&&event.pose?.time>=live.time,'nonmonotonic action event');
 const tol=CAPTURE_LIMITS.actionPointPixelTolerance;
 assert.ok(Math.hypot(live.x-point.x,live.y-point.y)<=tol,'stale or relocated action point');
 assert.ok(Number.isFinite(event.x)&&Number.isFinite(event.y)&&Math.hypot(event.x-point.x,event.y-point.y)<=tol&&Math.hypot(event.x-live.x,event.y-live.y)<=tol,'actual event missed action point');
 return age; // measured diagnostic, not a proxy for live target/phase validity
}
export function assertActionReceipt(point,event,{id,skylight,transitioning},viewport){
 const age=assertLiveHitReceipt(point,event,id,viewport);
 for(const p of [point,event.live]){assert.equal(p.skylight,skylight);assert.equal(p.transitioning,transitioning);}
 assertInput(event,{id,skylight,transitioning});return age;
}
export function assertOrbitSetupChanges(changes,pointerTime){
 assert.ok(Number.isFinite(pointerTime)&&Array.isArray(changes)&&changes.length>0,'actual trusted orbit control change required');
 let last=pointerTime;
 for(const c of changes){assert.ok(c.id==='orbit-rate'&&c.trusted===true&&Number.isFinite(c.time)&&c.time>=last,'invalid orbit control change');last=c.time;}
 assert.equal(changes.at(-1).value,'0','orbit did not select pause');
}
export function assertSetupState(state,touch){
 assert.deepEqual(state,{menuOpen:false,orbitChecked:!touch,rate:'0',orbitRate:0,orbitTime:0},'actual menu/checkbox/orbit setup mismatch');
}
export function assertMidPair(a,b){
 assert.equal(a.kind,'mid');assert.equal(b.kind,'mid');
 assert.ok(Math.abs((a.phase[0]+a.phase[1])/2-(b.phase[0]+b.phase[1])/2)<=.15,'midshot pairs not comparable in angular phase');
}
export function assertInput(event,{id,skylight,transitioning}){
 assert.ok(event&&event.trusted===true&&event.id===id&&Number.isFinite(event.time),'actual trusted input required');
 assertPose(event.pose);assert.equal(event.pose.skylight,skylight);assert.equal(event.pose.transitioning,transitioning);
}
export function assertInputTiming(start,next){
 const delta=next.time-start.time;
 assert.ok(Math.abs(delta-CAPTURE_LIMITS.fixedInputMs)<=CAPTURE_LIMITS.inputToleranceMs,'input missed preregistered wall time');
 return delta;
}
export function assertInputTimingPair(a,b){assert.ok(Math.abs(a-b)<=CAPTURE_LIMITS.pairInputToleranceMs,'paired input timing mismatch');}
export function assertFlightTrace(frames,{start,end,mode}){
 assert.ok(Array.isArray(frames)&&frames.length>=10&&frames.length<=CAPTURE_LIMITS.maxTraceSamples,'trace sample count');
 let prior=frames[0].time,active=0;for(const p of frames){assertPose(p);assert.ok(p.time>=prior,'trace clock went backwards');prior=p.time;if(p.transitioning)active++;}
 assert.ok(active>=5,'flight not observed');assert.ok(frames.some(p=>p.transitioning&&p.drawCalls>0&&p.triangles>0),'no actual rendered scene counts during flight');assertSamePose(frames[0],start);assertSamePose(frames.at(-1),end);
 assert.equal(frames.at(-1).transitioning,false);assert.equal(frames.at(-1).skylight,mode);
 return {samples:frames.length,activeSamples:active,wallMs:frames.at(-1).time-frames[0].time};
}
export function assertArtifact(name,{bytes,sha256,width,height},viewport){
 assert.match(name,/^(baseline|candidate)-(desktop|portrait)\/(?:[a-z0-9-]+)\.(png|webm)$/);
 assert.match(sha256,/^[0-9a-f]{64}$/);assert.ok(bytes>1000);
 if(name.endsWith('.png')){assert.ok(bytes<=CAPTURE_LIMITS.maxPngBytes);assert.equal(width,viewport.width);assert.equal(height,viewport.height);}
 else assert.ok(bytes<=CAPTURE_LIMITS.maxVideoBytes);
}
