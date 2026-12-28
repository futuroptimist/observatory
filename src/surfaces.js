import * as THREE from 'three';
// Shared tileable color and roughness/height maps. Only flooring receives a
// 512px map; other material families keep their small existing maps.
const DEFAULT_SIZE=128,FLOOR_SIZE=512,TAU=Math.PI*2;
export const MAX_FLOOR_ANISOTROPY=8;
export const textureResolution=kind=>kind==='tile'?FLOOR_SIZE:DEFAULT_SIZE;
function noise(x,y){let z=Math.imul(x+113,2654435761)^Math.imul(y+29,1597334677);z=Math.imul(z^(z>>>16),2246822519);return ((z^(z>>>13))>>>0)/4294967295;}
const saw=v=>(Math.sin(v)+1)/2;
export const MATERIALS={
 'Night cerulean tiles':{kind:'tile',rough:.92,metal:.05,bump:.036,repeat:3},
 'Steel blue enamel':{kind:'powder',rough:.69,metal:.16,bump:.016,repeat:3},
 'Deep navy powdercoat':{kind:'powder',rough:.76,metal:.10,bump:.013,repeat:3},
 'Brushed nickel':{kind:'metal',rough:.62,metal:.84,bump:.008,repeat:2},
 'Warm honey oak':{kind:'wood',rough:.78,metal:.02,bump:.026,repeat:2},
 'Indigo textile':{kind:'fabric',rough:1,metal:0,bump:.016,repeat:3},
 'Porcelain shell':{kind:'powder',rough:.51,metal:.02,bump:.006,repeat:2},
 'Kepler vermilion':{kind:'shell',rough:.58,metal:.02,bump:.012,repeat:3},
 'Kepler warm coral':{kind:'shell',rough:.63,metal:.01,bump:.008,repeat:3},
};
export function texturePixels(kind){
 const N=textureResolution(kind);
 const color=new Uint8Array(N*N*4),surface=new Uint8Array(N*N*4);
 for(let y=0;y<N;y++)for(let x=0;x<N;x++){
   const t=x/N,v=y/N,grain=noise(x,y),row=noise(0,y),col=noise(x,0);
   let h=.5,c=.94,r=.81;
   switch(kind){
    case 'metal': h=.45+.30*row+.20*grain; c=.85+.13*row; r=.44+.40*row;break;
    case 'wood': {const line=saw(TAU*(v*10+.22*Math.sin(TAU*t*2)+.12*Math.cos(TAU*t*3))); h=.50+.24*line+.1*grain;c=.65+.28*line+.035*grain;r=.70+.2*line;break;}
    case 'fabric': {const weave=.5+.22*Math.sin(TAU*t*16)*Math.sin(TAU*v*16);h=weave+.12*grain;c=.76+.18*weave;r=.82+.16*grain;break;}
    case 'tile': {
      // Fine mineral flecks, not enlarged low-resolution spots. Retain the
      // material's overall value, tile UV repeat, and low-frequency variance.
      const fleck=grain>.985?.12:0;
      const base=.5+.20*Math.sin(TAU*(t*5+v*3))*.5*Math.cos(TAU*(v*7-t*2));
      h=.49+.14*(.85*grain+.15*base);c=.82+.10*(.85*grain+.15*base)-fleck;r=.73+.22*grain;break;
    }
    case 'shell':h=.4+.20*grain+.14*saw(TAU*(t*5+v*3));c=.86+.12*grain;r=.72+.17*grain;break;
    default:h=.42+.23*grain;c=.85+.12*grain;r=.65+.22*col+.09*grain;
   }
   const i=(y*N+x)*4,val=Math.round(c*255);
   color.set([val,val,val,255],i);
   surface.set([Math.round(h*255),Math.round(r*255),255,255],i);
 }
 return {color,surface,size:N};
}
function makeTexture(bytes,size,repeat,color,anisotropy){
 const t=new THREE.DataTexture(bytes,size,size);t.wrapS=t.wrapT=THREE.RepeatWrapping;t.repeat.set(repeat,repeat);
 t.magFilter=THREE.LinearFilter;t.minFilter=THREE.LinearMipmapLinearFilter;t.generateMipmaps=true;t.anisotropy=anisotropy;
 if(color)t.colorSpace=THREE.SRGBColorSpace;t.needsUpdate=true;return t;
}
export function enhanceSurfaces(root,cache=new Map(),maxAnisotropy=1){
 const floorAnisotropy=Math.max(1,Math.min(MAX_FLOOR_ANISOTROPY,Number.isFinite(maxAnisotropy)?maxAnisotropy:1));
 const changed=new Set();
 root.traverse(o=>{
   const m=o.material;
   if(!o.isMesh||!m||changed.has(m))return;changed.add(m);
   if(m.name==='Subtle azure glazing'){m.roughness=.12;m.metalness=.12;m.envMapIntensity=.50;m.opacity=.13;return;}
   if(m.name==='Instrument display'){m.roughness=.22;m.metalness=.35;m.envMapIntensity=.45;return;}
   const p=MATERIALS[m.name];if(!p||!o.geometry?.attributes?.uv)return;
   const anisotropy=p.kind==='tile'?floorAnisotropy:1;
   const key=p.kind+':'+p.repeat+':'+anisotropy;
   if(!cache.has(key)){
     const d=texturePixels(p.kind);
     // Red carries height, green roughness, blue unused by the bump map.
     // Bump uses the red channel, roughness uses green.
     cache.set(key,{map:makeTexture(d.color,d.size,p.repeat,true,anisotropy),surface:makeTexture(d.surface,d.size,p.repeat,false,anisotropy)});
   }
   const t=cache.get(key);if(!m.map)m.map=t.map;if(!m.normalMap&&!m.bumpMap){m.bumpMap=t.surface;m.bumpScale=p.bump;}if(!m.roughnessMap)m.roughnessMap=t.surface;
   m.roughness=p.rough;m.metalness=p.metal;m.envMapIntensity=.8;m.needsUpdate=true;
 });
 return cache;
}
// Once-only generated HDR-like light rig for specular reflections. No image
// loading, network, per-frame environment processing, or real user data.
export function makeEnvironment(renderer){
 const ambient=new THREE.Scene();ambient.background=new THREE.Color(0x243c52);
 const materials=[],geometries=[];
 function card(w,h,x,y,z,color,intensity,target){
   const g=new THREE.PlaneGeometry(w,h),m=new THREE.MeshBasicMaterial({color:new THREE.Color(color).multiplyScalar(intensity),side:THREE.DoubleSide});
   const mesh=new THREE.Mesh(g,m);mesh.position.set(x,y,z);mesh.lookAt(...target);ambient.add(mesh);materials.push(m);geometries.push(g);
 }
 card(9,3,0,6,0,0xb9e7ff,4.4,[0,0,0]);
 card(2,7,-6,1,2,0xffd3a0,3,[0,0,0]);
 card(3,5,6,2,-3,0x94d6ff,3.5,[0,0,0]);
 card(7,1,0,0,-7,0x64e7dd,2.2,[0,0,0]);
 const pmrem=new THREE.PMREMGenerator(renderer);const result=pmrem.fromScene(ambient,.04,.1,30,{size:128});
 pmrem.dispose();for(const m of materials)m.dispose();for(const g of geometries)g.dispose();return result;
}
