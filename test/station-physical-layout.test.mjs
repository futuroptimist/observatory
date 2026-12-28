import test from 'node:test';import assert from 'node:assert/strict';
import {CAPS,CAP_LINKS,MODULE_CAP} from '../src/station-cap-topology.js';
import {MODULES,traversePortal} from '../src/station-modules.js';
import {MODULE_POSES,ROTATION_CENTER,CAP_RADIUS,DECK_RADIAL_SPACING,TETHER_SEPARATION,PRESSURE_RADIUS,PRESSURE_CLEARANCE_RADIUS,POD_LENGTH,POD_AXIS_HEIGHT,PORTAL_ARCH_OFFSET,toWorld,fromWorld,directionToWorld,directionFromWorld,portalDock,physicalRoute,uniquePhysicalRoutes,routeSample,pressureSample} from '../src/station-physical-layout.js';
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0),add=(a,b)=>a.map((x,i)=>x+b[i]),sub=(a,b)=>a.map((x,i)=>x-b[i]),mul=(a,f)=>a.map(x=>x*f),len=a=>Math.hypot(...a),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],near=(a,b,tol=1e-8)=>assert.ok(Math.abs(a-b)<tol,`${a} != ${b}`),close=(a,b,tol=1e-8)=>near(len(sub(a,b)),0,tol);
const DOME_TOP={observatory:5.45,habitat:4.65,commons:5.25,orchard:6.25,promenade:5.8,'science-gallery':6.45,engineering:4.3,greenhouse:4.48,fabrication:4.42,'resource-loop':4.56};
const envelope=m=>{const [hx,hz]=m.bounds.kind==='circle'?[9.4,9.4]:[(m.floor?.width??16)/2,(m.floor?.depth??14)/2];return {min:[-hx-.45,-.05,-hz-.45],max:[hx+.45,DOME_TOP[m.id]+.35,hz+.45]}};
const distanceBox=(id,p)=>{const a=fromWorld(id,p),{min,max}=envelope(MODULES[id]);return len(a.map((x,i)=>Math.max(0,min[i]-x,x-max[i])))};
function rotate(q,v){const u=q.slice(0,3);return add(v,add(mul(cross(u,v),2*q[3]),mul(cross(u,cross(u,v)),2)));}
const routes=uniquePhysicalRoutes(),modules=Object.values(MODULES);
test('ten original floors lie on two exact 200/205m radial layers, tangent rigid frames and conservative hull separation',()=>{
 assert.equal(Object.keys(MODULE_POSES).length,10);assert.equal(TETHER_SEPARATION,400);let min=Infinity,maxAngle=0;const sphere=[];
 for(const m of modules){const p=MODULE_POSES[m.id],r=CAP_RADIUS+(m.deck==='B'?DECK_RADIAL_SPACING:0);near(len(sub(ROTATION_CENTER,p.position)),r);near(len(p.up),1);near(len(p.right),1);near(len(p.forward),1);near(dot(p.right,p.up),0);near(dot(p.forward,p.up),0);close(cross(p.right,p.up),p.forward);close(rotate(p.quaternion,[1,0,0]),p.right);close(rotate(p.quaternion,[0,1,0]),p.up);close(rotate(p.quaternion,[0,0,1]),p.forward);close(toWorld(m.id,[0,0,0]),p.position);close(fromWorld(m.id,toWorld(m.id,[2.3,1.7,-1.5])),[2.3,1.7,-1.5]);close(directionFromWorld(m.id,directionToWorld(m.id,[.3,.8,.1])),[.3,.8,.1]);maxAngle=Math.max(maxAngle,Math.acos(Math.abs(p.up[1]))*180/Math.PI);const {min:lo,max:hi}=envelope(m),mid=mul(add(lo,hi),.5),half=mul(sub(hi,lo),.5);sphere.push({center:toWorld(m.id,mid),radius:len(half)});}
 for(let i=0;i<sphere.length;i++)for(let j=i+1;j<sphere.length;j++)min=Math.min(min,len(sub(sphere[i].center,sphere[j].center))-sphere[i].radius-sphere[j].radius);assert.ok(min>11);assert.ok(maxAngle>20&&maxAngle<40);for(const c of Object.values(CAPS)){assert.equal(c.modules.length,5);assert.equal(c.modules.filter(id=>MODULES[id].portals.some(p=>MODULE_CAP[p.destination]!==c.id)).length,1);for(const id of c.modules){assert.equal(Math.sign(MODULE_POSES[id].up[1]),-c.sign);assert.equal(MODULES[id].portals.length,id===c.hub?5:1);}}console.log('PHYSICAL_POSES',JSON.stringify({count:modules.length,minConservativeHullSphereGap:min,maxPolarAngle:maxAngle}));
});
test('all eighteen real portal planes and canonical arrival routes align with the 4m symmetric pod exactly; reverse shares path and pose',()=>{
 let count=0;assert.equal(routes.length,9);assert.equal(routes.filter(r=>r.kind==='tether').length,1);assert.equal(CAP_LINKS.length,routes.length);for(const m of modules)for(const portal of m.portals){count++;const d=portalDock(m.id,portal.id),r=physicalRoute(m.id,portal.id),rev=physicalRoute(r.target,r.targetPortalId),tr=traversePortal(m,{x:portal.x,z:portal.z},portal.id),local=[portal.x,0,portal.z],world=toWorld(m.id,add(local,mul(d.outwardLocal,PORTAL_ARCH_OFFSET)));close(d.threshold,world);close(d.axisThreshold,add(d.threshold,mul(d.up,POD_AXIS_HEIGHT)));close(d.dockCenter,add(d.axisThreshold,mul(d.outward,POD_LENGTH/2)));close(sub(d.dockCenter,add(mul(d.outward,POD_LENGTH/2),mul(d.up,POD_AXIS_HEIGHT))),d.threshold);assert.deepEqual(tr.pos,r.arrival);assert.equal(r.target,tr.module.id);assert.equal(r.cross,m.deck!==tr.module.deck);near(Math.abs(r.deckDelta),r.cross?5:0);assert.ok(r.sourceStraight>=4&&r.targetStraight>=4);close(r.points[0],d.dockCenter);close(r.points.at(-1),r.targetDock.dockCenter);close(r.pressurePoints[0],d.axisThreshold);close(r.pressurePoints.at(-1),r.targetDock.axisThreshold);near(r.pressureLength-r.length,4,1e-6);assert.equal(r.points.length,rev.points.length);assert.equal(r.pressurePoints.length,rev.pressurePoints.length);for(let i=0;i<r.points.length;i++)close(r.points[i],rev.points.at(-1-i));for(let i=0;i<r.pressurePoints.length;i++)close(r.pressurePoints[i],rev.pressurePoints.at(-1-i));for(const f of [0,.1,.29,.5,.78,.99,1]){const a=routeSample(r,f),b=routeSample(rev,1-f);close(a.point,b.point,1e-6);close(a.tangent,mul(b.tangent,-1),1e-6);close(a.up,b.up,1e-6);near(dot(a.up,a.cabinFacing??a.tangent),0,1e-6);if(r.kind!=='tether')near(dot(a.up,a.tangent),0,1e-6);else {near(len(a.cabinFacing),1,1e-6);close(a.cabinFacing,mul(b.cabinFacing,-1),1e-6);}near(len(a.up),1,1e-6);near(len(a.tangent),1,1e-6);}close(routeSample(r,0).tangent,d.outward);close(routeSample(r,1).tangent,mul(r.targetDock.outward,-1));close(pressureSample(r,0).point,d.axisThreshold);close(pressureSample(r,1).point,r.targetDock.axisThreshold);}
 assert.equal(count,18);assert.equal(count,Object.values(MODULES).reduce((n,m)=>n+m.portals.length,0));assert.equal(physicalRoute('observatory','invalid'),null);assert.equal(portalDock('bad','bad'),null);
});
test('whole pressure centerlines keep positive conservative unrelated hull and tube swept clearance; own hull contacts are terminal only',()=>{
 let maxGap=0,hullGap=Infinity,tubeGap=Infinity,curveRadius=Infinity,maxLength=0,minLength=Infinity,terminalReentry=0,selfConflicts=0;const boxes=[];
 for(const r of routes){const p=r.pressurePoints;let gap=0;for(let i=1;i<p.length;i++)gap=Math.max(gap,len(sub(p[i],p[i-1])));maxGap=Math.max(maxGap,gap);assert.ok(gap<=.181);maxLength=Math.max(maxLength,r.pressureLength);minLength=Math.min(minLength,r.pressureLength);
  for(const m of modules){const distances=p.map(v=>distanceBox(m.id,v));if(m.id===r.source||m.id===r.target){const seq=m.id===r.source?distances:[...distances].reverse();let left=false;for(const v of seq){if(v>PRESSURE_CLEARANCE_RADIUS+.18)left=true;else if(left&&v<PRESSURE_CLEARANCE_RADIUS)terminalReentry++;}}else hullGap=Math.min(hullGap,Math.min(...distances)-PRESSURE_CLEARANCE_RADIUS-gap/2);}
  for(let i=0;i<=2400;i++){const {d1,d2}=r.curveDerivatives(i/2400),den=len(cross(d1,d2));assert.ok(len(d1)>1e-6);if(den>1e-8)curveRadius=Math.min(curveRadius,len(d1)**3/den);}
  const min=[Infinity,Infinity,Infinity],max=[-Infinity,-Infinity,-Infinity];for(const v of p)for(let k=0;k<3;k++){min[k]=Math.min(min[k],v[k]);max[k]=Math.max(max[k],v[k]);}boxes.push({min,max,gap});
  for(let i=0;i<p.length;i++){const a=p[i];for(let j=i+1;j<p.length;j++){if(r.pressureArc[j]-r.pressureArc[i]<9)continue;const b=p[j],dx=a[0]-b[0],dy=a[1]-b[1],dz=a[2]-b[2];if(dx*dx+dy*dy+dz*dz<(2*PRESSURE_CLEARANCE_RADIUS+gap)**2)selfConflicts++;}}
 }
 let best=Infinity;for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++){const a=boxes[i],b=boxes[j],bb=len(a.min.map((x,k)=>Math.max(0,x-b.max[k],b.min[k]-a.max[k])));if(bb>=best)continue;let d2=best*best;for(const p of routes[i].pressurePoints)for(const q of routes[j].pressurePoints){const x=p[0]-q[0],xx=x*x;if(xx>=d2)continue;const y=p[1]-q[1],xy=xx+y*y;if(xy>=d2)continue;const z=p[2]-q[2],d=xy+z*z;if(d<d2)d2=d;}best=Math.min(best,Math.sqrt(d2));}tubeGap=best-2*PRESSURE_CLEARANCE_RADIUS-maxGap;
 assert.ok(hullGap>.50,`hull lower bound ${hullGap}`);assert.ok(tubeGap>.50,`tube lower bound ${tubeGap}`);assert.ok(curveRadius>10.8,`minimum dense analytic curve radius ${curveRadius}`);assert.equal(terminalReentry,0);assert.equal(selfConflicts,0);const sagitta=curveRadius-Math.sqrt(curveRadius**2-(POD_LENGTH/2)**2);assert.ok(sagitta+.0+2.076<PRESSURE_RADIUS);console.log('PHYSICAL_CLEARANCE',JSON.stringify({routes:routes.length,pressureSampleMaxGap:maxGap,unrelatedHullGapLowerBound:hullGap,unrelatedTubeGapLowerBound:tubeGap,denseAnalyticBendRadius:curveRadius,terminalReentry,selfConflicts,minPressureLength:minLength,maxPressureLength:maxLength,rigidPodSagittaEstimate:sagitta,podInnerTubeMarginEstimate:PRESSURE_RADIUS-2.076-sagitta}));
});

