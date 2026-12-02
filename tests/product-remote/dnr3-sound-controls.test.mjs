import {test} from 'node:test';
import assert from 'node:assert/strict';
import {CAP, STATUS} from '../../web/product-site/remote/dnr3.mjs';
import {createPartSoundControls, partSoundBinding} from '../../web/product-site/remote/dnr3-sound-controls.mjs';

const ref = '1:0:0:0';

test('admits only Sound parameters for the selected part', () => {
  assert.equal(partSoundBinding(ref, 'drum909').continuous, true);
  assert.equal(partSoundBinding('sound.svg|'+ref, 'drum808'), null);
  assert.equal(partSoundBinding('fwd/10:0:0:0', 'breaks'), null);
  assert.equal(partSoundBinding('1:2:0:0', 'chicago'), null);
});

test('confirmed drum Sound values stream during the drag and support one guarded Undo', async () => {
  let value = 12;
  const calls = [];
  let ready;
  const loaded = new Promise(resolve => { ready = resolve; });
  const control = createPartSoundControls(ready);
  const client = {
    has: cap => cap === CAP.PARAM,
    onNotify: () => () => {},
    paramGet: async addresses => addresses.map(address => ({...address, value, max: 127})),
    paramSet: async (address, next, expected, options) => {
      assert.equal(options.retry, false);
      assert.equal(options.canSend(), true);
      assert.equal(expected, value);
      calls.push(next);
      value = next;
      return {status: STATUS.OK, fields: {...address, value}};
    },
  };
  control.sync(client, 'drum909', [ref]);
  await loaded;
  assert.equal(control.value(ref), 12);
  assert.equal(control.preview(ref, 30), true);
  assert.deepEqual(calls, [30]);
  control.preview(ref, 40);
  assert.equal(await control.finish(), true);
  assert.deepEqual(calls, [30, 40]);
  assert.equal(control.canUndo(), true);
  assert.equal(await control.undo(), true);
  assert.deepEqual(calls, [30, 40, 12]);
  assert.equal(control.canUndo(), false);
  control.sync(null);
  assert.equal(control.preview(ref, 44), false);
});

test('changing the Sound page cancels an acknowledged edit on the same connection', async () => {
  let value = 12;
  let loaded;
  const ready = new Promise(resolve => { loaded = resolve; });
  let releaseReply;
  const pendingReply = new Promise(resolve => { releaseReply = resolve; });
  const calls = [];
  const control = createPartSoundControls(loaded);
  const client = {
    has: () => true,
    onNotify: () => () => {},
    paramGet: async addresses => addresses.map(address => ({...address, value, max: 127})),
    paramSet: async (address, next, expected, options) => {
      assert.equal(options.canSend(), true);
      assert.equal(expected, value);
      calls.push(next);
      value = next;
      if (calls.length === 1) await pendingReply;
      return {status: STATUS.OK, fields: {...address, value}};
    },
  };
  control.sync(client, 'drum909', [ref]);
  await ready;
  control.preview(ref, 30);
  const cancel = control.finish(true);
  control.sync(client);
  releaseReply();
  assert.equal(await cancel, true);
  assert.deepEqual(calls, [30, 12]);
  assert.equal(control.value(ref), undefined);
  assert.equal(control.canUndo(), false);
});
