// Deterministic world-space audit of actual rendered indexed/non-indexed
// triangle surfaces. Operates independently of material color and collision
// projections. Uses spatial bounding boxes plus triangle sweep, positive
// projected overlap, plane separation and geometric contact classification.
import {Box3,Vector3,Matrix4,FrontSide,BackSide,Ray,Frustum} from 'three';
export const minimumPlaneGap=.00025; // conservative 0.25 mm floor
export const minimumArea=1e-7; // 0.1 square mm, not edge/vertex contact
const parallelCos=.99999,contactEpsilon=1e-6;
export function depthTolerance({near,far,distance=far,orthographic=false,bits=24}){
 if(!(near>0&&far>near&&distance>=near&&distance<=far&&Number.isInteger(bits)&&bits>=16&&bits<=32))throw Error('Invalid depth precision contract');
 const quantum=orthographic?(far-near)/(2**bits-1):distance**2*(far-near)/(near*far*(2**bits-1));
 return Math.max(minimumPlaneGap,2*quantum);
}
// For the actual perspective/orthographic matrix, including World's
// interpolated transition projection, differentiate normalized clip depth.
export function projectionDepthTolerance(camera,distance,bits=24){
 if(!Number.isFinite(distance)||distance<camera.near||distance>camera.far||![16,24,32].includes(bits))throw Error('Invalid camera depth sample');
 const e=camera.projectionMatrix.elements,z=-distance,w=e[11]*z+e[15];
 const derivative=Math.abs((e[10]*e[15]-e[14]*e[11])/(2*w*w));
 if(!Number.isFinite(derivative)||derivative<=0)throw Error('Invalid camera projection depth derivative');
 return Math.max(minimumPlaneGap,2/((2**bits-1)*derivative));
}
const overlapBox=(a,b,e)=>a.min.x<=b.max.x+e&&a.max.x+e>=b.min.x&&a.min.y<=b.max.y+e&&a.max.y+e>=b.min.y&&a.min.z<=b.max.z+e&&a.max.z+e>=b.min.z;
const sub=(a,b)=>[a[0]-b[0],a[1]-b[1]],cross=(a,b)=>a[0]*b[1]-a[1]*b[0];
const area=p=>Math.abs(p.reduce((v,a,i)=>v+cross(a,p[(i+1)%p.length]),0))/2;
function clip(poly,dist){
 const next=[];
 for(let i=0;i<poly.length;i++){
  const p=poly[i],q=poly[(i+1)%poly.length],d=dist(p),e=dist(q),inside=d>=-1e-12,out=e>=-1e-12;
  if(inside)next.push(p);
  if(inside!==out){const t=d/(d-e);next.push([p[0]+t*(q[0]-p[0]),p[1]+t*(q[1]-p[1])]);}
 }
 return next;
}
function intersection(a,b){
 const sign=Math.sign(cross(sub(b[1],b[0]),sub(b[2],b[0])));
 if(!sign)return [];
 let poly=a;
 for(let i=0;i<3&&poly.length;i++){
  const start=b[i],edge=sub(b[(i+1)%3],start);
  poly=clip(poly,p=>sign*cross(edge,sub(p,start)));
 }
 return poly;
}
const vertexKey=v=>v.toArray().map(n=>Math.round(n*1e7)).join(',');
const vertex=(attribute,index,matrix)=>new Vector3().fromBufferAttribute(attribute,index).applyMatrix4(matrix);
function meshTriangles(mesh,matrix,owner,deform){
 const g=mesh.geometry,p=g.getAttribute('position'),idx=g.index;
 if(!p||p.itemSize!==3)throw Error('Missing position attribute '+owner);
 const total=idx?.count??p.count,start=g.drawRange.start??0,end=Math.min(total,start+(g.drawRange.count??Infinity));
 if(start%3||end%3)throw Error('Non-triangle draw range '+owner);
 const verts=Array.from({length:p.count},(_,i)=>{const v=vertex(p,i,matrix);return deform?.(mesh,v)??v;});
 const triangles=[];const mirrored=matrix.determinant()<0;
 const materials=Array.isArray(mesh.material)?mesh.material:[mesh.material];
 const triangleMaterial=i=>Array.isArray(mesh.material)?materials[g.groups.find(x=>i>=x.start&&i+2<x.start+x.count)?.materialIndex]:materials[0];
 for(let i=start;i<end;i+=3){
  const material=triangleMaterial(i);if(!material||material.visible===false)continue;
  const a=verts[idx?idx.getX(i):i],b=verts[idx?idx.getX(i+(mirrored?2:1)):i+(mirrored?2:1)],c=verts[idx?idx.getX(i+(mirrored?1:2)):i+(mirrored?1:2)];
  const n=b.clone().sub(a).cross(c.clone().sub(a)),length=n.length();
  if(length<1e-12)continue;n.divideScalar(length);
  const bounds=new Box3().setFromPoints([a,b,c]);
  triangles.push({verts:[a,b,c],n,d:n.dot(a),box:bounds,index:i/3,material});
 }
 // Independently connected components are recovered from the actual rendered
 // triangle topology, never guessed from material or name. Components that
 // share a nonmanifold edge remain one conservative component.
 const parent=triangles.map((_,i)=>i);
 const find=i=>{while(parent[i]!==i){parent[i]=parent[parent[i]];i=parent[i]}return i};
 const union=(a,b)=>{a=find(a);b=find(b);if(a!==b)parent[b]=a};
 const owners=new Map();
 for(let i=0;i<triangles.length;i++){
  const keys=triangles[i].verts.map(vertexKey);
  for(let j=0;j<3;j++){const a=keys[j],b=keys[(j+1)%3],key=a<b?a+'|'+b:b+'|'+a;
   if(owners.has(key))union(i,owners.get(key));else owners.set(key,i);
  }
 }
 const parts=new Map();
 for(let i=0;i<triangles.length;i++){const id=find(i);if(!parts.has(id))parts.set(id,[]);parts.get(id).push(triangles[i])}
 return [...parts.values()].map((faces,id)=>{
  const edges=new Map(),bounds=new Box3(),unique=new Map();let volume=0;
  for(const f of faces){bounds.union(f.box);const [a,b,c]=f.verts;volume+=a.dot(b.clone().cross(c))/6;
   const keys=f.verts.map(vertexKey);for(let j=0;j<3;j++){const x=keys[j],y=keys[(j+1)%3];unique.set(x,f.verts[j]);if(x===y)continue;
    const key=x<y?x+'|'+y:y+'|'+x,e=edges.get(key)??[0,0];e[0]++;e[1]+=x<y?1:-1;edges.set(key,e);
   }
  }
  const closed=edges.size>0&&[...edges.values()].every(([n,dir])=>n===2&&dir===0)&&volume>1e-13&&start===0&&end===total;
  const opaque=faces.every(f=>{const m=f.material;return m&&!m.transparent&&m.opacity===1&&m.depthWrite!==false&&m.alphaTest===0&&!m.alphaMap&&!(m.transmission>0)});
  return {owner:owner+(parts.size>1?' component '+id:''),mesh,box:bounds,triangles:faces.sort((a,b)=>a.box.min.x-b.box.min.x),closed,verts:[...unique.values()],opaque};
 });
}
export function extractVisibleSurfaces(root,{deform,filterMesh=()=>true}={}){
 root.updateMatrixWorld(true);
 const out=[],instance=new Matrix4();
 const visit=(o,parent='',serial=0)=>{
  if(!o.visible)return;
  const name=parent+'/'+(o.name||o.type)+'['+serial+']';
  if(o.isMesh&&filterMesh(o)){
   const materials=Array.isArray(o.material)?o.material:[o.material];
   if(!deform&&materials.some(m=>m?.isShaderMaterial))throw Error('Audit needs shader deformation adapter '+name);
   if(o.isSkinnedMesh||o.morphTargetInfluences?.some(Boolean))throw Error('Audit needs deformation adapter '+name);
   if(o.isInstancedMesh){for(let i=0;i<o.count;i++){o.getMatrixAt(i,instance);out.push(...meshTriangles(o,new Matrix4().multiplyMatrices(o.matrixWorld,instance),name+' instance '+i,deform));}}
   else out.push(...meshTriangles(o,o.matrixWorld,name,deform));
  }
  o.children.forEach((child,i)=>visit(child,name,i));
 };
 visit(root);return out.filter(m=>m.triangles.length);
}
const contained=(o,pts,margin)=>pts.every(p=>p.x>o.box.min.x+margin&&p.x<o.box.max.x-margin&&p.y>o.box.min.y+margin&&p.y<o.box.max.y-margin&&p.z>o.box.min.z+margin&&p.z<o.box.max.z-margin);
function isConvex(o){
 if(o.convex===undefined)o.convex=o.closed&&o.triangles.every(f=>o.verts.every(p=>f.n.dot(p)-f.d<=contactEpsilon));
 return o.convex;
}
// Geometric cover proof for an exact coincident seam facing into a separate
// opaque convex solid. All overlap points must be on the same supporting
// boundary and strictly inside every OTHER supporting plane. When at least
// one tested face cannot be seen from behind (front-sided or opaque closed
// body), cameras on that back halfspace cannot see two competing layers.
// From the competing front halfspace, the convex cover is necessarily
// entered before the seam. This cannot classify a merely nearby box or an
// alpha/partly exposed/edge-straddling surface.
function boundaryCover(o,hit,x,y,a,b,margin){
 if(!o.opaque||!o.closed||!isConvex(o)||hit.opposite||x.n.dot(y.n)<.999999999)return false;
 if(!(x.material.side===FrontSide||a.closed&&a.opaque||y.material.side===FrontSide||b.closed&&b.opaque))return false;
 const eps=1e-7;
 if(!hit.points.every(p=>p.x>=o.box.min.x-eps&&p.x<=o.box.max.x+eps&&p.y>=o.box.min.y-eps&&p.y<=o.box.max.y+eps&&p.z>=o.box.min.z-eps&&p.z<=o.box.max.z+eps))return false;
 const boundary=o.triangles.find(f=>f.n.dot(x.n)<-.999999999&&hit.points.every(p=>Math.abs(f.n.dot(p)-f.d)<=eps));
 if(!boundary)return false;
 return o.triangles.every(f=>f.n.dot(boundary.n)>.999999999&&Math.abs(f.d-boundary.d)<=eps||hit.points.every(p=>f.n.dot(p)<f.d-margin));
}
export function overlappingSurfaces(root,{planeTolerance=minimumPlaneGap,minArea=minimumArea,self=true,deform,surfaces,pairFilter=()=>true}={}){
 if(!Number.isFinite(planeTolerance)||planeTolerance<minimumPlaneGap||minArea!==minimumArea)throw Error('Invalid audit threshold');
 const meshes=(surfaces?[...surfaces]:extractVisibleSurfaces(root,{deform})).sort((a,b)=>a.box.min.x-b.box.min.x),results=[],contacts=[],hidden=[],alphaLayers=[],culledOpposing=[],numericEdgeContacts=[],boundaryCovered=[];
 function match(a,b){
  const dot=a.n.dot(b.n);
  if(Math.abs(dot)<parallelCos||!overlapBox(a.box,b.box,planeTolerance))return null;
  const normal=a.n,ax=Math.abs(normal.x),ay=Math.abs(normal.y),az=Math.abs(normal.z),dims=ax>=ay&&ax>=az?['y','z']:ay>=az?['x','z']:['x','y'];
  const k=dims[0]==='y'?'x':dims[1]==='z'?'y':'z',project=v=>[v[dims[0]],v[dims[1]]];
  const lift=(plane,p)=>{const point=new Vector3();point[dims[0]]=p[0];point[dims[1]]=p[1];point[k]=(plane.d-plane.n[dims[0]]*p[0]-plane.n[dims[1]]*p[1])/plane.n[k];return point;};
  let polygon=intersection(a.verts.map(project),b.verts.map(project));
  // Clip the actual overlapping polygon by the near-plane separation band,
  // not the triangles' entire support. A partly shallow intersection counts.
  const gap=p=>a.n.dot(lift(b,p))-a.d;
  polygon=clip(clip(polygon,p=>planeTolerance-gap(p)),p=>planeTolerance+gap(p));
  const coverage=area(polygon)/Math.abs(normal[k]);
  if(coverage<minArea)return null;
  const points=polygon.flatMap(p=>[lift(a,p),lift(b,p)]);
  const center=polygon.reduce((s,v)=>[s[0]+v[0]/polygon.length,s[1]+v[1]/polygon.length],[0,0]);
  const gaps=polygon.map(gap),maxGap=Math.max(...gaps),minGap=Math.min(...gaps);
  // The convex overlap polygon's minimum true 3D width is determined
  // by its supporting edge normals. Submicrometre slivers at exact welded
  // seams are a separate numerical-contact class, never a larger area limit.
  const vertices=polygon.map(p=>lift(a,p));let width=Infinity;
  for(let j=0;j<vertices.length;j++){
   const edge=vertices[(j+1)%vertices.length].clone().sub(vertices[j]);if(edge.lengthSq()<1e-24)continue;
   const across=new Vector3().crossVectors(a.n,edge).normalize(),dots=vertices.map(v=>v.dot(across));
   width=Math.min(width,Math.max(...dots)-Math.min(...dots));
  }
  return {coverage,width,point:lift(a,center).toArray(),gap:Math.max(Math.abs(minGap),Math.abs(maxGap)),maxGap,minGap,normal:normal.toArray(),opposite:dot<0,points};
 }
 const summarize=(map,key,a,b,hit,x,y,occluder)=>{
  let h=map.get(key);if(!h){h={a:a.owner,b:b.owner,count:0,area:0,maxArea:0,materialA:x.material?.name,materialB:y.material?.name,occluder:occluder?.owner};map.set(key,h);}
  h.count++;h.area+=hit.coverage;
  if(hit.coverage>h.maxArea){h.maxArea=hit.coverage;Object.assign(h,{point:hit.point,gap:hit.gap,normal:hit.normal,opposite:hit.opposite,maxGap:hit.maxGap,minGap:hit.minGap,triangleA:x.index,triangleB:y.index,width:hit.width});}
 };
 const bad=new Map(),good=new Map(),covered=new Map(),layers=new Map(),culled=new Map(),numeric=new Map(),boundary=new Map();
 for(let i=0;i<meshes.length;i++){
  const a=meshes[i];
  for(let j=self?i:i+1;j<meshes.length;j++){
   const b=meshes[j];if(b.box.min.x>a.box.max.x+planeTolerance)break;
   if(!pairFilter(a,b))continue;
   if(!overlapBox(a.box,b.box,planeTolerance))continue;
   let begin=0;
   for(let u=0;u<a.triangles.length;u++){
    const x=a.triangles[u];if(!overlapBox(x.box,b.box,planeTolerance))continue;
    // Sorted by min x: only advance past a triangle whose max x is safely
    // left of current min; stop at the right of the tested triangle.
    while(begin<b.triangles.length&&b.triangles[begin].box.max.x<x.box.min.x-planeTolerance)begin++;
    for(let v=Math.max(begin,i===j?u+1:0);v<b.triangles.length;v++){
     const y=b.triangles[v];if(y.box.min.x>x.box.max.x+planeTolerance)break;
     const hit=match(x,y);if(!hit)continue;
     const key=i+':'+j;
     // Exact boundary sliver below half a micrometre after Float32 source
     // positions undergo rigid world transforms. This is not a near-plane
     // exemption: both the normal separation and projected overlap width
     // must be submicrometre. Retain every quantified contact in the report.
     if(hit.gap<1e-6&&hit.width<=.5e-6){summarize(numeric,key,a,b,hit,x,y);continue;}
     // Blended surfaces that both explicitly disable depth writes cannot
     // compete in the depth buffer. Their alpha ordering still warrants
     // separate reporting. A translucent/depth-reading layer coincident
     // with a depth-writer is NOT exempt.
     if(x.material.depthWrite===false&&y.material.depthWrite===false){summarize(layers,key,a,b,hit,x,y);continue;}
     // Opposing outward boundaries of two opaque closed solids face
     // one another: an external ray cannot encounter both as exposed
     // front skins. Even for a double-sided material, an outward back
     // skin is behind its own opaque entering skin from outside the solid.
     // Exact contacts and separated seams are therefore a
     // separately reported closed-solid class; open, translucent or
     // self-overlapping surfaces never earn this geometric exclusion.
     if(i!==j&&hit.opposite&&a.closed&&b.closed&&a.opaque&&b.opaque){
      summarize(good,key,a,b,hit,x,y);continue;
     }
     if(hit.opposite&&hit.gap<contactEpsilon&&Math.abs(x.n.dot(y.n)+1)<1e-10&&x.material.side===FrontSide&&y.material.side===FrontSide){
      summarize(culled,key,a,b,hit,x,y);continue;
     }
     const occluder=meshes.find(o=>o!==a&&o!==b&&o.opaque&&o.closed&&contained(o,hit.points,planeTolerance)&&isConvex(o)&&o.triangles.every(t=>hit.points.every(p=>t.n.dot(p)<t.d-planeTolerance)));
     if(occluder){summarize(covered,key+':'+occluder.owner,a,b,hit,x,y,occluder);continue;}
     const faceCover=meshes.find(o=>o!==a&&o!==b&&overlapBox(o.box,x.box,contactEpsilon)&&boundaryCover(o,hit,x,y,a,b,planeTolerance));
     if(faceCover){summarize(boundary,key+':'+faceCover.owner,a,b,hit,x,y,faceCover);continue;}
     summarize(bad,key,a,b,hit,x,y);
    }
   }
  }
 }
 results.push(...bad.values());contacts.push(...good.values());hidden.push(...covered.values());alphaLayers.push(...layers.values());culledOpposing.push(...culled.values());numericEdgeContacts.push(...numeric.values());boundaryCovered.push(...boundary.values());
 const sort=(a,b)=>b.area-a.area||a.a.localeCompare(b.a)||a.b.localeCompare(b.b);
 return {meshCount:new Set(meshes.map(m=>m.mesh)).size,componentCount:meshes.length,triangleCount:meshes.reduce((n,m)=>n+m.triangles.length,0),planeTolerance,minArea,results:results.sort(sort),contacts:contacts.sort(sort),hidden:hidden.sort(sort),alphaLayers:alphaLayers.sort(sort),culledOpposing:culledOpposing.sort(sort),numericEdgeContacts:numericEdgeContacts.sort(sort),boundaryCovered:boundaryCovered.sort(sort)};
}
export function assertNoDepthConflicts(label,report){
 if(!report.results.length)return report;
 const lines=report.results.map(x=>`${x.a} [${x.materialA}] vs ${x.b} [${x.materialB}]; ${x.count} triangle pairs, ${x.area.toFixed(8)} m², gap ${x.gap.toExponential(3)} m, world [${x.point.map(v=>v.toFixed(5)).join(', ')}], triangles ${x.triangleA}/${x.triangleB}`);
 throw Error(`Z-FIGHT AUDIT FAILED (${label}): ${report.results.length} exposed overlapping surface pairs (precision ${report.planeTolerance} m)\n${lines.join('\n')}`);
}