import {centrifugalGravity,tetherMidpointFraction} from '../src/station-physical-layout.js';
test('true axial guide crosses the physical z-axis at zero centrifugal g in both directions, cabin frame remains rigid and settles opposite',()=>{
 for(const [id,portal]of [['habitat','hab-tether'],['resource-loop','loop-tether']]){
  const r=physicalRoute(id,portal),mid=tetherMidpointFraction(r),p=routeSample(r,mid),start=routeSample(r,0),end=routeSample(r,1);
  assert.ok(mid>.45&&mid<.55);assert.ok(centrifugalGravity(p.point)<1e-10);assert.ok(centrifugalGravity(start.point)>.98&&centrifugalGravity(end.point)>.98);assert.ok(dot(start.up,end.up)<-.99999);
  for(let i=0;i<=100;i++){const f=routeSample(r,i/100);near(dot(f.up,f.cabinFacing??f.tangent),0,1e-7);}
  console.log('AXIAL_GRAVITY',id,JSON.stringify({midpointFraction:mid,midpoint:p.point,minimumG:centrifugalGravity(p.point),startG:centrifugalGravity(start.point),endG:centrifugalGravity(end.point)}));
 }
});

import {GUIDE_OFFSET,GUIDE_RADIUS,GUIDE_SAMPLE_STEP,guideRailPoints} from '../src/station-physical-layout.js';
test('actual rendered guide sampling preserves measured collar clearance over the entire axial track',()=>{
 const r=physicalRoute('habitat','hab-tether'),points=guideRailPoints(r),n=points.length-1;let maxGap=0,maxError=0;
 for(let i=0;i<n;i++){const a=points[i],b=points[i+1],ab=sub(b,a);maxGap=Math.max(maxGap,len(ab));for(const t of [.25,.5,.75]){const p=add(pressureSample(r,(i+t)/n).point,[GUIDE_OFFSET,0,0]),k=Math.max(0,Math.min(1,dot(sub(p,a),ab)/dot(ab,ab)));maxError=Math.max(maxError,len(sub(p,add(a,mul(ab,k)))));}}
 assert.ok(maxGap<=GUIDE_SAMPLE_STEP+.001);assert.ok(GUIDE_RADIUS+maxError<.18-.005,'real guide chord leaves 5mm or more measured collar clearance');console.log('TETHER_GUIDE_CHORD',JSON.stringify({segments:n,maxGap,maxError,ringMargin:.18-GUIDE_RADIUS-maxError}));
});

