import Stats from 'stats.js';
// Settings are distinct from game state. The medium profile preserves the
// existing two-map baseline at 512 desktop / 256 coarse pointer.
export const GRAPHICS_STORAGE_KEY='kepler-observatory:graphics-v1';
export const SHADOW_LEVELS=Object.freeze(['off','low','medium','high','ultra']);
const DESKTOP=Object.freeze({off:0,low:256,medium:512,high:1024,ultra:2048});
const COARSE=Object.freeze({off:0,low:128,medium:256,high:512,ultra:512});
export const defaultGraphics=()=>({shadow:'medium',fps:false});
export function normalizeGraphics(value){
 const next=defaultGraphics();if(!value||typeof value!=='object'||value.version!==1)return next;
 if(SHADOW_LEVELS.includes(value.shadow))next.shadow=value.shadow;
 if(typeof value.fps==='boolean')next.fps=value.fps;return next;
}
export function loadGraphics(getStorage){try{return normalizeGraphics(JSON.parse(getStorage().getItem(GRAPHICS_STORAGE_KEY)))}catch{return defaultGraphics()}}
export function saveGraphics(getStorage,prefs){try{getStorage().setItem(GRAPHICS_STORAGE_KEY,JSON.stringify({version:1,...prefs}));return true}catch{return false}}
export function shadowProfile(quality='medium',{coarse=false,maxTextureSize=Infinity}={}){
 if(!SHADOW_LEVELS.includes(quality))quality='medium';
 const requested=DESKTOP[quality],target=(coarse?COARSE:DESKTOP)[quality];
 const limit=Number.isFinite(maxTextureSize)&&maxTextureSize>0?Math.floor(maxTextureSize):2048;
 const size=target===0?0:Math.min(target,2**Math.floor(Math.log2(limit)));
 return {quality,size,enabled:size>0,requested,capped:size<requested,casters:size>0?2:0};
}
export function setupGraphics({root=document,getStorage=()=>window.localStorage,canShow=()=>true,onChange=()=>{},statsFactory=()=>new Stats()}={}){
 let prefs=loadGraphics(getStorage),stats=null,measuring=false,samples=0,activeSamples=0,effective=null,unavailable=false;
 const select=root.getElementById('shadow-quality'),fps=root.getElementById('show-fps'),overlay=root.getElementById('fps-overlay'),status=root.getElementById('shadow-quality-status'),fpsStatus=root.getElementById('fps-status');
 function syncSettings(){select.value=prefs.shadow;fps.checked=prefs.fps;}
 function suspend(){measuring=false;if(stats){stats.dom.remove();stats=null;}activeSamples=0;if(!overlay.hidden)overlay.hidden=true;}
 function syncVisibility(){if(!prefs.fps||!canShow())suspend()}
 function setEffective(profile){effective=profile;status.textContent=!profile.enabled?'Off · no cast shadow maps':`${profile.casters} maps · ${profile.size} × ${profile.size} each · updated every gameplay frame${profile.capped?' · device-limited':''}`;}
 function change(){saveGraphics(getStorage,prefs);syncSettings();syncVisibility();onChange({...prefs})}
 select.addEventListener('change',()=>{prefs.shadow=SHADOW_LEVELS.includes(select.value)?select.value:'medium';change()});
 fps.addEventListener('change',()=>{prefs.fps=fps.checked===true;unavailable=false;fpsStatus.hidden=true;change()});
 function beginFrame(){
  if(!prefs.fps||!canShow()||unavailable){suspend();return false;}
  try{
   if(!stats){stats=statsFactory();stats.showPanel(0);stats.dom.className='observatory-fps-display';stats.dom.dataset.observatoryFps='stats.js-0.17.0';stats.dom.setAttribute('role','img');stats.dom.setAttribute('aria-label','Frames per second performance monitor');stats.dom.style.cssText='position:relative;cursor:default;pointer-events:none;opacity:.94';overlay.append(stats.dom);overlay.hidden=false;}
   measuring=true;stats.begin();return true;
  }catch{unavailable=true;suspend();fpsStatus.hidden=false;return false;}
 }
 function endFrame(){if(!measuring||!stats)return false;measuring=false;try{stats.end();samples++;activeSamples++;return true}catch{unavailable=true;suspend();fpsStatus.hidden=false;return false}}
 syncSettings();syncVisibility();return {preferences:()=>({...prefs}),setEffective,beginFrame,endFrame,suspend,syncVisibility,snapshot:()=>({preferences:{...prefs},effective:effective?{...effective}:null,mounted:stats!==null,samples,activeSamples,unavailable})};
}
