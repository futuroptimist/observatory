import assert from 'node:assert/strict';
import {test} from 'node:test';
import {assertObservedTravel} from '../scripts/observed-travel.mjs';
const route={source:'observatory',target:'habitat',kind:'hatch'};
const arrival={module:'habitat',travel:null};
const labels=[['approach','Approaching · opening dock hatch'],['walk-in','Boarding · walking through the aligned hatch'],['grasp','Boarding · reaching for handrail'],['secure','Closing both pressure hatches'],['travel','In transit · handrail secured'],['dock','Docked · opening destination hatches'],['release','Releasing grip · stowing handrail'],['walk-out','Disembarking · walking through the aligned hatch'],['settle','Arrival · walking to the destination']];
const samples=()=>labels.map(([stage,label])=>({dialogOpen:true,module:'observatory',label,travel:{...route,stage,actorCount:1,actorPosition:[0,0,0],visibleGameplayCrab:true,visiblePassenger:false}}));
test('actual phase receipt requires ordered physical phases and independent completed arrival',()=>{
 assert.deepEqual(assertObservedTravel({route,samples:samples(),arrival}),labels.map(([stage])=>stage));
 assert.throws(()=>assertObservedTravel({route,samples:samples().filter(s=>s.travel.stage!=='walk-in'),arrival}),err=>err.code==='ERR_ASSERTION'&&err.message.includes('stage progression incomplete'));
 assert.throws(()=>assertObservedTravel({route,samples:[],arrival}),err=>err.code==='ERR_ASSERTION'&&err.message.includes('stage progression incomplete'));
 assert.throws(()=>assertObservedTravel({route,samples:samples().reverse(),arrival}),err=>err.code==='ERR_ASSERTION'&&err.message.includes('stage progression incomplete'));
 assert.throws(()=>assertObservedTravel({route,samples:samples(),arrival:{module:'habitat',travel:{}}}),err=>err.code==='ERR_ASSERTION'&&err.message.includes('must have completed'));
});
test('observer receipt rejects unrelated, hidden or substituted passenger evidence',()=>{
 for(const mutate of [s=>s.travel.source='engineering',s=>s.travel.target='commons',s=>s.travel.kind='lift',s=>s.dialogOpen=false,s=>s.module='habitat',s=>s.travel.actorCount=0,s=>s.travel.visibleGameplayCrab=false,s=>s.travel.visiblePassenger=true,s=>s.label='Approaching · transit cabin']){
  const evidence=samples();mutate(evidence[1]);assert.throws(()=>assertObservedTravel({route,samples:evidence,arrival}));
 }
});
