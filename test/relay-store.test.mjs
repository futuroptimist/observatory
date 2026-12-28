import test from 'node:test';
import assert from 'node:assert/strict';
import {createRelayStore,emptyRelayState,newConversation,mergeConversation,mergeReceipt,mergeConfig,mergeHistory,receiptsFor} from '../src/relay-store.js';

function fakeIndexedDB(){
 let stored,exists=false,committed=0;
 return {
  get committed(){return committed;},
  open(){
   const request={};
   queueMicrotask(()=>{
    request.result={
     objectStoreNames:{contains:()=>exists},createObjectStore:()=>{exists=true;},
     transaction(){
      const tx={objectStore(){return {
       get(){const req={};queueMicrotask(()=>{req.result=structuredClone(stored);req.onsuccess?.();queueMicrotask(()=>tx.oncomplete?.());});return req;},
       put(value){queueMicrotask(()=>{stored=structuredClone(value);committed++;tx.oncomplete?.();});}
      };}};
      return tx;
     }
    };
    if(!exists)request.onupgradeneeded?.();request.onsuccess?.();
   });
   return request;
  }
 };
}
const receipt=(requestId,conversationId,status,extra={})=>({requestId,conversationId,kind:'chat',status,createdMs:Number(requestId.slice(1))||1,...extra});
test('new empty conversations are purely local and late/duplicate receipts cannot cross-route',()=>{
 const state=emptyRelayState();mergeConfig(state,{configured:true,connected:true,conversations:[{id:'legacy',title:'Original',createdMs:1,updatedMs:1,rootKnown:true}],pending:null});
 assert.equal(state.selected,'legacy');newConversation(state,'B',2);assert.equal(state.selected,'B');assert.equal(state.receipts.length,0);
 mergeReceipt(state,receipt('r1','legacy','sent',{message:'identical text'}));
 mergeReceipt(state,receipt('r2','B','sent',{message:'identical text'}));
 mergeReceipt(state,receipt('r2','B','reply',{reply:'B answer'}));
 mergeReceipt(state,receipt('r1','legacy','reply',{reply:'A answer'}));
 mergeReceipt(state,receipt('r1','legacy','reply',{reply:'A answer'}));
 mergeReceipt(state,receipt('r1','B','reply',{reply:'cross talk'}));
 mergeReceipt(state,receipt('r2','B','sent'));assert.equal(state.selected,'B');
 assert.deepEqual(receiptsFor(state,'legacy').map(r=>r.reply),['A answer']);
 assert.deepEqual(receiptsFor(state,'B').map(r=>r.reply),['B answer']);
});
test('IndexedDB awaits committed writes, serializes snapshots and restores exact selection/history/pending offline',async()=>{
 const db=fakeIndexedDB(),store=createRelayStore(db),state=emptyRelayState();
 newConversation(state,'A',1);mergeReceipt(state,receipt('r1','A','reply',{message:'hello',reply:'world'}));
 const first=store.save(state);
 newConversation(state,'B',2);mergeReceipt(state,receipt('r2','B','submitting',{message:'next'}));state.pending='r2';
 const second=store.save(state);assert.equal(db.committed,0);await Promise.all([first,second]);assert.equal(db.committed,2);
 const offline=await createRelayStore(db).load();
 assert.deepEqual(offline,state);assert.equal(offline.pending,'r2');assert.equal(offline.selected,'B');
 assert.equal(receiptsFor(offline,'A')[0].reply,'world');
 mergeConfig(offline,{configured:true,connected:true,pending:receipt('r2','B','sent'),conversations:[{id:'B',title:'Next',rootKnown:true,createdMs:2,updatedMs:3}]});
 assert.equal(receiptsFor(offline,'B').length,1);assert.equal(receiptsFor(offline,'B')[0].message,'next');
 mergeReceipt(offline,receipt('r2','B','reply',{reply:'done'}));assert.equal(offline.pending,null);
 assert.equal(receiptsFor(offline,'B')[0].reply,'done');
});
test('server history restores owner-scoped receipts, preserves original missing-text evidence and handles late confirmation',()=>{
 const state=emptyRelayState();mergeHistory(state,{conversation:{id:'legacy',title:'Original',rootKnown:true,threadUrl:'safe',updatedMs:2},receipts:[receipt('r1','legacy','reply',{reply:'historic'})]});
 assert.equal(receiptsFor(state,'legacy')[0].message,undefined);
 mergeConversation(state,{id:'legacy',title:'Original',rootKnown:false,updatedMs:1});assert.equal(state.conversations[0].rootKnown,true);
 mergeReceipt(state,receipt('r2','legacy','not_found',{message:'ambiguous'}));
 mergeConfig(state,{configured:true,connected:true,conversations:[],pending:receipt('r2','legacy','sent')});
 assert.equal(state.pending,'r2');mergeReceipt(state,receipt('r2','legacy','reply',{reply:'confirmed'}));
 assert.equal(state.pending,null);assert.equal(receiptsFor(state,'legacy')[1].reply,'confirmed');
});
test('storage failure is explicit, does not silently invent persistence',async()=>{
 const store=createRelayStore(null);
 await assert.rejects(store.load(),/IndexedDB unavailable/);
 await assert.rejects(store.save(emptyRelayState()),/IndexedDB unavailable/);
});
