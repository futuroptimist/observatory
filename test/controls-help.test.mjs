import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {setupControlsHelp} from '../src/controls-help.js';
class Fixture{
 constructor(){this.attrs={};this.listeners={};this.open=false;this.scrollTop=100;this.focused=false;}
 addEventListener(name,fn){this.listeners[name]=fn;}
 setAttribute(k,v){this.attrs[k]=v;}
 focus(){this.focused=true;}
 showModal(){this.open=true;}
 close(){this.open=false;this.fire('close');}
 getBoundingClientRect(){return {left:20,right:220,top:30,bottom:330};}
 fire(name,event={}){const ev={target:this,button:0,isPrimary:true,clientX:10,clientY:40,preventDefault(){ev.prevented=true},stopPropagation(){ev.stopped=true},...event};this.listeners[name]?.(ev);return ev;}
}
function init(){const map=Object.fromEntries(['help','help-button','help-close','help-body'].map(k=>[k,new Fixture()]));let opened=0,closed=0,mayOpen=true;
 const ui=setupControlsHelp({root:{getElementById:id=>map[id]},canOpen:()=>mayOpen,onOpen:()=>opened++,onClose:()=>closed++});
 return {ui,dialog:map.help,trigger:map['help-button'],close:map['help-close'],body:map['help-body'],opened:()=>opened,closed:()=>closed,deny:()=>mayOpen=false};
}
test('Controls modal open and persistent Close restore focus and reset scroll, without duplicate callbacks',()=>{
 const a=init();a.trigger.fire('click');assert.equal(a.opened(),1);assert.ok(a.ui.isOpen());assert.ok(a.close.focused);
 assert.equal(a.body.scrollTop,0);assert.equal(a.trigger.attrs['aria-expanded'],'true');assert.equal(a.ui.open(),false);
 a.close.fire('click');assert.equal(a.closed(),1);assert.ok(a.trigger.focused);assert.equal(a.trigger.attrs['aria-expanded'],'false');
 a.ui.close();assert.equal(a.closed(),1);a.deny();assert.equal(a.ui.open(),false);
});
test('outside click or tap consumes completed gesture; interior tap, drag and pointercancel do not dismiss',()=>{
 const a=init();a.ui.open();const inside={target:a.body,clientX:80,clientY:100},outside={clientX:8,clientY:100};
 a.dialog.fire('pointerdown',inside);a.dialog.fire('click',outside);assert.ok(a.ui.isOpen());
 a.dialog.fire('pointerdown',outside);a.dialog.fire('click',inside);assert.ok(a.ui.isOpen());
 a.dialog.fire('pointerdown',outside);a.dialog.fire('pointercancel');a.dialog.fire('click',outside);assert.ok(a.ui.isOpen());
 a.dialog.fire('pointerdown',outside);assert.ok(a.ui.isOpen());const dismissed=a.dialog.fire('click',outside);
 assert.ok(dismissed.prevented&&dismissed.stopped);assert.equal(a.ui.isOpen(),false);
});
test('native Escape cancellation prevents default and closes through same lifecycle',()=>{
 const a=init();a.ui.open();assert.ok(a.dialog.fire('cancel').prevented);assert.equal(a.ui.isOpen(),false);assert.equal(a.closed(),1);
});
test('entry point uses modal, scroll body, fixed header, Escape priority and snapshot guard',()=>{
 const read=f=>readFileSync(new URL('../src/'+f,import.meta.url),'utf8'),html=read('index.html'),css=read('styles.css'),app=read('app.js');
 assert.match(html,/<dialog class="help" id="help" aria-labelledby="help-title">/);
 assert.match(html,/<header class="help-header">.*id="help-close"/);
 assert.match(html,/<div class="help-body" id="help-body" tabindex="0"/);
 assert.match(html,/id="help-title">Settings<\/h2>/);
 assert.match(html,/<h3>Controls<\/h3>/);
 assert.match(html,/id="help-button"[^>]*>Settings /);
 assert.match(html,/id="photo-button"/);
 assert.match(css,/dialog\.help\{[^}]*max-height:calc\(100dvh/);
 assert.match(css,/\.help-header\{flex:0 0 auto/);
 assert.match(css,/\.help-body\{min-height:0;overflow:auto/);
 assert.match(app,/if\(helpUI.isOpen\(\)\)\{e.preventDefault\(\);helpUI.close\(\);return;\}\s*if\(skylight\)/);
 assert.match(app,/onOpen:\(\)=>\{helpGeneration\+\+;dialog=true;clearInputs/);
 assert.match(app,/if\(!helpUI.isOpen\(\)\|\|generation!==helpGeneration\)return;/);
});
