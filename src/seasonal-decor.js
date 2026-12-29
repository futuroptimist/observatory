import * as T from 'three';
// Static packs are built lazily and attached only in the active room. No
// animated flashing or simulated fireworks; all lights are steady.
const materials={
 evergreen:{color:0x1e6740,roughness:.94},pine:{color:0x3f9863,roughness:.9},
 red:{color:0xc92c3c,roughness:.45,metalness:.22},cream:{color:0xffead1,roughness:.6},
 gold:{color:0xf5b94b,roughness:.28,metalness:.75,emissive:0x51300c,emissiveIntensity:.35},
 silver:{color:0xe1e8f9,roughness:.25,metalness:.72},midnight:{color:0x233274,roughness:.4,metalness:.35},
 warm:{color:0xffdd9b,emissive:0xffb34b,emissiveIntensity:1.9,roughness:.45},
 ice:{color:0xa5eafa,emissive:0x379bc9,emissiveIntensity:.8,roughness:.4},
 rose:{color:0xc86f9d,roughness:.3,metalness:.55}
};
function starGeometry(){
 const s=new T.Shape();
 for(let i=0;i<10;i++){
  const a=Math.PI/2+i*Math.PI/5,r=i%2===0?1:.42,x=Math.cos(a)*r,y=Math.sin(a)*r;
  if(i===0)s.moveTo(x,y);else s.lineTo(x,y);
 }
 s.closePath();
 const geo=new T.ExtrudeGeometry(s,{depth:.10,bevelEnabled:true,bevelSize:.035,bevelThickness:.035,bevelSegments:1});
 geo.translate(0,0,-.05);return geo;
}
function decorKit(){
 const root=new T.Group(),batches=new Map(),geometries={
  sphere:new T.SphereGeometry(1,10,7),box:new T.BoxGeometry(1,1,1),
  cone:new T.ConeGeometry(1,1,20),torus:new T.TorusGeometry(1,.12,8,32),star:starGeometry()
 };
 const obj=new T.Object3D();
 function part(shape,material,x,y,z,sx,sy=sx,sz=sx,rx=0,ry=0,rz=0){
  const key=shape+'-'+material;
  if(!batches.has(key))batches.set(key,{geometry:geometries[shape],material:new T.MeshStandardMaterial(materials[material]),matrices:[]});
  obj.position.set(x,y,z);obj.scale.set(sx,sy,sz);obj.rotation.set(rx,ry,rz);obj.updateMatrix();batches.get(key).matrices.push(obj.matrix.clone());
 }
 function finish(){
  for(const {geometry,material,matrices} of batches.values()){
   const mesh=new T.InstancedMesh(geometry,material,matrices.length);
   matrices.forEach((m,i)=>mesh.setMatrixAt(i,m));mesh.computeBoundingSphere();
   mesh.castShadow=true;mesh.receiveShadow=true;root.add(mesh);
  }
  return root;
 }
 return {root,part,finish};
}
function plaque(root,text,x,y,z,width,theme){
 const cn=document.createElement('canvas');cn.width=768;cn.height=144;
 const ctx=cn.getContext('2d');
 ctx.fillStyle=theme==='christmas'?'#102f27':'#152449';ctx.fillRect(0,0,cn.width,cn.height);
 ctx.strokeStyle=theme==='christmas'?'#e5ae58':'#e7ce86';ctx.lineWidth=5;ctx.strokeRect(7,7,754,130);
 ctx.font='700 54px system-ui';ctx.fillStyle='#fff0cc';ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.fillText(text,384,72,710);
 const t=new T.CanvasTexture(cn);t.colorSpace=T.SRGBColorSpace;
 const mesh=new T.Mesh(new T.PlaneGeometry(width,width*144/768),new T.MeshBasicMaterial({map:t}));
 mesh.position.set(x,y,z);root.add(mesh);
}
function gift(p,x,y,z,size,color){
 p('box',color,x,y+size*.4,z,size,size*.8,size);
 p('box','gold',x,y+size*.8+.008,z,size*.18,.018,size*1.02);
 p('box','gold',x,y+size*.8+.015,z,size*1.02,.024,size*.18);
 // A raised wrap should not share the present's top or bottom plane.
 // Seat the vertical ribbon runs 2 mm inside each cap; top ribbons remain.
 p('box','gold',x,y+size*.4,z-size*.505,size*.18,size*.80-.004,.018);
 p('box','gold',x+size*.505,y+size*.4,z,.018,size*.80-.004,size*.18);
 for(const angle of [-.6,.6])p('torus','gold',x,y+size*.89,z,size*.12,size*.16,size*.12,Math.PI/2,0,angle);
}
function tree(p,x,y,z,scale=1){
 p('box','gold',x,y+.25*scale,z,.32*scale,.5*scale,.32*scale);
 for(let tier=0;tier<5;tier++){
  const r=(1.15-tier*.16)*scale,cy=y+(.75+tier*.48)*scale;
  p('cone',tier%2?'pine':'evergreen',x,cy,z,r,1.35*scale,r);
  for(let i=0;i<12;i++){
   const a=i*Math.PI/6+tier*.37,cr=r*.79;
   p('sphere',i%3===0?'red':i%3===1?'gold':'warm',x+Math.cos(a)*cr,cy-.42*scale,z+Math.sin(a)*cr,.075*scale);
  }
 }
 p('star','gold',x,y+3.30*scale,z,.30*scale,.30*scale,.22*scale);
}
// Adjacent swags share their junction foliage, ornament and ribbon bow.
// Build each junction once rather than rendering coincident duplicate solids.
function arcGarland(p,from,to,height,z,includeStart=true){
 const count=22;
 for(let i=includeStart?0:1;i<=count;i++){
  const t=i/count,x=from+(to-from)*t,y=height-.42*Math.sin(t*Math.PI);
  p('sphere',i%2?'pine':'evergreen',x,y,z,.20,.15,.16);
  if(i%2===0)p('sphere',i%4===0?'warm':'red',x,y-.10,z+.13,.065);
 }
 for(const x of includeStart?[from,to]:[to]){
  // The two folded ribbons cross visually, but sit at distinct depths.
  // Equal-depth ellipsoid facets fought at each bow even after deduplication.
  p('sphere','red',x,height,z+.138,.17,.075,.05,0,0,.58);
  p('sphere','red',x,height,z+.162,.17,.075,.05,0,0,-.58);
 }
}
function confetti(p,x,y,z,span){
 const colors=['gold','silver','rose','ice','midnight'];
 for(let i=0;i<45;i++){
  const f=(i*.61803398875)%1,a=i*2.3999632297,r=.2+span*((i*37%47)/47);
  p('box',colors[i%colors.length],x+Math.cos(a)*r,y+f*.48,z+Math.sin(a)*r,.12,.025,.085,.25*i,.18*i,.11*i);
 }
}
function makeNewYearDisplay(p,x,y,z,scale=1){
 for(const [dx,dy,dz,size] of [[0,1.7,0,.72],[-.9,1.16,.1,.42],[.9,1.16,.1,.42],[-.55,2.38,0,.27],[.55,2.38,0,.27]]){
  p('star',dx===0?'gold':'silver',x+dx*scale,y+dy*scale,z+dz*scale,size*scale,size*scale,.28*scale,0,0,dx*.15);
 }
 for(let i=0;i<5;i++){
  const d=(i-2)*.42*scale;
  p('sphere',i%2?'midnight':'silver',x+d,y+.30*scale,z+.18*scale,.17*scale,.34*scale,.17*scale);
 }
 confetti(p,x,y+.12*scale,z,.95*scale);
}
export function makeSeasonalDecor(module,season){
 const {root,part:p,finish}=decorKit();root.name='Seasonal decorations / '+season;
 if(season==='normal')return root;
 const circular=module.kind==='blender';
 if(module.kind==='expansion'){
  // Large-room decorations hang on the distant rear wall, never in any
  // equipment bay or the central/perimeter walking corridors.
  if(season==='christmas'){
   for(let x=-14.5;x<14;x+=5.8)arcGarland(p,x,Math.min(x+5.8,14.5),3.65,-13.12,x===-14.5);
   plaque(root,'MERRY CHRISTMAS',0,4.13,-13.08,5.4,'christmas');
  }else if(season==='newyear'){
   plaque(root,'HAPPY NEW YEAR',0,4.13,-13.08,5.4,'newyear');
   for(let i=0;i<23;i++){const x=-13.2+i*1.2,y=3.05+.23*Math.cos(i*.9);p('star',i%2?'gold':'silver',x,y,-13.08,.28,.28,.07,0,0,i*.37);p('sphere','warm',x,y+.42,-13.08,.05);}
  }
  return finish();
 }

 if(season==='christmas'){
  if(circular){
   // Decorative garlands run above the existing perimeter instruments;
   // their floor footprints and the inward skylight stay unchanged.
   for(let i=0;i<68;i++){
    const a=Math.PI+i*Math.PI/67,x=Math.cos(a)*7.6,z=Math.sin(a)*7.6;
    p('sphere',i%2?'pine':'evergreen',x,2.54-.17*Math.sin(i*Math.PI/8),z,.30,.18,.26);
    if(i%2===0)p('sphere',i%4===0?'red':'warm',x*.985,2.4-.17*Math.sin(i*Math.PI/8),z*.985,.09);
   }
   // Above the instrument table at the far right, away from telescope.
   tree(p,4.85,1.6,-6.3,.48);
   gift(p,4.27,1.6,-6.2,.41,'red');gift(p,5.45,1.6,-6.2,.36,'evergreen');
   plaque(root,'MERRY CHRISTMAS',0,3.55,-7.7,4.5,'christmas');
  }else{
   arcGarland(p,-7.3,-2.6,3.44,-6.35);arcGarland(p,-2.6,2.6,3.44,-6.35,false);arcGarland(p,2.6,7.3,3.44,-6.35,false);
   plaque(root,'MERRY CHRISTMAS',0,3.86,-6.45,4.25,'christmas');
   if(module.kind==='commons'){
    tree(p,0,.42,-3.3,.91);
    for(let i=0;i<5;i++){const a=i*Math.PI*2/5;gift(p,Math.cos(a)*1.08,.42,-3.3+Math.sin(a)*1.08,.42,i%2?'red':'evergreen');}
    const lamp=new T.PointLight(0xffbc75,7,4,2);lamp.position.set(0,2.6,-3.1);root.add(lamp);
   }else{
    // Current fixed equipment footprint supports smaller wall wreaths.
    for(const x of [-4.8,4.8]){
     p('torus','evergreen',x,2.58,-6.35,.48,.48,.48);
     for(let i=0;i<12;i++){const a=i*Math.PI/6;p('sphere',i%2?'warm':'red',x+.48*Math.cos(a),2.58+.48*Math.sin(a),-6.22,.075);}
    }
   }
  }
 }else if(season==='newyear'){
  const z=circular?-7.35:-6.38;
  plaque(root,'HAPPY NEW YEAR',0,circular?3.55:3.82,z,4.5,'newyear');
  for(let i=0;i<13;i++){
   const x=-6.6+i*1.1,yy=2.75+.33*Math.cos(i*.9),zz=circular?-Math.sqrt(Math.max(6.9*6.9-x*x,.5)):z+.1;
   p('star',i%2?'silver':'gold',x,yy,zz,.22+.07*(i%3),.22+.07*(i%3),.06,0,0,i*.37);
   p('sphere',i%2?'ice':'warm',x,yy+.42,zz,.052);
  }
  if(module.kind==='commons'){
   makeNewYearDisplay(p,0,.42,-3.3,1.1);
   const lamp=new T.PointLight(0xffdc98,6,4,2);lamp.position.set(0,2.3,-3.1);root.add(lamp);
  }else if(circular){
   makeNewYearDisplay(p,4.85,1.6,-6.3,.60);
  }else{
   for(const x of [-4.8,4.8])p('torus','gold',x,2.55,-6.35,.44,.44,.44);
  }
 }
 return finish();
}
