// Fictional station pose and aperture geometry. The radial floor positions
// and exact authored portal bearings are the only source of truth. A local
// module's model floor is y=0; module.floorY remains logical deck metadata.
import {MODULES} from './station-modules.js';
import {CAPS,CAP_LINKS,MODULE_CAP} from './station-cap-topology.js';
export const ROTATION_CENTER=Object.freeze([0,200,0]);
export const CAP_RADIUS=200,DECK_RADIAL_SPACING=5,TETHER_SEPARATION=400;
export const PRESSURE_RADIUS=2.34,PRESSURE_CLEARANCE_RADIUS=2.58;
export const POD_LENGTH=4,POD_AXIS_HEIGHT=.8,PORTAL_ARCH_OFFSET=.78;
export const GUIDE_OFFSET=2.07,GUIDE_RADIUS=.17,GUIDE_SAMPLE_STEP=.4;
const add=(a,b)=>a.map((v,i)=>v+b[i]),sub=(a,b)=>a.map((v,i)=>v-b[i]),mul=(a,k)=>a.map(v=>v*k),dot=(a,b)=>a.reduce((v,x,i)=>v+x*b[i],0),len=a=>Math.hypot(...a),unit=a=>mul(a,1/len(a)),cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]],freeze=a=>Object.freeze(a),mix=(a,b,t)=>add(mul(a,1-t),mul(b,t));
const POSITIONS=Object.freeze({observatory:[0,-49],habitat:[0,0],engineering:[51,0],commons:[-50,-7],greenhouse:[-52,44],orchard:[0,-66],fabrication:[67,0],'resource-loop':[0,0],'science-gallery':[-66,0],promenade:[69,65]});
function quaternionColumns(x,y,z){
 const [a,d,g]=x,[b,e,h]=y,[c,f,i]=z,tr=a+e+i;let q;
 if(tr>0){const s=Math.sqrt(tr+1)*2;q=[(h-f)/s,(c-g)/s,(d-b)/s,s/4]}
 else if(a>e&&a>i){const s=Math.sqrt(1+a-e-i)*2;q=[s/4,(b+d)/s,(c+g)/s,(h-f)/s]}
 else if(e>i){const s=Math.sqrt(1+e-a-i)*2;q=[(b+d)/s,s/4,(f+h)/s,(c-g)/s]}
 else{const s=Math.sqrt(1+i-a-e)*2;q=[(c+g)/s,(f+h)/s,s/4,(d-b)/s]}
 return freeze(unit(q));
}
function pose(module){
 const [x,z]=POSITIONS[module.id],cap=CAPS[MODULE_CAP[module.id]],radius=CAP_RADIUS+(module.deck==='B'?DECK_RADIAL_SPACING:0),position=freeze([x,ROTATION_CENTER[1]+cap.sign*Math.sqrt(radius*radius-x*x-z*z),z]),up=freeze(unit(sub(ROTATION_CENTER,position)));
 const right0=unit(sub([1,0,0],mul(up,up[0]))),forward0=cross(right0,up);
 let yaw=cap.sign===-1?0:Math.PI;
 if(module.id!==cap.hub){const p=module.portals[0],towards=sub([0,position[1],0],position),worldAngle=Math.atan2(dot(towards,forward0),dot(towards,right0));yaw=Math.atan2(p.z,p.x)-worldAngle;}
 const right=freeze(sub(mul(right0,Math.cos(yaw)),mul(forward0,Math.sin(yaw)))),forward=freeze(add(mul(right0,Math.sin(yaw)),mul(forward0,Math.cos(yaw))));
 return Object.freeze({id:module.id,deck:module.deck,radius,yaw,position,up,right,forward,quaternion:quaternionColumns(right,up,forward)});
}
export const MODULE_POSES=Object.freeze(Object.fromEntries(Object.values(MODULES).map(module=>[module.id,pose(module)])));
const getPose=id=>{const p=MODULE_POSES[typeof id==='string'?id:id.id];if(!p)throw Error('Unknown module pose');return p};
export function directionToWorld(id,d){const p=getPose(id);return add(add(mul(p.right,d[0]),mul(p.up,d[1])),mul(p.forward,d[2]));}
export function directionFromWorld(id,d){const p=getPose(id);return [dot(d,p.right),dot(d,p.up),dot(d,p.forward)];}
export function toWorld(id,local){return add(getPose(id).position,directionToWorld(id,local));}
export function fromWorld(id,world){return directionFromWorld(id,sub(world,getPose(id).position));}
export function portalDock(moduleId,portalId){
 const module=MODULES[moduleId],portal=module?.portals.find(p=>p.id===portalId);if(!portal)return null;
 const outwardLocal=freeze(unit([portal.x,0,portal.z])),thresholdLocal=freeze(add([portal.x,0,portal.z],mul(outwardLocal,PORTAL_ARCH_OFFSET))),threshold=freeze(toWorld(moduleId,thresholdLocal)),up=getPose(moduleId).up,outward=freeze(directionToWorld(moduleId,outwardLocal)),axisThreshold=freeze(add(threshold,mul(up,POD_AXIS_HEIGHT))),dockCenter=freeze(add(axisThreshold,mul(outward,POD_LENGTH/2)));
 return Object.freeze({moduleId,portalId,portal,outwardLocal,thresholdLocal,threshold,axisThreshold,up,outward,dockCenter});
}

