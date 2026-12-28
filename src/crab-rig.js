import * as THREE from 'three';
// Editable Blender meshes are exported as named rigid parts. Reparent them at
// their real Blender-authored joint coordinates, preserving world transforms.
export function makeCrabRig(root){
  const part=name=>{const o=root.getObjectByName(name);if(!o)throw Error('Missing crab rig part '+name);return o;};
  const pivot=(parent,name,x,y,z)=>{const g=new THREE.Group();g.name=name;g.position.set(x,y,z);parent.add(g);return g;};
  const join=(parent,names)=>{for(const n of names)parent.attach(part(n));};
  const body=pivot(root,'Animated body',0,0,0);
  join(body,['Crab_shell','Crab_belly','Crab_face','Kepler_badge']);
  const legs=[],arms=[],eyes=[];
  for(const [sign,side] of [[-1,'L'],[1,'R']]){
    join(body,['Crab_stalk_'+side]);
    const eye=pivot(body,'Blink '+side,.26*sign,.88,-.31);
    join(eye,['Crab_eye_'+side,'Crab_pupil_'+side]);eyes.push(eye);
    for(let i=0;i<3;i++){
      const y=.10-i*.23;
      const hip=pivot(root,'Hip '+side+i,.52*sign,.35,-y);
      join(hip,['Crab_leg_'+side+'_'+i+'_upper']);
      const knee=pivot(hip,'Knee '+side+i,sign*(.34+.025*i),-.14,.03);
      join(knee,['Crab_leg_'+side+'_'+i+'_lower','Crab_foot_'+side+'_'+i]);
      legs.push({hip,knee});
    }
    const arm=pivot(body,'Arm '+side,.49*sign,.42,-.22);
    join(arm,['Crab_arm_'+side,'Crab_claw_'+side]);
    const fingers=[-1,1].map(f=>{
      const finger=pivot(arm,'Pincer '+side+f,(1.03-.49)*sign+f*.10,.08,-.42);
      join(finger,['Crab_claw'+(f<0?'-10':'+10')+'_'+side]);return finger;
    });
    arms.push({arm,fingers});
  }
  return {apply(p){
    body.position.y=p.bodyHeight;body.rotation.z=p.bodyRoll;body.rotation.x=p.bodyPitch;
    for(let i=0;i<legs.length;i++){const l=legs[i],q=p.legs[i];l.hip.rotation.y=q.hipYaw;l.hip.rotation.z=q.hipRoll;l.knee.rotation.z=q.kneeRoll;}
    for(let i=0;i<arms.length;i++){const a=arms[i],q=p.arms[i];a.arm.rotation.y=q.yaw;a.arm.rotation.z=q.roll;
      a.fingers[0].rotation.y=-q.pinch;a.fingers[1].rotation.y=q.pinch;}
    for(const eye of eyes)eye.scale.y=p.blink;
  }};
}
