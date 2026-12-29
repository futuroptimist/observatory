// Authoritative two-cap tree. The original ten room/POI identities stay
// unchanged; the minimal nine physical links are a spanning tree. Coordinates
// are in actual room-local metres. Each endpoint has a collision-safe arrival.
export const CAPS=Object.freeze({
 near:Object.freeze({id:'near',name:'Observatory cap',hub:'habitat',sign:-1,modules:Object.freeze(['observatory','habitat','engineering','greenhouse','commons'])}),
 far:Object.freeze({id:'far',name:'Expansion cap',hub:'resource-loop',sign:1,modules:Object.freeze(['orchard','fabrication','resource-loop','science-gallery','promenade'])})
});
export const MODULE_CAP=Object.freeze(Object.fromEntries(Object.values(CAPS).flatMap(c=>c.modules.map(id=>[id,c.id]))));
const end=(module,id,x,z,arrival)=>Object.freeze({module,id,x,z,arrival:Object.freeze({x:arrival[0],z:arrival[1]})});
const link=(a,b,kind)=>Object.freeze({a,b,kind,key:a.module+'|'+b.module});
export const CAP_LINKS=Object.freeze([
 link(end('habitat','hab-obs',0,-5.2,[1.8,-3.7]),end('observatory','obs-hab',5.9,5.5,[4.3,4.0]),'hatch'),
 link(end('habitat','hab-eng',6.0,0,[3.9,0]),end('engineering','eng-hab',0,5.3,[0,3.25]),'lift'),
 link(end('habitat','hab-commons',-6.0,-.65,[-3.5,-.6]),end('commons','commons-hab',0,5.3,[0,3.25]),'hatch'),
 link(end('habitat','hab-green',-5.4,4.6,[-3.5,3.6]),end('greenhouse','green-hab',0,5.3,[0,3.25]),'lift'),
 link(end('resource-loop','loop-orchard',0,-10.6,[0,-8.3]),end('orchard','orchard-loop',0,10.6,[0,8.3]),'lift'),
 link(end('resource-loop','loop-fab',-12.8,0,[-10.5,0]),end('fabrication','fab-loop',12.8,0,[10.5,0]),'hatch'),
 link(end('resource-loop','loop-science',12.8,0,[10.5,0]),end('science-gallery','science-loop',0,-10.6,[0,-8.3]),'lift'),
 link(end('resource-loop','loop-promenade',-11.4,9.6,[-10.8,7.5]),end('promenade','promenade-loop',0,10.6,[0,8.3]),'lift'),
 link(end('habitat','hab-tether',0,5.2,[0,3.25]),end('resource-loop','loop-tether',0,10.6,[0,8.3]),'tether')
]);
export function topologyPortals(definitions,moduleId){
 return Object.freeze(CAP_LINKS.flatMap(link=>{
  const from=link.a.module===moduleId?link.a:link.b.module===moduleId?link.b:null;
  if(!from)return [];
  const to=from===link.a?link.b:link.a, target=definitions[to.module],kind=link.kind;
  const title=kind==='tether'?'Tether shuttle · '+CAPS[MODULE_CAP[to.module]].name:kind==='lift'?'Lift to '+target.name+' · '+target.deck:target.name+' hatch';
  return [Object.freeze({id:from.id,title,x:from.x,z:from.z,reach:1.75,kind,destination:to.module,arrival:to.arrival,icon:kind==='lift'?'↕':kind==='tether'?'⇅':'⇄'})];
 }));
}

// Route kind, rather than deck letters alone, determines the actual transit.
export function physicalTravelCopy(route){
 const label=(name,id,deck)=>`${name} · ${CAPS[MODULE_CAP[id]].name} · Deck ${deck}`;
 const tether=route.kind==='tether';
 return Object.freeze({
  title:tether?'Tether shuttle':route.kind==='lift'?'Deck transfer':'Hatch transit',
  detail:tether?`${route.tetherSeparation} m between cap reference points · ${route.length.toFixed(1)} m guided travel. The sealed shuttle crosses the spin axis and rotates its floor toward the opposite inhabited cap.`:`Connected tangent modules · ${route.length.toFixed(1)} m pressure transit${route.kind==='lift'?' across the radial deck layers':''}.`,
  from:label(route.sourceName,route.source,route.sourceDeck),
  to:label(route.targetName,route.target,route.targetDeck)
 });
}
