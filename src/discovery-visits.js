// Local, versioned discovery progress. Never write during load or planning;
// call save only after the existing explicit visit interaction logs a stop.
export const VISIT_KEY='kepler.observatory.visits.v1';
function canonical(stations){return new Set(stations.map(s=>s.id));}
export function loadVisits(getStorage,stations){
 const allowed=canonical(stations);
 try{
  const raw=getStorage().getItem(VISIT_KEY);if(!raw||raw.length>8192)return new Set();
  const parsed=JSON.parse(raw);
  if(!parsed||parsed.version!==1||!Array.isArray(parsed.ids)||parsed.ids.length>allowed.size||
     parsed.ids.some(id=>typeof id!=='string'||!allowed.has(id))||new Set(parsed.ids).size!==parsed.ids.length)return new Set();
  return new Set(parsed.ids);
 }catch{return new Set();}
}
export function saveVisits(getStorage,stations,visited){
 const allowed=canonical(stations),union=loadVisits(getStorage,stations);
 for(const id of visited)if(allowed.has(id))union.add(id);
 try{getStorage().setItem(VISIT_KEY,JSON.stringify({version:1,ids:[...union].sort()}));}catch{/* In-session progress still works. */}
 return union;
}
