import test from 'node:test';
import assert from 'node:assert/strict';
import {
  physicalRoute, uniquePhysicalRoutes, routeSample, pressureSample, tetherMidpointFraction,
  guideRailPoints, GUIDE_OFFSET, GUIDE_RADIUS, GUIDE_SAMPLE_STEP, ROTATION_CENTER,
} from '../src/station-physical-layout.js';
import {ease, passengerTravelFraction, timeline} from '../src/physical-passenger-sequence.js';
import {OMEGA, NOMINAL_GRAVITY} from '../src/rotation-physics.js';

const sub=(a,b)=>a.map((x,i)=>x-b[i]), add=(a,b)=>a.map((x,i)=>x+b[i]);
const mul=(a,k)=>a.map(x=>x*k), norm=a=>Math.hypot(...a);
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const close=(a,b,tol=1e-9)=>assert.ok(norm(sub(a,b))<tol,JSON.stringify({a,b,tol}));
const TETHER_SECONDS=18;
const TETHER=physicalRoute('habitat','hab-tether');
const REVERSE=physicalRoute('resource-loop','loop-tether');
const PHYSICAL_SEAMS=[[0,36,38],[0,364,38]];

function travelSample(route,time,midpoint=tetherMidpointFraction(route)){
  return routeSample(route,passengerTravelFraction(route,time/TETHER_SECONDS,midpoint));
}
function seamTime(route,point){
  const i=route.points.findIndex(p=>norm(sub(p,point))<1e-7);
  assert.ok(i>0,'physical join must be an exact shared sample');
  const fraction=route.arc[i]/route.length,midpoint=tetherMidpointFraction(route);
  let lo=0,hi=1;
  for(let j=0;j<55;j++){
    const t=(lo+hi)/2;
    if(passengerTravelFraction(route,t,midpoint)<fraction)lo=t;else hi=t;
  }
  return (lo+hi)/2*TETHER_SECONDS;
}
function derivatives(positions,dt){
  const diff=pts=>pts.slice(1).map((p,i)=>mul(sub(p,pts[i]),1/dt));
  const velocity=diff(positions),acceleration=diff(velocity),jerk=diff(acceleration);
  return {velocity,acceleration,jerk};
}
const maximum=xs=>Math.max(...xs.map(norm));
function angularTrace(frames,dt){
  const raw=frames.map(frame=>Math.atan2(frame.up[2],frame.up[1])),angles=[raw[0]];
  for(let i=1;i<raw.length;i++){
    let d=raw[i]-raw[i-1];
    while(d>Math.PI)d-=2*Math.PI;
    while(d< -Math.PI)d+=2*Math.PI;
    angles.push(angles.at(-1)+d);
  }
  return derivatives(angles.map(angle=>[angle*180/Math.PI]),dt);
}
function seamJerk(sample,at,hz){
  const dt=1/hz,count=Math.ceil(.05*hz)+3;
  const points=Array.from({length:2*count+1},(_,i)=>sample(at+(i-count)*dt));
  return maximum(derivatives(points,dt).jerk);
}
function curvature(route,t){
  const {d1,d2}=route.curveDerivatives(t);
  return norm(cross(d1,d2))/norm(d1)**3;
}

