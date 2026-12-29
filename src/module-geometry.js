import * as T from 'three';
import {pressureWallSpans,makePhysicalHatch} from './physical-hatch.js';
import {mergeGeometries} from 'three/addons/utils/BufferGeometryUtils.js';
// Local reusable modular fabrication kit. Original observatory remains Blender;
// additional rooms use this consistent geometry kit sharing local PBR finishes.
const palette={
 floor:['Night cerulean tiles',0x416278,.65,.24],navy:['Deep navy powdercoat',0x132e43,.60,.65],
 steel:['Steel blue enamel',0x718d9b,.5,.6],metal:['Brushed nickel',0xa2b6c2,.32,.75],
 teal:['Mint status light',0x68e8d1,.35,.15,0x1b9c88],amber:['Amber guidance',0xf2b16b,.35,.15,0xb36c28],
 white:['Porcelain shell',0xcbd9dc,.44,.1],wood:['Warm honey oak',0xad8050,.7,.03],
 fabric:['Indigo textile',0x4b8c91,.95,0],leaf:['Succulent leaves',0x67b57c,.9,0],screen:['Instrument display',0x052630,.2,.4]
};
function kit(){
 const mats={};for(const [id,[name,color,roughness,metalness,emissive]]of Object.entries(palette))
  mats[id]=new T.MeshStandardMaterial({name,color,roughness,metalness,emissive:emissive??0,emissiveIntensity:1});
 const root=new T.Group();
 const add=(g,m,x,y,z)=>{const mesh=new T.Mesh(g,mats[m]);mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);return mesh;};
 const box=(x,y,z,w,h,d,m)=>add(new T.BoxGeometry(w,h,d),m,x,y,z);
 const cyl=(x,y,z,r,h,m,r2=r)=>add(new T.CylinderGeometry(r2,r,h,20),m,x,y,z);
 const ball=(x,y,z,r,m)=>add(new T.IcosahedronGeometry(r,1),m,x,y,z);
 return {root,mats,box,cyl,ball};
}
function textLabel(root,text,x,y,z,width=2,height=.4){
 const cn=document.createElement('canvas');cn.width=384;cn.height=80;const c=cn.getContext('2d');
 c.fillStyle='#092732';c.fillRect(0,0,384,80);c.strokeStyle='#5badb0';c.strokeRect(2,2,380,76);
 c.font='bold 31px monospace';c.fillStyle='#b1fff0';c.textAlign='center';c.textBaseline='middle';c.fillText(text,192,40,358);
 const tex=new T.CanvasTexture(cn);tex.colorSpace=T.SRGBColorSpace;
 const mesh=new T.Mesh(new T.PlaneGeometry(width,height),new T.MeshBasicMaterial({map:tex}));mesh.position.set(x,y,z);root.add(mesh);
}
function batchKit(root){
 const groups=new Map();root.updateMatrixWorld(true);
 for(const o of root.children)if(o.isMesh&&o.material.isMeshStandardMaterial){
  if(!groups.has(o.material))groups.set(o.material,[]);groups.get(o.material).push(o);
 }
 for(const [m,meshes] of groups){
  if(meshes.length<2)continue;
  const parts=meshes.map(o=>{
   const g=o.geometry.index?o.geometry.toNonIndexed():o.geometry.clone();g.applyMatrix4(o.matrix);return g;
  });
  const combined=mergeGeometries(parts);for(const p of parts)p.dispose();
  if(!combined)continue;
  for(const o of meshes){root.remove(o);o.geometry.dispose();}
  const out=new T.Mesh(combined,m);out.castShadow=true;out.receiveShadow=true;root.add(out);
 }
 return root;
}
export function moduleRoom(module,{furnishingsOnly=false}={}){
 const k=kit(),{root,box,cyl,ball}=k,hab=module.kind==='habitat';
 const label=(...args)=>{if(!furnishingsOnly)textLabel(root,...args);};
 if(!furnishingsOnly){
 box(0,-.15,0,16,.30,14,'floor');
 // Common frame: interchangeable structural bay spacing and low side
 // walls preserve the cut-away orbit camera instead of occluding the player.
 for(const x of [-8,8])for(const [a,b]of pressureWallSpans(module,'x',x,-7,7)){const z=(a+b)/2;box(x,.43,z,.25,.86,b-a,'navy');if(b-a>.04)box(x,.91,z,.18,.10,b-a-.04,'metal');}
 const rear=pressureWallSpans(module,'z',-6.7,-7.8,7.8);
 for(const x of [-7.8,-5.2,-2.6,0,2.6,5.2,7.8])if(rear.some(([a,b])=>x>=a-.001&&x<=b+.001))box(x,1.65,-6.7,.22,3.3,.38,'metal');
 for(const x of [-7.8,-5.2,-2.6,0,2.6,5.2])for(const [a,b]of rear){
  const lo=Math.max(x+.12,a),hi=Math.min(x+2.48,b);if(hi-lo<.05)continue;const c=(lo+hi)/2,w=hi-lo;
  box(c,.48,-6.7,w,.96,.22,'navy');box(c,2.78,-6.7,w,.8,.22,'navy');box(c,2.31,-6.49,Math.max(.02,w-.12),.07,.08,'teal');
 }
 for(const x of [-7.5,7.5]){box(x,.025,0,.12,.03,12.9,'teal');}
 // Floor seams and the central walkway are separate physical inlays, not
 // coincident foreground tops. Split the transverse seams around the aisle.
 for(const z of [-5.5,-3.5,-1.5,.5,2.5,4.5,6.5]){
  if(z>=-5.75&&z<=5.95){const width=(14.88-2.4)/2,center=1.2+width/2;box(-center,.02,z,width,.04,.037,'navy');box(center,.02,z,width,.04,.037,'navy');}
  else box(0,.02,z,14.88,.04,.037,'navy');
 }
 box(0,.02,.1,2.4,.04,11.7,'steel');
 label(module.name.toUpperCase()+' / '+module.deck,0,2.95,-6.56,5.7,.64);
 }
 if(hab){
  // Hydroponic rack footprint -4.5,-3.6.
  box(-4.5,.8,-3.6,2.8,1.6,2.8,'navy');box(-4.5,1.65,-3.6,2.9,.15,2.9,'metal');
  for(let i=0;i<3;i++)for(let j=0;j<3;j++){const x=-5.35+i*.85,z=-4.45+j*.85;cyl(x,1.78,z,.22,.23,'wood');ball(x,2.04,z,.31,'leaf');}
  for(const x of [-5.85,-3.15])box(x,2.45,-3.6,.15,1.7,.16,'metal');
  box(-4.5,3.16,-3.6,2.9,.15,2.9,'teal');
  label('HYDROPONICS',-4.5,1.12,-2.17,2.15,.37);
  // Bunks have accessible standing strip in front.
  box(4.3,.4,-3.7,3.2,.8,2.5,'navy');
  for(const y of [.95,2.05]){box(4.3,y,-3.7,2.67,.17,2.28,'fabric');box(3.2,y+.17,-3.7,.7,.22,2.1,'white');}
  for(const x of [2.9,5.7])box(x,1.34,-3.7,.12,2.5,2.4,'metal');
  box(5.9,1.4,-2.65,.13,2.7,.13,'metal');for(let y=.5;y<2.7;y+=.43)box(5.7,y,-2.65,.5,.09,.14,'metal');
  label('CREW BUNKS',4.3,2.62,-2.44,2.1,.37);
  cyl(0,.25,-2.1,.89,.5,'navy');cyl(0,.6,-2.1,.92,.13,'wood');cyl(0,.76,-2.1,.16,.2,'white',.16);
  box(-3.1,.46,1.25,2.6,.92,1.5,'navy');box(-3.1,1.025,1.28,2.52,.21,1.40,'fabric');
  box(-3.1,1.36,.60,2.48,.85,.22,'fabric');
 }else if(module.kind==='greenhouse'){
  for(const x of [-4.25,4.25]){
   box(x,.65,-2.8,2.9,1.2,4.2,'navy');
   for(const level of [1.32,2.5]){
    box(x,level,-2.8,2.9,.12,4.2,'metal');
    for(let i=0;i<3;i++)for(let j=0;j<5;j++){
      const px=x+(i-1)*.8,pz=-4.4+j*.8;
      cyl(px,level+.18,pz,.25,.3,'wood');ball(px,level+.48,pz,.32,'leaf');
    }
    box(x,level+.94,-2.8,2.9,.10,4.2,'amber');
   }
   for(const dx of [-1.35,1.35])for(const dz of [-1.99,1.99])box(x+dx,1.7,-2.8+dz,.12,3.4,.12,'metal');
  }
  cyl(0,.21,-4.1,1.05,.42,'navy');cyl(0,1.65,-4.1,.94,2.55,'steel');
  cyl(0,2.94,-4.1,1.02,.14,'metal');
  for(const y of [1.05,1.42,1.79,2.16,2.53])cyl(0,y,-4.1,.96,.10,'teal');
  label('RECIRCULATION',0,2.86,-3.13,1.8,.35);
 }else if(module.kind==='commons'){
  cyl(0,.16,-3.3,1.65,.32,'navy');cyl(0,.36,-3.3,1.55,.12,'metal');
  // Festive props remain within the permanent platform footprint.
  for(const x of [-4.7,4.7]){
   box(x,.47,-2.2,2.8,.94,2.4,'navy');
   box(x,.99,-2.2,2.85,.13,2.45,'wood');
   for(const offset of [-.85,0,.85]){cyl(x+offset,1.12,-2.2,.12,.20,'white');ball(x+offset,1.28,-2.2,.11,'amber');}
   label(x<0?'REST & REFLECT':'CREW TABLE',x,1.4,-.98,2.1,.37);
  }
  label('FESTIVAL DISPLAY',0,.8,-1.7,2.1,.36);
 }else{
  // Battery core: stacked aluminum rings, diagnostic cyan ribs.
  cyl(0,.2,-2.4,1.4,.4,'navy');cyl(0,1.4,-2.4,1.05,2.4,'metal');
  for(const y of [.6,1.3,2,2.6])cyl(0,y,-2.4,1.18,.13,'teal');
  for(let i=0;i<6;i++){const a=i*Math.PI/3;box(Math.cos(a)*1.05,1.4,-2.4+Math.sin(a)*1.05,.1,2.2,.1,'navy');}
  cyl(0,2.85,-2.4,.93,.25,'amber');label('POWER CORE',0,1.48,-.98,1.8,.42);
  box(4.6,.85,-3.4,2.6,1.7,2.5,'navy');box(4.6,1.77,-3.4,2.72,.14,2.55,'metal');
  for(let i=0;i<3;i++)box(3.7+i*.85,2.0,-3.4,.48,.31,.7,'amber');
  label('WORKSHOP',4.6,1.3,-2.12,2.1,.38);
  box(-4.5,1.5,-3.2,2.9,3,2.4,'steel');
  for(let j=0;j<4;j++){box(-4.5,.5+j*.69,-1.98,2.44,.49,.05,'screen');for(let i=0;i<4;i++)box(-5.4+i*.6,.5+j*.69,-1.93,.13,.10,.06,i===3?'amber':'teal');}
  box(-4.5,.8,1.25,2.5,1.6,1.4,'navy');box(-4.5,1.67,1.25,2.5,.12,1.4,'metal');
  label('SERVICE BENCH',-4.5,1.25,1.98,2.1,.38);
 }
 if(!furnishingsOnly)return batchKit(root);
 const core=new T.Group(),detail=new T.Group();core.name='DistantCore';detail.name='DistantDetail';
 for(const o of [...root.children]){
  o.geometry.computeBoundingBox();const size=o.geometry.boundingBox.getSize(new T.Vector3()),span=Math.max(size.x,size.y,size.z);
  root.remove(o);if(span>=.60)core.add(o);else if(span>=.12)detail.add(o);else o.geometry.dispose();
 }
 root.add(batchKit(core),batchKit(detail));return root;
}
export function connectionGeometry(module){
 const k=kit(),{root,box,cyl}=k;
 for(const p of module.portals){
  const lift=p.kind==='lift';
  // Floor-level pads + independent freestanding status pillars for all modules.
  cyl(p.x,.017,p.z,.74,.033,lift?'amber':'teal');
  cyl(p.x,.058,p.z,.64,.040,'navy');
  const hatch=makePhysicalHatch(p);root.add(hatch.group);if(!root.userData.hatches)root.userData.hatches=new Map();root.userData.hatches.set(p.id,hatch);

 }
 return root;
}
