// Standalone exterior inspection/geometry fixture uses the same live factory.
// Gameplay travel composes into the actual station scene (passenger-travel.js).
import * as T from 'three';
import {makeStationExterior} from './station-exterior.js';
import {travelSample} from './travel-cinematics.js';
export function makeTravelScene(route){
 const scene=new T.Scene(),camera=new T.PerspectiveCamera(50,1,.08,1250);
 const exterior=makeStationExterior({highlightRoute:route,includeCounterweight:true,includeTether:true});
 scene.add(exterior.group);scene.add(new T.HemisphereLight(0xc6e5fb,0x233b52,1.8));
 const sun=new T.DirectionalLight(0xffedcf,2.4);sun.position.set(-30,70,46);scene.add(sun);
 function sample(elapsed,aspect){const s=travelSample(route,elapsed,aspect);camera.aspect=aspect;camera.fov=s.fov;camera.position.set(...s.position);camera.lookAt(...s.aim);camera.updateProjectionMatrix();return s;}
 return {scene,camera,sample,dispose:()=>exterior.dispose()};
}
