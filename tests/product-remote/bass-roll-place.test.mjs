// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {readBassRoll,placeBassNote,placedPitch,bassStepTap} from '../../web/product-site/remote/dnr3-bass-roll.mjs';

function harness(gate=0){
  let rec={note:0,gate,accent:0,slide:0,velocity:0,end:0}; const writes=[]; let crc=15157;
  const rpc={
    async state(){const pattern_crc=Array(32).fill(0);pattern_crc[0]=crc;return {ppat:[0,0,0,0,0],pattern_crc};},
    async paramGet([pref]){return [{...pref,value:0,max:63}];},
    async stepGet(part,pat,step){return {part,pat,step,record:{...rec}};},
    async stepSet(part,pat,step,record,expected){writes.push([part,pat,step,record,expected]);rec={...record};crc=14960;return {fields:{part,pat,step,record}};},
  };
  return {rpc,writes};
}

test('a rest takes a guarded note placement with readback',async()=>{
  const h=harness(), snap=await readBassRoll(h.rpc,2);
  assert.equal(placedPitch(snap,0),48);
  await placeBassNote(h.rpc,snap,0,48);
  assert.deepEqual(h.writes,[[2,0,0,{note:48,gate:1,accent:0,slide:0,velocity:0,end:0},15157]]);
});

test('placement refuses a note step, a stale session and an unconfirmed readback',async()=>{
  const n=harness(1), snapN=await readBassRoll(n.rpc,2);
  await assert.rejects(placeBassNote(n.rpc,snapN,0,48),/Only a rest/);
  const h=harness(), snap=await readBassRoll(h.rpc,2);
  await assert.rejects(placeBassNote(h.rpc,snap,0,48,()=>false));
  h.rpc.stepSet=async(part,pat,step,record)=>({fields:{part,pat,step,record}});
  await assert.rejects(placeBassNote(h.rpc,snap,0,48),/read back/);
});

const rests={part:2,pat:0,crc:15157,length:3,steps:[
  {note:0,gate:0,accent:0,slide:0,velocity:0,end:0},
  {note:48,gate:1,accent:0,slide:0,velocity:0,end:0},
  {note:48,gate:2,accent:0,slide:0,velocity:0,end:0},
]};

test('one tap on a Rest places the note, even if the step was not selected',()=>{
  assert.equal(bassStepTap(rests,0,null),'place');
  assert.equal(bassStepTap(rests,0,1),'place');
  assert.equal(bassStepTap(rests,0,0),'place');
  // The second-tap-only rule (place only when already selected) must not be the behavior.
  const secondTapOnly=(snapshot,step,selected)=>selected===step&&snapshot?.steps[step]?.gate===0?'place':'select';
  assert.equal(secondTapOnly(rests,0,null),'select');
  assert.notEqual(bassStepTap(rests,0,null),secondTapOnly(rests,0,null));
});

test('a tap on a Note or Tie only selects it',()=>{
  assert.equal(bassStepTap(rests,1,null),'select');
  assert.equal(bassStepTap(rests,1,1),'select');
  assert.equal(bassStepTap(rests,2,null),'select');
});
