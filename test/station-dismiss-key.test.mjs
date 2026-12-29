import test from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import {stationDismissKey} from '../src/station-actions.js';
const press=(fields={})=>({code:'KeyF',repeat:false,...fields});
test('F dismisses only an open station information dialog on a fresh press; held F is consumed',()=>{
 assert.equal(stationDismissKey(press(),true),'close');
 assert.equal(stationDismissKey(press({repeat:true}),true),'consume');
 assert.equal(stationDismissKey(press(),false),'ignore');
 assert.equal(stationDismissKey(press({repeat:true}),false),'ignore');
 // Chat, changelog and all non-station dialogs pass visitOpen=false.
 for(const dialog of ['chat','changelog'])assert.equal(stationDismissKey(press(),false),'ignore',dialog);
 for(const code of ['Space','Enter','Escape','KeyL'])assert.equal(stationDismissKey(press({code}),true),'ignore');
 for(const flag of ['ctrlKey','metaKey','altKey','isComposing','defaultPrevented'])assert.equal(stationDismissKey(press({[flag]:true}),true),'ignore');
});
test('the real handler checks station dialog before generic dialog guard and leaves native button and repeat behavior intact',()=>{
 const app=fs.readFileSync(new URL('../src/app.js',import.meta.url),'utf8');
 const body=app.match(/window.addEventListener\('keydown',e=>\{([\s\S]*?)\n\}\);/)?.[1];
 assert.ok(body.indexOf("stationDismissKey(e,$('visit-dialog').open)")<body.indexOf('shouldIgnoreKey(e)'));
 assert.match(body,/if\(dismiss!=='ignore'\)\{\s*e.preventDefault\(\);\s*if\(dismiss==='close'\)\{setMode\('keyboard'\);closeVisit\(\);\}\s*return;/);
 assert.match(body,/if\(e.code==='KeyF'&&!e.repeat\).*visit\(\)/);
 assert.match(body,/if\(e.code==='Space'&&!e.repeat\)requestJump\(\)/);
 assert.match(app,/\$\('close-dialog'\).addEventListener\('click',closeVisit\)/);
 assert.match(app,/\$\('visit-dialog'\).addEventListener\('close',\(\)=>\{\s*dialog=false;dialogStation=null;clearInputs\(\);lastPrompt=null;updatePrompt\(\);canvas.focus/);
 const html=fs.readFileSync(new URL('../src/index.html',import.meta.url),'utf8');
 assert.match(html,/<button id="close-dialog" type="button" aria-keyshortcuts="F">Keep exploring<\/button>/);
 assert.match(html,/Press <kbd>F<\/kbd> or <kbd>Esc<\/kbd> to close/);
});
