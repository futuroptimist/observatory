import * as T from 'three';
import {OBS_MONITORS} from './controls.js';
import {CURRENT_VERSION} from './changelog.js';

function screenTexture(kind){
 const canvas=document.createElement('canvas');canvas.width=640;canvas.height=384;
 const ctx=canvas.getContext('2d');
 const chat=kind==='chat',accent=chat?'#62c9f3':'#78f0c9';
 ctx.fillStyle='#071b2c';ctx.fillRect(0,0,640,384);
 ctx.fillStyle='#173542';ctx.fillRect(0,0,640,54);
 ctx.fillStyle=accent;ctx.fillRect(0,52,640,3);
 ctx.font='bold 25px monospace';ctx.fillText(chat?'COMMUNICATIONS':'STATION CHANGELOG',24,35);
 ctx.fillStyle='#b4d2df';ctx.font='20px monospace';
 ctx.fillText(chat?'OFFLINE COMMUNICATIONS':'RELEASE ARCHIVE',24,90);
 if(chat){
  for(let i=0;i<3;i++){
   ctx.fillStyle=i===1?'#284a60':'#225449';
   ctx.fillRect(i===1?250:24,116+i*65,i===1?365:365,48);
   ctx.fillStyle='#bedce0';ctx.fillRect(i===1?269:43,129+i*65,205,7);
   ctx.fillStyle='#86b7bf';ctx.fillRect(i===1?269:43,143+i*65,130,6);
  }
 }else{
  for(let i=0;i<3;i++){
   ctx.fillStyle='#1c4750';ctx.fillRect(24,116+i*65,94,48);
   ctx.fillStyle=accent;ctx.font='bold 24px monospace';ctx.fillText('v'+(CURRENT_VERSION-i),43,146+i*65);
   ctx.fillStyle='#b7d6da';ctx.fillRect(140,127+i*65,310,8);ctx.fillRect(140,142+i*65,220,6);
  }
 }
 ctx.fillStyle='#102f3f';ctx.fillRect(0,328,640,56);
 ctx.fillStyle=accent;ctx.font='bold 22px monospace';ctx.fillText('APPROACH TO OPEN',24,362);
 const texture=new T.CanvasTexture(canvas);texture.colorSpace=T.SRGBColorSpace;return texture;
}
export function makeStationMonitors(){
 const group=new T.Group();group.name='Observatory webview monitors';
 const housing=new T.MeshStandardMaterial({name:'Monitor powdercoat',color:0x233d4c,roughness:.62,metalness:.58});
 const edge=new T.MeshStandardMaterial({name:'Brushed nickel',color:0x7998aa,roughness:.35,metalness:.8});
 const lamp=new T.MeshBasicMaterial({color:0x75eece});
 for(const m of OBS_MONITORS){
  const unit=new T.Group();unit.name=m.id;unit.position.set(m.x,0,m.z);
  function box(name,x,y,z,w,h,d,material){
   const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.name=name;mesh.position.set(x,y,z);mesh.castShadow=true;mesh.receiveShadow=true;unit.add(mesh);return mesh;
  }
  box('Foot plate',0,.060,0,1.80,.20,.80,housing); // keyed 40mm into the actual deck; same visible top
  box('Pedestal',0,.55,0,.36,.93,.37,edge);
  box('Monitor enclosure',0,1.31,0,2.04,1.20,.29,housing);
  box('Bezel',0,1.31,.154,1.92,1.08,.045,edge);
  const display=new T.Mesh(new T.PlaneGeometry(1.80,.96),new T.MeshBasicMaterial({map:screenTexture(m.webview),toneMapped:false}));
  display.name='Screen artwork';display.position.set(0,1.31,.18);unit.add(display);
  box('Steady indicator',.85,.79,.18,.07,.035,.025,lamp);
  group.add(unit);
 }
 return group;
}

// The HUD Chat button represents this tiny carried smartphone. It follows
// the existing articulated right arm; no new animation or collision body.
export function attachCrabPhone(avatar){
 const arm=avatar.getObjectByName('Arm R');if(!arm)throw Error('Missing crab phone mount');
 const phone=new T.Group();phone.name='Kepler smartphone';phone.position.set(.56,.245,-.37);phone.rotation.y=-.18;
 const caseMaterial=new T.MeshStandardMaterial({color:0x152b3a,roughness:.48,metalness:.3});
 const screen=new T.MeshBasicMaterial({color:0x79e9db,toneMapped:false});
 const detail=new T.MeshBasicMaterial({color:0x17495a,toneMapped:false});
 function piece(w,h,d,x,y,z,material){const mesh=new T.Mesh(new T.BoxGeometry(w,h,d),material);mesh.position.set(x,y,z);phone.add(mesh);}
 piece(.27,.045,.42,0,0,0,caseMaterial);
 piece(.235,.008,.36,0,.026,-.003,screen);
 piece(.17,.009,.06,-.025,.032,-.095,detail);
 piece(.135,.009,.06,.037,.032,.025,detail);
 piece(.16,.009,.02,-.012,.032,.129,detail);
 arm.add(phone);return phone;
}
