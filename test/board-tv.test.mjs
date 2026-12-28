import {test} from 'node:test';import assert from 'node:assert/strict';
import {BOARD_TV,BOARD_TV_LOCATION,initialBoardTV,updateBoardTV,boardTVPose} from '../src/board-tv-state.js';
import {validateBoardSnapshot,boardView,safeBoardView,boardLink,makeBoardTV} from '../src/board-tv.js';
import {MODULES,ALL_STATIONS,moduleLegal} from '../src/station-modules.js';
import * as T from 'three';import {GLTFLoader} from 'three/addons/loaders/GLTFLoader.js';import {readFile} from 'node:fs/promises';
import {createWalk} from '../src/auto-walk.js';
const fixture=()=>({schema:1,mode:'synthetic-demo',status:'In progress',verifiedAt:'2026-12-27T20:00:00.000Z',revision:42,cards:Array.from({length:6},(_,i)=>({id:'EXAMPLE-'+String(i+1).padStart(3,'0'),priority:'P1',title:'Fixture '+i,next:'Verify fixture'}))});
test('five real alternating hinges fold to a compact stack with physical clearance and reverse continuously',()=>{
 const stow=boardTVPose(0),open=boardTVPose(1);assert.equal(stow.angles.length,5);
 assert.ok(open.angles.every(a=>a===0));assert.ok(Math.abs(open.baseY-.55)<1e-9);
 for(let i=0;i<=100;i++){const p=boardTVPose(i/100);let ang=0,y=p.baseY,z=0,lastY=y;
  for(const a of p.angles){ang+=a;y+=BOARD_TV_LOCATION.panelHeight*Math.cos(ang);z+=BOARD_TV_LOCATION.panelHeight*Math.sin(ang);assert.ok(y-lastY>=.092);assert.ok(z>=-1e-10&&z<=.536+1e-10);lastY=y;}
  if(i===0)assert.ok(y<0);if(i===100)assert.ok(y>3.2&&Math.abs(z)<1e-10);
 }
 assert.equal(boardTVPose(.2).unfold,0);assert.equal(boardTVPose(.1).lift,0);assert.equal(boardTVPose(.8).screenOn,false);assert.equal(open.screenOn,true);
});
test('proximity has hysteresis, dwell, reversible duration and reduced-motion endpoints',()=>{
 let s=initialBoardTV();const at={x:BOARD_TV.x,z:BOARD_TV.z},near={x:at.x+2.6,z:at.z},away={x:at.x+3.7,z:at.z};
 s=updateBoardTV(s,at,.1);assert.equal(s.target,0);s=updateBoardTV(s,at,.1);assert.equal(s.target,1);
 for(let i=0;i<30;i++)s=updateBoardTV(s,near,.1);assert.equal(s.phase,1);
 s=updateBoardTV(s,away,.1);assert.equal(s.phase,1);s=updateBoardTV(s,away,.1);assert.ok(s.phase<1);
 for(let i=0;i<30;i++)s=updateBoardTV(s,away,.1);assert.equal(s.phase,0);
 s=updateBoardTV(s,at,.1,{reduced:true});s=updateBoardTV(s,at,.1,{reduced:true});assert.equal(s.phase,1);
 s=updateBoardTV(s,at,.1,{inRoom:false,reduced:true});s=updateBoardTV(s,at,.1,{inRoom:false,reduced:true});assert.equal(s.phase,0);
});
test('Promenade optional TV is not a discovery and remains physically reachable',()=>{
 const m=MODULES.promenade;assert.equal(ALL_STATIONS.length,28);assert.ok(!ALL_STATIONS.some(s=>s.id===BOARD_TV.id));
 const augmented={...m,stations:[...m.stations,BOARD_TV]};assert.ok(moduleLegal(m,BOARD_TV.x,BOARD_TV.z));
 const walk=createWalk(augmented,m.spawn,BOARD_TV.id);assert.equal(walk.status,'walking');
 const p=walk.path.at(-1);assert.ok(moduleLegal(m,p.x,p.z));
 assert.ok(Math.hypot(p.x-BOARD_TV.x,p.z-BOARD_TV.z)<=BOARD_TV.reach);
 for(const portal of m.portals)assert.ok(['walking','arrived'].includes(createWalk(m,m.spawn,portal.id).status));
});
test('verified projection validates exact field allowlist, pagination, age and inert sample rows',()=>{
 const s=fixture(),t=Date.parse(s.verifiedAt);
 assert.equal(boardView(s,0,t).stale,false);assert.equal(boardView(s,0,t+7200000).stale,true);assert.equal(boardView(s,0,t-1).stale,true);
 assert.equal(boardView(s,0,t).cards.length,3);assert.equal(boardView(s,1,t).cards[0].id,'EXAMPLE-004');
 assert.equal(boardView(s,99,t).page,1);assert.equal(boardView({...s,cards:[]},0,t).pages,1);
 assert.equal(boardLink('EXAMPLE-123'),null);assert.equal(boardLink('arbitrary'),null);assert.throws(()=>validateBoardSnapshot({...s,mode:'live'}));
 assert.throws(()=>validateBoardSnapshot({...s,status:'Blocked'}));assert.throws(()=>validateBoardSnapshot({...s,cards:[{...s.cards[0],secret:'no'}]}));
 assert.throws(()=>validateBoardSnapshot({...s,cards:[s.cards[0],s.cards[0]]}));
});

