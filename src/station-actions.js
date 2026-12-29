// All station displays are fictional local simulations. No persistence,
// external data, networking, project operations or account controls.
export const SKY_TARGETS=Object.freeze([
 {name:'The teal ringed giant',note:'Three icy rings; signal strength 98%.',offset:0},
 {name:'The Crux of Kepler',note:'Four bright stars form a navigational diamond.',offset:1},
 {name:'An orbital sunrise',note:'Warm light skims the edge of a distant moon.',offset:2},
]);
export const initialConsole=()=>({target:0,review:0});
export function stationAction(state,station){
 if(station==='telescope')return {...state,target:(state.target+1)%SKY_TARGETS.length};
 if(station==='desk')return {...state,review:(state.review+1)%3};
 return state;
}
const states=[
 {title:'4 passed · 1 pending',note:'Waiting for the imaginary Windows runner.',checks:[1,1,1,1,0]},
 {title:'5 passed · 0 pending',note:'All simulated checks passed. Nice orbit!',checks:[1,1,1,1,1]},
 {title:'3 passed · 2 pending',note:'Two fictional checks are warming their caches.',checks:[1,1,1,0,0]},
];
export function consoleView(state,station){
 if(station==='telescope')return {...SKY_TARGETS[state.target],button:'Aim at next target',kind:'sky'};
 if(station==='desk')return {...states[state.review],button:'Run simulated checks',kind:'checks'};
 return null;
}


// F is a deliberate press/release toggle for the station information dialog
// only. Repeated events are consumed while it is open; no F forwarding to
// communications or changelog dialogs, browser Find, or IME composition.
export function stationDismissKey(event,visitOpen){
 if(!visitOpen||event.code!=='KeyF'||event.defaultPrevented||event.isComposing||event.altKey||event.ctrlKey||event.metaKey)return 'ignore';
 return event.repeat?'consume':'close';
}
