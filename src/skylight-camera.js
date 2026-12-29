// Deterministic station-frame camera math for the inward observation view.
// +Y is inward; +X is screen right and -Z is screen up.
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
export function transitionSample(start,end,started,now,reducedMotion=false){
 const t=reducedMotion?1:progress(started,now),blend=easing(t);
 return {position:transitionPosition(start,end,blend),blend,complete:t>=1};
}
