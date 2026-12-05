// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {CAP,NOTIFY_KIND} from '../../web/product-site/remote/dnr3.mjs';
import {createLiveClips} from '../../web/product-site/remote/dnr3-clips.mjs';
const initial=()=>({ppat:[0,0,0,0,0],pcue:[127,127,127,127,127],clip_mode:0});
const settle=()=>new Promise(resolve=>setImmediate(resolve));
function fixture(){
 let state=initial(), connected=true, readError=false, nextRead=null;
 const shown=[], calls=[];
 const transport={connected:()=>connected,hello:()=>({caps:CAP.CUE|CAP.WATCH}),
  readClips:async()=>{if(nextRead){const f=nextRead;nextRead=null;return f();}if(readError)throw Error('read failed');return structuredClone(state);},
  confirmClip:(part,pattern,options)=>new Promise((resolve,reject)=>{
   calls.push({part,pattern,options,resolve(value){if(value===undefined){state.pcue[part]=pattern;value=state;}resolve(structuredClone(value));},reject});
  })};
 const controller=createLiveClips({link:()=>transport,onChange:s=>shown.push(s)});
 return {controller,calls,shown,transport,show:()=>shown.at(-1),setState:s=>{state=structuredClone(s);},disconnect:()=>{connected=false;},reconnect:()=>{connected=true;},readFails:()=>{readError=true;},delayRead:f=>{nextRead=f;}};
}
const start=async()=>{const f=fixture();f.controller.activate();await settle();return f;};
test('different tracks retain independent intents and newest unsent same-track request replaces old',async()=>{
 const f=await start();const first=f.controller.cue(2,3);await f.controller.cue(4,6);await f.controller.cue(4,7);await f.controller.cue(0,8);
 assert.deepEqual(f.calls.map(c=>[c.part,c.pattern]),[[2,3]]);
 assert.deepEqual(f.show().requests,[{pattern:8,phase:'waiting'},null,{pattern:3,phase:'submitting'},null,{pattern:7,phase:'waiting'}]);
 assert.equal(f.show().firmware.pcue[4],127);assert.equal(f.show().accepting,true);
 f.calls[0].resolve();await first;await settle();
 assert.deepEqual(f.calls.map(c=>[c.part,c.pattern]),[[2,3],[4,7]]);
 f.calls[1].resolve();await settle();assert.deepEqual(f.calls.map(c=>[c.part,c.pattern]),[[2,3],[4,7],[0,8]]);
 f.calls[2].resolve();await settle();assert.equal(f.show().busy,false);assert.deepEqual(f.show().firmware.pcue,[8,127,3,127,7]);
});
test('latest same-track intent survives while an earlier admitted request confirms',async()=>{
 const f=await start();const first=f.controller.cue(2,3);await f.controller.cue(2,4);await f.controller.cue(2,5);
 assert.deepEqual(f.show().requests[2],{pattern:5,phase:'waiting'});
 f.calls[0].resolve();await first;await settle();assert.deepEqual(f.calls.map(c=>[c.part,c.pattern]),[[2,3],[2,5]]);
 f.calls[1].resolve();await settle();assert.equal(f.show().firmware.pcue[2],5);
});
test('Stop cancels unsent work and invalidates the wire guard without erasing confirmed firmware cues',async()=>{
 const f=await start();const first=f.controller.cue(2,3);await f.controller.cue(4,6);
 assert.equal(f.calls[0].options.canSend(),true);f.controller.cancelPending();assert.equal(f.calls[0].options.canSend(),false);
 assert.equal(f.show().accepting,false);assert.equal(await f.controller.cue(1,8),false);
 f.calls[0].resolve();await first;await settle();assert.equal(f.calls.length,1);
 assert.equal(f.show().firmware.pcue[2],3);assert.equal(f.show().busy,false);assert.equal(f.show().accepting,true);
});
test('uncertain write clears unsent requests, blocks edits until fresh readback and does not retry blindly',async()=>{
 const f=await start();const first=f.controller.cue(2,3);await f.controller.cue(4,6);let release;
 f.delayRead(()=>new Promise(ok=>{release=ok;}));f.calls[0].reject(Error('timeout'));await settle();
 assert.equal(f.show().accepting,false);assert.equal(await f.controller.cue(0,7),false);
 release(initial());await first;await settle();assert.equal(f.calls.length,1);assert.equal(f.show().busy,false);
 assert.equal(f.show().firmware.pcue[2],127);assert.match(f.show().message,/not confirmed/);
});
test('closing or reconnecting retires queued work and stale replies',async()=>{
 const f=await start();const first=f.controller.cue(2,3);await f.controller.cue(4,6);f.controller.close();
 assert.equal(f.calls[0].options.canSend(),false);f.disconnect();f.reconnect();f.controller.activate();await settle();
 f.calls[0].resolve();await first;await settle();assert.equal(f.calls.length,1);
 assert.deepEqual(f.show().firmware.pcue,[127,127,127,127,127]);
});
test('later independent notification is not overwritten by an older command receipt',async()=>{
 const f=await start();const first=f.controller.cue(2,3);
 const fresh={...initial(),ppat:[0,0,3,0,0],pcue:[127,127,127,127,7]};
 f.setState(fresh);f.controller.notify({kind:NOTIFY_KIND.PATTERN,fields:fresh});
 f.calls[0].resolve({...initial(),pcue:[127,127,3,127,127]});await first;await settle();
 assert.deepEqual(f.show().firmware.ppat,[0,0,3,0,0]);assert.equal(f.show().firmware.pcue[4],7);
});
test('blocked firmware never sends queued commands or presents the target as applied',async()=>{
 const f=await start();const first=f.controller.cue(0,2);await f.controller.cue(4,7);f.calls[0].resolve({blocked:true});await first;await settle();
 assert.equal(f.calls.length,1);assert.equal(f.show().source,'unsupported');assert.equal(f.show().firmware,null);assert.equal(f.show().busy,false);
});

test('presentation reactivation preserves requests on the same connection but retires a replaced client',async()=>{
 const f=fixture();let peer={};f.transport.drumClient=()=>peer;
 f.controller.activate();await settle();
 const first=f.controller.cue(2,3);await f.controller.cue(4,7);
 f.controller.activate();await settle();
 assert.equal(f.calls[0].options.canSend(),true);
 assert.equal(f.show().requests[4].pattern,7);
 peer={};f.controller.activate();await settle();
 assert.equal(f.calls[0].options.canSend(),false);
 f.calls[0].resolve({...initial(),pcue:[127,127,3,127,127]});await first;await settle();
 assert.equal(f.calls.length,1);
 assert.deepEqual(f.show().firmware.pcue,[127,127,127,127,127]);
});
