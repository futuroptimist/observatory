// Regression: sparse presentation frames cannot skip a physical passenger stage.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {timeline,timelineSample,PASSENGER_FRAME_ADVANCE_MS as MAX_FRAME_ADVANCE_MS,startPassengerPlayback as startPlayback,rebasePassengerPlayback as rebasePlayback,advancePassengerPlayback as stepPlayback,samplePassengerPlayback} from '../src/physical-passenger-sequence.js';
import {POD_TIMING,podStage} from '../src/physical-transit-cabin.js';
import {MODULES} from '../src/station-modules.js';
import {localHatch,physicalWalkPath,pathLength} from '../src/physical-hatch.js';
import {physicalRoute} from '../src/station-physical-layout.js';
const names=['approach','walk-in','grasp','secure','travel','dock','release','walk-out','settle'];
function actualLine(source,portal){
 const route=physicalRoute(source.id,portal.id),target=MODULES[route.target],targetPortal=target.portals.find(p=>p.id===route.targetPortalId),approach=localHatch(portal).approach,arrival=physicalWalkPath(target,localHatch(targetPortal).approach,route.arrival);
 assert.ok(arrival,route.key);return {route,line:timeline(route.length,pathLength([approach,approach]),pathLength(arrival))};
}
const source=MODULES.observatory,portal=source.portals.find(p=>p.destination==='habitat'),{route,line}=actualLine(source,portal);
test('legacy caller elapsed-time sample can skip the entire actual walk-in phase on a long frame',()=>{
 const entry=line.stages.find(s=>s.stage==='walk-in'),before=entry.start-50,after=entry.end+20;
 const old=[timelineSample(line,before),timelineSample(line,after)];
 assert.equal(entry.end-entry.start,POD_TIMING.entry*1000);assert.deepEqual(old.map(s=>s.stage),['approach','grasp']);
 // The 'approach' seam uses the actual walk-in start pose; grasp starts at
 // its actual end pose; skipping interior phases can omit the whole crossing.
 const start=podStage('walk-in',0,route).position,end=podStage('walk-in',1,route).position;
 assert.deepEqual(end,podStage('grasp',0,route).position);
 const missingMetres=Math.hypot(...start.map((x,i)=>x-end[i]));assert.ok(Math.abs(missingMetres-2.02)<1e-9);
 console.log('LEGACY_WALK_IN_SKIP',JSON.stringify({actualRoute:route.key,routeLength:route.length,entryStartMs:entry.start,entryEndMs:entry.end,syntheticGapMs:after-before,observedStages:old.map(s=>s.stage),actualCrossingMetres:missingMetres,elapsedSampleBefore:before,elapsedSampleAfter:after}));
});
test('bounded visible playback preserves smooth ordered samples on all 18 actual route timelines despite long/stalled frames',()=>{
 let count=0,minEntrySamples=Infinity,minStageSamples=Infinity,maxEntryStep=0,maxGlobalStep=0;
 const pattern=[16.6667,2040,5000,20,0,1900,1000,32,80,2500,250,16.6667,83.3];
 for(const source of Object.values(MODULES))for(const portal of source.portals){
  const {route,line}=actualLine(source,portal);assert.equal(line.stages.length,9);assert.ok(Math.min(...line.stages.map(s=>s.end-s.start))>=4*MAX_FRAME_ADVANCE_MS-1e-9);
  let playback=startPlayback(10000),now=10000,seen=[],samples=new Map(),previousEntry=null,previous=0,iter=0;
  while(playback.elapsed<line.duration){
   now+=pattern[iter%pattern.length];playback=stepPlayback(playback,now,line.duration);assert.ok(iter++<10000,'finite bounded completion');
   const s=timelineSample(line,playback.elapsed),delta=playback.elapsed-previous;assert.ok(delta>=0&&delta<=MAX_FRAME_ADVANCE_MS+1e-9);maxGlobalStep=Math.max(maxGlobalStep,delta);previous=playback.elapsed;
   if(seen.at(-1)!==s.stage)seen.push(s.stage);
   samples.set(s.stage,(samples.get(s.stage)??0)+1);
   if(s.stage==='walk-in'){
    const z=podStage('walk-in',s.phase,route).position[2];if(previousEntry!==null){assert.ok(z<=previousEntry+1e-9);maxEntryStep=Math.max(maxEntryStep,previousEntry-z);}previousEntry=z;
   }
  }
  assert.deepEqual(seen,names);assert.equal(timelineSample(line,playback.elapsed).complete,true);assert.equal(playback.elapsed,line.duration);minEntrySamples=Math.min(minEntrySamples,samples.get('walk-in'));minStageSamples=Math.min(minStageSamples,...samples.values());count++;
 }
 assert.equal(count,18);assert.ok(minEntrySamples>=Math.floor(1900/MAX_FRAME_ADVANCE_MS));assert.ok(minStageSamples>=4);console.log('BOUNDED_PLAYBACK_PROOF',JSON.stringify({routes:count,capMs:MAX_FRAME_ADVANCE_MS,minEntrySamples,minStageSamples,maxGlobalStep,maxEntryStepMetres:maxEntryStep}));
});
test('worst repeated long-frame cadence still visits at least four rendered samples per shortest stage',()=>{
 let playback=startPlayback(0),now=0,counts=new Map(),seen=[];
 while(playback.elapsed<line.duration){now+=2000;playback=stepPlayback(playback,now,line.duration);const s=timelineSample(line,playback.elapsed);counts.set(s.stage,(counts.get(s.stage)??0)+1);if(seen.at(-1)!==s.stage)seen.push(s.stage);}
 assert.deepEqual(seen,names);assert.ok(Math.min(...counts.values())>=4);assert.ok(counts.get('walk-in')>=10);
 console.log('CONSTANT_LONG_FRAME_PROOF',JSON.stringify({inputGapMs:2000,renderedCounts:Object.fromEntries(counts),durationMs:line.duration,elapsedWallMs:now}));
});
test('normal cadence identical to elapsed clock, long gaps cannot accrue catch-up debt, visibility rebases and invalid/reversed timestamps never rewind',()=>{
 let state=startPlayback(100),now=100;for(let i=0;i<100;i++){now+=1000/60;state=stepPlayback(state,now,line.duration);assert.ok(Math.abs(state.elapsed-(now-100))<1e-8);}
 const before=state.elapsed;state=stepPlayback(state,now+30000,line.duration);assert.equal(state.elapsed-before,175);now+=30000;const after=state.elapsed;state=stepPlayback(state,now+17,line.duration);assert.equal(state.elapsed-after,17);now+=17;
 // Hidden playback is paused even if RAF runs; a visibility resume rebases
 // the clock if there were no RAF callbacks while hidden.
 const pause=state.elapsed;state=stepPlayback(state,now+1000,line.duration,false);assert.equal(state.elapsed,pause);
 state=rebasePlayback(state,now+60000);state=stepPlayback(state,now+60017,line.duration);assert.equal(state.elapsed-pause,17);
 const same=state;assert.deepEqual(stepPlayback(state,NaN,line.duration),same);assert.deepEqual(stepPlayback(state,state.lastNow-100,line.duration),same);
 assert.equal(timelineSample(line,state.elapsed).complete,false);
});

