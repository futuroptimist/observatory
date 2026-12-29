import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {readFile} from 'node:fs/promises';
import {CURRENT_VERSION,RELEASES,releaseAnchor,setupChangelogUI} from '../src/changelog.js';
import {makeStationMonitors,attachCrabPhone} from '../src/monitor-geometry.js';
import {OBS_MONITORS,STATIONS,OBSTACLES,legal,nearestStation} from '../src/controls.js';
import {MODULES,nearby} from '../src/station-modules.js';
import {makeCrabRig} from '../src/crab-rig.js';
import {crabPose,neutralState} from '../src/crab-animation.js';

test('release history contains every actual version, most recent first and unique actual entry anchors',()=>{
 assert.equal(CURRENT_VERSION,33);assert.deepEqual(RELEASES.map(r=>r.version),Array.from({length:33},(_,i)=>33-i));
 assert.equal(new Set(RELEASES.map(r=>releaseAnchor(r.version))).size,33);
 for(const r of RELEASES){assert.ok(r.title&&r.category&&r.notes.length>=2);assert.ok(r.notes.every(n=>typeof n==='string'&&n.length>10));}
 assert.match(RELEASES.find(r=>r.version===11).notes.join(' '),/pilot/);
 assert.match(RELEASES.find(r=>r.version===10).notes.join(' '),/Removed/);
});
class NodeFixture {
 constructor(tag='div'){this.tagName=tag;this.children=[];this.attrs={};this.listeners={};this.scrollTop=0;this.open=false;this.focused=false;}
 append(...nodes){this.children.push(...nodes);for(const n of nodes)n.parent=this;}
 replaceChildren(){this.children=[];}
 setAttribute(k,v){this.attrs[k]=String(v);}
 removeAttribute(k){delete this.attrs[k];}
 addEventListener(name,fn){this.listeners[name]=fn;}
 click(){this.listeners.click?.();}
 focus(o){this.focused=true;this.focusOptions=o;}
 showModal(){this.open=true;}
 close(){this.open=false;this.listeners.close?.();}
 getBoundingClientRect(){return {top:this.parent?this.parent.children.indexOf(this)*180-this.parent.scrollTop:0};}
 scrollTo(o){this.lastScroll=o;this.scrollTop=o.top;}
}
test('changelog chips are actual inputs targeting every real entry and jump using separate scroll region',()=>{
 const elements=new Map(['changelog-dialog','release-chips','release-list','changelog-close'].map(id=>[id,new NodeFixture()]));
 let opened=0,closed=0,reduce=false;
 const root={getElementById:id=>elements.get(id),createElement:tag=>new NodeFixture(tag)};
 const ui=setupChangelogUI({root,onOpen:()=>opened++,onClose:()=>closed++,reducedMotion:()=>reduce});
 const nav=elements.get('release-chips'),list=elements.get('release-list'),close=elements.get('changelog-close');
 assert.equal(nav.children.length,33);assert.equal(list.children.length,33);
 ui.open();assert.equal(opened,1);assert.equal(list.scrollTop,0);assert.ok(close.focused);ui.open();assert.equal(opened,1);
 for(let i=0;i<33;i++){
  const chip=nav.children[i],section=list.children[i];
  assert.equal(chip.tagName,'button');assert.equal(chip.attrs['aria-controls'],section.id);
  chip.click();assert.equal(list.scrollTop,i*180);assert.equal(list.lastScroll.behavior,'smooth');assert.ok(section.focused);
  assert.equal(chip.attrs['aria-current'],'true');
  assert.equal(nav.children.filter(c=>c.attrs['aria-current']==='true').length,1);
 }
 reduce=true;assert.equal(ui.jump(33),true);assert.equal(list.scrollTop,0);assert.equal(list.lastScroll.behavior,'instant');assert.equal(ui.jump(99),false);
 close.click();assert.equal(closed,1);ui.open();assert.equal(list.scrollTop,0);assert.equal(opened,2);
 ui.close();assert.equal(closed,2);
});
test('two separate console approaches are legal and resolve to intended webviews, with solid cabinet collisions',()=>{
 for(const monitor of OBS_MONITORS){
  assert.ok(OBSTACLES.some(o=>o.x===monitor.x&&o.z===monitor.z&&o.hx===monitor.hx&&o.hz===monitor.hz));
  assert.equal(legal(monitor.x,monitor.z),false);
  assert.equal(legal(monitor.x,monitor.approachZ),true);
  assert.equal(nearestStation({x:monitor.x,z:monitor.approachZ},STATIONS)?.id,monitor.id);
  assert.equal(nearby(MODULES.observatory,{x:monitor.x,z:monitor.approachZ})?.webview,monitor.webview);
 }
 assert.deepEqual(OBS_MONITORS.map(m=>m.webview),['changelog','chat']);
});
test('monitor geometry contains two labelled finite screen meshes aligned with collision footprints',()=>{
 const original=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){}})})};
 try{
  const group=makeStationMonitors();assert.equal(group.children.length,2);
  for(const m of OBS_MONITORS){
   const unit=group.getObjectByName(m.id),screen=unit.getObjectByName('Screen artwork');
   const bb=new T.Box3().setFromObject(unit);
   assert.ok(screen.material.map);assert.equal(unit.position.x,m.x);assert.equal(unit.position.z,m.z);
   assert.ok(bb.min.x>=m.x-m.hx-.001&&bb.max.x<=m.x+m.hx+.001);
   assert.ok(bb.min.z>=m.z-m.hz-.001&&bb.max.z<=m.z+m.hz+.001);
  }
 }finally{globalThis.document=original;}
});
test('phone attaches to actual animated right-arm rig without modifying original transforms or movement',async()=>{
 const b=await readFile(new URL('../assets/crab.glb',import.meta.url));
 const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const rig=makeCrabRig(gltf.scene),arm=gltf.scene.getObjectByName('Arm R'),before=arm.children.slice();
 const phone=attachCrabPhone(gltf.scene);assert.equal(phone.parent,arm);assert.ok(phone.children.length<=6);
 assert.deepEqual(arm.children.slice(0,-1),before);
 const prior=phone.position.clone();rig.apply(crabPose(neutralState()));assert.ok(phone.position.equals(prior));
 arm.rotation.z=.25;gltf.scene.updateMatrixWorld(true);const world=phone.getWorldPosition(new T.Vector3());
 assert.ok(world.toArray().every(Number.isFinite));
});
