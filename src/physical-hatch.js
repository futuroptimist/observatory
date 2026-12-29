import * as T from 'three';
import {POD} from './physical-transit-cabin.js';
import {dockPocket,HATCH_OFFSET} from './dock-pocket.js';
export {HATCH_OFFSET} from './dock-pocket.js';
import {moduleLegal} from './station-modules.js';
import {clearSegment,planWalk} from './auto-walk.js';
export const STANDOFF=1.3;
// Geometry and actor route use the same local physical threshold. No
// independent "visual socket" divorced from the gameplay portal.
export function localHatch(portal){
 const pocket=dockPocket(portal),outward=[pocket.ux,0,pocket.uz],threshold=[pocket.x,0,pocket.z];
 const approach={x:threshold[0]-STANDOFF*outward[0],z:threshold[2]-STANDOFF*outward[2]};
 return {portalId:portal.id,threshold,outward,approach,width:POD.openingWidth,height:POD.openingHeight};
}
// Point-to-point collision-aware planning using the existing A* implementation.
// Use exact arrival coordinates, never a silent teleport at either cabin end.
export function physicalWalkPath(module,start,end){
 if(!moduleLegal(module,start.x,start.z)||!moduleLegal(module,end.x,end.z))return null;
 if(clearSegment(module,start,end))return [start,end];
 const target={id:'physical-transfer-end',title:'Transfer endpoint',x:end.x,z:end.z,reach:.85};
 const room={...module,stations:[target]};const path=planWalk(room,start,target.id,{exactEndpoint:true});if(!path)return null;
 const result=[start,...path];if(!clearSegment(module,result.at(-1),end))return null;result.push(end);return result;
}
export function pathLength(path){let d=0;for(let i=1;i<path.length;i++)d+=Math.hypot(path[i].x-path[i-1].x,path[i].z-path[i-1].z);return d;}
export function sampleWalkPath(path,t){
 t=Math.max(0,Math.min(1,t));const length=pathLength(path);let left=length*t;
 for(let i=1;i<path.length;i++){const a=path[i-1],b=path[i],d=Math.hypot(b.x-a.x,b.z-a.z);if(d===0)continue;
  if(left<=d||i===path.length-1){const q=Math.min(1,left/d);return {x:a.x+(b.x-a.x)*q,z:a.z+(b.z-a.z)*q,yaw:Math.atan2(a.x-b.x,a.z-b.z),distance:t*length};}left-=d;
 }return {...path.at(-1),yaw:0,distance:length};
}
// Real physical pressure door in the existing local room. Station leaves open
// into the room; pod leaves open into the cabin, avoiding mutual swept overlap.
export function makePhysicalHatch(portal){
 const layout=localHatch(portal),g=new T.Group();g.name='Pressure hatch · '+portal.id;g.position.fromArray(layout.threshold);g.rotation.y=Math.atan2(layout.outward[0],layout.outward[2]);
 const housing=new T.MeshStandardMaterial({color:0x7e939f,metalness:.75,roughness:.38}),navy=new T.MeshStandardMaterial({color:0x213c4c,metalness:.54,roughness:.56}),teal=new T.MeshBasicMaterial({color:0x77e5ce});
 const box=(parent,name,x,y,z,w,h,d,material)=>{const o=new T.Mesh(new T.BoxGeometry(w,h,d),material);o.position.set(x,y,z);o.name=name;parent.add(o);o.castShadow=true;o.receiveShadow=true;return o;};
 const leafs=[],w=layout.width/2,frame=new T.Group();frame.name='Inboard pressure door frame';frame.position.z=-.10;g.add(frame);
 for(const side of [-1,1]){
  box(frame,'Station hatch jamb',side*(w+.10),(layout.height-.04)/2,0,.18,layout.height+.04,.16,housing); // keyed 40mm below the real deck plane
  const hinge=new T.Group();hinge.position.x=side*w;hinge.name='Station leaf hinge '+side;frame.add(hinge);
  box(hinge,'Station pressure leaf',-side*(w-.012)/2,layout.height/2,0,w-.012,layout.height-.015,POD.leafThickness,navy);
  box(hinge,'Hatch latch status',-side*.23,1.18,.035,.11,.08,.02,teal);
  leafs.push({hinge,side});
 }
 box(frame,'Station crown',0,layout.height+.065,0,layout.width+.40,.13,.19,housing);
 // The cut room edge itself is the threshold. The car meets it flush; a second
 // coplanar bridge would compete with both real decks.
 function setOpen(t){t=Math.max(0,Math.min(1,t));for(const {hinge,side}of leafs)hinge.rotation.y=-side*t*Math.PI/2;}
 setOpen(0);return {group:g,layout,setOpen,leafs};
}

// Cut true open wall spans along the exact door radial rays. Intervals are
// conservative projected pressure sleeve clearances; no visual-only sockets.
export function pressureWallSpans(module,axis,fixed,min,max,radius=2.58){
 const gaps=[];const coordinate=axis==='x'?0:2,other=coordinate===0?2:0;
 for(const p of module.portals){const h=localHatch(p),u=h.outward;if(Math.abs(u[coordinate])<.12||Math.sign(u[coordinate])!==Math.sign(fixed))continue;
  const along=fixed/u[coordinate],center=along*u[other],half=radius/Math.abs(u[coordinate]);if(center+half<=min||center-half>=max)continue;
  gaps.push([Math.max(min,center-half),Math.min(max,center+half)]);
 }
 gaps.sort((a,b)=>a[0]-b[0]);const spans=[];let at=min;
 for(const [lo,hi]of gaps){if(lo>at+.001)spans.push([at,lo]);at=Math.max(at,hi);}if(at<max-.001)spans.push([at,max]);return spans;
}
