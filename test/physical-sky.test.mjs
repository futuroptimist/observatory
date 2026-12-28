import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import * as THREE from 'three';
import {makePhysicalSky} from '../src/physical-sky.js';
import {MOONS,RINGS} from '../src/orbital-mechanics.js';
const source=name=>readFileSync(new URL('../src/'+name,import.meta.url),'utf8');
test('first-load sky is always physical; obsolete menu or preference cannot choose a second sky',()=>{
 const html=source('index.html'),app=source('app.js');
 assert.match(html,/id="orbit-controls" class="orbit-controls"/);
 assert.match(html,/id="orbit-rate".*value="1" selected/);
 // Travel cinematics are station transitions, not an alternative sky mode.
 assert.doesNotMatch(html,/physical-sky-button|id="(?:sky-mode|cinematic-sky)"|cinematic sky/i);
 assert.doesNotMatch(app,/setPhysicalMode|skyGroup|function makeSky|if\(!physicalMode\)|localStorage[^\n]*(?:sky|orbitMode)/i);
 assert.equal((app.match(/physicalSky=makePhysicalSky\(\)/g)||[]).length,1);
 assert.match(app,/updateCamera\(performance.now\(\),0\);renderWorld\(\)/);
 assert.match(app,/physicalMode:true/);
});
test('physical sky contains exactly one star field, Saturn with rings, eight unique moons and Sun',()=>{
 const sky=makePhysicalSky(),camera=new THREE.PerspectiveCamera(54,1);
 let scene;const renderer={render(s){scene=s;}};
 sky.update(0,0);sky.render(renderer,camera);
 assert.equal(scene.children.filter(o=>o.isPoints).length,1);
 const saturn=scene.getObjectByName('Saturn');
 assert.ok(saturn.isGroup);assert.equal(saturn.children.length,1+RINGS.length);
 for(const name of ['Saturn','Sun',...MOONS.map(m=>m.name)]){
   assert.equal(scene.children.filter(o=>o.name===name).length,1);
 }
 sky.update(1000,.5);sky.render(renderer,camera);
 assert.equal(scene.children.filter(o=>o.isPoints).length,1);
 assert.equal(scene.children.filter(o=>o.name==='Saturn').length,1);
});

test('labels project visible body centers and hide offscreen, rear, overlapping and sky-occluded bodies',async()=>{
 const {projectLabels}=await import('../src/physical-sky.js');
 const skyCamera=new THREE.PerspectiveCamera(60,1,1,15000);
 const stationCamera=new THREE.PerspectiveCamera(60,1,.1,1250);
 const skyScene=new THREE.Scene(),station=new THREE.Scene();
 function body(name,x,y,z,r=3){
  const mesh=new THREE.Mesh(new THREE.SphereGeometry(r,16,8),new THREE.MeshBasicMaterial());
  mesh.position.set(x,y,z);skyScene.add(mesh);return {name,center:mesh,solid:mesh};
 }
 const targets=[body('Saturn',0,0,-100,12),body('Mimas',0,0,-200,2),
   body('Sun',34,11,-100),body('Overlap',41,12,-102,.1),body('Offscreen',200,0,-100),body('Rear',0,0,100)];
 skyScene.updateMatrixWorld(true);station.updateMatrixWorld(true);
 const labels=projectLabels(targets,skyCamera,stationCamera,station,800,800);
 assert.deepEqual(labels.map(l=>l.name),['Saturn','Sun']);
 assert.equal(labels[0].x,400);assert.equal(labels[0].y,400);
 // Sky occlusion independent of decluttering: reverse order and rear moon
 // still cannot appear through the opaque Saturn body.
 assert.deepEqual(projectLabels(targets.slice().reverse(),skyCamera,stationCamera,station,800,800).map(l=>l.name),['Overlap','Saturn']);
});
test('opaque station blocks body labels, hidden panels and transparent glass do not',async()=>{
 const {projectLabels}=await import('../src/physical-sky.js');
 const skyCamera=new THREE.PerspectiveCamera(60,1,1,15000),stationCamera=new THREE.PerspectiveCamera(60,1,.1,1250);
 const skyScene=new THREE.Scene(),station=new THREE.Scene(),group=new THREE.Group();station.add(group);
 const body=new THREE.Mesh(new THREE.SphereGeometry(5),new THREE.MeshBasicMaterial());
 body.position.z=-100;skyScene.add(body);skyScene.updateMatrixWorld(true);
 const wall=new THREE.Mesh(new THREE.BoxGeometry(2,2,1),new THREE.MeshBasicMaterial());wall.position.z=-5;group.add(wall);station.updateMatrixWorld(true);
 const target=[{name:'Titan',center:body,solid:body}];
 const visible=()=>projectLabels(target,skyCamera,stationCamera,station,800,800).map(x=>x.name);
 assert.deepEqual(visible(),[]);group.visible=false;assert.deepEqual(visible(),['Titan']);
 group.visible=true;wall.material.transparent=true;wall.material.opacity=.25;assert.deepEqual(visible(),['Titan']);
});
test('labels default off with accessible noninteractive overlay and no persisted selection',()=>{
 const html=source('index.html'),app=source('app.js');
 assert.match(html,/id="sky-label-toggle" aria-pressed="false"/);
 assert.match(html,/id="celestial-labels" class="celestial-labels hidden" aria-hidden="true"/);
 assert.match(app,/labelsEnabled=false/);
 assert.match(app,/if\(!labelsEnabled\)return/);
});
test('same orbital sky and celestial lighting vectors rotate together into a tangent room basis',()=>{
 const sky=makePhysicalSky(),q=new THREE.Quaternion().setFromEuler(new THREE.Euler(.4,.23,-.31)),t=123456,spin=.7,a=sky.update(t,spin),b=sky.update(t,spin,q);
 for(const key of ['sun','saturn','pole']){const r=new THREE.Vector3(...a[key]).applyQuaternion(q);assert.ok(r.distanceTo(new THREE.Vector3(...b[key]))<Math.max(1e-6,r.length()*1e-12));}
 for(let i=0;i<a.moons.length;i++){const r=new THREE.Vector3(...a.moons[i].position).applyQuaternion(q);assert.ok(r.distanceTo(new THREE.Vector3(...b.moons[i].position))<1e-3);}
});
