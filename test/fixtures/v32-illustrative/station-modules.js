import {inDockPocket} from '../../../src/dock-pocket.js';
import {EXPANSION_MODULES} from './expansion-modules.js';
import {SPAWN,STATIONS,OBSTACLES,ROOM_RADIUS,nearestStation,clamp} from '../../../src/controls.js';
// Module coordinates are in meters, localized to the active room. Floor Y is
// in the station's co-rotating frame, with Deck B five meters outward/below A.
const portal=(id,title,x,z,destination,arrival,kind='hatch')=>({id,title,x,z,reach:1.75,kind,destination,arrival,icon:kind==='lift'?'↕':'⇄'});
export const MODULES=Object.freeze({
 observatory:{id:'observatory',name:'Orbital observatory',deck:'A',floorY:0,kind:'blender',spawn:SPAWN,
  bounds:{kind:'circle',r:ROOM_RADIUS},obstacles:OBSTACLES,stations:STATIONS,
  portals:[portal('obs-hab','Habitat hatch',5.9,5.5,'habitat',{x:0,z:3.25}),portal('obs-eng','Lift to Deck B',-1.6,6.7,'engineering',{x:0,z:3.25},'lift')]},
 habitat:{id:'habitat',name:'Crew habitat',deck:'A',floorY:0,kind:'habitat',spawn:{x:0,z:4.4},
  bounds:{kind:'box',hx:7.2,hz:6.0},obstacles:[
   {kind:'box',x:-4.5,z:-3.6,hx:1.35,hz:1.4},{kind:'box',x:4.3,z:-3.7,hx:1.6,hz:1.25},
   {kind:'circle',x:0,z:-2.1,r:.9},{kind:'box',x:-4.5,z:1.25,hx:1.3,hz:.75}],
  stations:[{id:'garden',title:'Hydroponic garden',x:-4.5,z:-1.2,reach:2,icon:'✿',tag:'HABITAT 01',body:'A small experiment in closed-loop living. These simulated greens and their grow lights keep our imaginary nightshift green.'},
   {id:'bunks',title:'Crew bunks',x:4.3,z:-1.8,reach:1.8,icon:'☾',tag:'HABITAT 02',body:'Two compact bunks, soft textiles and a very quiet corner for a crab after the nightshift.'}],
  portals:[portal('hab-obs','Observatory hatch',0,5.2,'observatory',{x:4.3,z:4.0}),portal('hab-eng','Lift to Deck B',5.4,4.6,'engineering',{x:0,z:3.25},'lift'),portal('hab-commons','Commons hatch',-5.4,4.6,'commons',{x:0,z:3.25}),portal('hab-orchard','Atrium orchard hatch',0,-5.2,'orchard',{x:0,z:8.3})]},
 engineering:{id:'engineering',name:'Engineering bay',deck:'B',floorY:-5,kind:'engineering',spawn:{x:0,z:4.5},
  bounds:{kind:'box',hx:7.2,hz:6.0},obstacles:[
   {kind:'circle',x:0,z:-2.4,r:1.4},{kind:'box',x:4.6,z:-3.4,hx:1.3,hz:1.25},
   {kind:'box',x:-4.5,z:-3.2,hx:1.45,hz:1.2},{kind:'box',x:-4.5,z:1.25,hx:1.25,hz:.7}],
  stations:[{id:'power',title:'Power core',x:0,z:-.5,reach:1.7,icon:'⚡',tag:'ENGINEERING 01',body:'The station’s fictional battery and power conditioning core, shown as a diagnostic exhibit. Everything here is local simulation.'},
   {id:'workshop',title:'Repair workshop',x:4.6,z:-1.2,reach:1.8,icon:'⚙',tag:'ENGINEERING 02',body:'A little workbench for modular upgrades and repairs. Spare panels are ready for the station’s next expansion.'}],
  portals:[portal('eng-obs','Lift to Observatory · A',0,5.3,'observatory',{x:-1.6,z:4.6},'lift'),portal('eng-hab','Lift to Habitat · A',5.4,4.6,'habitat',{x:3.3,z:3.8},'lift'),portal('eng-green','Greenhouse hatch',-5.4,4.6,'greenhouse',{x:0,z:3.25}),portal('eng-fab','Fabrication hall hatch',0,-5.2,'fabrication',{x:0,z:8.3})]},
 greenhouse:{id:'greenhouse',name:'Hydroponics laboratory',deck:'B',floorY:-5,kind:'greenhouse',spawn:{x:0,z:4.4},
  bounds:{kind:'box',hx:7.2,hz:6.0},obstacles:[
   {kind:'box',x:-4.25,z:-2.8,hx:1.45,hz:2.1},{kind:'box',x:4.25,z:-2.8,hx:1.45,hz:2.1},
   {kind:'circle',x:0,z:-4.1,r:1.05}],
  stations:[{id:'grow-lab',title:'Crop rack',x:-2.2,z:-2.5,reach:1.8,icon:'✿',tag:'GREENHOUSE 01',body:'A modular grow rack with leafy greens, warm-spectrum grow lamps and a recirculating nutrient supply. This is a fictional habitat exhibit.'},
   {id:'water-loop',title:'Water reservoir',x:0,z:-2.4,reach:1.8,icon:'◉',tag:'GREENHOUSE 02',body:'A closed water loop helps a crew reuse precious resources. The tank illustrates a recirculating supply, filtering and returning water to the crop beds.'}],
  portals:[portal('green-eng','Engineering hatch',0,5.3,'engineering',{x:-3.5,z:3.6}),portal('green-commons','Lift to Commons · A',5.4,4.6,'commons',{x:3.4,z:3.6},'lift'),portal('green-loop','Resource lab hatch',-5.4,4.6,'resource-loop',{x:0,z:8.3})]},
 commons:{id:'commons',name:'Celebration commons',deck:'A',floorY:0,kind:'commons',spawn:{x:0,z:4.4},
  bounds:{kind:'box',hx:7.2,hz:6.0},obstacles:[
   {kind:'circle',x:0,z:-3.3,r:1.65},{kind:'box',x:-4.7,z:-2.2,hx:1.4,hz:1.2},
   {kind:'box',x:4.7,z:-2.2,hx:1.4,hz:1.2}],
  stations:[{id:'celebration-stage',title:'Festival display',x:0,z:-.9,reach:1.8,icon:'✦',tag:'COMMONS 01',body:'The station’s shared festival display. Every year, Earth’s calendar brings a different decoration pack to the orbital commons.'},
   {id:'crew-table',title:'Crew gathering table',x:2.7,z:-2.2,reach:1.8,icon:'◉',tag:'COMMONS 02',body:'A place to gather at the end of a long shift. The orbital crew celebrates milestones, holidays and quiet moments here.'}],
  portals:[portal('commons-hab','Habitat hatch',0,5.3,'habitat',{x:-3.5,z:3.6}),portal('commons-green','Lift to Greenhouse · B',5.4,4.6,'greenhouse',{x:3.5,z:3.6},'lift'),portal('commons-promenade','Recreation promenade hatch',-5.4,4.6,'promenade',{x:0,z:8.3}),portal('commons-science','Science gallery hatch',5.6,-5.1,'science-gallery',{x:0,z:8.3})]},
 ...EXPANSION_MODULES
});
export const ALL_STATIONS=Object.values(MODULES).flatMap(m=>m.stations);
export const INITIAL_MODULE='observatory';
// A single proportional map transform for the existing and expanded decks.
export function moduleMapPoint(module,x,z){
 const b=module.bounds,scale=b.kind==='circle'?4.65:Math.min(41.04/b.hx,34.2/b.hz);
 return {x:55+x*scale,y:55+z*scale};
}
export function moduleLegal(module,x,z,radius=.50){
 const b=module.bounds;
 if(b.kind==='circle'?Math.hypot(x,z)>b.r:Math.abs(x)>b.hx||Math.abs(z)>b.hz)return false;
 if(module.portals.some(p=>inDockPocket(p,x,z,radius)))return false;
 for(const o of module.obstacles){
  if(o.kind==='circle'&&Math.hypot(x-o.x,z-o.z)<radius+o.r)return false;
  if(o.kind==='box'&&Math.hypot(Math.max(Math.abs(x-o.x)-o.hx,0),Math.max(Math.abs(z-o.z)-o.hz,0))<radius)return false;
 }
 return true;
}
export function moduleMove(module,pos,delta,dt,speed=3.5){
 const frame=clamp(dt,0,.075),dx=delta.x*frame*speed,dz=delta.z*frame*speed;
 let {x,z}=pos;const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
 for(let i=0;i<count;i++){if(moduleLegal(module,x+dx/count,z))x+=dx/count;if(moduleLegal(module,x,z+dz/count))z+=dz/count;}
 return {x,z};
}
export function nearby(module,pos){return nearestStation(pos,[...module.stations,...module.portals]);}
export function traversePortal(module,pos,id){
 const p=module.portals.find(x=>x.id===id);
 if(!p||Math.hypot(pos.x-p.x,pos.z-p.z)>p.reach)return null;
 const target=MODULES[p.destination];if(!target||!moduleLegal(target,p.arrival.x,p.arrival.z))return null;
 // Every entry has an explicit non-overlapping spawn, and traversal is
 // interaction-only (never triggered by movement across a cell).
 return {module:target,pos:{...p.arrival},portal:p};
}
