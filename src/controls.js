/** Shared deterministic input and movement math. No browser globals. */
export const DEAD_ZONE = 0.17;
export const ROOM_RADIUS = 8.7;
export const SPAWN = Object.freeze({x: 0,z: 4.7});
// Physical monitors and their interaction pads share a single layout record.
// The screen faces +Z; its standing pad is beyond the cabinet collision.
export const OBS_MONITORS=Object.freeze([
 Object.freeze({id:'changelog-monitor',title:'Changelog monitor',x:-3.55,z:-4.0,hx:1.02,hz:.42,approachZ:-2.74,reach:1.65,icon:'▤',tag:'OBSERVATION 04',webview:'changelog',body:'Browse the station’s actual release history.'}),
 Object.freeze({id:'chat-monitor',title:'Communications monitor',x:3.55,z:-3.55,hx:1.02,hz:.42,approachZ:-2.29,reach:1.65,icon:'◉',tag:'OBSERVATION 05',webview:'chat',body:'Open the private Kepler chat console.'})
]);
export const OBSTACLES = Object.freeze([
  // Bounds are expressed in glTF / Three coordinates. Allow walking around props.
  {kind:'circle',x:-.65,z:-5.55,r:1.7},
  {kind:'box',x:2.2,z:-5.25,hx:.75,hz:.49},
  {kind:'box',x:5.8,z:-1,hx:1.6,hz:.88},
  {kind:'circle',x:5.8,z:.7,r:.46},
  {kind:'box',x:-5.8,z:-1.98,hx:1.43,hz:.6},
  {kind:'circle',x:-5.7,z:-.15,r:.67},
  {kind:'circle',x:-3.9,z:3.2,r:.78},
  {kind:'circle',x:-7.8,z:-4.1,r:.4},
  {kind:'circle',x:7.1,z:-4.6,r:.4},
  {kind:'circle',x:-6.2,z:2.8,r:.4},
  {kind:'circle',x:6.7,z:2.7,r:.4},
  {kind:'box',x:4.85,z:-6.3,hx:1.15,hz:.7},
  ...OBS_MONITORS.map(({x,z,hx,hz})=>({kind:'box',x,z,hx,hz})),
]);
export const STATIONS = Object.freeze([
  {id:'telescope',title:'The telescope',x:-.65,z:-3.65,reach:2.25,
    icon:'✦',tag:'OBSERVATION 01',body:'A little eye on a very big universe. The telescope is tuned for the quiet stars beyond the observatory windows. Nothing urgent up there, just perspective.'},
  {id:'desk',title:'Nightshift desk',x:4.85,z:1.18,reach:2.15,
    icon:'▧',tag:'OBSERVATION 02',body:'A tiny workspace for imaginary missions. Four fictional checks are green, one is amber, and the Kanban notes are deliberately blank of real project data. Green-ish is a mood.'},
  {id:'tycho',title:'Tycho and the lounge',x:-3.9,z:3.2,reach:2.2,
    icon:'◉',tag:'OBSERVATION 03',body:'Your small astronomical rover is on docking duty. Take a moment by the warm lamp, admire the succulent crew, and remember: even an orbital teammate needs breaks.'},
  ...OBS_MONITORS.map(({id,title,x,approachZ,reach,icon,tag,webview,body})=>({id,title,x,z:approachZ,reach,icon,tag,webview,body}))
]);
export const clamp = (v,min,max) => Math.min(max,Math.max(min,v));
export function normalized(x=0,y=0){
  x=Number.isFinite(x)?x:0; y=Number.isFinite(y)?y:0;
  const mag=Math.hypot(x,y);
  return mag>1?{x:x/mag,y:y/mag}:{x,y};
}
export function stick(x,y,dead=DEAD_ZONE){
  const v=normalized(x,y), length=Math.hypot(v.x,v.y);
  if(length<=dead)return {x:0,y:0};
  const m=(length-dead)/(1-dead)/length;
  return {x:v.x*m,y:v.y*m};
}
export const meaningful = v => Math.hypot(v.x,v.y)>.025;
export function readGamepad(p){
  if(!p?.connected)return {move:{x:0,y:0},look:{x:0,y:0},act:false,reset:false,connected:false};
  const a=p.axes??[],b=p.buttons??[];
  const pressed=i=>Boolean(b[i]?.pressed||b[i]?.value>.6);
  return {move:stick(a[0]??0,-(a[1]??0)),look:stick(a[2]??0,a[3]??0),act:pressed(0),reset:pressed(1),connected:true};
}
export function edgePressed(current,previous){return Boolean(current&&!previous);}
export function keyboardMove(keys){
  return normalized(
     +keys.has('KeyD') - +keys.has('KeyA'),
    +keys.has('KeyW') - +keys.has('KeyS'));
}
// Keep movement and camera intents independent; duplicate aliases never double rate.
// Orbit yaws toward the named direction; skylight pan retains the actual
// optical coordinates and its established Q/E mapping.
export function keyboardLook(keys,skylight=false){
  const left=keys.has('ArrowLeft')||keys.has('KeyQ'),right=keys.has('ArrowRight')||keys.has('KeyE');
  return {x:(+left-+right)*(skylight?-1:1),
    y:+(keys.has('ArrowUp')||keys.has('PageUp'))-+(keys.has('ArrowDown')||keys.has('PageDown'))};
}
export function gameKeyAllowed(e,dialog=false){
  return !dialog&&!e.metaKey&&!e.ctrlKey&&!e.altKey&&!e.isComposing&&!e.target?.closest?.('button,input,textarea,select,[contenteditable]:not([contenteditable="false"])');
}
export function chooseMove(keyboard,touch,pad){
  // Immediate discrete/touch control wins over an idle or drifting controller.
  if(meaningful(keyboard))return {source:'keyboard',...keyboard};
  if(meaningful(touch))return {source:'touch',...touch};
  if(meaningful(pad))return {source:'gamepad',...pad};
  return {source:null,x:0,y:0};
}
export function worldMove(move,yaw){
  const s=Math.sin(yaw),c=Math.cos(yaw);
  return {x:move.x*c+move.y*s,z:move.x*s-move.y*c};
}
export function legal(x,z,radius=.50,obstacles=OBSTACLES){
  if(Math.hypot(x,z)>ROOM_RADIUS)return false;
  for(const ob of obstacles){
    if(ob.kind==='circle'&&Math.hypot(x-ob.x,z-ob.z)<radius+ob.r)return false;
    if(ob.kind==='box'){
      const dx=Math.max(Math.abs(x-ob.x)-ob.hx,0), dz=Math.max(Math.abs(z-ob.z)-ob.hz,0);
      if(Math.hypot(dx,dz)<radius)return false;
    }
  }
  return true;
}
export function stepPosition(pos,delta,dt,speed=3.5){
  // Substep prevents tunneling on large frame gaps; independent axes allow sliding.
  const frame=clamp(dt,0,.075);
  let x=pos.x,z=pos.z;
  const dx=delta.x*frame*speed,dz=delta.z*frame*speed;
  const count=Math.max(1,Math.ceil(Math.hypot(dx,dz)/.12));
  for(let i=0;i<count;i++){
    if(legal(x+dx/count,z))x+=dx/count;
    if(legal(x,z+dz/count))z+=dz/count;
  }
  return {x,z};
}
export function nearestStation(pos,stations=STATIONS){
  return stations.map(s=>({station:s,d:Math.hypot(pos.x-s.x,pos.z-s.z)}))
    .filter(v=>v.d<=v.station.reach).sort((a,b)=>a.d-b.d)[0]?.station??null;
}
export function chooseGamepad(pads,current){
  const available=Array.from(pads??[]).filter(p=>p&&p.connected);
  return available.find(p=>p.index===current)||available.find(p=>p.mapping==='standard')||available[0]||null;
}
export function nextCamera(yaw,pitch,dx,dy){
  // Keep angles stable even over many rotations.
  return {yaw:Math.atan2(Math.sin(yaw+dx),Math.cos(yaw+dx)),pitch:clamp(pitch+dy,.32,1.05)};
}
export const MIN_ZOOM=6.3, MAX_ZOOM=15.5;
export function shiftZoomDirection(event){
 if(!event?.shiftKey||event.ctrlKey||event.metaKey||event.altKey||event.isComposing)return 0;
 if(['Equal','NumpadAdd'].includes(event.code))return -1;
 if(['Minus','NumpadSubtract'].includes(event.code))return 1;
 return 0;
}
// Wheel and discrete keyboard steps share their exact direction and bounds.
export function zoomStep(value,direction,min=MIN_ZOOM,max=MAX_ZOOM,ratio=0){
 if(!Number.isFinite(value)||!Number.isFinite(direction)||direction===0)return value;
 const step=Math.sign(direction);return clamp(ratio?value*Math.pow(ratio,step):value+step*.7,min,max);
}
export function pinchZoom(zoom,previous,next,min=MIN_ZOOM,max=MAX_ZOOM){
  if(!Number.isFinite(previous)||!Number.isFinite(next)||previous<8||next<8)return zoom;
  return clamp(zoom*previous/next,min,max);
}
// Canvas-only pointer tracking: joystick pointers never enter this state.
export function makeTouchLook(){
  const points=new Map();
  return {
    add(id,x,y){if(points.size<2&&!points.has(id))points.set(id,{x,y});},
    remove(id){points.delete(id);},clear(){points.clear();},
    move(id,x,y,zoom,min=MIN_ZOOM,max=MAX_ZOOM){
      if(!points.has(id))return {dx:0,dy:0,zoom};
      const old=points.get(id);
      const other=[...points].find(([i])=>i!==id)?.[1];
      points.set(id,{x,y});
      if(other)return {dx:0,dy:0,zoom:pinchZoom(zoom,Math.hypot(old.x-other.x,old.y-other.y),Math.hypot(x-other.x,y-other.y),min,max)};
      return {dx:x-old.x,dy:y-old.y,zoom};
    },
    get size(){return points.size;}
  };
}
const TOUCH_Y_KEY='kepler.observatory.invertTouchY';
export function loadTouchY(getStorage){
  try{return getStorage().getItem(TOUCH_Y_KEY)==='true';}catch{return false;}
}
export function saveTouchY(getStorage,value){
  try{getStorage().setItem(TOUCH_Y_KEY,String(Boolean(value)));return true;}catch{return false;}
}
export function touchPitchDelta(dy,invert){return (invert?1:-1)*dy*.0037;}

// Camera-look preferences are shared by every control surface. A separately
// saved touch-Y choice from v2-v10 is migrated without changing its meaning.
const LOOK_KEY='kepler.observatory.lookAxes';
export const defaultLookPreferences=()=>({x:true,y:true});
export function loadLookPreferences(getStorage){
 const defaults=defaultLookPreferences();
 try{
  const storage=getStorage(),raw=storage.getItem(LOOK_KEY);
  if(raw!==null&&raw!==undefined){
   try{
    const value=JSON.parse(raw);
    if(typeof value?.x==='boolean'&&typeof value?.y==='boolean')return {x:value.x,y:value.y};
   }catch{/* Invalid preference: try the older touch-only key. */}
  }
  const previous=storage.getItem(TOUCH_Y_KEY);
  if(previous==='true'||previous==='false')defaults.y=previous==='true';
 }catch{/* Denied or unavailable storage: inverted defaults remain usable. */}
 return defaults;
}
export function saveLookPreferences(getStorage,prefs){
 try{getStorage().setItem(LOOK_KEY,JSON.stringify(prefs));return true;}catch{return false;}
}
export function cameraLookDelta(dx,dy,prefs){
 return {x:dx*(prefs.x?-1:1),y:dy*(prefs.y?-1:1)};
}
