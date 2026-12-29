// Optional UI only. Scene controls, interaction prompts and recovery are not panels.
export const HUD_IDS=Object.freeze(['explore','orbit','map','heading','mode','tips']);
export const HUD_STORAGE_KEY='kepler-observatory:hud-v1';
export function defaultHud(compact=false){
 return {hidden:false,panels:{explore:true,orbit:!compact,map:!compact,heading:true,mode:!compact,tips:!compact}};
}
export function normalizeHud(value,compact=false){
 const next=defaultHud(compact);
 if(!value||typeof value!=='object'||value.version!==1||!value.panels||typeof value.panels!=='object')return next;
 if(typeof value.hidden==='boolean')next.hidden=value.hidden;
 for(const id of HUD_IDS)if(typeof value.panels[id]==='boolean')next.panels[id]=value.panels[id];
 return next;
}
export function loadHud(getStorage,compact=false){
 try{return normalizeHud(JSON.parse(getStorage().getItem(HUD_STORAGE_KEY)),compact)}catch{return defaultHud(compact)}
}
export function saveHud(getStorage,state){
 try{getStorage().setItem(HUD_STORAGE_KEY,JSON.stringify({version:1,hidden:state.hidden,panels:state.panels}));return true}catch{return false}
}
export function isHudVisible(state,id){return HUD_IDS.includes(id)&&!state.hidden&&state.panels[id]===true}
export function setupHud({root=document,getStorage=()=>window.localStorage,compact=false,onChange=()=>{},onResume=()=>{}}={}){
 let state=loadHud(getStorage,compact);
 const button=root.getElementById('hud-toggle'),settings=root.getElementById('hud-settings'),reset=root.getElementById('hud-reset');
 const panels=[...root.querySelectorAll('[data-hud-panel]')],dismiss=[...root.querySelectorAll('[data-hud-dismiss]')];
 const checks=Object.fromEntries(HUD_IDS.map(id=>[id,root.getElementById('hud-'+id)]));
 function sync(){
  for(const panel of panels)panel.hidden=!isHudVisible(state,panel.dataset.hudPanel);
  for(const id of HUD_IDS)checks[id].checked=state.panels[id];
  button.textContent=state.hidden?'Show HUD':'Hide HUD';
  button.setAttribute('aria-pressed',String(state.hidden));
  button.setAttribute('aria-label',state.hidden?'Show optional HUD panels':'Hide optional HUD panels');
  settings.dataset.hudHidden=String(state.hidden);
  onChange();
 }
 function apply(){saveHud(getStorage,state);sync()}
 button.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();state.hidden=!state.hidden;apply();onResume()});
 for(const id of HUD_IDS)checks[id].addEventListener('change',()=>{state.panels[id]=checks[id].checked;apply()});
 for(const close of dismiss)close.addEventListener('click',event=>{event.preventDefault();event.stopPropagation();const id=close.dataset.hudDismiss;if(!HUD_IDS.includes(id))return;state.panels[id]=false;apply();onResume()});
 reset.addEventListener('click',()=>{state=defaultHud(compact);apply()});
 sync();
 return {snapshot:()=>({hidden:state.hidden,panels:{...state.panels}})};
}
