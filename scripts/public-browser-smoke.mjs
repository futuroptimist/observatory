// Local-only, fresh unauthenticated browser qualification of the exact public Worker.
import {chromium} from '@playwright/test';
import assert from 'node:assert/strict';
import {createServer} from 'node:http';
import {createHash} from 'node:crypto';
import {mkdir,readFile,writeFile,readdir} from 'node:fs/promises';
import {resolve} from 'node:path';
import worker from '../dist/server/index.js';
import {assertObservedTravel} from './observed-travel.mjs';
const root=resolve(import.meta.dirname,'..');
const args=process.argv.slice(2);assert.ok(args.length===0||args.length===2&&args[0]==='--capture','Usage: npm run test:browser -- [--capture PATH]');
const out=resolve(args[1]??'.build/browser-smoke');await mkdir(out,{recursive:true});
const requests=[],unexpected=[],errors=[],captures=[],physicalJourneys=[];
const src=(await readdir(resolve(root,'src'))).map(f=>'/'+f);
const known=new Set(['/',...src,'/assets/observatory.glb','/assets/crab.glb','/assets/promenade-board-tv.glb', ...['orchard','fabrication','resource-loop','science-gallery','promenade'].map(n=>'/assets/expansion/'+n+'.glb'),...['observatory','orchard','fabrication','resource-loop','science-gallery','promenade'].map(n=>'/assets/distant/'+n+'.glb'),...['build/three.module.min.js','build/three.core.min.js','examples/jsm/loaders/GLTFLoader.js','examples/jsm/utils/BufferGeometryUtils.js','LICENSE','stats.js/Stats.js','stats.js/LICENSE'].map(n=>'/vendor/'+n),'/api/relay/config']);
let base;
const server=createServer(async(req,res)=>{try{const u=new URL(req.url??'/',base),method=req.method??'GET';requests.push({path:u.pathname,method});const r=await worker.fetch(new Request(u,{method,headers:Object.fromEntries(Object.entries(req.headers).filter(([,v])=>typeof v==='string'))}));res.writeHead(r.status,Object.fromEntries(r.headers));res.end(Buffer.from(await r.arrayBuffer()));}catch{res.writeHead(500);res.end('local fixture failed');}});await new Promise((r,j)=>{server.once('error',j);server.listen(0,'127.0.0.1',r)});base='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--enable-webgl','--enable-unsafe-swiftshader']});
const context=await browser.newContext({viewport:{width:1280,height:800},deviceScaleFactor:1,serviceWorkers:'block',reducedMotion:'no-preference'});
// Hosted software WebGL must not spend its initial frames drawing medium
// shadows before the first input. Seed only the supported graphics preference
// on a fresh loopback context, never navigation, progress or gameplay state.
if(!args.length)await context.addInitScript(()=>localStorage.setItem('kepler-observatory:graphics-v1',JSON.stringify({version:1,shadow:'off',fps:false})));

