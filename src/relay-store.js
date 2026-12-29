// Standalone demo cache for synthetic transport tests; never connected to external conversations.
const DB_NAME='observatory-public-offline-demo-chat',STORE='state',KEY='snapshot';
export const emptyRelayState=()=>({conversations:[],receipts:[],selected:null,pending:null,connected:false});
const terminal=new Set(['verified','reply','failed','uncertain','timeout','not_found']);
export const isTerminal=status=>terminal.has(status);
export function mergeConversation(state,c){
 if(!c||typeof c.id!=='string')return state;
 const i=state.conversations.findIndex(row=>row.id===c.id);
 if(i<0)state.conversations.push({...c});
 else {const old=state.conversations[i];state.conversations[i]={...old,...c,...(old.rootKnown?{rootKnown:true,threadUrl:old.threadUrl}:{}),updatedMs:Math.max(old.updatedMs??0,c.updatedMs??0)};}
 return state;
}
export function newConversation(state,id,stamp){
 mergeConversation(state,{id,title:'New conversation',createdMs:stamp,updatedMs:stamp,rootKnown:false,draft:true});
 state.selected=id;return state;
}
export function mergeReceipt(state,row){
 if(!row||typeof row.requestId!=='string')return state;
 const i=state.receipts.findIndex(r=>r.requestId===row.requestId),old=state.receipts[i];
 // A duplicate/stale response can never move a receipt to another chat or
 // downgrade its completed result; matching IDs stay idempotent.
 if(old&&(old.kind!==row.kind||(old.conversationId??null)!==(row.conversationId??null)))return state;
 if(old&&old.status!=='not_found'&&isTerminal(old.status)&&!isTerminal(row.status))return state;
 if(old&&old.status!=='not_found'&&isTerminal(old.status)&&isTerminal(row.status)&&old.status!==row.status)return state;
 const next={...old,...row};
 if(i<0)state.receipts.push(next);else state.receipts[i]=next;
 if(state.pending===row.requestId&&isTerminal(next.status))state.pending=null;
 return state;
}
export function mergeConfig(state,data){
 if(!data||data.configured!==true)return state;
 state.connected=data.connected===true;
 for(const c of data.conversations??[])mergeConversation(state,{...c,draft:false});
 if(data.pending?.requestId){mergeReceipt(state,data.pending);const r=state.receipts.find(r=>r.requestId===data.pending.requestId);if(r&&!isTerminal(r.status))state.pending=r.requestId;}
 if(!state.conversations.some(c=>c.id===state.selected))state.selected=[...state.conversations].sort((a,b)=>b.updatedMs-a.updatedMs)[0]?.id??null;
 return state;
}
export function mergeHistory(state,data){
 if(data?.conversation)mergeConversation(state,{...data.conversation,draft:false});
 for(const receipt of data?.receipts??[])mergeReceipt(state,receipt);
 return state;
}
export function receiptsFor(state,cid){
 return state.receipts.filter(r=>r.kind==='chat'&&r.conversationId===cid).sort((a,b)=>(a.createdMs??0)-(b.createdMs??0)||a.requestId.localeCompare(b.requestId));
}
export function createRelayStore(indexedDB=globalThis.indexedDB){
 let database;
 function db(){
  if(database)return database;
  database=new Promise((resolve,reject)=>{
   try{
    if(!indexedDB)throw Error('IndexedDB unavailable');
    const request=indexedDB.open(DB_NAME,1);
    request.onupgradeneeded=()=>{if(!request.result.objectStoreNames.contains(STORE))request.result.createObjectStore(STORE);};
    request.onerror=()=>reject(request.error);
    request.onblocked=()=>reject(Error('IndexedDB blocked'));
    request.onsuccess=()=>resolve(request.result);
   }catch(e){reject(e);}
  });
  return database;
 }
 let queue=Promise.resolve();
 async function read(){
  const database=await db();
  return new Promise((resolve,reject)=>{
   const tx=database.transaction(STORE,'readonly'),req=tx.objectStore(STORE).get(KEY);
   let value;req.onsuccess=()=>{value=req.result;};
   tx.oncomplete=()=>resolve(value&&Array.isArray(value.conversations)&&Array.isArray(value.receipts)?value:emptyRelayState());
   tx.onerror=tx.onabort=()=>reject(tx.error||Error('IndexedDB read failed'));
  });
 }
 function save(state){
  const snapshot=structuredClone(state);
  const operation=queue.catch(()=>{}).then(async()=>{
   const database=await db();
   await new Promise((resolve,reject)=>{
    const tx=database.transaction(STORE,'readwrite');tx.objectStore(STORE).put(snapshot,KEY);
    tx.oncomplete=resolve;tx.onerror=tx.onabort=()=>reject(tx.error||Error('IndexedDB write failed'));
   });
  });
  queue=operation;return operation;
 }
 return {load:async()=>{await queue.catch(()=>{});return read();},save};
}
