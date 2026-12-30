import test from 'node:test';
import assert from 'node:assert/strict';
import {assertInitialPair,assertScreenshotBracket,assertMidPair,assertInput,assertInputTiming,assertInputTimingPair,assertFlightTrace,assertArtifact} from '../scripts/skylight-capture-contract.mjs';
const q=t=>[0,Math.sin(t/2),0,Math.cos(t/2)];
const pose=(over={})=>({time:0,position:[0,7,12],quaternion:q(0),actor:[0,4.7],fov:54,skyAngle:0,orbitTime:0,orbitRate:0,module:'observatory',visited:0,shadow:'off',shadowEffective:false,canvas:{width:1280,height:800,cssWidth:1280,cssHeight:800},drawCalls:1,triangles:2,season:'newyear',seasonPreview:true,skylight:false,transitioning:false,...over});
test('matched initial camera, view state, epoch, synthetic season and spin required',()=>{
 assertInitialPair(pose(),pose({time:5,skyAngle:.12}));
 for(const change of [{position:[0,7.2,12]},{quaternion:q(.05)},{fov:55},{skyAngle:.4},{orbitRate:1},{season:'normal'},{shadow:'medium'},{visited:1},{transitioning:true},{canvas:{width:832,height:520,cssWidth:1280,cssHeight:800}}])assert.throws(()=>assertInitialPair(pose(),pose(change)));
});
test('actual screenshot brackets distinguish stable and comparable angular phase, reject broad/unstable/mismatched pairs',()=>{
 assertScreenshotBracket(pose(),pose({time:30}),{kind:'stable'});
 assert.throws(()=>assertScreenshotBracket(pose(),pose({time:40,position:[0,8,12]}),{kind:'stable'}));
 const start=pose(),target=pose({quaternion:q(2),skylight:true}),mid=(t,angle)=>pose({time:t,quaternion:q(angle),transitioning:true,skylight:true});
 const a=assertScreenshotBracket(mid(500,.9),mid(600,1.1),{kind:'mid',start,target});
 const b=assertScreenshotBracket(mid(800,.96),mid(900,1.12),{kind:'mid',start,target});assertMidPair(a,b);
 assert.throws(()=>assertScreenshotBracket(mid(500,.1),mid(600,.3),{kind:'mid',start,target}));
 assert.throws(()=>assertScreenshotBracket(mid(500,.9),mid(1300,1.1),{kind:'mid',start,target}));
 assert.throws(()=>assertMidPair(a,{kind:'mid',phase:[.69,.70]}));
});
test('scenario input is real trusted browser event at expected mode and preregistered timing',()=>{
 const a={id:'skylight-button',trusted:true,time:100,pose:pose()},b={id:'scope-zoom',trusted:true,time:920,pose:pose({skylight:true,transitioning:true})};
 assertInput(a,{id:'skylight-button',skylight:false,transitioning:false});assertInput(b,{id:'scope-zoom',skylight:true,transitioning:true});
 assert.equal(assertInputTiming(a,b),820);assertInputTimingPair(820,900);
 assert.throws(()=>assertInput({...a,trusted:false},{id:'skylight-button',skylight:false,transitioning:false}));
 assert.throws(()=>assertInputTiming(a,{...b,time:1300}));assert.throws(()=>assertInputTimingPair(660,930));
});
test('trace must include actual in-flight state and independently reached endpoint; absent, corrupt, skipped or backwards samples fail',()=>{
 const start=pose(),end=pose({time:1000,skylight:true,position:[.42,1.45,.55],quaternion:q(1)});
 const frames=[start,...Array.from({length:12},(_,i)=>pose({time:(i+1)*50,skylight:true,transitioning:true,quaternion:q(i/12)})),end];
 assert.equal(assertFlightTrace(frames,{start,end,mode:true}).activeSamples,12);
 assert.throws(()=>assertFlightTrace([start,end],{start,end,mode:true}));
 assert.throws(()=>assertFlightTrace(frames.map((x,i)=>i===4?{...x,time:-1}:x),{start,end,mode:true}));
 assert.throws(()=>assertFlightTrace(frames.map(x=>({...x,transitioning:false})),{start,end,mode:true}));
 assert.throws(()=>assertFlightTrace(frames.map(x=>({...x,drawCalls:0,triangles:0})),{start,end,mode:true}));
 assert.throws(()=>assertFlightTrace(frames,{start,end:pose({time:1000,skylight:true}),mode:true}));
});
test('artifact names, exact screenshot dimensions, sizes and hashes bounded; not a fake screenshot generator',()=>{
 const viewport={width:390,height:844},m={bytes:20000,sha256:'a'.repeat(64),width:390,height:844};
 assertArtifact('candidate-portrait/start.png',m,viewport);assertArtifact('baseline-portrait/flight.webm',m,viewport);
 assert.throws(()=>assertArtifact('../private.png',m,viewport));assert.throws(()=>assertArtifact('candidate-portrait/start.png',{...m,width:1280},viewport));
 assert.throws(()=>assertArtifact('candidate-portrait/start.png',{...m,sha256:'fake'},viewport));assert.throws(()=>assertArtifact('candidate-portrait/flight.webm',{...m,bytes:100*1024*1024},viewport));
});
