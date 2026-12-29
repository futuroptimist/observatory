// Deterministic cabin close-up choreography: all distances are local metres.
// Grip dimensions are calibrated against the original named GLB triangle
// geometry at the existing rig's .8 scale, not an invented claw proxy.
import {crabPose,neutralState} from './crab-animation.js';
export const TRANSIT_CRAB_SCALE=.8;
export const TRANSIT_RAIL=Object.freeze({x:-.8855198172010794,y:.435,zFront:-1.22,zBack:-.66,radius:.0267});
export const TRANSIT_GRIP=Object.freeze({yaw:.12,roll:-.10,pinch:.05,openPinch:-.52});
export const TRANSIT_CABIN=Object.freeze({halfWidth:1.68,zFront:-1.45,zBack:2.55,wallHeight:2.02});
const clamp=t=>Math.max(0,Math.min(1,Number.isFinite(t)?t:0));
const smooth=t=>{t=clamp(t);return t*t*t*(t*(6*t-15)+10)};
const lerp=(a,b,t)=>a+(b-a)*t;
const neutral=()=>crabPose(neutralState());
const gripPose=(pinch=TRANSIT_GRIP.pinch)=>{
 const p=neutral();Object.assign(p.arms[0],{yaw:TRANSIT_GRIP.yaw,roll:TRANSIT_GRIP.roll,pinch});return p;
};
function walk(distance,u,strength=1){
 u=clamp(u);const stride=strength*Math.sin(Math.PI*u)**2;
 return crabPose({phase:distance*13,time:0,stride,greeting:0});
}
function shortApproach(distance,u,pinch){
 const p=gripPose(pinch),g=walk(distance,u,.47);p.legs=g.legs;return p;
}
function armReach(t,reverse=false){
 const k=smooth(reverse?1-t:t),p=neutral();
 Object.assign(p.arms[0],{yaw:TRANSIT_GRIP.yaw*k,roll:TRANSIT_GRIP.roll*k,pinch:TRANSIT_GRIP.openPinch*k});return p;
}
function result(phase,progress,stage,position,yaw,pose,gripping=false){
 return {phase,progress,stage,position,yaw,pose,gripping,leftPinch:pose.arms[0].pinch};
}
export function crabTransitPose(phase,progress,{kind='hatch',deckDelta=0}={}){
 const t=clamp(progress),open=TRANSIT_GRIP.openPinch,closed=TRANSIT_GRIP.pinch;
 if(phase==='board'){
  if(t<.52){const u=t/.52,d=1.08*smooth(u);return result(phase,t,'boarding',[0,0,1.28-d],0,walk(d,u));}
  if(t<.68){const u=(t-.52)/.16;return result(phase,t,'opening-claw',[0,0,.20],0,armReach(u));}
  if(t<.86){const u=(t-.68)/.18,d=.20*smooth(u);return result(phase,t,'reaching-rail',[0,0,.20-d],0,shortApproach(d,u,open));}
  const u=smooth((t-.86)/.14),p=gripPose(lerp(open,closed,u));return result(phase,t,t===1?'gripped':'closing-claw',[0,0,0],0,p,t===1);
 }
 if(phase==='brace'){
  // Anchored torso/left arm maintain exact grip world pose. A lift warrants a
  // wider planted stance and slightly stronger weight cue, without sliding
  // the holding claw or adding fictitious acceleration to gameplay state.
  const p=gripPose(),a=Math.sin(Math.PI*t)**2,strength=kind==='lift'?.11:.045;
  for(const l of p.legs){l.hipYaw=(l.i===1?1-l.sign*.25:l.i===0?-.5:.6)*l.sign*strength*a;
   if(kind==='tether'){const zeroG=Math.sin(Math.PI*t)**10;l.hipRoll=l.sign*.42*zeroG;l.kneeRoll=-l.sign*.60*zeroG;}
  }
  p.arms[1].roll=(kind==='lift'?.07:.035)*a*(deckDelta<0?-1:1);
  p.arms[1].yaw=.035*a;p.blink=1-.38*a**3;
  return result(phase,t,'braced',[0,0,0],0,p,true);
 }
 if(phase==='exit'){
  if(t<.20){const u=smooth(t/.20);return result(phase,t,t===0?'gripped':'releasing',[0,0,0],0,gripPose(lerp(closed,open,u)),t===0);}
  if(t<.38){const u=(t-.20)/.18,d=.20*smooth(u);return result(phase,t,'withdrawing',[0,0,d],0,shortApproach(d,u,open));}
  if(t<.50){const u=(t-.38)/.12;return result(phase,t,'returning-claw',[0,0,.20],0,armReach(u,true));}
  const u=(t-.50)/.50,d=1.40*smooth(u),yaw=Math.PI*smooth(Math.min(1,u/.38));
  return result(phase,t,t===1?'disembarked':'disembarking',[0,0,.20+d],yaw,walk(d,u));
 }
 throw Error('Unknown crab transit phase '+phase);
}
// Smooth, aspect-safe camera looking into the open side of the pressure
// cabin. Grip endpoint is identical across all three shots; no abrupt
// position-before-attitude settling.
export function crabTransitCamera(phase,progress,aspect=1){
 const t=clamp(progress),a=Math.max(.30,Math.min(4,Number.isFinite(aspect)&&aspect>0?aspect:1));
 let relax=phase==='brace'?0:phase==='board'?1-smooth(t):phase==='exit'?smooth(t):null;
 if(relax===null)throw Error('Unknown crab transit phase '+phase);
 const fov=44,fit=Math.max(3.20,1.38/(Math.tan(fov*Math.PI/360)*a)),aim=[-.06,.68,.35*relax];
 const position=[.35+.38*relax,aim[1]+1.14+.26*relax,aim[2]-fit-.36*relax];
 return {position,aim,fov,aspect:a};
}
