// Deterministic station-frame camera math for the inward observation view.
// +Y is inward; +X is screen right and -Z is screen up.
import {Quaternion} from 'three';
import {clamp} from './controls.js';
import {SEPARATION_M} from './rotation-physics.js';
import {fromWorld} from './station-physical-layout.js';
export const SCOPE_MIN_LENS=.25,SCOPE_MAX_LENS=1,SCOPE_TRANSITION_MS=1600;
export const SKYLIGHT_EYE=Object.freeze([.42,1.45,.55]);
export const SCOPE_UP=Object.freeze([0,0,-1]);
export const SKYLIGHT_TARGET=Object.freeze(fromWorld('observatory',[0,SEPARATION_M,0]));
export const scopeNeutral=()=>({x:0,y:0,lens:1});
export const wideFov=aspect=>aspect<.8?72:aspect<1.25?64:54;
export const scopeFov=(lens,aspect)=>16+(wideFov(aspect)-16)*(clamp(lens,SCOPE_MIN_LENS,1)-SCOPE_MIN_LENS)/(1-SCOPE_MIN_LENS);
const rad=degrees=>degrees*Math.PI/180;
export function scopeLimits(lens,aspect){
 const vf=rad(scopeFov(lens,aspect)),hf=2*Math.atan(Math.tan(vf/2)*Math.max(.3,aspect));
 // Preserve the counterweight within frame when aiming, while keeping rays
 // through the real central pressure-glass aperture.
 // The central structural hub is off-axis from the nonuniform Observatory shell.
 const apertureY=4.36,apertureRadius=1.52,depth=apertureY-SKYLIGHT_EYE[1],f=depth/(SKYLIGHT_TARGET[1]-SKYLIGHT_EYE[1]);
 const px=SKYLIGHT_EYE[0]+f*(SKYLIGHT_TARGET[0]-SKYLIGHT_EYE[0]),pz=SKYLIGHT_EYE[2]+f*(SKYLIGHT_TARGET[2]-SKYLIGHT_EYE[2]);
 const apertureLimit=Math.atan(Math.max(.015,apertureRadius-Math.hypot(px,pz))/depth);
 return Math.min(rad(13),hf*.33,vf*.33,apertureLimit);
}
export function adjustScope(state,dx,dy,lens,aspect){
 const nextLens=clamp(Number.isFinite(lens)?lens:state.lens,SCOPE_MIN_LENS,1);
 let x=state.x+(Number.isFinite(dx)?dx:0)*nextLens,y=state.y+(Number.isFinite(dy)?dy:0)*nextLens;
 const length=Math.hypot(x,y),limit=scopeLimits(nextLens,aspect);
 if(length>limit){x=x*limit/length;y=y*limit/length;}
 return {x,y,lens:nextLens};
}
export function scopePose(state,aspect){
 const {x,y,lens}=adjustScope(state,0,0,state.lens,aspect),d=SKYLIGHT_TARGET[1]-SKYLIGHT_EYE[1];
 return {position:[...SKYLIGHT_EYE],target:[SKYLIGHT_TARGET[0]+Math.tan(x)*d,SKYLIGHT_TARGET[1],SKYLIGHT_TARGET[2]-Math.tan(y)*d],up:[...SCOPE_UP],fov:scopeFov(lens,aspect)};
}
export function progress(start,now,duration=SCOPE_TRANSITION_MS){
 return clamp((now-start)/duration,0,1);
}
// Quintic smootherstep: both velocity and acceleration tend to zero at the
// endpoints. One eased fraction drives path distance, attitude and optics.
export const easing=t=>{t=clamp(t,0,1);return clamp(t*t*t*(t*(t*6-15)+10),0,1);};
const mix=(a,b,t)=>a.map((v,i)=>v+(b[i]-v)*t);
const distance=(a,b)=>Math.hypot(...a.map((v,i)=>v-b[i]));
const EPS=1e-8,CLEARANCE=5.5,ROUND_RADIUS=.85;
const curvePoint=(a,b,c,t)=>mix(mix(a,b,t),mix(b,c,t),t);
// Rounded lift / traverse / descend corridor. All lateral travel, including
// rounded corners, stays at or above the original 5.5m equipment clearance.
// Quadratic corners have matching line tangents; their sampled arc-length
// table prevents the camera stopping or changing speed at the waypoints.
function transitionPath(start,end){
 const height=Math.max(CLEARANCE+ROUND_RADIUS+.15,start[1],end[1]);
 const points=[start,[start[0],height,start[2]],[end[0],height,end[2]],end]
   .filter((p,i,a)=>i===0||distance(p,a[i-1])>EPS);
 const samples=[points[0]];
 for(let i=1;i+1<points.length;i++){
  const prev=points[i-1],corner=points[i],next=points[i+1];
  const before=distance(prev,corner),after=distance(corner,next);
  const trim=Math.min(ROUND_RADIUS,before*.38,after*.38);
  if(trim<EPS){samples.push(corner);continue;}
  const a=mix(corner,prev,trim/before),b=mix(corner,next,trim/after);
  samples.push(a);
  for(let j=1;j<=32;j++)samples.push(curvePoint(a,corner,b,j/32));
 }
 samples.push(points.at(-1));
 let total=0;const lengths=[0];
 for(let i=1;i<samples.length;i++){total+=distance(samples[i],samples[i-1]);lengths.push(total);}
 return {samples,lengths,total};
}
// Distance fraction, not clock time. Degenerate paths remain finite. The same
// corridor works in either direction and starts from the last rendered pose
// when the player reverses a flight.
export function transitionPosition(start,end,fraction){
 if(fraction<=0)return [...start];if(fraction>=1)return [...end];
 if(Math.hypot(start[0]-end[0],start[2]-end[2])<EPS)return mix(start,end,fraction);
 const {samples,lengths,total}=transitionPath(start,end);
 if(total<EPS)return [...end];
 const d=total*fraction;
 for(let i=1;i<lengths.length;i++)if(d<=lengths[i]&&lengths[i]>lengths[i-1])
   return mix(samples[i-1],samples[i],(d-lengths[i-1])/(lengths[i]-lengths[i-1]));
 return [...end];
}
// Fixed-duration reference retained for the exact pre-repair trajectory tests.
// Live camera motion uses the clearance-aware controller below.
export function transitionSample(start,end,started,now,reducedMotion=false){
 const t=reducedMotion?1:progress(started,now),blend=easing(t);
 return {position:transitionPosition(start,end,blend),blend,complete:t>=1};
}

