// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {CAP, NOTIFY_KIND} from '../../web/product-site/remote/dnr3.mjs';
import {createLiveClips} from '../../web/product-site/remote/dnr3-clips.mjs';

const state={ppat:[0,0,0,0,0],pcue:[127,127,127,127,127],clip_mode:0};
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function setup(overrides={}) {
  const shown=[];
  const link={connected:()=>true,hello:()=>({caps:CAP.CUE|CAP.WATCH}),readClips:async()=>state,
    confirmClip:async()=>{throw Error('Unexpected live write');},...overrides};
  const controller=createLiveClips({link:()=>link,onChange:s=>shown.push(s)});
  return {controller,shown,link};
}

test('Disconnected, unadvertised, and clip-mode states cannot issue a live write',async()=>{
  for (const [overrides,source] of [
    [{connected:()=>false},'draft'],[{hello:()=>({caps:CAP.CUE})},'unsupported'],
    [{readClips:async()=>({...state,clip_mode:1})},'unsupported'],
  ]) {
    const {controller,shown}=setup(overrides);
    controller.activate();await settle();
    assert.equal(shown.at(-1).source,source);
    assert.equal(await controller.cue(2,3),false);
  }
});

test('Hardware Song playback keeps capable firmware on Draft targets',async()=>{
  const {controller,shown}=setup({readClips:async()=>({...state,song_on:1,playing:1})});
  controller.activate();await settle();
  assert.equal(shown.at(-1).source,'unsupported');
  assert.equal(shown.at(-1).mode,'draft');
  assert.match(shown.at(-1).message,/Hardware Song playing/);
  assert.equal(controller.chooseMode('live'),false);
  assert.equal(await controller.cue(1,4),false);
});

test('A stopped hardware Song keeps the Live Cue choice qualified',async()=>{
  const {controller}=setup({readClips:async()=>({...state,song_on:1,playing:0})});
  controller.activate();await settle();
  assert.equal(controller.chooseMode('live'),true);
});
test('No optimistic selection and no double writes while confirmation is in flight',async()=>{
  let release, count=0;
  const {controller,shown}=setup({confirmClip:()=>{++count;return new Promise(ok=>{release=ok;});}});
  controller.activate();await settle();
  controller.chooseMode('live');
  const pending=controller.cue(2,3);
  assert.equal(shown.at(-1).firmware.ppat[2],0);
  assert.equal(shown.at(-1).busy,true);
  assert.deepEqual(shown.at(-1).pending,{part:2,pat:3});
  controller.notify({kind:NOTIFY_KIND.CUE,fields:state});
  assert.deepEqual(shown.at(-1).pending,{part:2,pat:3});
  assert.equal(await controller.cue(2,4),true);
  assert.equal(count,1);
  release({...state,pcue:[127,127,3,127,127]});
  await pending;
  assert.equal(shown.at(-1).busy,false);
  assert.equal(shown.at(-1).pending,null);
  assert.equal(shown.at(-1).firmware.pcue[2],3);
  controller.notify({kind:NOTIFY_KIND.PATTERN,fields:{...state,ppat:[0,0,3,0,0]}});
  assert.equal(shown.at(-1).firmware.ppat[2],3);
});
test('Leaving the view retires late reads',async()=>{
  let release;
  const {controller,shown}=setup({readClips:()=>new Promise(ok=>{release=ok;})});
  controller.activate();controller.close();release(state);await settle();
  assert.deepEqual(shown.map(x=>x.source),['loading']);
});

test('A clip-mode transition never falls through to an optimistic or disabled Draft',async()=>{
  const {controller,shown}=setup({confirmClip:async()=>({blocked:true})});
  controller.activate();await settle();
  controller.chooseMode('live');
  assert.equal(await controller.cue(0,3),true);
  assert.equal(shown.at(-1).source,'unsupported');
  assert.equal(shown.at(-1).busy,false);
  assert.equal(shown.at(-1).firmware,null);
  assert.match(shown.at(-1).message,/Draft selections/);
});

test('A qualified connection starts with Draft targets and deliberate Live selection does not send a cue',async()=>{
  let writes=0;
  const {controller,shown}=setup({confirmClip:async()=>{writes++;return {...state,pcue:[127,127,3,127,127]};}});
  controller.activate();await settle();
  assert.equal(shown.at(-1).mode,'draft');
  assert.equal(await controller.cue(2,3),false);
  assert.equal(controller.chooseMode('live'),true);
  assert.equal(shown.at(-1).mode,'live');
  assert.equal(writes,0);
  assert.equal(await controller.cue(2,3),true);
  assert.equal(writes,1);
});

test('A failed pattern state read can be retried while Draft remains usable',async()=>{
  let reads=0;
  const {controller,shown}=setup({readClips:async()=>{
    if(++reads===1)throw Error('Failed readback');
    return state;
  }});
  controller.activate();await settle();
  assert.equal(shown.at(-1).source,'unavailable');
  assert.equal(shown.at(-1).mode,'draft');
  assert.equal(controller.chooseMode('live'),false);
  controller.activate();await settle();
  assert.equal(shown.at(-1).mode,'draft');
  assert.equal(controller.chooseMode('live'),true);
});

test('Switching to Draft cancels a cue that has not passed transport preflight',async()=>{
  let resume,writes=0;
  const {controller,shown}=setup({confirmClip:async(_part,_pat,{canSend})=>{
    await new Promise(resolve=>{resume=resolve;});
    if(!canSend())throw Error('Retired');
    writes++;
    return {...state,pcue:[127,127,3,127,127]};
  }});
  controller.activate();await settle();controller.chooseMode('live');
  const pending=controller.cue(2,3);
  controller.chooseMode('draft');resume();await pending;
  assert.equal(writes,0);
  assert.equal(shown.at(-1).mode,'draft');
  assert.equal(shown.at(-1).busy,false);
});

test('Unconfirmed cues fall back to Draft while confirmed readback can qualify a new Live choice',async()=>{
  let attempts=0;
  const {controller,shown}=setup({confirmClip:async()=>{attempts++;return state;}});
  controller.activate();await settle();controller.chooseMode('live');
  await controller.cue(2,3);
  assert.equal(shown.at(-1).mode,'draft');
  assert.equal(shown.at(-1).source,'firmware');
  assert.match(shown.at(-1).message,/not confirmed/);
  assert.equal(await controller.cue(2,3),false);
  assert.equal(attempts,1);
});
