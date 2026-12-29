// A* on the active module's existing collision contract. All world positions
// are metres; a route never changes module or triggers an interaction.
import {moduleLegal,moduleMove,nearby} from './station-modules.js';
export const GRID=.25, WALK_SPEED=3.5;
const dist=(a,b)=>Math.hypot(a.x-b.x,a.z-b.z);
const directions=[[1,0],[0,1],[-1,0],[0,-1],[1,1],[-1,1],[-1,-1],[1,-1]];
const nodes=(module)=>[...module.stations,...module.portals];
const finite=p=>p&&Number.isFinite(p.x)&&Number.isFinite(p.z);
export function clearSegment(module,a,b,radius=.50){
 if(!finite(a)||!finite(b))return false;
 const count=Math.max(1,Math.ceil(dist(a,b)/.04));
 for(let i=0;i<=count;i++)if(!moduleLegal(module,a.x+(b.x-a.x)*i/count,a.z+(b.z-a.z)*i/count,radius))return false;
 return true;
}
export function isApproach(module,p,target){
 return moduleLegal(module,p.x,p.z)&&nearby(module,p)?.id===target.id&&dist(p,target)<=target.reach-.10;
}
class Heap{
 constructor(){this.data=[];}
 push(entry){const a=this.data;a.push(entry);let i=a.length-1;while(i){const p=(i-1)>>1;if(a[p].f<=entry.f)break;a[i]=a[p];i=p;}a[i]=entry;}
 pop(){const a=this.data,root=a[0],last=a.pop();if(a.length){let i=0;while(i*2+1<a.length){let c=i*2+1;if(c+1<a.length&&a[c+1].f<a[c].f)c++;if(a[c].f>=last.f)break;a[i]=a[c];i=c;}a[i]=last;}return root;}
}
export function planWalk(module,start,targetId,{exactEndpoint=false}={}){
 const target=nodes(module).find(s=>s.id===targetId);
 if(!target||!finite(start)||!moduleLegal(module,start.x,start.z))return null;
 const atGoal=point=>exactEndpoint?dist(point,target)<=.85&&clearSegment(module,point,target):dist(point,target)>=.50&&isApproach(module,point,target);
 if(exactEndpoint?clearSegment(module,start,target):isApproach(module,start,target))return [];
 const b=module.bounds,maxX=Math.ceil((b.kind==='circle'?b.r:b.hx)/GRID),maxZ=Math.ceil((b.kind==='circle'?b.r:b.hz)/GRID);
 const cells=new Map(),key=(i,j)=>i+','+j;
 // Materialize the same conservative quarter-metre cells only when reached by
 // A*, rather than eagerly allocating a 4× larger deck grid for every guide
 // refresh. Null marks a checked blocked cell; per-search costs stay isolated.
 function get(i,j){
  if(Math.abs(i)>maxX||Math.abs(j)>maxZ)return null;
  const k=key(i,j);if(cells.has(k))return cells.get(k);
  const x=i*GRID,z=j*GRID,cell=moduleLegal(module,x,z,.60)?{i,j,x,z,g:Infinity,parent:null,closed:false}:null;
  cells.set(k,cell);return cell;
 }
 const heap=new Heap(),heuristic=p=>Math.max(0,dist(p,target)-target.reach+.1);
 // Connect the actual start to the same nearby conservative cells, in the
 // original signed x/z order. Tight legal starts keep their exact connector.
 for(let i=Math.floor((start.x-.61)/GRID);i<=Math.ceil((start.x+.61)/GRID);i++)for(let j=Math.floor((start.z-.61)/GRID);j<=Math.ceil((start.z+.61)/GRID);j++){
  const cell=get(i,j);if(cell&&dist(start,cell)<=.61&&clearSegment(module,start,cell)){
   cell.g=dist(start,cell);heap.push({cell,g:cell.g,f:cell.g+heuristic(cell)});
  }
 }
 let goal=null;
 while(heap.data.length){
  const {cell,g}=heap.pop();if(cell.closed||g!==cell.g)continue;cell.closed=true;
  if(atGoal(cell)){goal=cell;break;}
  for(const [di,dj] of directions){
   const next=get(cell.i+di,cell.j+dj);if(!next||next.closed)continue;
   // Both orthogonal neighbors must also be legal to avoid cutting corners.
   if(di&&dj&&(!get(cell.i+di,cell.j)||!get(cell.i,cell.j+dj)))continue;
   if(!clearSegment(module,cell,next,.60))continue;
   const cost=g+dist(cell,next);if(cost>=next.g)continue;
   next.g=cost;next.parent=cell;heap.push({cell:next,g:cost,f:cost+heuristic(next)});
  }
 }
 if(!goal)return null;
 const path=[];for(let n=goal;n;n=n.parent)path.push({x:n.x,z:n.z});path.reverse();
 // Straight line simplification preserves the conservative swept segment.
 // Keep first connector if the exact start lies close to a collision.
 const simplified=[];let previous=start,at=0;
 while(at<path.length){
  let far=at;
  for(let j=path.length-1;j>at;j--)if(clearSegment(module,previous,path[j],.60)){far=j;break;}
  simplified.push(path[far]);previous=path[far];at=far+1;
 }
 return simplified;
}
export function createWalk(module,start,targetId){
 const path=planWalk(module,start,targetId);if(path===null)return {status:'blocked',targetId};
 return {status:path.length?'walking':'arrived',moduleId:module.id,targetId,path,attempts:0};
}
export function advanceWalk(module,pos,walk,dt){
 if(walk?.status!=='walking')return {pos,walk,delta:{x:0,z:0}};
 const target=nodes(module).find(s=>s.id===walk.targetId);
 if(!target||module.id!==walk.moduleId)return {pos,walk:{...walk,status:'cancelled'},delta:{x:0,z:0}};
 const path=[...walk.path];while(path.length>1&&dist(pos,path[0])<.025)path.shift();
 // The final stand-off waypoint is not disposable on distance alone. A
 // frame may stop within the waypoint tolerance but outside the actual
 // interaction radius (especially at a finer frame interval).
 if((!path.length||path.length===1&&dist(pos,path[0])<.025)&&isApproach(module,pos,target))return {pos,walk:{...walk,status:'arrived',path:[]},delta:{x:0,z:0}};
 const waypoint=path[0],frame=Math.max(0,Math.min(.075,dt)),limit=frame*WALK_SPEED;
 if(!waypoint||dist(pos,waypoint)===0||!clearSegment(module,pos,waypoint)){
  const fresh=walk.attempts<1?createWalk(module,pos,walk.targetId):{status:'blocked',targetId:walk.targetId};
  return {pos,walk:{...fresh,attempts:walk.attempts+1},delta:{x:0,z:0}};
 }
 const d=dist(pos,waypoint);if(limit===0)return {pos,walk:{...walk,path},delta:{x:0,z:0}};
 const mag=Math.min(1,d/limit),delta={x:(waypoint.x-pos.x)/d*mag,z:(waypoint.z-pos.z)/d*mag};
 const next=moduleMove(module,pos,delta,frame,WALK_SPEED);
 // A small remaining step can legitimately complete arrival; check the
 // actual predicate before treating sub-millimetre movement as a stall.
 if(path.length===1&&dist(next,waypoint)<.025&&isApproach(module,next,target))return {pos:next,walk:{...walk,status:'arrived',path:[]},delta};
 if(dist(pos,next)<.001||dist(next,waypoint)>=d){
  const fresh=walk.attempts<1?createWalk(module,pos,walk.targetId):{status:'blocked',targetId:walk.targetId};
  return {pos:next,walk:{...fresh,attempts:walk.attempts+1},delta};
 }
 // Only finish at the chosen stand-off waypoint, not by clipping an
 // interaction radius while walking past a different object.
 if(path.length>1&&dist(next,waypoint)<.025)path.shift();
 return {pos:next,walk:{...walk,path},delta};
}
