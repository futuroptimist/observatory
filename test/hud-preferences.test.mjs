import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {HUD_IDS,HUD_STORAGE_KEY,defaultHud,normalizeHud,loadHud,saveHud,isHudVisible,setupHud} from '../src/hud-preferences.js';
function memory(){const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)}}
test('compact defaults hide orbit/map/status tips but preserve Explore and title; desktop unchanged',()=>{
 assert.deepEqual(defaultHud(false),{hidden:false,panels:{explore:true,orbit:true,map:true,heading:true,mode:true,tips:true}});
 assert.deepEqual(defaultHud(true),{hidden:false,panels:{explore:true,orbit:false,map:false,heading:true,mode:false,tips:false}});
 assert.equal(isHudVisible(defaultHud(true),'jump'),false);
});
test('named booleans only, version guard, unavailable storage and corrupt data fail safely',()=>{
 const n=normalizeHud({version:1,hidden:true,panels:{orbit:true,map:'true',jump:false}},true);
 assert.equal(n.hidden,true);assert.equal(n.panels.orbit,true);assert.equal(n.panels.map,false);assert.ok(!('jump'in n.panels));
 assert.deepEqual(normalizeHud({version:2,hidden:true,panels:{}},true),defaultHud(true));
 const fail=()=>{throw Error('Storage denied')};assert.deepEqual(loadHud(fail,true),defaultHud(true));assert.equal(saveHud(fail,n),false);
 const m=memory();m.setItem(HUD_STORAGE_KEY,'unparseable');assert.deepEqual(loadHud(()=>m,false),defaultHud(false));
 assert.ok(saveHud(()=>m,n));assert.deepEqual(loadHud(()=>m,false),n);
});
class El{
 constructor(data={}){this.dataset=data;this.listeners={};this.attrs={};this.checked=false;this.hidden=false;this.textContent='';}
 addEventListener(key,fn){this.listeners[key]=fn}
 setAttribute(k,v){this.attrs[k]=v}
 fire(key){const e={preventDefault(){e.prevented=true},stopPropagation(){e.stopped=true}};this.listeners[key]?.(e);return e}
}
function harness(m,compact){
 const panels=HUD_IDS.flatMap(id=>id==='tips'?[new El({hudPanel:id}),new El({hudPanel:id})]:[new El({hudPanel:id})]);
 const dismiss=['explore','orbit','map'].map(id=>new El({hudDismiss:id}));
 const ids=Object.fromEntries(['toggle','settings','reset',...HUD_IDS].map(id=>['hud-'+id,new El()]));
 let changes=0,resumes=0;
 const ui=setupHud({root:{getElementById:id=>ids[id],querySelectorAll:sel=>sel==='[data-hud-panel]'?panels:dismiss},getStorage:()=>m,compact,onChange:()=>changes++,onResume:()=>resumes++});
 return {ui,ids,panels,dismiss,changes:()=>changes,resumes:()=>resumes};
}
test('individual dismiss and independent preferences persist, global Hide/Show restores selected panels, focus resumes without click-through',()=>{
 const m=memory(),h=harness(m,true);
 assert.equal(h.ids['hud-orbit'].checked,false);assert.equal(h.panels.find(p=>p.dataset.hudPanel==='orbit').hidden,true);
 h.ids['hud-orbit'].checked=true;h.ids['hud-orbit'].fire('change');
 assert.equal(h.panels.find(p=>p.dataset.hudPanel==='orbit').hidden,false);
 const e=h.dismiss[0].fire('click');assert.ok(e.prevented&&e.stopped);assert.equal(h.ui.snapshot().panels.explore,false);assert.equal(h.resumes(),1);
 const a=h.ids['hud-toggle'].fire('click');assert.ok(a.prevented&&a.stopped);assert.ok(h.panels.every(p=>p.hidden));
 assert.equal(h.ids['hud-toggle'].textContent,'Show HUD');assert.equal(h.ids['hud-toggle'].attrs['aria-pressed'],'true');
 h.ids['hud-map'].checked=true;h.ids['hud-map'].fire('change');assert.ok(h.panels.every(p=>p.hidden));
 const reload=harness(m,true);assert.ok(reload.panels.every(p=>p.hidden));reload.ids['hud-toggle'].fire('click');
 assert.deepEqual(reload.ui.snapshot().panels,{explore:false,orbit:true,map:true,heading:true,mode:false,tips:false});
 assert.equal(reload.panels.find(p=>p.dataset.hudPanel==='orbit').hidden,false);
 assert.equal(reload.panels.find(p=>p.dataset.hudPanel==='explore').hidden,true);
 reload.ids['hud-reset'].fire('click');assert.deepEqual(reload.ui.snapshot(),defaultHud(true));assert.ok(h.changes()>0);
});
test('all optional panels are declared in live HTML and essential controls never receive panel markers',()=>{
 const html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');const css=readFileSync(new URL('../src/styles.css',import.meta.url),'utf8');
 for(const id of HUD_IDS){assert.match(html,new RegExp('data-hud-panel="'+id+'"'));assert.match(html,new RegExp('id="hud-'+id+'"'));}
 for(const id of ['world','hud-toggle','help-button','jump-button','recenter','prompt','visit-button','joystick','relay-open','skylight-button','skylight-info']){
  const node=html.match(new RegExp('<[^>]+id="'+id+'"[^>]*>'))?.[0];assert.ok(node,id);assert.doesNotMatch(node,/data-hud-panel/,id);
 }
 assert.match(css,/\[data-hud-panel\]\[hidden\]\{display:none!important\}/);
 assert.match(html,/id="hud-settings"/);
});
