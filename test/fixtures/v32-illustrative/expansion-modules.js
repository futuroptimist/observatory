// New editable Blender room assets use local metres with a common 32×28 m deck.
// The four equipment bay boxes are an explicit conservative navigation contract;
// all solid furnishings are contained inside them. Geometry is never scaled at runtime.
export const EXPANSION_FLOOR=Object.freeze({width:32,depth:28,hx:14.4,hz:12,grossArea:896,standardArea:224});
const bayCenters=[[-6.5,-5.5],[6.5,-5.5],[-6.5,5.5],[6.5,5.5]];
const makeObstacles=()=>bayCenters.map(([x,z])=>({kind:'box',x,z,hx:3.2,hz:2.5}));
const station=(id,title,i,icon,tag,body)=>({id,title,x:bayCenters[i][0],z:bayCenters[i][1]+3.5,reach:1.8,icon,tag,body});
const hatch=(id,title,x,z,destination,arrival,kind='hatch')=>({id,title,x,z,reach:1.75,kind,destination,arrival,icon:kind==='lift'?'↕':'⇄'});
const room=(id,name,deck,stations,portals)=>({id,name,deck,floorY:deck==='B'?-5:0,kind:'expansion',asset:'./assets/expansion/'+id+'.glb',
 floor:{width:EXPANSION_FLOOR.width,depth:EXPANSION_FLOOR.depth},spawn:{x:0,z:8.3},bounds:{kind:'box',hx:EXPANSION_FLOOR.hx,hz:EXPANSION_FLOOR.hz},obstacles:[...makeObstacles(),...(id==='promenade'?[{kind:'box',x:0,z:-9.8,hx:2.69,hz:.71}]:[])],stations,portals});
export const EXPANSION_MODULES=Object.freeze({
 orchard:room('orchard','Atrium orchard','A',[
  station('orchard-canopy','Orchard canopy',0,'✿','ORCHARD 01','Dwarf fruit trees and layered leafy plants bring a small fragment of Earth into the station. The grow beds are illustrative, not a simulated crop system.'),
  station('orchard-seed-bank','Seed library',1,'◈','ORCHARD 02','A seed library holds the next generation of the orchard, stored in carefully labelled compartments.'),
  station('orchard-harvest','Harvest bench',2,'◉','ORCHARD 03','A work surface for rinsing and sorting imaginary harvests, with room to prepare the next growing cycle.')
 ],[hatch('orchard-hab','Habitat hatch',0,10.6,'habitat',{x:1.8,z:-3.8}),hatch('orchard-promenade','Promenade hatch',12.8,0,'promenade',{x:-10.5,z:0})]),
 fabrication:room('fabrication','Fabrication hall','B',[
  station('fab-additive','Additive fabrication cell',0,'▧','FABRICATION 01','An enclosed fictional fabrication station demonstrates how modular parts can be produced locally. No production process is simulated.'),
  station('fab-gantry','Repair gantry',1,'⚙','FABRICATION 02','A service bay with a small handling gantry lets the crew inspect and repair removable station components.'),
  station('fab-sort','Parts sorting bench',2,'◈','FABRICATION 03','Reusable materials and replacement components are sorted by family, ready for the next modular repair.')
 ],[hatch('fab-eng','Engineering hatch',0,10.6,'engineering',{x:2.2,z:-4.1}),hatch('fab-loop','Resource lab hatch',12.8,0,'resource-loop',{x:-10.5,z:0})]),
 'resource-loop':room('resource-loop','Water and resource lab','B',[
  station('resource-water','Water filtration array',0,'◉','RESOURCES 01','The fictional water recovery array illustrates the principle of closed-loop reuse: separate, filter and return water to storage.'),
  station('resource-air','Air recycling station',1,'✿','RESOURCES 02','A demonstration of circulating cabin air past exchange surfaces, keeping the orbital habitat comfortable.'),
  station('resource-sample','Resource sample bench',2,'▧','RESOURCES 03','Local samples and measurement instruments let the crew compare water quality and materials. This is an educational exhibit.')
 ],[hatch('loop-green','Hydroponics hatch',0,10.6,'greenhouse',{x:-3.2,z:3.6}),hatch('loop-fab','Fabrication hatch',-12.8,0,'fabrication',{x:10.5,z:0}),hatch('loop-science','Lift to Science Gallery · A',0,-10.6,'science-gallery',{x:0,z:-8.3},'lift')]),
 'science-gallery':room('science-gallery','Science gallery','A',[
  station('science-spectrum','Spectrometer exhibit',0,'✦','SCIENCE 01','Light separates into a spectrum, carrying clues about the materials and atmosphere of distant worlds. This instrument is an illustrative model.'),
  station('science-moons','Moons and planets exhibit',1,'◉','SCIENCE 02','Compare the miniature exhibit models with the physical sky beyond the station. These display models are educational, not drawn at the sky renderer’s true angular scale.'),
  station('science-micro','Microscopy bench',2,'▧','SCIENCE 03','A compact optics bench brings the exploration of tiny things into the same orbital station as the telescope.')
 ],[hatch('science-commons','Commons hatch',0,10.6,'commons',{x:3.5,z:-4.5}),hatch('science-promenade','Promenade hatch',-12.8,0,'promenade',{x:10.5,z:0}),hatch('science-loop','Lift to Resource Lab · B',0,-10.6,'resource-loop',{x:0,z:-8.3},'lift')]),
 promenade:room('promenade','Recreation promenade','A',[
  station('promenade-window','Panoramic seating',0,'☾','PROMENADE 01','A quiet place to sit and watch Saturn’s rings, away from the nightshift instruments.'),
  station('promenade-tea','Communal tea table',1,'◉','PROMENADE 02','A warm gathering corner for the imaginary crew to share a drink and a story.'),
  station('promenade-active','Recreation bay',2,'✦','PROMENADE 03','A dedicated space for light movement and breaks in the station’s rotating frame.')
 ],[hatch('promenade-commons','Commons hatch',0,10.6,'commons',{x:-3.4,z:3.6}),hatch('promenade-orchard','Orchard hatch',-12.8,0,'orchard',{x:10.5,z:0}),hatch('promenade-science','Science gallery hatch',12.8,0,'science-gallery',{x:-10.5,z:0})])
});
