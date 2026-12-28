import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {defaultGraphics,normalizeGraphics,loadGraphics,saveGraphics,shadowProfile,setupGraphics,GRAPHICS_STORAGE_KEY} from '../src/graphics-preferences.js';
import {makeOrbitalLighting} from '../src/orbital-lighting.js';import {solarSystem} from '../src/orbital-mechanics.js';
function memory(){const map=new Map();return {getItem:k=>map.get(k)??null,setItem:(k,v)=>map.set(k,v),map};}
function fixture(){const nodes=new Map();for(const id of ['shadow-quality','show-fps','fps-overlay','shadow-quality-status','fps-status']){const events=new Map();nodes.set(id,{id,value:'',checked:false,hidden:true,children:[],dataset:{},style:{},addEventListener:(name,fn)=>events.set(name,fn),fire:name=>events.get(name)?.(),append(node){node.parent=this;this.children.push(node)}})}return {nodes,root:{getElementById:id=>nodes.get(id)}};}
function statsFactory(records){return ()=>{const record={begin:0,end:0,panel:null};const attrs={};record.dom={dataset:{},style:{},attrs,setAttribute:(k,v)=>{attrs[k]=v},remove(){if(this.parent){this.parent.children=this.parent.children.filter(x=>x!==this);this.parent=null;}}};records.push(record);return {dom:record.dom,showPanel:i=>{record.panel=i},begin:()=>record.begin++,end:()=>record.end++}};}
test('graphics preferences default medium/off, normalize malformed values and preserve exact persistent choices',()=>{
 const store=memory(),get=()=>store;assert.deepEqual(defaultGraphics(),{shadow:'medium',fps:false});assert.deepEqual(loadGraphics(get),defaultGraphics());
 for(const bad of [null,{},false,{version:2,shadow:'ultra',fps:true},{version:1,shadow:'max',fps:'true'}])assert.deepEqual(normalizeGraphics(bad),defaultGraphics());
 assert.deepEqual(normalizeGraphics({version:1,shadow:'high',fps:true}),{shadow:'high',fps:true});assert.ok(saveGraphics(get,{shadow:'off',fps:true}));assert.deepEqual(loadGraphics(get),{shadow:'off',fps:true});
 store.setItem(GRAPHICS_STORAGE_KEY,'{');assert.deepEqual(loadGraphics(get),defaultGraphics());assert.deepEqual(loadGraphics(()=>{throw Error('blocked')}),defaultGraphics());assert.equal(saveGraphics(()=>{throw Error('blocked')},defaultGraphics()),false);
});
test('shadow profiles preserve the safe medium baseline, bounded two independent maps, hardware cap and coarse ceiling',()=>{
 for(const [quality,desktop,coarse] of [['off',0,0],['low',256,128],['medium',512,256],['high',1024,512],['ultra',2048,512]]){
  const a=shadowProfile(quality),b=shadowProfile(quality,{coarse:true});assert.equal(a.size,desktop);assert.equal(b.size,coarse);assert.equal(a.casters,desktop?2:0);assert.equal(b.enabled,coarse>0);assert.equal(b.capped,coarse<desktop);
 }
 assert.equal(shadowProfile('ultra',{maxTextureSize:768}).size,512);assert.equal(shadowProfile('unknown').quality,'medium');assert.equal(shadowProfile('off',{maxTextureSize:128}).size,0);
});
test('FPS measures only explicit actual draws, no duplicate panel, suspended HUD/visibility/static time, reload and disabled display',()=>{
 const {root,nodes}=fixture(),getStorage=()=>store,store=memory(),records=[],changed=[];let visible=true;
 const ui=setupGraphics({root,getStorage,canShow:()=>visible,onChange:x=>changed.push(x),statsFactory:statsFactory(records)}),overlay=nodes.get('fps-overlay'),check=nodes.get('show-fps');
 assert.equal(ui.beginFrame(),false);assert.equal(ui.endFrame(),false);assert.equal(records.length,0);assert.equal(overlay.hidden,true);check.checked=true;check.fire('change');
 assert.equal(ui.beginFrame(),true);assert.equal(ui.endFrame(),true);assert.equal(ui.endFrame(),false);assert.equal(ui.beginFrame(),true);assert.equal(ui.endFrame(),true);assert.equal(records.length,1);assert.equal(overlay.children.length,1);assert.equal(records[0].panel,0);assert.equal(records[0].begin,2);assert.equal(records[0].end,2);assert.equal(records[0].dom.dataset.observatoryFps,'stats.js-0.17.0');assert.match(records[0].dom.style.cssText,/pointer-events:none/);
 visible=false;ui.syncVisibility();assert.equal(overlay.children.length,0);assert.equal(ui.endFrame(),false);assert.equal(ui.snapshot().samples,2);assert.equal(ui.beginFrame(),false);
 visible=true;ui.beginFrame();ui.endFrame();assert.equal(records.length,2);assert.equal(ui.snapshot().activeSamples,1);ui.suspend();assert.equal(overlay.children.length,0);assert.equal(ui.snapshot().samples,3);assert.equal(ui.snapshot().activeSamples,0);
 check.checked=false;check.fire('change');assert.equal(ui.beginFrame(),false);assert.deepEqual(loadGraphics(getStorage),{shadow:'medium',fps:false});
 nodes.get('shadow-quality').value='ultra';nodes.get('shadow-quality').fire('change');ui.setEffective(shadowProfile('ultra',{coarse:true}));assert.match(nodes.get('shadow-quality-status').textContent,/512.*device-limited/);assert.deepEqual(loadGraphics(getStorage),{shadow:'ultra',fps:false});assert.equal(changed.length,3);
 const next=fixture(),reloaded=setupGraphics({root:next.root,getStorage,statsFactory:statsFactory(records)});assert.equal(next.nodes.get('shadow-quality').value,'ultra');assert.equal(reloaded.beginFrame(),false);
});
test('stats canvas failure fails open with honest status, not a repeated renderer failure',()=>{
 const {root,nodes}=fixture(),store=memory();let attempts=0;const ui=setupGraphics({root,getStorage:()=>store,statsFactory:()=>{attempts++;throw Error('no canvas')}});const check=nodes.get('show-fps');check.checked=true;check.fire('change');assert.equal(ui.beginFrame(),false);assert.equal(ui.beginFrame(),false);assert.equal(attempts,1);assert.equal(nodes.get('fps-status').hidden,false);assert.equal(ui.snapshot().unavailable,true);check.checked=false;check.fire('change');check.checked=true;check.fire('change');assert.equal(ui.beginFrame(),false);assert.equal(attempts,2);
});
test('changed GPU shadow targets are disposed, Off has no casting or shadow cadence, reenabled maps update on every light frame',()=>{
 const group=new T.Group(),rig=makeOrbitalLighting(group),directions=group.children.filter(x=>x.isDirectionalLight),sky=solarSystem(12600,4.34);
 let disposals=0;for(const light of directions){light.shadow.map=new T.WebGLRenderTarget(512,512);light.shadow.map.addEventListener('dispose',()=>disposals++)}
 rig.update(sky);assert.deepEqual(rig.getSnapshot().shadowTargets,[{width:512,height:512},{width:512,height:512}]);
 const high=rig.setShadowQuality('high',{maxTextureSize:4096});assert.equal(high.size,1024);assert.equal(disposals,2);assert.ok(directions.every(l=>l.shadow.map===null&&l.shadow.mapSize.x===1024&&l.castShadow));
 rig.update(sky);const prior=rig.getSnapshot();assert.equal(prior.shadowUpdates,2);const off=rig.setShadowQuality('off');assert.equal(off.casters,0);assert.ok(directions.every(l=>!l.castShadow&&!l.shadow.needsUpdate));for(let n=0;n<3;n++)rig.update(sky);const paused=rig.getSnapshot();assert.equal(paused.shadowUpdates,prior.shadowUpdates);assert.equal(paused.lightingUpdates,prior.lightingUpdates+3);assert.deepEqual(paused.sunDirection,prior.sunDirection);assert.equal(paused.shadowMapSize,0);assert.deepEqual(paused.shadowTargets,[{width:0,height:0},{width:0,height:0}]);
 const resumed=rig.setShadowQuality('ultra',{coarse:true});assert.equal(resumed.size,512);for(let n=0;n<4;n++){directions.forEach(l=>l.shadow.needsUpdate=false);rig.update(sky);assert.ok(directions.every(l=>l.shadow.needsUpdate&&l.castShadow&&l.shadow.mapSize.x===512))}assert.equal(rig.getSnapshot().shadowUpdates,prior.shadowUpdates+4);
});
