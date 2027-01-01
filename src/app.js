import {makeStationMarker,createFloorShadow,makeGuideTrail} from './floor-overlays.js';
import {BOARD_TV,initialBoardTV,updateBoardTV} from './board-tv-state.js';
import {makeBoardTV,setupBoardTVUI} from './board-tv.js';
import {setupHud} from './hud-preferences.js';
import {travelDecision,loadTravelPreference,saveTravelPreference} from './travel-cinematics.js';
import {arrivalCameraYaw} from './dock-pocket.js';
import {cutDockFloor,mergeRoomCoplanarSurfaces} from './dock-floor.js';
import {MODULE_POSES,physicalRoute,routeSample} from './station-physical-layout.js';
import {physicalTravelCopy} from './station-cap-topology.js';
import {makePhysicalStationExterior} from './station-physical-exterior.js';
import {DISTANT_AUTHORED_IDS,distantAssetPath,makeDistantFurnishings} from './distant-furnishings.js';
import {makePhysicalPassengerSequence,startPassengerPlayback,rebasePassengerPlayback,samplePassengerPlayback} from './physical-passenger-sequence.js';
import {setupGraphics} from './graphics-preferences.js';
import * as THREE from 'three';
import {neutralState,stepCrab,crabPose} from './crab-animation.js';
import {makeCrabRig} from './crab-rig.js';
import {enhanceSurfaces,makeEnvironment} from './surfaces.js';
import {initialConsole,stationAction,consoleView,stationDismissKey} from './station-actions.js';
import {MODULES,ALL_STATIONS,INITIAL_MODULE,moduleMapPoint,moduleMove,nearby,traversePortal} from './station-modules.js';
import {createWalk,advanceWalk,clearSegment,isApproach} from './auto-walk.js';
import {chooseDiscovery,refreshDiscovery,discoveryText,guideRibbon} from './discovery-guide.js';
import {loadVisits,saveVisits} from './discovery-visits.js';
import {moduleRoom,connectionGeometry} from './module-geometry.js';
import {grounded,stepJump,nextInertialAngle,pressedPadButton} from './rotation-physics.js';
import {makePhysicalSky} from './physical-sky.js';
import {makeOrbitalLighting,enablePhysicalShadows} from './orbital-lighting.js';
import {advanceOrbit,DAY,ORBIT_PERIOD} from './orbital-mechanics.js';
import {makeTetherView} from './tether-view.js';
import {scopeNeutral,adjustScope,scopePose,wideFov,startScopeFlight,redirectScopeFlight,rebaseScopeFlight,advanceScopeFlight,SCOPE_MIN_LENS,SCOPE_MAX_LENS} from './skylight-camera.js';
import {makeSeasonClock,SEASONS,previewSeason} from './season-clock.js';
import {makeSeasonalDecor} from './seasonal-decor.js';
import {setupRelayUI} from './relay-ui.js';
import {setupControlsHelp} from './controls-help.js';
import {setupChangelogUI} from './changelog.js';
import {makeStationMonitors,attachCrabPhone} from './monitor-geometry.js';
import {makeHolograms,updateHolograms} from './holograms.js';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {SPAWN,STATIONS,clamp,normalized,meaningful,readGamepad,edgePressed,keyboardMove,keyboardLook,gameKeyAllowed,chooseMove,
  worldMove,stepPosition,nearestStation,chooseGamepad,nextCamera,makeTouchLook,MIN_ZOOM,MAX_ZOOM,loadLookPreferences,saveLookPreferences,cameraLookDelta,shiftZoomDirection,zoomStep} from './controls.js';

