import * as THREE from 'three';
import {solarSystem,SATURN_RADIUS,SATURN_POLAR_RADIUS,SUN_RADIUS,RINGS,MOONS,angularDiameter,length} from './orbital-mechanics.js';
// Separate sky pass; station depth precision and camera clipping unchanged.
// All planet/ring/moon meshes use common kilometre scale. The very distant
// Sun is placed on a sphere with the same true angular diameter.
const S=0.001;
// Label anchors are exact body-center projections. A hidden ancestor, glass,
// and non-depth-writing decorative overlays do not obstruct a ray.
function opaqueHit(hit){
 let object=hit.object;
 if(!object.isMesh)return false;
 for(let node=object;node;node=node.parent)if(!node.visible)return false;
 const material=Array.isArray(object.material)?object.material[hit.face?.materialIndex??0]:object.material;
 return !!material&&material.visible&&material.depthWrite!==false&&(!material.transparent||material.opacity>=.9);
}
export function projectLabels(targets,skyCamera,stationCamera,stationScene,width,height){
 if(width<120||height<80)return [];
 const result=[],skyRay=new THREE.Raycaster(),stationRay=new THREE.Raycaster();
 skyCamera.updateMatrixWorld(true);stationCamera.updateMatrixWorld(true);
 const skySolids=targets.map(t=>t.solid);
 for(const target of targets){
  const center=target.center.getWorldPosition(new THREE.Vector3());
  const direction=center.clone().sub(skyCamera.position).normalize();
  const cameraLocal=center.clone().applyMatrix4(skyCamera.matrixWorldInverse);
  if(cameraLocal.z>=0)continue;
  const p=center.clone().project(skyCamera);
  if(!Number.isFinite(p.x)||!Number.isFinite(p.y)||p.z< -1||p.z>1||Math.abs(p.x)>1||Math.abs(p.y)>1)continue;
  const x=(p.x+1)*width/2,y=(1-p.y)*height/2;
  // Anchor must remain in frame together with the full 104×27px callout.
  if(x<53||x>width-53||y<33||y>height-4)continue;
  if(result.some(r=>Math.abs(r.x-x)<108&&Math.abs(r.y-y)<34))continue;
  skyRay.set(skyCamera.position,direction);skyRay.far=center.distanceTo(skyCamera.position)+.001;
  const skyHit=skyRay.intersectObjects(skySolids,false)[0];
  if(skyHit?.object!==target.solid)continue;
  // Main scene uses meters, so use its own camera origin and clipping limit.
  // Transparent rings are deliberately not opaque occluders; opaque objects
  // in the actual room, tether and station are.
  stationRay.set(stationCamera.position,direction);stationRay.far=stationCamera.far;
  if(stationRay.intersectObjects(stationScene.children,true).some(opaqueHit))continue;
  result.push({name:target.name,x,y});
 }
 return result;
}
function seeded(seed){return ()=>{seed=(seed*1664525+1013904223)>>>0;return seed/4294967296};}
// The same illustrative star field is built once in the physical sky.
function makeBackdrop(){
 const rand=seeded(8175),verts=[],colors=[],color=new THREE.Color();
 for(let i=0;i<1250;i++){
  const theta=rand()*Math.PI*2,u=rand()*2-1,r=850+rand()*180,xy=Math.sqrt(1-u*u);
  verts.push(r*Math.cos(theta)*xy,r*u,r*Math.sin(theta)*xy);
  color.setHSL(.51+rand()*.15,.32+rand()*.30,.48+rand()*.42);colors.push(color.r,color.g,color.b);
 }
 const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));geo.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const backdrop=new THREE.Points(geo,new THREE.PointsMaterial({vertexColors:true,size:1.4,sizeAttenuation:true,transparent:true,opacity:.9,depthWrite:false}));
 backdrop.name='Illustrative star field';backdrop.scale.setScalar(10);return backdrop;
}
export function makePhysicalSky(){
 const scene=new THREE.Scene();scene.background=new THREE.Color(0x07111d);
 const camera=new THREE.PerspectiveCamera(54,1,1,15000);
 const backdrop=makeBackdrop();scene.add(backdrop);
 const saturn=new THREE.Group();saturn.name='Saturn';scene.add(saturn);
 const geometry=new THREE.SphereGeometry(SATURN_RADIUS*S,96,48), attr=geometry.attributes.position;
 const color=new THREE.Color(),colors=[];
 for(let j=0;j<attr.count;j++){
  const y=attr.getY(j)/(SATURN_RADIUS*S);
  const band=.52+.27*Math.sin(y*33)+.12*Math.sin(y*76)+.07*Math.cos(y*137);
  color.setHSL(.10+.018*band,.28+.27*band,.46+.15*band);colors.push(color.r,color.g,color.b);
 }
 geometry.setAttribute('color',new THREE.Float32BufferAttribute(colors,3));
 const globe=new THREE.Mesh(geometry,new THREE.MeshStandardMaterial({vertexColors:true,roughness:1}));
 globe.scale.y=SATURN_POLAR_RADIUS/SATURN_RADIUS;saturn.add(globe);
 for(const [inner,outer,tint,opacity] of RINGS){
  const material=new THREE.MeshBasicMaterial({color:tint,side:THREE.DoubleSide,transparent:true,opacity,depthWrite:false});
  const ring=new THREE.Mesh(new THREE.RingGeometry(inner*S,outer*S,160),material);
  ring.rotation.x=-Math.PI/2;saturn.add(ring);
 }
 const moonColors=[0x9c9892,0xd8e2e7,0xc8c9c6,0xb6b4b2,0xbfc1c2,0xc8a366,0x9b8370,0xa69888];
 const moons=MOONS.map((m,i)=>{
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(m.radius*S,24,16),new THREE.MeshStandardMaterial({color:moonColors[i],roughness:1}));mesh.name=m.name;scene.add(mesh);return mesh;
 });
 const sun=new THREE.Mesh(new THREE.SphereGeometry(1,24,16),new THREE.MeshBasicMaterial({color:0xfff3d2,toneMapped:false}));sun.name='Sun';scene.add(sun);
 const light=new THREE.DirectionalLight(0xffedcd,2.6);scene.add(light,light.target);
 // Low ambient fill intentionally reveals night-side shape, not photometry.
 scene.add(new THREE.AmbientLight(0xa5bdd2,.10));
 const vector=v=>new THREE.Vector3(...v);
 function update(t,spin,worldToLocal=null){
  const globalState=solarSystem(t,spin);
  const rotate=v=>worldToLocal?vector(v).applyQuaternion(worldToLocal).toArray():v;
  const state=worldToLocal?{...globalState,saturn:rotate(globalState.saturn),sun:rotate(globalState.sun),pole:rotate(globalState.pole),moons:globalState.moons.map(m=>({...m,position:rotate(m.position)}))}:globalState;
  saturn.position.copy(vector(state.saturn).multiplyScalar(S));
  saturn.quaternion.setFromUnitVectors(new THREE.Vector3(0,1,0),vector(state.pole));
  state.moons.forEach((m,i)=>moons[i].position.copy(vector(m.position).multiplyScalar(S)));
  const sunDir=vector(state.sun).normalize();
  sun.position.copy(sunDir).multiplyScalar(11000);
  sun.scale.setScalar(11000*Math.sin(angularDiameter(SUN_RADIUS,length(state.sun))/2));
  light.position.copy(sunDir).multiplyScalar(10000);
  backdrop.quaternion.setFromAxisAngle(new THREE.Vector3(0,0,1),spin);if(worldToLocal)backdrop.quaternion.premultiply(worldToLocal);
  return state;
 }
 function render(renderer,mainCamera){
  camera.quaternion.copy(mainCamera.quaternion);camera.aspect=mainCamera.aspect;camera.fov=mainCamera.fov;camera.updateProjectionMatrix();
  renderer.render(scene,camera);
 }
 const targets=[{name:'Saturn',center:saturn,solid:globe},{name:'Sun',center:sun,solid:sun},
  ...moons.map(m=>({name:m.name,center:m,solid:m}))];
 return {update,render,labels:(mainCamera,stationScene,w,h)=>projectLabels(targets,camera,mainCamera,stationScene,w,h)};
}
