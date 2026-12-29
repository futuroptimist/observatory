import test from 'node:test';
import assert from 'node:assert/strict';
import {SEPARATION_M,NOMINAL_RADIUS_M,NOMINAL_GRAVITY,OMEGA,PERIOD,RPM,NOMINAL_TANGENTIAL_SPEED,JUMP_SPEED,groundGravity,grounded,stepJump,nextInertialAngle,pressedPadButton} from '../src/rotation-physics.js';
import {toWorld} from '../src/station-physical-layout.js';
import {makeTetherView,SKYLIGHT_CAMERA} from '../src/tether-view.js';
function near(a,b,t=.001){assert.ok(Math.abs(a-b)<t,`${a} != ${b}`);}
test('equal-mass geometry yields nominal 1g and correct angular/tangential rates',()=>{
 assert.equal(SEPARATION_M,400);assert.equal(NOMINAL_RADIUS_M,200);near(OMEGA,.22143452);near(PERIOD,28.3749);near(RPM,2.11454);near(NOMINAL_TANGENTIAL_SPEED,44.2869);near(groundGravity(0),NOMINAL_GRAVITY);near(groundGravity(-5),1.025*NOMINAL_GRAVITY);
});
test('inertial sky counter-rotates one full period; reduced motion freezes rendering phase',()=>{
 near(nextInertialAngle(0,PERIOD/4),-Math.PI/2);near(Math.sin(nextInertialAngle(0,PERIOD)),0);
 assert.equal(nextInertialAngle(-.3,4,true),-.3);assert.equal(nextInertialAngle(-.3,-1),-.3);
});
test('one-meter ballistic jump has correct apex, lands, and ignores repeat input midair',()=>{
 near(JUMP_SPEED,4.42869);
 let p=stepJump(grounded(),.025,true),peak=p.height;
 for(let i=0;i<40&&p.airborne;i++){const prior=p.time;p=stepJump(p,.025,true);if(p.airborne)near(p.time,prior+.025);peak=Math.max(peak,p.height);}
 near(peak,1,.002);assert.deepEqual(p,grounded());
});
test('lower deck gravity slightly reduces jump; frame gap remains bounded',()=>{
 const p=stepJump(grounded(),8,true,-5);near(p.time,.075);assert.ok(p.height<.4);
 let state=stepJump(grounded(),.025,true,-5),peak=0;
 while(state.airborne){peak=Math.max(peak,state.height);state=stepJump(state,.025,false,-5);}
 near(peak,1/1.025,.002);assert.equal(pressedPadButton({connected:true,buttons:[{}, {},{value:.8}]},2),true);
 assert.equal(pressedPadButton({connected:false,buttons:[{pressed:true}]},0),false);
});
test('counterweight and tether are station-frame geometry, far center exactly 400m above datum',()=>{
 const view=makeTetherView();assert.equal(view.visible,false);assert.equal(view.userData.counterweightCenter,SEPARATION_M);
 assert.ok(view.userData.cableLength>380&&view.userData.cableLength<400);
 const global=toWorld('observatory',SKYLIGHT_CAMERA.target);near(global[0],0);near(global[1],SEPARATION_M);near(global[2],0);assert.ok(SKYLIGHT_CAMERA.position[1]<4.3);
});