test('nine-edge graph is a single minimum spanning tree of all ten real room identities, with just one cap crossing',()=>{
 const vertices=Object.keys(MODULES),edges=new Set(),seen=new Set(['observatory']),queue=['observatory'];let crosses=0;
 for(const m of Object.values(MODULES))for(const p of m.portals){const edge=[m.id,p.destination].sort().join('|');if(!edges.has(edge)){edges.add(edge);if(MODULE_CAP[m.id]!==MODULE_CAP[p.destination]){crosses++;assert.equal(p.kind,'tether');}}}
 while(queue.length){const id=queue.shift();for(const p of MODULES[id].portals)if(!seen.has(p.destination)){seen.add(p.destination);queue.push(p.destination);}}
 assert.equal(crosses,1);assert.equal(edges.size,vertices.length-1);assert.deepEqual([...seen].sort(),vertices.sort());
});

import {physicalTravelCopy} from '../src/station-cap-topology.js';
import {readFileSync} from 'node:fs';
test('actual route dialog distinguishes the axial tether from local hatch/lift and names both inhabited caps',()=>{
 for(const m of modules)for(const p of m.portals){
  const r=physicalRoute(m.id,p.id),copy=physicalTravelCopy(r);
  assert.equal(copy.title,r.kind==='tether'?'Tether shuttle':r.kind==='lift'?'Deck transfer':'Hatch transit');
  assert.ok(copy.detail.includes(r.length.toFixed(1)+' m'));
  assert.ok(copy.from.includes(CAPS[MODULE_CAP[r.source]].name));assert.ok(copy.to.includes(CAPS[MODULE_CAP[r.target]].name));
  assert.equal(copy.detail.includes('crosses the spin axis'),r.kind==='tether');
  if(r.kind==='tether')assert.ok(copy.detail.includes('400 m between cap reference points'));
  assert.doesNotMatch(copy.detail,/nonnavigable|nontraversable|counterweight/i);
 }
 const app=readFileSync(new URL('../src/app.js',import.meta.url),'utf8'),html=readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
 assert.match(app,/const copy=physicalTravelCopy\(route\)/);
 assert.match(html,/Opposite inhabited cap/);assert.doesNotMatch(html,/nonnavigable|nontraversable|counterweight/i);
});
