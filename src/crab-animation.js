// Pure pose state, driven exclusively by actual post-collision travel.
const TAU=Math.PI*2;
export const neutralState=()=>({phase:0,time:0,stride:0,greeting:0});
const clamp=(v,lo,hi)=>Math.max(lo,Math.min(hi,v));
export function stepCrab(state, dt, distance, reduced=false, greet=false){
  dt=clamp(Number.isFinite(dt)?dt:0,0,.075);
  distance=Number.isFinite(distance)?Math.max(0,distance):0;
  if(reduced)return neutralState();
  const target=dt>0?clamp(distance/(dt*2.8),0,1):0;
  const stride=state.stride+(target-state.stride)*(1-Math.exp(-dt*15));
  return {phase:(state.phase+distance*13)%TAU,time:(state.time+dt)%120,
    stride:stride<.0001?0:stride,greeting:greet?1.35:Math.max(0,state.greeting-dt)};
}
export function crabPose(s){
  const {phase,time,stride,greeting}=s;
  const idle=1-stride, breath=Math.sin(time*2.2)*idle;
  const hello=Math.sin(Math.PI*clamp(greeting/1.35,0,1));
  const legs=[];
  for(const sign of [-1,1])for(let i=0;i<3;i++){
    const wave=phase+(i%2?Math.PI:0)+(sign===1?Math.PI:0);
    const lift=Math.max(0,Math.sin(wave))*stride;
    legs.push({sign,i,hipYaw:Math.cos(wave)*.28*stride,
      hipRoll:sign*(.25*lift),kneeRoll:-sign*.35*lift});
  }
  const arms=[-1,1].map(sign=>({
    sign, yaw:sign*(.065*Math.sin(time*2.2)*idle+.12*Math.sin(phase+sign)*stride),
    roll:sign*(.055*Math.sin(time*2.2)*idle+.13*stride*Math.cos(phase)+(sign===1?.56:.28)*hello),
    pinch:.10*Math.sin(time*3.4)*idle+.14*Math.sin(phase*2)*stride+.26*hello*Math.sin(time*16)
  }));
  return {legs,arms,bodyHeight:.027*breath+.06*stride*Math.abs(Math.sin(phase)),
    bodyRoll:.035*breath+.045*stride*Math.sin(phase),bodyPitch:.018*breath,
    blink:time>0&&time%4.8>4.62?Math.max(.10,Math.abs(Math.cos((time%4.8-4.62)/.18*Math.PI))):1};
}
