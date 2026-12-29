import assert from 'node:assert/strict';
import test from 'node:test';
import {DAY,STATION,ORBIT_PERIOD,MOONS,RINGS,MAX_TIME,keplerState,solarSystem,angularDiameter,length,dot,cross,sub,unit,intoHabitat,HABITAT_AXES,laplaceFrame,pole,SATURN_POLE,advanceOrbit,sunFromSaturn,AU_KM} from '../src/orbital-mechanics.js';
const close=(a,b,tol=1e-9)=>assert.ok(Math.abs(a-b)<=tol, a+' versus '+b);
test('SAT441 rounded two-body ellipses conserve energy and angular momentum and approximate published periods',()=>{
 for(const el of [STATION,...MOONS]){
  const basis=el.ra?laplaceFrame(pole(el.ra,el.dec)):laplaceFrame(SATURN_POLE);
  const period=2*Math.PI*Math.sqrt(el.a**3/el.mu),initial=keplerState(el,0,basis);
  if(el.period)assert.ok(Math.abs(period/(el.period*DAY)-1)<.012,el.name);
  const h=length(cross(initial.position,initial.velocity));
  for(const t of [0,period/7,period*.9,56*DAY]){
   const {position:p,velocity:v}=keplerState(el,t,basis);
   close(length(v)**2/2-el.mu/length(p),-el.mu/(2*el.a),1e-9);
   close(length(cross(p,v))/h,1);
   assert.ok(length(p)<=el.a*(1+el.e)+1e-6&&length(p)>=el.a*(1-el.e)-1e-6);
  }
  assert.ok(length(sub(keplerState(el,period,basis).position,initial.position))<1e-6);
 }
});
test('fictional station stays outside main and F ring and inside G ring geometry',()=>{
 assert.equal(STATION.a,155000);assert.equal(STATION.i,18);
 let maxLatitude=0;
 for(let i=0;i<100;i++){
  const p=keplerState(STATION,ORBIT_PERIOD*i/100).position;
  close(length(p),155000,1e-8);
  const height=dot(p,SATURN_POLE),radial=Math.sqrt(length(p)**2-height**2);
  maxLatitude=Math.max(maxLatitude,Math.asin(height/length(p)));
  for(const [inner,outer] of RINGS)assert.ok(Math.hypot(height,Math.max(inner-radial,radial-outer,0))>1000);
 }
 close(maxLatitude,18*Math.PI/180);
});
test('inertial-to-habitat rotation preserves vectors, angles and handedness',()=>{
 const [x,y,z]=HABITAT_AXES;
 close(dot(x,y),0);close(dot(y,z),0);close(dot(z,x),0);close(dot(cross(x,y),z),1);
 const a=[1,2,3],b=[3,5,7];
 for(const spin of [-1,0,1,2*Math.PI]){
  close(length(intoHabitat(a,spin)),length(a));
  close(dot(intoHabitat(a,spin),intoHabitat(b,spin)),dot(a,b));
  close(length(solarSystem(1234,spin).saturn),STATION.a,1e-8);
 }
 assert.ok(unit(solarSystem(0,0).saturn)[2]<-.9);
});
test('distinct moons have deterministic true angular sizes; Sun distance plausible',()=>{
 const state=solarSystem(10*DAY,.5);assert.deepEqual(state,solarSystem(10*DAY,.5));
 assert.notDeepEqual(state,solarSystem(10*DAY+1,.5));assert.equal(state.moons.length,8);
 for(const m of state.moons)assert.ok(angularDiameter(m.radius,length(m.position))>0&&angularDiameter(m.radius,length(m.position))<.1);
 assert.ok(length(sunFromSaturn(0))/AU_KM>9&&length(sunFromSaturn(0))/AU_KM<10.2);
 close(angularDiameter(60268,155000),2*Math.asin(60268/155000));
});
test('bounded time controls pause and respect reduced motion independently of habitat',()=>{
 assert.equal(advanceOrbit(3,.5,600),303);assert.equal(advanceOrbit(3,10,1),4);
 assert.equal(advanceOrbit(3,.5,0),3);assert.equal(advanceOrbit(3,.5,600,true),3);
 assert.equal(advanceOrbit(MAX_TIME-1,1,3600),MAX_TIME);
});
