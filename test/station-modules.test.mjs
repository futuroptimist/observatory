import test from 'node:test';
import assert from 'node:assert/strict';
import {MODULES,ALL_STATIONS,moduleMove,moduleLegal,nearby,traversePortal} from '../src/station-modules.js';
import {inDockPocket} from '../src/dock-pocket.js';
import {stepPosition,SPAWN} from '../src/controls.js';
test('registry contains ten modules, two actual floor levels, twenty-eight unique station stops',()=>{
 assert.equal(Object.keys(MODULES).length,10);assert.equal(new Set(Object.values(MODULES).map(m=>m.floorY)).size,2);
 assert.equal(MODULES.engineering.floorY,-5);assert.equal(new Set(ALL_STATIONS.map(s=>s.id)).size,28);
});
test('original observatory collision movement is unchanged except at the new actual empty dock pockets',()=>{
 const m=MODULES.observatory;
 for(const dt of [.01,.05,.5])for(const dir of [{x:1,z:0},{x:0,z:-1},{x:-.4,z:.8}]){
  let p={...SPAWN},q={...SPAWN};for(let i=0;i<40;i++){p=stepPosition(p,dir,dt);const noPocket=moduleMove({...m,portals:[]},q,dir,dt),old=stepPosition(q,dir,dt);assert.deepEqual(noPocket,old);
   const next=moduleMove(m,q,dir,dt);if(next.x!==old.x||next.z!==old.z)assert.ok(m.portals.some(portal=>inDockPocket(portal,old.x,old.z,.82)), 'different movement away from actual pocket');q=next;assert.ok(moduleLegal(m,q.x,q.z));}
  assert.deepEqual(moduleMove({...m,portals:[]},q,{x:0,z:0},dt),q);
 }
});
test('all portals reciprocal, explicit range, legal and outside destination portal reach on arrival',()=>{
 for(const m of Object.values(MODULES))for(const p of m.portals){
  assert.equal(traversePortal(m,{x:0,z:0},p.id),null);
  const r=traversePortal(m,p,p.id);assert.ok(r,p.id);assert.equal(r.module.id,p.destination);
  assert.ok(r.module.portals.some(back=>back.destination===m.id));assert.ok(moduleLegal(r.module,r.pos.x,r.pos.z));
  assert.ok(!nearby(r.module,r.pos)?.destination,'arrival too close '+p.id);
 }
});
test('all room stations and connections are reachable from each legal entry through room geometry',()=>{
 for(const m of Object.values(MODULES)){
  const entries=[m.spawn,...Object.values(MODULES).flatMap(n=>n.portals.filter(p=>p.destination===m.id).map(p=>p.arrival))];
  for(const entry of entries){
   const grid=.25,start=[Math.round(entry.x/grid),Math.round(entry.z/grid)],queue=[start],seen=new Set([start.join(',')]),hit=new Set();
   while(queue.length){const [x,z]=queue.shift();const a=x*grid,b=z*grid;
    for(const s of [...m.stations,...m.portals])if(Math.hypot(a-s.x,b-s.z)<=s.reach)hit.add(s.id);
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){const nx=x+dx,nz=z+dz,k=[nx,nz].join(',');
      if(!seen.has(k)&&moduleLegal(m,nx*grid,nz*grid)){seen.add(k);queue.push([nx,nz]);}}
   }
   for(const s of [...m.stations,...m.portals])assert.ok(hit.has(s.id),m.id+' '+s.id);
  }
 }
});
test('engineering floor bounds and equipment block movement without affecting other rooms',()=>{
 const m=MODULES.engineering;assert.equal(moduleLegal(m,0,-2.4),false);
 assert.equal(moduleLegal(m,8,0),false);assert.equal(moduleLegal(m,0,4),true);
 let p={x:0,z:0};for(let i=0;i<100;i++)p=moduleMove(m,p,{x:0,z:-1},.075);
 assert.ok(p.z>-.6);assert.ok(moduleLegal(m,p.x,p.z));
});

test('regression: previous Promenade return coordinate reentered local hatch approach; actual return is safely outside every destination portal',()=>{
 const origin=MODULES.promenade,portal=origin.portals.find(p=>p.id==='promenade-loop'),destination=MODULES['resource-loop'],back=destination.portals.find(p=>p.id==='loop-promenade');
 const earlier={x:-11.1,z:8.4},actual=portal.arrival,dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
 assert.ok(moduleLegal(destination,earlier.x,earlier.z)&&dist(earlier,back)<back.reach,'positive reproduced old unwanted return activation');
 const transfer=traversePortal(origin,{x:portal.x,z:portal.z},portal.id);assert.deepEqual(transfer.pos,actual);
 assert.ok(moduleLegal(destination,actual.x,actual.z));assert.ok(destination.portals.every(p=>dist(actual,p)>p.reach));
});
