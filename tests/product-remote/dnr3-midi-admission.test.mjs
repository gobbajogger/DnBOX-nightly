// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import test from 'node:test';
import {mountDnr3Link, tempoEdit} from '../../web/product-site/remote/dnr3-link.mjs';

function fixture(nav) {
  const nodes = new Map(['connect', 'conn-state', 'draft-project-label',
    'connection-result', 'connection-message', 'close-connection'].map(id => [id, {
      dataset: {}, setAttribute(k, v) { this[k] = v; },
      addEventListener(k, fn) { this[k] = fn; },
      focus() { this.focused = true; },
    }]));
  const get = id => nodes.get(id);
  const link = mountDnr3Link({document: {getElementById: get}, navigator: nav});
  return {get, link};
}

for (const denied of [false, true]) {
  test(denied ? 'denied Web MIDI SysEx remains in Draft' : 'absent Web MIDI remains in Draft', async () => {
    const requests = [];
    const nav = denied ? {async requestMIDIAccess(options) {
      assert.equal(this, nav);
      requests.push(options);
      throw new DOMException('Denied', 'NotAllowedError');
    }} : {};
    const {link, get} = fixture(nav);
    assert.equal(get('connection-result').hidden, true);
    await link.connect();
    assert.deepEqual(requests, denied ? [{sysex: true}] : []);
    assert.equal(link.connected(), false);
    assert.equal(link.noRemoteReply(), false);
    assert.equal(get('conn-state').textContent, 'Disconnected');
    assert.equal(get('connect')['aria-pressed'], 'false');
    assert.equal(get('draft-project-label').hidden, false);
    assert.equal(get('connection-result').hidden, false);
    assert.match(get('connection-message').textContent, denied ? /Allow MIDI access/ : /Web MIDI isn’t available.*Draft/);
    assert.equal(get('close-connection').focused, true);
    assert.deepEqual(await link.send(tempoEdit(126)), {sent: false});
    get('close-connection').click();
    assert.equal(get('connection-result').hidden, true);
    assert.equal(get('connect').focused, true);
  });
}

import {decodeRequest, encodeReply, OP, STATUS} from '../../web/product-site/remote/dnr3.mjs';

function midiPair(name, {answer = true, outputName = name} = {}) {
  const received = [], listeners = new Set();
  const input = {name, state: 'connected', addEventListener(_event, fn) { listeners.add(fn); },
    removeEventListener(_event, fn) { listeners.delete(fn); }};
  const output = {name: outputName, state: 'connected', send(bytes) {
    const {op, seq} = decodeRequest(Uint8Array.from(bytes));
    received.push(op);
    if (!answer) return;
    const fields = op === OP.HELLO ? {proto: 3, minor: 0, fw_commit: Array(20).fill(0),
      board: 1, caps: 0, npat: 32, nsteps: 64, ntracks: 11, ndrum: 2, clip_mode: 0,
      clk_src: 0, watch_max_hz: 0} : op === OP.OPEN ? {epoch: 7, lease_ms: 3000} : {};
    for (const fn of listeners) fn({data: encodeReply(op, seq, STATUS.OK, 1, fields)});
  }};
  const inputs = new Map([['in', input]]), outputs = new Map([['out', output]]);
  return {received, inputs, outputs, async requestMIDIAccess(options) {
    assert.deepEqual(options, {sysex: true}); return {inputs, outputs};
  }};
}

for (const name of ['X0X FM-1', 'X0X', 'DnBOX 0.0.31 SMK-37 Elite', 'DnBOX Pro-ABCD', 'USB MIDI']) {
  test(`${name} connects only after DNR3 HELLO and OPEN`, async () => {
    const nav = midiPair(name), {link} = fixture(nav);
    try {
      await link.connect();
      assert.equal(link.connected(), true);
      assert.deepEqual(nav.received, [OP.HELLO, OP.OPEN]);
    } finally { await link.disconnect(); }
  });
}

test('unresponsive X0X remains in Draft and receives no OPEN or edits', async () => {
  const nav = midiPair('X0X FM-1', {answer: false}), {link, get} = fixture(nav);
  await link.connect();
  assert.equal(link.connected(), false);
  assert.match(get('connection-message').textContent, /didn’t answer Remote/);
  assert.deepEqual(await link.send(tempoEdit(126)), {sent: false});
  assert.deepEqual(nav.received, [OP.HELLO, OP.HELLO]);
});

test('multiple MIDI ports are not probed', async () => {
  const ambiguous = midiPair('X0X');
  ambiguous.inputs.set('in2', {name: 'DnBOX 0.0.31 SMK-37 Pro', state: 'connected'});
  for (const nav of [ambiguous]) {
    const {link} = fixture(nav);
    await link.connect();
    assert.equal(link.connected(), false);
    assert.deepEqual(nav.received, []);
  }
});

test('a sole input and output can have different host labels', async () => {
  const nav = midiPair('USB MIDI In', {outputName: 'USB MIDI Out'}), {link} = fixture(nav);
  try {
    await link.connect();
    assert.equal(link.connected(), true);
    assert.deepEqual(nav.received, [OP.HELLO, OP.OPEN]);
  } finally { await link.disconnect(); }
});

test('a generic unresponsive pair receives only HELLO and never edits', async () => {
  const nav = midiPair('USB MIDI', {answer: false}), {link} = fixture(nav);
  await link.connect();
  assert.equal(link.connected(), false);
  assert.deepEqual(await link.send(tempoEdit(126)), {sent: false});
  assert.deepEqual(nav.received, [OP.HELLO, OP.HELLO]);
});
