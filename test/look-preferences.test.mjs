import test from 'node:test';
import assert from 'node:assert/strict';
import {loadLookPreferences,saveLookPreferences,cameraLookDelta,defaultLookPreferences,touchPitchDelta,keyboardMove,worldMove,pinchZoom} from '../src/controls.js';
const sources=['mouse','keyboard','gamepad','touch'];
const storage=(initial={})=>{const map=new Map(Object.entries(initial));return ()=>({getItem:key=>map.get(key)??null,setItem:(key,value)=>map.set(key,value)});};
test('fresh settings default to fully inverted camera look for every surface',()=>{
 const get=storage(),prefs=loadLookPreferences(get);
 assert.deepEqual(prefs,{x:true,y:true});
 for(const source of sources)assert.deepEqual(cameraLookDelta(.106,-.207,prefs),{x:-.106,y:.207});
});
test('global toggles independently reverse X and Y for each input and persist',()=>{
 const get=storage();
 for(const x of [false,true])for(const y of [false,true]){
  const prefs={x,y};assert.equal(saveLookPreferences(get,prefs),true);
  assert.deepEqual(loadLookPreferences(get),prefs);
  for(const source of sources)assert.deepEqual(cameraLookDelta(2,3,prefs),{x:x?-2:2,y:y?-3:3});
 }
});
test('explicit previously saved touch-only Y seeds global Y without changing original direction',()=>{
 for(const legacy of [true,false]){
  const get=storage({'kepler.observatory.invertTouchY':String(legacy)}),prefs=loadLookPreferences(get);
  assert.deepEqual(prefs,{x:true,y:legacy});
  for(const source of sources)assert.ok(Math.abs(cameraLookDelta(-.006,-.037,prefs).y-touchPitchDelta(10,legacy))<1e-9,source);
  saveLookPreferences(get,defaultLookPreferences());assert.deepEqual(loadLookPreferences(get),defaultLookPreferences());
 }
});
test('denied or invalid storage never disables inverted defaults',()=>{
 const denied=()=>{throw Error('denied')};
 assert.deepEqual(loadLookPreferences(denied),defaultLookPreferences());assert.equal(saveLookPreferences(denied,defaultLookPreferences()),false);
 const invalid=storage({'kepler.observatory.lookAxes':'{"x":"false","y":0,"touchY":17}'});
 assert.deepEqual(loadLookPreferences(invalid),defaultLookPreferences());
});
test('movement and zoom do not depend on inverted camera preferences',()=>{
 assert.deepEqual(keyboardMove(new Set(['KeyW'])),{x:0,y:1});
 assert.deepEqual(worldMove({x:0,y:1},0),{x:0,z:-1});
 assert.equal(pinchZoom(10,100,125),8);
});

test('fresh preferences negate each prior roam and skylight input delta, both axes',()=>{
 const prefs=defaultLookPreferences(),input=Object.freeze([
  {mode:'roam',source:'mouse',x:-.006*10,y:-.0037*10},
  {mode:'roam',source:'touch',x:-.006*10,y:touchPitchDelta(10,false)},
  {mode:'roam',source:'keyboard',x:1.65*.016,y:1.15*.016},
  {mode:'roam',source:'gamepad',x:-.7*2.25*.016,y:-.8*1.55*.016},
  {mode:'scope',source:'mouse',x:-.006*10,y:-.0037*10},
  {mode:'scope',source:'touch',x:-.006*10,y:touchPitchDelta(10,false)},
  {mode:'scope',source:'keyboard',x:1*.016*.65,y:1*.016*.65},
  {mode:'scope',source:'gamepad',x:.7*.016*.65,y:-.8*.016*.65}
 ]);
 for(const {mode,source,x,y} of input){
  assert.deepEqual(cameraLookDelta(x,y,prefs),{x:-x,y:-y},mode+' '+source);
  assert.deepEqual(cameraLookDelta(x,y,{x:false,y:false}),{x,y},mode+' '+source);
 }
});
