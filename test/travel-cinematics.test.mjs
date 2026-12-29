import test from 'node:test';
import assert from 'node:assert/strict';
import {MODULES,ALL_STATIONS,traversePortal} from './fixtures/v32-illustrative/station-modules.js';
import {EXTERIOR_LAYOUT,travelRoute,uniqueExteriorRoutes,hullSize,travelSample,travelDecision,loadTravelPreference,saveTravelPreference,TRAVEL_PREF} from './fixtures/v32-illustrative/travel-cinematics.js';
import {makeTravelScene} from './fixtures/v32-illustrative/travel-scene.js';
const directed=Object.values(MODULES).flatMap(m=>m.portals.map(p=>[m,p]));
const close=(a,b)=>assert.ok(a.every((n,i)=>Math.abs(n-b[i])<1e-8),a+' != '+b);
test('every directed portal produces only its canonical destination and exact reciprocal exterior path',()=>{
 assert.equal(directed.length,30);assert.equal(uniqueExteriorRoutes().length,15);assert.equal(ALL_STATIONS.length,28);
 for(const [m,p] of directed){
  const r=travelRoute(m,p),transfer=traversePortal(m,p,p.id),dest=MODULES[p.destination];
  assert.ok(r);assert.equal(r.target,transfer.module.id);assert.deepEqual(r.arrival,transfer.pos);
  assert.equal(r.tetherSeparation,400);assert.equal(r.deckDelta,dest.floorY-m.floorY);
  assert.equal(Math.abs(r.deckDelta),p.kind==='lift'?5:0);assert.equal(r.points.length,p.kind==='lift'?4:2);
  const back=travelRoute(dest,dest.portals.find(x=>x.destination===m.id));
  r.points.forEach((a,i)=>close(a,back.points.at(-i-1)));
  assert.equal(travelRoute(m,{...p}),null);
 }
});
test('illustrative exterior route tubes do not intersect unrelated pressure hulls and retain deck geometry',()=>{
 const modules=Object.values(MODULES);
 for(let i=0;i<modules.length;i++)for(let j=i+1;j<modules.length;j++){
   const a=modules[i],b=modules[j],p=EXTERIOR_LAYOUT[a.id],q=EXTERIOR_LAYOUT[b.id],sa=hullSize(a),sb=hullSize(b);
   assert.equal(p[1],a.floorY);
   assert.ok(Math.abs(p[1]-q[1])>=5||Math.abs(p[0]-q[0])>=(sa[0]+sb[0])/2||Math.abs(p[2]-q[2])>=(sa[1]+sb[1])/2,a.id+' '+b.id);
 }
 for(const r of uniqueExteriorRoutes())for(let i=1;i<r.points.length;i++){
  const a=r.points[i-1],b=r.points[i];
  for(let t=0;t<=1;t+=.005){
   const p=a.map((x,j)=>x+(b[j]-x)*t);
   for(const m of modules){
    if(m.id===r.source||m.id===r.target)continue;
    const c=EXTERIOR_LAYOUT[m.id],[w,d]=hullSize(m);
    assert.ok(Math.abs(p[1]-(c[1]+2))>=3.25||Math.abs(p[0]-c[0])>=w/2+1.25||Math.abs(p[2]-c[2])>=d/2+1.25,r.portalId+' crosses '+m.id);
   }
  }
 }
});
test('shared eased cinematic camera and route samples are finite, bounded and end at exact route endpoints in both aspects',()=>{
 for(const [m,p] of directed){
  const r=travelRoute(m,p);
  for(const aspect of [.462,1.6]){
   close(travelSample(r,0,aspect).vehicle,r.start);close(travelSample(r,r.duration,aspect).vehicle,r.end);
   let prev=null;for(let k=0;k<=120;k++){
    const s=travelSample(r,r.duration*k/120,aspect);assert.ok([...s.position,...s.aim,...s.vehicle,s.fov].every(Number.isFinite));
    assert.ok(!('fade' in s)&&s.progress>=0&&s.progress<=1);assert.equal(s.complete,k===120);
    if(prev){assert.ok(Math.hypot(...s.position.map((v,i)=>v-prev.position[i]))<5);assert.ok(Math.hypot(...s.aim.map((v,i)=>v-prev.aim[i]))<5);}
    prev=s;
   }
  }
 }
});
test('all real travel scenes have finite cameras and dispose owned GPU resources',()=>{
 for(const [m,p] of directed){
  const route=travelRoute(m,p),display=makeTravelScene(route),s=display.sample(route.duration*.5,1.15);
  assert.ok(display.scene.isScene&&display.camera.isPerspectiveCamera);assert.ok(display.camera.quaternion.toArray().every(Number.isFinite));
  close(display.camera.position.toArray(),s.position);let count=0;display.scene.traverse(o=>{if(o.isMesh)count++});assert.ok(count>20&&count<500);
  display.dispose();
 }
});
test('default on, persistent off, reduced motion always instant, storage denial safe',()=>{
 const map=new Map(),storage=()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});
 assert.equal(loadTravelPreference(storage),true);saveTravelPreference(storage,false);assert.equal(map.get(TRAVEL_PREF),'off');assert.equal(loadTravelPreference(storage),false);
 saveTravelPreference(storage,true);assert.equal(loadTravelPreference(storage),true);
 assert.equal(loadTravelPreference(()=>{throw Error('denied')}),true);saveTravelPreference(()=>{throw Error('denied')},false);
 for(const [enabled,reduced,expected] of [[true,false,'cinematic'],[true,true,'instant'],[false,false,'instant'],[false,true,'instant']])assert.equal(travelDecision(enabled,reduced),expected);
});
