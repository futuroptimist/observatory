import {test} from 'node:test';import assert from 'node:assert/strict';import * as T from 'three';
import {MODULES,ALL_STATIONS,moduleLegal} from '../src/station-modules.js';import {clearSegment} from '../src/auto-walk.js';
import {localHatch,physicalWalkPath,pathLength,sampleWalkPath,makePhysicalHatch} from '../src/physical-hatch.js';
test('all exact existing gameplay portals provide legal aligned stand-off and collision-aware canonical arrival approaches',()=>{
 let count=0;
 for(const m of Object.values(MODULES))for(const p of m.portals){
  count++;const h=localHatch(p);assert.ok(moduleLegal(m,h.approach.x,h.approach.z),m.id+' '+p.id);assert.ok(Math.abs(Math.hypot(...h.outward)-1)<1e-10);assert.ok(Math.hypot(h.threshold[0]-p.x,h.threshold[2]-p.z)-.78<1e-10);
  const target=MODULES[p.destination],reverse=target.portals.find(q=>q.destination===m.id),arrival=localHatch(reverse).approach,path=physicalWalkPath(target,arrival,p.arrival);
  assert.ok(path,m.id+' '+p.id+' no safe exact arrival route');assert.deepEqual(path[0],arrival);assert.deepEqual(path.at(-1),p.arrival);
  for(let i=1;i<path.length;i++)assert.ok(clearSegment(target,path[i-1],path[i]),p.id);
  assert.ok(pathLength(path)<45,p.id+' excessive path');const end=sampleWalkPath(path,1);assert.ok(Math.hypot(end.x-p.arrival.x,end.z-p.arrival.z)<1e-7);
 }
 assert.equal(count,18);assert.equal(ALL_STATIONS.length,28);
});
test('station hinge leaves swing toward room, away from pod and clear exact aperture',()=>{
 const portal=MODULES.habitat.portals[0],h=makePhysicalHatch(portal);h.setOpen(1);h.group.updateMatrixWorld(true);const inv=h.group.matrixWorld.clone().invert();
 for(const {hinge,side} of h.leafs){hinge.updateMatrixWorld(true);const b=new T.Box3().setFromObject(hinge).applyMatrix4(inv);assert.ok(b.max.z<.07&&b.min.z<-1.3);assert.ok(side<0?b.max.x<-1.36:b.min.x>1.36);}
});
