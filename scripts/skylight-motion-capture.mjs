// Standard hosted public browser evidence only. No alternative renderer,
// private Site, source edits, forced clicks, simulated time or injected pose.
import {chromium} from '@playwright/test';
import * as T from 'three';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {execFileSync} from 'node:child_process';
import {resolve,relative} from 'node:path';
import {pathToFileURL} from 'node:url';
import {CAPTURE_LIMITS as limits,CAPTURE_WARMUP,CAPTURE_PNG_OPTIONS,observeWarmupCadence,assertWarmupCadence,assertPose,assertSamePose,assertInitialPair,assertContinuousBracket,assertActionPoint,assertLiveHitReceipt,assertActionReceipt,assertOrbitSetupChanges,assertSetupState,assertMidPair,assertSameCanvas,assertInputTiming,assertInputTimingPair,assertFlightTrace,assertArtifact,spinDistance} from './skylight-capture-contract.mjs';
import {startDeferredVideo,encodeDeferredVideo} from './skylight-deferred-video.mjs';
const args=process.argv.slice(2);
assert.equal(args.length,5,'usage: node scripts/skylight-motion-capture.mjs BASE_DIRECTORY BASE_SHA HEAD_SHA VIEW OUTPUT_DIRECTORY');
const [baseArg,baseSha,headSha,requestedView,outputArg]=args;
const candidate=resolve(import.meta.dirname,'..'),baseline=resolve(baseArg),output=resolve(outputArg);
assert.match(baseSha,/^[0-9a-f]{40}$/);assert.match(headSha,/^[0-9a-f]{40}$/);assert.notEqual(baseSha,headSha);assert.notEqual(baseline,candidate);
const git=(root,...args)=>execFileSync('git',['-C',root,...args],{encoding:'utf8'}).trim();
const sha=b=>createHash('sha256').update(b).digest('hex');
const identities=[];
for(const [root,expected] of [[baseline,baseSha],[candidate,headSha]]){
 assert.equal(git(root,'rev-parse','HEAD'),expected,'checkout identity');
 assert.equal(git(root,'status','--porcelain'),'','capture checkout must be clean');
 const lock=await readFile(resolve(root,'package-lock.json')),worker=await readFile(resolve(root,'dist/server/index.js'));
 const paths=git(root,'ls-files','assets').split('\n').filter(p=>/\.(blend|glb)$/.test(p));assert.equal(paths.length,22);
 const assets={};for(const p of paths){const data=await readFile(resolve(root,p));if(p.endsWith('.glb'))assert.equal(data.subarray(0,4).toString(),'glTF');else assert.ok(data.length>1000,'LFS source must be hydrated');assets[p]={bytes:data.length,sha256:sha(data)};}
 identities.push({commit:expected,tree:git(root,'rev-parse','HEAD^{tree}'),lockSha256:sha(lock),workerSha256:sha(worker),assets});
}
assert.equal(identities[0].lockSha256,identities[1].lockSha256,'matched dependency lock');
assert.deepEqual(identities[0].assets,identities[1].assets,'matched source and runtime asset bytes');
await mkdir(output,{recursive:false});
const views=[{name:'desktop',width:1280,height:800,touch:false},{name:'portrait',width:390,height:844,touch:true}].filter(v=>v.name===requestedView);assert.equal(views.length,1,'unknown capture viewport');
const scenarios=['entry','return','reversal','retarget'];
const phaseTargets=[0,-1.5,-3,-4.5]; // preregistered spin phases, actual clock is never modified
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const receipts=[];
let browserVersion=browser.version();
async function captureOne(root,label,view){
 const dir=resolve(output,label+'-'+view.name);await mkdir(dir);
 const worker=(await import(pathToFileURL(resolve(root,'dist/server/index.js')).href)).default;
 const scope=await import(pathToFileURL(resolve(root,'src/skylight-camera.js')).href);
 const src=(await readdir(resolve(root,'src'))).map(f=>'/'+f);
 const known=new Set(['/',...src,'/assets/observatory.glb','/assets/crab.glb','/assets/promenade-board-tv.glb',...['orchard','fabrication','resource-loop','science-gallery','promenade'].map(n=>'/assets/expansion/'+n+'.glb'),...['observatory','orchard','fabrication','resource-loop','science-gallery','promenade'].map(n=>'/assets/distant/'+n+'.glb'),...['build/three.module.min.js','build/three.core.min.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','LICENSE','stats.js/Stats.js','stats.js/LICENSE'].map(n=>'/vendor/'+n),'/api/relay/config']);
 const unexpected=[],errors=[],requests=[];
 let origin,context,page,video,recording,report,cdp;
 const server=createServer(async(req,res)=>{try{
  const u=new URL(req.url??'/',origin),method=req.method??'GET';
  if(u.origin!==origin||!known.has(u.pathname)||!['GET','HEAD'].includes(method)){unexpected.push('server request outside allowlist');res.writeHead(403);res.end();return;}
  requests.push(u.pathname);const r=await worker.fetch(new Request(u,{method,headers:Object.fromEntries(Object.entries(req.headers).filter(([,v])=>typeof v==='string'))}));
  res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));
 }catch{res.writeHead(500);res.end('public capture fixture failed');}});
 await new Promise((done,fail)=>{server.once('error',fail);server.listen(0,'127.0.0.1',done)});origin='http://127.0.0.1:'+server.address().port;
 try{
  context=await browser.newContext({viewport:{width:view.width,height:view.height},deviceScaleFactor:1,hasTouch:view.touch,isMobile:view.touch,serviceWorkers:'block',reducedMotion:'no-preference'});
  // Same supported graphics preference as the existing ordinary public smoke.
  // No seeded navigation, actor, camera, clock or progress state.
  await context.addInitScript(()=>localStorage.setItem('kepler-observatory:graphics-v1',JSON.stringify({version:1,shadow:'off',fps:false})));
  await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==origin||!known.has(u.pathname)||!['GET','HEAD'].includes(route.request().method())){unexpected.push('browser request outside allowlist');await route.abort();return;}await route.continue();});
  await context.routeWebSocket('**/*',ws=>{unexpected.push('websocket');ws.close();});context.on('serviceworker',()=>unexpected.push('serviceworker'));
  page=await context.newPage();cdp=await context.newCDPSession(page);page.on('pageerror',()=>errors.push('pageerror'));page.on('websocket',()=>unexpected.push('websocket event'));
  // Start the original-quality actual browser stream before navigation, but
  // no FFmpeg encoder runs concurrently with the browser's evidence capture.
  video=await startDeferredVideo(await context.newCDPSession(page),view);
  const wait=p=>page.waitForFunction(p,undefined,{timeout:120000,polling:'raf'});
  await page.goto(origin+'/?season-preview=newyear');await wait(()=>window.keplerSnapshot?.().ready===true);
  const viewportReadback=await page.evaluate(()=>({width:innerWidth,height:innerHeight,dpr:devicePixelRatio,coarse:matchMedia('(pointer:coarse)').matches,touchPoints:navigator.maxTouchPoints}));
  assert.equal(viewportReadback.width,view.width);assert.equal(viewportReadback.height,view.height);assert.equal(viewportReadback.dpr,1);
  assert.equal(viewportReadback.coarse,view.touch);assert.equal(viewportReadback.touchPoints>0,view.touch);
  // An initialized r180 WebGLRenderer owns this already-created WebGL2
  // context; only query its properties. No draw, render-state or app change.
  const rendererReadback=await page.evaluate(()=>{
   const canvas=document.getElementById('world'),gl=canvas.getContext('webgl2');if(!gl)throw Error('Existing WebGL2 context missing');
   const details=gl.getExtension('WEBGL_debug_renderer_info');
   return {version:gl.getParameter(gl.VERSION),vendor:gl.getParameter(gl.VENDOR),renderer:gl.getParameter(gl.RENDERER),
    unmaskedVendor:details?gl.getParameter(details.UNMASKED_VENDOR_WEBGL):null,unmaskedRenderer:details?gl.getParameter(details.UNMASKED_RENDERER_WEBGL):null};
  });
  assert.ok(rendererReadback.version&&rendererReadback.renderer,'measured WebGL renderer readback required');
  // Observer only reads actual app snapshot and trusted events. It neither
  // controls playhead/state nor changes the DOM, event or WebGL rendering.
  await page.evaluate(()=>{
   const observe=()=>{
    const s=window.keplerSnapshot(),canvas=document.getElementById('world');return {time:performance.now(),canvas:{width:canvas.width,height:canvas.height,cssWidth:canvas.clientWidth,cssHeight:canvas.clientHeight},drawCalls:s.drawCalls,triangles:s.triangles,position:s.cameraPosition,quaternion:s.cameraQuaternion,fov:s.cameraFov,
      actor:[s.x,s.z],module:s.module,visited:s.visited.length,skyAngle:s.skyAngle,orbitRate:s.orbitRate,orbitTime:s.orbitTime,
      season:s.season,seasonPreview:s.seasonPreview,shadow:s.graphics.preferences.shadow,shadowEffective:s.graphics.effective.enabled,
      skylight:s.skylight,transitioning:s.transitioning,scopeX:s.scopeX,scopeY:s.scopeY,scopeLens:s.scopeLens};
   };
   const trace=[],events=[],setupEvents=[],setupPointerDowns=[],setupChanges=[];let active=false,overflow=false,bracket=null;
   const sample=()=>{if(active||bracket){const p=observe();if(active){if(trace.length<8000)trace.push(p);else overflow=true;}if(bracket){if(bracket.frames.length<8000)bracket.frames.push(p);else bracket.overflow=true;}}requestAnimationFrame(sample);};requestAnimationFrame(sample);
   // DOM read only: resolve the real currently visible, enabled, unobscured
   // button center. A subsequent real browser event must still hit it.
   const actionPoint=id=>{
    const button=document.getElementById(id);if(!button?.matches('button,input[type=checkbox],select')||button.matches(':disabled')||button.closest('[inert],[aria-hidden=true],[aria-disabled=true]'))return null;
    const r=button.getBoundingClientRect(),style=getComputedStyle(button),x=r.left+r.width/2,y=r.top+r.height/2;
    if(!(r.width>0&&r.height>0&&x>=0&&x<innerWidth&&y>=0&&y<innerHeight)||style.visibility!=='visible'||style.display==='none'||Number(style.opacity)<=0||style.pointerEvents==='none')return null;
    for(let n=button;n;n=n.parentElement){const css=getComputedStyle(n);if(css.display==='none'||css.visibility!=='visible'||Number(css.opacity)<=0)return null;}
    const hit=document.elementFromPoint(x,y)?.closest('button,input,select');if(hit!==button)return null;
    const s=observe();return {id,hitId:hit.id,visible:true,enabled:true,x,y,time:s.time,skyAngle:s.skyAngle,skylight:s.skylight,transitioning:s.transitioning};
   };
   const readEvent=(e,id)=>{
    const time=performance.now(),live=actionPoint(id),eventHitId=document.elementFromPoint(e.clientX,e.clientY)?.closest('button,input,select')?.id??null;
    return {id,type:e.type,trusted:e.isTrusted,time,x:e.clientX,y:e.clientY,live:live?{...live,eventHitId}:null,pose:observe()};
   };
   const onClick=e=>{
    const id=e.target.closest?.('button,input,select')?.id;
    const motion=active&&['skylight-button','scope-zoom'].includes(id),setup=['help-button','help-close','hud-orbit','orbit-rate','orbit-reset'].includes(id);
    if(motion||setup)(motion?events:setupEvents).push(readEvent(e,id));
   };
   document.addEventListener('click',onClick,true);
   // Native select popups may defer click until a choice is committed.
   // The actual pointerdown before opening its OS/browser popup is the
   // appropriate coordinate hit receipt; trusted change is checked separately.
   document.addEventListener('pointerdown',e=>{if(e.target.id==='orbit-rate')setupPointerDowns.push(readEvent(e,'orbit-rate'));},true);
   document.addEventListener('change',e=>{if(e.target.id==='orbit-rate')setupChanges.push({id:e.target.id,trusted:e.isTrusted,value:e.target.value,time:performance.now()});},true);
   window.__captureEvidence={observe,actionPoint,readSetup(){return {events:[...setupEvents],pointerdowns:[...setupPointerDowns],changes:[...setupChanges]};},start(){trace.length=0;events.length=0;overflow=false;active=true;return {trace:trace.length,events:events.length,overflow};},readEvents(){return {events:[...events],overflow};},read(){return {events:[...events],frames:[...trace],overflow};},stop(){active=false;return this.read();},
    beginBracket(){if(bracket)throw Error('capture bracket already active');bracket={before:observe(),frames:[],overflow:false};return bracket.before;},
    endBracket(){if(!bracket)throw Error('capture bracket missing');const result={...bracket,after:observe()};bracket=null;return result;}};

  });
  const snap=()=>page.evaluate(()=>window.__captureEvidence.observe());
  const readEvents=()=>page.evaluate(()=>window.__captureEvidence.readEvents());
  // Each scenario starts from a verified fresh trace AND event list. Event
  // indices are scenario-local, never cumulative across four flights.
  const startTrace=async()=>assert.deepEqual(await page.evaluate(()=>window.__captureEvidence.start()),{trace:0,events:0,overflow:false},'scenario-local observer reset');
  const stopTrace=()=>page.evaluate(()=>window.__captureEvidence.stop());
  // One page call observes a real RAF and returns the actionable point.
  // A timeout fails closed. No click occurs inside page JavaScript.
  const awaitPoint=({id,mode,transitioning,angle=null,earliest=null,latest=null})=>page.evaluate(({id,mode,transitioning,angle,earliest,latest})=>new Promise((resolve,reject)=>{
   let done=false;const fail=message=>{done=true;clearTimeout(timeout);reject(Error(message));};
   const timeout=setTimeout(()=>fail('timed out waiting for actionable phase: '+JSON.stringify({id,mode,transitioning,angle,earliest,latest,point:window.__captureEvidence.actionPoint(id)})),120000);
   const poll=()=>{
    if(done)return;const now=performance.now();if(latest!==null&&now>latest){fail('missed fixed input window before action: '+JSON.stringify({id,mode,transitioning,now,earliest,latest,point:window.__captureEvidence.actionPoint(id)}));return;}
    const p=window.__captureEvidence.actionPoint(id),d=p&&angle!==null?p.skyAngle-angle:0;
    if(p&&p.skylight===mode&&p.transitioning===transitioning&&(earliest===null||p.time>=earliest)&&(angle===null||Math.abs(Math.atan2(Math.sin(d),Math.cos(d)))<.07)){
      done=true;clearTimeout(timeout);resolve(p);return;
    }
    requestAnimationFrame(poll);
   };requestAnimationFrame(poll);
  }),{id,mode,transitioning,angle,earliest,latest});
  const nativeInput=async point=>{if(view.touch)await page.touchscreen.tap(point.x,point.y);else await page.mouse.click(point.x,point.y);};
  const readSetup=()=>page.evaluate(()=>window.__captureEvidence.readSetup());
  const setupReceipts=[];
  const setupAction=async(id,expected)=>{
   if(id==='hud-orbit')await page.locator('#'+id).scrollIntoViewIfNeeded();
   const kind=id==='orbit-rate'?'pointerdowns':'events';
   const before=(await readSetup())[kind].length,point=await awaitPoint({id,mode:false,transitioning:false});
   assertActionPoint(point,id,view);console.log('SKYLIGHT_SETUP_POINT',JSON.stringify({label,view:view.name,point}));
   await nativeInput(point);
   const data=(await readSetup())[kind];console.log('SKYLIGHT_SETUP_EVENT',JSON.stringify({label,view:view.name,id,events:data.slice(before)}));
   assert.equal(data.length,before+1,'one actual setup event required');
   const event=data[before];assert.equal(event.type,id==='orbit-rate'?'pointerdown':'click');const age=assertLiveHitReceipt(point,event,id,view);
   if(expected)await wait(expected);
   setupReceipts.push({id,point,event,age});
  };
  // Actual visible GUI state, with independent state readback after each input.
  // Selecting the native orbit control uses trusted keyboard input after a
  // real mouse/touch hit, not selectOption/DOM assignment or injected clock.
  await setupAction('help-button',()=>document.getElementById('help').open);
  if(!await page.locator('#hud-orbit').isChecked())await setupAction('hud-orbit',()=>document.getElementById('hud-orbit').checked);
  assert.equal(await page.locator('#hud-orbit').isChecked(),true);
  await setupAction('help-close',()=>!document.getElementById('help').open);
  const beforeChange=(await readSetup()).changes.length;
  await setupAction('orbit-rate',()=>document.activeElement===document.getElementById('orbit-rate'));
  const selectPointer=setupReceipts.at(-1).event;
  await page.keyboard.press('Home');await page.keyboard.press('Enter');
  await wait(()=>document.getElementById('orbit-rate').value==='0'&&window.keplerSnapshot().orbitRate===0);
  const orbitChanges=(await readSetup()).changes.slice(beforeChange);
  console.log('SKYLIGHT_SETUP_ORBIT_CHANGE',JSON.stringify({label,view:view.name,orbitChanges}));
  assertOrbitSetupChanges(orbitChanges,selectPointer.time);
  await setupAction('orbit-reset',()=>window.keplerSnapshot().orbitTime===0);
  if(view.touch){
   await setupAction('help-button',()=>document.getElementById('help').open);
   await setupAction('hud-orbit',()=>!document.getElementById('hud-orbit').checked);
   await setupAction('help-close',()=>!document.getElementById('help').open);
  }
  await wait(()=>{const s=window.keplerSnapshot();return s.orbitRate===0&&s.orbitTime===0&&!s.transitioning&&!s.skylight;});
  const setupState=await page.evaluate(()=>({menuOpen:document.getElementById('help').open,orbitChecked:document.getElementById('hud-orbit').checked,rate:document.getElementById('orbit-rate').value,orbitRate:window.keplerSnapshot().orbitRate,orbitTime:window.keplerSnapshot().orbitTime}));
  assertSetupState(setupState,view.touch);
  const aspect=view.width/view.height;
  const targetPose=(reference,lens=1)=>{
   const p=scope.scopePose({...scope.scopeNeutral(),lens},aspect),camera=new T.PerspectiveCamera(p.fov,aspect,.08,1250);camera.position.set(...p.position);camera.up.set(...p.up);camera.lookAt(...p.target);
   return {...reference,position:p.position,quaternion:camera.quaternion.toArray(),fov:p.fov,skylight:true,transitioning:false};
  };
  // Allow the real adaptive renderer to finish reducing backing resolution
  // after GUI setup and prove a usable actual RAF cadence. A slow or changing
  // backing fails this precondition; the subsequent bracket gates stay exact.
  const warmup=await page.evaluate(observeWarmupCadence,CAPTURE_WARMUP),warmupSummary=assertWarmupCadence(warmup);
  console.log('SKYLIGHT_CAPTURE_WARMUP',JSON.stringify({label,view:view.name,summary:warmupSummary,observed:warmup.observed,resizeRestarts:warmup.resizeRestarts,gapRestarts:warmup.gapRestarts,stateRestarts:warmup.stateRestarts,maxObservedGapMs:warmup.maxObservedGapMs}));
  const expectedRoom=await snap();assertPose(expectedRoom);assertSameCanvas(warmup.frames.at(-1),expectedRoom);assertSamePose(warmup.frames.at(-1),expectedRoom);
  assert.equal(expectedRoom.shadowEffective,false);assert.equal(expectedRoom.skylight,false);assert.equal(expectedRoom.transitioning,false);
  const shots=[],files=[];let videoStart=0;
  const screenshot=async(name,kind,start,target)=>{
   const path=resolve(dir,name+'.png'),before=await page.evaluate(()=>window.__captureEvidence.beginBracket());
   // The pinned Chromium renderer's actual viewport surface, via the existing
   // Playwright CDPSession. No new context, crop, animation/clock override, or
   // synthetic image. Faster lossless PNG encoding reduces screenshot
   // overhead without changing any pixel, extent or evidence requirement.
   const {data:encoded}=await cdp.send('Page.captureScreenshot',CAPTURE_PNG_OPTIONS);
   const evidence=await page.evaluate(()=>window.__captureEvidence.endBracket()),after=evidence.after;
   assert.equal(evidence.overflow,false);assert.deepEqual(evidence.before,before);
   console.log('SKYLIGHT_CAPTURE_BRACKET',JSON.stringify({label,view:view.name,name,kind,before,after,samples:evidence.frames.length,frameTimes:evidence.frames.map(p=>p.time)}));
   const bracket=assertContinuousBracket(before,after,evidence.frames,{kind,start,target});
   const bytes=Buffer.from(encoded,'base64');assert.equal(bytes.readUInt32BE(0),0x89504e47,'actual PNG header');await writeFile(path,bytes);
   const data={path:relative(output,path),bytes:bytes.length,sha256:sha(bytes),width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20)};
   assertArtifact(data.path,data,view);files.push(data);
   return {name,before,after,frames:evidence.frames,...bracket,file:data.path};
  };
  const actualEvent=async index=>{
   const data=await readEvents();console.log('SKYLIGHT_CAPTURE_EVENT_COUNT',JSON.stringify({label,view:view.name,index,events:data.events,overflow:data.overflow}));assert.equal(data.overflow,false);assert.equal(data.events.length,index+1);const event=data.events[index];assert.equal(event.pose.shadowEffective,false);return event;
  };
  const inputPoint=async(point,id,index,mode,transitioning)=>{
   assertActionPoint(point,id,view);console.log('SKYLIGHT_CAPTURE_ACTION_POINT',JSON.stringify({label,view:view.name,point}));
   // Real browser pointer/touch input at the observed button hit point, no
   // force or DOM dispatch. Listener independently verifies the actual click.
   await nativeInput(point);
   const event=await actualEvent(index);assert.equal(event.type,'click');
   console.log('SKYLIGHT_CAPTURE_INPUT',JSON.stringify({label,view:view.name,point,event}));
   const age=assertActionReceipt(point,event,{id,skylight:mode,transitioning},view);console.log('SKYLIGHT_CAPTURE_LIVE_HIT',JSON.stringify({label,view:view.name,id,age,live:event.live}));return event;
  };
  const clickAligned=async(index,id,mode)=>{
   // Resolve ordinary Playwright actionability before the narrow clock window.
   await page.locator('#'+id).click({trial:true});
   if(!view.touch){const p=await page.evaluate(id=>window.__captureEvidence.actionPoint(id),id);assertActionPoint(p,id,view);await page.mouse.move(p.x,p.y);}
   await startTrace();const point=await awaitPoint({id,mode,transitioning:false,angle:phaseTargets[index]});videoStart=video.count();
   const event=await inputPoint(point,id,0,mode,false);
   assert.ok(spinDistance(event.pose.skyAngle,phaseTargets[index])<=limits.initialSpin,'actual trusted input missed initial spin phase');return event;
  };
  const mid=async(name,start,target)=>{
   await page.waitForFunction(({from,to})=>{
    const s=window.keplerSnapshot(),angle=(a,b)=>2*Math.acos(Math.max(0,Math.min(1,Math.abs(a.reduce((x,v,i)=>x+v*b[i],0)))));
    return s.transitioning&&angle(from,s.cameraQuaternion)/angle(from,to)>=.47;
   },{from:start.quaternion,to:target.quaternion},{timeout:120000,polling:'raf'});
   return screenshot(name,'mid',start,target);
  };
  const settle=async(mode,lens)=>{
   await page.waitForFunction(({mode,lens})=>{const s=window.keplerSnapshot();return s.skylight===mode&&!s.transitioning&&(lens===null||Math.abs(s.scopeLens-lens)<1e-6);},{mode,lens},{timeout:120000,polling:'raf'});return snap();
  };
  const finish=async(name,event,end,expected,mode,midshot=null,second=null)=>{
   assertSamePose(end,expected);assert.equal(end.skylight,mode);
   const evidence=await stopTrace();assert.equal(evidence.overflow,false);
   const count=second?2:1;assert.equal(evidence.events.length,count);
   const frames=[event.pose,...evidence.frames.filter(p=>p.time>event.pose.time&&p.time<end.time),end];
   const trace=assertFlightTrace(frames,{start:event.pose,end,mode});
   const stable=await screenshot(name+'-end','stable');assertSamePose(stable.before,end);
   const videoEnd=video.count();assert.ok(videoEnd>videoStart,'genuine video stream did not advance during scenario');
   shots.push({name,event,second,midshot,stable,trace,frames,videoFrames:{start:videoStart,end:videoEnd}});
  };
  // Record a stable roaming frame and ordinary entry/return with angular
  // phase-matched intermediate screenshot brackets.
  const initial=await screenshot('initial','stable');assertSamePose(initial.before,expectedRoom);assertSameCanvas(initial.before,expectedRoom);
  let e=await clickAligned(0,'skylight-button',false);assertSamePose(e.pose,expectedRoom);
  const neutral=targetPose(e.pose),entryMid=await mid('entry-mid',e.pose,neutral);
  await finish('entry',e,await settle(true,1),neutral,true,entryMid);
  e=await clickAligned(1,'skylight-button',true);assertSamePose(e.pose,neutral);
  const returnMid=await mid('return-mid',e.pose,expectedRoom);
  await finish('return',e,await settle(false,null),expectedRoom,false,returnMid);
  // Deterministic input-time stress, not pose-matched reversal: the new shot
  // deliberately has a different duration at 800ms. Validate actual event
  // timing and record the actual starting position of the reversal.
  const afterDelay=async(id,first,mode)=>{
   // A short preregistered dispatch lead leaves the original actual-event
   // tolerance unchanged; no action is attempted after its deadline.
   const target=first.time+limits.fixedInputMs,point=await awaitPoint({id,mode,transitioning:true,earliest:target-50,latest:target+limits.inputToleranceMs});
   const second=await inputPoint(point,id,1,mode,true);assertInputTiming(first,second);return second;
  };
  e=await clickAligned(2,'skylight-button',false);assertSamePose(e.pose,expectedRoom);
  const reversal=await afterDelay('skylight-button',e,true);
  await finish('reversal',e,await settle(false,null),expectedRoom,false,null,reversal);
  e=await clickAligned(3,'skylight-button',false);assertSamePose(e.pose,expectedRoom);
  const zoom=await afterDelay('scope-zoom',e,true);
  await finish('retarget',e,await settle(true,.25),targetPose(e.pose,.25),true,null,zoom);
  assert.deepEqual(unexpected,[],'unexpected network/service worker/WebSocket');assert.deepEqual(errors,[],'runtime errors');assert.ok(requests.includes('/'));
  report={label,viewport:view,viewportReadback,emulatedTouch:view.touch,deviceScaleFactor:1,reducedMotion:false,browser:browserVersion,configuredRendererFlags:['--enable-webgl','--enable-unsafe-swiftshader'],rendererReadback,setupReceipts,orbitChanges,setupState,warmup,warmupSummary,screenshotOptions:CAPTURE_PNG_OPTIONS,season:'newyear supported public preview',orbitRate:0,orbitTime:0,initial,shots,files,networkPaths:[...new Set(requests)].sort(),unexpected:0,pageErrors:0};
  recording=await video.stop();
 }finally{
  if(video&&!recording)await video.abort().catch(()=>{});
  // Closing the same browser context also releases its CDP session.
  if(context)await context.close();
  await new Promise(done=>server.close(done));
 }
 assert.ok(report&&recording,'completed actual video context required');
 // Encode only after closing the same browser context. All actual original
 // JPEG stream frames, their timing and acknowledgement receipts are retained;
 // no frame from this video is used in the independent direct PNG brackets.
 const videoPath=resolve(dir,'motion.webm');report.videoCapture=await encodeDeferredVideo(recording,view,videoPath);
 const data=await readFile(videoPath);assert.equal(data.subarray(0,4).toString('hex'),'1a45dfa3','actual WebM header');
 const file={path:relative(output,videoPath),bytes:data.length,sha256:sha(data),configuredWidth:view.width,configuredHeight:view.height};
 assertArtifact(file.path,file,view);report.files.push(file);
 // All image/code/trace data comes from the public offline demo. Timing traces
 // are page-clock observations; the WebM is an unedited full context record,
 // not a claim of frame-exact timecode mapping to the RAF trace.
 await writeFile(resolve(dir,'receipt.json'),JSON.stringify(report,null,2)+'\n');
 return report;
}
try{
 for(const view of views)for(const [label,root] of [['baseline',baseline],['candidate',candidate]])receipts.push(await captureOne(root,label,view));
 for(const view of views){
  const [a,b]=['baseline','candidate'].map(label=>receipts.find(r=>r.label===label&&r.viewport.name===view.name));assert.ok(a&&b);
  assert.deepEqual(a.rendererReadback,b.rendererReadback,'measured renderer mismatch');
  assert.deepEqual(a.shots.map(x=>x.name),scenarios);assert.deepEqual(b.shots.map(x=>x.name),scenarios);
  assertInitialPair(a.shots[0].event.pose,b.shots[0].event.pose);assertSamePose(a.initial.before,b.initial.before);
  for(let i=0;i<scenarios.length;i++){
   const x=a.shots[i],y=b.shots[i];assertSamePose(x.event.pose,y.event.pose);assertSamePose(x.stable.before,y.stable.before);assertSameCanvas(x.event.pose,y.event.pose);assertSameCanvas(x.stable.before,y.stable.before);
   assert.ok(spinDistance(x.event.pose.skyAngle,y.event.pose.skyAngle)<=limits.initialSpin,'paired actual input spin mismatch');
   if(i<2){assertMidPair(x.midshot,y.midshot);assertSameCanvas(x.midshot.before,y.midshot.before);}else assertInputTimingPair(assertInputTiming(x.event,x.second),assertInputTiming(y.event,y.second));
  }
 }
 const manifest={status:'PASS_CAPTURE_EVIDENCE_AWAITS_VISUAL_REVIEW',identities,browser:browserVersion,views,scenarios,
  note:'Original unedited viewport WebM, stable matched camera endpoints and phase-bracketed screenshots; actual input and page-clock RAF observations. Different motion durations may change in-flight sky spin; no simulated time, no physical device or compositor frame-to-trace equivalence claim.',
  receipts:receipts.map(r=>({label:r.label,viewport:r.viewport,files:r.files,receipt:r.label+'-'+r.viewport.name+'/receipt.json'}))};
 // This matrix job accepts one requested view, both roots. Each root has
 // one initial PNG, two mid PNGs, four end PNGs and one independent WebM.
 const perRoot=1+2+scenarios.length+1,expectedArtifacts=2*views.length*perRoot;
 assert.equal(receipts.length,2*views.length);for(const r of receipts)assert.equal(r.files.length,perRoot,'exact per-root/view artifact count');
 assert.equal(receipts.flatMap(r=>r.files).length,expectedArtifacts);
 await writeFile(resolve(output,'manifest.json'),JSON.stringify(manifest,null,2)+'\n');console.log('PUBLIC_SKYLIGHT_MATCHED_CAPTURE_PASS',JSON.stringify({baseSha,headSha,views:views.map(v=>v.name),artifacts:expectedArtifacts}));
}finally{await browser.close();}