// A sampled camera hit is sufficient evidence of *rendered* depth competition.
// Failure to see a representative point is not proof of invisibility: it is
// reported as unproven, not ignored or silently promoted to a pass.
export function sampleCameraExposure(report,surfaces,cameras,{maxSamples=Infinity}={}){
 const byName=new Map(surfaces.map(s=>[s.owner,s])),ray=new Ray(),point=new Vector3(),hit=new Vector3(),boxHit=new Vector3(),forward=new Vector3(),viewPoint=new Vector3();
 const cast=(triangle)=>{const [a,b,c]=triangle.verts,side=triangle.material.side;return side===BackSide?ray.intersectTriangle(c,b,a,true,hit):ray.intersectTriangle(a,b,c,side===FrontSide,hit)};
 const poses=cameras.map(({label,camera,omitMeshes,extraOccluders})=>{camera.updateMatrixWorld(true);return {label,camera,omitMeshes,extraOccluders,frustum:new Frustum().setFromProjectionMatrix(new Matrix4().multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse))}});
 const exposed=[],unproven=[];
 for(const finding of report.results){
  const a=byName.get(finding.a),b=byName.get(finding.b),ta=a?.triangles.find(t=>t.index===finding.triangleA),tb=b?.triangles.find(t=>t.index===finding.triangleB);
  if(!ta||!tb)throw Error('Missing tested overlap triangle identity');
  point.fromArray(finding.point);const seen=[];
  for(const {label,camera,frustum,omitMeshes,extraOccluders} of poses){
   if(omitMeshes?.has(a.mesh)||omitMeshes?.has(b.mesh))continue;
   if(!frustum.containsPoint(point))continue;
   const origin=camera.getWorldPosition(ray.origin);forward.copy(point).sub(origin);ray.direction.copy(forward.normalize());
   const depth=-viewPoint.copy(point).applyMatrix4(camera.matrixWorldInverse).z;if(depth<camera.near||depth>camera.far)continue;
   const aa=cast(ta);if(!aa)continue;const da=aa.distanceTo(origin),bb=cast(tb);if(!bb)continue;const db=bb.distanceTo(origin);
   const tolerance=projectionDepthTolerance(camera,depth),distance=Math.min(da,db);
   // World-space separation projected along this exact ray must be within
   // the two-quantum camera bound (not simply overlapping bounding boxes).
   if(Math.abs(da-db)>tolerance)continue;
   let blocked=false;
   for(const other of extraOccluders?[...surfaces,...extraOccluders]:surfaces){
    if(omitMeshes?.has(other.mesh))continue;
    if(!other.opaque||!ray.intersectBox(other.box,boxHit)||boxHit.distanceTo(origin)>distance+tolerance)continue;
    for(const candidate of other.triangles){
     if(candidate===ta||candidate===tb||!ray.intersectBox(candidate.box,boxHit)||boxHit.distanceTo(origin)>distance+tolerance)continue;
     const r=cast(candidate);if(r&&r.distanceTo(origin)<distance-tolerance){blocked=true;break;}
    }
    if(blocked)break;
   }
   if(!blocked){seen.push({label,depth,gap:Math.abs(da-db),tolerance});if(seen.length>=maxSamples)break;}
  }
  (seen.length?exposed:unproven).push({...finding,cameraSamples:seen});
 }
 return {exposed,unproven};
}
