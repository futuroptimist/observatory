import test from 'node:test';
import assert from 'node:assert/strict';
import {makeTouchLook,pinchZoom,MIN_ZOOM,MAX_ZOOM} from '../src/controls.js';
test('pinch out zooms in, pinch in zooms out and bounds are enforced',()=>{
 assert.equal(pinchZoom(10,100,200),MIN_ZOOM);
 assert.equal(pinchZoom(10,100,50),MAX_ZOOM);
 assert.equal(pinchZoom(10,100,125),8);
 assert.equal(pinchZoom(10,10,0),10);
});
test('second finger starts a pinch without orbit; removing it resumes relative drag',()=>{
 const g=makeTouchLook();g.add(1,10,10);
 assert.deepEqual(g.move(1,20,22,10),{dx:10,dy:12,zoom:10});
 g.add(2,120,22);
 assert.deepEqual(g.move(2,145,22,10),{dx:0,dy:0,zoom:8});
 g.remove(2);
 assert.deepEqual(g.move(1,21,25,8),{dx:1,dy:3,zoom:8});
});
test('cancel clears only the removed pointer; joystick and extras cannot alter camera',()=>{
 const g=makeTouchLook();g.add(1,0,0);g.add(2,100,0);g.add(3,200,0);
 for(const id of [3,77])assert.deepEqual(g.move(id,900,900,10),{dx:0,dy:0,zoom:10});
 g.remove(1);assert.equal(g.size,1);
 assert.deepEqual(g.move(2,102,4,10),{dx:2,dy:4,zoom:10});
 g.clear();assert.equal(g.size,0);assert.deepEqual(g.move(2,200,200,10),{dx:0,dy:0,zoom:10});
});
import {loadTouchY,saveTouchY,touchPitchDelta} from '../src/controls.js';
test('touch-only vertical preference defaults normally and persists across independent reads',()=>{
 const map=new Map(),get=()=>({getItem:k=>map.get(k),setItem:(k,v)=>map.set(k,v)});
 assert.equal(loadTouchY(get),false);assert.ok(Math.abs(touchPitchDelta(10,false)+.037)<1e-9);
 assert.equal(saveTouchY(get,true),true);assert.equal(loadTouchY(get),true);
 assert.ok(Math.abs(touchPitchDelta(10,true)-.037)<1e-9);assert.ok(Math.abs(touchPitchDelta(-10,true)+.037)<1e-9);
 saveTouchY(get,false);assert.equal(loadTouchY(get),false);
});
test('denied/unavailable storage cannot interrupt controls',()=>{
 const denied=()=>{throw Error('denied')};
 assert.equal(loadTouchY(denied),false);assert.equal(saveTouchY(denied,true),false);
 const invalid=()=>({getItem:()=> 'maybe'});assert.equal(loadTouchY(invalid),false);
});
