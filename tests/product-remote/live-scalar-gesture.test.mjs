import {test} from 'node:test';
import assert from 'node:assert/strict';
import {createLiveScalarGesture} from '../../web/product-site/remote/live-scalar-gesture.mjs';

test('sends during movement and preserves only the latest trailing intent', async () => {
  let value = 10, release;
  const calls = [];
  const first = new Promise(resolve => { release = resolve; });
  const drag = createLiveScalarGesture({
    initial: value, current: () => true, read: async () => value,
    send: async (next, expected) => {
      assert.equal(expected, value);
      calls.push(next);
      if (calls.length === 1) await first;
      return value = next;
    },
  });
  drag.update(20);
  assert.deepEqual(calls, [20]);
  drag.update(30);
  drag.update(40);
  const done = drag.finish();
  release();
  assert.deepEqual(await done, {value: 40, confirmed: true, changed: true});
  assert.deepEqual(calls, [20, 40]);
});

test('uncertain write is reconciled without replay or speculative rollback', async () => {
  let value = 10;
  const calls = [];
  const drag = createLiveScalarGesture({
    initial: value, current: () => true, read: async () => value,
    send: async next => {
      calls.push(next);
      value = next;
      throw new Error('reply lost');
    },
  });
  drag.update(20);
  assert.deepEqual(await drag.finish(true), {value: 20, confirmed: false, changed: false});
  assert.deepEqual(calls, [20]);
});

test('cancel restores the acknowledged value with a fresh guard', async () => {
  let value = 10;
  const calls = [];
  const drag = createLiveScalarGesture({
    initial: value, current: () => true, read: async () => value,
    send: async (next, expected) => {
      assert.equal(expected, value);
      calls.push(next);
      return value = next;
    },
  });
  drag.update(20);
  assert.deepEqual(await drag.finish(true), {value: 10, confirmed: true, changed: false});
  assert.deepEqual(calls, [20, 10]);
});
