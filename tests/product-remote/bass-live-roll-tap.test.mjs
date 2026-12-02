// SPDX-License-Identifier: GPL-3.0-only
// LIST 17 Live bass on the Remote R22 roll: the roll shows the page's steps as notes; one click on an empty cell of a
// Rest places THAT pitch at THAT step via the existing guarded placeBassNote; a click on a Note or Tie selects its note
// step and writes nothing; the step strip only selects. Fake link and RPC; no device, no DNR3 session.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mountBassRoll} from '../../web/product-site/remote/dnr3-bass-roll.mjs';
import {CAP} from '../../web/product-site/remote/dnr3.mjs';
const realInterval=globalThis.setInterval;globalThis.setInterval=(f,ms)=>{const t=realInterval(f,ms);t.unref?.();return t;};
const END=16000,ST=END/16;
function el(){const listeners={};return {hidden:false,dataset:{},innerHTML:'',listeners,setAttribute(){},prepend(){},replaceChildren(){},
  addEventListener(t,f){listeners[t]=f;},querySelector(){return null;},querySelectorAll(){return [];}};}
function setup(steps){
  const recs=steps.map(r=>({note:0,gate:0,accent:0,slide:0,velocity:0,end:0,...r}));const writes=[];let crc=15157;
  const rpc={
    async state(){const pattern_crc=Array(32).fill(0);pattern_crc[0]=crc;return {ppat:[0,0,0,0,0],pattern_crc};},
    async paramGet([pref]){return [{...pref,value:recs.length-1,max:63}];},
    async stepGet(part,pat,step){return {part,pat,step,record:{...recs[step]}};},
    async stepSet(part,pat,step,record){writes.push([step,record]);recs[step]={...record};crc=14960;return {fields:{part,pat,step,record}};},
  };
  const roll=el(),node=el();
  roll.ownerDocument={getElementById:id=>id==='roll-view'?roll:null,createElement:()=>node,activeElement:null};
  let onState=()=>{};
  const link={hello:()=>({caps:CAP.STEP|CAP.PARAM,nsteps:64}),bassRollClient:()=>rpc,onState:f=>{onState=f;},onNotify:()=>{}};
  const api=mountBassRoll(roll,link,()=>'chicago');
  return {api,node,writes,click:data=>node.listeners.click({target:{closest:()=>({dataset:data})}}),sync:()=>onState()};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function ready(s){s.sync();for(let i=0;i<30&&!s.api.active();i++)await tick();assert.ok(s.api.active());}
test('Live roll notes: a Note plus its Ties is one note on the roll; Rests are empty',async()=>{
  const s=setup([{},{note:50,gate:1,velocity:81},{note:50,gate:2},{}]);await ready(s);
  assert.deepEqual(s.api.rollNotes(END,'chicago').map(n=>[n.id,n.note,n.start,n.end,n.velocity]),[['fw-1',50,ST,3*ST,81]]);
  assert.match(s.node.innerHTML,/Pitch changes, ties, chance and group edits are Draft only/);
  assert.doesNotMatch(s.node.innerHTML,/bass-live-grid|data-roll-place-step/);
});
test('one click on an empty cell of a Rest places that pitch at that step (guarded write + readback)',async()=>{
  const s=setup([{},{note:50,gate:1},{},{}]);await ready(s);
  assert.equal(s.api.tapRoll(3,57),'place');for(let i=0;i<30&&!s.writes.length;i++)await tick();
  assert.deepEqual(s.writes,[[3,{note:57,gate:1,accent:0,slide:0,velocity:0,end:0}]]);
});
test('a click on a Note or its Tie at any pitch selects the note step and writes nothing; no second note',async()=>{
  const s=setup([{},{note:50,gate:1,velocity:81},{note:50,gate:2}]);await ready(s);
  assert.equal(s.api.tapRoll(2,62),'select');await tick();
  assert.equal(s.api.selectedId(),'fw-1');assert.equal(s.writes.length,0);
  assert.match(s.node.innerHTML,/data-roll-field="velocity"[^>]*value="81"/);
});
test('the step strip only selects; a Rest tap there does not place a different pitch',async()=>{
  const s=setup([{},{note:50,gate:1}]);await ready(s);
  s.click({rollStep:'0'});for(let i=0;i<5;i++)await tick();
  assert.equal(s.writes.length,0);
});
