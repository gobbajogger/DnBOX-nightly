// SPDX-License-Identifier: GPL-3.0-only
import assert from 'node:assert/strict';
import test from 'node:test';
import {mountDnr3Link, tempoEdit} from '../../web/product-site/remote/dnr3-link.mjs';
import {CAP, OP, STATUS, decodeRequest, encodeReply} from '../../web/product-site/remote/dnr3.mjs';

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

test('a pending MIDI request has one disabled Connect control and an explicit state', async () => {
  let rejectAccess, count = 0;
  const nav = {requestMIDIAccess() {
    count++;
    return new Promise((resolve, reject) => { rejectAccess = reject; });
  }};
  const {link, get} = fixture(nav);
  const pending = link.connect();
  assert.equal(get('conn-state').textContent, 'Connecting…');
  assert.equal(get('connect').disabled, true);
  assert.equal(link.connected(), false);
  await link.connect();
  assert.equal(count, 1);
  rejectAccess(new DOMException('Denied', 'NotAllowedError'));
  await pending;
  assert.equal(get('conn-state').textContent, 'Draft · MIDI blocked');
  assert.equal(get('connect').disabled, false);
});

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
    assert.equal(get('conn-state').textContent, denied ? 'Draft · MIDI blocked' : 'Draft · no Web MIDI');
    assert.equal(get('connect')['aria-pressed'], 'false');
    assert.equal(get('draft-project-label').hidden, false);
    assert.equal(get('connection-result').hidden, false);
    assert.match(get('connection-message').textContent, denied ? /^Permission denied$/ : /Web MIDI isn’t available.*Draft/);
    assert.equal(get('close-connection').focused, true);
    assert.deepEqual(await link.send(tempoEdit(126)), {sent: false});
    get('close-connection').click();
    assert.equal(get('connection-result').hidden, true);
    assert.equal(get('connect').focused, true);
  });
}

for (const [detail, nav] of [
  ['Browser rejected', {async requestMIDIAccess() {throw Error('API error');}}],
  ['Port error', {async requestMIDIAccess() {
    const port={name:'DnBOX 0.0.31 SMK-37 Pro',state:'connected',async open(){throw Error('port closed');},send(){assert.fail('port not admitted');}};
    return {inputs:new Map([['input',port]]),outputs:new Map([['output',port]])};
  }}],
]) test(detail+' is distinct from the Draft status and sends nothing', async()=>{
  const {link,get}=fixture(nav); await link.connect();
  assert.equal(get('conn-state').textContent,'Draft · MIDI blocked');
  assert.equal(get('conn-state').title,'MIDI access blocked');
  assert.equal(get('connection-message').textContent,detail);
  assert.equal(link.connected(),false);
  assert.deepEqual(await link.send(tempoEdit(126)),{sent:false});
});

test('a replaced port retires its session and reconnect opens a fresh lease', async t => {
  const accesses = [], sent = [];
  const response = {
    [OP.HELLO]: {proto:3,minor:0,fw_commit:Array(20).fill(1),board:3,caps:CAP.TEMPO_GUARD,npat:32,nsteps:64,ntracks:11,ndrum:2,clip_mode:0,clk_src:0,watch_max_hz:50},
    [OP.CLOSE]: {},
  };
  function makeAccess() {
    const access = new EventTarget();
    const name = 'DnBOX 0.0.31 SMK-37 Pro';
    const input = Object.assign(new EventTarget(),{name,state:'connected'});
    const output = {name,state:'connected',send(bytes) {
      const request=decodeRequest(bytes);
      sent.push(request);
      const fields=request.op===OP.OPEN?{epoch:accesses.length,lease_ms:2000}:response[request.op];
      queueMicrotask(()=>input.dispatchEvent(Object.assign(new Event('midimessage'),{
        data:encodeReply(request.op,request.seq,STATUS.OK,1,fields)
      })));
    }};
    access.inputs=new Map([['input',input]]);
    access.outputs=new Map([['output',output]]);
    accesses.push(access);
    return access;
  }
  const {link}=fixture({async requestMIDIAccess(){return makeAccess();}});
  t.after(()=>link.disconnect());
  await link.connect();
  const first=accesses[0];
  first.inputs.delete('input');
  first.dispatchEvent(new Event('statechange'));
  assert.equal(link.connected(),false);
  assert.deepEqual(await link.send(tempoEdit(126)),{sent:false});
  await new Promise(resolve=>setImmediate(resolve));
  await link.connect();
  assert.equal(link.connected(),true);
  const leases=sent.filter(q=>q.op===OP.OPEN).map(q=>q.fields.client_id);
  assert.equal(new Set(leases).size,2);
  for (const op of [OP.HELLO,OP.OPEN])
    assert.equal(new Set(sent.filter(q=>q.op===op).map(q=>q.seq)).size,2);
  await link.disconnect();
});