const $=id=>document.getElementById(id);
const canvas=$('world'), loading=$('loading'), errorPanel=$('error');
const promenadeBoardModule={...MODULES.promenade,stations:[...MODULES.promenade.stations,BOARD_TV]};
const walkModule=targetId=>currentModule.id==='promenade'&&targetId===BOARD_TV.id?promenadeBoardModule:currentModule;
let boardTV=null,boardTVState=initialBoardTV();
const visited=loadVisits(()=>window.localStorage,ALL_STATIONS), keys=new Set();
const coarse=matchMedia('(pointer:coarse)');
const reducedMotion=matchMedia('(prefers-reduced-motion: reduce)');
let renderer,scene,camera,avatar,room,raf,last=performance.now();
let renderScale=1,slowFrames=0;
let currentModule=MODULES[INITIAL_MODULE],pos={...SPAWN},yaw=0,pitch=.69,zoom=10.7;
let moduleGroups=new Map(),activeGroup=null,stationExterior=null,distantFurnishings=null,lightGroup=null,orbitalLighting=null,photoURL=null,helpGeneration=0;
const globalToScene=new THREE.Matrix4(),worldToLocalSky=new THREE.Quaternion();
function moduleToWorld(id){const p=MODULE_POSES[id];return new THREE.Matrix4().compose(new THREE.Vector3(...p.position),new THREE.Quaternion(...p.quaternion),new THREE.Vector3(1,1,1));}
const moduleToScene=id=>globalToScene.clone().multiply(moduleToWorld(id));
function setPhysicalSceneFrame(module){const offset=new THREE.Matrix4().makeTranslation(0,module.floorY,0);globalToScene.copy(offset).multiply(moduleToWorld(module.id).invert());worldToLocalSky.setFromRotationMatrix(globalToScene);stationExterior.group.matrixAutoUpdate=false;stationExterior.group.matrix.copy(globalToScene);stationExterior.group.updateMatrixWorld(true);}
let physicalSky,orbitTime=0,orbitRate=1,orbitDisplay=null,labelsEnabled=false,visibleLabels=[];
let tetherView,skyAngle=0,skylight=false,jump=grounded(),jumpRequested=false,previousJump=false,previousSky=false,scope=scopeNeutral(),cameraTransition=null;
let autoWalk=null,travelCinematic=null,travelPadNeutral=false;
let guideEnabled=false,guidePlan=null,guideOrigin=null,guideStamp=null,guideMesh=null;
let mode=coarse.matches?'touch':'keyboard', padIndex=null, previousAct=false, previousReset=false;
let consoleState=initialConsole(), environmentTarget,dialogStation=null;
let lastPadStatus='', lastModeStatus='', lastPrompt=null;
let touchMove={x:0,y:0}, touchPointer=null, lookPointer=null, lookStart=null;
let facing=0,floorShadow,dialog=false,activeStation=null;
let crabRig, animation=neutralState(), greetingRequested=false;
let lastKeyboardAct=0, cameraInitialized=false;
const icons={keyboard:'Mouse + keyboard',touch:'Touch controls',gamepad:'Gamepad'};
const targetCamera=new THREE.Vector3(),targetLook=new THREE.Vector3(),poseCamera=new THREE.PerspectiveCamera();
let targetFov=54;
const palette={mint:0x77e5ce,amber:0xffb16a};
const controlTouch=$('touch-controls');
const stationMarkers=[];
const touchLook=makeTouchLook();let holograms=[];
const getStorage=()=>window.localStorage;
let travelEnabled=loadTravelPreference(getStorage);
$('travel-enabled').checked=travelEnabled;
$('travel-enabled').addEventListener('change',()=>{travelEnabled=$('travel-enabled').checked;saveTravelPreference(getStorage,travelEnabled);});
const graphicsUI=setupGraphics({getStorage,canShow:()=>!document.hidden&&$('hud-toggle').getAttribute('aria-pressed')!=='true',onChange:applyGraphics});
function applyGraphics(prefs=graphicsUI.preferences()){
 if(!renderer||!orbitalLighting)return;
 const profile=orbitalLighting.setShadowQuality(prefs.shadow,{coarse:coarse.matches,maxTextureSize:renderer.capabilities.maxTextureSize});
 renderer.shadowMap.enabled=profile.enabled;renderer.shadowMap.needsUpdate=profile.enabled;
 if(floorShadow)floorShadow.visible=profile.enabled;
 graphicsUI.setEffective(profile);
}
coarse.addEventListener('change',()=>applyGraphics());
window.addEventListener('pagehide',()=>graphicsUI.suspend());
let lookPrefs=loadLookPreferences(getStorage);
const invertX=$('invert-look-x'),invertY=$('invert-look-y');
invertX.checked=lookPrefs.x;invertY.checked=lookPrefs.y;
function saveLookSettings(){
  lookPrefs={x:invertX.checked,y:invertY.checked};
  saveLookPreferences(getStorage,lookPrefs);
}
for(const el of [invertX,invertY])el.addEventListener('change',saveLookSettings);
const mapPoints=new Map();
const seasonPreview=previewSeason(location.search);
let activeSeason='normal',serverTimeVerified=false;
const seasonClock=makeSeasonClock({onChange:(season,verified)=>{
 serverTimeVerified=verified;
 if(!seasonPreview){activeSeason=season;if(activeGroup)refreshSeason();}
}});
function decorateGroup(group,module){
 if(!group)return;
 const previous=group.userData.activeDecoration;
 if(previous)group.remove(previous);
 const cache=group.userData.seasonCache;
 if(activeSeason!=='normal'){
  if(!cache.has(activeSeason))cache.set(activeSeason,makeSeasonalDecor(module,activeSeason));
  const decorated=cache.get(activeSeason);group.add(decorated);group.userData.activeDecoration=decorated;
 }else group.userData.activeDecoration=null;
}
function refreshSeason(){
 decorateGroup(activeGroup,currentModule);
 const el=$('season-label');
 el.textContent=(seasonPreview?'Preview · ':'')+SEASONS[activeSeason].label;
 el.dataset.season=activeSeason;
 el.title=seasonPreview?'Documentation preview; live dates use server UTC.':
  serverTimeVerified?SEASONS[activeSeason].dates+' · UTC server time':'Server time not yet verified; normal decorations.';
}
const interactDistance=11.2;
function showError(message){
  if(travelCinematic)finishTravel();
  if(raf)cancelAnimationFrame(raf);raf=null;graphicsUI.suspend();
  loading.classList.add('hidden');$('error-text').textContent=message;errorPanel.classList.remove('hidden');
}
$('retry').addEventListener('click',()=>location.reload());
function clearInputs(){
  cancelWalk();keys.clear(); touchLook.clear(); touchMove={x:0,y:0}; touchPointer=null;lookPointer=null;lookStart=null;
  $('stick').style.transform='translate(0px,0px)';
}
function setMode(m){
  mode=m;
  controlTouch.classList.toggle('enabled',coarse.matches||mode==='touch');
}
function updateMode(){
  const connected=padIndex!==null;
  const label=icons[mode] + (connected && mode!=='gamepad'?' · pad connected': '');
  const status=label+'|'+connected;
  if(lastModeStatus!==status){
    $('mode-label').textContent=label; $('mode-dot').classList.toggle('active',connected&&mode==='gamepad');
    $('hint-key').textContent=mode==='gamepad'?'A / ✕':'F';
    lastModeStatus=status;
  }
}
setMode(mode);updateMode();
coarse.addEventListener('change',()=>{if(coarse.matches&&mode!=='gamepad')setMode('touch');else controlTouch.classList.toggle('enabled',coarse.matches||mode==='touch');});
const codes=new Set(['KeyW','KeyA','KeyS','KeyD','ArrowUp','ArrowDown','ArrowLeft','ArrowRight','KeyQ','KeyE','PageUp','PageDown','KeyF','KeyR','KeyL','Equal','Minus','NumpadAdd','NumpadSubtract','Space','ShiftLeft','ShiftRight']);
function shouldIgnoreKey(e){return !gameKeyAllowed(e,dialog);}
window.addEventListener('keydown',e=>{
  if(e.metaKey||e.ctrlKey||e.altKey||e.isComposing)return;
  const dismiss=stationDismissKey(e,$('visit-dialog').open);
  if(dismiss!=='ignore'){
    e.preventDefault();
    if(dismiss==='close'){setMode('keyboard');closeVisit();}
    return;
  }
  const zoomDirection=shiftZoomDirection(e);
  if(zoomDirection){if(shouldIgnoreKey(e)||!camera)return;e.preventDefault();setMode('keyboard');applyZoomStep(zoomDirection);return;}
  if(e.code==='KeyL'&&skylight&&!e.repeat&&!shouldIgnoreKey(e)){e.preventDefault();toggleSkylight();return;}
  if(!codes.has(e.code)||shouldIgnoreKey(e))return;
  e.preventDefault();setMode('keyboard');if(!skylight&&['KeyW','KeyA','KeyS','KeyD'].includes(e.code))cancelWalk('Manual movement');keys.add(e.code);
  if(e.code==='KeyF'&&!e.repeat){lastKeyboardAct=performance.now();visit();}
  if(e.code==='KeyR'&&!e.repeat)resetView();
  if(e.code==='KeyL'&&!e.repeat)toggleSkylight();
  if(e.code==='Space'&&!e.repeat)requestJump();
});
window.addEventListener('keyup',e=>keys.delete(e.code));
window.addEventListener('keydown',e=>{
 if(e.code!=='Escape'||e.metaKey||e.ctrlKey||e.altKey)return;
 if(travelCinematic){e.preventDefault();if(!e.repeat)finishTravel();return;}
 if(helpUI.isOpen()){e.preventDefault();helpUI.close();return;}
 if(skylight){e.preventDefault();toggleSkylight();}
 else if(autoWalk){e.preventDefault();cancelWalk();}
});
function requestJump(){if(!dialog&&!skylight&&!cameraTransition&&!jump.airborne){cancelWalk();jumpRequested=true;}}
$('jump-button').addEventListener('click',()=>{requestJump();canvas.focus({preventScroll:true});});
function syncScopeButton(){
 const magnified=scope.lens<.98;const b=$('scope-zoom');
 b.textContent=magnified?'Return to wide view':'Magnify opposite cap';
 b.setAttribute('aria-pressed',String(magnified));
}
function setScopeLens(lens){
 scope=adjustScope(scope,0,0,lens,camera.aspect);syncScopeButton();
}
function applyZoomStep(direction){if(skylight)setScopeLens(zoomStep(scope.lens,direction,SCOPE_MIN_LENS,SCOPE_MAX_LENS,1.12));else zoom=zoomStep(zoom,direction);}
function toggleSkylight(){
  if(currentModule.id!=='observatory'||dialog||!tetherView||jump.airborne||!camera)return;
  skylight=!skylight;
  if(skylight){scope=scopeNeutral();syncScopeButton();tetherView.visible=true;}
  clearInputs();jumpRequested=false;
  cameraTransition=cameraTransition?redirectScopeFlight(cameraTransition):startScopeFlight({position:camera.position.toArray(),quaternion:camera.quaternion.toArray(),fov:camera.fov},performance.now());
  $('game').classList.toggle('skylight-view',skylight);
  $('skylight-button').textContent=skylight?'Return to deck':'Skylight';
  $('skylight-button').setAttribute('aria-pressed',String(skylight));
  $('skylight-info').classList.toggle('hidden',!skylight);
  if(reducedMotion.matches)updateCamera(performance.now(),0);
  canvas.focus({preventScroll:true});
}
$('skylight-button').addEventListener('click',toggleSkylight);
$('scope-zoom').addEventListener('click',()=>{
  if(!skylight)return;
  setScopeLens(scope.lens<.98?SCOPE_MAX_LENS:SCOPE_MIN_LENS);canvas.focus({preventScroll:true});
});
$('scope-center').addEventListener('click',()=>{if(skylight)resetView();});

