// Camera path in common local metre coordinates. The existing camera pose at
// departure and canonical reset pose at arrival are exact endpoints.
import * as T from 'three';
import {travelEase} from './travel-sequence.js';
import {wideFov} from '../../../src/skylight-camera.js';
export const EXTERIOR_CAMERA_CLEARANCE=16;
const v=x=>new T.Vector3(...x);
const dist=(a,b)=>Math.hypot(...a.map((x,i)=>x-b[i]));
const mix=(a,b,t)=>a.map((x,i)=>x+(b[i]-x)*t);
const EPS=1e-8;
export function clearanceCurve(start,end,clearance=EXTERIOR_CAMERA_CLEARANCE){
 const trimRadius=2.8,height=Math.max(clearance+trimRadius+.2,start[1],end[1]);
 const points=[start,[start[0],height,start[2]],[end[0],height,end[2]],end].filter((p,i,a)=>i===0||dist(p,a[i-1])>EPS);
 const samples=[points[0]];
 for(let i=1;i+1<points.length;i++){
  const prev=points[i-1],corner=points[i],next=points[i+1],before=dist(prev,corner),after=dist(corner,next),trim=Math.min(trimRadius,before*.35,after*.35);
  if(trim<EPS){samples.push(corner);continue;}
  const a=mix(corner,prev,trim/before),b=mix(corner,next,trim/after);
  samples.push(a);for(let j=1;j<=40;j++){const p=j/40;samples.push(mix(mix(a,corner,p),mix(corner,b,p),p));}
 }
 if(points.length>1)samples.push(points.at(-1));
 let total=0;const lengths=[0];for(let i=1;i<samples.length;i++){total+=dist(samples[i-1],samples[i]);lengths.push(total);}
 return {samples,lengths,total,start:[...start],end:[...end],clearance};
}
export function sampleClearance(curve,t){
 const u=travelEase(t);if(u<=0||curve.total<EPS)return [...curve.start];if(u>=1)return [...curve.end];
 const d=curve.total*u;for(let i=1;i<curve.lengths.length;i++)if(d<=curve.lengths[i]&&curve.lengths[i]>curve.lengths[i-1])return mix(curve.samples[i-1],curve.samples[i],(d-curve.lengths[i-1])/(curve.lengths[i]-curve.lengths[i-1]));return [...curve.end];
}
export function cameraPose(position,aim,fov,aspect){
 const camera=new T.PerspectiveCamera(fov,aspect,.08,1250);camera.position.set(...position);camera.lookAt(...aim);
 return {position:[...position],quaternion:camera.quaternion.toArray(),fov,aspect};
}
export function canonicalArrivalCamera(arrival,floorY,aspect,offset=[0,0,0]){
 const zoom=10.7,pitch=.69,d=zoom*(aspect<.8?1.15:1),h=d*Math.sin(pitch),z=d*Math.cos(pitch);
 const position=[arrival.x+offset[0],floorY+Math.max(2.7,h)+offset[1],arrival.z+z+offset[2]];
 const aim=[arrival.x+offset[0],floorY+.95+offset[1],arrival.z-2.45+offset[2]];
 return cameraPose(position,aim,wideFov(aspect),aspect);
}
export function flightPose(from,to,curve,t){
 const u=travelEase(t),q=new T.Quaternion().fromArray(from.quaternion).slerp(new T.Quaternion().fromArray(to.quaternion),u);
 return {position:sampleClearance(curve,t),quaternion:q.toArray(),fov:from.fov+(to.fov-from.fov)*u};
}
export function applyTravelCamera(camera,p,aspect){camera.aspect=aspect;camera.position.set(...p.position);camera.quaternion.fromArray(p.quaternion);camera.fov=p.fov;camera.updateProjectionMatrix();camera.updateMatrixWorld(true);}
