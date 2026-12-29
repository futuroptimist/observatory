// Metric through-car, single actor choreography. No gameplay avatar clone,
// hidden passenger, or scene cut. Geometry is deliberately separable from
// route/room transforms, so both docks can use this exact pressure aperture.
import * as T from 'three';
import {GUIDE_OFFSET,GUIDE_RADIUS} from './station-physical-layout.js';
import {crabPose,neutralState} from './crab-animation.js';
import {crabTransitPose,TRANSIT_RAIL,TRANSIT_GRIP} from './crab-transit.js';
const clamp=t=>Math.max(0,Math.min(1,Number.isFinite(t)?t:0));
const smooth=t=>{t=clamp(t);return t*t*t*(t*(6*t-15)+10)};
const mix=(a,b,t)=>t===0?a:t===1?b:a+(b-a)*t;
const neutral=()=>crabPose(neutralState());
export const POD=Object.freeze({halfWidth:1.68,halfLength:2,axisHeight:.8,wallHeight:2.11,openingWidth:2.90,openingHeight:1.98,leafThickness:.053,railStowDepth:.65});
export const POD_TIMING=Object.freeze({doors:.7,entry:1.9,grasp:1.75,secure:.85,release:1.35,exit:1.9,settle:1.0});
function walkPose(distance,t){return crabPose({phase:distance*13,time:0,stride:Math.sin(Math.PI*clamp(t))**2,greeting:0});}
export function podStage(stage,progress,{kind='hatch',deckDelta=0}={}){
 const t=clamp(progress),hold=crabTransitPose('brace',0,{kind,deckDelta}),open=t=>smooth(t);
 let position,pose,rear=0,front=0,rail=1,gripping=false;
 if(stage==='dock-open'){
  position=[0,0,3.3];pose=neutral();rear=open(t);
 }else if(stage==='walk-in'){
  const z=mix(3.3,1.28,smooth(t));position=[0,0,z];pose=walkPose(3.3-z,t);rear=1;
 }else if(stage==='grasp'){
  const s=crabTransitPose('board',t,{kind,deckDelta});position=s.position;pose=s.pose;gripping=s.gripping;rear=1;
 }else if(stage==='secure'){
  position=hold.position;pose=hold.pose;gripping=true;rear=1-open(t);
 }else if(stage==='travel'||stage==='dock'){
  const s=crabTransitPose('brace',stage==='travel'?t:1,{kind,deckDelta});position=s.position;pose=s.pose;gripping=true;front=stage==='dock'?open(t):0;
 }else if(stage==='release'){
  front=1;
  if(t<.65){const s=crabTransitPose('exit',t/.65*.5,{kind,deckDelta});position=s.position;pose=s.pose;gripping=s.gripping;}
  else{position=[0,0,.2];pose=neutral();rail=1-open((t-.65)/.35);}
 }else if(stage==='walk-out'){
  front=1;rail=0;const z=mix(.2,-3.3,smooth(t));position=[0,0,z];pose=walkPose(.2-z,t);
 }else if(stage==='close'){
  position=[0,0,-3.3];pose=neutral();front=1-open(t);rail=0;
 }else throw Error('Unknown physical pod stage '+stage);
 return {stage,progress:t,position,pose,rear,front,rail,gripping};
}
// Door leaves are real rigid 90-degree vertical-hinged bi-fold-style panels;
// they open inward along the side walls rather than sliding into empty space.
// Pod geometry fit is verified from mesh bounds, including moving leaves.
export function makePhysicalTransitCabin({sealed=false,guideSide=-1}={}){
 const root=new T.Group();root.name='Through-car actual pressure pod';
 const resources=new Set(),make=(g,m,name,parent=root)=>{resources.add(g);const o=new T.Mesh(g,m);o.name=name;parent.add(o);o.castShadow=true;o.receiveShadow=true;return o;};
 const mat=(name,color,roughness=.55,metalness=.22,emissive=0)=>{const v=new T.MeshStandardMaterial({name,color,roughness,metalness,emissive,emissiveIntensity:emissive?1:0});resources.add(v);return v};
 const navy=mat('Deep navy pressure frame',0x203e52,.62,.55),nickel=mat('Brushed cabin nickel',0xa2b6c2,.30,.76),floor=mat('Night cerulean cabin floor',0x426174,.84,.12),teal=mat('Status mint',0x75e7d2,.35,.14,0x1b8a79),amber=mat('Amber sealed indicator',0xf2b16b,.4,.16,0x9b4f17),glass=new T.MeshPhysicalMaterial({name:'Pod safety glazing',color:0x79bbcd,transparent:true,opacity:.20,roughness:.22,metalness:.03,depthWrite:false,side:T.DoubleSide,forceSinglePass:true});resources.add(glass);
 function box(name,x,y,z,w,h,d,m,parent=root){const v=make(new T.BoxGeometry(w,h,d),m,name,parent);v.position.set(x,y,z);return v;}
 function cyl(name,x,y,z,r,h,m,parent=root,alongZ=false){const v=make(new T.CylinderGeometry(r,r,h,16),m,name,parent);v.position.set(x,y,z);if(alongZ)v.rotation.x=Math.PI/2;return v;}
 box('Floor slab with flush threshold',0,-.085,0,2*POD.halfWidth,.17,4,floor);
 for(const x of [-1.55,1.55]){
  box('Side guidance',x,.013,0,.055,.020,3.85,teal);
  box('Pressure sill',x,.15,0,.13,.30,3.66,navy); // terminates at the actual inner jamb faces
  box('Clear side glazing',x,sealed?1.205:1.00,0,.035,sealed?1.820:1.35,3.80,glass);
  box('Upper longitudinal beam',x,1.80,0,.12,.13,4,nickel);
 }
 let guideRoot=null;
 if(sealed){
  // The guided-car travels in vacuum rather than a long pressurized tunnel.
  // A clear rigid roof, full-height pressure sides, seals and keyed guide
  // bearing close its physical pressure envelope throughout the axial ride.
  box('Sealed transparent pressure roof',0,2.1425,0,3.36,.075,4,glass);
  for(const x of [-1.55,1.55])box('Sealed upper pressure rim',x,2.09,0,.18,.10,3.76,nickel);
  box('Tether guide yoke',guideSide*1.74,.8,0,.28,.22,.26,nickel);
  // A real open ring slides on the 170mm-radius guide with 10mm radial
  // clearance. Its hinge frame tracks translation, not rotating cabin up.
  guideRoot=new T.Group();guideRoot.name='Independent tether carriage gimbal';guideRoot.position.set(guideSide*GUIDE_OFFSET,.8,0);root.add(guideRoot);
  make(new T.TorusGeometry(GUIDE_RADIUS+.035,.025,10,28),navy,'Tether guide bearing',guideRoot);
 }
 const doors={};
 for(const [key,sign] of [['rear',1],['front',-1]]){
  const z=sign*(2-.10),door=new T.Group();door.name=key+' dock pressure hatch';door.position.z=z;root.add(door);
  const leaves=[];
  for(const side of [-1,1]){
   box('Jamb',side*(POD.openingWidth/2+.11),POD.openingHeight/2,0,.18,POD.openingHeight,.14,nickel,door);
   const hinge=new T.Group();hinge.name=key+' leaf hinge '+side;hinge.position.x=side*POD.openingWidth/2;door.add(hinge);
   const w=POD.openingWidth/2-.012;
   box('Articulated pressure leaf',-side*w/2,POD.openingHeight/2,0,w,POD.openingHeight-.018,POD.leafThickness,navy,hinge);
   box('Leaf longitudinal seal',-side*(w-.025),POD.openingHeight/2,.018,.034,POD.openingHeight-.03,.025,nickel,hinge);
   box('Leaf control indicator',-side*.25,1.22,.037,.11,.09,.015,amber,hinge);
   leaves.push({hinge,side});
  }
  box('Hatch crown',0,POD.openingHeight+.065,0,POD.openingWidth+.39,.13,.16,nickel,door);
  doors[key]={door,leaves,sign};
 }
 // Original calibrated handle assembly; it is stationary and rigid during
 // grip, then stows vertically into the floor only after the hand releases.
 const railRoot=new T.Group();railRoot.name='Retractable grab rail assembly';root.add(railRoot);const r=TRANSIT_RAIL;
 cyl('Fixed gripping handle',r.x,r.y,(r.zFront+r.zBack)/2,r.radius,r.zBack-r.zFront,nickel,railRoot,true);
 cyl('Handle support',r.x,(r.y+.046)/2,r.zFront,.047,r.y-.046,nickel,railRoot); // seated on socket, no shared bottom
 cyl('Handle socket',r.x,.023,r.zFront,.105,.046,navy,railRoot);
 const elbow=make(new T.SphereGeometry(.049,12,8),nickel,'Welded elbow',railRoot);elbow.position.set(r.x,r.y,r.zFront);
 function apply(sample){
  for(const name of ['rear','front']){const d=doors[name],amount=clamp(sample[name]);for(const {hinge,side}of d.leaves)hinge.rotation.y=-d.sign*side*amount*Math.PI/2;}
  railRoot.position.y=-(1-clamp(sample.rail))*POD.railStowDepth;
 }
 function alignGuide(tangent,orientation){if(!guideRoot)return;const z=new T.Vector3(...tangent).normalize(),world=new T.Quaternion().setFromUnitVectors(new T.Vector3(0,0,1),z);guideRoot.quaternion.copy(orientation).invert().multiply(world);}
 let disposed=false;return{root,doors,railRoot,guideRoot,alignGuide,apply,dispose(){if(disposed)return;disposed=true;root.removeFromParent();for(const r of resources)r.dispose();resources.clear();root.clear();}};
}
