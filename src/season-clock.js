// Annual UTC calendar. Never use the device's wall clock for the live season.
export const SEASONS=Object.freeze({
 normal:{label:'Standard station',dates:'Jan 3 – Nov 30'},
 christmas:{label:'Christmas aboard',dates:'Dec 1 – 29'},
 newyear:{label:'New Year aboard',dates:'Dec 30 – Jan 2'}
});
export function seasonForUTC(ms){
 if(!Number.isFinite(ms))return 'normal';
 const d=new Date(ms),m=d.getUTCMonth()+1,day=d.getUTCDate();
 if(m===12&&day<=29)return 'christmas';
 if(m===12&&day>=30||m===1&&day<=2)return 'newyear';
 return 'normal';
}
export function parseServerTime(response){
 if(!response?.ok)return null;
 const age=response.headers.get('Age');
 if(age!==null&&(age.trim()===''||!Number.isFinite(Number(age))||Number(age)!==0))return null;
 const value=response.headers.get('Date');
 // The only accepted source is a current HTTP response's server Date.
 if(!value||!/^\w{3}, \d{2} \w{3} \d{4} \d{2}:\d{2}:\d{2} GMT$/.test(value))return null;
 const time=Date.parse(value);
 return Number.isFinite(time)&&new Date(time).toUTCString()===value?time:null;
}
export const clockState=()=>({serverMs:null,monotonicMs:null});
export function acceptServerTime(state,response,monotonicMs){
 const serverMs=parseServerTime(response);
 if(serverMs===null||!Number.isFinite(monotonicMs))return state;
 return {serverMs,monotonicMs};
}
export function estimatedServerTime(state,monotonicMs){
 if(state.serverMs===null||!Number.isFinite(monotonicMs)||monotonicMs<state.monotonicMs)return null;
 return state.serverMs+(monotonicMs-state.monotonicMs);
}
export function seasonAt(state,monoMs){
 return seasonForUTC(estimatedServerTime(state,monoMs));
}
// Read-only, same-origin static host clock. The unique request URL plus
// no-store prevents reuse of an older cached page's original Date header.
export function makeSeasonClock({fetcher=globalThis.fetch,monotonic=()=>performance.now(),
  nonce=()=>globalThis.crypto.randomUUID(),onChange=()=>{}}={}){
 let state=clockState(),pending=false,current='normal',verified=false;
 function tick(){
  const next=seasonAt(state,monotonic()),now=state.serverMs!==null;
  if(next!==current||now!==verified){current=next;verified=now;onChange(next,verified);}
  return current;
 }
 async function sync(){
  if(pending)return;pending=true;
  try{
   const url='./server-clock.txt?request='+encodeURIComponent(nonce());
   const response=await fetcher(url,{method:'GET',cache:'no-store',credentials:'same-origin',redirect:'error',signal:AbortSignal.timeout(8_000)});
   // Reject non-clock responses, such as an authenticated host's login page.
   if(response.ok&&(await response.text()).trim()==='Kepler station UTC clock v1'){
    state=acceptServerTime(state,response,monotonic());
   }
  }catch{/* Unavailable clock: keep the last verified monotonic server estimate. */}
  finally{pending=false;tick();}
 }
 return {tick,sync,current:()=>current,verified:()=>verified};
}
// Explicit, clearly labelled local-render documentation preview. It is never
// selected by default; the annual server-clock schedule remains authoritative.
export function previewSeason(search){
 const s=new URLSearchParams(search).get('season-preview');
 return s==='christmas'||s==='newyear'?s:null;
}
