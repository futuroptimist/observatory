import assert from 'node:assert/strict';

const phases=['approach','walk-in','grasp','secure','travel','dock','release','walk-out','settle'];
const labels={approach:'Approaching · opening dock hatch','walk-in':'Boarding · walking through the aligned hatch',grasp:'Boarding · reaching for handrail',secure:'Closing both pressure hatches',travel:'In transit · handrail secured',dock:'Docked · opening destination hatches',release:'Releasing grip · stowing handrail','walk-out':'Disembarking · walking through the aligned hatch',settle:'Arrival · walking to the destination'};

// Browser smoke observer evidence must come from the journey that follows the
// real click. Arrival alone cannot replace a missing physical phase; repeated
// tether labels are legitimate as gravity changes during the same phase.
export function assertObservedTravel({route,samples,arrival}){
 assert.equal(arrival.module,route.target,'physical travel must arrive at exact destination');
 assert.equal(arrival.travel,null,'physical travel must have completed');
 const observed=[];
 for(const sample of samples){
  const {travel}=sample;
  assert.equal(sample.dialogOpen,true,'physical phase must be in the actual open dialog');
  assert.equal(sample.module,route.source,'physical phase must belong to departure module');
  assert.equal(travel.source,route.source);assert.equal(travel.target,route.target);assert.equal(travel.kind,route.kind);
  assert.equal(travel.actorCount,1,'physical passenger actor must be present');
  assert.equal(travel.visibleGameplayCrab,true,'gameplay actor must be visible');
  assert.equal(travel.visiblePassenger,false,'no substitute passenger actor');
  assert.ok(travel.actorPosition?.length===3&&travel.actorPosition.every(Number.isFinite),'actual actor position unavailable');
  assert.ok(phases.includes(travel.stage),'unexpected phase');
  if(route.kind==='tether'&&travel.stage==='travel')assert.match(sample.label,/^Tether shuttle · \d+\.\d g centrifugal · handrail secured$/);
  else assert.equal(sample.label,labels[travel.stage]);
  if(observed.at(-1)!==travel.stage)observed.push(travel.stage);
 }
 assert.ok(observed.length===phases.length&&observed.every((phase,i)=>phase===phases[i]),'actual physical stage progression incomplete: '+observed.join(', '));
 return observed;
}