test('invalid, missing or future snapshots never masquerade as a verified empty board',()=>{const s=fixture();assert.equal(safeBoardView(null).unavailable,true);assert.equal(safeBoardView({...s,verifiedAt:null}).unavailable,true);assert.equal(safeBoardView({...s,status:'Blocked'}).cards.length,0);assert.equal(safeBoardView(s,0,Date.parse(s.verifiedAt)-1).stale,true);});
test('actual exported five-segment geometry and rigid supports meet the deck deployment envelope',async()=>{
 const b=await readFile(new URL('../assets/promenade-board-tv.glb',import.meta.url));const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const old=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},measureText(t){return {width:t.length*15}}})})};
 try{const tv=makeBoardTV(gltf.scene),joints=[];tv.root.traverse(o=>{if(o.name.startsWith('Screen hinge '))joints.push(o);});assert.equal(joints.length,5);
  assert.equal(joints[1].parent,joints[0]);assert.equal(joints[4].parent,joints[3]);
  const columns=tv.root.getObjectsByProperty('name','Telescoping lift column');assert.equal(columns.length,2);
  tv.update(0);tv.root.updateMatrixWorld(true);for(const c of columns)assert.ok(new T.Box3().setFromObject(c).max.y<0);
  tv.update(1);tv.root.updateMatrixWorld(true);for(const c of columns){const box=new T.Box3().setFromObject(c);const crossbar=new T.Box3().setFromObject(tv.root.getObjectByName('Lift carriage crossbar'));assert.ok(box.min.y<0&&Math.abs(box.max.y-crossbar.min.y)<1e-6&&crossbar.max.y>.53);}
  assert.ok(joints.every(o=>o.rotation.x===0));let screenCount=0;tv.root.traverse(o=>{if(o.name==='Live projected board slice')screenCount++;});assert.equal(screenCount,5);
  for(let i=0;i<=100;i++){tv.update(i/100);tv.root.updateMatrixWorld(true);const geometry=new T.Box3().setFromObject(tv.root.getObjectByName('Vertical lift carriage'));assert.ok(geometry.min.x>=-2.7&&geometry.max.x<=2.7, 'x sweep clear');assert.ok(geometry.min.z>=BOARD_TV_LOCATION.z-.12&&geometry.max.z<=BOARD_TV_LOCATION.z+.66,'z sweep clear');}
 }finally{globalThis.document=old;}
});
import {overlappingSurfaces,assertNoDepthConflicts} from '../scripts/depth-audit.mjs';
test('real alternating offset axes clear all 101 TV fold phases; reverting exact old straight hinge axes detects overlap',async()=>{
 const b=await readFile(new URL('../assets/promenade-board-tv.glb',import.meta.url));const gltf=await new GLTFLoader().parseAsync(b.buffer.slice(b.byteOffset,b.byteOffset+b.byteLength),'');
 const old=globalThis.document;globalThis.document={createElement:()=>({getContext:()=>({fillRect(){},fillText(){},measureText(t){return {width:t.length*15}}})})};
 try{const tv=makeBoardTV(gltf.scene),joints=[];tv.root.traverse(o=>{if(o.name.startsWith('Screen hinge '))joints.push(o);});
 for(let i=0;i<=100;i++){tv.update(i/100);assertNoDepthConflicts('actual TV phase '+i,overlappingSurfaces(tv.root));}
 for(const [i,j]of joints.entries()){const offset=(i%2?-1:1)*BOARD_TV_LOCATION.hingeOffset;j.position.z=0;for(const c of j.children)if(!c.name.startsWith('Screen hinge ')&&!(c.isMesh&&c.geometry.type==='CylinderGeometry'))c.position.z+=offset;}
 tv.update(.60);assert.ok(overlappingSurfaces(tv.root).results.some(x=>x.a.includes('Screen hinge')&&x.b.includes('Screen hinge')),'actual old straight-hinge overlap positive control');
 }finally{globalThis.document=old;}
});
