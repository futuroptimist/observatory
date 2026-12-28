// Shared illustrative external pressure-shell geometry. It does not add game
// rooms, cargo systems, collision, or claims about structural engineering.
import * as T from 'three';
import {MODULES} from './station-modules.js';
import {SEPARATION_M} from '../../../src/rotation-physics.js';
import {EXTERIOR_LAYOUT,EXTERIOR_TETHER_DATUM,DOME_TOP,hullSize,uniqueExteriorRoutes,PRESSURE_TUBE_RADIUS,LIFT_SHAFT_RADIUS} from './travel-cinematics.js';
const COLORS={observatory:0x6596af,habitat:0x7cabb3,engineering:0xca9c73,greenhouse:0x79bc9d,commons:0xb29bc4,orchard:0x83bb86,promenade:0xa493bb,'science-gallery':0x72a5c7,fabrication:0xcba177,'resource-loop':0x79a6b4};
const axisY=new T.Vector3(0,1,0),axisZ=new T.Vector3(0,0,1),identity=new T.Quaternion();
const v=p=>new T.Vector3(...p),routeKey=(a,b)=>[a,b].sort().join('|');
const mix=(a,b,t)=>a.clone().lerp(b,t);
const centerOf=(a,b)=>mix(a,b,.5);
const span=(a,b)=>b.clone().sub(a);
export const TETHER_CAP_START=8.2;
const OBS_ATTACHMENT_OFFSET=4.2,OBS_DOME_BASE=1.72;
// The observation aperture must not carry a central opaque structural pad.
// Two transverse metallic rib pads distribute the visible attachment load.
export const exteriorHullEnvelope=module=>{const [w,d]=hullSize(module),[x,y,z]=EXTERIOR_LAYOUT[module.id];return {min:[x-w/2-.45,y-.02,z-d/2-.45],max:[x+w/2+.45,y+DOME_TOP[module.id]+.35,z+d/2+.45]}};

