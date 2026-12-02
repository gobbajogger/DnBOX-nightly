import test from 'node:test';
import assert from 'node:assert/strict';
import {createDnr3MixProvider} from '../../web/product-site/remote/dnr3-mix.mjs';
import {createRuntimeMixState} from '../../web/product-site/remote/runtime-mix-state.mjs';
import {STATUS} from '../../web/product-site/remote/dnr3.mjs';

const key = '5:0:0';
const groups = new Map([[key, {target:5, voice:0, parameter:0, min:0, max:127}]]);
const address = {kind:1, a:5, b:0, c:0};
const tick = () => new Promise(resolve => setImmediate(resolve));

async function setup() {
  let value = 75;
  let reads = 0;
  const sent = [], replies = [];
  const client = {
    has: () => true,
    async paramGet() { reads++; return [{...address, max:127, value}]; },
    paramSet(addr, next, expected) {
      sent.push([expected, next]);
      return new Promise((resolve, reject) => replies.push(({external, timeout = false, apply = true} = {}) => {
        if (external !== undefined) value = external;
        if (value !== expected) return reject(new Error('Conflict'));
        if (apply) value = next;
        if (timeout) return reject(Object.assign(new Error('Timeout'), {code:'timeout'}));
        resolve({status:STATUS.OK, fields:{...addr, value}});
      }));
    }
  };
  const state = createRuntimeMixState(groups);
  const provider = createDnr3MixProvider({client, current:()=>true, onNotify:()=>()=>{}}, groups);
  await state.connect(provider);
  return {state, sent, replies, reads:()=>reads};
}

test('live drag writes before release, coalesces intermediate values and undoes as one edit', async () => {
  const {state, sent, replies, reads} = await setup();
  const drag = state.drag(key);
  drag.update(80);
  drag.update(85);
  drag.update(90);
  assert.deepEqual(sent, [[75,80]]);
  assert.equal(state.snapshot().values.get(key), 75);
  replies.shift()();
  await tick();
  assert.deepEqual(sent, [[75,80],[80,90]]);
  assert.equal(reads(), 1);
  const settled = drag.finish();
  replies.shift()();
  await settled;
  assert.equal(state.snapshot().values.get(key),90);
  const undone = state.undo();
  assert.deepEqual(sent.at(-1), [90,75]);
  replies.shift()();
  await undone;
  assert.equal(state.snapshot().canUndo,false);
});

test('cancellation discards pending intent and restores the original value', async () => {
  const {state, sent, replies} = await setup();
  const drag = state.drag(key);
  drag.update(80);
  drag.update(90);
  const settled = drag.finish(true);
  replies.shift()();
  await tick();
  assert.deepEqual(sent, [[75,80],[80,75]]);
  replies.shift()();
  await settled;
  assert.equal(state.snapshot().values.get(key),75);
  assert.equal(state.snapshot().canUndo,false);
});

test('a conflict reconciles with the external level and discards buffered intents', async () => {
  const {state, sent, replies} = await setup();
  const drag = state.drag(key);
  drag.update(80);
  drag.update(90);
  const settled = drag.finish(true);
  replies.shift()({external:71});
  assert.equal(await settled, false);
  assert.deepEqual(sent, [[75,80]]);
  assert.equal(state.snapshot().phase,'ready');
  assert.equal(state.snapshot().values.get(key),71);
  assert.equal(state.snapshot().canUndo,false);
});

test('a cancelled drag restores a timed-out update only after readback matches the attempted value', async () => {
  const {state, sent, replies} = await setup();
  const drag = state.drag(key);
  drag.update(80);
  const settled = drag.finish(true);
  replies.shift()({timeout:true});
  await tick();
  assert.deepEqual(sent, [[75,80],[80,75]]);
  replies.shift()();
  assert.equal(await settled, true);
  assert.equal(state.snapshot().values.get(key),75);
  assert.equal(state.snapshot().canUndo,false);
});

test('cancellation restores the last acknowledged level when a later update never applied', async () => {
  const {state,sent,replies} = await setup();
  const drag = state.drag(key);
  drag.update(80);
  replies.shift()();
  await tick();
  drag.update(90);
  const settled=drag.finish(true);
  replies.shift()({timeout:true, apply:false});
  await tick();
  assert.deepEqual(sent, [[75,80],[80,90],[80,75]]);
  replies.shift()();
  assert.equal(await settled,true);
  assert.equal(state.snapshot().values.get(key),75);
});

test('the latest intent replaces a write queued behind another transport request', async () => {
  let value = 75;
  let proceed;
  const wire = [];
  const client = {
    has:()=>true,
    async paramGet(){return [{...address,max:127,value}];},
    async paramSet(addr,next,expected,{canSend}){
      if(!proceed)await new Promise(resolve=>{proceed=resolve;});
      if(!canSend())throw new Error('DNR3 session changed');
      wire.push([expected,next]);
      value=next;
      return {status:STATUS.OK,fields:{...addr,value}};
    },
  };
  const state=createRuntimeMixState(groups);
  await state.connect(createDnr3MixProvider({client,current:()=>true,onNotify:()=>()=>{}},groups));
  const drag=state.drag(key);
  drag.update(80);
  drag.update(90);
  assert.deepEqual(wire,[]);
  proceed();
  await drag.finish();
  assert.deepEqual(wire,[[75,90]]);
});
