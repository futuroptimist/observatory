import {createRelayStore,emptyRelayState,newConversation,mergeConversation,mergeReceipt,mergeConfig,mergeHistory,receiptsFor,isTerminal} from './relay-store.js';
const descriptions={
 relay_not_configured:'Communications are disabled in this standalone demo.',
 unauthorized:'Communications unavailable.',
 relay_identity_not_verified:'Relay identity not verified.',
 not_in_channel:'Relay destination unavailable.',
 missing_scope:'mock transport rejected the configured app scope.',
 reply_read_unavailable:'mock transport reply reading is temporarily unavailable; check the local mock transport.',
 probe_required:'Run the connectivity test before opening chat.',
 one_request_already_pending:'A message is already waiting for Kepler.',
 already_connected:'Connectivity test already passed.',
 send_not_confirmed:'Send not confirmed. Check mock transport before trying another message.',
 conversation_root_uncertain:'The first message may have reached mock transport, but its thread was not confirmed. Check mock transport before starting another chat.',
 transport_rejected:'mock transport rejected the message.',
 relay_unavailable:'Relay temporarily unavailable.',
};
const messageFor=(r,fallback)=>descriptions[r?.error]||fallback;
const allowedThreadUrl=()=>false; // No external thread links in the standalone demo.
export function setupRelayUI({onOpen=()=>{},onClose=()=>{},fetcher=globalThis.fetch,storage=createRelayStore(),root=document,setPollTimer=setTimeout,clearPollTimer=clearTimeout}={}){
 const $=id=>root.getElementById(id),dialog=$('relay-dialog'),open=$('relay-open'),status=$('relay-status'),test=$('relay-test'),form=$('relay-form'),input=$('relay-message'),send=$('relay-send'),history=$('relay-history');
 const picker=$('relay-conversations'),newChat=$('relay-new'),threadLink=$('relay-thread-link'),storageNote=$('relay-storage-note');
 let state=emptyRelayState(),pollTimer=null,busy=false,configured=false,loaded=false,initialLoad;
 function statusText(value){status.textContent=value;}
 function cacheError(){storageNote.textContent='Local storage is unavailable; demo history is unavailable.';}
 async function persist(){try{await storage.save(state);}catch{cacheError();}}
 async function load(){
  if(!initialLoad)initialLoad=(async()=>{
   try{state=await storage.load();}catch{cacheError();}
   loaded=true;render();syncButtons();
  })();
  await initialLoad;
 }
 function append(role,text,labelText){
  const el=root.createElement('div');el.className='relay-message '+role;const label=root.createElement('strong');label.textContent=labelText||(role==='user'?'You':'Kepler');const p=root.createElement('p');p.textContent=text;el.append(label,p);history.append(el);
 }
 function selected(){return state.conversations.find(c=>c.id===state.selected);}
 function render(){
  picker.replaceChildren();
  const sorted=[...state.conversations].sort((a,b)=>b.updatedMs-a.updatedMs);
  for(const c of sorted){const option=root.createElement('option');option.value=c.id;option.textContent=c.title||'Conversation';picker.append(option);}
  if(state.selected)picker.value=state.selected;
  const c=selected();threadLink.hidden=!allowedThreadUrl(c?.threadUrl);
  if(!threadLink.hidden)threadLink.href=c.threadUrl;else threadLink.removeAttribute('href');
  history.replaceChildren();
  for(const receipt of receiptsFor(state,state.selected)){
   if(receipt.message)append('user',receipt.message);
   else append('user','Original message text is unavailable in the demo.','Earlier message');
   if(receipt.reply)append('kepler',receipt.reply);
   else if(isTerminal(receipt.status))append('notice',receipt.status==='timeout'?'No verified reply yet. Check mock transport before sending again.':'Send was not confirmed. Check mock transport before trying again.','Receipt');
   else append('notice','Waiting for a verified response…','Receipt');
  }
  if(!history.children.length){
   const empty=root.createElement('p');empty.className='relay-empty';empty.textContent=c?.id==='legacy'?'Continue the local mock conversation.':'Communications are disabled in the standalone demo.';history.append(empty);
  }
  history.scrollTop=history.scrollHeight;
 }
 function syncButtons(){
  const pending=!!state.pending;
  test.hidden=state.connected;test.disabled=!loaded||busy||pending||!configured;
  picker.disabled=!loaded||!state.conversations.length;newChat.disabled=!loaded||!state.connected;
  form.hidden=!state.connected;send.disabled=!loaded||busy||pending||!configured||!state.selected;input.disabled=send.disabled;
 }
 async function api(path,body){
  const o={method:body?'POST':'GET',credentials:'same-origin',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(20000)};
  if(body){o.headers={'Content-Type':'application/json'};o.body=JSON.stringify(body);}
  try{const r=await fetcher('/api/relay/'+path,o);return await r.json();}catch{return {error:'relay_unavailable'};}
 }
 function stopPoll(){if(pollTimer!==null)clearPollTimer(pollTimer);pollTimer=null;}
 function schedule(ms=8000){stopPoll();if(dialog.open&&state.pending)pollTimer=setPollTimer(()=>void poll(),Math.min(120000,Math.max(1000,ms)));}
 async function readSelected(){
  const c=selected();if(!c||c.draft||!configured)return;
  const data=await api('history',{conversationId:c.id});
  mergeHistory(state,data);await persist();render();syncButtons();
 }
 async function refresh(){
  await load();
  busy=true;syncButtons();const data=await api('config');busy=false;
  configured=data.configured===true;mergeConfig(state,data);await persist();render();
  if(data.error)statusText(messageFor(data,'Relay unavailable. Saved conversations remain readable.'));
  else if(state.pending){statusText('Waiting for a verified reply from Kepler…');schedule(1000);}
  else statusText(state.connected?'Connected to the demo transport.':'Ready to test the local mocked transport.');
  syncButtons();await readSelected();
 }
 async function poll(){
  if(!state.pending||!dialog.open)return;
  if(busy){schedule(1000);return;}
  busy=true;const id=state.pending,old=state.receipts.find(r=>r.requestId===id);syncButtons();
  const r=await api('status',{requestId:id});busy=false;
  if(r.requestId===id&&r.status){
   mergeReceipt(state,r);
   if(r.status==='verified'||r.status==='reply'){
    state.connected=r.connected===true||state.connected;statusText('Connected to the demo transport.');
    await persist();render();syncButtons();await refresh();return;
   }
   if(isTerminal(r.status))statusText(r.status==='timeout'?'No verified Kepler reply yet. Check the local mock transport.':messageFor(r,'Send was not confirmed. Check mock transport before trying again.'));
   else {statusText(messageFor(r,'Waiting for a verified reply from Kepler…'));schedule(r.retryMs||8000);}
  }else if(r.error==='not_found'){
   if(old)mergeReceipt(state,{...old,status:'not_found'});if(state.pending===id)state.pending=null;
   statusText('Receipt unavailable. Check mock transport before trying again; no automatic resend.');
  }else{statusText(messageFor(r,'Waiting for mock transport…'));schedule(r.retryMs||8000);}
  await persist();render();syncButtons();
 }
 async function submit(kind,message){
  if(busy||state.pending||!configured||(kind==='chat'&&(!state.connected||!selected())))return;
  const id=crypto.randomUUID(),cid=kind==='chat'?state.selected:null,stamp=Date.now();
  busy=true;state.pending=id;
  const local={requestId:id,kind,conversationId:cid,createdMs:stamp,status:'submitting',...(kind==='chat'?{message}:{})};
  mergeReceipt(state,local);
  if(kind==='chat'){const c=selected();if(c?.draft)mergeConversation(state,{...c,title:message.replace(/\s+/gu,' ').slice(0,64),updatedMs:stamp});input.value='';}
  syncButtons();render();statusText('Sending to the local mock transport…');
  // Persist the exact id before the external request; reload only polls it.
  await persist();
  const result=await api('send',{requestId:id,kind,...(kind==='chat'?{message,conversationId:cid}:{})});busy=false;
  if(result.requestId===id&&result.status){
   mergeReceipt(state,result);
   if(result.status==='sent'||result.status==='reserved'){statusText('Sent. Waiting for a verified reply from Kepler…');schedule(result.retryMs||8000);}
   else if(isTerminal(result.status)){statusText(messageFor(result,'Send not confirmed. Check mock transport before trying again.'));}
  }else if(result.error==='relay_unavailable'){
   // Ambiguous network failure: keep persisted ID and recover via status.
   statusText('Send not confirmed; checking the receipt without resending.');schedule(1000);
  }else {
   mergeReceipt(state,{...local,status:'failed'});statusText(messageFor(result,'Send not confirmed. Check mock transport before trying again.'));
   if(result.error==='already_connected'||result.error==='one_request_already_pending')void refresh();
  }
  await persist();render();syncButtons();
 }
 picker.addEventListener('change',async()=>{state.selected=picker.value;await persist();render();syncButtons();await readSelected();});
 newChat.addEventListener('click',async()=>{newConversation(state,crypto.randomUUID(),Date.now());await persist();render();syncButtons();if(!send.disabled)input.focus();});
 open.addEventListener('click',()=>{if(dialog.open)return;onOpen();dialog.showModal();void refresh();});
 $('relay-close').addEventListener('click',()=>dialog.close());
 dialog.addEventListener('close',()=>{stopPoll();onClose();});
 test.addEventListener('click',()=>void submit('probe'));
 form.addEventListener('submit',e=>{e.preventDefault();const msg=input.value.trim();if(msg)void submit('chat',msg);});
 syncButtons();
 return {open:()=>open.click(),close:()=>dialog.open&&dialog.close()};
}