await context.route('**/*',async route=>{const u=new URL(route.request().url());if(u.origin!==base||!known.has(u.pathname)||!['GET','HEAD'].includes(route.request().method())){unexpected.push({origin:u.origin,path:u.pathname,method:route.request().method()});await route.abort();return;}await route.continue();});
await context.routeWebSocket('**/*',ws=>{unexpected.push({kind:'websocket'});ws.close();});context.on('serviceworker',()=>unexpected.push({kind:'serviceworker'}));
const page=await context.newPage();page.on('pageerror',e=>errors.push(String(e)));page.on('websocket',()=>unexpected.push({kind:'websocket-event'}));
const snap=()=>page.evaluate(()=>window.keplerSnapshot());
const wait=(predicate,arg,timeout=120000)=>page.waitForFunction(predicate,arg,{timeout,polling:'raf'});
async function waitReady(){await wait(()=>window.keplerSnapshot?.().ready===true);}
async function assertSkylightMembership(id){
 const button=page.locator('#skylight-button');assert.equal(await button.count(),1,'Skylight must remain in authored HUD');
 assert.equal(await button.isVisible(),id==='observatory','Skylight membership in '+id);
}
async function assertRoom(id){await wait(id=>{let s=window.keplerSnapshot();return s.module===id&&!s.travel},id);const s=await snap();assert.equal(s.module,id);assert.equal(s.visited.length,0);assert.equal(s.distantFurnishings.count,10);assert.ok(!s.distantFurnishings.visible.includes(id));await assertSkylightMembership(id);return s;}
async function assertHudHit(id){
 const control=page.locator('#'+id);assert.equal(await control.count(),1,id+' must occur once');assert.ok(await control.isVisible(),id+' is hidden');
 const hit=await control.evaluate(el=>{const b=el.getBoundingClientRect(),x=b.x+b.width/2,y=b.y+b.height/2;return {width:b.width,height:b.height,inside:x>=0&&x<innerWidth&&y>=0&&y<innerHeight,within:el.contains(document.elementFromPoint(x,y))};});
 assert.ok(hit.width>0&&hit.height>0&&hit.inside&&hit.within,id+' has no unobstructed HUD hit target');
}
async function assertObservatoryHud(){
 for(const id of ['relay-open','skylight-button','hud-toggle','help-button','jump-button','recenter'])await assertHudHit(id);
}
async function assertHudPreferences(){
 const toggle=page.locator('#hud-toggle');
 assert.equal(await toggle.getAttribute('aria-pressed'),'false');await assertObservatoryHud();
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'true');
 assert.ok(await page.locator('[data-hud-panel]').evaluateAll(elements=>elements.length>0&&elements.every(el=>el.hidden)));
 await assertObservatoryHud();
 await toggle.click();assert.equal(await toggle.getAttribute('aria-pressed'),'false');await assertObservatoryHud();
}
async function enterSkylight(){
 await assertHudHit('skylight-button');await page.locator('#skylight-button').click();
 await wait(()=>{const s=window.keplerSnapshot();return s.skylight&&!s.transitioning;});
 const button=page.getByRole('button',{name:'Return to deck',exact:true});
 assert.equal(await button.getAttribute('aria-pressed'),'true');await assertHudHit('skylight-button');
}
async function returnFromSkylight(){
 await page.getByRole('button',{name:'Return to deck',exact:true}).click();
 await wait(()=>{const s=window.keplerSnapshot();return !s.skylight&&!s.transitioning;});
 assert.equal(await page.getByRole('button',{name:'Skylight',exact:true}).getAttribute('aria-pressed'),'false');await assertHudHit('skylight-button');
}
async function settings({quality,cinematic}={}){await page.locator('#help-button').click();if(quality)await page.locator('#shadow-quality').selectOption(quality);if(typeof cinematic==='boolean')await page.locator('#travel-enabled').setChecked(cinematic);await page.locator('#help-close').click();}
async function walk(name){await page.getByRole('button',{name:'Walk to '+name,exact:true}).click();await wait(name=>window.keplerSnapshot().walkStatus.includes('Arrived at '+name),name,120000);}
async function enter(name){await walk(name);await page.locator('#visit-button').click();console.log('ACTUAL_ENTER',name);}
// Install before the real hatch action. The existing HUD label is updated in
// renderTravel together with the real scene/actor snapshot. A MutationObserver
// collects it after each synchronous presentation callback without racing an
// external RAF-polling request. It never drives the playhead or mutates app state.
async function beginObservedTravel(name,route){
 await walk(name);
 const source=await snap();assert.equal(source.module,route.source);assert.equal(source.travel,null);assert.equal(source.travelEnabled,true);
 await page.evaluate(()=>{
  const stage=document.getElementById('travel-stage'),dialog=document.getElementById('travel-dialog');
  if(!stage||!dialog||dialog.open||window.keplerSnapshot().travel)throw Error('Observer must start on idle departure');
  const samples=[];
  const observer=new MutationObserver(()=>{
   const s=window.keplerSnapshot();if(s.travel?.stage)samples.push({module:s.module,travel:s.travel,label:stage.textContent,dialogOpen:dialog.open});
  });
  observer.observe(stage,{childList:true,characterData:true,subtree:true});
  window.__publicSmokeReadTravel=()=>{observer.disconnect();delete window.__publicSmokeReadTravel;return samples;};
 });
 await page.locator('#visit-button').click();console.log('ACTUAL_ENTER',name);
}
async function finishObservedTravel(route){
 const arrival=await assertRoom(route.target);const samples=await page.evaluate(()=>window.__publicSmokeReadTravel());
 const receipt={route,sampleCount:samples.length,samples,arrival:{module:arrival.module,travel:arrival.travel}};physicalJourneys.push(receipt);
 const stages=assertObservedTravel({route,samples,arrival});receipt.stages=stages;console.log('ACTUAL_PHYSICAL_PHASES',JSON.stringify({route,stages,sampleCount:samples.length}));
 return arrival;
}

