// Cinematic route semantics are derived from the live module registry; their
// exterior layout is illustrative, never used as a navigable/collision model.
import {MODULES} from './station-modules.js';
import {SEPARATION_M} from '../../../src/rotation-physics.js';
export const TRAVEL_PREF='kepler.travel.cinematics.v1';
export const HATCH_DURATION=5600,LIFT_DURATION=6900;
// One station-wide, deliberately irregular shell layout. Six Deck A hulls
// occupy an uneven outer arc; four Deck B hulls form a lower, inner cap.
// These are visual positions, not navigable room-local collision coordinates.
export const EXTERIOR_TETHER_DATUM=Object.freeze([0,0,0]);
export const EXTERIOR_LAYOUT=Object.freeze(Object.fromEntries(Object.entries({
 observatory:[-49,0,-11],habitat:[-18,0,-39],orchard:[29,0,-55],
 promenade:[53,0,4],commons:[-31,0,31],'science-gallery':[27,0,53],
 engineering:[-22,-5,-11],greenhouse:[-10,-5,16],fabrication:[12,-5,-22],'resource-loop':[20,-5,17]
}).map(([id,p])=>[id,Object.freeze(p)])));
export const PRESSURE_TUBE_RADIUS=2.34,LIFT_SHAFT_RADIUS=2.8;
export const PRESSURE_TUBE_CLEARANCE=2.58,LIFT_SHAFT_CLEARANCE=3.12;
// Distinct face ports prevent adjacent oversized pressure tubes from sharing
// one nominal centerline socket. Offsets remain on the original hull surface.
const EXTERIOR_PORTS=Object.freeze({
 'habitat|observatory':[-5.6,7], 'habitat|commons':[0,7], 'habitat|engineering':[5.4,7],
 'commons|habitat':[-4.8,-7], 'commons|greenhouse':[4.2,-7]
});
const LIFT_JOINTS=Object.freeze({'engineering|habitat':[-12,-25],'commons|greenhouse':[-22,21.2]});
export const DOME_TOP=Object.freeze({observatory:5.45,habitat:4.65,commons:5.25,orchard:6.25,promenade:5.8,'science-gallery':6.45,engineering:4.3,greenhouse:4.48,fabrication:4.42,'resource-loop':4.56});
export function loadTravelPreference(getStorage){try{return getStorage()?.getItem(TRAVEL_PREF)!=='off'}catch{return true}}
export function saveTravelPreference(getStorage,enabled){try{getStorage()?.setItem(TRAVEL_PREF,enabled?'on':'off')}catch{/* optional preference */}}
export function hullSize(module){
 return module.bounds.kind==='circle'?[18.8,18.8]:[module.floor?.width??16,module.floor?.depth??14];
}
function dock(module,destination,ux,uz){
 const m=EXTERIOR_LAYOUT[module.id],[width,depth]=hullSize(module),offset=EXTERIOR_PORTS[module.id+'|'+destination];
 if(offset)return [m[0]+offset[0],m[1]+2.6,m[2]+offset[1]];
 // The port is on the external pressure shell surface, not the floor marker.
 const radius=module.bounds.kind==='circle'?width/2:Math.min(Math.abs(ux)>1e-8?width/2/Math.abs(ux):Infinity,Math.abs(uz)>1e-8?depth/2/Math.abs(uz):Infinity);
 return [m[0]+ux*radius,m[1]+2.6,m[2]+uz*radius];
}
export function travelRoute(source,portal){
 const target=MODULES[portal?.destination];
 if(!source||!target||!source.portals.some(p=>p===portal)||!EXTERIOR_LAYOUT[source.id]||!EXTERIOR_LAYOUT[target.id])return null;
 const a=EXTERIOR_LAYOUT[source.id],b=EXTERIOR_LAYOUT[target.id];
 const cross=source.deck!==target.deck;
 if(cross!==(portal.kind==='lift')||a[1]!==source.floorY||b[1]!==target.floorY)return null;
 const span=Math.hypot(b[0]-a[0],b[2]-a[2]),ux=(b[0]-a[0])/span,uz=(b[2]-a[2])/span;
 const start=dock(source,target.id,ux,uz),end=dock(target,source.id,-ux,-uz);
 const liftJoint=LIFT_JOINTS[[source.id,target.id].sort().join('|')];
 const joint=[liftJoint?.[0]??(start[0]+end[0])/2,start[1],liftJoint?.[1]??(start[2]+end[2])/2];
 const drop=[joint[0],end[1],joint[2]];
 const points=cross?[start,joint,drop,end]:[start,end];
 const routeSpan=Math.hypot(end[0]-start[0],end[2]-start[2]),heading=[(end[0]-start[0])/routeSpan,0,(end[2]-start[2])/routeSpan];
 return {source:source.id,target:target.id,sourceName:source.name,targetName:target.name,sourceDeck:source.deck,targetDeck:target.deck,
  portalId:portal.id,kind:portal.kind,cross,span,deckDelta:b[1]-a[1],duration:cross?LIFT_DURATION:HATCH_DURATION,
  arrival:{...portal.arrival},start,end,points,heading,tetherSeparation:SEPARATION_M};
}
const clamp=t=>Math.max(0,Math.min(1,t));
const ease=t=>{t=clamp(t);return t*t*t*(t*(6*t-15)+10)};
const mix=(a,b,t)=>a+(b-a)*t;
const blend=(a,b,t)=>a.map((v,i)=>mix(v,b[i],t));
export function travelSample(route,elapsed,aspect=1){
 const t=clamp(elapsed/route.duration),wide=aspect<.9?1.34:1;
 const p=ease(t),a=route.start,b=route.end;
 // Every lift has a real 5 m vertical segment. That same connector path
 // reverses exactly for the reciprocal portal, with smooth stop/starts.
 const vehicle=route.cross?(p<.32?blend(route.points[0],route.points[1],ease(p/.32)):
 p<.68?blend(route.points[1],route.points[2],ease((p-.32)/.36)):
 blend(route.points[2],route.points[3],ease((p-.68)/.32))):blend(a,b,p);
 const offset=[route.heading[2],0,-route.heading[0]];
 const center=blend(a,b,p);
 const orbit=.16+1.22*p;
 const range=(route.cross?24:20)+Math.sin(Math.PI*p)*(route.cross?11:8)+Math.min(8,route.span*.09);
 const aim=blend(center,vehicle,.26);
 const position=[aim[0]+(offset[0]*Math.cos(orbit)-route.heading[0]*Math.sin(orbit))*range*wide,aim[1]+range*.65*wide,aim[2]+(offset[2]*Math.cos(orbit)-route.heading[2]*Math.sin(orbit))*range*wide];
 // No fade or cut: the actual continuous passenger camera uses this same
 // route motion with the unified scene, while this pose is an exterior fixture.
 return {progress:t,complete:t>=1,position,aim,vehicle,fov:50};
}
export function travelDecision(enabled,reduced){return enabled&&!reduced?'cinematic':'instant';}
export function uniqueExteriorRoutes(){const result=[],seen=new Set();for(const source of Object.values(MODULES))for(const portal of source.portals){const route=travelRoute(source,portal);if(!route)continue;const key=[route.source,route.target].sort().join('|');if(!seen.has(key)){seen.add(key);result.push(route)}}return result}
