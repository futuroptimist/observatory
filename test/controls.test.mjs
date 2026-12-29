import test from 'node:test';
import assert from 'node:assert/strict';
import {DEAD_ZONE,ROOM_RADIUS,SPAWN,STATIONS,normalized,stick,readGamepad,edgePressed,keyboardMove,
  chooseMove,worldMove,legal,stepPosition,nearestStation,chooseGamepad,nextCamera,shiftZoomDirection,zoomStep,MIN_ZOOM,MAX_ZOOM} from '../src/controls.js';
const near=(a,b,eps=1e-6)=>assert.ok(Math.abs(a-b)<eps,`${a} != ${b}`);
test('keyboard diagonal normalized, opposing keys cancel',()=>{
  const v=keyboardMove(new Set(['KeyW','KeyD']));near(Math.hypot(v.x,v.y),1);
  assert.deepEqual(keyboardMove(new Set(['KeyW','KeyS','KeyD','KeyA'])),{x:0,y:0});
  assert.deepEqual(keyboardMove(new Set(['KeyW'])),{x:0,y:1});
});
test('touch same normalization; overshoot bounded; invalid values sanitized',()=>{
  near(Math.hypot(normalized(4,4).x,normalized(4,4).y),1);
  assert.deepEqual(normalized(NaN,undefined),{x:0,y:0});
});
test('gamepad deadzones and independent axes',()=>{
  assert.deepEqual(stick(DEAD_ZONE/2,DEAD_ZONE/2),{x:0,y:0});
  const p=readGamepad({connected:true,axes:[.9,-.5,-.9,.25],buttons:[{pressed:true},{value:0}]});
  assert.ok(p.move.x>0&&p.move.y>0&&p.look.x<0&&p.look.y>0);
  assert.equal(p.act,true); assert.equal(p.reset,false);
});
test('controller removal zeroes inputs and stale index selects available pad',()=>{
  const p=readGamepad({connected:false,axes:[1,-1,1,1],buttons:[{pressed:true}]});
  assert.deepEqual(p.move,{x:0,y:0});assert.deepEqual(p.look,{x:0,y:0});assert.equal(p.act,false);
  const pads=[null,{connected:true,index:1,mapping:''},{connected:true,index:2,mapping:'standard'}];
  assert.equal(chooseGamepad(pads,7).index,2);assert.equal(chooseGamepad(pads,1).index,1);assert.equal(chooseGamepad([],1),null);
});
test('button action only on rising edge, not every animation frame',()=>{
  assert.equal(edgePressed(true,false),true);assert.equal(edgePressed(true,true),false);assert.equal(edgePressed(false,true),false);
});
test('movement modes independent, keyboard and touch win over pad drift',()=>{
  const zero={x:0,y:0},pad={x:.7,y:0},touch={x:0,y:.5},key={x:-1,y:0};
  assert.equal(chooseMove(zero,zero,pad).source,'gamepad');
  assert.equal(chooseMove(zero,touch,pad).source,'touch');
  assert.equal(chooseMove(key,touch,pad).source,'keyboard');
  assert.equal(chooseMove(zero,zero,zero).source,null);
});
test('camera-relative movement at cardinal headings',()=>{
  const m=worldMove({x:0,y:1},0);near(m.x,0);near(m.z,-1);
  const n=worldMove({x:0,y:1},Math.PI/2);near(n.x,1);near(n.z,0);
  const r=worldMove({x:1,y:0},Math.PI/2);near(r.x,0);near(r.z,1);
});
test('movement bounds, frame clamp, and obstacle collision',()=>{
  let p={...SPAWN};
  for(let i=0;i<200;i++)p=stepPosition(p,{x:0,z:1},.075);
  assert.ok(Math.hypot(p.x,p.z)<=ROOM_RADIUS);
  assert.equal(legal(-.65,-5.55),false);assert.equal(legal(5.8,-1),false);assert.equal(legal(0,0),true);
  p={x:-.65,z:-2};
  for(let i=0;i<80;i++)p=stepPosition(p,{x:0,z:-1},.05);
  assert.ok(p.z>=-5.55+1.7+.49);
  const q=stepPosition({x:0,z:0},{x:1,z:0},100);
  assert.ok(q.x<=.075*3.5+1e-6);
});
test('all stations are reachable in actual deck collision grid',()=>{
  // BFS on a 0.2m grid, collision against same world bounds as browser.
  const spacing=.2, start=[Math.round(SPAWN.x/spacing),Math.round(SPAWN.z/spacing)],todo=[start],seen=new Set([start.join(',')]),found=new Set();
  for(let i=0;i<todo.length;i++){
    const [gx,gz]=todo[i],x=gx*spacing,z=gz*spacing;
    for(const s of STATIONS)if(Math.hypot(x-s.x,z-s.z)<=s.reach)found.add(s.id);
    for(const [dx,dz] of [[1,0],[-1,0],[0,1],[0,-1]]){
      const nx=gx+dx,nz=gz+dz,key=[nx,nz].join(',');
      if(!seen.has(key)&&legal(nx*spacing,nz*spacing)){seen.add(key);todo.push([nx,nz]);}
    }
  }
  assert.deepEqual([...found].sort(),STATIONS.map(s=>s.id).sort());
});
test('nearest station returns no interaction far away and exact station when nearby',()=>{
  assert.equal(nearestStation({x:0,z:0}),null);
  for(const s of STATIONS)assert.equal(nearestStation({x:s.x,z:s.z})?.id,s.id);
});
test('camera pitch clamped; huge yaw remains normalized',()=>{
  assert.equal(nextCamera(0,1,10,100).pitch,1.05);
  assert.equal(nextCamera(0,.4,-30,-100).pitch,.32);
  assert.ok(Math.abs(nextCamera(3,1,1000,0).yaw)<=Math.PI);
});

