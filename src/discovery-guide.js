// A discovery hint only. It reads the visit ledger; neither a planned route
// nor walking it writes visit state or crosses a portal.
import {MODULES,moduleLegal} from './station-modules.js';
import {planWalk} from './auto-walk.js';
const distance=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const cost=(start,path)=>path.reduce((s,p,i)=>s+distance(p,i?path[i-1]:start),0);
const byScore=(a,b)=>a.cost-b.cost||a.target.id.localeCompare(b.target.id)||a.hop.id.localeCompare(b.hop.id);
function localCandidates(module,pos,visited){
 return module.stations.filter(s=>!visited.has(s.id)).flatMap(target=>{
  const path=planWalk(module,pos,target.id);
  return path===null?[]:[{target,hop:target,path,cost:cost(pos,path),targetModule:module}];
 }).sort(byScore);
}
function result(c,origin){
 return {status:c.path.length?'route':'arrived',moduleId:origin.id,targetId:c.target.id,targetTitle:c.target.title,
  targetModuleId:c.targetModule.id,targetModuleTitle:c.targetModule.name,hopId:c.hop.id,hopTitle:c.hop.title,
  crossesModule:c.targetModule.id!==origin.id,path:c.path};
}
export function chooseDiscovery(module,pos,visited,modules=MODULES){
 const stations=Object.values(modules).flatMap(m=>m.stations);
 if(stations.every(s=>visited.has(s.id)))return {status:'complete',total:stations.length};
 const local=localCandidates(module,pos,visited);if(local.length)return result(local[0],module);
 // BFS by number of portal transitions. Within the same hop depth, prefer
 // least A*-walk distance, then stable target / first hop IDs. A distinct
 // arrival position is a distinct state (it can have different reachability).
 let frontier=[{module,pos,first:null,firstPath:null,cost:0,trail:new Set([module.id])}];
 const seen=new Map();
 for(let depth=0;depth<Object.keys(modules).length;depth++){
  const next=[];
  for(const state of frontier){
   for(const portal of state.module.portals){
    const dest=modules[portal.destination];if(!dest||state.trail.has(dest.id)||!moduleLegal(dest,portal.arrival.x,portal.arrival.z))continue;
    const path=planWalk(state.module,state.pos,portal.id);if(path===null)continue;
    const travel=state.cost+cost(state.pos,path),first=state.first??portal,firstPath=state.firstPath??path;
    const key=[dest.id,portal.arrival.x,portal.arrival.z,first.id].join('|');
    if(seen.has(key)&&seen.get(key)<=travel)continue;seen.set(key,travel);
    next.push({module:dest,pos:portal.arrival,first,firstPath,cost:travel,trail:new Set([...state.trail,dest.id])});
   }
  }
  const options=[];
  for(const state of next)for(const c of localCandidates(state.module,state.pos,visited)){
   options.push({target:c.target,targetModule:state.module,hop:state.first,path:state.firstPath,cost:state.cost+c.cost});
  }
  options.sort(byScore);if(options.length)return result(options[0],module);
  frontier=next;if(!frontier.length)break;
 }
 return {status:'blocked'};
}
export function refreshDiscovery(module,pos,visited,previous,modules=MODULES){
 if(previous?.moduleId===module.id&&!visited.has(previous.targetId)&&previous.targetId){
  const hop=[...module.stations,...module.portals].find(x=>x.id===previous.hopId);
  if(hop){
   const path=planWalk(module,pos,hop.id);
   if(path!==null)return {...previous,path,status:path.length?'route':'arrived'};
  }
 }
 return chooseDiscovery(module,pos,visited,modules);
}
export function discoveryText(plan){
 if(plan.status==='complete')return 'All '+plan.total+' station stops discovered!';
 if(plan.status==='blocked')return 'No reachable undiscovered stop from here.';
 const step=plan.crossesModule?'Next: '+plan.targetTitle+' · '+plan.targetModuleTitle+' · via '+plan.hopTitle:'Next: '+plan.targetTitle;
 return step+(plan.status==='arrived'?' · interact here (F / Visit)':'');
}
// Ground geometry consists of two triangles for a thin ribbon on each safe
// segment. Static emissive-like mint, not a flashing or motion effect.
export function guideRibbon(start,path,y,width=.105){
 const vertices=[],half=width/2;let prior=start;
 for(const end of path){
  const dx=end.x-prior.x,dz=end.z-prior.z,len=Math.hypot(dx,dz);
  if(len<1e-6){prior=end;continue;}
  const ox=-dz/len*half,oz=dx/len*half;
  const a=[prior.x+ox,y,prior.z+oz],b=[prior.x-ox,y,prior.z-oz],c=[end.x+ox,y,end.z+oz],d=[end.x-ox,y,end.z-oz];
  vertices.push(...a,...b,...c,...c,...b,...d);prior=end;
 }
 return vertices;
}