test('tether joins are geometrically G3, exact shared arc and all directed docking contracts remain intact',()=>{
  for(const route of [TETHER,REVERSE]){
    assert.ok(Math.abs(route.pressureLength-route.length-4)<1e-8);
    assert.ok(Math.abs(route.length-433.53321765061537)<4.3354,'within 1% of exact former tether length');
    assert.equal(route.arc.length,route.travelSamples.length);
    assert.equal(route.pressureArc.length,route.pressureSamples.length);
    for(const arc of [route.arc,route.pressureArc])for(let i=1;i<arc.length;i++)assert.ok(arc[i]>arc[i-1]);
    for(const join of [0,1/3,2/3,1]){
      // One-sided geometric curvature also vanishes quadratically, i.e. its
      // arc-length derivative tends to zero at the join.
      for(const side of [-1,1]){
        if(join+side*1e-6<0||join+side*1e-6>1)continue;
        const coarse=curvature(route,join+side*1e-6),fine=curvature(route,join+side*.5e-6);
        assert.ok(coarse<1e-8&&fine<coarse*.4+1e-13,JSON.stringify({join,side,coarse,fine}));
      }
    }
    // Car and guide share one centerline at the same physical distance.
    const offset=(route.pressureLength-route.length)/2;
    for(let i=0;i<=100;i++){
      const f=i/100,a=routeSample(route,f),b=pressureSample(route,(offset+route.length*f)/route.pressureLength);
      close(a.point,b.point,1e-8);close(a.tangent,b.tangent,1e-8);
    }
    const mid=travelSample(route,TETHER_SECONDS/2);
    assert.ok(mid.gRatio<1e-10,'actual restrained midpoint crosses spin axis');
    assert.ok(Math.hypot(mid.point[0],mid.point[1]-ROTATION_CENTER[1])<1e-8);
    let previous=0;
    const midpoint=tetherMidpointFraction(route);
    for(let i=1;i<=1000;i++){
      const fraction=passengerTravelFraction(route,i/1000,midpoint);
      assert.ok(fraction>previous&&fraction<=1,'strictly increasing, no stopped or reversed phase');
      previous=fraction;
    }
    assert.equal(passengerTravelFraction(route,0,midpoint),0);
    assert.equal(passengerTravelFraction(route,1,midpoint),1);
    const stage=timeline(route.length,1,1).stages.find(s=>s.stage==='travel');
    assert.equal(stage.end-stage.start,TETHER_SECONDS*1000);
  }
  let directed=0;
  for(const canonical of uniquePhysicalRoutes()){
    const reverse=physicalRoute(canonical.target,canonical.targetPortalId);
    for(const route of [canonical,reverse]){
      directed++;
      close(routeSample(route,0).point,route.sourceDock.dockCenter);
      close(routeSample(route,1).point,route.targetDock.dockCenter);
      close(pressureSample(route,0).point,route.sourceDock.axisThreshold);
      close(pressureSample(route,1).point,route.targetDock.axisThreshold);
      if(route.kind!=='tether'){
        for(const phase of [0,.1,.31,.5,.83,1])assert.equal(passengerTravelFraction(route,phase),ease(phase));
      }
    }
    for(let i=0;i<=80;i++){
      const f=i/80,a=routeSample(canonical,f),b=routeSample(reverse,1-f);
      close(a.point,b.point,1e-8);close(a.tangent,mul(b.tangent,-1),1e-8);close(a.up,b.up,1e-8);
    }
  }
  assert.equal(directed,18);
});

test('actual 18s tether route sampler has bounded acceleration and convergent jerk, not a seam snap',()=>{
  for(const route of [TETHER,REVERSE]){
    const midpoint=tetherMidpointFraction(route);
    const sample=t=>travelSample(route,t,midpoint).point;
    const results=[];
    for(const point of PHYSICAL_SEAMS){
      const at=seamTime(route,point);
      const jerks=[30,60,120,240,480,960].map(hz=>seamJerk(sample,at,hz));
      assert.ok(jerks.at(-1)<240,JSON.stringify({route:route.portalId,point,jerks}));
      assert.ok(jerks.at(-1)<jerks[2]*1.15+2,JSON.stringify({route:route.portalId,point,jerks}));
      const oneSided=h=>{
        const center=sample(at),a=sample(at-h),b=sample(at+h);
        const left=mul(add(sub(center,mul(a,2)),sample(at-2*h)),1/h**2);
        const right=mul(add(sub(center,mul(b,2)),sample(at+2*h)),1/h**2);
        return norm(sub(left,right));
      };
      const coarse=oneSided(.001),fine=oneSided(.0005);
      // 5% of the old characteristic L/T² (~1.34m/s²) ≈ .067.
      // This is a continuity detection gate, not an occupant safety limit.
      assert.ok(coarse<.067&&fine<coarse*.7+.001,JSON.stringify({route:route.portalId,point,coarse,fine}));
      results.push({point,jerks,coarse,fine});
    }
    const frames=Array.from({length:TETHER_SECONDS*120+1},(_,i)=>travelSample(route,i/120,midpoint));
    const {velocity,acceleration,jerk}=derivatives(frames.map(frame=>frame.point),1/120);
    const angular=angularTrace(frames,1/120);
    const angularJerk=maximum(angular.jerk);
    assert.ok(angularJerk<120,'quintic cabin attitude must not jump in angular acceleration');
    const peak=maximum(acceleration);
    assert.ok(peak<16.65,'relative path acceleration must not exceed former 18s baseline');
    assert.ok(maximum(jerk)<240,'actual whole-path jerk remains bounded');
    // Modeled co-rotating frame illustration only; it is not occupant safety.
    const velocityAtCenter=velocity[Math.floor(velocity.length/2)-1];
    const coriolis=norm(mul(cross([0,0,OMEGA],velocityAtCenter),2));
    assert.ok(Number.isFinite(coriolis)&&coriolis>0,'centrifugal zero does not imply zero total acceleration');
    console.log('TETHER_MOTION_CONVERGENCE',JSON.stringify({route:route.portalId,peak,jerk:maximum(jerk),angularJerk,coriolis,coriolisG:coriolis/NOMINAL_GRAVITY,results}));
  }
});