window.addEventListener('blur',clearInputs);
document.addEventListener('visibilitychange',()=>{
 const now=performance.now();
 if(travelCinematic)travelCinematic.playback=rebasePassengerPlayback(travelCinematic.playback,now);
 if(cameraTransition)cameraTransition=rebaseScopeFlight(cameraTransition,now);
 if(document.hidden){graphicsUI.suspend();clearInputs();}else {last=now;if(!seasonPreview)void seasonClock.sync();}
});
function adjustLook(dx,dy){
  if(Math.hypot(dx,dy)>.001)cancelWalk('Manual camera control');
  const delta=cameraLookDelta(dx,dy,lookPrefs);dx=delta.x;dy=delta.y;
  if(skylight){scope=adjustScope(scope,dx,dy,scope.lens,camera.aspect);return;}
  const c=nextCamera(yaw,pitch,dx,dy);yaw=c.yaw;pitch=c.pitch;
}
canvas.addEventListener('pointerdown',e=>{
  if(dialog)return;
  if(e.pointerType==='touch'){
    setMode('touch');e.preventDefault();touchLook.add(e.pointerId,e.clientX,e.clientY);
    canvas.setPointerCapture(e.pointerId);return;
  }
  if(lookPointer!==null||e.button!==0)return;
  setMode('keyboard');canvas.focus({preventScroll:true});
  lookPointer=e.pointerId;lookStart={x:e.clientX,y:e.clientY};canvas.setPointerCapture(e.pointerId);
});
canvas.addEventListener('pointermove',e=>{
  if(dialog)return;
  if(e.pointerType==='touch'){
    const g=skylight?touchLook.move(e.pointerId,e.clientX,e.clientY,scope.lens,SCOPE_MIN_LENS,SCOPE_MAX_LENS):touchLook.move(e.pointerId,e.clientX,e.clientY,zoom);
    if(skylight){if(g.zoom!==scope.lens)setScopeLens(g.zoom);}else zoom=g.zoom;if(g.dx||g.dy)adjustLook(-g.dx*.006,-g.dy*.0037);return;
  }
  if(e.pointerId!==lookPointer||!lookStart)return;
  const dx=e.clientX-lookStart.x,dy=e.clientY-lookStart.y;lookStart={x:e.clientX,y:e.clientY};
  adjustLook(-dx*.006,-dy*.0037);
});
const finishLook=e=>{if(e.pointerType==='touch')touchLook.remove(e.pointerId);
  if(e.pointerId===lookPointer){lookPointer=null;lookStart=null;}};
