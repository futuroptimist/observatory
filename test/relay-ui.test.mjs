import test from 'node:test';
import assert from 'node:assert/strict';
import {setupRelayUI} from '../src/relay-ui.js';
import {emptyRelayState} from '../src/relay-store.js';
class Element{
 constructor(){this.children=[];this.events={};this.value='';this.open=false;this.disabled=false;this.hidden=false;this.textContent='';this.scrollTop=0;this.scrollHeight=0;}
 addEventListener(n,f){this.events[n]=f;}
 append(...n){this.children.push(...n);}
 replaceChildren(){this.children=[];}
 showModal(){this.open=true;}
 close(){this.open=false;this.events.close?.();}
 click(){this.events.click?.();}
 focus(){}
 removeAttribute(n){delete this[n];}
}
const ids=['relay-dialog','relay-open','relay-status','relay-test','relay-form','relay-message','relay-send','relay-history','relay-conversations','relay-new','relay-thread-link','relay-storage-note','relay-close'];
const flush=async()=>{for(let i=0;i<16;i++)await new Promise(r=>setImmediate(r));};
const flatten=e=>[e.textContent,...e.children.flatMap(c=>flatten(c))].join(' ');
function makeUI(storage,fetcher){
 const nodes=Object.fromEntries(ids.map(id=>[id,new Element()]));
 const root={getElementById:id=>nodes[id],createElement:()=>new Element()};
 let timer=null,opened=0,closed=0;
 const ui=setupRelayUI({root,storage,fetcher,onOpen:()=>opened++,onClose:()=>closed++,setPollTimer:fn=>{timer=fn;return 1;},clearPollTimer:()=>{timer=null;}});
 return {nodes,ui,counts:()=>[opened,closed],poll:async()=>{const f=timer;assert.ok(f);timer=null;f();await flush();}};
}
test('HUD and physical monitor share one chat instance, New chat is local, reload recovers pending without resend',async()=>{
 let persisted=emptyRelayState(),calls=[],serverPending=null,serverReceipts=[],conversations=[{id:'legacy',title:'Original',createdMs:1,updatedMs:1,rootKnown:true,threadUrl:'https://example.invalid/fixture'}];
 let offline=false,ambiguous=false;
 const store={load:async()=>structuredClone(persisted),save:async s=>{persisted=structuredClone(s);}};
 const fetcher=async(path,opts)=>{
  const key=path.split('/').at(-1),body=opts.body?JSON.parse(opts.body):null;calls.push({key,body});
  if(offline)throw Error('offline');
  if(key==='config')return Response.json({configured:true,connected:true,pending:serverPending,conversations});
  if(key==='history')return Response.json({conversation:conversations.find(c=>c.id===body.conversationId),receipts:serverReceipts.filter(r=>r.conversationId===body.conversationId)});
  if(key==='send'){
   const {requestId,kind,conversationId,message}=body;
   serverPending={requestId,kind,conversationId,message,status:'sent',createdMs:Date.now()};
   if(!conversations.some(c=>c.id===conversationId))conversations.push({id:conversationId,title:message,createdMs:2,updatedMs:2,rootKnown:true});
   if(ambiguous)throw Error('response lost');
   return Response.json(serverPending);
  }
  if(key==='status'){
   assert.equal(body.requestId,serverPending.requestId);
   const r={...serverPending,status:'reply',reply:serverPending.conversationId==='legacy'?'A answer':'B answer',connected:true};
   serverReceipts.push(r);serverPending=null;return Response.json(r);
  }
  throw Error('unknown');
 };
 const a=makeUI(store,fetcher);
 // HUD click and physical monitor calling .open() both target same dialog.
 a.nodes['relay-open'].click();await flush();assert.deepEqual(a.counts(),[1,0]);assert.equal(persisted.selected,'legacy');
 a.ui.open();await flush();assert.deepEqual(a.counts(),[1,0]);
 a.nodes['relay-message'].value='same text';a.nodes['relay-form'].events.submit({preventDefault(){}});await flush();
 const originalId=serverPending.requestId;assert.equal(persisted.pending,originalId);
 assert.equal(calls.filter(r=>r.key==='send').length,1);
 // Draft while pending; selected B cannot send until A terminal.
 a.nodes['relay-new'].click();await flush();const cid=persisted.selected;assert.notEqual(cid,'legacy');
 assert.equal(calls.filter(r=>r.key==='send').length,1);assert.equal(a.nodes['relay-send'].disabled,true);
 await a.poll();assert.ok(!flatten(a.nodes['relay-history']).includes('A answer'));assert.equal(persisted.selected,cid);
 a.nodes['relay-message'].value='same text';ambiguous=true;a.nodes['relay-form'].events.submit({preventDefault(){}});await flush();
 const pending=serverPending.requestId;assert.equal(persisted.pending,pending);assert.equal(calls.filter(r=>r.key==='send').length,2);
 a.ui.close();
 // Reopen offline from saved browser data with no POST send.
 offline=true;const b=makeUI(store,fetcher);b.ui.open();await flush();
 assert.equal(persisted.selected,cid);assert.equal(persisted.pending,pending);assert.equal(calls.filter(r=>r.key==='send').length,2);
 assert.ok(flatten(b.nodes['relay-history']).includes('same text'));assert.ok(!flatten(b.nodes['relay-history']).includes('A answer'));
 b.ui.close();offline=false;
 const c=makeUI(store,fetcher);c.ui.open();await flush();await c.poll();
 assert.equal(persisted.pending,null);assert.ok(flatten(c.nodes['relay-history']).includes('B answer'));
 assert.equal(calls.filter(r=>r.key==='send').length,2);
 c.nodes['relay-conversations'].value='legacy';await c.nodes['relay-conversations'].events.change();
 assert.ok(flatten(c.nodes['relay-history']).includes('A answer'));assert.ok(!flatten(c.nodes['relay-history']).includes('B answer'));
 c.ui.close();
});
