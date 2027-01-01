// Source-level contract, not a browser layout or physical-device test.
// Use the actual authored markup, styles and executable app function bodies;
// the lightweight DOM fixture deliberately has no renderer or synthetic click-through.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {MODULES,ALL_STATIONS,INITIAL_MODULE} from '../src/station-modules.js';
import {BOARD_TV} from '../src/board-tv-state.js';
import {setupHud,HUD_IDS} from '../src/hud-preferences.js';
import {startScopeFlight,redirectScopeFlight} from '../src/skylight-camera.js';
const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
const html=read('index.html'),css=read('styles.css'),app=read('app.js');
const voidTags=new Set('area base br col embed hr img input link meta param source track wbr'.split(' '));
function markup(source){
 const nodes=[],stack=[];
 for(const tag of source.replace(/<!--[\s\S]*?-->/g,'').matchAll(/<(\/?)([a-z][\w:-]*)([^<>]*)>/gi)){
  const [,end,name,tail]=tag;
  if(end){assert.equal(stack.pop()?.name,name,'authored markup must balance');continue;}
  const attrs=Object.fromEntries([...tail.matchAll(/([\w:-]+)(?:\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>]+)))?/g)].map(([,key,a,b,c])=>[key,a??b??c??'']));
  const node={name,attrs,parent:stack.at(-1)};nodes.push(node);
  if(!voidTags.has(name)&&!tail.endsWith('/'))stack.push(node);
 }
 assert.deepEqual(stack,[]);return nodes;
}
function ancestors(node){const result=[];for(;node;node=node.parent)result.push(node);return result;}
function classes(node){return (node.attrs.class??'').split(/\s+/);}
const utility=['relay-open','skylight-button','hud-toggle','help-button'];
const core=[...utility,'jump-button','recenter','visit-button','joystick'];
function requireMembership(source){
 const nodes=markup(source);
 for(const id of core){
  const matches=nodes.filter(n=>n.attrs.id===id);assert.equal(matches.length,1,id+' must occur exactly once');
  const n=matches[0],chain=ancestors(n);
  assert.ok(chain.some(x=>classes(x).includes('hud')),id+' must be in gameplay HUD');
  assert.ok(!chain.some(x=>'data-hud-panel'in x.attrs||'hidden'in x.attrs||x.attrs['aria-hidden']==='true'||(/(?:display\s*:\s*none|visibility\s*:\s*hidden)/.test(x.attrs.style??''))||(classes(x).includes('hidden')&&x.attrs.id!=='prompt')),id+' must not be nested in optional/hidden panels');
  if(id!=='joystick'){assert.equal(n.name,'button');assert.equal(n.attrs.type,'button');}
  if(utility.includes(id))assert.ok(chain.some(x=>classes(x).includes('utility')),id+' must be in permanent toolbar');
  if(id==='skylight-button'){assert.equal(n.attrs['aria-pressed'],'false');assert.ok(!classes(n).includes('hidden'));}
 }
 return nodes;
}
test('essential controls have unique authored membership outside optional panels (including ancestors)',()=>requireMembership(html));
test('negative membership controls reject missing Skylight, optional ancestor and initially hidden Skylight',()=>{
 assert.throws(()=>requireMembership(html.replace(/<button id="skylight-button"[^>]*>[\s\S]*?<\/button>/,'')),/skylight-button/);
 assert.throws(()=>requireMembership(html.replace('<div class="utility">','<div class="utility" data-hud-panel="heading">')),/optional\/hidden panels/);
 assert.throws(()=>requireMembership(html.replace('id="skylight-button"','id="skylight-button" class="hidden"')),/skylight-button/);
 assert.throws(()=>requireMembership(html.replace('<div class="utility">','<div class="utility" aria-hidden="true">')),/optional\/hidden panels/);
});
function extract(source,name,next){
 const start=source.indexOf('function '+name+'('),end=source.indexOf(next,start);
 assert.ok(start>=0&&end>start,'missing function boundary '+name);return source.slice(start,end);
}
class Element{
 constructor(){this.attrs={};this.dataset={};this.children=[];this.listeners={};this.hidden=false;const s=new Set();this.classList={contains:k=>s.has(k),toggle:(k,force)=>{const active=force??!s.has(k);active?s.add(k):s.delete(k);return active;},add:k=>s.add(k),remove:k=>s.delete(k)};}
 append(...items){this.children.push(...items)}
 replaceChildren(){this.children=[]}
 setAttribute(k,v){this.attrs[k]=String(v)}
 addEventListener(k,f){this.listeners[k]=f}
 fire(k){this.listeners[k]({preventDefault(){},stopPropagation(){}})}
}
function fixture(source=app){
 const ids=new Map(),get=id=>{if(!ids.has(id))ids.set(id,new Element());return ids.get(id);};
 const c={$:get,currentModule:MODULES[INITIAL_MODULE],document:{createElement:()=>new Element(),createElementNS:()=>new Element(),createTextNode:s=>s},BOARD_TV,ALL_STATIONS,visited:new Set(),mapPoints:new Map(),svgNS:'svg',walkButton:()=>new Element(),showWalk(){},fitMissionPanel(){},toMap:(x,z)=>({x,y:z}),dialog:false,cameraTransition:null,startScopeFlight,redirectScopeFlight,tetherView:{visible:false},jump:{airborne:false},camera:{position:{toArray:()=>[0,0,0]},quaternion:{toArray:()=>[0,0,0,1]},fov:55},skylight:false,scopeNeutral:()=>({lens:1}),syncScopeButton(){},clearInputs(){},jumpRequested:false,performance:{now:()=>1},reducedMotion:{matches:false},updateCamera(){c.instant=(c.instant??0)+1},canvas:{focus(){c.focused=true}}};
 runInNewContext(extract(source,'rebuildModuleUI','function activateModule(')+'\n'+extract(source,'toggleSkylight',"$('scope-zoom')") ,c);
 return {c,get,enter(id){c.currentModule=MODULES[id];c.rebuildModuleUI()},click(){get('skylight-button').fire('click')}};
}
function verifyModuleVisibility(source=app){
 const h=fixture(source),button=h.get('skylight-button');
 // Every actual module in both directions, then a second restoration.
 for(const id of Object.keys(MODULES)){
  h.enter(id);assert.equal(button.classList.contains('hidden'),id!=='observatory','Skylight membership in '+id);
  h.enter('observatory');assert.equal(button.classList.contains('hidden'),false,'must restore on return from '+id);
 }
}
test('actual module HUD rebuild hides Skylight only away from its physical aperture and always restores on return',()=>verifyModuleVisibility());
test('negative module controls reject always-hidden or stale-hidden return and unintended remote visibility',()=>{
 assert.throws(()=>verifyModuleVisibility(app.replace("currentModule.id!=='observatory');$('deck-name')","true);$('deck-name')")),/Skylight membership|must restore/);
 assert.throws(()=>verifyModuleVisibility(app.replace("classList.toggle('hidden',currentModule.id!=='observatory')","classList.add('hidden')")),/Skylight membership|must restore/);
 assert.throws(()=>verifyModuleVisibility(app.replace("currentModule.id!=='observatory');$('deck-name')","false);$('deck-name')")),/Skylight membership|must restore/);
});
test('actual Skylight click enters/exits with stable recovery semantics, reduced motion and normal guards',()=>{
 for(const reduced of [false,true]){
  const h=fixture(),b=h.get('skylight-button');h.enter('observatory');h.c.reducedMotion.matches=reduced;
  h.click();assert.equal(h.c.skylight,true);assert.equal(b.textContent,'Return to deck');assert.equal(b.attrs['aria-pressed'],'true');assert.equal(h.get('game').classList.contains('skylight-view'),true);assert.equal(h.get('skylight-info').classList.contains('hidden'),false);assert.equal(b.classList.contains('hidden'),false);assert.equal(h.c.focused,true);
  h.click();assert.equal(h.c.skylight,false);assert.equal(b.textContent,'Skylight');assert.equal(b.attrs['aria-pressed'],'false');assert.equal(h.get('game').classList.contains('skylight-view'),false);assert.equal(h.get('skylight-info').classList.contains('hidden'),true);assert.equal(h.c.instant??0,reduced?2:0);
  for(const id of Object.keys(MODULES).filter(id=>id!=='observatory')){h.enter(id);h.click();assert.equal(h.c.skylight,false,'remote action '+id);}
  h.enter('observatory');for(const [key,value] of [['dialog',true],['jump',{airborne:true}],['tetherView',null],['camera',null]]){const before=h.c[key];h.c[key]=value;h.click();assert.equal(h.c.skylight,false,key);h.c[key]=before;}
 }
});
test('actual Hide/Show preferences do not mutate gameplay actions for either compact or desktop defaults',()=>{
 const nodes=requireMembership(html);
 for(const compact of [false,true]){
  const elements=new Map(nodes.filter(n=>n.attrs.id).map(n=>[n.attrs.id,new Element()]));
  const panels=nodes.filter(n=>'data-hud-panel'in n.attrs).map(n=>{const e=new Element();e.dataset.hudPanel=n.attrs['data-hud-panel'];return e;});
  const dismiss=nodes.filter(n=>'data-hud-dismiss'in n.attrs).map(n=>{const e=new Element();e.dataset.hudDismiss=n.attrs['data-hud-dismiss'];return e;});
  const root={getElementById:id=>elements.get(id),querySelectorAll:s=>s==='[data-hud-panel]'?panels:dismiss};
  const h=setupHud({root,compact,getStorage:()=>({getItem:()=>null,setItem(){}})});
  elements.get('hud-toggle').fire('click');assert.ok(panels.every(e=>e.hidden));assert.equal(h.snapshot().hidden,true);
  for(const id of core)assert.equal(elements.get(id).hidden,false,id);
  elements.get('hud-toggle').fire('click');assert.equal(h.snapshot().hidden,false);
  for(const id of core)assert.equal(elements.get(id).hidden,false,id);
  assert.deepEqual(Object.keys(h.snapshot().panels).sort(),[...HUD_IDS].sort());
 }
});
test('source preserves travel recovery, Skylight input bindings and responsive toolbar intent',()=>{
 assert.match(app,/function arrive\(transfer\)[\s\S]*?activateModule\(transfer\.module/);
 assert.match(app,/function activateModule\([\s\S]*?rebuildModuleUI\(\)/);
 assert.match(app,/function finishTravel\([\s\S]*?classList\.remove\('travel-view'\)[\s\S]*?arrive\(transfer\)/);
 assert.match(app,/function abortTravel\([\s\S]*?classList\.remove\('travel-view'\)/);
 assert.match(app,/e\.code==='KeyL'[^\n]*toggleSkylight\(\)/);
 assert.match(app,/edgePressed\(skyButton,previousSky\)[^\n]*toggleSkylight\(\)/);
 assert.match(app,/if\(skylight\)\{e\.preventDefault\(\);toggleSkylight\(\);\}/);
 assert.match(app,/\$\('recenter'\)\.addEventListener\('click',resetView\)/);
 assert.match(app,/\$\('visit-button'\)\.addEventListener\('click',visit\)/);
 assert.match(app,/\$\('jump-button'\)\.addEventListener\('click',[^\n]*requestJump\(\)/);
 assert.match(css,/@media\(max-width:800px\)\{\s*\.topbar\{flex-wrap:wrap;[^}]*\}[\s\S]*?\.utility\{[^}]*flex-wrap:wrap[^}]*\}/);
 assert.match(css,/#game\.travel-view \.hud,#game\.travel-view #celestial-labels\{visibility:hidden\}/);
 assert.match(css,/\.skylight-view \.mission,\.skylight-view \.minimap,\.skylight-view \.bottom-controls,\.skylight-view #prompt,\.skylight-view \.touch-controls\{display:none!important\}/);
 requireToolbarStyles(css);
});
function requireToolbarStyles(source){
 // Targeted authored selectors: detects accidental hide of an essential
 // toolbar control or ancestor; not a general CSS cascade/layout evaluator.
 for(const [,selectors,declarations] of source.replace(/\/\*[\s\S]*?\*\//g,'').matchAll(/([^{}]+)\{([^{}]+)\}/g)){
  if(!/\b(?:display\s*:\s*none|visibility\s*:\s*hidden|opacity\s*:\s*0(?:[;!\s]|$))/.test(declarations))continue;
  for(const selector of selectors.split(',').map(x=>x.trim())){
   if(selector==='#game.travel-view .hud'||selector==='#game.skylight-view:has(#hud-toggle[aria-pressed="true"]) .skylight-info')continue;
   assert.doesNotMatch(selector,/(?:#(?:relay-open|skylight-button|hud-toggle|help-button)\b|\.(?:utility|topbar|hud)(?![\w-]))/,selector+' hides a permanent toolbar action/ancestor');
  }
 }
}
test('negative style controls reject targeted hide of Skylight and its toolbar in portrait',()=>{
 assert.throws(()=>requireToolbarStyles(css+'\n#skylight-button{display:none!important}'),/hides a permanent/);
 assert.throws(()=>requireToolbarStyles(css+'\n@media(max-width:540px){.utility{visibility:hidden}}'),/hides a permanent/);
});
