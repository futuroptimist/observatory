// Shared actual station geometry dimensions and persistent cinematic preference.
export const TRAVEL_PREF='kepler.travel.cinematics.v1';
export const DOME_TOP=Object.freeze({observatory:5.45,habitat:4.65,commons:5.25,orchard:6.25,promenade:5.8,'science-gallery':6.45,engineering:4.3,greenhouse:4.48,fabrication:4.42,'resource-loop':4.56});
export function loadTravelPreference(getStorage){try{return getStorage()?.getItem(TRAVEL_PREF)!=='off'}catch{return true}}
export function saveTravelPreference(getStorage,enabled){try{getStorage()?.setItem(TRAVEL_PREF,enabled?'on':'off')}catch{/* optional preference */}}
export function hullSize(module){
 return module.bounds.kind==='circle'?[18.8,18.8]:[module.floor?.width??16,module.floor?.depth??14];
}
export function travelDecision(enabled,reduced){return enabled&&!reduced?'cinematic':'instant';}
