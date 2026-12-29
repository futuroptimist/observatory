import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MODULES,moduleLegal,nearby} from '../src/station-modules.js';
import {planWalk,createWalk,advanceWalk,clearSegment,isApproach,WALK_SPEED} from '../src/auto-walk.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const fixture=obstacles=>({id:'fixture',bounds:{kind:'box',hx:4,hz:4},obstacles,stations:[{id:'dest',title:'Destination',x:3,z:0,reach:.8}],portals:[]});
const block={kind:'box',x:0,z:0,hx:.75,hz:1.0};
function finish(module,start,targetId,dt=.05){
 let pos={...start},walk=createWalk(module,pos,targetId),steps=0;
 assert.notEqual(walk.status,'blocked',module.id+'/'+targetId);
 while(walk.status==='walking'&&steps++<2500){
  const result=advanceWalk(module,pos,walk,dt);
  assert.ok(distance(pos,result.pos)<=dt*WALK_SPEED+1e-6);
  assert.ok(moduleLegal(module,result.pos.x,result.pos.z));
  assert.ok(clearSegment(module,pos,result.pos));
  pos=result.pos;walk=result.walk;
 }
 assert.equal(walk.status,'arrived',module.id+'/'+targetId);
 assert.equal(nearby(module,pos)?.id,targetId);
 return {pos,walk,steps};
}
test('all actual station and portal destinations are reachable by collision-integrated movement in each room',()=>{
 for(const module of Object.values(MODULES)){
  for(const target of [...module.stations,...module.portals]){
   const path=planWalk(module,module.spawn,target.id);assert.notEqual(path,null,module.id+'/'+target.id);
   assert.deepEqual(path,planWalk(module,module.spawn,target.id));
   let previous=module.spawn;for(const p of path){assert.ok(clearSegment(module,previous,p));previous=p;}
   const {pos}=finish(module,module.spawn,target.id);assert.ok(isApproach(module,pos,target));
  }
 }
});
test('actual Habitat arrival retains the final waypoint until the tether approach is valid at common frame rates',()=>{
 const module=MODULES.habitat,start={x:1.8,z:-3.7},target=module.portals.find(p=>p.id==='hab-tether');
 for(const dt of [.008,.016,.02,.033,.05,.075]){
  const {pos,walk}=finish(module,start,target.id,dt);assert.ok(isApproach(module,pos,target));assert.equal(walk.attempts,0,`unexpected replan at dt=${dt}`);
 }
});
test('zero-distance invalid final waypoint replans safely rather than dividing by zero',()=>{
 const module=MODULES.habitat,start={x:1.8,z:-3.7},targetId='hab-tether';
 const walk={...createWalk(module,start,targetId),path:[start]};const r=advanceWalk(module,start,walk,.016);assert.equal(r.walk.status,'walking');assert.equal(r.walk.attempts,1);assert.deepEqual(r.pos,start);assert.deepEqual(r.delta,{x:0,z:0});
});
test('A* routes around a physical obstruction with no diagonal corner cutting or path teleport',()=>{
 const module=fixture([block]),start={x:-3,z:0},target=module.stations[0];
 assert.equal(clearSegment(module,start,target),false);
 const path=planWalk(module,start,'dest');
 assert.ok(path.length>=2);
 assert.ok(path.some(p=>Math.abs(p.z)>1.5));
 const measured=path.reduce((sum,p,i)=>sum+distance(p,i?path[i-1]:start),0);
 assert.ok(measured>distance(start,path.at(-1)));
 finish(module,start,'dest');
});
test('tight legal initial connector escapes to conservative grid, invalid or unreachable route refuses',()=>{
 const module=fixture([block]);
 const tight={x:-1.26,z:0};assert.ok(moduleLegal(module,tight.x,tight.z));assert.ok(!moduleLegal(module,tight.x,tight.z,.60));
 finish(module,tight,'dest');
 assert.equal(planWalk(module,{x:0,z:0},'dest'),null);
 assert.equal(planWalk(module,{x:-3,z:0},'absent'),null);
 assert.equal(planWalk(fixture([{...block,hz:5}]),{x:-3,z:0},'dest'),null);
 assert.equal(createWalk(module,{x:2.5,z:0},'dest').status,'arrived');
});
test('invalidated geometry attempts one replan, blocks instead of teleporting; module transit cancels',()=>{
 const module=fixture([]),start={x:-3,z:0},walk=createWalk(module,start,'dest');
 module.obstacles.push({...block,hz:5});
 const result=advanceWalk(module,start,walk,.05);
 assert.equal(result.walk.status,'blocked');assert.deepEqual(result.pos,start);
 const moved=advanceWalk({...module,id:'other'},start,walk,.05);
 assert.equal(moved.walk.status,'cancelled');assert.deepEqual(moved.pos,start);
});
test('entry point only schedules movement; arrival never calls interact or a webview; manual controls cancel',()=>{
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(app,/row=walkButton\(s\)/);assert.match(app,/row=walkButton\(p\)/);
 assert.match(app,/row\.addEventListener\('click',\(\)=>startWalk\(target\)\)/);
 const start=app.indexOf('const result=advanceWalk(walkModule');const frame=app.slice(start,app.indexOf('travel=Math.hypot',start));
 assert.match(frame,/advanceWalk\(walkModule\(autoWalk\.targetId\),pos,autoWalk,dt\)/);
 assert.match(frame,/interact when ready/);assert.doesNotMatch(frame,/\b(?:visit|traversePortal|activateModule|relayUI\.open)\(/);
 assert.match(app,/if\(selected.source\)\{cancelWalk\('Manual movement'\)/);
 assert.match(app,/function clearInputs\(\)\{\s*cancelWalk\(\)/);
 assert.match(app,/function requestJump\(\).*cancelWalk\(\)/);
});