// Authored camera-space motion budgets, not physical vehicle or human comfort
// limits. The independent quintic lateral/height channels are C2 at joins;
// movement above the equipment clearance overlaps lift and descent rather
// than traversing a short high-curvature rounded corner at constant speed.
export const SCOPE_FLIGHT=Object.freeze({clearance:CLEARANCE,peakSpeed:12.5,peakAcceleration:65,
 peakAngularSpeed:2.05,peakAngularAcceleration:5.5,peakFovSpeed:55,peakFovAcceleration:180,
 visibleAdvanceMs:75,brakeMs:450,retargetBrakeMs:250,retargetMinMs:200,retargetPosition:.10,retargetAngle:.03,retargetFov:.75,retargetOpticalBudget:.25,minDurationMs:550});
const PEAK_EASE_V=1.875,PEAK_EASE_A=5.774;
const qFrom=pose=>new Quaternion().fromArray(pose.quaternion).normalize();
const poseCopy=pose=>({position:[...pose.position],quaternion:[...pose.quaternion],fov:pose.fov});
function inverseEase(value){
 let lo=0,hi=1;const x=clamp(value,0,1);
 for(let i=0;i<40;i++){const mid=(lo+hi)/2;if(easing(mid)<x)lo=mid;else hi=mid;}
 return (lo+hi)/2;
}
const between=(t,from,to)=>easing((t-from)/(to-from));
const channelBounds=(delta,span)=>span>0?[PEAK_EASE_V*Math.abs(delta)/span,PEAK_EASE_A*Math.abs(delta)/(span*span)]:[0,0];
function flightCurve(start,end){
 const lateral=Math.hypot(end[0]-start[0],end[2]-start[2]);
 // Direct vertical motion is safe even below the equipment envelope;
 // a direct diagonal is safe only when both endpoints are above it.
 if(lateral<EPS||Math.min(start[1],end[1])>=CLEARANCE){
  const bounds=channelBounds(distance(start,end),1);
  return {at:t=>mix(start,end,easing(t)),speedBound:bounds[0],accelerationBound:bounds[1]};
 }
 const height=Math.max(CLEARANCE+1.25,start[1],end[1]),lift=height-start[1],drop=height-end[1];
 const liftEnd=.38,dropStart=.62;
 // Margin covers even one maximum visible frame displacement: sampled
 // rendered endpoints straddling lateral start/end remain above clearance.
 // Lateral speed is exactly zero before/after these times.
 const threshold=CLEARANCE+SCOPE_FLIGHT.peakSpeed*SCOPE_FLIGHT.visibleAdvanceMs/1000+.005;
 const first=start[1]>=threshold?0:liftEnd*inverseEase((threshold-start[1])/lift);
 const last=end[1]>=threshold?1:dropStart+(1-dropStart)*inverseEase((height-threshold)/drop);
 const xz=channelBounds(lateral,last-first),up=channelBounds(lift,liftEnd),down=channelBounds(drop,1-dropStart);
 return {at(t){
  const x=between(t,first,last),y=t<=liftEnd?start[1]+lift*between(t,0,liftEnd):t>=dropStart?height-drop*between(t,dropStart,1):height;
  return [start[0]+(end[0]-start[0])*x,y,start[2]+(end[2]-start[2])*x];
 },speedBound:Math.hypot(xz[0],Math.max(up[0],down[0])),accelerationBound:Math.hypot(xz[1],Math.max(up[1],down[1]))};
}
export function makeScopeSegment(start,target,{responsiveOptics=false}={}){
 const from=poseCopy(start),to=poseCopy(target),curve=flightCurve(from.position,to.position);
 const angle=qFrom(from).angleTo(qFrom(to)),fov=Math.abs(to.fov-from.fov),b=SCOPE_FLIGHT;
 const spatial=Math.max(b.minDurationMs/1000,curve.speedBound/b.peakSpeed,Math.sqrt(curve.accelerationBound/b.peakAcceleration));
 const optical=Math.max(b.minDurationMs/1000,
  PEAK_EASE_V*angle/b.peakAngularSpeed,Math.sqrt(PEAK_EASE_A*angle/b.peakAngularAcceleration),
  PEAK_EASE_V*fov/b.peakFovSpeed,Math.sqrt(PEAK_EASE_A*fov/b.peakFovAcceleration));
 const duration=Math.ceil(Math.max(spatial,optical)*1000);
 // Initial and reversal shots remain synchronized. For a deliberate live
 // aim/lens retarget, the optical channel may settle earlier within its own
 // slew/acceleration bounds instead of lagging a long remaining flight.
 return {from,to,curve,duration,opticsDuration:responsiveOptics?Math.ceil(optical*1000):duration};
}
export function sampleScopeSegment(segment,elapsed){
 const t=clamp(elapsed/segment.duration,0,1),blend=easing(elapsed/segment.opticsDuration);
 if(t===0)return poseCopy(segment.from);if(t===1)return poseCopy(segment.to);
 return {position:segment.curve.at(t),quaternion:qFrom(segment.from).slerp(qFrom(segment.to),blend).toArray(),fov:segment.from.fov+(segment.to.fov-segment.from.fov)*blend};
}
export function startScopeFlight(current,now){
 return {pose:poseCopy(current),segment:null,elapsed:0,lastNow:now,brake:null,redirect:false};
}
export function rebaseScopeFlight(state,now){
 return {...state,lastNow:Number.isFinite(now)?Math.max(state.lastNow,now):state.lastNow};
}
export function redirectScopeFlight(state){
 return {...state,redirect:true};
}
function goalChanged(old,target){
 const b=SCOPE_FLIGHT;
 return distance(old.position,target.position)>b.retargetPosition||qFrom(old).angleTo(qFrom(target))>b.retargetAngle||Math.abs(old.fov-target.fov)>b.retargetFov;
}
const brakeAdvance=s=>s-(s**6-3*s**5+2.5*s**4);
// Small optical look/lens response begins during a live-input brake. Freeze
// that first optical goal for this short patch; subsequent input is coalesced
// for the next segment. Eased blending has zero first/second derivatives at
// both ends, respects the valid FOV interval, and does not alter translation.
function brakeOptics(segment,start,duration,target){
 const b=SCOPE_FLIGHT,seconds=duration/1000,from=sampleScopeSegment(segment,start),to=sampleScopeSegment(segment,start+duration/2);
 // Fix the world-relative correction at the brake endpoint. Re-selecting a
 // shortest arc against the moving base quaternion each frame can flip the
 // interpolation direction across 180 degrees even when position is smooth.
 const rotationDelta=qFrom(target).multiply(qFrom(to).invert()).normalize();
 if(rotationDelta.w<0)rotationDelta.set(-rotationDelta.x,-rotationDelta.y,-rotationDelta.z,-rotationDelta.w);
 const angle=new Quaternion().angleTo(rotationDelta);
 const fov=Math.abs(from.fov-target.fov)+Math.abs(from.fov-to.fov);
 const fraction=(gap,maxV,maxA)=>gap<EPS?0:Math.min(.20,b.retargetOpticalBudget*maxV*seconds/(PEAK_EASE_V*gap),b.retargetOpticalBudget*maxA*seconds*seconds/(PEAK_EASE_A*gap));
 return {target:poseCopy(target),rotationDelta:rotationDelta.toArray(),angle:fraction(angle,b.peakAngularSpeed,b.peakAngularAcceleration),fov:fraction(fov,b.peakFovSpeed,b.peakFovAcceleration)};
}
function applyBrakeOptics(pose,optics,t){
 if(!optics)return pose;
 const blend=easing(t),offset=new Quaternion().slerp(new Quaternion().fromArray(optics.rotationDelta),optics.angle*blend);
 return {...pose,quaternion:offset.multiply(qFrom(pose)).normalize().toArray(),
  fov:pose.fov+(optics.target.fov-pose.fov)*optics.fov*blend};
}