function observatoryPads(){
 const [x,,z]=EXTERIOR_LAYOUT.observatory,h=Math.hypot(x,z),side=new T.Vector3(-z/h,0,x/h),r=hullSize(MODULES.observatory)[0]/2;
 const y=OBS_DOME_BASE+(DOME_TOP.observatory-OBS_DOME_BASE)*Math.sqrt(1-(OBS_ATTACHMENT_OFFSET/r)**2);
 return [-1,1].map(sign=>({sign,side,position:[side.x*sign*OBS_ATTACHMENT_OFFSET,y,side.z*sign*OBS_ATTACHMENT_OFFSET]}));
}
export function makeStationExterior({omitModule=null,includeInhabited=true,includeCounterweight=true,includeTether=true,highlightRoute=null,compact=false}={}){
 const group=new T.Group();group.name='Shared irregular station clamshell';group.userData.tetherDatum=[...EXTERIOR_TETHER_DATUM];group.userData.counterweightDatum=[0,SEPARATION_M,0];
 const resources=new Set(),instanceMeshes=new Set();let disposed=false;const shellGroups=new Map(),routeGroups=new Map(),supportGroups=new Map();
 const own=x=>{resources.add(x);return x};
 const standard=(color,opts={})=>own(new T.MeshStandardMaterial({color,roughness:.58,metalness:.46,...opts}));
 const luminous=(color)=>own(new T.MeshBasicMaterial({color}));
 const metal=standard(0x9aaab4),dark=standard(0x243e50),skin=standard(0x526e84),truss=standard(0x6f8e9f),edge=luminous(0x9bdad5),selected=luminous(0x85f5d8);
 // Lightweight physical material (not realtime refraction/ray tracing).
 // Open-ended sleeves and curved domes have ordinary alpha glazing; opaque
 // metal frames carry their visual outline even on a dark celestial backdrop.
 const glazing=own(new T.MeshPhysicalMaterial({color:0x75becd,metalness:.04,roughness:.22,ior:1.46,clearcoat:.55,clearcoatRoughness:.16,transparent:true,opacity:.30,depthWrite:false,side:T.FrontSide}));
 const pressureGlass=own(new T.MeshPhysicalMaterial({color:0x76b5c2,metalness:.04,roughness:.24,ior:1.46,clearcoat:.4,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide,forceSinglePass:true}));
 // The distant cap retains the same alpha, metal framing and approximate
 // PBR tint without evaluating the close-range clearcoat shader at 400m.
 const farGlazing=standard(0x75becd,{metalness:.04,roughness:.22,transparent:true,opacity:.30,depthWrite:false,side:T.FrontSide});
 const farPressureGlass=standard(0x76b5c2,{metalness:.04,roughness:.24,transparent:true,opacity:.28,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});
 const accent=Object.fromEntries(Object.entries(COLORS).map(([id,c])=>[id,standard(c,{roughness:.46,metalness:.22})]));
 const box=own(new T.BoxGeometry(1,1,1)),cylinder=own(new T.CylinderGeometry(1,1,1,20)),rodGeometry=own(new T.CylinderGeometry(1,1,1,8)),rodSimple=own(new T.CylinderGeometry(1,1,1,6)),sleeve=own(new T.CylinderGeometry(1,1,1,32,1,true)),sleeveCompact=own(new T.CylinderGeometry(1,1,1,24,1,true)),sleeveFar=own(new T.CylinderGeometry(1,1,1,16,1,true)),torus=own(new T.TorusGeometry(1,.052,6,24)),torusCompact=own(new T.TorusGeometry(1,.052,5,16)),torusFar=own(new T.TorusGeometry(1,.052,4,12)),dome=own(new T.SphereGeometry(1,40,20,0,Math.PI*2,0,Math.PI/2)),domeCompact=own(new T.SphereGeometry(1,32,16,0,Math.PI*2,0,Math.PI/2)),domeFar=own(new T.SphereGeometry(1,24,12,0,Math.PI*2,0,Math.PI/2)),sphere=own(new T.SphereGeometry(1,20,12)),sphereFar=own(new T.SphereGeometry(1,12,8));
 // Shared unit primitives + per-group/material instancing keep structural
 // members economical and let the active pressure hull be independently hidden.
 function batch(parent,far=false){
  const records=new Map(),rods=far||compact?rodSimple:rodGeometry,rings=far?torusFar:compact?torusCompact:torus;
  function add(geo,material,p,size,rotation=identity){let byMaterial=records.get(geo);if(!byMaterial)records.set(geo,byMaterial=new Map());let entries=byMaterial.get(material);if(!entries)byMaterial.set(material,entries=[]);entries.push(new T.Matrix4().compose(p,rotation,size));}
  function block(p,size,m,q=identity){add(box,m,v(p),v(size),q);}
  function rod(a,b,r,m,geo=rods){const aa=v(a),bb=v(b),d=span(aa,bb),length=d.length();if(length<1e-5)return;add(geo,m,centerOf(aa,bb),new T.Vector3(r,length,r),new T.Quaternion().setFromUnitVectors(axisY,d.normalize()));}
  function ring(p,r,m,axis=axisY){add(rings,m,v(p),new T.Vector3(r,r,r),new T.Quaternion().setFromUnitVectors(axisZ,axis));}
  function ball(p,r,m){add(sphere,m,v(p),new T.Vector3(r,r,r));}
  function finish(){for(const [geo,materials] of records)for(const [m,entries] of materials){const mesh=new T.InstancedMesh(geo,m,entries.length);instanceMeshes.add(mesh);entries.forEach((x,i)=>mesh.setMatrixAt(i,x));mesh.instanceMatrix.needsUpdate=true;mesh.computeBoundingBox();mesh.computeBoundingSphere();mesh.castShadow=false;mesh.receiveShadow=false;parent.add(mesh);}return parent;}
  return {add,block,rod,ring,ball,finish};
 }
 function makeGlass(parent,geometry,material,position,scale,rotation=identity){const o=new T.Mesh(geometry,material);o.position.copy(v(position));o.scale.copy(v(scale));o.quaternion.copy(rotation);o.castShadow=false;o.receiveShadow=false;parent.add(o);return o;}
 function shell(module,cap,far=false){
  const local=new T.Group();local.name=far?'Counterweight visual · '+module.id:'Pressure hull · '+module.id;local.position.fromArray(EXTERIOR_LAYOUT[module.id]);local.userData.moduleId=module.id;local.userData.navigable=false;cap.add(local);
  const b=batch(local,far),[w,d]=hullSize(module),round=module.bounds.kind==='circle',base=module.deck==='B'?1.52:1.72,top=DOME_TOP[module.id],rise=top-base;
  if(round){b.add(cylinder,dark,v([0,.30,0]),v([w/2+.28,.60,d/2+.28]));b.add(cylinder,skin,v([0,base/2,0]),v([w/2,base,d/2]));}
  else{b.block([0,.30,0],[w+.56,.60,d+.56],dark);b.block([0,base/2,0],[w,base,d],skin);}
  // Full visible oval pressure canopy. Sizes remain those of the actual
  // authored deck, while each module has a different dome rise and rib count.
  const glass=makeGlass(local,far?domeFar:compact?domeCompact:dome,far?farGlazing:glazing,[0,base,0],[w/2,rise,d/2]);glass.name='Transparent reinforced dome · '+module.id;
  const segmentCount=far?16:compact?20:40,archCount=(w>=28?8:6)+(module.id==='science-gallery'?2:0),archSteps=far?5:compact?7:12;
  function onDome(theta,phi){const h=Math.sin(theta);return [w/2*h*Math.cos(phi),base+rise*Math.cos(theta),d/2*h*Math.sin(phi)];}
  for(const theta of [Math.PI/2,Math.PI*.34])for(let i=0;i<segmentCount;i++){const a=2*Math.PI*i/segmentCount,c=2*Math.PI*(i+1)/segmentCount;b.rod(onDome(theta,a),onDome(theta,c),theta===Math.PI/2?.145:.085,theta===Math.PI/2?metal:truss);}
  const obs=module.id==='observatory',rimTheta=obs?Math.asin(2.05/(w/2)):0;
  function meridian(phi){for(let j=0;j<archSteps;j++){const a=rimTheta+(Math.PI/2-rimTheta)*j/archSteps,c=rimTheta+(Math.PI/2-rimTheta)*(j+1)/archSteps;b.rod(onDome(a,phi),onDome(c,phi),w>=28?.11:.085,metal);}}
  for(let i=0;i<archCount;i++)meridian(2*Math.PI*(i+.15)/archCount);
  if(obs){
   // Keep a clear central glazing/aperture, with a metallic annulus rather
   // than a solid apex. The two extra meridians carry transverse load pads.
   for(let i=0;i<segmentCount;i++)b.rod(onDome(rimTheta,2*Math.PI*i/segmentCount),onDome(rimTheta,2*Math.PI*(i+1)/segmentCount),.13,metal);
   for(const pad of observatoryPads()){const [px,py,pz]=pad.position;meridian(Math.atan2(pz,px));b.add(cylinder,metal,v([px,py+.10,pz]),v([.44,.20,.44]));b.ring([px,py+.20,pz],.43,accent[module.id]);}
  }else{
   // Solid metallic apex attachment on non-observation modules.
   b.add(cylinder,metal,v([0,top+.055,0]),v([w>=28?.65:.45,.20,w>=28?.65:.45]));
   b.ring([0,top+.16,0],w>=28?.64:.44,accent[module.id]);
  }
  // A non-glass deck rim and lit lower docking/identification strip retain
  // the established module palette without inventing a navigable interior.
  if(round){b.ring([0,.82,0],w/2-.12,accent[module.id]);}
  else{for(const z of [-d/2-.055,d/2+.055])b.block([0,.87,z],[w-.1,.18,.12],accent[module.id]);for(const x of [-w/2-.055,w/2+.055])b.block([x,.87,0],[.12,.18,d-.1],accent[module.id]);}
  b.finish();return local;
 }
 function makeConnector(route,cap,far=false){
  const local=new T.Group(),key=routeKey(route.source,route.target);local.name=(far?'Counterweight visual tube · ':'Pressure tube · ')+key;local.userData.routeKey=key;local.userData.navigable=false;cap.add(local);
  const b=batch(local,far),glasses=[];
  const points=route.points.map(v),highlight=new T.Group();highlight.name='Route docking highlight';local.add(highlight);const hb=batch(highlight,far);
  for(let i=1;i<points.length;i++){
   const a=points[i-1],z=points[i],d=span(a,z),length=d.length();if(length<1e-5)continue;
   const axis=d.normalize(),vertical=Math.abs(axis.y)>.9,r=vertical?LIFT_SHAFT_RADIUS:PRESSURE_TUBE_RADIUS;
   const u=Math.abs(axis.y)>.9?new T.Vector3(1,0,0):new T.Vector3().crossVectors(axis,axisY).normalize(),w=new T.Vector3().crossVectors(axis,u).normalize();
   const at=(p,angle,radius)=>p.clone().addScaledVector(u,Math.cos(angle)*radius).addScaledVector(w,Math.sin(angle)*radius);
   // Open glazing avoids false opaque end caps. The end flange extends onto
   // the adjoining pressure shell; lift joints have wider shaft collars.
   const glass=makeGlass(local,far?sleeveFar:compact?sleeveCompact:sleeve,far?farPressureGlass:pressureGlass,centerOf(a,z).toArray(),[r,length,r],new T.Quaternion().setFromUnitVectors(axisY,axis));glass.name=vertical?'Transparent lift shaft':'Transparent pressure conduit';glasses.push(glass);
   const sections=Math.max(1,Math.ceil(length/(far||compact?7:4.5)));
   for(let j=0;j<=sections;j++){
    const p=mix(a,z,j/sections);b.ring(p.toArray(),r+.045,metal,axis);
    if(j===0||j===sections){const inner=p.clone().addScaledVector(axis,j===0?.20:-.20);b.ring(inner.toArray(),r+.04,dark,axis);}
   }
   const rails=4,railRadius=r+.045;
   for(let j=0;j<rails;j++){
    const angle=j*2*Math.PI/rails+Math.PI/4;b.rod(at(a,angle,railRadius).toArray(),at(z,angle,railRadius).toArray(),.105,dark);
    // Alternating diagonals across every bay link longitudinal frame rails;
    // this is visual reinforcement, not a certified pressure calculation.
    if(!far&&(!compact||j%2===0))for(let k=0;k<sections;k+=(compact?2:1)){
     const p=mix(a,z,k/sections),q=mix(a,z,(k+1)/sections),next=(j+1)*2*Math.PI/rails+Math.PI/4;
     const from=k%2?angle:next,to=k%2?next:angle,braceRadius=r+.16;
     // Follow the exterior arc rather than a straight chord cutting into
     // the cabin's clearance. Four short segments stay outside the sleeve.
     for(let n=0;n<4;n++){
      const t=n/4,u=(n+1)/4;b.rod(at(mix(p,q,t),from+(to-from)*t,braceRadius).toArray(),at(mix(p,q,u),from+(to-from)*u,braceRadius).toArray(),.066,truss);
     }
    }
   }
   if(i===1||i===points.length-1){const p=i===1?a:z;hb.ring(p.toArray(),r+.075,selected,axis);}
   // Curved transparent reinforced elbow visual at each 90° vertical junction.
   if(i<points.length-1){const elbow=z;makeGlass(local,far?sphereFar:sphere,far?farPressureGlass:pressureGlass,elbow.toArray(),[3,3,3]);b.ring(elbow.toArray(),LIFT_SHAFT_RADIUS+.042,dark,axisY);}
  }
  b.finish();hb.finish();highlight.visible=false;return {group:local,highlight,glasses};
 }
 function structure(cap,far=false){
  const frame=new T.Group();frame.name=far?'Mirrored support trusses (scenery)':'Central structural hub and radial support trusses';frame.userData.navigable=false;cap.add(frame);const hubBatch=batch(frame,far);
  // Datum is the actual tether axis. No fictitious gameplay room at the hub.
  hubBatch.add(cylinder,dark,v([0,5.65,0]),v([2.7,2.2,2.7]));hubBatch.ring([0,6.75,0],3.15,metal);hubBatch.ring([0,5.06,0],2.75,truss);hubBatch.add(cylinder,metal,v([0,7.52,0]),v([.38,1.34,.38]));hubBatch.ring([0,7.1,0],.64,edge);
  for(const module of Object.values(MODULES)){
   const separately=!far&&module.id==='promenade';let b=hubBatch;if(separately){const support=new T.Group();support.name='Radial support · '+module.id;frame.add(support);supportGroups.set(module.id,support);b=batch(support,far);}
   const [x,y,z]=EXTERIOR_LAYOUT[module.id],h=Math.hypot(x,z),direction=new T.Vector3(x/h,0,z/h),side=new T.Vector3(-direction.z,0,direction.x),outer=module.deck==='A';
   const source=direction.clone().multiplyScalar(2.35);source.y=outer?6.45:5.05;
   if(module.id==='observatory'){
    // Split support into two independent branches to the transverse dome
    // meridian pads. No opaque beam or cross brace approaches the aperture.
    for(const {sign,position} of observatoryPads()){
     const target=new T.Vector3(x+position[0],y+position[1]+.22,z+position[2]),origin=source.clone().addScaledVector(side,sign*1.35),bend=mix(origin,target,.63);bend.y=7.0;
     for(const rail of [-.19,.19]){
      const a=origin.clone().addScaledVector(side,rail),k=bend.clone().addScaledVector(side,rail),t=target.clone().addScaledVector(side,rail);
      b.rod(a.toArray(),k.toArray(),.16,metal);b.rod(k.toArray(),t.toArray(),.16,truss);
     }
     if(!far&&!compact)b.rod(origin.clone().addScaledVector(side,.19).toArray(),bend.clone().addScaledVector(side,-.19).toArray(),.085,dark);
    }if(separately)b.finish();continue;
   }
   const target=new T.Vector3(x,y+DOME_TOP[module.id]+.22,z),bend=mix(source,target,outer?.48:.42);bend.y=outer?7.0:3.1;
   // Twin beams join the metallic apex. The irregular module positions and
   // two radial deck heights form a shallow, nonuniform cap rather than a
   // token uniform torus. These ribs are non-pressure/non-travel structure.
   for(const sign of [-1,1]){
    const a=source.clone().addScaledVector(side,sign*.54),k=bend.clone().addScaledVector(side,sign*.46),t=target.clone().addScaledVector(side,sign*.35);
    b.rod(a.toArray(),k.toArray(),outer?.19:.15,metal);b.rod(k.toArray(),t.toArray(),outer?.19:.15,truss);
   }
   if(!far&&!compact){b.rod(source.clone().addScaledVector(side,.54).toArray(),bend.clone().addScaledVector(side,-.46).toArray(),.085,dark);b.rod(bend.clone().addScaledVector(side,.46).toArray(),target.clone().addScaledVector(side,-.35).toArray(),.085,dark);}
   if(separately)b.finish();
  }
  hubBatch.finish();
 }
 function cap(far=false){
  const c=new T.Group();c.name=far?'Matching counterweight half-shell · visual only':'Inhabited half-shell · visual context';c.userData.navigable=false;group.add(c);
  if(far){c.position.y=SEPARATION_M;c.scale.y=-1;c.userData.counterweightCenter=[0,SEPARATION_M,0];}
  for(const module of Object.values(MODULES)){const node=shell(module,c,far);if(!far)shellGroups.set(module.id,node);}
  for(const route of uniqueExteriorRoutes()){const node=makeConnector(route,c,far);if(!far)routeGroups.set(routeKey(route.source,route.target),node);}
  structure(c,far);return c;
 }
 const inhabitedGroup=includeInhabited?cap(false):null,counterweightGroup=includeCounterweight?cap(true):null;
 if(includeTether){
  const tether=new T.Group();tether.name='Central tether · 400 m opposite datum';tether.userData.separation=SEPARATION_M;group.add(tether);
  const cable=luminous(0x8ccace),b=batch(tether),a=[0,TETHER_CAP_START,0],z=[0,SEPARATION_M-TETHER_CAP_START,0];b.rod(a,z,.065,cable);b.finish();
  const line=own(new T.BufferGeometry().setFromPoints([v(a),v(z)])),lineMat=own(new T.LineBasicMaterial({color:0xa3efef,transparent:true,opacity:.82}));tether.add(new T.Line(line,lineMat));
 }
 function setOmitted(ids){const omitted=new Set(Array.isArray(ids)?ids:ids instanceof Set?[...ids]:ids?[ids]:[]);for(const [id,node] of shellGroups)node.visible=!omitted.has(id);for(const [id,node] of supportGroups)node.visible=!(id==='promenade'&&omitted.has(id));}
 function setHighlight(route){const key=route?routeKey(route.source,route.target):null;for(const [id,value] of routeGroups)value.highlight.visible=id===key;}
 setOmitted(omitModule?[omitModule]:[]);setHighlight(highlightRoute);
 function dispose(){if(disposed)return;disposed=true;group.removeFromParent();for(const mesh of instanceMeshes)mesh.dispose();instanceMeshes.clear();for(const r of resources)r.dispose();resources.clear();shellGroups.clear();routeGroups.clear();supportGroups.clear();group.clear();}
 return {group,inhabitedGroup,counterweightGroup,shellGroups,routeGroups,supportGroups,setOmitted,setHighlight,dispose};
}