test('injected lateral acceleration discontinuity is rejected by the same seam convergence gate',()=>{
  const at=seamTime(TETHER,PHYSICAL_SEAMS[0]),mid=tetherMidpointFraction(TETHER);
  const actual=t=>travelSample(TETHER,t,mid).point;
  // Deliberately add a 15m/s² side acceleration after the physical seam.
  // Position and velocity remain continuous: this isolates a real
  // acceleration step, not a teleport or a coarse-grid artifact.
  const broken=t=>add(actual(t),[7.5*Math.max(0,t-at)**2,0,0]);
  const valid=[120,960].map(hz=>seamJerk(actual,at,hz)),invalid=[120,960].map(hz=>seamJerk(broken,at,hz));
  const passes=([low,high])=>high<240&&high<low*1.15+2;
  assert.ok(passes(valid),JSON.stringify(valid));
  assert.ok(!passes(invalid),JSON.stringify(invalid));
  // The former cubic attitude reached zero angular velocity but stepped
  // angular acceleration at its entry/exit. Test the same derivative
  // observer against that old formula, with no changed time, route or camera.
  const frames=Array.from({length:TETHER_SECONDS*120+1},(_,i)=>{
    const f=passengerTravelFraction(TETHER,i/(TETHER_SECONDS*120),mid);
    const r=Math.max(0,Math.min(1,(f-.28)/.44)),theta=Math.PI*r*r*(3-2*r);
    return {up:[0,Math.cos(theta),Math.sin(theta)]};
  });
  assert.ok(maximum(angularTrace(frames,1/120).jerk)>120,'old attitude must fail angular jerk bound');
});

test('shared analytic guide preserves former clearance and exact centrifugal zero',()=>{
  const points=guideRailPoints(TETHER),n=points.length-1;
  let maxGap=0,error=0;
  for(let i=0;i<n;i++){
    const a=points[i],b=points[i+1],ab=sub(b,a);
    maxGap=Math.max(maxGap,norm(ab));
    for(const t of [.25,.5,.75]){
      const p=add(pressureSample(TETHER,(i+t)/n).point,[GUIDE_OFFSET,0,0]);
      const k=Math.max(0,Math.min(1,dot(sub(p,a),ab)/dot(ab,ab)));
      error=Math.max(error,norm(sub(p,add(a,mul(ab,k)))));
    }
  }
  assert.ok(maxGap<=GUIDE_SAMPLE_STEP+.001);
  const margin=.18-GUIDE_RADIUS-error;
  assert.ok(margin>=.00875,JSON.stringify({margin,maxGap,error}));
  console.log('TETHER_ANALYTIC_GUIDE',JSON.stringify({n,maxGap,error,margin}));
});
