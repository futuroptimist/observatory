import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {EXPANSION_MODULES,EXPANSION_FLOOR} from '../src/expansion-modules.js';
import {MODULES,ALL_STATIONS,moduleLegal,moduleMapPoint,nearby,traversePortal} from '../src/station-modules.js';
import {createWalk,advanceWalk,clearSegment,WALK_SPEED} from '../src/auto-walk.js';
import {chooseDiscovery} from '../src/discovery-guide.js';
import {loadVisits,VISIT_KEY} from '../src/discovery-visits.js';
import {makeOrbitalLighting} from '../src/orbital-lighting.js';
import {solarSystem} from '../src/orbital-mechanics.js';
const oldIds=['telescope','desk','tycho','changelog-monitor','chat-monitor','garden','bunks','power','workshop','grow-lab','water-loop','celebration-stage','crew-table'];
test('exactly five new authored rooms, fourfold physical floor and legal envelopes, original IDs retained',()=>{
 assert.equal(Object.keys(EXPANSION_MODULES).length,5);
 assert.equal(EXPANSION_FLOOR.width*EXPANSION_FLOOR.depth,896);
 assert.equal(896,4*16*14);assert.equal(4*14.4*12,28.8*24);
 const newIds=Object.values(EXPANSION_MODULES).flatMap(m=>m.stations.map(s=>s.id));
 assert.equal(newIds.length,15);assert.equal(new Set(newIds).size,15);
 assert.deepEqual(ALL_STATIONS.slice(0,13).map(s=>s.id),oldIds);
 assert.equal(ALL_STATIONS.length,28);
 assert.deepEqual([...loadVisits(()=>({getItem:key=>key===VISIT_KEY?JSON.stringify({version:1,ids:oldIds}):null}),ALL_STATIONS)],oldIds);
 for(const m of Object.values(EXPANSION_MODULES)){
  assert.equal(m.floor.width*m.floor.depth,896);assert.equal(m.bounds.hx,14.4);assert.equal(m.bounds.hz,12);
  assert.equal(m.obstacles.length,m.id==='promenade'?5:4);assert.equal(m.stations.length,3);assert.ok(m.stations.every(s=>moduleLegal(m,s.x,s.z)));
  for(const o of m.obstacles)assert.equal(moduleLegal(m,o.x,o.z),false);
  for(const x of [-m.bounds.hx,m.bounds.hx])for(const z of [-m.bounds.hz,m.bounds.hz]){
   const p=moduleMapPoint(m,x,z);assert.ok(p.x>=13&&p.x<=97&&p.y>=20&&p.y<=90,m.id);
  }
  assert.ok(!moduleLegal(m,14.41,0));assert.ok(!moduleLegal(m,0,12.01));
 }
 assert.deepEqual(moduleMapPoint(MODULES.habitat,1,1),{x:60.7,y:60.7});
 assert.deepEqual(moduleMapPoint(MODULES.orchard,2,2),{x:60.7,y:60.7});
 assert.deepEqual(moduleMapPoint(MODULES.observatory,1,1),{x:59.65,y:59.65});
});
function walkTo(m,pos,id){
 let walk=createWalk(m,pos,id),steps=0;assert.notEqual(walk.status,'blocked',m.id+'/'+id);
 while(walk.status==='walking'&&steps++<2500){const next=advanceWalk(m,pos,walk,.05);assert.ok(moduleLegal(m,next.pos.x,next.pos.z));assert.ok(clearSegment(m,pos,next.pos));assert.ok(Math.hypot(next.pos.x-pos.x,next.pos.z-pos.z)<=.05*WALK_SPEED+1e-6);pos=next.pos;walk=next.walk}
 assert.equal(walk.status,'arrived',m.id+'/'+id);assert.equal(nearby(m,pos)?.id,id);return pos;
}
test('one connected collision-integrated tour of every new module and all 15 stops from the initial old spawn, no reset',()=>{
 let m=MODULES.observatory,pos=m.spawn;const entered=new Set(),visited=new Set(),deckHistory=[m.deck];
 const interact=id=>{pos=walkTo(m,pos,id);const stop=m.stations.find(s=>s.id===id);if(stop){visited.add(id);return}
  const transit=traversePortal(m,pos,id);assert.ok(transit,id);m=transit.module;pos=transit.pos;entered.add(m.id);deckHistory.push(m.deck)};
 interact('obs-hab');interact('hab-tether');assert.equal(m.id,'resource-loop');
 for(const station of m.stations)interact(station.id);
 for(const [entry,roomId,exit] of [['loop-orchard','orchard','orchard-loop'],['loop-fab','fabrication','fab-loop'],['loop-science','science-gallery','science-loop'],['loop-promenade','promenade','promenade-loop']]){
  interact(entry);assert.equal(m.id,roomId);for(const station of m.stations)interact(station.id);interact(exit);assert.equal(m.id,'resource-loop');
 }
 interact('loop-tether');assert.equal(m.id,'habitat');interact('hab-eng');
 assert.equal(m.id,'engineering');assert.deepEqual(new Set([...entered].filter(id=>id in EXPANSION_MODULES)),new Set(Object.keys(EXPANSION_MODULES)));
 assert.equal(visited.size,15);assert.ok(deckHistory.includes('A')&&deckHistory.includes('B'));
});
test('guide after original 13 completions navigates to new stops using only real portals and never writes visits',()=>{
 const visited=new Set(oldIds);let module=MODULES.observatory,pos=module.spawn;
 const first=chooseDiscovery(module,pos,visited);assert.equal(first.crossesModule,true);
 for(let i=0;i<5;i++){
  const hint=chooseDiscovery(module,pos,visited);assert.ok(['route','arrived'].includes(hint.status));assert.ok(!visited.has(hint.targetId));
  let prior=pos;for(const p of hint.path){assert.ok(clearSegment(module,prior,p));prior=p}
  pos=prior;assert.equal(nearby(module,pos)?.id,hint.hopId);
  if(!hint.crossesModule){assert.ok(module.id in EXPANSION_MODULES);assert.equal(visited.size,13);return;}
  const transit=traversePortal(module,pos,hint.hopId);assert.ok(transit);module=transit.module;pos=transit.pos;
 }
 assert.fail('guide never reached a new room');
});
test('expanded deck frusta bound physical corners independently without altering per-frame celestial cadence',()=>{
 const group=new T.Group();group.position.y=-5;
 const rig=makeOrbitalLighting(group,{coarse:true});const lights=group.children.filter(l=>l.isDirectionalLight&&l.castShadow);
 rig.setModuleExtent(24);assert.ok(lights.every(l=>l.shadow.camera.left===-24&&l.shadow.camera.right===24&&l.shadow.mapSize.x===256));
 for(const [time,spin] of [[12600,4.34],[11700,4.27],[0,0],[100000,2.3]]){
  assert.ok(rig.update(solarSystem(time,spin)));group.updateMatrixWorld(true);
  for(const l of lights){l.shadow.updateMatrices(l);for(const x of [-16,16])for(const z of [-14,14])for(const y of [-5,-.8]){
   const p=new T.Vector3(x,y,z).project(l.shadow.camera);assert.ok(Math.abs(p.x)<=1&&Math.abs(p.y)<=1&&Math.abs(p.z)<=1,'frustum corner '+p.toArray());
  }}
 }
 assert.equal(rig.getSnapshot().shadowUpdates,4);assert.equal(rig.getSnapshot().shadowExtent,24);
 rig.setModuleExtent(14);assert.ok(lights.every(l=>l.shadow.camera.left===-14&&l.shadow.camera.right===14));
 rig.setModuleExtent(2);assert.ok(lights.every(l=>l.shadow.camera.right===14));
});
