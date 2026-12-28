import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {readFile} from 'node:fs/promises';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';
import {AU_KM,ORBIT_PERIOD,SUN_RADIUS,SATURN_RADIUS,solarSystem,dot,length,unit,angularDiameter} from '../src/orbital-mechanics.js';
import {directSolarVisibility,lightingState,lambertPhase,makeOrbitalLighting,enablePhysicalShadows,shadowMapSize} from '../src/orbital-lighting.js';
import {makePhysicalSky} from '../src/physical-sky.js';
import {enhanceSurfaces,MATERIALS} from '../src/surfaces.js';
const near=(a,b,t=1e-9)=>assert.ok(Math.abs(a-b)<=t,a+' differs from '+b);
const vnear=(a,b,t=1e-9)=>a.forEach((x,i)=>near(x,b[i],t));
test('direct light and reflected disk use identical co-rotating sky vectors, bounded phase and inverse-distance factors',()=>{
 near(lambertPhase(1),1);near(lambertPhase(0),1/Math.PI);near(lambertPhase(-1),0);
 const a=lightingState(solarSystem(0,0)),b=lightingState(solarSystem(0,.6)),c=lightingState(solarSystem(ORBIT_PERIOD/2,0));
 near(length(a.sunDirection),1);near(length(a.saturnDirection),1);
 const state=solarSystem(0,.6);vnear(b.sunDirection,unit(state.sun));vnear(b.saturnDirection,unit(state.saturn));
 assert.ok(dot(a.sunDirection,b.sunDirection)<.99&&dot(a.saturnDirection,b.saturnDirection)<.99);
 near(a.phase,b.phase);assert.ok(a.saturnIntensity>c.saturnIntensity*10);
 for(let i=0;i<=32;i++){const s=lightingState(solarSystem(i*ORBIT_PERIOD/32,i*.27));assert.ok(s.phase>=0&&s.phase<=1&&s.sunIntensity>=0&&s.sunIntensity<=4&&s.saturnIntensity>=0&&s.saturnIntensity<=3.1);assert.ok(s.saturnPenumbra>=3&&s.saturnPenumbra<=8);}
 const clear={sun:[9.5*AU_KM,0,0],saturn:[0,155000,0],pole:[0,0,1]};
 const closer=lightingState({...clear,sun:[8.6*AU_KM,0,0]}),farther=lightingState({...clear,sun:[10.2*AU_KM,0,0]});assert.ok(closer.sunIntensity>farther.sunIntensity);
 const full={sun:[9.5*AU_KM,0,0],saturn:[-155000,0,0],pole:[0,1,0]};
 assert.ok(lightingState(full).saturnIntensity>lightingState({...full,saturn:[-310000,0,0]}).saturnIntensity*3.9);
});
test('opaque Saturn eclipses the real angular Sun; transparent ring bands attenuate without inventing an enlarged disk',()=>{
 const sun=[9.5*AU_KM,0,0];
 near(directSolarVisibility({sun,saturn:[155000,0,0],pole:[0,0,1]}),0);
 near(directSolarVisibility({sun,saturn:[-155000,0,0],pole:[0,0,1]}),1);
 // Ray crosses the equatorial plane outside the oblate globe, in a lit
 // annular band. Model attenuation is bounded, not total occultation.
 const d=directSolarVisibility({sun:[9.5*AU_KM,0,9.5*AU_KM*.1],saturn:[155000,105000,15500],pole:[0,0,1]});
 assert.ok(d>0&&d<1,'ring transmission '+d);
});
test('every rendered frame refreshes both celestial maps, at lower bounded resolution',()=>{
 const group=new T.Group();group.position.y=-5;
 const rig=makeOrbitalLighting(group,{coarse:true}),a=solarSystem(12600,4.34),b=solarSystem(11700,4.27);
 const casters=group.children.filter(o=>o.isDirectionalLight&&o.castShadow);
 assert.equal(casters.length,2);assert.equal(shadowMapSize(false),512);assert.equal(shadowMapSize(true),256);
 assert.ok(casters.every(l=>l.shadow.mapSize.x===256&&l.shadow.autoUpdate===true));
 for(const state of [a,a,a,b,b]){
  for(const light of casters)light.shadow.needsUpdate=false;
  assert.ok(rig.update(state));assert.ok(casters.every(l=>l.shadow.needsUpdate));
 }
 assert.equal(rig.getSnapshot().shadowUpdates,5);assert.equal(rig.getSnapshot().shadowCasters,2);
 const [sun,saturn]=casters;const snap=rig.getSnapshot();
 vnear(unit(sun.position.clone().sub(sun.target.position).toArray()),snap.sunDirection);
 vnear(unit(saturn.position.clone().sub(saturn.target.position).toArray()),snap.saturnDirection);
 near(sun.intensity,snap.sunIntensity);near(saturn.intensity,snap.saturnIntensity);
 assert.ok(saturn.shadow.radius>sun.shadow.radius);
 for(const l of casters){const d=l.position.clone().sub(l.target.position).normalize();near(l.shadow.camera.up.dot(d),0,1e-7);near(l.shadow.camera.up.length(),1);}
});
test('shadows project away from each visible source in world coordinates on either deck, including opposite horizontal directions',()=>{
 const group=new T.Group();const rig=makeOrbitalLighting(group);
 for(const floorY of [0,-5])for(const [time,spin] of [[12600,4.34],[11700,4.27]]){
  group.position.y=floorY;const state=solarSystem(time,spin);rig.update(state);group.updateMatrixWorld(true);
  const [sun,saturn]=group.children.filter(o=>o.isDirectionalLight&&o.castShadow);
  const d=l=>l.getWorldPosition(new T.Vector3()).sub(l.target.getWorldPosition(new T.Vector3())).normalize();
  const ds=d(sun),dp=d(saturn);vnear(ds.toArray(),unit(state.sun));vnear(dp.toArray(),unit(state.saturn));
  assert.ok(ds.y>.35&&dp.y>.35);const origin=new T.Vector3(1,floorY+1.4,2);
  for(const [light,body] of [[sun,ds],[saturn,dp]]){
   const hit=origin.clone().addScaledVector(body,-1.4/body.y);near(hit.y,floorY);
   const displacement=hit.clone().sub(new T.Vector3(origin.x,floorY,origin.z));
   assert.ok(displacement.dot(new T.Vector3(body.x,0,body.z))<0);
   light.shadow.updateMatrices(light);
   const casterClip=origin.clone().applyMatrix4(light.shadow.matrix);
   const floorClip=hit.clone().applyMatrix4(light.shadow.matrix);
   near(casterClip.x,floorClip.x,1e-7);near(casterClip.y,floorClip.y,1e-7);
   assert.ok(floorClip.z>casterClip.z); // floor behind the cast point
  }
  assert.ok(ds.x*dp.x+ds.z*dp.z<0); // dominant Sun shadow may point toward Saturn
 }
});
test('actual physical Sun keeps its true angular size and same direction across time, spin and zoom',()=>{
 const sky=makePhysicalSky(),main=new T.PerspectiveCamera(54,1.5);let scene,camera;const renderer={render(s,c){scene=s;camera=c;}};
 for(const [time,spin,fov] of [[0,0,54],[ORBIT_PERIOD*.37,1.5,18],[ORBIT_PERIOD*2,3,7]]){
  const state=sky.update(time,spin);main.fov=fov;main.updateProjectionMatrix();sky.render(renderer,main);
  const sun=scene.getObjectByName('Sun'),radius=sun.scale.x,distance=sun.position.length(),angular=2*Math.asin(radius/distance);
  near(angular,angularDiameter(SUN_RADIUS,length(state.sun)));vnear(unit(sun.position.toArray()),lightingState(state).sunDirection);
  assert.equal(camera.fov,fov);assert.ok(angular<.002,'Sun intentionally tiny');
  // When aimed at the actual disk, its screen diameter follows perspective
  // rather than a fixed minimum pixel size or enlarged sprite.
  camera.position.set(0,0,0);camera.lookAt(sun.position);camera.updateMatrixWorld(true);
  const tangent=new T.Vector3(1,0,0).applyQuaternion(camera.quaternion);
  const nearTangent=sun.position.clone().multiplyScalar(Math.cos(angular/2)**2).addScaledVector(tangent,distance*Math.sin(angular/2)*Math.cos(angular/2));
  const p=nearTangent.project(camera);near(p.x,Math.tan(angular/2)/Math.tan(T.MathUtils.degToRad(fov/2))/camera.aspect,1e-8);
 }
});
test('actual crab and room meshes cast/receive only physical shadows; transparent and basic overlays stay out',async()=>{
 for(const name of ['crab','observatory']){
  const b=await readFile(new URL('../assets/'+name+'.glb',import.meta.url)),g=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
  enablePhysicalShadows(g.scene);let solids=0,transparent=0;g.scene.traverse(o=>{if(o.isMesh){if(o.material.transparent){transparent++;assert.equal(o.castShadow,false);}else{solids++;assert.ok(o.castShadow&&o.receiveShadow);}}});assert.ok(solids>10);
  if(name==='observatory')assert.ok(transparent>0);
 }
 const g=new T.Group(),geo=new T.BoxGeometry(1,1,1),basic=new T.Mesh(geo,new T.MeshBasicMaterial()),glass=new T.Mesh(geo,new T.MeshStandardMaterial({transparent:true,opacity:.2}));g.add(basic,glass);enablePhysicalShadows(g);assert.equal(basic.castShadow,false);assert.equal(glass.castShadow,false);
});
test('selective PBR keeps authored maps and colors; coated metal and crab shell are mostly dielectric',()=>{
 const m=new T.MeshStandardMaterial({name:'Steel blue enamel',color:0x68899a,map:new T.Texture(),normalMap:new T.Texture(),roughnessMap:new T.Texture()});
 const original=[m.map,m.normalMap,m.roughnessMap,m.color.getHex()],g=new T.Mesh(new T.BoxGeometry(),m);enhanceSurfaces(g);
 assert.deepEqual([m.map,m.normalMap,m.roughnessMap,m.color.getHex()],original);assert.ok(m.metalness<.2);
 assert.ok(MATERIALS['Deep navy powdercoat'].metal<.2&&MATERIALS['Kepler vermilion'].metal<.05&&MATERIALS['Brushed nickel'].metal>.8);
});
