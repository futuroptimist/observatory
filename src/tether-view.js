import * as T from 'three';
import {SEPARATION_M} from './rotation-physics.js';
import {SKYLIGHT_EYE,SCOPE_UP,SKYLIGHT_TARGET} from './skylight-camera.js';
// Inspection geometry is in actual meters. The main room is rendered as a
// cutaway in roaming mode, so its overhead structure is displayed here only.
export const SKYLIGHT_CAMERA=Object.freeze({position:SKYLIGHT_EYE,target:SKYLIGHT_TARGET,up:SCOPE_UP});
export function makeTetherView({externalStructure=false}={}){
 const group=new T.Group();group.name='Co-rotating skylight and counterweight';
 const metal=new T.MeshStandardMaterial({color:0x92a5b2,roughness:.52,metalness:.65});
 const dark=new T.MeshStandardMaterial({color:0x203945,roughness:.66,metalness:.45});
 const glow=new T.MeshBasicMaterial({color:0x74eadb});
 const cable=new T.MeshBasicMaterial({color:0x8ccace});
 const amber=new T.MeshBasicMaterial({color:0xffb16a});
 function mesh(g,m,x,y,z){const o=new T.Mesh(g,m);o.position.set(x,y,z);group.add(o);return o;}
 function box(x,y,z,w,h,d,m){return mesh(new T.BoxGeometry(w,h,d),m,x,y,z);}
 function ring(y,r,t,m){const o=mesh(new T.TorusGeometry(r,t,10,64),m,0,y,0);o.rotation.x=Math.PI/2;return o;}
 // An inward-facing pressure-glass viewport set in the station's structural
 // roof. The ring stays in the rotating frame; the cosmos does not.
 ring(4.30,1.8,.13,metal);ring(4.30,1.59,.045,glow);ring(4.38,2.0,.055,dark);
 const glass=mesh(new T.CircleGeometry(1.57,64),new T.MeshPhysicalMaterial({color:0x6fbbd1,roughness:.18,metalness:.05,transparent:true,opacity:.07,side:T.DoubleSide,depthWrite:false}),0,4.36,0);glass.rotation.x=-Math.PI/2;
 for(let i=0;i<8;i++){const a=i*Math.PI/4;const strut=box(Math.cos(a)*2.37,4.32,Math.sin(a)*2.37,1.1,.15,.14,dark);strut.rotation.y=-a;}
 // Side-mounted frame arms and hub. No opaque central panel hiding the view.
 if(!externalStructure)mesh(new T.CylinderGeometry(.22,.38,.55,24),metal,0,4.78,0);
 // Physical cable radius 0.065 m; a 0.13 m diameter, 390 m span. Additional
 // optical line is a truthful view aid along the same centerline (not a
 // giant fake cable). Opposite mass center is exactly +400 m from datum.
 const end=SEPARATION_M-9, start=5.05;
 if(!externalStructure){
 mesh(new T.CylinderGeometry(.065,.065,end-start,8),cable,0,(start+end)/2,0);
 const lineGeo=new T.BufferGeometry().setFromPoints([new T.Vector3(0,start,0),new T.Vector3(0,end,0)]);
 group.add(new T.Line(lineGeo,new T.LineBasicMaterial({color:0xa3efef,transparent:true,opacity:.82})));
 // Equal-mass assumption pertains to center-of-mass mechanics; visible
 // geometry is a stylized 18 m diameter distant counter-assembly.
 mesh(new T.SphereGeometry(6.2,20,12),metal,0,SEPARATION_M,0);
 ring(SEPARATION_M,8.2,.56,dark);ring(SEPARATION_M,8.75,.22,glow);
 ring(SEPARATION_M-1.0,6.45,.13,glow);
 ring(SEPARATION_M-2.9,5.4,.23,metal);
 for(let i=0;i<4;i++){
   const a=i*Math.PI/2,x=Math.cos(a)*7.5,z=Math.sin(a)*7.5;
   box(x,SEPARATION_M,z,2.0,1.2,2.0,dark);
   mesh(new T.SphereGeometry(.43,12,8),amber,x,SEPARATION_M-1,z);
 }
 // Tether reaches a short docking mast on the near-facing counterweight.
 mesh(new T.CylinderGeometry(.45,.85,3.3,12),metal,0,SEPARATION_M-7.4,0);
 }
 group.userData.counterweightCenter=SEPARATION_M;
 group.userData.cableLength=end-start;group.visible=false;
 return group;
}
