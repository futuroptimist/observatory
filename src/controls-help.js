// A real modal keeps the game inert while Controls is open. The header is
// outside its scrolling body, so close always remains available.
export function setupControlsHelp({root=document,canOpen=()=>true,onOpen=()=>{},onClose=()=>{}}={}){
 const dialog=root.getElementById('help'),trigger=root.getElementById('help-button'),
       closeButton=root.getElementById('help-close'),body=root.getElementById('help-body');
 let outsideStart=false;
 function open(){
  if(dialog.open||!canOpen())return false;
  dialog.showModal();trigger.setAttribute('aria-expanded','true');body.scrollTop=0;
  outsideStart=false;onOpen();closeButton.focus({preventScroll:true});return true;
 }
 function close(){if(dialog.open)dialog.close();}
 function isBackdrop(event){
  const rect=dialog.getBoundingClientRect();
  return event.target===dialog&&(event.clientX<rect.left||event.clientX>rect.right||event.clientY<rect.top||event.clientY>rect.bottom);
 }
 trigger.addEventListener('click',open);
 closeButton.addEventListener('click',close);
 dialog.addEventListener('cancel',event=>{event.preventDefault();close();});
 // Closing on the completed click (not on pointerdown) means no click leaks
 // through to the canvas or other HUD buttons. An inside-to-outside drag
 // and the reverse do not dismiss. Native click covers mouse and touch.
 dialog.addEventListener('pointerdown',event=>{
  outsideStart=event.isPrimary!==false&&event.button===0&&isBackdrop(event);
 });
 dialog.addEventListener('pointercancel',()=>{outsideStart=false;});
 dialog.addEventListener('click',event=>{
  const dismiss=outsideStart&&isBackdrop(event);outsideStart=false;
  if(dismiss){event.preventDefault();event.stopPropagation();close();}
 });
 dialog.addEventListener('close',()=>{
  outsideStart=false;trigger.setAttribute('aria-expanded','false');
  onClose();trigger.focus({preventScroll:true});
 });
 return {open,close,isOpen:()=>dialog.open};
}
