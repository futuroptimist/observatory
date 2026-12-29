// Coordinate convention: +Y points inward toward the system barycenter;
// +Z is the spin axis and +X is tangential. Deck A floor is the nominal
// 200 m radial datum. All scene dimensions and jump heights use meters.
export const SEPARATION_M=400;
export const NOMINAL_RADIUS_M=SEPARATION_M/2;
export const NOMINAL_GRAVITY=9.80665;
export const OMEGA=Math.sqrt(NOMINAL_GRAVITY/NOMINAL_RADIUS_M);
export const PERIOD=2*Math.PI/OMEGA;
export const RPM=60/PERIOD;
export const NOMINAL_TANGENTIAL_SPEED=OMEGA*NOMINAL_RADIUS_M;
export const JUMP_SPEED=Math.sqrt(2*NOMINAL_GRAVITY);
export const groundGravity=(floorY=0)=>OMEGA*OMEGA*(NOMINAL_RADIUS_M-floorY);
export const grounded=()=>({airborne:false,time:0,height:0});
export function stepJump(state,dt,request=false,floorY=0){
 const g=groundGravity(floorY);
 const frame=Math.max(0,Math.min(.075,Number.isFinite(dt)?dt:0));
 if(!state.airborne&&!request)return grounded();
 // A request in midair never resets the trajectory. Landing does not
 // automatically consume a held request: callers provide rising edges.
 const t=(state.airborne?state.time:0)+frame;
 const h=JUMP_SPEED*t-.5*g*t*t;
 if(t>=2*JUMP_SPEED/g||h<0)return grounded();
 return {airborne:true,time:t,height:Math.max(0,h)};
}
export function nextInertialAngle(angle,elapsed,reduced=false){
 if(reduced||!Number.isFinite(elapsed)||elapsed<=0)return angle;
 // Counter-rotate far scenery; the co-rotating station, aperture, tether
 // and opposite mass never inherit this transform.
 return (angle-OMEGA*elapsed)%(2*Math.PI);
}
export function pressedPadButton(p,index){const b=p?.connected?p.buttons?.[index]:null;return Boolean(b?.pressed||b?.value>.6);}
