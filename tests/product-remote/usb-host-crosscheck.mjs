// SPDX-License-Identifier: GPL-3.0-only
// Run with the native-cable fixture compiled against the paired firmware source.
import {spawn} from 'node:child_process';
import {createInterface} from 'node:readline';
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {CAP, STATUS} from '../../web/product-site/remote/dnr3.mjs';
import {Dnr3Client} from '../../web/product-site/remote/dnr3-client.mjs';
import {createLiveScalarGesture} from '../../web/product-site/remote/live-scalar-gesture.mjs';
import {createDnr3MixProvider} from '../../web/product-site/remote/dnr3-mix.mjs';
import {mixControlBindings} from '../../web/product-site/remote/runtime-mix-map.mjs';

const readSource = file => JSON.parse(readFileSync(new URL('../../web/product-site/remote/'+file, import.meta.url)));

const cable = spawn(process.argv[2], [], {stdio: ['pipe', 'pipe', 'inherit']});
const lines = createInterface({input: cable.stdout});
let receive = () => {};
lines.on('line', line => {
  if (/^(?:[0-9a-f]{2})+$/.test(line)) receive(Uint8Array.from(Buffer.from(line, 'hex')));
});
const client = new Dnr3Client({
  transport: {
    sendSysex: frame => cable.stdin.write('M '+Buffer.from(frame).toString('hex')+'\n'),
    onSysex: handler => { receive = handler; return () => { receive = () => {}; }; },
  },
});

try {
  const hello = await client.connect();
  assert.ok(hello.caps & CAP.PARAM);
  const groups = mixControlBindings(readSource('catalog.json'), readSource('components.json'), {livePan: true}).groups;
  const provider = createDnr3MixProvider({client, current: () => true}, groups);
  assert.equal((await provider.read()).controls.length, 33);
  const address = {kind: 1, a: 5, b: 0, c: 0};
  const readLevel = async () => (await client.paramGet([address]))[0].value;
  const initial = await readLevel();
  let confirmFirst;
  let timeout;
  const first = new Promise((resolve, reject) => {
    timeout = setTimeout(() => reject(Error('Firmware did not apply a value during the drag')), 1500);
    confirmFirst = value => { clearTimeout(timeout); resolve(value); };
  });
  const drag = createLiveScalarGesture({
    initial,
    current: () => true,
    read: readLevel,
    onApplied: confirmFirst,
    async send(value, expected, canSend, priority) {
      const result = await client.paramSet(address, value, expected, {canSend, priority, retry: false});
      assert.equal(result.status, STATUS.OK);
      return result.fields.value;
    },
  });
  const direction = initial > 63 ? -1 : 1;
  drag.update(initial + direction);
  assert.equal(await first, initial + direction);
  assert.equal(await readLevel(), initial + direction);
  drag.update(initial + direction * 2);
  assert.deepEqual(await drag.finish(), {value: initial + direction * 2, confirmed: true, changed: true});

  assert.ok(hello.caps & CAP.TEMPO_GUARD, 'paired firmware advertises exact tempo guarding');
  const bpm = (await client.state()).bpm_x10;
  const next = bpm === 3000 ? bpm - 1 : bpm + 1;
  await assert.rejects(client.tempo(next, {expect: next}), {statusName: 'CONFLICT'});
  assert.equal((await client.tempo(next, {expect: bpm})).fields.bpm_x10, next);
  assert.equal((await client.state()).bpm_x10, next);
  assert.ok(hello.caps & CAP.CUE);
  const part = 0;
  const state = await client.state();
  const pattern = (state.ppat[part] + 1) % 32;
  const cue = await client.cue(part, pattern);
  assert.equal(cue.fields.part, part);
  assert.equal(cue.fields.pat, pattern);
  const confirmed = await client.state();
  assert.ok(confirmed.ppat[part] === pattern || confirmed.pcue[part] === pattern);
  console.log('PASS production DNR3 client through compiled firmware cable: mid-drag gain, final readback, guarded tempo, pattern cue');
} finally {
  await client.close();
  cable.stdin.end();
}
