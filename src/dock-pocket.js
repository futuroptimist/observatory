// Shared metric dock cutout. The pod floor is flush with the actual room
// threshold, never superimposed on the room slab.
export const HATCH_OFFSET=.78,DOCK_HALF_WIDTH=1.70,DOCK_DEPTH=4.0,DOCK_SEAM_GAP=.003;
export function dockPocket(portal){
 const length=Math.hypot(portal.x,portal.z);if(!length)throw Error('Portal lacks outward bearing');
 const ux=portal.x/length,uz=portal.z/length;
 return {x:portal.x+HATCH_OFFSET*ux,z:portal.z+HATCH_OFFSET*uz,ux,uz,rx:uz,rz:-ux,width:DOCK_HALF_WIDTH,depth:DOCK_DEPTH};
}
export function inDockPocket(portal,x,z,radius=0){
 const p=dockPocket(portal),dx=x-p.x,dz=z-p.z;
 const along=dx*p.ux+dz*p.uz,cross=dx*p.rx+dz*p.rz;
 // Rounded expanded rectangle: the crab cannot stand over the empty bay
 // or cross a closed station hatch before the cinematic owns its position.
 return Math.hypot(Math.max(-DOCK_SEAM_GAP-along,along-p.depth,0),Math.max(Math.abs(cross)-p.width,0))<radius||along>=-DOCK_SEAM_GAP&&along<=p.depth&&Math.abs(cross)<=p.width;
}

// After a transfer, orbit from inside the room toward the actor and hatch,
// rather than placing the camera behind its freshly closed pressure door.
export const arrivalCameraYaw=portal=>{const p=dockPocket(portal);return Math.atan2(p.ux,-p.uz);};
