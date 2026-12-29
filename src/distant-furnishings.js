import * as T from 'three';
import {MODULES} from './station-modules.js';
import {moduleRoom} from './module-geometry.js';
import {mergeRoomCoplanarSurfaces} from './dock-floor.js';

export const DISTANT_AUTHORED_IDS=Object.freeze(['observatory','orchard','fabrication','resource-loop','science-gallery','promenade']);
export const distantAssetPath=id=>'/assets/distant/'+id+'.glb';
const layer=(root,name)=>root.getObjectByName(name);
const groupMeshes=(root)=>{const o=[];root.traverse(n=>{if(n.isMesh)o.push(n)});return o;};
export function makeDistantFurnishings({shellGroups,authoredModels,compact=false}){
 const modules=new Map(),owned=new Set(),materials=new Set(),geometries=new Set();
 for(const [id,module] of Object.entries(MODULES)){
  const shell=shellGroups.get(id);if(!shell)throw Error('Missing actual shell '+id);
  const authored=DISTANT_AUTHORED_IDS.includes(id);
  const root=authored?authoredModels.get(id):moduleRoom(module,{furnishingsOnly:true});
  if(!root)throw Error('Missing actual authored furniture '+id);
  const core=layer(root,'DistantCore'),detail=layer(root,'DistantDetail');
  if(!core||!detail||!groupMeshes(core).length)throw Error('Missing furniture LOD '+id);
  root.name='Actual distant furnishings · '+id;
  // A temporary copy of the actual shell deck owns the seated floor plane;
  // suppress exact duplicate furniture bottom triangles without altering deck.
  const slab=shell.getObjectByName('Actual dock-notched exterior slab · '+id);
  if(!slab?.isMesh)throw Error('Missing physical deck '+id);
  const temp=new T.Group(),deck=slab.clone();deck.geometry=slab.geometry.clone();
  deck.material=slab.material.clone();deck.material.side=T.DoubleSide;
  temp.add(deck,root);mergeRoomCoplanarSurfaces(temp);
  temp.remove(deck,root);deck.geometry.dispose();deck.material.dispose();
  root.updateMatrixWorld(true);const sphere=new T.Box3().setFromObject(root).getBoundingSphere(new T.Sphere());
  for(const m of groupMeshes(root)){
   m.castShadow=false;m.receiveShadow=true;m.frustumCulled=true;
   geometries.add(m.geometry);materials.add(m.material);
  }
  shell.add(root);owned.add(root);modules.set(id,{root,core,detail,sphere});
 }
 const center=new T.Vector3(),cameraPosition=new T.Vector3();
 function update(camera,viewportHeight){
  if(!(viewportHeight>0)||!Number.isFinite(viewportHeight))return;
  camera.getWorldPosition(cameraPosition);
  const scale=camera.isPerspectiveCamera?viewportHeight*camera.zoom/(2*Math.tan(T.MathUtils.degToRad(camera.fov)*.5)):viewportHeight*camera.zoom/Math.abs(camera.top-camera.bottom);
  for(const {root,detail,sphere}of modules.values()){
   if(!root.parent.visible)continue;
   center.copy(sphere.center);root.localToWorld(center);
   const d=Math.max(.08,center.distanceTo(cameraPosition)-sphere.radius*root.getWorldScale(center).length()/Math.sqrt(3));
   const px=.60*scale/(camera.isPerspectiveCamera?d:1),show=compact?3.5:3,hide=compact?2.2:2;
   if(px>=show)detail.visible=true;else if(px<=hide)detail.visible=false;
  }
 }
 function dispose(){for(const root of owned)root.removeFromParent();for(const g of geometries)g.dispose();for(const m of materials)m.dispose();owned.clear();modules.clear();}
 return {modules,update,dispose};
}