export function advanceScopeFlight(previous,target,now,{visible=true,reducedMotion=false}={}){
 const state=rebaseScopeFlight(previous,now),b=SCOPE_FLIGHT,dt=visible?Math.min(b.visibleAdvanceMs,state.lastNow-previous.lastNow):0;
 if(reducedMotion)return {state:null,pose:poseCopy(target),complete:true};
 if(!visible)return {state,pose:state.pose,complete:false};
 if(!state.segment){state.segment=makeScopeSegment(state.pose,target);state.elapsed=0;state.redirect=false;}
 else if(!state.brake&&(state.redirect||state.elapsed>=b.retargetMinMs&&goalChanged(state.segment.to,target))){
  // Preserve the last rendered trajectory and its first/second derivatives.
  // Reversal has a 450ms brake; live input retargets use 250ms and responsive
  // optics. Integrating a quintic clock rate from 1 to 0 advances the old
  // route by at most half the brake duration. If it ends sooner, settle there.
  const redirect=state.redirect,duration=redirect?b.brakeMs:b.retargetBrakeMs;
  const remaining=state.segment.duration-state.elapsed;
  if(state.elapsed===0){state.segment=makeScopeSegment(state.pose,target,{responsiveOptics:!redirect});state.redirect=false;}
  else if(remaining>duration/2){state.brake={start:state.elapsed,elapsed:0,duration,redirect,optics:redirect?null:brakeOptics(state.segment,state.elapsed,duration,target)};state.redirect=false;}
 }
 if(state.brake){
  const brake={...state.brake,elapsed:Math.min(state.brake.duration,state.brake.elapsed+dt)},s=brake.elapsed/brake.duration;
  state.elapsed=brake.start+brake.duration*brakeAdvance(s);state.pose=applyBrakeOptics(sampleScopeSegment(state.segment,state.elapsed),brake.optics,s);state.brake=brake;
  if(s===1){
   state.segment=makeScopeSegment(state.pose,target,{responsiveOptics:!(brake.redirect||state.redirect)});state.elapsed=0;state.brake=null;state.redirect=false;
  }
  return {state,pose:state.pose,complete:false};
 }
 state.elapsed=Math.min(state.segment.duration,state.elapsed+dt);state.pose=sampleScopeSegment(state.segment,state.elapsed);
 if(state.elapsed===state.segment.duration){
  if(goalChanged(state.segment.to,target)){
   state.segment=makeScopeSegment(state.pose,target,{responsiveOptics:!state.redirect});state.elapsed=0;state.redirect=false;
   return {state,pose:state.pose,complete:false};
  }
  return {state:null,pose:state.pose,complete:true};
 }
 return {state,pose:state.pose,complete:false};
}