// Canonical orientation of each solved edge follows MODULES registry order.
// [source straight, target straight, source Bezier handle, target handle,
//  smooth radial detour, smooth lateral detour] in metres. Straight terminal
// segments exceed the 4m symmetric pod length. These are deliberately not
// recalc-on-frame generated routes: the exact shared geometry is reproducible.
const ROUTE_PARAMETERS=Object.freeze(Object.fromEntries(CAP_LINKS.map(l=>[l.key,[4.25,4.25,l.kind==='tether'?80:l.key==='resource-loop|promenade'?14:9,l.kind==='tether'?80:l.key==='resource-loop|promenade'?14:9,0,0]])));
const keyFor=(a,b)=>Object.hasOwn(ROUTE_PARAMETERS,a+'|'+b)?a+'|'+b:b+'|'+a;
const sum=(...vectors)=>vectors.reduce((a,b)=>add(a,b),[0,0,0]);
function cubicGeometry(source,target,parameters){
 const [sa,sb,ca,cb,lift,shift]=parameters,A=source.axisThreshold,B=target.axisThreshold,S=add(A,mul(source.outward,sa)),T=add(B,mul(target.outward,sb)),P1=add(S,mul(source.outward,ca)),P2=add(T,mul(target.outward,cb)),u=source.portal.kind==='tether'?source.up:unit(add(source.up,target.up)),side=source.portal.kind==='tether'?[1,0,0]:unit(cross(sub(B,A),u)),W=add(mul(u,lift),mul(side,shift));
 function at(t){const v=1-t;return sum(mul(S,v**3),mul(P1,3*v*v*t),mul(P2,3*v*t*t),mul(T,t**3),mul(W,64*t**3*v**3));}
 function derivatives(t){const v=1-t,d1=sum(mul(sub(P1,S),3*v*v),mul(sub(P2,P1),6*v*t),mul(sub(T,P2),3*t*t),mul(W,64*(3*t*t-12*t**3+15*t**4-6*t**5))),d2=sum(mul(add(sub(P2,mul(P1,2)),S),6*v),mul(add(sub(T,mul(P2,2)),P1),6*t),mul(W,64*(6*t-36*t*t+60*t**3-30*t**4)));return {d1,d2};}
 // Bound speed on [0,1] with the cubic derivative's convex hull and a
 // conservative bound on the derivative of the smooth detour. Thus no sample
 // gap can exceed 18 cm even for nonuniformly parameterized(long) curves.
 const speedBound=3*Math.max(len(sub(P1,S)),len(sub(P2,P1)),len(sub(T,P2)))+6*len(W),count=Math.max(40,Math.ceil(speedBound/.18));
 return {sa,sb,at,derivatives,count};
}
// Axial guide: two smooth terminal bends and one straight shaft. The
// pressure cabin can rotate its own attitude independently of translation.
function tetherGeometry(source,target){
 const sa=4.25,sb=4.25,A=add(source.axisThreshold,mul(source.outward,sa)),B=add(target.axisThreshold,mul(target.outward,sb)),C=[0,36,38],D=[0,364,38],vertical=[0,1,0];
 function bezier(points){
  const evaluate=(ps,t)=>{const work=ps.map(p=>[...p]);for(let n=ps.length-1;n>0;n--)for(let i=0;i<n;i++)work[i]=mix(work[i],work[i+1],t);return work[0];};
  const derive=ps=>ps.slice(1).map((p,i)=>mul(sub(p,ps[i]),ps.length-1));
  const d1=derive(points),d2=derive(d1);
  return {at:t=>evaluate(points,t),derivatives:t=>({d1:evaluate(d1,t),d2:evaluate(d2,t)}),speedBound:Math.max(...d1.map(len))};
 }
 // Septic bends: the first and last four control points are collinear.
 // Curvature AND its arc-length derivative vanish at straight joins, even
 // though the cabin continues moving. Handles in metres preserve the
 // authored docking/shaft endpoints and conservative bend/guide clearance.
 const turn=(a,b,u,v,p,q)=>bezier([a,...p.map(h=>add(a,mul(u,h))),...q.slice().reverse().map(h=>sub(b,mul(v,h))),b]);
 const first=turn(A,C,source.outward,vertical,[2.7,5.2,21.4],[2.9,7.2,23.4]);
 const middle=bezier([C,mix(C,D,1/3),mix(C,D,2/3),D]);
 const last=turn(D,B,vertical,mul(target.outward,-1),[3.5,10.9,27.7],[3.3,4.2,20]),pieces=[first,middle,last];
 const choose=t=>{const n=Math.min(2,Math.floor(t*3));return [pieces[n],3*t-n];};
 // Each polynomial derivative is bounded by the convex hull of its
 // derivative controls; divisible by three so every join is a sample.
 return {sa,sb,count:3*Math.ceil(Math.max(...pieces.map(p=>p.speedBound))/.18),at(t){const [p,u]=choose(t);return p.at(u);},derivatives(t){const [p,u]=choose(t),{d1,d2}=p.derivatives(u);return {d1:mul(d1,3),d2:mul(d2,9)};}};
}
// Use one shared analytic arc for the pressure mesh, guide and car. The
// sampled mesh remains bounded by 18cm chords; the moving car no longer
// differentiates those chords. Three-point Gauss quadrature integrates
// speed on each small, exactly join-aligned interval.
function exactTetherArc(curve){
 const speed=t=>len(curve.derivatives(t).d1);
 const integrate=(a,b)=>{const m=(a+b)/2,h=(b-a)/2,q=h*Math.sqrt(3/5);return h*(5/9*speed(m-q)+8/9*speed(m)+5/9*speed(m+q));};
 const cumulative=[0],n=curve.count;
 for(let i=1;i<=n;i++){
  const next=cumulative.at(-1)+integrate((i-1)/n,i/n);
  if(!Number.isFinite(next)||next<=cumulative.at(-1))throw Error('Invalid tether arc interval');
  cumulative.push(next);
 }
 const total=cumulative.at(-1);
 function atDistance(d){
  const d0=Math.max(0,Math.min(total,d));
  if(d0===0||d0===total){const t=d0===0?0:1;return sample(curve.at(t),curve.derivatives(t).d1);}
  let lo=0,hi=n;while(hi-lo>1){const mid=(lo+hi)>>1;if(cumulative[mid]<=d0)lo=mid;else hi=mid;}
  const t0=lo/n,t1=hi/n;let l=t0,r=t1,t=t0+(t1-t0)*(d0-cumulative[lo])/(cumulative[hi]-cumulative[lo]);
  // Bounded bracketed Newton solving to a physical distance tolerance.
  // A bad inversion fails rather than silently snapping to a chord.
  for(let i=0;i<6;i++){
   const error=cumulative[lo]+integrate(t0,t)-d0;
   if(Math.abs(error)<1e-10)return sample(curve.at(t),curve.derivatives(t).d1);
   if(error>0)r=t;else l=t;const next=t-error/speed(t);t=next>l&&next<r?next:(l+r)/2;
  }
  if(Math.abs(cumulative[lo]+integrate(t0,t)-d0)>1e-9)throw Error('Tether arc inversion did not converge');
  return sample(curve.at(t),curve.derivatives(t).d1);
 }
 return Object.freeze({cumulative:freeze(cumulative),length:total,atDistance});
}
function exactRouteArc(curveArc,front,back){
 const a=Math.max(1,Math.ceil(front/.18)),b=Math.max(1,Math.ceil(back/.18));
 return freeze([...Array.from({length:a},(_,i)=>front*i/a),...curveArc.cumulative.map(x=>front+x),...Array.from({length:b},(_,i)=>front+curveArc.length+back*(i+1)/b)]);
}
const reversedArc=arc=>freeze([...arc].reverse().map(s=>arc.at(-1)-s));
const sample=(point,tangent)=>Object.freeze({point:freeze([...point]),tangent:freeze(unit(tangent))});
function lineSamples(a,b,tangent,includeEnd=true){const steps=Math.max(1,Math.ceil(len(sub(b,a))/.18));return Array.from({length:steps+(includeEnd?1:0)},(_,i)=>sample(mix(a,b,i/steps),tangent));}
function arcTable(samples){const cumulative=[0];for(let i=1;i<samples.length;i++)cumulative.push(cumulative.at(-1)+len(sub(samples[i].point,samples[i-1].point)));return freeze(cumulative);}
function canonicalRoute(key){
 const [sourceId,targetId]=key.split('|'),source=MODULES[sourceId],target=MODULES[targetId],portal=source.portals.find(p=>p.destination===targetId),returnPortal=target.portals.find(p=>p.destination===sourceId);if(!portal||!returnPortal)throw Error('Non-reciprocal station doorway');
 const sourceDock=portalDock(sourceId,portal.id),targetDock=portalDock(targetId,returnPortal.id),parameters=freeze([...ROUTE_PARAMETERS[key]]),curve=portal.kind==='tether'?tetherGeometry(sourceDock,targetDock):cubicGeometry(sourceDock,targetDock,parameters),start=curve.at(0),end=curve.at(1),reverseOut=mul(targetDock.outward,-1),bend=[];
 for(let i=0;i<=curve.count;i++){const t=i/curve.count;bend.push(sample(curve.at(t),curve.derivatives(t).d1));}
 const pressureSamples=freeze([...lineSamples(sourceDock.axisThreshold,start,sourceDock.outward,false),...bend,...lineSamples(end,targetDock.axisThreshold,reverseOut,true).slice(1)]),travelSamples=freeze([...lineSamples(sourceDock.dockCenter,start,sourceDock.outward,false),...bend,...lineSamples(end,targetDock.dockCenter,reverseOut,true).slice(1)]);
 const tetherArc=portal.kind==='tether'?exactTetherArc(curve):null;
 const pressureArc=tetherArc?exactRouteArc(tetherArc,curve.sa,curve.sb):arcTable(pressureSamples),arc=tetherArc?exactRouteArc(tetherArc,curve.sa-POD_LENGTH/2,curve.sb-POD_LENGTH/2):arcTable(travelSamples);
 if(pressureArc.length!==pressureSamples.length||arc.length!==travelSamples.length)throw Error('Route arc/sample mismatch');
 return Object.freeze({key,source:sourceId,target:targetId,sourceId,targetId,portalId:portal.id,targetPortalId:returnPortal.id,sourceName:source.name,targetName:target.name,sourceDeck:source.deck,targetDeck:target.deck,kind:portal.kind,cross:source.deck!==target.deck,arrival:Object.freeze({...portal.arrival}),deckDelta:target.floorY-source.floorY,tetherSeparation:TETHER_SEPARATION,
  sourceDock,targetDock,parameters,...(tetherArc?{tetherArc,tetherReversed:false}:{}),pressureSamples,travelSamples,pressurePoints:freeze(pressureSamples.map(s=>s.point)),points:freeze(travelSamples.map(s=>s.point)),pressureArc,arc,pressureLength:pressureArc.at(-1),length:arc.at(-1),start:sourceDock.dockCenter,end:targetDock.dockCenter,sourceStraight:curve.sa,targetStraight:curve.sb,curveDerivatives:curve.derivatives});
}
function invertRoute(route){
 const source=MODULES[route.target],target=MODULES[route.source],portal=source.portals.find(p=>p.id===route.targetPortalId),reverse=samples=>freeze([...samples].reverse().map(s=>sample(s.point,mul(s.tangent,-1)))),pressureSamples=reverse(route.pressureSamples),travelSamples=reverse(route.travelSamples),pressureArc=route.tetherArc?reversedArc(route.pressureArc):arcTable(pressureSamples),arc=route.tetherArc?reversedArc(route.arc):arcTable(travelSamples);
 return Object.freeze({...route,source:source.id,target:target.id,sourceId:source.id,targetId:target.id,portalId:portal.id,targetPortalId:route.portalId,sourceName:source.name,targetName:target.name,sourceDeck:source.deck,targetDeck:target.deck,arrival:Object.freeze({...portal.arrival}),deckDelta:target.floorY-source.floorY,sourceDock:route.targetDock,targetDock:route.sourceDock,...(route.tetherArc?{tetherReversed:true}:{}),pressureSamples,travelSamples,pressurePoints:freeze(pressureSamples.map(s=>s.point)),points:freeze(travelSamples.map(s=>s.point)),pressureArc,arc,pressureLength:pressureArc.at(-1),length:arc.at(-1),start:route.end,end:route.start,sourceStraight:route.targetStraight,targetStraight:route.sourceStraight,curveDerivatives:t=>{const {d1,d2}=route.curveDerivatives(1-t);return {d1:mul(d1,-1),d2};}});
}
const ROUTES=Object.freeze(Object.fromEntries(Object.keys(ROUTE_PARAMETERS).map(key=>[key,canonicalRoute(key)])));
const REVERSED=Object.freeze(Object.fromEntries(Object.entries(ROUTES).map(([key,r])=>[key,invertRoute(r)])));
export function physicalRoute(sourceId,portalId){const source=MODULES[sourceId],portal=source?.portals.find(p=>p.id===portalId);if(!portal)return null;const key=keyFor(sourceId,portal.destination),route=ROUTES[key];if(!route)return null;return route.source===sourceId?route:REVERSED[key];}
export const uniquePhysicalRoutes=()=>Object.values(ROUTES);
function atFraction(route,fraction,pressure){
 const f=Number.isFinite(fraction)?Math.max(0,Math.min(1,fraction)):0,samples=pressure?route.pressureSamples:route.travelSamples,arc=pressure?route.pressureArc:route.arc,total=arc.at(-1),distance=total*f;
 if(f===0||f===1){const s=samples[f===0?0:samples.length-1],dock=f===0?route.sourceDock:route.targetDock;return {point:[...s.point],tangent:[...s.tangent],up:[...dock.up],cabinFacing:[...s.tangent],distance};}
 let point,tangent;
 if(route.tetherArc){
  const front=route.sourceStraight-(pressure?0:POD_LENGTH/2),back=route.targetStraight-(pressure?0:POD_LENGTH/2);
  if(distance<=front){point=add(samples[0].point,mul(route.sourceDock.outward,distance));tangent=[...route.sourceDock.outward];}
  else if(distance>=total-back){point=add(samples.at(-1).point,mul(route.targetDock.outward,total-distance));tangent=mul(route.targetDock.outward,-1);}
  else{const x=distance-front,s=route.tetherArc.atDistance(route.tetherReversed?route.tetherArc.length-x:x);point=[...s.point];tangent=mul(s.tangent,route.tetherReversed?-1:1);}
 }else{
  let lo=0,hi=arc.length-1;while(hi-lo>1){const mid=(lo+hi)>>1;if(arc[mid]<=distance)lo=mid;else hi=mid;}
  const t=(distance-arc[lo])/(arc[hi]-arc[lo]);point=mix(samples[lo].point,samples[hi].point,t);tangent=unit(mix(samples[lo].tangent,samples[hi].tangent,t));
 }
 // Respect exact endpoint up vectors and continuously converge to radial-up
 // during motion. Project onto the tangent-normal plane to preserve a rigid
 // pod frame; reversal returns the same up and negated travel tangent.
 let approximate=unit(sub(ROTATION_CENTER,point));const terminalBlend=Math.min(2,route.length/4),d=Math.min(distance,total-distance);
 if(d<terminalBlend){const dock=distance<total/2?route.sourceDock:route.targetDock;approximate=unit(mix(dock.up,approximate,d/terminalBlend));}
 if(route.kind==='tether'){
  const reverse=route.source!=='habitat',g=reverse?1-f:f,a=reverse?route.targetDock:route.sourceDock,b=reverse?route.sourceDock:route.targetDock,r=Math.max(0,Math.min(1,(g-.28)/.44)),e=r*r*r*(r*(6*r-15)+10),angle=Math.PI*e,axis=unit(cross(a.up,a.outward));
  const rotate=v=>sum(mul(v,Math.cos(angle)),mul(cross(axis,v),Math.sin(angle)),mul(axis,dot(axis,v)*(1-Math.cos(angle))));
  const up=unit(rotate(a.up)),cabinFacing=mul(unit(rotate(a.outward)),reverse?-1:1);return {point,tangent,up,cabinFacing,distance};
 }
 const up=unit(sub(approximate,mul(tangent,dot(tangent,approximate))));return {point,tangent,up,distance};
}
export const routeSample=(route,fraction)=>{const s=atFraction(route,fraction,false);return {...s,gRatio:centrifugalGravity(s.point)};};
export const pressureSample=(route,fraction)=>atFraction(route,fraction,true);
// Co-rotating frame spins around z, as the existing physical sky does.
// Guide offset parallel to that axis does not introduce centrifugal g at
// the center. Ratio is relative to the nominal 200m 1g reference.
export function centrifugalGravity(point){return Math.hypot(point[0]-ROTATION_CENTER[0],point[1]-ROTATION_CENTER[1])/CAP_RADIUS;}
export function tetherMidpointFraction(route){if(route.kind!=='tether')throw Error('Not an axial tether route');let lo=0,hi=1;for(let i=0;i<50;i++){const p=(lo+hi)/2,s=routeSample(route,p);if((s.point[1]<ROTATION_CENTER[1])===(route.source==='habitat'))lo=p;else hi=p;}return (lo+hi)/2;}

// Real rendered rail follows the shared guide geometry with bounded chord
// sagitta, keeping its 170mm outer radius inside the actual 180mm collar.
export function guideRailPoints(route){if(route.kind!=='tether')throw Error('Not the tether guide');const count=Math.ceil(route.pressureLength/GUIDE_SAMPLE_STEP);return Array.from({length:count+1},(_,i)=>{const p=pressureSample(route,i/count).point;return [p[0]+GUIDE_OFFSET,p[1],p[2]];});}