import {readFile} from 'node:fs/promises';
import {travelDecision} from '../src/travel-cinematics.js';
test('actual passenger sampler receives only bounded elapsed samples and hidden state preserves exact pose',()=>{
 const sampled=[],display={duration:line.duration,sample(elapsed,aspect){sampled.push([elapsed,aspect]);return timelineSample(line,elapsed);}};
 let state=startPlayback(100);const first=samplePassengerPlayback(display,state,2100,1.6,true);assert.equal(first.playback.elapsed,175);assert.equal(first.sample.stage,'approach');state=first.playback;
 const hidden=samplePassengerPlayback(display,state,12100,1.6,false);assert.deepEqual(hidden.sample,first.sample);state=rebasePlayback(hidden.playback,50100);
 const resumed=samplePassengerPlayback(display,state,50117,.462,true);assert.equal(resumed.playback.elapsed,192);assert.deepEqual(sampled,[[175,1.6],[175,1.6],[192,.462]]);
 assert.throws(()=>advanceInvalid(display,state),/Invalid passenger playback/);
 function advanceInvalid(display,state){samplePassengerPlayback({...display,duration:0},state,50118,1.6,true);}
});
test('actual app connects monotonic playhead to passenger rendering and preserves explicit instant/skip, exact arrival',async()=>{
 const source=await readFile(new URL('../src/app.js',import.meta.url),'utf8');
 assert.match(source,/travelCinematic=\{transfer,route,display,playback:startPassengerPlayback\(performance\.now\(\)\),stage:null\}/);
 assert.match(source,/if\(travelCinematic\)travelCinematic\.playback=rebasePassengerPlayback\(travelCinematic\.playback,now\)/);
 const render=source.slice(source.indexOf('function renderTravel(now)'),source.indexOf("$('travel-skip').addEventListener"));
 assert.match(render,/if\(reducedMotion\.matches\)\{finishTravel\(\);renderWorld\(\);return;\}/);
 assert.match(render,/samplePassengerPlayback\(travel\.display,travel\.playback,now,camera\.aspect,!document\.hidden\)/);
 assert.match(render,/travel\.playback=next\.playback;const s=next\.sample/);
 assert.doesNotMatch(render,/now-travel\.start/);assert.match(render,/if\(s\.complete\)\{finishTravel\(\);renderWorld\(\);return;\}/);
 assert.match(source,/\$\('travel-skip'\)\.addEventListener\('click',finishTravel\)/);
 assert.match(source,/if\(travelCinematic\)\{e\.preventDefault\(\);if\(!e\.repeat\)finishTravel\(\);return;\}/);
 assert.match(source,/if\(actionEdge\|\|resetEdge\)\{setMode\('gamepad'\);finishTravel\(\);\}/);
 assert.equal(travelDecision(true,true),'instant');assert.equal(travelDecision(false,false),'instant');assert.equal(travelDecision(true,false),'cinematic');
 assert.match(source,/if\(travelDecision\(travelEnabled,reducedMotion\.matches\)==='instant'\)\{arrive\(transfer\);return;\}/);
 const finish=source.slice(source.indexOf('function finishTravel()'),source.indexOf('function abortTravel()'));
 assert.match(finish,/travelCinematic=null/);assert.match(finish,/display\.dispose\(\)/);assert.match(finish,/arrive\(transfer\)/);
});
