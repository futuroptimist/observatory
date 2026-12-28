import * as T from 'three';
import {BOARD_SNAPSHOT} from './board-tv-data.js';
import {BOARD_TV_LOCATION,BOARD_TV_RECESS,boardTVPose} from './board-tv-state.js';
export const PAGE_SIZE=3,STALE_MS=2*60*60*1000;
export function validateBoardSnapshot(snapshot){
 if(snapshot?.schema!==1||snapshot.mode!=='synthetic-demo'||snapshot.status!=='In progress'||!Number.isSafeInteger(snapshot.revision)||snapshot.revision<0||!Number.isFinite(Date.parse(snapshot.verifiedAt))||!Array.isArray(snapshot.cards)||snapshot.cards.length>40)throw Error('Invalid board projection');
 const seen=new Set();
 for(const card of snapshot.cards){
  if(Object.keys(card).sort().join(',')!=='id,next,priority,title'||!/^EXAMPLE-\d{3}$/.test(card.id)||seen.has(card.id)||!/^P[0-4]$/.test(card.priority)||typeof card.title!=='string'||!card.title.trim()||card.title.length>180||typeof card.next!=='string'||!card.next.trim()||card.next.length>180)throw Error('Invalid board card projection');
  seen.add(card.id);
 }
 return snapshot;
}
export function boardView(snapshot,page=0,now=Date.now()){
 const s=validateBoardSnapshot(snapshot),pages=Math.max(1,Math.ceil(s.cards.length/PAGE_SIZE));page=Math.max(0,Math.min(pages-1,Math.floor(page)||0));
 const age=now-Date.parse(s.verifiedAt),stale=age<0||age>=STALE_MS;
 return {synthetic:true,cards:s.cards.slice(page*PAGE_SIZE,(page+1)*PAGE_SIZE),page,pages,total:s.cards.length,stale,verifiedAt:s.verifiedAt,revision:s.revision};
}
export function safeBoardView(snapshot,page=0,now=Date.now()){try{return boardView(snapshot,page,now)}catch{return {cards:[],page:0,pages:1,total:0,stale:true,unavailable:true,verifiedAt:null,revision:null}}}
export const boardLink=()=>null; // Public sample rows never link to a real board.
function wrap(ctx,text,width,limit=2){
 const out=[];let line='';
 for(const word of text.split(/\s+/)){const next=line?line+' '+word:word;if(ctx.measureText(next).width>width&&line){out.push(line);line=word;}else line=next;}
 if(line)out.push(line);if(out.length>limit){out.length=limit;let last=out[limit-1];while(last&&ctx.measureText(last+'…').width>width)last=last.slice(0,-1);out[limit-1]=last+'…';}return out;
}
function drawBoard(ctx,view,on){
 ctx.fillStyle='#071521';ctx.fillRect(0,0,1280,720);
 if(!on)return;
 ctx.fillStyle='#102c3d';ctx.fillRect(0,0,1280,140);ctx.fillStyle='#61ead0';ctx.fillRect(0,134,1280,3);
 ctx.fillStyle='#eafcff';ctx.font='bold 46px system-ui';ctx.fillText('SAMPLE TASKS',36,60);
 ctx.font='24px system-ui';ctx.fillStyle='#abdbdd';ctx.fillText(view.total+' active cards · '+(view.page+1)+'/'+view.pages,37,100);
 ctx.textAlign='right';ctx.fillStyle=view.stale?'#ffd18c':'#84e6c5';ctx.font='bold 27px system-ui';ctx.fillText(view.unavailable?'BOARD UNAVAILABLE':'FICTIONAL DEMO DATA',1240,60);ctx.textAlign='left';
 for(let i=0;i<view.cards.length;i++){
  const c=view.cards[i],y=144+i*144;ctx.fillStyle='#112b3a';ctx.fillRect(30,y+5,1220,134);
  ctx.fillStyle=c.priority==='P0'||c.priority==='P1'?'#ffc18a':'#91e9d4';ctx.font='bold 26px monospace';ctx.fillText(c.priority+'  '+c.id,48,y+32);
  ctx.font='bold 31px system-ui';ctx.fillStyle='#f1fcff';const title=wrap(ctx,c.title,1160,2);for(let j=0;j<title.length;j++)ctx.fillText(title[j],48,y+65+j*32,1158);
  ctx.font='25px system-ui';ctx.fillStyle='#a7d3dd';ctx.fillText('NEXT · '+c.next,48,y+125,1155);
 }
 if(!view.cards.length){ctx.fillStyle='#c9eaef';ctx.font='bold 31px system-ui';ctx.fillText(view.unavailable?'Sample board unavailable':'No sample tasks',35,225);}
 ctx.fillStyle='#102c3d';ctx.fillRect(0,580,1280,140);ctx.fillStyle='#bce5ed';ctx.font='23px monospace';ctx.fillText(view.unavailable?'NO VERIFIED SNAPSHOT':'SAMPLE ONLY · NOT A LIVE BOARD',34,630);
 ctx.fillStyle='#91e9d4';ctx.textAlign='right';ctx.fillText('APPROACH · F TO READ',1240,686);ctx.textAlign='left';
}
export function makeBoardTV(panelModel){
 const root=new T.Group();root.name='Promenade five-hinge project board';root.position.set(BOARD_TV_LOCATION.x,0,BOARD_TV_LOCATION.z);
 const metal=new T.MeshStandardMaterial({color:0x496474,metalness:.75,roughness:.42}),dark=new T.MeshStandardMaterial({color:0x102837,metalness:.52,roughness:.6});
 const box=(parent,w,h,d,x,y,z,material,name)=>{const m=new T.Mesh(new T.BoxGeometry(w,h,d),material);m.name=name;m.position.set(x,y,z);parent.add(m);return m;};
 const recess=BOARD_TV_RECESS,depth=recess.back-recess.front,center=(recess.front+recess.back)/2;
 // Actual pocket is cut from the Promenade mesh. Its cavity and rigid covers
 // have finite thickness; both covers pivot downward into the cavity.
 box(root,recess.width,.025,depth,0,recess.bottom-.0125,center,dark,'Recess bottom');
 const wallHeight=-recess.bottom-.035,wy=recess.bottom+wallHeight/2;
 for(const side of [-1,1])box(root,.020,wallHeight,depth,side*(recess.width/2+.010),wy,center,dark,'Recess side wall');
 for(const z of [recess.front-.035,recess.back+.035])box(root,recess.width-.04,wallHeight,.020,0,wy,z,dark,'Recess end wall');
 const covers=[new T.Group(),new T.Group()];covers[0].position.set(0,-recess.coverThickness/2,recess.front);covers[1].position.set(0,-recess.coverThickness/2,recess.back);root.add(...covers);box(covers[0],5.34,recess.coverThickness,.445,0,0,.2225,metal,'Fore flush cover');box(covers[1],5.34,recess.coverThickness,.445,0,0,-.2225,metal,'Aft flush cover');
 const lift=new T.Group();lift.name='Vertical lift carriage';root.add(lift);
 // Rigid telescoping metal posts slide from below the deck, supporting the
 // carriage at every raised pose (never a levitating screen or scaled panel).
 for(const x of [-1.73,1.73])box(lift,.17,.59,.17,x,-.365,0,metal,'Telescoping lift column');
 box(lift,4.7,.07,.13,0,-.035,0,dark,'Lift carriage crossbar');
 const canvas=document.createElement('canvas');canvas.width=1280;canvas.height=720;const ctx=canvas.getContext('2d');
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;texture.anisotropy=4;
 let parent=lift;const joints=[];
 for(let i=0;i<5;i++){
  const hinge=new T.Group();hinge.name='Screen hinge '+(i+1);
  // Alternating actual piano-hinge axes sit outside opposite chassis faces.
  // This is real accordion geometry: open segments share the same screen
  // plane, but adjacent bezels cannot intersect when folding.
  const offset=(i%2?-1:1)*BOARD_TV_LOCATION.hingeOffset;
  if(i)hinge.position.y=BOARD_TV_LOCATION.panelHeight;hinge.position.z=i?2*offset:offset;
  parent.add(hinge);joints.push(hinge);parent=hinge;
  const panel=panelModel.clone(true);panel.position.z-=offset;hinge.add(panel);
  const surface=new T.PlaneGeometry(5.02,.490);const uv=surface.attributes.uv;
  // All five panels share one complete canvas. The bottom panel displays the bottom slice.
  for(let j=0;j<uv.count;j++)uv.setY(j,(uv.getY(j)+i)/5);uv.needsUpdate=true;
  const screen=new T.Mesh(surface,new T.MeshBasicMaterial({map:texture,toneMapped:false}));screen.name='Live projected board slice';screen.position.set(0,.268,.030-offset);hinge.add(screen);
  for(const x of [-2.53,2.53]){const pin=new T.Mesh(new T.CylinderGeometry(.049,.049,.15,12),dark);pin.rotation.z=Math.PI/2;pin.position.set(x,0,0);hinge.add(pin);}
 }
 let last='',page=0,phase=0;
 function paint(now){const view=safeBoardView(BOARD_SNAPSHOT,page,now),on=boardTVPose(phase).screenOn,key=[view.page,view.stale,on].join('|');if(key!==last){drawBoard(ctx,view,on);texture.needsUpdate=true;last=key;}}
 function update(value,now=Date.now()){
  phase=value;const p=boardTVPose(phase);covers[0].rotation.x=Math.PI*.5*p.cover;covers[1].rotation.x=-Math.PI*.5*p.cover;lift.position.y=p.baseY;
  joints.forEach((h,i)=>h.rotation.x=p.angles[i]);paint(now);
 }
 update(0);
 return {root,update,setPage(i){page=i;paint(Date.now());}};
}
export function setupBoardTVUI({onOpen=()=>{},onClose=()=>{},onPage=()=>{},root=document,snapshot=BOARD_SNAPSHOT,now=()=>Date.now()}={}){
 const $=id=>root.getElementById(id),dialog=$('board-tv-dialog'),list=$('board-tv-cards');let page=0;
 function render(){
  const v=safeBoardView(snapshot,page,now());page=v.page;const fresh=$('board-tv-fresh');fresh.textContent=v.unavailable?'Sample board unavailable':'Fictional demo tasks · '+v.total+' sample rows · not a live board';
  fresh.classList.toggle('stale',v.stale);list.replaceChildren();
  for(const c of v.cards){const a=root.createElement('article');a.className='board-tv-card';
   const k=root.createElement('span');k.className='board-tv-priority';k.textContent=c.priority+' · '+c.id;
   const h=root.createElement('strong');h.textContent=c.title;const n=root.createElement('span');n.textContent='Next: '+c.next;a.append(k,h,n);list.append(a);}
  if(!v.cards.length){const p=root.createElement('p');p.textContent=v.unavailable?'Sample board unavailable.':'No fictional sample tasks.';list.append(p);}
  $('board-tv-page').textContent='Page '+(page+1)+' of '+v.pages;$('board-tv-prev').disabled=page===0;$('board-tv-next').disabled=page+1>=v.pages;onPage(page);
 }
 $('board-tv-prev').addEventListener('click',()=>{page--;render();});$('board-tv-next').addEventListener('click',()=>{page++;render();});
 $('board-tv-close').addEventListener('click',()=>dialog.close());dialog.addEventListener('close',onClose);
 return {open(){if(dialog.open)return;onOpen();render();dialog.showModal();$('board-tv-close').focus({preventScroll:true});},close(){if(dialog.open)dialog.close();}};
}
