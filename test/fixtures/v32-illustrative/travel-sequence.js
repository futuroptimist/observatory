// Single continuous camera, with deterministic noninteractive animation phases.
// No black transitions or separate shot worlds. The canonical conduit route is
// sampled only during the transit interval; before/after it the cabin docks.
const clamp=t=>Math.max(0,Math.min(1,Number.isFinite(t)?t:0));
export const travelEase=t=>{t=clamp(t);return t*t*t*(10+t*(-15+6*t))};
const labels=Object.freeze({approach:'Approaching · transit cabin',board:'Boarding · reaching for handrail',transit:'In transit · bracing on handrail',exit:'Disembarking · releasing handrail',arrive:'Arriving · returning to the deck'});
export function travelTimeline(route){
 const lengths=route.cross?[1400,1800,5200,1500,1400]:[1400,1800,4500,1500,1400];
 const stages=['approach','board','transit','exit','arrive'].map((name,i)=>({name,duration:lengths[i],start:lengths.slice(0,i).reduce((a,b)=>a+b,0)}));
 return {duration:lengths.reduce((a,b)=>a+b,0),stages,transit:stages[2]};
}
export function passengerTimelineSample(route,elapsed){
 const timeline=travelTimeline(route),now=Math.max(0,Math.min(timeline.duration,Number.isFinite(elapsed)?elapsed:0));
 const stage=timeline.stages.find(s=>now<s.start+s.duration)??timeline.stages.at(-1);
 const phase=clamp((now-stage.start)/stage.duration);
 const exteriorElapsed=route.duration*clamp((now-timeline.transit.start)/timeline.transit.duration);
 return {stage:stage.name,label:labels[stage.name],phase,progress:now/timeline.duration,complete:now>=timeline.duration,exteriorElapsed};
}
// Two smoothly widening camera excursions, with a close grip view at centre.
// Values and first derivatives agree at every segment boundary.
export function transitWidening(t){
 t=clamp(t);
 // A sustained close interval makes the actual claw/rail grip readable,
 // rather than racing through a single frame at the midpoint.
 if(t<.14)return travelEase(t/.14);
 if(t<.32)return travelEase((.32-t)/.18);
 if(t<=.68)return 0;
 if(t<.86)return travelEase((t-.68)/.18);
 return travelEase((1-t)/.14);
}