test('Shift+physical plus/minus zoom uses exact wheel steps, bounds, and ignores browser modifiers/IME',()=>{
 const plus={shiftKey:true,code:'Equal'},minus={shiftKey:true,code:'Minus'};
 assert.equal(shiftZoomDirection(plus),-1);assert.equal(shiftZoomDirection(minus),1);
 assert.equal(shiftZoomDirection({shiftKey:true,code:'NumpadAdd'}),-1);assert.equal(shiftZoomDirection({shiftKey:true,code:'NumpadSubtract'}),1);
 for(const key of ['ctrlKey','metaKey','altKey','isComposing'])assert.equal(shiftZoomDirection({...plus,[key]:true}),0);
 assert.equal(shiftZoomDirection({code:'Equal'}),0);assert.equal(shiftZoomDirection({shiftKey:true,code:'KeyW'}),0);
 near(zoomStep(10.7,shiftZoomDirection(plus)),10);near(zoomStep(10.7,shiftZoomDirection(minus)),11.4);
 assert.equal(zoomStep(MIN_ZOOM,-1),MIN_ZOOM);assert.equal(zoomStep(MAX_ZOOM,1),MAX_ZOOM);
 near(zoomStep(.6,-1,.25,1,1.12),.6/1.12);near(zoomStep(.6,1,.25,1,1.12),.672);
 assert.equal(zoomStep(.25,-1,.25,1,1.12),.25);assert.equal(zoomStep(1,1,.25,1,1.12),1);
});

import {keyboardLook,gameKeyAllowed} from '../src/controls.js';
test('WASD movement and arrow camera are independent; aliases and opposite keys only count once',()=>{
 const simultaneous=new Set(['KeyW','ArrowLeft','ArrowUp']);assert.deepEqual(keyboardMove(simultaneous),{x:0,y:1});assert.deepEqual(keyboardLook(simultaneous),{x:1,y:1});assert.deepEqual(keyboardLook(simultaneous,true),{x:-1,y:1});
 assert.deepEqual(keyboardMove(new Set(['ArrowUp','ArrowRight'])),{x:0,y:0});assert.deepEqual(keyboardLook(new Set(['KeyW','KeyD'])),{x:0,y:0});
 assert.deepEqual(keyboardLook(new Set(['ArrowLeft','KeyQ','ArrowUp','PageUp'])),{x:1,y:1});assert.deepEqual(keyboardLook(new Set(['ArrowLeft','KeyE','ArrowUp','PageDown'])),{x:0,y:0});
});
test('camera keyboard routing leaves native modified chords, editable targets and modal UI untouched',()=>{
 const normal={code:'ArrowLeft',target:{closest:()=>null}};assert.equal(gameKeyAllowed(normal),true);for(const prop of ['metaKey','ctrlKey','altKey','isComposing'])assert.equal(gameKeyAllowed({...normal,[prop]:true}),false);
 assert.equal(gameKeyAllowed({...normal,target:{closest:()=>({})}}),false);assert.equal(gameKeyAllowed(normal,true),false);assert.equal(gameKeyAllowed({...normal,shiftKey:true}),true);
});
