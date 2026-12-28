// Pure metric fixture layout and proximity-driven reversible motion.
export const BOARD_TV=Object.freeze({id:'promenade-project-tv',title:'Sample project board TV',x:0,z:-7.65,reach:1.75,webview:'board-tv',optional:true});
export const BOARD_TV_LOCATION=Object.freeze({x:0,z:-9.8,width:5.18,panelHeight:.536,hingeOffset:.030,count:5});
export const BOARD_TV_RECESS=Object.freeze({width:5.38,front:-.19,back:.71,bottom:-1.31,coverThickness:.035});
export const BOARD_TV_ENTER=2.05,BOARD_TV_EXIT=3.0,BOARD_TV_DWELL=.18;
const clamp=v=>Math.max(0,Math.min(1,v));
const ease=v=>{v=clamp(v);return v*v*(3-2*v);};
export const initialBoardTV=()=>({phase:0,target:0,dwell:0});
export function updateBoardTV(previous,position,dt,{inRoom=true,reduced=false}={}){
 const d=inRoom?Math.hypot(position.x-BOARD_TV.x,position.z-BOARD_TV.z):Infinity;
 const wants=previous.target?d<BOARD_TV_EXIT:d<=BOARD_TV_ENTER;
 const want=Number(wants),delta=Math.max(0,Math.min(.1,dt));
 let target=previous.target,dwell=want===target?0:previous.dwell+delta;
 if(dwell>=BOARD_TV_DWELL){target=want;dwell=0;}
 const phase=reduced?target:clamp(previous.phase+Math.sign(target-previous.phase)*Math.min(Math.abs(target-previous.phase),delta/2.4));
 return {phase,target,dwell};
}
// Five linked hinge angles alternate in the folded state. With a ~80° folded
// angle the stack has 93mm vertical pitch, exceeding the 42mm panel thickness.
// Opening first folds the flush cover recessed, then translates the entire folded
// stack upward, then unfolds about real horizontal hinges; closing reverses.
export function boardTVPose(phase){
 const p=clamp(phase),cover=ease(p/.15),lift=ease((p-.15)/.31),unfold=ease((p-.46)/.54);
 const folded=(1-unfold)*Math.PI*80/180;
 const absolute=Array.from({length:5},(_,i)=>(i%2===0?1:-1)*folded);
 const angles=absolute.map((a,i)=>i?a-absolute[i-1]:a);
 return {cover,lift,unfold,angles,baseY:-.61+1.16*lift,screenOn:p>=.96,fullyOpen:p===1};
}
