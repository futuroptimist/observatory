import * as THREE from 'three';
import {shadowProfile} from './graphics-preferences.js';
import {AU_KM,SATURN_RADIUS,SATURN_POLAR_RADIUS,SUN_RADIUS,RINGS,add,sub,mul,dot,cross,length,unit,angularDiameter} from './orbital-mechanics.js';

// Visual calibration, not radiometry: direct irradiance follows an inverse
// square relative to the teaching orbit; diffuse planetary phase follows a
// Lambert sphere and its apparent disk area. Practical station lights and
// static PMREM provide bounded approximate indirect light, not real-time GI.
const REFERENCE_SUN_DISTANCE=9.53667594*AU_KM;
const REFERENCE_SATURN_DISTANCE=155000;
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function lambertPhase(cosine){
 const a=Math.acos(clamp(cosine,-1,1));return clamp((Math.sin(a)+(Math.PI-a)*Math.cos(a))/Math.PI,0,1);
}
function smoothstep(lo,hi,x){const t=clamp((x-lo)/(hi-lo),0,1);return t*t*(3-2*t);}
function globeBlocksRay(ray,center,pole){
 // The physical sky has this same oblate spheroid and local pole.
 const scaled=v=>add(mul(v,1/SATURN_RADIUS),mul(pole,dot(v,pole)*(1/SATURN_POLAR_RADIUS-1/SATURN_RADIUS)));
 const d=scaled(ray),o=scaled(mul(center,-1)),a=dot(d,d),b=dot(o,d),c=dot(o,o)-1;
 const discriminant=b*b-a*c;return discriminant>=0&&(-b+Math.sqrt(discriminant))/a>0;
}
function ringTransmission(ray,center,pole,solarDistance,solarRadius){
 const denominator=dot(ray,pole);if(Math.abs(denominator)<1e-8)return 1;
 const t=dot(center,pole)/denominator;if(t<=0||t>=solarDistance)return 1;
 const radius=length(sub(mul(ray,t),center));
 // Feather one projected solar angular radius into each band edge. The
 // model's decorative ring opacity approximates transmission only.
 const feather=Math.max(1,t*Math.tan(solarRadius));
 let transmission=1;
 for(const [inner,outer,,opacity] of RINGS){
  const coverage=smoothstep(inner-feather,inner+feather,radius)*(1-smoothstep(outer-feather,outer+feather,radius));
  transmission*=1-opacity*coverage;
 }
 return clamp(transmission,0,1);
}
export function directSolarVisibility(state){
 const sunDistance=length(state.sun),direction=unit(state.sun),center=state.saturn,pole=unit(state.pole);
 const solarRadius=angularDiameter(SUN_RADIUS,sunDistance)/2;
 const tangent=unit(cross(Math.abs(direction[1])>.95?[1,0,0]:[0,1,0],direction)),bitangent=cross(direction,tangent);
 // Deterministic disk samples approximate the short partial-eclipse interval.
 // No frame-random sampling or enlarged solar disk.
 const rays=[direction];
 for(const [n,r] of [[6,.45],[12,.85]])for(let i=0;i<n;i++){
  const a=2*Math.PI*i/n,offset=add(mul(tangent,Math.cos(a)*r*Math.tan(solarRadius)),mul(bitangent,Math.sin(a)*r*Math.tan(solarRadius)));
  rays.push(unit(add(direction,offset)));
 }
 return rays.reduce((sum,ray)=>sum+(globeBlocksRay(ray,center,pole)?0:ringTransmission(ray,center,pole,sunDistance,solarRadius)),0)/rays.length;
}
export function lightingState(state){
 const sunDistance=length(state.sun),planetDistance=length(state.saturn);
 const sunDirection=unit(state.sun),saturnDirection=unit(state.saturn);
 const phase=lambertPhase(dot(unit(mul(state.saturn,-1)),unit(sub(state.sun,state.saturn))));
 const sunFactor=clamp((REFERENCE_SUN_DISTANCE/sunDistance)**2,.65,1.55);
 const diskFactor=clamp((REFERENCE_SATURN_DISTANCE/planetDistance)**2,0,2);
 const solarVisibility=directSolarVisibility(state);
 const saturnAngularRadius=angularDiameter(SATURN_RADIUS,planetDistance)/2;
 return {sunDirection,saturnDirection,phase,solarVisibility,sunAngularDiameter:angularDiameter(SUN_RADIUS,sunDistance),saturnAngularRadius,
  // Artist-exposed light weights, deliberately not photometric watt values.
  sunIntensity:2.55*sunFactor*solarVisibility,
  saturnIntensity:1.0*phase*diskFactor*sunFactor,
  // One broad shadow-map filter approximates an extended disk. Actual
  // geometry silhouettes cast; variable penumbra is not path-traced.
  saturnPenumbra:clamp(2.3+saturnAngularRadius*9,3,8)};
}
// Lower detail per map rather than lower shadow frame cadence. Treat the
// two celestial cast shadows independently, including opposing directions.
export const shadowMapSize=coarse=>shadowProfile('medium',{coarse}).size;
function positionDirection(light,dir){
 // Parallel transport the light camera's up vector; avoid a shadow-frustum
 // flip when a spinning direction passes close to the old up axis.
 const direction=new THREE.Vector3(...dir),up=light.shadow.camera.up;
 const projected=up.clone().addScaledVector(direction,-up.dot(direction));
 if(projected.lengthSq()<1e-6){
  projected.set(Math.abs(direction.z)<.9?0:1,0,Math.abs(direction.z)<.9?1:0);
  projected.addScaledVector(direction,-projected.dot(direction));
 }
 up.copy(projected.normalize());light.position.copy(light.target.position).addScaledVector(direction,27);
}
function directional(group,color,intensity,mapSize,radius){
 const light=new THREE.DirectionalLight(color,intensity);
 light.target.position.set(0,1,0);light.castShadow=true;
 Object.assign(light.shadow.camera,{left:-14,right:14,top:14,bottom:-14,near:.1,far:61});
 light.shadow.mapSize.set(mapSize,mapSize);light.shadow.bias=-.00032;light.shadow.normalBias=.018;
 light.shadow.radius=radius;light.shadow.autoUpdate=true;light.shadow.needsUpdate=true;
 group.add(light,light.target);return light;
}
export function makeOrbitalLighting(group,{coarse=false,quality='medium',maxTextureSize=Infinity}={}){
 let profile=shadowProfile(quality,{coarse,maxTextureSize}),mapSize=profile.size;
 // Practical broad overhead station light and weak bounced illumination
 // retain readability through eclipses or when the deck faces away.
 const hemisphere=new THREE.HemisphereLight(0xd1e0eb,0x54636a,.5);
 const ambient=new THREE.AmbientLight(0xd8dfdf,.11);
 group.add(hemisphere,ambient);
 // Broad overhead practical fill illuminates the scene without introducing
 // a third hard/directional cast shadow competing with celestial sources.
 const practical=new THREE.HemisphereLight(0xe4eced,0x718088,.68);group.add(practical);
 const sun=directional(group,0xffecd1,0,mapSize||256,.8);sun.name='Direct sunlight';
 const saturn=directional(group,0xffd4a1,0,mapSize||256,3);saturn.name='Saturn-reflected light';
 const desk=new THREE.PointLight(0xffb46a,18,7,2);desk.position.set(-7.5,2,-2.2);group.add(desk);
 let snapshot=null,updates=0,shadowUpdates=0;let shadowScale=mapSize/(shadowMapSize(coarse)||512);
 const lights=[sun,saturn];let shadowExtent=14;
 // Release old GPU targets before changing resolution; Three otherwise
 // retains its allocated map when shadow.mapSize is modified in place.
 function applyProfile(next,coarsePointer){
  const changed=next.size!==mapSize||next.enabled!==profile.enabled;
  profile=next;mapSize=next.size;shadowScale=mapSize/shadowMapSize(coarsePointer);
  for(const light of lights){
   if(changed){for(const key of ['map','mapPass']){light.shadow[key]?.dispose();light.shadow[key]=null;}}
   light.castShadow=next.enabled;if(next.enabled)light.shadow.mapSize.set(mapSize,mapSize);
   light.shadow.needsUpdate=next.enabled;
  }
  sun.shadow.radius=.8*shadowScale;saturn.shadow.radius=(snapshot?.saturnPenumbra??6)*.5*shadowScale;
  return {...profile};
 }
 applyProfile(profile,coarse);
 return {
  setShadowQuality(quality,options={}){return applyProfile(shadowProfile(quality,options),!!options.coarse);},
  setModuleExtent(extent){
   if(!Number.isFinite(extent)||extent<14||extent>24||extent===shadowExtent)return;
   shadowExtent=extent;
   for(const light of lights){
    Object.assign(light.shadow.camera,{left:-extent,right:extent,top:extent,bottom:-extent});
    light.shadow.camera.updateProjectionMatrix();light.shadow.needsUpdate=profile.enabled;
   }
  },
  update(state){
   // Called exactly once for every station render, including an unchanged
   // orbital state with moving crab/camera or a repeated snapshot render.
   const next=lightingState(state);
   positionDirection(sun,next.sunDirection);positionDirection(saturn,next.saturnDirection);
   sun.intensity=next.sunIntensity;saturn.intensity=next.saturnIntensity;saturn.shadow.radius=next.saturnPenumbra*.5*shadowScale;
   if(profile.enabled){for(const light of lights)light.shadow.needsUpdate=true;shadowUpdates++;}
   snapshot=next;updates++;return true;
  },
  getSnapshot(){return snapshot?{...snapshot,lightingUpdates:updates,shadowUpdates,shadowMapSize:mapSize,shadowCasters:profile.casters,shadowQuality:profile.quality,shadowTargets:lights.map(l=>({width:l.shadow.map?.width??0,height:l.shadow.map?.height??0})),shadowExtent}:null;}
 };
}
// All opaque physical meshes participate; transparent glazing, guides,
// holograms/labels and the local contact overlay do not cast false shadows.
export function enablePhysicalShadows(root){
 root.traverse(o=>{if(!o.isMesh)return;
  const materials=Array.isArray(o.material)?o.material:[o.material];
  const physical=materials.length>0&&materials.every(m=>m?.isMeshStandardMaterial&&!m.transparent&&m.opacity>=.9&&m.depthWrite!==false);
  o.castShadow=physical;o.receiveShadow=physical;
 });
}
