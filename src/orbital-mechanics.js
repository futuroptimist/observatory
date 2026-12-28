// Units: kilometres, seconds, radians. SAT441 rounded mean elements, epoch
// J2000 (2000-01-01 12:00 TDB). This is a teaching model, not a live ephemeris.
export const GM_SATURN=37931206.23, GM_SUN=1.32712440041279419e11;
export const AU_KM=149597870.7, DAY=86400;
export const SATURN_RADIUS=60268, SATURN_POLAR_RADIUS=54364, SUN_RADIUS=696340;
export const EPOCH='2000-01-01 12:00 TDB (J2000)';
export const deg=d=>d*Math.PI/180;
export const dot=(a,b)=>a.reduce((s,v,i)=>s+v*b[i],0);
export const add=(a,b)=>a.map((v,i)=>v+b[i]), sub=(a,b)=>a.map((v,i)=>v-b[i]);
export const mul=(a,s)=>a.map(v=>v*s);
export const length=a=>Math.hypot(...a);
export const unit=a=>mul(a,1/length(a));
export const cross=(a,b)=>[a[1]*b[2]-a[2]*b[1],a[2]*b[0]-a[0]*b[2],a[0]*b[1]-a[1]*b[0]];
const rz=(v,t)=>[v[0]*Math.cos(t)-v[1]*Math.sin(t),v[0]*Math.sin(t)+v[1]*Math.cos(t),v[2]];
const rx=(v,t)=>[v[0],v[1]*Math.cos(t)-v[2]*Math.sin(t),v[1]*Math.sin(t)+v[2]*Math.cos(t)];
export function pole(ra,dec){return [Math.cos(deg(ra))*Math.cos(deg(dec)),Math.sin(deg(ra))*Math.cos(deg(dec)),Math.sin(deg(dec))];}
export const SATURN_POLE=pole(40.589,83.537);
export function laplaceFrame(p){const x=unit(cross([0,0,1],p));return [x,cross(p,x),p];}
const expand=(basis,v)=>basis.reduce((s,b,i)=>add(s,mul(b,v[i])),[0,0,0]);
export const RINGS=Object.freeze([
 [66900,74510,0x7e7365,.2], [74658,91975,0xb6a487,.36],
 [91975,117507,0xe0c6a1,.8], [122340,136780,0xd2b890,.63],
 [139826,140270,0xe8d6bd,.35], [166000,173000,0xa5a6a1,.08],
 [180000,480000,0x92aec2,.025]
].map(Object.freeze));
export const STATION=Object.freeze({a:155000,e:0,w:0,M:90,i:18,node:0,mu:GM_SATURN});
export const ORBIT_PERIOD=2*Math.PI*Math.sqrt(STATION.a**3/GM_SATURN);
export const MOONS=Object.freeze([
 ['Mimas',198.20,2.50349,186000,.020,160.4,275.3,1.6,66.2,.942422,40.6,83.5],
 ['Enceladus',252.10,7.21037,238400,.005,119.5,57.0,0,0,1.370218,40.6,83.5],
 ['Tethys',531.10,41.21353,295000,.001,335.3,0,1.1,273,1.887802,40.6,83.5],
 ['Dione',561.40,73.11607,377700,.002,116,212,0,0,2.736916,40.6,83.5],
 ['Rhea',763.50,153.94175,527200,.001,44.3,31.5,.3,133.7,4.517503,40.6,83.5],
 ['Titan',2574.76,8978.13710,1221900,.029,78.3,11.7,.3,78.6,15.945448,36.4,84],
 ['Hyperion',135, .37049,1481500,.105,214,122.9,.6,87.1,21.276658,40.2,83.6],
 ['Iapetus',734.30,120.51511,3561700,.028,254.5,74.8,7.6,86.5,79.331002,288.7,78.9]
].map(([name,radius,gm,a,e,w,M,i,node,period,ra,dec])=>Object.freeze({name,radius,a,e,w,M,i,node,period,mu:GM_SATURN+gm,ra,dec})));
export function keplerState(el,t,basis=laplaceFrame(SATURN_POLE)){
 const {a,e,w,M,i,node,mu}=el,n=Math.sqrt(mu/a**3);
 const mean=(deg(M)+n*t)%(2*Math.PI);let E=mean;
 for(let j=0;j<12;j++)E-=(E-e*Math.sin(E)-mean)/(1-e*Math.cos(E));
 const edot=n/(1-e*Math.cos(E)),q=Math.sqrt(1-e*e);
 const transform=v=>expand(basis,rz(rx(rz(v,deg(w)),deg(i)),deg(node)));
 return {position:transform([a*(Math.cos(E)-e),a*q*Math.sin(E),0]),velocity:transform([-a*Math.sin(E)*edot,a*q*Math.cos(E)*edot,0])};
}
export function sunFromSaturn(t){
 // JPL approximate Saturn J2000 heliocentric elements (1800–2050 table).
 // Fixed ellipse rather than the secular corrections; only direction and
 // apparent size are needed over the bounded educational time range.
 const ecliptic=[[1,0,0],[0,1,0],[0,0,1]];
 const p=keplerState({a:9.53667594*AU_KM,e:.05386179,i:2.48599187,node:113.66242448,w:92.59887831-113.66242448,M:49.95424423-92.59887831,mu:GM_SUN+GM_SATURN},t,ecliptic).position;
 return mul(rx(p,deg(23.43928)),-1);
}
const epoch=keplerState(STATION,0);
// Pick a fixed inertial attitude, looking roughly planetward through the
// original window at epoch. This is NOT a local-vertical orbital frame.
const z=unit(add(unit(epoch.position),mul(unit(epoch.velocity),.38)));
const x=unit(cross(SATURN_POLE,z)), y=cross(z,x);
export const HABITAT_AXES=Object.freeze([x,y,z].map(Object.freeze));
export const intoHabitat=(v,spin=0)=>rz(HABITAT_AXES.map(axis=>dot(v,axis)),spin);
export const angularDiameter=(radius,distance)=>2*Math.asin(Math.min(1,radius/distance));
export function solarSystem(t,spin=0){
 const station=keplerState(STATION,t),relative=position=>intoHabitat(sub(position,station.position),spin);
 return {station, saturn:relative([0,0,0]),pole:intoHabitat(SATURN_POLE,spin),
  sun:relative(sunFromSaturn(t)),moons:MOONS.map(m=>({name:m.name,radius:m.radius,position:relative(keplerState(m,t,laplaceFrame(pole(m.ra,m.dec))).position)}))};
}
// Explicit simulated orbital time separate from the unchanged habitat spin.
export const MAX_TIME=80*DAY;
export function advanceOrbit(t,elapsed,rate,reduce=false){
 return Math.min(MAX_TIME,Math.max(0,t+(reduce?0:Math.max(0,Math.min(1,elapsed))*rate)));
}
