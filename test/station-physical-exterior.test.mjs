import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {MODULES} from '../src/station-modules.js';import {CAPS,MODULE_CAP} from '../src/station-cap-topology.js';import {MODULE_POSES,uniquePhysicalRoutes,pressureSample,fromWorld,toWorld} from '../src/station-physical-layout.js';import {makePhysicalStationExterior,physicalTubeGeometry} from '../src/station-physical-exterior.js';import {SKYLIGHT_EYE,SKYLIGHT_TARGET,scopePose,scopeLimits} from '../src/skylight-camera.js';
const V=a=>new T.Vector3(...a);
test('actual ten rendered tangent shells belong to exactly one real cap and share physical poses; pressure rendered rings meet actual threshold centers',()=>{
 for(const compact of [false,true]){
 const x=makePhysicalStationExterior({compact});x.group.updateMatrixWorld(true);
 try{assert.equal(x.shellGroups.size,10);assert.equal(x.routeGroups.size,8);
 for(const cap of Object.values(CAPS)){const group=cap.id==='near'?x.inhabitedGroup:x.counterweightGroup,actual=group.children.filter(o=>o.userData.moduleId).map(o=>o.userData.moduleId).sort();assert.deepEqual(actual,[...cap.modules].sort());assert.equal(group.scale.y,1,'no mirrored visual duplicate');}
 for(const m of Object.values(MODULES)){const o=x.shellGroups.get(m.id),cap=MODULE_CAP[m.id]==='near'?x.inhabitedGroup:x.counterweightGroup;
  assert.equal(o.parent,cap);assert.equal(o.userData.navigable,true);assert.ok(o.position.distanceTo(V(MODULE_POSES[m.id].position))<1e-8);assert.ok(Math.abs(o.quaternion.dot(new T.Quaternion(...MODULE_POSES[m.id].quaternion)))>1-1e-9);
 }
 for(const route of uniquePhysicalRoutes().filter(r=>r.kind!=='tether')){const r=x.routeGroups.get([route.source,route.target].sort().join('|')),a=r.tube.geometry.attributes.position,sectors=compact?16:20;
  for(const [offset,expected]of [[0,route.sourceDock.axisThreshold],[a.count-sectors,route.targetDock.axisThreshold]]){
   let center=new T.Vector3();for(let i=0;i<sectors;i++)center.add(new T.Vector3().fromBufferAttribute(a,offset+i));center.multiplyScalar(1/sectors);assert.ok(center.distanceTo(V(expected))<2e-5);
  }
 }
 let tris=0,meshes=0;x.group.traverse(o=>{if(!o.isMesh)return;meshes++;tris+=(o.isInstancedMesh?o.count:1)*(o.geometry.index?.count??o.geometry.attributes.position.count)/3;assert.equal(o.castShadow,false);});
 assert.ok(tris<240000&&meshes<300,'physical exterior budget '+tris+' '+meshes);
 x.setOmitted(['observatory']);assert.equal(x.shellGroups.get('observatory').visible,false);assert.equal(x.supportGroups.get('observatory').visible,false);assert.ok([...x.routeGroups.values()].every(e=>e.group.visible));
 }finally{x.dispose();}
 }
});
test('actual tangent skylight axis passes through original glass aperture toward the 400m far hub',()=>{
 const global=toWorld('observatory',SKYLIGHT_TARGET);assert.ok(V(global).distanceTo(new T.Vector3(0,400,0))<1e-8);
 const f=(4.36-SKYLIGHT_EYE[1])/(SKYLIGHT_TARGET[1]-SKYLIGHT_EYE[1]);const p=V(SKYLIGHT_EYE).lerp(V(SKYLIGHT_TARGET),f);assert.ok(Math.hypot(p.x,p.z)<1.52);
 for(const lens of [.25,.5,1])for(const aspect of [.4,1,1.6]){const a=scopeLimits(lens,aspect);for(let i=0;i<8;i++){const theta=i*Math.PI/4,s=scopePose({x:a*Math.cos(theta),y:a*Math.sin(theta),lens},aspect),r=V(s.position).lerp(V(s.target),(4.36-s.position[1])/(s.target[1]-s.position[1]));assert.ok(Math.hypot(r.x,r.z)<=1.521);}}
});
test('near opaque structures leave the far shell centre silhouettes visible from the physical skylight',()=>{
 const eye=V(toWorld('observatory',SKYLIGHT_EYE)),farCenters=CAPS.far.modules.map(id=>MODULE_POSES[id].position);
 for(const compact of [false,true]){const x=makePhysicalStationExterior({compact});try{
 x.setOmitted(['observatory']);x.group.updateMatrixWorld(true);const meshes=[];x.inhabitedGroup.traverseVisible(o=>{if(o.isMesh&&!o.material.transparent&&o.parent?.name!=='Selected exact route')meshes.push(o);});
 const ray=(target,max)=>{const dir=V(target).sub(eye),len=dir.length();return new T.Raycaster(eye,dir.normalize(),.02,Math.min(max,len-.08)).intersectObjects(meshes,false);};
 const blocked=[];for(const c of farCenters)if(ray(c,180).length)blocked.push(c);
 const pans=[];for(const lens of [.25,.5,1])for(const aspect of [.4,1,1.6]){const a=scopeLimits(lens,aspect);for(let i=0;i<8;i++){const theta=i*Math.PI/4,pose=scopePose({x:a*Math.cos(theta),y:a*Math.sin(theta),lens},aspect),hits=ray(toWorld('observatory',pose.target),180);if(hits.length)pans.push(hits[0].object.name);}}
 const center=ray([0,400,0],180);console.log('PHYSICAL_OPTICAL',JSON.stringify({compact,centers:blocked.length,pan:pans.length,central:center.length}));
 assert.equal(center.length,0,'central hub line of sight');assert.equal(blocked.length,0,'all five actual far center silhouettes remain visible');
 assert.equal(pans.length,0,'all sampled aperture-limited pan rays remain clear');
 }finally{x.dispose();}}
});
import {overlappingSurfaces,assertNoDepthConflicts} from '../scripts/depth-audit.mjs';
import {weldedRodGeometry} from '../src/station-physical-exterior.js';
test('adjacent old open cylinders compete at shallow bends; one indexed welded ring removes the actual same-front overlap',()=>{
 const m=new T.MeshStandardMaterial(),Y=new T.Vector3(0,1,0),p=[V([0,0,0]),V([0,0,2]),V([.001,0,4])],old=new T.Group();
 for(const [a,b]of [[p[0],p[1]],[p[1],p[2]]]){const d=b.clone().sub(a),o=new T.Mesh(new T.CylinderGeometry(.075,.075,d.length(),6,1,true),m);o.position.copy(a.clone().lerp(b,.5));o.quaternion.setFromUnitVectors(Y,d.normalize());old.add(o);}
 assert.ok(overlappingSurfaces(old).results.length>0,'historical real geometry must detect competing joint');
 const g=weldedRodGeometry(p,.075),mesh=new T.Mesh(g,m);assert.equal(g.attributes.position.count,18,'one shared ring per actual path vertex');assertNoDepthConflicts('continuous welded structural sweep',overlappingSurfaces(mesh));
});
test('both complete actual exterior cap and tube detail profiles have no unresolved coplanar or near-plane mesh conflicts',()=>{
 for(const compact of [false,true]){const x=makePhysicalStationExterior({compact});try{const r=overlappingSurfaces(x.group);assertNoDepthConflicts('actual full exterior '+(compact?'compact':'desktop'),r);assert.equal(x.shellGroups.size,10);assert.equal(x.routeGroups.size,8);assert.ok(r.triangleCount>65_000&&r.meshCount>100);for(const id of Object.keys(MODULES))assert.ok(x.shellGroups.get(id).children.length>0);console.log('EXTERIOR_DEPTH_STRICT',JSON.stringify({compact,meshes:r.meshCount,triangles:r.triangleCount,unresolved:r.results.length,closedContacts:r.contacts.length,culledOpposing:r.culledOpposing.length}));}finally{x.dispose();}}
});
