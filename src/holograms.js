import * as THREE from 'three';
// Fictional navigation diagrams tucked against the outer windows, separate
// from station markers and the collision system. No textures or remote data.
function poly(points){return points.map(([x,y])=>[x,y,0]);}
function circle(r,rx=1,ry=1,angle=0){
  return Array.from({length:33},(_,i)=>{
    const a=i/32*Math.PI*2,x=r*rx*Math.cos(a),y=r*ry*Math.sin(a);
    return [x*Math.cos(angle)-y*Math.sin(angle),x*Math.sin(angle)+y*Math.cos(angle),0];
  });
}
const CONSTELLATION=poly([[-.72,-.34],[-.45,.25],[-.12,.08],[.09,.57],[.41,.31],[.65,-.39],[.17,-.25],[-.12,.08]]);
const patterns=[
  [circle(.53),circle(.83,1,.43,.42),circle(.83,1,.43,-.42)],
  [CONSTELLATION,poly([[-.45,.25],[.09,.57],[.65,-.39]]),circle(.87)],
  [circle(.8),circle(.54),poly([[-.8,0],[.8,0]]),poly([[0,-.8],[0,.8]])],
  [circle(.82,1,.5,.18),circle(.58,1,.7,-.38),circle(.25)]
];
export function makeHolograms(scene){
  const list=[];
  const locations=[[-8.1,-2.5],[-5.15,-7.05],[4.15,-7.35],[8.0,-2.85]];
  for(let i=0;i<locations.length;i++){
    const [x,z]=locations[i],g=new THREE.Group();g.position.set(x,2.28+(i%2)*.25,z);
    g.rotation.y=Math.atan2(-x,-z);scene.add(g);
    const inner=new THREE.Group();g.add(inner);
    const mat=new THREE.LineBasicMaterial({color:0x6ee8e1,transparent:true,opacity:.66,depthWrite:false});
    // Batch each diagram into one draw call.
    const verts=[];
    for(const p of patterns[i])for(let j=1;j<p.length;j++)verts.push(...p[j-1],...p[j]);
    const geo=new THREE.BufferGeometry();geo.setAttribute('position',new THREE.Float32BufferAttribute(verts,3));
    inner.add(new THREE.LineSegments(geo,mat));
    const dots=[];
    const points=i===1?CONSTELLATION:poly([[-.5,.07],[.42,.32],[.09,-.43]]);
    for(const p of points)dots.push(...p);
    const dg=new THREE.BufferGeometry();dg.setAttribute('position',new THREE.Float32BufferAttribute(dots,3));
    const nodes=new THREE.Points(dg,new THREE.PointsMaterial({color:0xc1fff7,size:.10,transparent:true,opacity:.8,depthWrite:false}));
    inner.add(nodes);
    // A faint open projection plate frames the floating diagram.
    const outline=poly([[-1,-.83],[-1,-.98],[-.63,-.98],[.63,-.98],[1,-.98],[1,-.83]]);
    const foot=new THREE.BufferGeometry();foot.setAttribute('position',new THREE.Float32BufferAttribute(outline.flat(),3));
    g.add(new THREE.Line(foot,new THREE.LineBasicMaterial({color:0x68d3d6,transparent:true,opacity:.32,depthWrite:false})));
    list.push({inner,mat,baseY:inner.position.y,i});
  }
  return list;
}
export function updateHolograms(list,time,reduced){
  for(const h of list){const t=time*.8+h.i*1.9;
    h.inner.position.y=h.baseY+(reduced?0:.09*Math.sin(t));
    h.mat.opacity=reduced?.66:.65+.12*Math.sin(t*.7);
  }
}
