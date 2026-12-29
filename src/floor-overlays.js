import * as THREE from 'three';
// Shared actual geometry for the live scene and prepublication depth audit.
// No extra overlay plane is created by diagnostics.
export function makeStationMarker(station,amber){
 const group=new THREE.Group();group.name='Floor station marker · '+station.id;group.position.set(station.x,.045,station.z);
 const color=station.destination?0x66dfed:amber;
 const ring=new THREE.Mesh(new THREE.RingGeometry(.73,.8,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.72,side:THREE.DoubleSide,depthWrite:false}));ring.name='Marker ring';
 ring.rotation.x=-Math.PI/2;group.add(ring);
 const halo=new THREE.Mesh(new THREE.CircleGeometry(.7,36),new THREE.MeshBasicMaterial({color,transparent:true,opacity:.09,depthWrite:false,side:THREE.DoubleSide}));halo.name='Marker halo';
 halo.rotation.x=-Math.PI/2;group.add(halo);
 const gem=new THREE.Mesh(new THREE.OctahedronGeometry(.15),new THREE.MeshBasicMaterial({color}));gem.name='Marker gem';gem.position.y=.4;group.add(gem);
 return {group,station,ring,halo,gem};
}
export function createFloorShadow(){
 const cn=document.createElement('canvas');cn.width=64;cn.height=64;const ct=cn.getContext('2d');
 const grd=ct.createRadialGradient(32,32,3,32,32,31);grd.addColorStop(0,'rgba(0,0,0,.18)');grd.addColorStop(.6,'rgba(0,0,0,.08)');grd.addColorStop(1,'rgba(0,0,0,0)');ct.fillStyle=grd;ct.fillRect(0,0,64,64);
 const mesh=new THREE.Mesh(new THREE.PlaneGeometry(1.8,1.35),new THREE.MeshBasicMaterial({map:new THREE.CanvasTexture(cn),transparent:true,depthWrite:false}));mesh.name='Character soft floor shadow';
 mesh.rotation.x=-Math.PI/2;return mesh;
}

export function makeGuideTrail(vertices){
 const geometry=new THREE.BufferGeometry();geometry.setAttribute('position',new THREE.Float32BufferAttribute(vertices,3));
 const mesh=new THREE.Mesh(geometry,new THREE.MeshBasicMaterial({color:0x77e5ce,transparent:true,opacity:.88,depthWrite:false,side:THREE.DoubleSide}));mesh.name='Discovery guide trail';return mesh;
}
