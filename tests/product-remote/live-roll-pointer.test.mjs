// SPDX-License-Identifier: GPL-3.0-only
// LIST 17 Live: the pointer path app.mjs uses on the roll (bindRollPointers admit = liveRollAdmit → tapRoll(column, pitch))
// places THAT pitch at THAT step through the existing guarded placeBassNote, and a press on a Note selects it, writing
// nothing; no Draft gesture runs. Fake link and RPC; no device, no DNR3 session.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {mountBassRoll} from '../../web/product-site/remote/dnr3-bass-roll.mjs';
import {bindRollPointers,liveRollAdmit} from '../../web/product-site/remote/workspace.mjs';
import {RollGesture,pointAt} from '../../web/product-site/remote/roll.mjs';
import {SequenceDraft} from '../../web/product-site/remote/sequence.mjs';
import {CAP} from '../../web/product-site/remote/dnr3.mjs';
const realInterval=globalThis.setInterval;globalThis.setInterval=(f,ms)=>{const t=realInterval(f,ms);t.unref?.();return t;};
const END=16000,WIDTH=1600,ROW=20;
function el(){const listeners={};return {hidden:false,dataset:{},innerHTML:'',listeners,setAttribute(){},prepend(){},replaceChildren(){},
  addEventListener(t,f){listeners[t]=f;},removeEventListener(t){delete listeners[t];},querySelector(){return null;},querySelectorAll(){return [];}};}
function setup(steps){
  const recs=steps.map(r=>({note:0,gate:0,accent:0,slide:0,velocity:0,end:0,...r}));const writes=[];let crc=15157;
  const rpc={
    async state(){const pattern_crc=Array(32).fill(0);pattern_crc[0]=crc;return {ppat:[0,0,0,0,0],pattern_crc};},
    async paramGet([pref]){return [{...pref,value:recs.length-1,max:63}];},
    async stepGet(part,pat,step){return {part,pat,step,record:{...recs[step]}};},
    async stepSet(part,pat,step,record){writes.push([step,record]);recs[step]={...record};crc=14960;return {fields:{part,pat,step,record}};},
  };
  const roll=el(),node=el();roll.ownerDocument={getElementById:id=>id==='roll-view'?roll:null,createElement:()=>node,activeElement:null};
  let onState=()=>{};
  const link={hello:()=>({caps:CAP.STEP|CAP.PARAM,nsteps:64}),bassRollClient:()=>rpc,onState:f=>{onState=f;},onNotify:()=>{}};
  const live=mountBassRoll(roll,link,()=>'chicago');
  // The Draft side of the same binding: a gesture that must never run while Live is active.
  const model=new SequenceDraft({trace:{sampleRate:44100,endSample:END,events:[]}});const gesture=new RollGesture(model,{track:()=>'chicago'});
  const captured=new Set(),viewport={scrollLeft:0,scrollTop:0,listeners:{},addEventListener(n,f){this.listeners[n]=f;},removeEventListener(){},setPointerCapture:i=>captured.add(i),hasPointerCapture:i=>captured.has(i),releasePointerCapture:i=>captured.delete(i),getBoundingClientRect:()=>({left:0,top:0})};
  const point=e=>pointAt(e.clientX,e.clientY,{width:WIDTH,row:ROW,endSample:END});
  bindRollPointers(viewport,{gesture,mode:()=>'draw-on',point,paint(){},remove(){},
    admit:liveRollAdmit({active:()=>live.active(),tapRoll:(c,n)=>live.tapRoll(c,n),point,endSample:()=>END,otherwise:()=>true})});
  const press=(x,note,hit=null)=>{const e={button:0,pointerId:1,clientX:x,clientY:(127-note)*ROW+5,timeStamp:1,preventDefault(){},target:{closest:s=>s==='[data-note]'&&hit?{dataset:{note:hit}}:null}};viewport.listeners.pointerdown(e);viewport.listeners.pointerup(e);};
  return {live,model,writes,press,sync:()=>onState()};
}
const tick=()=>new Promise(r=>setTimeout(r,0));
async function ready(s){s.sync();for(let i=0;i<30&&!s.live.active();i++)await tick();assert.ok(s.live.active());}
test('a press on an empty Rest cell of the roll places the pitch under the pointer at that column',async()=>{
  const s=setup([{},{note:50,gate:1},{},{}]);await ready(s);
  s.press(3*WIDTH/16+10,57);for(let i=0;i<30&&!s.writes.length;i++)await tick();
  assert.deepEqual(s.writes,[[3,{note:57,gate:1,accent:0,slide:0,velocity:0,end:0}]]);
  assert.equal(s.model.notes.length,0);
});
test('a press on a Note at another pitch selects it and writes nothing; no Draft gesture runs',async()=>{
  const s=setup([{},{note:50,gate:1,velocity:81},{note:50,gate:2}]);await ready(s);
  s.press(2*WIDTH/16+10,64,'fw-1');for(let i=0;i<5;i++)await tick();
  assert.equal(s.writes.length,0);assert.equal(s.live.selectedId(),'fw-1');assert.equal(s.model.notes.length,0);
});
