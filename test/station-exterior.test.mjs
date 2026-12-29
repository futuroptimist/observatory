import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {MODULES,traversePortal} from './fixtures/v32-illustrative/station-modules.js';
import {EXTERIOR_LAYOUT,EXTERIOR_TETHER_DATUM,DOME_TOP,hullSize,travelRoute,uniqueExteriorRoutes,PRESSURE_TUBE_RADIUS,LIFT_SHAFT_RADIUS,PRESSURE_TUBE_CLEARANCE,LIFT_SHAFT_CLEARANCE} from './fixtures/v32-illustrative/travel-cinematics.js';
import {makeStationExterior,exteriorHullEnvelope,TETHER_CAP_START} from './fixtures/v32-illustrative/station-exterior.js';
import {SEPARATION_M} from '../src/rotation-physics.js';
const modules=Object.values(MODULES),all=Object.keys(MODULES),v=a=>new T.Vector3(...a),epsilon=1e-6;
const near=(a,b,t=epsilon)=>assert.ok(Math.abs(a-b)<=t,`${a} != ${b}`),close=(a,b,t=epsilon)=>a.forEach((x,i)=>near(x,b[i],t));
const boxOf=m=>{const b=exteriorHullEnvelope(m);return new T.Box3(v(b.min),v(b.max))};
const key=r=>[r.source,r.target].sort().join('|');
function segmentHitsExpandedHull(a,b,box,r){let low=0,high=1;for(let i=0;i<3;i++){const min=box.min.getComponent(i)-r,max=box.max.getComponent(i)+r,d=b[i]-a[i];if(Math.abs(d)<1e-9){if(a[i]<min||a[i]>max)return false;continue}let start=(min-a[i])/d,end=(max-a[i])/d;if(start>end)[start,end]=[end,start];low=Math.max(low,start);high=Math.min(high,end);if(low>high)return false;}return true}
// Closest points on two bounded segments. This tests the continuous swept
// outer envelopes, not just sampled route waypoints or decorative rings.
function segmentDistance(a,b,c,d){
 const p=v(a),q=v(c),u=v(b).sub(p),w=v(d).sub(q),r=p.clone().sub(q),aa=u.dot(u),bb=u.dot(w),cc=w.dot(w),dd=u.dot(r),ee=w.dot(r),den=aa*cc-bb*bb,clamp=x=>Math.max(0,Math.min(1,x));
 let s=den>1e-10?clamp((bb*ee-cc*dd)/den):0,t=(bb*s+ee)/cc;
 if(t<0){t=0;s=clamp(-dd/aa)}else if(t>1){t=1;s=clamp((bb-dd)/aa)}
 return p.addScaledVector(u,s).distanceTo(q.addScaledVector(w,t));
}
function segments(route){return route.points.slice(1).map((to,i)=>{const from=route.points[i],vertical=Math.abs(to[1]-from[1])>.01;return {from,to,vertical,radius:vertical?LIFT_SHAFT_CLEARANCE:PRESSURE_TUBE_CLEARANCE}})}
test('asymmetric six outer / four inner clamshell layout uses every original room footprint and exact 0/-5m floor coordinates',()=>{
 assert.deepEqual(Object.keys(EXTERIOR_LAYOUT).sort(),all.sort());assert.deepEqual(EXTERIOR_TETHER_DATUM,[0,0,0]);
 const outer=modules.filter(m=>m.deck==='A'),inner=modules.filter(m=>m.deck==='B');assert.equal(outer.length,6);assert.equal(inner.length,4);
 const radii=list=>list.map(m=>Math.hypot(EXTERIOR_LAYOUT[m.id][0],EXTERIOR_LAYOUT[m.id][2]));assert.ok(Math.min(...radii(outer))>Math.max(...radii(inner))+10);assert.ok(Math.max(...radii(outer))-Math.min(...radii(outer))>18);assert.ok(new Set(Object.values(DOME_TOP)).size>=9);
 for(const m of modules){assert.equal(EXTERIOR_LAYOUT[m.id][1],m.floorY);assert.ok(Object.isFrozen(EXTERIOR_LAYOUT[m.id]));assert.deepEqual(hullSize(m),m.kind==='blender'?[18.8,18.8]:m.kind==='expansion'?[32,28]:[16,14]);}
 for(let i=0;i<modules.length;i++)for(let j=i+1;j<modules.length;j++){
  const a=boxOf(modules[i]),b=boxOf(modules[j]);assert.ok(a.max.x<b.min.x||b.max.x<a.min.x||a.max.z<b.min.z||b.max.z<a.min.z,modules[i].id+' / '+modules[j].id+' projected pressure shells overlap');
 }
});
test('all 30 canonical directed routes are exact reciprocals, original arrival coordinates, 5m lift shafts and distinct pressure ports',()=>{
 const routes=uniqueExteriorRoutes();assert.equal(routes.length,15);for(const m of modules){const directed=m.portals.map(p=>travelRoute(m,p));for(const r of directed){const p=m.portals.find(p=>p.id===r.portalId),dest=MODULES[r.target],back=travelRoute(dest,dest.portals.find(x=>x.destination===m.id)),real=traversePortal(m,p,p.id);assert.equal(real.module.id,r.target);assert.deepEqual(real.pos,r.arrival);assert.equal(r.tetherSeparation,400);near(Math.abs(r.deckDelta),r.cross?5:0);assert.equal(r.points.length,r.cross?4:2);r.points.forEach((x,i)=>close(x,back.points.at(-i-1)));near(v(r.heading).length(),1);if(r.cross){close([r.points[1][0],r.points[1][2]],[r.points[2][0],r.points[2][2]]);near(Math.abs(r.points[1][1]-r.points[2][1]),5);}}
 for(let i=0;i<directed.length;i++)for(let j=i+1;j<directed.length;j++)assert.ok(v(directed[i].start).distanceTo(v(directed[j].start))>PRESSURE_TUBE_CLEARANCE*2,`${m.id} overlaps pressure sockets`);}
});
test('wide reinforced pressure tubes and lift elbows clear all unrelated shell envelopes and other routes continuously',()=>{
 const routes=uniqueExteriorRoutes();assert.ok(PRESSURE_TUBE_RADIUS>=2.3&&LIFT_SHAFT_RADIUS>=2.8);
 for(const route of routes){for(const s of segments(route))for(const m of modules){if([route.source,route.target].includes(m.id))continue;assert.equal(segmentHitsExpandedHull(s.from,s.to,boxOf(m),s.radius),false,`${key(route)} intersects ${m.id}`)}
 if(route.cross)for(const p of route.points.slice(1,-1))for(const m of modules){if([route.source,route.target].includes(m.id))continue;assert.equal(segmentHitsExpandedHull(p,p,boxOf(m),LIFT_SHAFT_CLEARANCE),false,`${key(route)} elbow intersects ${m.id}`)}
 }
 for(let i=0;i<routes.length;i++)for(let j=i+1;j<routes.length;j++)for(const a of segments(routes[i]))for(const b of segments(routes[j]))assert.ok(segmentDistance(a.from,a.to,b.from,b.to)>=a.radius+b.radius-.012,`${key(routes[i])} crosses ${key(routes[j])}`);
});
test('shared exterior factory builds real domes, exact mirrored nonnavigable cap and true 400m central tether with bounded batched resources',()=>{
 const exterior=makeStationExterior();exterior.group.updateMatrixWorld(true);assert.equal(exterior.shellGroups.size,10);assert.equal(exterior.routeGroups.size,15);assert.equal(exterior.counterweightGroup.position.y,SEPARATION_M);assert.equal(exterior.counterweightGroup.scale.y,-1);assert.deepEqual(exterior.group.userData.counterweightDatum,[0,400,0]);assert.equal(exterior.counterweightGroup.userData.navigable,false);
 const farHulls=exterior.counterweightGroup.children.filter(o=>o.name.startsWith('Counterweight visual · '));assert.equal(farHulls.length,10);
 for(const m of modules){const nearHull=exterior.shellGroups.get(m.id),farHull=farHulls.find(o=>o.userData.moduleId===m.id);assert.ok(farHull);close(nearHull.position.toArray(),EXTERIOR_LAYOUT[m.id]);const farOrigin=farHull.getWorldPosition(new T.Vector3());close(farOrigin.toArray(),[EXTERIOR_LAYOUT[m.id][0],400-EXTERIOR_LAYOUT[m.id][1],EXTERIOR_LAYOUT[m.id][2]]);
  const glass=nearHull.children.find(o=>o.name==='Transparent reinforced dome · '+m.id);assert.ok(glass.material.isMeshPhysicalMaterial&&glass.material.transparent&&!glass.material.depthWrite&&glass.material.opacity<.5);assert.ok(glass.geometry.parameters.thetaLength===Math.PI/2);near(glass.scale.x,hullSize(m)[0]/2);near(glass.scale.z,hullSize(m)[1]/2);assert.ok(nearHull.children.some(o=>o.isInstancedMesh&&!o.material.transparent&&o.count>30));
  const actual=new T.Box3().setFromObject(nearHull),allowed=boxOf(m).expandByScalar(.003);assert.ok(allowed.containsBox(actual),m.id+' shell dimensions/clearance contract');
 }
 for(const route of uniqueExteriorRoutes()){const entry=exterior.routeGroups.get(key(route));assert.ok(entry);assert.equal(entry.glasses.length,route.points.length-1);for(const [i,glass] of entry.glasses.entries()){
  const s=segments(route)[i];assert.ok(glass.material.isMeshPhysicalMaterial&&glass.material.transparent&&!glass.material.depthWrite);assert.ok(glass.geometry.parameters.openEnded);near(glass.scale.x,s.vertical?LIFT_SHAFT_RADIUS:PRESSURE_TUBE_RADIUS);near(glass.scale.y,v(s.from).distanceTo(v(s.to)));const dir=new T.Vector3(0,1,0).applyQuaternion(glass.quaternion);close(dir.toArray(),v(s.to).sub(v(s.from)).normalize().toArray());assert.ok(entry.group.children.some(o=>o.isInstancedMesh&&!o.material.transparent));
 }}
 const tether=exterior.group.getObjectByName('Central tether · 400 m opposite datum'),line=tether.children.find(o=>o.isLine);assert.equal(tether.userData.separation,400);close(Array.from(line.geometry.attributes.position.array),[0,TETHER_CAP_START,0,0,400-TETHER_CAP_START,0],1e-4);
 let drawables=0,triangles=0;exterior.group.traverse(o=>{if(!o.isMesh)return;drawables++;triangles+=(o.isInstancedMesh?o.count:1)*(o.geometry.index?.count??o.geometry.attributes.position.count)/3;assert.equal(o.castShadow,false)});assert.ok(drawables<400&&triangles<350000,`shell budget ${drawables} / ${triangles}`);
 const selected=uniqueExteriorRoutes()[0];exterior.setHighlight(selected);assert.ok(exterior.routeGroups.get(key(selected)).highlight.visible);assert.equal([...exterior.routeGroups.values()].filter(r=>r.highlight.visible).length,1);exterior.setHighlight(null);assert.equal([...exterior.routeGroups.values()].filter(r=>r.highlight.visible).length,0);
 exterior.setOmitted(['observatory','engineering']);assert.ok(!exterior.shellGroups.get('observatory').visible&&!exterior.shellGroups.get('engineering').visible);assert.ok(exterior.routeGroups.get(key(selected)).group.visible);assert.ok(farHulls.every(o=>o.visible));exterior.setOmitted(['promenade']);assert.equal(exterior.supportGroups.get('promenade').visible,false);assert.ok(exterior.routeGroups.get(key(selected)).group.visible);exterior.setOmitted([]);assert.ok(exterior.supportGroups.get('promenade').visible);assert.ok([...exterior.shellGroups.values()].every(o=>o.visible));
 const resources=new Set();exterior.group.traverse(o=>{if(o.geometry)resources.add(o.geometry);if(o.material)resources.add(o.material)});const disposed=new Set();for(const r of resources)r.addEventListener('dispose',()=>disposed.add(r));exterior.dispose();exterior.dispose();assert.equal(disposed.size,resources.size);assert.equal(exterior.group.children.length,0);
});
test('skylight-only and gameplay-cutaway exterior factories share the same registry, omit only active shell and dispose independently',()=>{
 const sky=makeStationExterior({includeInhabited:false}),play=makeStationExterior({omitModule:'observatory',includeCounterweight:false});assert.equal(sky.shellGroups.size,0);assert.ok(sky.counterweightGroup.visible);assert.ok(!play.shellGroups.get('observatory').visible);assert.equal(play.counterweightGroup,null);assert.equal(play.routeGroups.size,15);sky.dispose();assert.ok(play.routeGroups.size===15);play.dispose();
});
test('compact exterior retains the same modules, tube geometry and metal ribs at lower triangle cost; all GPU instance buffers dispose',()=>{
 const desktop=makeStationExterior(),compact=makeStationExterior({compact:true});const inventory=ext=>{let triangles=0,instances=0;const owned=[];ext.group.traverse(o=>{if(!o.isMesh)return;const count=o.isInstancedMesh?o.count:1;triangles+=count*(o.geometry.index?.count??o.geometry.attributes.position.count)/3;instances+=count;if(o.isInstancedMesh)owned.push(o)});return {triangles,instances,owned}};
 const a=inventory(desktop),b=inventory(compact);assert.ok(b.triangles<a.triangles*.76&&b.instances<a.instances);assert.deepEqual([...compact.shellGroups.keys()],[...desktop.shellGroups.keys()]);for(const [id,route] of compact.routeGroups){assert.equal(route.glasses.length,desktop.routeGroups.get(id).glasses.length);for(const [i,g] of route.glasses.entries())close(g.scale.toArray(),desktop.routeGroups.get(id).glasses[i].scale.toArray());}
 let disposed=0;for(const mesh of b.owned)mesh.addEventListener('dispose',()=>disposed++);compact.dispose();assert.equal(disposed,b.owned.length);desktop.dispose();
});
test('actual near opaque structure leaves the central and aperture-limited skylight pan rays clear; old apex branches reproduce occlusion',()=>{
 // Same observatory-local eye, actual 400m datum target and 1.52m clear
 // aperture radius used by the integrated skylight. Test in global exterior
 // coordinates with the active cutaway shell omitted, as real gameplay does.
 const station=EXTERIOR_LAYOUT.observatory,eye=v([station[0]+.42,1.45,station[2]+.55]),target=v([0,400,0]),distance=400-eye.y,depth=4.36-eye.y,centerAtAperture=eye.clone().lerp(target,depth/distance),aperture=v([station[0],4.36,station[2]]),limit=Math.atan((1.52-centerAtAperture.distanceTo(aperture))/depth);
 assert.ok(limit>0&&limit<13*Math.PI/180);const targets=[target];
 for(const fraction of [.5,1])for(let i=0;i<32;i++){const a=i*Math.PI/16;targets.push(v([Math.tan(limit*fraction*Math.cos(a))*distance,400,-Math.tan(limit*fraction*Math.sin(a))*distance]));}
 // The entire distant silhouette at its actual scale should not be masked
 // by a close strut: sample all ten far hull centre/corner sight rays too.
 const sightTargets=[...targets];for(const m of modules){const [x,y,z]=EXTERIOR_LAYOUT[m.id],[w,d]=hullSize(m);for(const [dx,dz] of [[0,0],[-w/2,-d/2],[w/2,-d/2],[-w/2,d/2],[w/2,d/2]])sightTargets.push(v([x+dx,400-y,z+dz]));}
 const ray=new T.Raycaster(),visible=o=>{for(let n=o;n;n=n.parent)if(!n.visible)return false;return true};
 function intersects(objects,t){ray.set(eye,t.clone().sub(eye).normalize());ray.far=20;return ray.intersectObjects(objects,false).length>0;}
 for(const compact of [false,true]){
  const exterior=makeStationExterior({omitModule:'observatory',compact});exterior.group.updateMatrixWorld(true);const opaque=[];exterior.inhabitedGroup.traverse(o=>{if(o.isMesh&&visible(o)&&!o.material.transparent)opaque.push(o)});assert.ok(opaque.length>100);for(const t of sightTargets)assert.equal(intersects(opaque,t),false,`near opaque structure occludes ${t.toArray()}`);
  const farGlass=exterior.counterweightGroup.children.find(o=>o.userData.moduleId==='observatory').children.find(o=>o.name==='Transparent reinforced dome · observatory');assert.ok(farGlass.material.isMeshStandardMaterial&&!farGlass.material.isMeshPhysicalMaterial&&farGlass.material.transparent);assert.equal(farGlass.material.opacity,.30);exterior.dispose();
 }
 // Positive control: original ±.35m apex support geometry from the previous
 // source, as actual opaque cylinders, not an assertion based on names/BBox.
 const old=new T.Group(),h=Math.hypot(station[0],station[2]),direction=v([station[0]/h,0,station[2]/h]),side=v([-direction.z,0,direction.x]),source=direction.clone().multiplyScalar(2.35);source.y=6.45;
 const dest=v([station[0],DOME_TOP.observatory+.22,station[2]]),bend=source.clone().lerp(dest,.48);bend.y=7;
 function rod(a,b){const d=b.clone().sub(a),mesh=new T.Mesh(new T.CylinderGeometry(.19,.19,d.length(),8));mesh.position.copy(a.clone().lerp(b,.5));mesh.quaternion.setFromUnitVectors(v([0,1,0]),d.normalize());old.add(mesh);}
 for(const sign of [-1,1]){const a=source.clone().addScaledVector(side,sign*.54),k=bend.clone().addScaledVector(side,sign*.46),t=dest.clone().addScaledVector(side,sign*.35);rod(a,k);rod(k,t);}
 old.updateMatrixWorld(true);const blocked=targets.filter(t=>intersects(old.children,t)).length;assert.ok(blocked>10,`old geometry no longer reproduces the occlusion (${blocked})`);for(const mesh of old.children){mesh.geometry.dispose();mesh.material.dispose();}
});