// Actual pointer input, never a camera-state injection. Walk to each authentic prop
// station, then look across the room toward its bay and raise the camera.
async function composeInterior(station,targetYaw=0){
 await walk(station);const b=await snap();const desiredPitch=.95;
 const yawDelta=Math.atan2(Math.sin(targetYaw-b.yaw),Math.cos(targetYaw-b.yaw));
 const dx=yawDelta/(b.lookPrefs.x ? .006 : -.006),dy=(desiredPitch-b.pitch)/(b.lookPrefs.y ? .0037 : -.0037);
 await page.mouse.move(640,400);await page.mouse.down();await page.mouse.move(Math.round(640+dx),Math.round(400+dy),{steps:7});await page.mouse.up();
 await wait(y=>Math.abs(Math.atan2(Math.sin(window.keplerSnapshot().yaw-y),Math.cos(window.keplerSnapshot().yaw-y)))<.035,targetYaw);
 await wait(()=>Math.abs(window.keplerSnapshot().pitch-.95)<.04);
 await page.mouse.move(640,400);await page.mouse.wheel(0,450);
 // Actual camera interpolation must settle before the application captures its frame.
 await page.waitForTimeout(800);
}

async function saveFrame(name,method='viewport'){
 const b=await snap();let p=resolve(out,name+'.png');
 if(method==='canvas'){
  // The app's real screenshot feature renders the current scene and downloads PNG without HUD.
  await page.locator('#help-button').click();await page.locator('#photo-button').click();await page.locator('#photo-download').waitFor({state:'visible',timeout:60000});const pending=page.waitForEvent('download');await page.locator('#photo-download').click();await (await pending).saveAs(p);await page.locator('#help-close').click();await page.locator('#help').waitFor({state:'hidden'});
 } else await page.screenshot({path:p,animations:'allow'});
 const a=await snap(),bytes=await readFile(p);assert.ok(bytes.length>1000);assert.equal(bytes.readUInt32BE(0),0x89504e47);captures.push({name,method,sha256:createHash('sha256').update(bytes).digest('hex'),bytes:bytes.length,width:bytes.readUInt32BE(16),height:bytes.readUInt32BE(20),before:{module:b.module,cap:b.cap,deck:b.deck,position:[b.x,b.z],cameraPosition:b.cameraPosition,cameraQuaternion:b.cameraQuaternion,cameraFov:b.cameraFov,orbitTime:b.orbitTime,travel:b.travel,graphics:b.graphics,visibleRemote:b.distantFurnishings.visible},after:{module:a.module,travel:a.travel,cameraPosition:a.cameraPosition,cameraQuaternion:a.cameraQuaternion}});console.log('ACTUAL_CAPTURE',name,bytes.length,b.module,b.travel?.stage??'room',b.travel?.gRatio??'');
}
try{
 await page.goto(base+'/');await waitReady();const initial=await assertRoom('observatory');if(!args.length){assert.equal(initial.graphics.preferences.shadow,'off');assert.equal(initial.graphics.effective.enabled,false);}
 // A real hit test distinguishes input occlusion from a renderer/automation
 // stall. Keep the actual browser click (never force or dispatchEvent).
 const chatButton=page.locator('#relay-open');const startupHit=await chatButton.evaluate(el=>{
  const b=el.getBoundingClientRect(),hit=document.elementFromPoint(b.x+b.width/2,b.y+b.height/2);return {within:el.contains(hit),hit:hit?.id??'',width:b.width,height:b.height};
 });assert.ok(startupHit.within,'startup smartphone control is occluded');console.log('PUBLIC_STARTUP_HIT_TEST',JSON.stringify({quality:initial.graphics.preferences.shadow,...startupHit}));
 // The current build opens offline chat from the genuine smartphone control.
 await chatButton.click();await page.getByText('Communications are disabled in this standalone demo.',{exact:true}).waitFor({state:'visible'});assert.equal(await page.locator('#relay-send').isEnabled(),false);assert.equal(await page.locator('#relay-thread-link').isVisible(),false);await page.locator('#relay-close').click();
 if(args.length)await settings({quality:'low'});
 if(!args.length)await assertHudPreferences();
 if(args.length)await saveFrame('observatory','canvas');
 await enterSkylight();if(args.length)await saveFrame('skylight','canvas');await returnFromSkylight();
 if(args.length)await settings({quality:'off'});
 // Natural local travel to first hub; capture a real physical docked cabin if requested.
 const firstRoute={source:'observatory',target:'habitat',kind:'hatch'};
 await beginObservedTravel('Crew habitat hatch',firstRoute);if(args.length){await wait(()=>window.keplerSnapshot().travel?.stage==='walk-in');await saveFrame('boarding','viewport');}await finishObservedTravel(firstRoute);
 if(args.length)await saveFrame('crew-habitat','canvas');
 // Use the existing instant-travel setting for a bounded real return through
 // the same adjacent hatch, without replacing either required physical journey.
 if(!args.length){
  await settings({cinematic:false});await enter('Orbital observatory hatch');await assertRoom('observatory');
  await assertHudHit('skylight-button');await enterSkylight();await returnFromSkylight();
  await enter('Crew habitat hatch');await assertRoom('habitat');await settings({cinematic:true});
  console.log('PUBLIC_HUD_CONTRACT_PASS',JSON.stringify({skylightInitial:true,hideShow:true,awayHidden:true,returned:true}));
 }
 const tetherRoute={source:'habitat',target:'resource-loop',kind:'tether'};
 await beginObservedTravel('Tether shuttle · Expansion cap',tetherRoute);
 if(args.length){
  await wait(()=>{const t=window.keplerSnapshot().travel;return t?.kind==='tether'&&t.stage==='travel'&&Math.hypot(...t.cameraPosition.map((v,i)=>v-t.actorPosition[i]))>320;});await saveFrame('two-caps','viewport');
  await wait(()=>{const t=window.keplerSnapshot().travel;return t?.kind==='tether'&&t.stage==='travel'&&t.gripping&&t.actorCount===1&&t.gRatio<=.12;},undefined,30000);await saveFrame('microgravity','viewport');
 }
 await finishObservedTravel(tetherRoute);if(args.length){await composeInterior('Water filtration array',-.2);await saveFrame('resource-lab','canvas');}
 // Continue through the actual geometry via supported instant-travel setting.
 await settings({cinematic:false});
 await enter('Lift to Atrium orchard · A');await assertRoom('orchard');if(args.length){await composeInterior('Orchard canopy',-.2);await saveFrame('orchard','canvas');}
 await enter('Lift to Water and resource lab · B');await assertRoom('resource-loop');
 await enter('Fabrication hall hatch');await assertRoom('fabrication');if(args.length){await composeInterior('Repair gantry',.15);await saveFrame('fabrication','canvas');}
 await enter('Water and resource lab hatch');await assertRoom('resource-loop');
 await enter('Lift to Recreation promenade · A');await assertRoom('promenade');
 // The physically unfolded five-panel screen and dialog share the fictional static fixture only.
 await walk('Sample project board TV');await wait(()=>window.keplerSnapshot().boardTV.phase===1);await page.locator('#visit-button').click();await page.getByRole('heading',{name:'Sample tasks'}).waitFor({state:'visible'});assert.match(await page.locator('#board-tv-fresh').innerText(),/Fictional demo tasks/);assert.equal(await page.locator('#board-tv-cards article').count(),3);assert.equal(await page.locator('#board-tv-cards a').count(),0);assert.match(await page.locator('#board-tv-cards').innerText(),/EXAMPLE-001/);await page.locator('#board-tv-close').click();if(args.length)await saveFrame('promenade','canvas');
 // All remote furniture GLBs are actual safe original props; none contains the dynamic TV or a message surface.
 for(const id of ['observatory','orchard','fabrication','resource-loop','science-gallery','promenade']){const b=await readFile(resolve(root,'assets/distant/'+id+'.glb'));const j=JSON.parse(b.subarray(20,20+b.readUInt32LE(12)).toString());assert.equal(j.images?.length??0,0);assert.ok(j.nodes.every(n=>!/(?:screen slice|project board|chat transcript)/i.test(n.name??'')));}
 assert.deepEqual(unexpected,[],'unexpected network/WebSocket/service worker');assert.deepEqual(errors,[],'browser runtime errors');assert.ok(requests.some(r=>r.path==='/api/relay/config'));assert.ok(requests.every(r=>known.has(r.path)&&['GET','HEAD'].includes(r.method)));
 const report={status:'PASS',freshUnauthenticatedContext:true,serviceWorkersBlocked:true,unexpectedNetworkAttempts:unexpected.length,pageErrors:errors.length,requestedPaths:[...new Set(requests.map(r=>r.path))].sort(),syntheticBoard:true,inertCommunications:true,physicalJourneys,captures};await writeFile(resolve(out,'receipt.json'),JSON.stringify(report,null,2)+'\n');console.log('PUBLIC_BROWSER_SMOKE_PASS',JSON.stringify({networkPaths:report.requestedPaths.length,captures:captures.length}));
} catch(error){const state=await snap().catch(()=>null);await writeFile(resolve(out,'failure.json'),JSON.stringify({error:String(error),state,unexpected,errors,physicalJourneys},null,2)+'\n');console.error('PUBLIC_BROWSER_SMOKE_FAILURE',JSON.stringify({error:String(error),module:state?.module,travel:state?.travel?.stage,skylight:state?.skylight,walkStatus:state?.walkStatus,unexpected,errors}));throw error;} finally {await context.close();await browser.close();await new Promise(r=>server.close(r));}
