import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {MODULES} from './fixtures/v32-illustrative/station-modules.js';
import {travelRoute} from './fixtures/v32-illustrative/travel-cinematics.js';
import {travelTimeline,passengerTimelineSample,transitWidening} from './fixtures/v32-illustrative/travel-sequence.js';
import {clearanceCurve,sampleClearance,flightPose,cameraPose,canonicalArrivalCamera} from './fixtures/v32-illustrative/travel-camera.js';
const directed=Object.values(MODULES).flatMap(m=>m.portals.map(p=>travelRoute(m,p)));
test('all 30 directions use one bounded continuous approach/board/transit/exit/arrival timeline',()=>{
 assert.equal(directed.length,30);
 for(const route of directed){
  const t=travelTimeline(route);assert.ok(t.duration<12000);
  assert.deepEqual(t.stages.map(s=>s.name),['approach','board','transit','exit','arrive']);
  let prev=0,seen=new Set();for(let i=0;i<=t.duration;i+=5){
   const s=passengerTimelineSample(route,i);seen.add(s.stage);
   assert.ok(s.progress>=0&&s.progress<=1&&s.phase>=0&&s.phase<=1);assert.equal('fade' in s,false);
   assert.ok(s.exteriorElapsed>=prev);prev=s.exteriorElapsed;
   if(s.stage==='approach'||s.stage==='board')assert.equal(s.exteriorElapsed,0);
   if(s.stage==='exit'||s.stage==='arrive')assert.equal(s.exteriorElapsed,route.duration);
  }
  assert.equal(seen.size,5);
  assert.equal(passengerTimelineSample(route,0).exteriorElapsed,0);
  assert.equal(passengerTimelineSample(route,t.duration).exteriorElapsed,route.duration);
  assert.equal(passengerTimelineSample(route,t.duration+1000).complete,true);
 }
});
test('continuous excursion reaches two exterior wide framings, returns to the same cabin close-up without jumps',()=>{
 for(const [t,w] of [[0,0],[.14,1],[.32,0],[.5,0],[.68,0],[.86,1],[1,0]])assert.equal(transitWidening(t),w);
 for(let t=.002;t<1;t+=.002){assert.ok(Math.abs(transitWidening(t)-transitWidening(t-.002))<.05)}
});
test('rounded clearance path moves laterally high above domes and uses synchronized exact camera endpoints',()=>{
 const a=cameraPose([0,2.7,4],[0,1,0],54,1.6),b=cameraPose([40,3,30],[44,2,25],44,1.6);
 const c=clearanceCurve(a.position,b.position,16);
 assert.deepEqual(sampleClearance(c,0),a.position);assert.deepEqual(sampleClearance(c,1),b.position);
 for(let i=0;i<=1000;i++){
  const p=sampleClearance(c,i/1000);
  if(Math.hypot(p[0]-a.position[0],p[2]-a.position[2])>3&&Math.hypot(p[0]-b.position[0],p[2]-b.position[2])>3)assert.ok(p[1]>=16,'clearance '+p);
 }
 assert.deepEqual(flightPose(a,b,c,0).position,a.position);assert.deepEqual(flightPose(a,b,c,1).position,b.position);
 assert.equal(flightPose(a,b,c,0).fov,54);assert.equal(flightPose(a,b,c,1).fov,44);
 const arrive=canonicalArrivalCamera({x:1.1,z:2.2},-5,.462,[9,0,8]);
 assert.ok(arrive.position.every(Number.isFinite));assert.equal(arrive.fov,72);
});

test('the actual travel dialog has no black fade overlay and the renderer uses one continuous scene camera',()=>{const html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8'),app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8');assert.doesNotMatch(html,/travel-fade/);assert.doesNotMatch(app,/travel-fade|s\.fade/);assert.match(app,/makePhysicalPassengerSequence\(\{route,source:currentModule/);assert.match(app,/renderer\.render\(cutScene,cutCamera\)/);assert.doesNotMatch(app,/crabTemplate|avatar\.clone/);});
