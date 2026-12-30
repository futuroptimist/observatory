import test from 'node:test';
import assert from 'node:assert/strict';
import {assertInitialPair,assertScreenshotBracket,assertContinuousBracket,assertActionPoint,assertLiveHitReceipt,assertActionReceipt,assertOrbitSetupChanges,assertSetupState,assertMidPair,assertInput,assertInputTiming,assertInputTimingPair,assertFlightTrace,assertArtifact} from '../scripts/skylight-capture-contract.mjs';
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

test('surface screenshot requires bounded continuous observation, not equal endpoints hiding transient drift',()=>{
 const a=pose(),b=pose({time:800}),frames=[pose({time:200}),pose({time:400}),pose({time:600})],options={kind:'stable'};
 assert.equal(assertContinuousBracket(a,b,frames,options).maxSampleGapMs,200);
 assert.throws(()=>assertContinuousBracket(a,b,[],options),/sample gap/);
 assert.throws(()=>assertContinuousBracket(a,b,[frames[0],{...frames[1],position:[0,8,12]},frames[2]],options),/position mismatch/);
 assert.throws(()=>assertContinuousBracket(a,b,[frames[0],{...frames[1],transitioning:true},frames[2]],options));
 assert.throws(()=>assertContinuousBracket(a,b,[frames[1],frames[0],frames[2]],options),/sample gap/);
 assert.throws(()=>assertContinuousBracket(a,pose({time:1600}),Array.from({length:7},(_,i)=>pose({time:(i+1)*200})),options),/bracket too broad/);
 const target=pose({quaternion:q(2),skylight:true}),mid=(t,angle)=>pose({time:t,quaternion:q(angle),transitioning:true,skylight:true});
 const m={kind:'mid',start:a,target};assertContinuousBracket(mid(100,.9),mid(300,1.1),[mid(200,1)],m);
 assert.throws(()=>assertContinuousBracket(mid(100,.9),mid(300,1.1),[mid(200,.1)],m),/phase outside/);
});
test('actual input must prove event-time live target, not proxy transport age',()=>{
 const viewport={width:390,height:844},id='skylight-button',mode={id,skylight:false,transitioning:false};
 const p={id,hitId:id,enabled:true,visible:true,x:40,y:70,time:100,skyAngle:0,skylight:false,transitioning:false};
 const event={id,trusted:true,time:200,x:40,y:70,live:{...p,time:201,eventHitId:id},pose:pose({time:202})};
 assertActionPoint(p,id,viewport);assert.equal(assertActionReceipt(p,event,mode,viewport),100);
 // Actual baseline showed 892.6ms transport with an in-phase native click;
 // do not reject that delay solely if live input correctness is proven.
 const delayed={...event,time:992.6,live:{...event.live,time:993},pose:pose({time:994,skyAngle:-.079})};
 assert.equal(assertActionReceipt(p,delayed,mode,viewport),892.6);
 for(const change of [{hitId:'overlay'},{enabled:false},{visible:false},{x:390},{time:NaN}])assert.throws(()=>assertActionPoint({...p,...change},id,viewport));
 for(const change of [{time:90},{x:50},{id:'other'},{trusted:false},{live:null},{pose:pose({time:199})}])assert.throws(()=>assertActionReceipt(p,{...event,...change},mode,viewport));
 for(const change of [{eventHitId:'overlay'},{hitId:'other'},{enabled:false},{visible:false},{x:50},{time:199},{skylight:true},{transitioning:true}])assert.throws(()=>assertActionReceipt(p,{...event,live:{...event.live,...change}},mode,viewport));
 assert.throws(()=>assertActionReceipt({...p,transitioning:true},event,mode,viewport));
 // Setup uses the same native coordinate/trust proof while the orbit is
 // still moving; actual menu/check/rate state is independently read in browser.
 assert.equal(assertLiveHitReceipt(p,{...event,pose:pose({time:202,orbitRate:1,orbitTime:55})},id,viewport),100);
 assert.throws(()=>assertLiveHitReceipt(p,{...event,live:{...event.live,eventHitId:'other'}},id,viewport));
 // No relaxation to motion timing when delivery is slow.
 assert.throws(()=>assertInputTiming({time:100},{time:1300}));
});

test('setup state needs actual trusted orbit selection and independent final menu/checkbox/epoch readback',()=>{
 const change={id:'orbit-rate',trusted:true,time:110,value:'0'};
 assertOrbitSetupChanges([change],100);
 for(const changes of [[],[{...change,trusted:false}],[{...change,time:90}],[{...change,value:'1'}],[{...change,id:'unrelated'}]])assert.throws(()=>assertOrbitSetupChanges(changes,100));
 const state={menuOpen:false,orbitChecked:true,rate:'0',orbitRate:0,orbitTime:0};
 assertSetupState(state,false);assertSetupState({...state,orbitChecked:false},true);
 for(const change of [{menuOpen:true},{orbitChecked:false},{rate:'1'},{orbitRate:1},{orbitTime:1}])assert.throws(()=>assertSetupState({...state,...change},false));
});
