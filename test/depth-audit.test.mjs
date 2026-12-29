import test from 'node:test';
import assert from 'node:assert/strict';
import * as T from 'three';
import {overlappingSurfaces,extractVisibleSurfaces,sampleCameraExposure,assertNoDepthConflicts,minimumPlaneGap,minimumArea} from '../scripts/depth-audit.mjs';
import {auditStation} from '../scripts/depth-scene-fixtures.mjs';
const mat=opts=>new T.MeshBasicMaterial(opts);
function plane(name,z=0,m=mat()){const p=new T.Mesh(new T.PlaneGeometry(2,2),m);p.name=name;p.position.z=z;return p}
function scene(...nodes){const s=new T.Scene();s.add(...nodes);return s}
test('actual triangle overlap reports exact duplicate/near-plane pairs; separated seam and geometric coverage pass',()=>{
 const a=plane('A'),b=plane('B'),s=scene(a,b),c=new T.PerspectiveCamera(54,1,.08,1250);c.position.set(0,0,5);c.lookAt(0,0,0);
 let surfaces=extractVisibleSurfaces(s),r=overlappingSurfaces(s,{surfaces});assert.equal(r.results.length,1);assert.equal(r.results[0].area,4);
 assert.equal(sampleCameraExposure(r,surfaces,[{label:'known direct view',camera:c}]).exposed.length,1);assert.throws(()=>assertNoDepthConflicts('positive control',r),/Z-FIGHT AUDIT FAILED.*positive control[\s\S]*A.*B/);
 const cover=new T.Mesh(new T.BoxGeometry(3,3,1),mat());s.add(cover);surfaces=extractVisibleSurfaces(s);r=overlappingSurfaces(s,{surfaces});assert.equal(r.results.length,0);assert.equal(r.hidden.length,1,'actual enclosing closed solid proves hidden overlap');
 s.remove(cover);b.position.z=.8*minimumPlaneGap;assert.equal(overlappingSurfaces(s).results.length,1);
 b.position.z=minimumPlaneGap+.0001;assert.equal(overlappingSurfaces(s).results.length,0);
 b.position.z=0;b.position.x=2;assert.equal(overlappingSurfaces(s).results.length,0,'zero-area edge contact');
 assert.throws(()=>overlappingSurfaces(s,{planeTolerance:.00001}),/threshold/);assert.throws(()=>overlappingSurfaces(s,{minArea:minimumArea*10}),/threshold/);
});
test('same-front meshes are not exempt by name/material; exact opposite one-sided faces and no-write alpha layers have explicit classes',()=>{
 const a=plane('same'),b=plane('same');assert.equal(overlappingSurfaces(scene(a,b)).results.length,1);
 b.rotation.y=Math.PI;let r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,0);assert.equal(r.culledOpposing.length,1);
 a.material.side=b.material.side=T.DoubleSide;r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,1,'double-sided opposite open faces still compete');
 a.material.transparent=b.material.transparent=true;a.material.opacity=b.material.opacity=.5;a.material.depthWrite=b.material.depthWrite=false;r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,0);assert.equal(r.alphaLayers.length,1);
 b.material.depthWrite=true;r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,1,'read-only alpha coincident with depth writer not exempt');
});
test('actual transformed mirrored instances, and submicrometre exact edge slivers retain explicit classification',()=>{
 const m=new T.InstancedMesh(new T.BoxGeometry(1,1,1),mat(),2);m.name='actual batch';m.setMatrixAt(0,new T.Matrix4());m.setMatrixAt(1,new T.Matrix4().makeTranslation(0,1,0));
 const root=new T.Group();root.scale.y=-1;root.add(m);let r=overlappingSurfaces(root);assert.equal(r.results.length,0);assert.equal(r.contacts.length,1);
 const a=plane('seam'),b=plane('seam-edge');b.position.x=2-.0000002;r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,0);assert.equal(r.numericEdgeContacts.length,1);
 b.position.x=2-.00001;r=overlappingSurfaces(scene(a,b));assert.equal(r.results.length,1,'ten micrometre wide true overlap is not rounded away');
});
const isDockFloor=x=>[x.a,x.b].some(n=>n.includes('Floor slab with flush threshold'))&&[x.a,x.b].some(n=>n.includes('Actual room model'));
test('historical uncut-floor defect reproduces on actual Habitat→Resource shuttle; exact repaired geometry clears every actual camera sample',async()=>{
 const opts={includeRooms:false,includeExterior:false,routeFilter:(s,p)=>s.id==='habitat'&&p.destination==='resource-loop'};
 const before=await auditStation({...opts,cutRooms:false}),after=await auditStation(opts);
 const route=r=>r.reports.filter(x=>x.label.startsWith('route:'));
 assert.equal(route(before).length,35);assert.equal(route(after).length,35);
 const positive=route(before).flatMap(x=>x.exposure.exposed.filter(isDockFloor));assert.ok(positive.some(x=>x.area>3),'real historically overlapping pod/room floor at sampled camera must reproduce');
 const residual=route(after).flatMap(x=>x.results.filter(isDockFloor)),sameFacing=residual.filter(x=>!x.opposite),visible=route(after).flatMap(x=>x.exposure.exposed.filter(isDockFloor));
 assert.deepEqual(sameFacing,[],'actual corrected pod/room floor pair has no unresolved same-facing geometry (not merely unseen)');
 assert.deepEqual(visible,[],'actual repaired camera has no exposed pod/room floor competition');
 // Opposed vertical gasket sides at the 32m conservative depth range remain
 // reported, not silently cleared. They must be separated by the authored
 // physical clearance and never masquerade as the original floor bug.
 assert.deepEqual(residual,[],'real authored 3mm gasket clears the full conservative depth bound');
 console.log('OBSERVATORY_DOCK_DEPTH_REGRESSION',JSON.stringify({beforeVisible:positive.length,beforeMaxArea:Math.max(...positive.map(x=>x.area)),afterSameFacing:sameFacing.length,afterVisible:visible.length,afterOpposingReported:residual.length,poses:35}));
});
test('front-facing exact buried boundary is provable only with actual convex opaque cover, not by names or camera absence',()=>{
 const a=plane('same boundary'),b=plane('same boundary'),cover=new T.Mesh(new T.BoxGeometry(3,3,2),mat());cover.name='physical closed cover';cover.position.z=1;
 const s=scene(a,b,cover);let r=overlappingSurfaces(s);assert.equal(r.results.length,0);assert.equal(r.boundaryCovered.length,1);
 cover.position.x=3;r=overlappingSurfaces(s);assert.equal(r.results.length,1);assert.equal(r.boundaryCovered.length,0,'moved cover reveals same pair');
 cover.position.x=0;a.material.side=b.material.side=T.DoubleSide;r=overlappingSurfaces(s);assert.ok(r.results.length>0);assert.equal(r.boundaryCovered.length,0,'two double-sided open surfaces can compete from the other side');
 a.material.side=b.material.side=T.FrontSide;cover.material.transparent=true;cover.material.opacity=.5;r=overlappingSurfaces(s);assert.ok(r.results.length>0);assert.equal(r.boundaryCovered.length,0,'transparent cover not a solid occlusion proof');
});