for(const n of ['pointerup','pointercancel','lostpointercapture'])canvas.addEventListener(n,finishLook);
canvas.addEventListener('wheel',e=>{
  if(e.ctrlKey||e.metaKey||e.altKey||dialog)return;
  e.preventDefault();applyZoomStep(Math.sign(e.deltaY));if(!skylight&&mode!=='touch')setMode('keyboard');
},{passive:false});
const joystick=$('joystick'), stick=$('stick');
function joystickSample(e){
  const b=joystick.getBoundingClientRect(),r=b.width*.31;
  const v=normalized((e.clientX-b.left-b.width/2)/r,(e.clientY-b.top-b.height/2)/r);
  touchMove={x:v.x,y:-v.y};stick.style.transform=`translate(${v.x*r}px,${v.y*r}px)`;
}
joystick.addEventListener('pointerdown',e=>{
  if(dialog||skylight||cameraTransition||touchPointer!==null)return;
  e.preventDefault();cancelWalk('Manual movement');setMode('touch');touchPointer=e.pointerId;joystick.setPointerCapture(e.pointerId);joystickSample(e);
});
joystick.addEventListener('pointermove',e=>{if(touchPointer===e.pointerId)joystickSample(e);});
for(const n of ['pointerup','pointercancel','lostpointercapture'])joystick.addEventListener(n,e=>{
  if(e.pointerId!==touchPointer)return;touchPointer=null;touchMove={x:0,y:0};stick.style.transform='translate(0px,0px)';
});
function resetView(){cancelWalk();if(skylight){scope=scopeNeutral();syncScopeButton();canvas.focus({preventScroll:true});return;}yaw=0;pitch=.69;zoom=10.7;canvas.focus({preventScroll:true});}
$('recenter').addEventListener('click',resetView);
const helpUI=setupControlsHelp({
 canOpen:()=>!dialog&&!!avatar,
 onOpen:()=>{helpGeneration++;dialog=true;clearInputs();$('prompt').classList.add('hidden');},
 onClose:()=>{helpGeneration++;dialog=false;clearInputs();clearPhoto();$('photo-status').textContent='';lastPrompt=undefined;updatePrompt();}
});
function clearPhoto(){
  if(photoURL)URL.revokeObjectURL(photoURL);photoURL=null;
  $('photo-preview').classList.add('hidden');$('photo-image').removeAttribute('src');$('photo-download').removeAttribute('href');
}
$('photo-button').addEventListener('click',()=>{
  const status=$('photo-status'),generation=helpGeneration;
  if(!renderer||!scene||!avatar){status.textContent='The scene is still opening.';return;}
  try{
    // Render directly before capture; preserveDrawingBuffer stays off for normal frames.
    renderWorld();
    canvas.toBlob(blob=>{
      if(!helpUI.isOpen()||generation!==helpGeneration)return;
      if(!blob){status.textContent='Unable to capture the scene.';return;}
      clearPhoto();photoURL=URL.createObjectURL(blob);
      $('photo-image').src=photoURL;$('photo-download').href=photoURL;
      $('photo-preview').classList.remove('hidden');status.textContent='Snapshot prepared locally.';
    },'image/png');
  }catch{status.textContent='Unable to capture the scene.';}
});
window.addEventListener('gamepaddisconnected',e=>{
  if(e.gamepad?.index===padIndex){padIndex=null;previousAct=false;previousReset=false;previousJump=false;previousSky=false;if(mode==='gamepad')setMode(coarse.matches?'touch':'keyboard');updateMode();}
});
function pollPad(){
  let pads=[];
  try{pads=navigator.getGamepads?.()??[];}catch{/* Browser may disallow enumeration until interactive gesture. */}
  const p=chooseGamepad(pads,padIndex);
  if(!p){
    travelPadNeutral=false;
    const had=padIndex!==null;padIndex=null;previousAct=false;previousReset=false;previousJump=false;previousSky=false;
    if(had&&mode==='gamepad')setMode(coarse.matches?'touch':'keyboard');
    return readGamepad(null);
  }
  const sample=readGamepad(p),changed=padIndex!==p.index;
  padIndex=p.index;
  if(changed){previousAct=false;previousReset=false;previousJump=false;previousSky=false;}
  if(meaningful(sample.move)||meaningful(sample.look)||sample.act||sample.reset)setMode('gamepad');
  const actionEdge=edgePressed(sample.act,previousAct), resetEdge=edgePressed(sample.reset,previousReset);
  previousAct=sample.act;previousReset=sample.reset;
  const jumpButton=pressedPadButton(p,2),skyButton=pressedPadButton(p,3);
  if(travelCinematic){
    previousJump=jumpButton;previousSky=skyButton;
    if(actionEdge||resetEdge){setMode('gamepad');finishTravel();}
    return readGamepad(null);
  }
  if(travelPadNeutral){
    previousJump=jumpButton;previousSky=skyButton;
    if(!meaningful(sample.move)&&!meaningful(sample.look)&&!sample.act&&!sample.reset&&!jumpButton&&!skyButton)travelPadNeutral=false;
    return readGamepad(null);
  }
  if(edgePressed(jumpButton,previousJump)){setMode('gamepad');requestJump();}
  if(edgePressed(skyButton,previousSky)){setMode('gamepad');toggleSkylight();}
  previousJump=jumpButton;previousSky=skyButton;
  if(actionEdge){
    if(dialog){if(helpUI.isOpen())helpUI.close();else if($('relay-dialog').open)relayUI.close();else if($('changelog-dialog').open)changelogUI.close();else if($('board-tv-dialog').open)boardTVUI.close();else closeVisit();}else if(!skylight)visit();
  }
  if(resetEdge&&!dialog)resetView();
  return sample;
}
function toMap(x,z){return moduleMapPoint(currentModule,x,z);}
const svgNS='http://www.w3.org/2000/svg';
const missionPanel=document.querySelector('.mission');
function fitMissionPanel(){
 const game=$('game'),toolbarBottom=Math.ceil(document.querySelector('.topbar').getBoundingClientRect().bottom+8)+'px';
 if(game.style.getPropertyValue('--hud-toolbar-bottom')!==toolbarBottom)game.style.setProperty('--hud-toolbar-bottom',toolbarBottom);
 if(!missionPanel.getClientRects().length)return;
 const top=missionPanel.getBoundingClientRect().top;
 // Respect only visible obstacles: hiding the orbit card must not shrink
 // Explore to a sliver. The compact list cannot take over the scene.
 const boundaries=[$('orbit-controls'),$('joystick'),$('jump-button'),$('recenter')].filter(el=>el.getClientRects().length).map(el=>el.getBoundingClientRect().top);
 const limit=Math.min(window.innerHeight-12,...boundaries)-top-8;
 const compactLimit=matchMedia('(max-width:800px)').matches?Math.floor(innerHeight*.28):Infinity;
 const max=Math.max(68,Math.floor(Math.min(limit,compactLimit)));
 if(missionPanel.style.maxHeight!==max+'px')missionPanel.style.maxHeight=max+'px';
}
function showGuideRow(){
 const row=missionPanel.querySelector('.guided-next');if(!row||!missionPanel.getClientRects().length)return;
 const box=missionPanel.getBoundingClientRect(),r=row.getBoundingClientRect();
 if(r.bottom>box.bottom-5)missionPanel.scrollTop+=r.bottom-box.bottom+5;
 else if(r.top<box.top+5)missionPanel.scrollTop-=box.top-r.top+5;
}
if(typeof ResizeObserver==='function'){
 const fitObserver=new ResizeObserver(()=>{fitMissionPanel();showGuideRow();});
 fitObserver.observe(document.querySelector('.topbar'));fitObserver.observe($('orbit-controls'));
}
window.addEventListener('resize',()=>{fitMissionPanel();showGuideRow();});
const hudUI=setupHud({getStorage,compact:coarse.matches||matchMedia('(max-width:800px)').matches,onChange:()=>{fitMissionPanel();showGuideRow();graphicsUI.syncVisibility()},onResume:()=>canvas.focus({preventScroll:true})});
function showWalk(status){
 const el=$('walk-status'),stop=$('stop-walk');
 el.textContent=status;stop.classList.toggle('hidden',!autoWalk);
 for(const row of document.querySelectorAll('.walk-target'))row.classList.toggle('walking-to',row.dataset.target===autoWalk?.targetId);
 fitMissionPanel();showGuideRow();
}
function cancelWalk(reason='Walk cancelled'){
 if(!autoWalk)return;autoWalk=null;showWalk(reason);
}
function startWalk(target){
 if(!avatar||dialog||skylight||cameraTransition||jump.airborne||jumpRequested){showWalk('Finish the current action before walking.');return;}
 clearInputs();const next=createWalk(walkModule(target.id),pos,target.id);
 if(next.status==='walking'){autoWalk=next;showWalk('Walking to '+target.title);}
 else if(next.status==='arrived')showWalk('Already at '+target.title+' · interact when ready');
 else showWalk('No safe route to '+target.title);
 canvas.focus({preventScroll:true});
}
function walkButton(target){
 const row=document.createElement('button');row.type='button';row.className='walk-target';row.dataset.target=target.id;
 row.setAttribute('aria-label','Walk to '+target.title);row.addEventListener('click',()=>startWalk(target));return row;
}
$('stop-walk').addEventListener('click',()=>{cancelWalk();canvas.focus({preventScroll:true});});
reducedMotion.addEventListener('change',()=>cancelWalk('Motion preference changed'));
function clearGuideMesh(){
 if(guideMesh){scene.remove(guideMesh);guideMesh.geometry.dispose();guideMesh.material.dispose();guideMesh=null;}
}
function renderGuidePath(){
 clearGuideMesh();
 if(!guideEnabled||guidePlan?.status!=='route'||!guidePlan.path.length)return;
 const vertices=guideRibbon(pos,guidePlan.path,currentModule.floorY+.105);
 if(!vertices.length)return;
 guideMesh=makeGuideTrail(vertices);scene.add(guideMesh);
}
function syncGuideUI(){
 const status=$('guide-status'),nextText=guideEnabled&&guidePlan?discoveryText(guidePlan):'',changed=status.textContent!==nextText;if(changed)status.textContent=nextText;
 const next=guideEnabled?guidePlan?.hopId:null;
 for(const row of document.querySelectorAll('.walk-target')){
  const active=row.dataset.target===next;row.classList.toggle('guided-next',active);
  if(active){row.setAttribute('aria-current','true');row.setAttribute('aria-describedby','guide-status');}
  else {row.removeAttribute('aria-current');row.removeAttribute('aria-describedby');}
 }
 fitMissionPanel();if(changed)showGuideRow();
}
function updateGuide(force=false){
 if(!guideEnabled||!avatar||!scene)return;
 const stamp=currentModule.id+'|'+[...visited].sort().join(',');
 const changed=guideStamp!==stamp||!guidePlan;
 const moved=!guideOrigin||Math.hypot(pos.x-guideOrigin.x,pos.z-guideOrigin.z)>.35;
 const hop=guidePlan?.moduleId===currentModule.id&&[...currentModule.stations,...currentModule.portals].find(s=>s.id===guidePlan.hopId);
 const approachChanged=hop&&(guidePlan.status==='route'||guidePlan.status==='arrived')&&(isApproach(currentModule,pos,hop)!==(guidePlan.status==='arrived'));
 // Replan at movement thresholds or a ledger/module change, never in a
 // blocked idle loop. If a new position invalidates the first segment,
 // reroute sooner rather than paint a route through a nearby cabinet.
 const obstructed=guidePlan?.status==='route'&&guidePlan.path.length&&
   Math.hypot(pos.x-(guideOrigin?.x??pos.x),pos.z-(guideOrigin?.z??pos.z))>.08&&!clearSegment(currentModule,pos,guidePlan.path[0]);
 if(!force&&!changed&&!moved&&!obstructed&&!approachChanged)return;
 guidePlan=changed?chooseDiscovery(currentModule,pos,visited):refreshDiscovery(currentModule,pos,visited,guidePlan);
 guideStamp=stamp;guideOrigin={...pos};renderGuidePath();syncGuideUI();
}
$('guide-toggle').addEventListener('click',()=>{
 if(!avatar)return;guideEnabled=!guideEnabled;
 $('guide-toggle').setAttribute('aria-pressed',String(guideEnabled));
 guidePlan=null;guideOrigin=null;guideStamp=null;
 if(guideEnabled)updateGuide(true);else{clearGuideMesh();syncGuideUI();}
 canvas.focus({preventScroll:true});
});
function rebuildModuleUI(){
  $('module-name').textContent=currentModule.name;$('skylight-button').classList.toggle('hidden',currentModule.id!=='observatory');$('deck-name').textContent='CAP '+(currentModule.cap==='near'?'1':'2')+' · DECK '+currentModule.deck;
  $('map-stations').replaceChildren();mapPoints.clear();showWalk('');
  $('mission-list').replaceChildren();
  for(const s of currentModule.stations){
    const row=walkButton(s),mark=document.createElement('span');
    mark.className='mark'+(visited.has(s.id)?' done':'');mark.textContent=visited.has(s.id)?'✓':'○';mark.dataset.id=s.id;
    row.append(mark,document.createTextNode(s.title));$('mission-list').append(row);
  }
  if(currentModule.id==='promenade'){const row=walkButton(BOARD_TV);row.textContent='▣ '+BOARD_TV.title;row.title='Optional terminal; not a discovery stop';$('mission-list').append(row);}
  const rows=$('module-connections');rows.replaceChildren();
  for(const p of currentModule.portals){const row=walkButton(p);row.textContent=p.icon+' '+p.title;rows.append(row);}
  for(const s of [...currentModule.stations,...currentModule.portals]){
    const node=document.createElementNS(svgNS,'circle'),p=toMap(s.x,s.z);node.setAttribute('cx',p.x);node.setAttribute('cy',p.y);
    node.setAttribute('r',s.destination?4.0:3.6);node.classList.add('map-point');
    if(s.destination)node.classList.add('connection');else if(visited.has(s.id))node.classList.add('done');
    const title=document.createElementNS(svgNS,'title');title.textContent=s.title;node.append(title);$('map-stations').append(node);mapPoints.set(s.id,node);
  }
  const b=currentModule.bounds;$('map-floor-circle').classList.toggle('hidden',b.kind!=='circle');
  $('map-floor-box').classList.toggle('hidden',b.kind!=='box');
  $('mission-status').textContent=visited.size+' / '+ALL_STATIONS.length+' station stops logged';
  fitMissionPanel();
}
function activateModule(module,entry,entryYaw=0){
  if(activeGroup)scene.remove(activeGroup);
  currentModule=module;pos={...entry};jump=grounded();jumpRequested=false;activeGroup=moduleGroups.get(module.id);
  scene.add(activeGroup);lightGroup.position.set(0,module.floorY,0);
  setPhysicalSceneFrame(module);stationExterior.setOmitted([module.id]);stationExterior.setHighlight?.(null);
  orbitalLighting.setModuleExtent(module.kind==='expansion'?24:14);refreshSeason();
  stationMarkers.length=0;stationMarkers.push(...activeGroup.userData.markers);holograms=activeGroup.userData.holograms;
  avatar.position.set(pos.x,module.floorY,pos.z);facing=0;avatar.rotation.set(0,0,0);floorShadow.rotation.set(-Math.PI/2,0,0);floorShadow.position.set(pos.x,module.floorY+.087,pos.z);
  cameraInitialized=false;lastPrompt=undefined;clearInputs();resetView();yaw=entryYaw;rebuildModuleUI();updateGuide(true);updatePrompt();updateMap();
}
function updateMap(){
  const p=toMap(pos.x,pos.z),circle=$('map-avatar'),line=$('map-heading');
  circle.setAttribute('cx',p.x);circle.setAttribute('cy',p.y);
  line.setAttribute('x1',p.x);line.setAttribute('y1',p.y);
  line.setAttribute('x2',p.x+Math.sin(yaw)*9);line.setAttribute('y2',p.y-Math.cos(yaw)*9);
}
function updatePrompt(){
  const s=nearby(boardTVState.phase===1?walkModule(BOARD_TV.id):currentModule,pos);activeStation=s;
  const id=s?.id??null;
  if(lastPrompt===id)return;lastPrompt=id;
  $('prompt').classList.toggle('hidden',!s||dialog);
  if(s){$('prompt-text').textContent=s.title;$('visit-label').textContent=s.destination?(s.kind==='tether'?'Ride shuttle':s.kind==='lift'?'Ride lift':'Enter'):s.webview?'Open':'Visit';}
}
function visit(){
  cancelWalk();const s=nearby(boardTVState.phase===1?walkModule(BOARD_TV.id):currentModule,pos);
  if(!s||dialog||skylight||cameraTransition||jump.airborne||!avatar)return;
  if(s.destination){
    const transfer=traversePortal(currentModule,pos,s.id);
    if(transfer)startTravel(transfer);
    return;
  }
  if(s.optional&&s.webview==='board-tv'){boardTVUI.open();return;}
  greetingRequested=true;
  visited.add(s.id);for(const id of saveVisits(()=>window.localStorage,ALL_STATIONS,visited))visited.add(id);
  for(const id of visited)mapPoints.get(id)?.classList.add('done');
  for(const mark of document.querySelectorAll('.mark[data-id]'))if(visited.has(mark.dataset.id)){mark.textContent='✓';mark.classList.add('done');}
  showWalk('');updateGuide(true);
  $('mission-status').textContent=visited.size===ALL_STATIONS.length?'All station stops logged. Nice orbit!':`${visited.size} / ${ALL_STATIONS.length} station stops logged`;
  if(s.webview==='changelog'){changelogUI.open();return;}
  if(s.webview==='chat'){relayUI.open();return;}
  $('dialog-icon').textContent=s.icon;$('visit-tag').textContent=s.tag;$('visit-title').textContent=s.title;
  $('visit-body').textContent=s.body;$('visit-result').textContent=visited.size===ALL_STATIONS.length?'All stations logged. Enjoy the nightshift.':'Station logged.';
  dialogStation=s.id;renderConsole();
  dialog=true;clearInputs();$('prompt').classList.add('hidden');
  $('visit-dialog').showModal();$('close-dialog').focus();
}
function arrive(transfer){
  const reverse=transfer.module.portals.find(p=>p.destination===currentModule.id);
  activateModule(transfer.module,transfer.pos,reverse?arrivalCameraYaw(reverse):0);
  $('module-arrival').textContent='Arrived at '+transfer.module.name+' · Deck '+transfer.module.deck;
}
function startTravel(transfer){
  if(travelCinematic)return;
  const route=physicalRoute(currentModule.id,transfer.portal.id);
  if(travelDecision(travelEnabled,reducedMotion.matches)==='instant'){arrive(transfer);return;}
  if(!route){showWalk('Physical route unavailable. Stay on this deck or choose instant travel in Settings.');return;}
  try{
    const destinationGroup=moduleGroups.get(transfer.module.id);decorateGroup(destinationGroup,transfer.module);
    const sourceDoor=activeGroup.userData.hatches.get(route.portalId),targetDoor=destinationGroup.userData.hatches.get(route.targetPortalId);
    const sampleRoute=f=>{const s=routeSample(route,f);return {point:new THREE.Vector3(...s.point).applyMatrix4(globalToScene).toArray(),tangent:new THREE.Vector3(...s.tangent).transformDirection(globalToScene).toArray(),up:new THREE.Vector3(...s.up).transformDirection(globalToScene).toArray(),cabinFacing:new THREE.Vector3(...(s.cabinFacing??s.tangent)).transformDirection(globalToScene).toArray(),gRatio:s.gRatio};};
    const display=makePhysicalPassengerSequence({route,source:currentModule,destination:transfer.module,sourceDoor,targetDoor,sourcePosition:{...pos},sourceMatrix:moduleToScene(currentModule.id),destinationMatrix:moduleToScene(transfer.module.id),sampleRoute,scene,gameCamera:camera,avatar,rig:crabRig,floorShadow,lightGroup,guideMesh,destinationGroup,stationExterior});
    orbitalLighting.setModuleExtent(24);
    travelCinematic={transfer,route,display,playback:startPassengerPlayback(performance.now()),stage:null};
    dialog=true;clearInputs();jumpRequested=false;lastPrompt=undefined;
    $('prompt').classList.add('hidden');$('game').classList.add('travel-view');
    const copy=physicalTravelCopy(route);
    $('travel-from').textContent=copy.from;
    $('travel-to').textContent=copy.to;
    $('travel-title').textContent=copy.title;
    $('travel-detail').textContent=copy.detail;
    $('travel-progress').value=0;$('travel-stage').textContent='Approaching · transit cabin';
    $('travel-dialog').showModal();$('travel-skip').focus({preventScroll:true});
  }catch(error){console.warn('Physical transfer unavailable',error);if(travelCinematic)abortTravel();else showWalk('Physical route unavailable. Move closer to the hatch or use instant travel in Settings.');}
}
function finishTravel(){
  if(!travelCinematic)return false;
  const {transfer,display}=travelCinematic;travelCinematic=null;
  try{display.dispose();}catch(error){console.warn('Transit scene cleanup interrupted',error);}
  if($('travel-dialog').open)$('travel-dialog').close();$('game').classList.remove('travel-view');
  dialog=false;travelPadNeutral=true;clearInputs();arrive(transfer);updateCamera(performance.now(),0);
  return true;
}
function abortTravel(){
  if(!travelCinematic)return false;const {display}=travelCinematic;travelCinematic=null;
  try{display.dispose();}catch(error){console.warn('Physical transit cleanup interrupted',error);}
  orbitalLighting.setModuleExtent(currentModule.kind==='expansion'?24:14);
  if($('travel-dialog').open)$('travel-dialog').close();$('game').classList.remove('travel-view');dialog=false;clearInputs();travelPadNeutral=true;lastPrompt=undefined;updatePrompt();showWalk('Travel interrupted; you are still on the departure deck.');return true;
}
function renderTravel(now){
  const travel=travelCinematic;if(!travel)return;
  if(reducedMotion.matches){finishTravel();renderWorld();return;}
  try{
    const next=samplePassengerPlayback(travel.display,travel.playback,now,camera.aspect,!document.hidden);
    travel.playback=next.playback;const s=next.sample;
    if(s.complete){finishTravel();renderWorld();return;}
    $('travel-progress').value=s.progress;
    travel.actorCount=s.actorCount;travel.gRatio=s.gRatio;travel.doors=s.doors;travel.actorPosition=s.actorPosition;travel.stage=s.stage;if(travel.label!==s.label){travel.label=s.label;$('travel-stage').textContent=s.label;}
    travel.gripping=s.gripping;travel.visiblePassenger=s.visiblePassenger;travel.visibleGameplayCrab=s.visibleGameplayCrab;
    const {camera:cutCamera,scene:cutScene}=s;
    syncFarShell(cutCamera);distantFurnishings?.update(cutCamera,canvas.clientHeight);
    graphicsUI.beginFrame();
    const skyState=physicalSky.update(orbitTime,skyAngle,worldToLocalSky);
    physicalSky.render(renderer,cutCamera);renderer.autoClear=false;renderer.clearDepth();
    orbitalLighting.update(skyState);renderer.shadowMap.needsUpdate=renderer.shadowMap.enabled;
    try{renderer.render(cutScene,cutCamera);graphicsUI.endFrame();}finally{renderer.autoClear=true;}
  }catch(error){
    renderer.autoClear=true;graphicsUI.suspend();
    if(!travelCinematic)throw error;
    console.warn('Physical transit interrupted; preserving departure',error);
    abortTravel();renderWorld();
  }
}
$('travel-skip').addEventListener('click',finishTravel);
$('travel-dialog').addEventListener('cancel',e=>{e.preventDefault();finishTravel();});
function renderConsole(){
  const v=consoleView(consoleState,dialogStation),panel=$('station-action');
  panel.classList.toggle('hidden',!v);if(!v)return;
  $('station-action-title').textContent=v.name??v.title;
  $('station-action-note').textContent=v.note;
  $('station-action-button').textContent=v.button;
  const viz=$('station-visual');viz.className='station-visual '+v.kind;
  if(v.kind==='sky'){
    viz.dataset.target=String(v.offset);viz.replaceChildren();
    for(let i=0;i<7;i++){const dot=document.createElement('span');dot.className='scope-star';dot.style.setProperty('--i',i);viz.append(dot);}
    const planet=document.createElement('div');planet.className='scope-planet';viz.append(planet);
  }else{
    viz.replaceChildren();for(const ok of v.checks){const check=document.createElement('span');check.className='sim-check '+(ok?'pass':'pending');check.textContent=ok?'✓':'…';viz.append(check);}
  }
}
$('station-action-button').addEventListener('click',()=>{consoleState=stationAction(consoleState,dialogStation);renderConsole();});
function closeVisit(){if($('visit-dialog').open)$('visit-dialog').close();}
$('visit-dialog').addEventListener('close',()=>{
  dialog=false;dialogStation=null;clearInputs();lastPrompt=null;updatePrompt();canvas.focus({preventScroll:true});
});
$('close-dialog').addEventListener('click',closeVisit);
$('visit-button').addEventListener('click',visit);
function updateOrbitReadout(){
  const value=(orbitTime/DAY).toFixed(3);if(value!==orbitDisplay){orbitDisplay=value;$('orbit-time').textContent='J2000 + '+value+' days';}
}
$('orbit-rate').addEventListener('change',e=>{orbitRate=Number(e.target.value);});
$('orbit-reset').addEventListener('click',()=>{orbitTime=0;updateOrbitReadout();});
const labelLayer=$('celestial-labels'),labelNodes=new Map();
$('sky-label-toggle').addEventListener('click',()=>{
 labelsEnabled=!labelsEnabled;$('sky-label-toggle').setAttribute('aria-pressed',String(labelsEnabled));
 labelLayer.classList.toggle('hidden',!labelsEnabled);if(!labelsEnabled){labelLayer.replaceChildren();labelNodes.clear();visibleLabels=[];}
 canvas.focus({preventScroll:true});
});
function updateBodyLabels(){
 if(!labelsEnabled)return;
 const labels=physicalSky.labels(camera,scene,canvas.clientWidth,canvas.clientHeight);
 const names=new Set(labels.map(l=>l.name));visibleLabels=[...names];
 for(const [name,el] of labelNodes)if(!names.has(name)){el.remove();labelNodes.delete(name);}
 for(const l of labels){
  let el=labelNodes.get(l.name);
  if(!el){el=document.createElement('span');el.className='celestial-label';el.textContent=l.name;labelLayer.append(el);labelNodes.set(l.name,el);}
  el.style.transform='translate('+Math.round(l.x-52)+'px,'+Math.round(l.y-27)+'px)';
 }
}
// Keep each real inhabited cap out of the render traversal unless
// its conservative angular envelope intersects the actual camera view.
const farCenter=new THREE.Vector3(),farDirection=new THREE.Vector3(),viewDirection=new THREE.Vector3();
function syncFarShell(view){
 const caps=[[stationExterior?.inhabitedGroup,0],[stationExterior?.counterweightGroup,400]];
 for(const [cap,y] of caps){if(!cap)continue;
  farCenter.set(0,y,0).applyMatrix4(globalToScene);farDirection.copy(farCenter).sub(view.position);
  const distance=farDirection.length();if(distance<150){cap.visible=true;continue;}
  view.getWorldDirection(viewDirection);
  const halfFov=Math.atan(Math.tan(view.fov*Math.PI/360)*Math.sqrt(1+view.aspect*view.aspect));
  const angularSize=Math.asin(Math.min(.99,150/distance));cap.visible=farDirection.normalize().dot(viewDirection)>=Math.cos(halfFov+angularSize+.04);
 }
}
function renderWorld(){
  syncFarShell(camera);distantFurnishings?.update(camera,canvas.clientHeight);
  graphicsUI.beginFrame();
  const skyState=physicalSky.update(orbitTime,skyAngle,worldToLocalSky);
  physicalSky.render(renderer,camera);renderer.autoClear=false;renderer.clearDepth();
  // The sky itself does not generate station shadow maps. Explicitly arm the
  // global shadow pass after it, for every rendered station frame; both
  // celestial light positions and the animated crab geometry are current.
  orbitalLighting.update(skyState);
  renderer.shadowMap.needsUpdate=renderer.shadowMap.enabled;
  try{renderer.render(scene,camera);graphicsUI.endFrame();}finally{renderer.autoClear=true;}
  updateBodyLabels();
}
function initLights(){
  lightGroup=new THREE.Group();scene.add(lightGroup);
  orbitalLighting=makeOrbitalLighting(lightGroup,{coarse:coarse.matches});
}
function makeMarker(station,parent,markers){
 const marker=makeStationMarker(station,palette.amber);parent.add(marker.group);markers.push(marker);
}
function makeFloorShadow(){
 floorShadow=createFloorShadow();floorShadow.position.set(pos.x,currentModule.floorY+.087,pos.z);scene.add(floorShadow);
}
function resize(){
  if(!renderer)return;
  const w=canvas.clientWidth,h=canvas.clientHeight;
  if(!w||!h)return;
  renderer.setSize(w,h,false);camera.aspect=w/h;
  if(skylight)scope=adjustScope(scope,0,0,scope.lens,camera.aspect);
  camera.updateProjectionMatrix();
}
function setupView(){
  if(skylight){
    const p=scopePose(scope,camera.aspect);targetCamera.set(...p.position);targetLook.set(...p.target);poseCamera.up.set(...p.up);targetFov=p.fov;
  }else{
    poseCamera.up.set(0,1,0);targetFov=wideFov(camera.aspect);
    const distance=zoom*(camera.aspect<.8?1.15:1),h=distance*Math.sin(pitch),d=distance*Math.cos(pitch);
    targetCamera.set(pos.x-Math.sin(yaw)*d,currentModule.floorY+Math.max(2.7,h),pos.z+Math.cos(yaw)*d);
    targetLook.set(pos.x+Math.sin(yaw)*2.45,currentModule.floorY+.95,pos.z-Math.cos(yaw)*2.45);
  }
  poseCamera.position.copy(targetCamera);poseCamera.lookAt(targetLook);
}
function updateCamera(now,dt){
  setupView();
  if(cameraTransition){
    const sample=advanceScopeFlight(cameraTransition,{position:targetCamera.toArray(),quaternion:poseCamera.quaternion.toArray(),fov:targetFov},now,{visible:!document.hidden,reducedMotion:reducedMotion.matches});
    camera.position.set(...sample.pose.position);camera.quaternion.fromArray(sample.pose.quaternion);camera.fov=sample.pose.fov;
    cameraTransition=sample.state;
    if(sample.complete&&!skylight)tetherView.visible=false;
  }else{
    const blend=!cameraInitialized||reducedMotion.matches?1:1-Math.exp(-dt*8.5);
    camera.position.lerp(targetCamera,blend);camera.quaternion.slerp(poseCamera.quaternion,blend);
    camera.fov=THREE.MathUtils.lerp(camera.fov,targetFov,blend);
  }
  cameraInitialized=true;camera.updateProjectionMatrix();
}
function interpolateAngle(a,b,t){let diff=Math.atan2(Math.sin(b-a),Math.cos(b-a));return a+diff*t;}
function frame(now){
  if(!renderer||!avatar)return;
  if(!seasonPreview)seasonClock.tick();
  const gap=now-last;const dt=clamp(gap/1000,0,.075);last=now;
  skyAngle=nextInertialAngle(skyAngle,Math.max(0,gap/1000),reducedMotion.matches);
  orbitTime=advanceOrbit(orbitTime,gap/1000,orbitRate,reducedMotion.matches);updateOrbitReadout();
  // Adaptive fill rate only: preserve textures, controls and all collision gates.
  // Irregular/hidden-tab gaps do not trigger quality reductions.
  slowFrames=(!dialog||travelCinematic)&&gap>60&&gap<2000?slowFrames+1:Math.max(0,slowFrames-1);
  if(slowFrames>=8&&renderScale>.65){
    renderScale=Math.max(.65,renderScale*.80);renderer.setPixelRatio(renderScale);resize();slowFrames=0;
  }
  const pad=pollPad();
  let travel=0;
  if(!dialog&&skylight){
    const look=keyboardLook(keys,true);
    if(meaningful(look))adjustLook(look.x*dt*.65,look.y*dt*.65);
    if(meaningful(pad.look))adjustLook(pad.look.x*dt*.65,-pad.look.y*dt*.65);
    const plus=keys.has('Equal')||keys.has('NumpadAdd'),minus=keys.has('Minus')||keys.has('NumpadSubtract');
    const zoomInput=Number(minus)-Number(plus)-pad.move.y;
    if(Math.abs(zoomInput)>.025)setScopeLens(scope.lens*Math.exp(zoomInput*dt*1.4));
  }
  if(!dialog&&!skylight){
    if(meaningful(pad.look))adjustLook(-pad.look.x*2.25*dt,-pad.look.y*1.55*dt);
    const look=keyboardLook(keys);
    if(meaningful(look))adjustLook(look.x*1.65*dt,look.y*1.15*dt);
    const selected=cameraTransition?{source:null,x:0,y:0}:chooseMove(keyboardMove(keys),touchMove,pad.move);
    if(selected.source){cancelWalk('Manual movement');setMode(selected.source);}
    let delta=worldMove(selected,yaw);const prior=pos;
    if(autoWalk){
      const result=advanceWalk(walkModule(autoWalk.targetId),pos,autoWalk,dt);pos=result.pos;delta=result.delta;
      if(result.walk.status==='walking')autoWalk=result.walk;
      else{
        const walkRoom=walkModule(autoWalk.targetId);const target=[...walkRoom.stations,...walkRoom.portals].find(s=>s.id===autoWalk.targetId);
        autoWalk=null;showWalk(result.walk.status==='arrived'?'Arrived at '+target.title+' · interact when ready':'Route blocked · walking stopped');
      }
    }else pos=moduleMove(currentModule,pos,delta,dt,keys.has('ShiftLeft')||keys.has('ShiftRight')?5.1:3.5);
    travel=Math.hypot(pos.x-prior.x,pos.z-prior.z);
    if(travel>.001){facing=interpolateAngle(facing,Math.atan2(-delta.x,-delta.z),Math.min(dt*10,1));}
    jump=stepJump(jump,dt,jumpRequested,currentModule.floorY);jumpRequested=false;
    avatar.position.set(pos.x,currentModule.floorY+jump.height,pos.z);
    floorShadow.scale.setScalar(1+jump.height*.26);floorShadow.material.opacity=1-jump.height*.38;
    $('jump-button').disabled=jump.airborne;
    avatar.rotation.y=facing; floorShadow.position.set(pos.x,currentModule.floorY+.087,pos.z);
  }
  if(!travelCinematic){animation=stepCrab(animation,dt,travel,reducedMotion.matches,greetingRequested);crabRig.apply(crabPose(animation));}
  greetingRequested=false;
  updateCamera(now,dt);
  for(const {station,ring,halo,gem} of stationMarkers){
    const done=visited.has(station.id),active=activeStation?.id===station.id;
    const color=station.destination?0x66dfed:done?palette.mint:palette.amber;ring.material.color.setHex(color);halo.material.color.setHex(color);gem.material.color.setHex(color);
    ring.material.opacity=active ? .96:.65;
    if(!reducedMotion.matches){gem.rotation.y=now*.0014;gem.position.y=.43+Math.sin(now*.0022+station.x)*.07;}
  }
  updateHolograms(holograms,now/1000,reducedMotion.matches);
  if(boardTV){boardTVState=updateBoardTV(boardTVState,pos,dt,{inRoom:currentModule.id==='promenade'&&!travelCinematic,reduced:reducedMotion.matches});boardTV.update(boardTVState.phase);}
  updateGuide();updatePrompt();updateMap();updateMode();
  // Modal consoles are static UI: continue input polling but stop expensive
  // background draws after the greeting has settled.
  if(travelCinematic)renderTravel(now);else if(!dialog||animation.greeting>0)renderWorld();else graphicsUI.suspend();
  raf=requestAnimationFrame(frame);
}
async function main(){
  try{
    renderer=new THREE.WebGLRenderer({canvas,antialias:true,powerPreference:'high-performance',alpha:false});
    renderScale=Math.min(window.devicePixelRatio||1,coarse.matches?1.15:1.4);renderer.setPixelRatio(renderScale);renderer.outputColorSpace=THREE.SRGBColorSpace;
    renderer.toneMapping=THREE.ACESFilmicToneMapping;renderer.toneMappingExposure=1.1;
    renderer.shadowMap.enabled=true;renderer.shadowMap.type=THREE.PCFShadowMap;
    // Arm the station shadow pass every rendered frame, after the sky pass.
    renderer.shadowMap.autoUpdate=false;
    scene=new THREE.Scene(); // Sky owns the background in a separate render pass.
    environmentTarget=makeEnvironment(renderer);scene.environment=environmentTarget.texture;scene.environmentIntensity=.38;
    camera=new THREE.PerspectiveCamera(54,1,.08,1250);
    $('orbit-period').textContent=(ORBIT_PERIOD/3600).toFixed(2)+' h orbital period';
    initLights();physicalSky=makePhysicalSky();stationExterior=makePhysicalStationExterior({includeCounterweight:true,includeTether:true,compact:coarse.matches||matchMedia('(max-width:800px)').matches});scene.add(stationExterior.group);
    tetherView=makeTetherView({externalStructure:true});scene.add(tetherView);makeFloorShadow();applyGraphics();
    resize();window.addEventListener('resize',resize);
    const loader=new GLTFLoader();
    const expansion=Object.values(MODULES).filter(m=>m.kind==='expansion');
    const [observatory,crab,tvPanel,...expansionAssets]=await Promise.all([loader.loadAsync('./assets/observatory.glb'),loader.loadAsync('./assets/crab.glb'),loader.loadAsync('./assets/promenade-board-tv.glb'),...expansion.map(m=>loader.loadAsync(m.asset))]);
    const expansionModels=new Map(expansion.map((m,i)=>[m.id,expansionAssets[i].scene]));
    const distantModels=new Map(await Promise.all(DISTANT_AUTHORED_IDS.map(async id=>[id,(await loader.loadAsync(distantAssetPath(id))).scene])));
    distantFurnishings=makeDistantFurnishings({shellGroups:stationExterior.shellGroups,authoredModels:distantModels,compact:coarse.matches||matchMedia('(max-width:800px)').matches});
    room=observatory.scene;enablePhysicalShadows(room);
    const maxSurfaceAnisotropy=renderer.capabilities.getMaxAnisotropy();
    const surfaceCache=enhanceSurfaces(room,new Map(),maxSurfaceAnisotropy);
    for(const {root}of distantFurnishings.modules.values())enhanceSurfaces(root,surfaceCache,maxSurfaceAnisotropy);
    for(const module of Object.values(MODULES)){
      const g=new THREE.Group();g.position.y=module.floorY;g.name='Module '+module.id;
      const model=module.kind==='blender'?room:module.kind==='expansion'?expansionModels.get(module.id):moduleRoom(module);cutDockFloor(model,module);mergeRoomCoplanarSurfaces(model);enhanceSurfaces(model,surfaceCache,maxSurfaceAnisotropy);enablePhysicalShadows(model);g.add(model);
      if(module.id==='observatory'){const monitors=makeStationMonitors();enablePhysicalShadows(monitors);g.add(monitors);}
      if(module.id==='promenade'){boardTV=makeBoardTV(tvPanel.scene);g.add(boardTV.root);}
      const connections=connectionGeometry(module);enablePhysicalShadows(connections);g.add(connections);g.userData.hatches=connections.userData.hatches;const markers=[];
      for(const station of [...module.stations,...module.portals])makeMarker(station,g,markers);
      g.userData.seasonCache=new Map();g.userData.markers=markers;g.userData.holograms=module.kind==='blender'?makeHolograms(g):[];
      moduleGroups.set(module.id,g);
    }
    avatar=crab.scene;enhanceSurfaces(avatar,surfaceCache,maxSurfaceAnisotropy);avatar.scale.setScalar(.8);
    crabRig=makeCrabRig(avatar);attachCrabPhone(avatar);enablePhysicalShadows(avatar);crabRig.apply(crabPose(animation));
    scene.add(avatar);
    if(seasonPreview)activeSeason=seasonPreview;
    activateModule(currentModule,pos);
    if(!seasonPreview){void seasonClock.sync();setInterval(()=>void seasonClock.sync(),60_000);}
      updateCamera(performance.now(),0);renderWorld();
    loading.classList.add('hidden');canvas.focus({preventScroll:true});last=performance.now();
    // Read-only QA snapshot for deterministic browser fixture inspection; not player data.
    Object.defineProperty(window,'keplerSnapshot',{value:()=>({ready:true,boardTV:{...boardTVState},season:activeSeason,seasonPreview:!!seasonPreview,serverTimeVerified,module:currentModule.id,cap:currentModule.cap,deck:currentModule.deck,floorY:currentModule.floorY,x:pos.x,z:pos.z,jumpHeight:jump.height,airborne:jump.airborne,skyAngle,physicalMode:true,labelsEnabled,visibleLabels:[...visibleLabels],orbitTime,orbitRate,skylight,transitioning:!!cameraTransition,travel:travelCinematic?{source:travelCinematic.route.source,target:travelCinematic.route.target,kind:travelCinematic.route.kind,gRatio:travelCinematic.gRatio,stage:travelCinematic.stage,gripping:travelCinematic.gripping,actorCount:travelCinematic.actorCount,doors:travelCinematic.doors,actorPosition:travelCinematic.actorPosition,visiblePassenger:travelCinematic.visiblePassenger,visibleGameplayCrab:travelCinematic.visibleGameplayCrab,cameraPosition:travelCinematic.display.camera.position.toArray(),cameraQuaternion:travelCinematic.display.camera.quaternion.toArray(),cameraFov:travelCinematic.display.camera.fov}:null,travelEnabled,scopeX:scope.x,scopeY:scope.y,scopeLens:scope.lens,cameraPosition:camera.position.toArray(),cameraQuaternion:camera.quaternion.toArray(),cameraFov:camera.fov,lookPrefs:{...lookPrefs},yaw,pitch,zoom,mode,padConnected:padIndex!==null,visited:[...visited],activeStation:activeStation?.id??null,hud:hudUI.snapshot(),graphics:graphicsUI.snapshot(),guideEnabled,guideTarget:guidePlan?.targetId??null,guideHop:guidePlan?.hopId??null,guideStatus:guidePlan?.status??null,guidePath:guidePlan?.path?.length??0,walkTarget:autoWalk?.targetId??null,walkStatus:$('walk-status').textContent,drawCalls:renderer.info.render.calls,triangles:renderer.info.render.triangles,farShellVisible:stationExterior?.counterweightGroup?.visible??false,distantFurnishings:distantFurnishings?{count:distantFurnishings.modules.size,visible:[...distantFurnishings.modules].filter(([,v])=>v.root.parent.visible&&v.root.parent.parent.visible).map(([id])=>id),detail:[...distantFurnishings.modules].filter(([,v])=>v.root.parent.visible&&v.root.parent.parent.visible&&v.detail.visible).map(([id])=>id)}:null,lighting:orbitalLighting.getSnapshot()}),configurable:false});
    raf=requestAnimationFrame(frame);
  }catch(err){
    console.error('Observatory startup failed',err);
    showError('This browser could not start the local 3D scene. Try another browser or enable WebGL and try again.');
  }
}
function enterWebview(){dialog=true;clearInputs();$('prompt').classList.add('hidden');}
function exitWebview(){dialog=false;clearInputs();lastPrompt=null;updatePrompt();canvas.focus({preventScroll:true});}
const relayUI=setupRelayUI({onOpen:enterWebview,onClose:exitWebview});
const boardTVUI=setupBoardTVUI({onOpen:enterWebview,onClose:exitWebview,onPage:p=>boardTV?.setPage(p)});
const changelogUI=setupChangelogUI({onOpen:enterWebview,onClose:exitWebview,reducedMotion:()=>reducedMotion.matches});
canvas.addEventListener('webglcontextlost',e=>{e.preventDefault();showError('The graphics context was interrupted. Reload to reopen the station.');});
main();
