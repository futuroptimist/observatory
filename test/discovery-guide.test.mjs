import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MODULES,ALL_STATIONS,moduleLegal,traversePortal,nearby} from '../src/station-modules.js';
import {clearSegment} from '../src/auto-walk.js';
import {chooseDiscovery,refreshDiscovery,discoveryText,guideRibbon} from '../src/discovery-guide.js';
import {loadVisits,saveVisits,VISIT_KEY} from '../src/discovery-visits.js';
const ledger=mods=>new Set(mods.flatMap(m=>MODULES[m].stations.map(s=>s.id)));
function checkSafe(module,start,plan){
 let prev=start;for(const p of plan.path){assert.ok(moduleLegal(module,p.x,p.z));assert.ok(clearSegment(module,prev,p));prev=p;}
 assert.equal(nearby(module,prev)?.id,plan.hopId);return prev;
}
test('fresh guide chooses reachable local undiscovered station; replan stable while moving and never records a visit',()=>{
 const m=MODULES.observatory,start=m.spawn,visited=new Set(),first=chooseDiscovery(m,start,visited);
 assert.equal(first.targetModuleId,m.id);assert.equal(first.hopId,first.targetId);assert.equal(first.status,'route');
 const arrival=checkSafe(m,start,first),near=refreshDiscovery(m,arrival,visited,first);
 assert.equal(near.status,'arrived');assert.equal(near.targetId,first.targetId);assert.match(discoveryText(near),/interact here/);
 assert.equal(visited.size,0);visited.add(first.targetId);
 const second=chooseDiscovery(m,arrival,visited);assert.notEqual(second.targetId,first.targetId);assert.equal(visited.size,1);
});
test('nine of thirteen: deterministic cross-room guide highlights actual hatch/lift, then reselects after actual transit',()=>{
 const visited=ledger(['observatory','habitat','engineering']);assert.equal(visited.size,9);
 let module=MODULES.observatory,pos=module.spawn;const first=chooseDiscovery(module,pos,visited);
 assert.deepEqual(first,chooseDiscovery(module,pos,visited));assert.equal(first.crossesModule,true);
 assert.ok(module.portals.some(p=>p.id===first.hopId));assert.match(discoveryText(first),/via /);assert.ok(!visited.has(first.targetId));
 let count=0;
 while(count++<4){
  const plan=chooseDiscovery(module,pos,visited),arrival=checkSafe(module,pos,plan);
  if(!plan.crossesModule){assert.equal(plan.hopId,plan.targetId);assert.equal(visited.size,9);break;}
  const portal=module.portals.find(p=>p.id===plan.hopId);
  const transit=traversePortal(module,arrival,portal.id);assert.ok(transit);
  module=transit.module;pos=transit.pos;
 }
 assert.ok(count<=4);assert.equal(visited.size,9);
});
test('completion counts canonical twenty-eight and blocked graphs never invent routes',()=>{
 const visited=new Set(ALL_STATIONS.map(s=>s.id));assert.equal(visited.size,28);
 assert.deepEqual(chooseDiscovery(MODULES.observatory,MODULES.observatory.spawn,visited),{status:'complete',total:28});
 const fixture={id:'blocked',bounds:{kind:'box',hx:2,hz:2},obstacles:[{kind:'box',x:0,z:0,hx:.8,hz:3}],stations:[{id:'blocked-stop',title:'Blocked stop',x:1.75,z:0,reach:.4}],portals:[]};
 assert.equal(chooseDiscovery(fixture,{x:-1.75,z:0},new Set(),{blocked:fixture}).status,'blocked');
});
test('floor ribbon follows only A* path, finite triangles at deck level and no geometry on arrival',()=>{
 const m=MODULES.engineering,pos=m.spawn,plan=chooseDiscovery(m,pos,new Set());assert.equal(plan.status,'route');
 const y=m.floorY+.105,v=guideRibbon(pos,plan.path,y);assert.equal(v.length,plan.path.length*18);
 assert.ok(v.every(Number.isFinite));for(let i=1;i<v.length;i+=3)assert.equal(v[i],y);
 assert.deepEqual(guideRibbon(pos,[],y),[]);
});
test('explicit visit persistence uses canonical validated schema, union and reload, never writes on read',()=>{
 let writes=0;const data=new Map(),storage={getItem:k=>data.get(k)??null,setItem:(k,v)=>{writes++;data.set(k,v)}},get=()=>storage;
 assert.equal(loadVisits(get,ALL_STATIONS).size,0);assert.equal(writes,0);
 const tabA=loadVisits(get,ALL_STATIONS),tabB=loadVisits(get,ALL_STATIONS);
 tabA.add('desk');tabA.add('invalid');const first=saveVisits(get,ALL_STATIONS,tabA);assert.deepEqual([...first],['desk']);
 assert.deepEqual([...loadVisits(get,ALL_STATIONS)],['desk']);assert.equal(writes,1);
 tabB.add('telescope');const union=saveVisits(get,ALL_STATIONS,tabB);assert.deepEqual(new Set(union),new Set(['desk','telescope']));assert.deepEqual(new Set(loadVisits(get,ALL_STATIONS)),new Set(['desk','telescope']));assert.equal(writes,2);
 for(const bad of ['invalid','{"version":2,"ids":["desk"]}','{"version":1,"ids":["desk","not-canon"]}','{"version":1,"ids":["desk","desk"]}','{"version":1,"ids":"desk"}']){
  data.set(VISIT_KEY,bad);assert.equal(loadVisits(get,ALL_STATIONS).size,0);
 }
 assert.equal(writes,2);
 const denied=()=>{throw Error('storage disabled')};
 assert.equal(loadVisits(denied,ALL_STATIONS).size,0);assert.deepEqual([...saveVisits(denied,ALL_STATIONS,new Set(['desk']))],['desk']);
 const readOnly=()=>({getItem:()=>JSON.stringify({version:1,ids:['telescope']}),setItem(){throw Error('read only')}});
 assert.deepEqual(new Set(saveVisits(readOnly,ALL_STATIONS,new Set(['desk']))),new Set(['desk','telescope']));
});
test('real entry point paints and highlights guidance and writes visits only after explicit visit',()=>{
 const read=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8'),app=read('app.js'),html=read('index.html');
 assert.match(html,/id="guide-toggle" aria-pressed="false"/);assert.match(html,/id="guide-status" role="status"/);
 assert.match(app,/row\.classList.toggle\('guided-next',active\)/);
 assert.match(app,/row.setAttribute\('aria-current','true'\)/);
 const start=app.indexOf('function updateGuide('),end=app.indexOf('function rebuildModuleUI',start);
 assert.doesNotMatch(app.slice(start,end),/visited\.add|saveVisits\(|traversePortal\(|\bvisit\(/);
 assert.equal((app.match(/saveVisits\(/g)||[]).length,1);
 assert.match(app,/visited\.add\(s.id\);for\(const id of saveVisits/);
 assert.match(app,/rebuildModuleUI\(\);updateGuide\(true\)/);
 assert.match(app,/showWalk\(''\);updateGuide\(true\)/);
 assert.match(app,/!approachChanged\)return/);
 assert.match(app,/fitMissionPanel\(\);showGuideRow\(\)/);
 assert.match(app,/row=missionPanel.querySelector\('\.guided-next'\)/);
});
