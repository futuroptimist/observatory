import test from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {MODULES,moduleLegal} from '../src/station-modules.js';import {moduleRoom} from '../src/module-geometry.js';
import {dockPocket,inDockPocket} from '../src/dock-pocket.js';import {cutDockFloor} from '../src/dock-floor.js';import {POD,makePhysicalTransitCabin} from '../src/physical-transit-cabin.js';
const point=(d,c,a)=>new T.Vector3(d.x+c*d.rx+a*d.ux,0,d.z+c*d.rz+a*d.uz);
const ray=(root,p)=>new T.Raycaster(p.clone().add(new T.Vector3(0,.11,0)),new T.Vector3(0,-1,0),0,.13).intersectObject(root,true).filter(h=>!h.object.material.transparent&&Math.abs(h.point.y)<.006);
test('actual positive-control double floor at v31 orchard dock disappears on exact pressure-aligned floor pocket; all 18 dock directions remain flush',async()=>{
 const saved=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},strokeRect(){},fillText(){}})})};let checked=0,positive=0;
 try{for(const m of Object.values(MODULES)){
 let model;if(m.kind==='blender'||m.kind==='expansion'){const b=await readFile(new URL('../'+(m.kind==='blender'?'assets/observatory.glb':m.asset.slice(2)),import.meta.url));model=(await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'')).scene;}else model=moduleRoom(m);
 model.updateMatrixWorld(true);const before=ray(model,point(dockPocket(m.portals[0]),.23,.20));if(before.length)positive++;
 const changed=cutDockFloor(model,m);assert.ok(changed>0,m.id);model.updateMatrixWorld(true);
 for(const p of m.portals){const d=dockPocket(p),cabin=makePhysicalTransitCabin(),root=new T.Group();root.add(cabin.root);
 cabin.root.position.copy(point(d,0,POD.halfLength));cabin.root.rotation.y=Math.atan2(-d.ux,-d.uz);cabin.root.applyMatrix4(new T.Matrix4());root.updateMatrixWorld(true);
 // Every sample across the real car floor area, including the parts buried
 // in the old slab: no second exposed deck top exists at its metric height.
 for(const across of [-1.43,-.23,.23,1.43])for(const along of [.035,.2,.7,1.2,2.4,3.8]){
   const at=point(d,across,along);assert.equal(ray(model,at).length,0,m.id+'/'+p.id+' room floor remains under car '+across+' '+along);
   assert.ok(ray(root,at).length>=1,m.id+'/'+p.id+' missing actual pod floor');
 }
 for(const across of [-1.0,0,1.0])assert.ok(ray(model,point(d,across,-.15)).length>=1,m.id+'/'+p.id+' inboard threshold gap');
 assert.ok(!moduleLegal(m,point(d,0,.01).x,point(d,0,.01).z));assert.ok(moduleLegal(m,point(d,0,-1.3).x,point(d,0,-1.3).z));
 cabin.dispose();checked++;
 }
 }}finally{globalThis.document=saved;}assert.ok(positive>=8,'actual pre-cut floor geometry must reproduce positive overlap');assert.equal(checked,18);
});
import {mergeRoomCoplanarSurfaces} from '../src/dock-floor.js';
import {overlappingSurfaces,assertNoDepthConflicts} from '../scripts/depth-audit.mjs';
const surfaceArea=root=>{let area=0;root.updateMatrixWorld(true);root.traverse(o=>{if(!o.isMesh)return;const a=o.geometry.attributes.position,ix=o.geometry.index;for(let i=0;i<(ix?.count??a.count);i+=3){const p=[0,1,2].map(j=>new T.Vector3().fromBufferAttribute(a,ix?ix.getX(i+j):i+j).applyMatrix4(o.matrixWorld));area+=new T.Triangle(...p).getArea();}});return area;};
test('actual static coplanar ownership changes geometry only: preserves exact unique area/UV/material, does not waive near-plane or opposing one-sided pairs',()=>{
 const red=new T.MeshStandardMaterial({color:0xff0000}),blue=new T.MeshStandardMaterial({color:0x0000ff}),plane=(m,x=0,z=0)=>{const o=new T.Mesh(new T.PlaneGeometry(2,2),m);o.position.set(x,0,z);return o;};
 const root=new T.Group(),a=plane(red),b=plane(blue,1);root.add(a,b);assert.equal(overlappingSurfaces(root).results.length,1);assert.ok(mergeRoomCoplanarSurfaces(root)>0);assertNoDepthConflicts('physical same-front polygon union',overlappingSurfaces(root));assert.ok(Math.abs(surfaceArea(root)-6)<1e-6);assert.equal(a.material,red);assert.equal(b.material,blue);assert.equal(b.geometry.attributes.position.count,b.geometry.attributes.uv.count);
 const near=new T.Group();near.add(plane(red),plane(blue,0,.0001));assert.equal(mergeRoomCoplanarSurfaces(near),0);assert.equal(overlappingSurfaces(near).results.length,1,'distinct physical near-depth not suppressed');
 const opposed=new T.Group(),c=plane(red),d=plane(blue);d.rotation.y=Math.PI;opposed.add(c,d);assert.equal(mergeRoomCoplanarSurfaces(opposed),0);assert.ok(Math.abs(surfaceArea(opposed)-8)<1e-6);
 c.material.side=d.material.side=T.DoubleSide;assert.equal(overlappingSurfaces(opposed).results.length,1);assert.ok(mergeRoomCoplanarSurfaces(opposed)>0);assertNoDepthConflicts('physical opaque two-sided polygon union',overlappingSurfaces(opposed));assert.ok(Math.abs(surfaceArea(opposed)-4)<1e-6);
});
