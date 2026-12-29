import test from 'node:test';
import assert from 'node:assert/strict';
import {seasonForUTC,parseServerTime,clockState,acceptServerTime,estimatedServerTime,seasonAt,makeSeasonClock,previewSeason} from '../src/season-clock.js';
const ms=s=>Date.parse(s);
function reply(s,{age=null,body='Kepler station UTC clock v1\n',status=200}={}){
 const headers={Date:new Date(ms(s)).toUTCString()};if(age!==null)headers.Age=age;
 return new Response(body,{status,headers});
}
test('annual UTC holiday boundaries, including next year and leap day',()=>{
 for(const year of [2026,2027,2028,2030]){
  const cases=[
   ['01-01T00:00:00Z','newyear'],['01-02T23:59:59.999Z','newyear'],['01-03T00:00:00Z','normal'],
   ['11-30T23:59:59.999Z','normal'],['12-01T00:00:00Z','christmas'],
   ['12-29T23:59:59.999Z','christmas'],['12-30T00:00:00Z','newyear'],['12-31T23:59:59.999Z','newyear']
  ];
  for(const [stamp,expected] of cases)assert.equal(seasonForUTC(ms(year+'-'+stamp)),expected,year+' '+stamp);
 }
 assert.equal(seasonForUTC(ms('2028-02-29T13:00:00Z')),'normal');
 assert.equal(seasonForUTC(ms('2026-12-01T00:00:00+01:00')),'normal');
 assert.equal(seasonForUTC(null),'normal');assert.equal(seasonForUTC(NaN),'normal');
});
test('only canonical successful fresh server Date headers are accepted',()=>{
 const stamp='2026-12-23T12:34:56Z';
 assert.equal(parseServerTime(reply(stamp)),ms(stamp));
 assert.equal(parseServerTime(reply(stamp,{age:'0'})),ms(stamp));
 for(const age of ['3','-1','NaN',''])assert.equal(parseServerTime(reply(stamp,{age})),null);
 assert.equal(parseServerTime(reply(stamp,{status:403})),null);
 assert.equal(parseServerTime(new Response('content')),null);
 for(const value of ['not a date','Wed, 31 Feb 2026 12:34:56 GMT','Dec 23 2026'])
  assert.equal(parseServerTime(new Response('',{headers:{Date:value}})),null);
});
test('monotonic elapsed time switches dates without refresh or wall clock and rejects rewind',()=>{
 const state=acceptServerTime(clockState(),reply('2026-12-29T23:59:59Z'),400);
 assert.equal(seasonAt(state,400),'christmas');assert.equal(seasonAt(state,1399),'christmas');
 assert.equal(seasonAt(state,1400),'newyear');assert.equal(estimatedServerTime(state,399),null);
 assert.equal(seasonAt(state,1400+3*86400_000),'newyear');
 assert.equal(seasonAt(state,1400+4*86400_000),'normal');
 assert.equal(acceptServerTime(state,reply('2026-01-01T00:00:00Z',{age:'5'}),1500),state);
});
test('server sync uses no-store and unique URLs, body guard, fallback, and event-driven rollover',async()=>{
 let mono=10,seq=0,mode='ok';const seen=[],events=[];
 const clock=makeSeasonClock({monotonic:()=>mono,nonce:()=>++seq,
  fetcher:async(url,options)=>{
   seen.push([url,options]);
   if(mode==='network')throw Error('offline');
   if(mode==='bad')return reply('2026-08-01T00:00:00Z',{body:'sign in'});
   return reply('2026-11-30T23:59:59Z');
  },onChange:(...args)=>events.push(args)});
 assert.equal(clock.current(),'normal');assert.equal(clock.verified(),false);
 mode='bad';await clock.sync();assert.equal(clock.verified(),false);
 mode='ok';await clock.sync();assert.equal(clock.verified(),true);
 mono+=1000;assert.equal(clock.tick(),'christmas');
 mode='network';await clock.sync();assert.equal(clock.current(),'christmas');
 assert.deepEqual(events,[['normal',true],['christmas',true]]);
 assert.equal(new Set(seen.map(v=>v[0])).size,3);
 for(const [u,o] of seen){assert.match(u,/^\.\/server-clock\.txt\?request=/);assert.equal(o.cache,'no-store');assert.equal(o.redirect,'error');assert.equal(o.credentials,'same-origin');}
});
test('documentation preview can only explicitly select a known pack',()=>{
 assert.equal(previewSeason(''),null);
 assert.equal(previewSeason('?season-preview=christmas'),'christmas');
 assert.equal(previewSeason('?season-preview=newyear'),'newyear');
 assert.equal(previewSeason('?season-preview=normal'),null);
 assert.equal(previewSeason('?season-preview=Halloween'),null);
});
