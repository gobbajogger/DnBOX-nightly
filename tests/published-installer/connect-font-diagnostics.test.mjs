import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';

const page = readFileSync(new URL('../../web/product-site/install/index.html', import.meta.url), 'utf8');
const section = (from, to) => {
  const a = page.indexOf(from), b = page.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${from} .. ${to}`);
  return page.slice(a, b);
};
const request = new Function('ED', 'parseRequest',
  section('async function slotReq(', 'async function readSlotLayout(') + 'return slotReq;')(
    [0xf0, 0x7d, 0x46, 0x4c], packet => packet[1] === 0x59 ? {addr: 0} : null);
const probe = new Function('slotReq',
  section('async function safeModeEditorUnavailable(', 'async function verifyRecoveryFittab(') +
  'return safeModeEditorUnavailable;')(request);
const diagnosticSource = page.includes('function parseXdataReply(')
  ? section('function parseXdataReply(', '// ED_FDATA') : '';
const diagnose = new Function('slotReq', 'fail', diagnosticSource +
  'return typeof logConnectedFontStatus === "function" ? logConnectedFontStatus : undefined;')(
    request, (code, message, detail) => Object.assign(new Error(message), {code, detail}));

function fixture({active = 1, version = 'X0X 0.0.30', info = null, model = 'SMK-37 Elite',
  fontMode = 'valid', infoMode = 'valid'} = {}) {
  const state = {commands: [], logs: [], closed: false};
  const header = Uint8Array.from([0x58, 0x58, 0x44, 0x31, 0xd8, 0x1c, 0, 0, 0x2b, 0x97, 0x9b, 0x39, 0x2b, 0x97, 0x9b, 0x39]);
  const infoReply = info || [...new TextEncoder().encode(version), 0, 0, 0, 0, 16, 0, 0, 88, 83, 71, 1, 48];
  let fontReply = [active, ...Array.from(header).flatMap(b => [b & 127, b >> 7])];
  if (fontMode === 'short') fontReply.pop();
  if (fontMode === 'high-bit') fontReply[2] = 2;
  if (fontMode === 'invalid-status') fontReply[0] = 2;
  const queue = [], input = {state: 'connected'}, output = {state: 'connected'};
  const link = {input, output, lost: false, drain() {queue.length = 0;}, close() {state.closed = true;},
    send(bytes) {
      const cmd = bytes[4]; state.commands.push(cmd);
      assert.ok([1, 50].includes(cmd), 'Connect must send only read-only INFO and XDATA');
      assert.deepEqual(bytes, [0xf0, 0x7d, 0x46, 0x4c, cmd, 0xf7]);
      const mode = cmd === 1 ? infoMode : fontMode;
      if (mode === 'update') queue.push([0xf0, 0x59, 0, 0xf7]);
      else if (mode !== 'silent') queue.push([0xf0, 0x7d, 0x46, 0x4c, cmd,
        ...(cmd === 1 ? infoReply : fontReply), mode === 'framing' ? 0xf6 : 0xf7]);
      return true;
    },
    async read() {state.onRead?.(state.commands.at(-1)); return queue.shift() || null;},
  };
  const dev = {id: {model, text: model + '_900'}, link, name: 'Keyboard'};
  class Updater {
    constructor() {state.up = this;}
    async find(filter) {return filter(dev.id) ? dev : null;}
    bind() {this.binding = {input, output};}
    singlePort() {if (state.extraPort) throw new Error('ambiguous');}
    assertContinuous() {if (link.lost || this.binding?.lostPort) throw new Error('lost');}
    close() {state.observerClosed = true;}
  }
  const midiAccess = async () => ({});
  const nodes = new Map();
  const deps = {
    midiAccess, Updater, safeModeEditorUnavailable: probe, logConnectedFontStatus: diagnose,
    safeModeAppModel: id => id.model === 'SMK-37 Elite' && id.text === 'SMK-37 Elite_900' ? 'elite' : null,
    resetSafeModeRecovery() {}, led() {}, setConnected() {}, suggestModel() {}, refreshSafeModeRecovery() {},
    $: key => {if (!nodes.has(key)) nodes.set(key, {}); return nodes.get(key);}, t: key => key,
    log: value => state.logs.push(value),
  };
  const api = new Function(...Object.keys(deps),
    'let scanSerial=0,writing=false,lastId=null,safeModeRecoveryDevice=null,workspaceActive=true,workspaceScanning=0;' +
    section('async function scan(', '$("connbtn").addEventListener') +
    'return {run:scanWorkspaceDevice,invalidate:()=>scanSerial++,startWrite:()=>{writing=true;},recovery:()=>safeModeRecoveryDevice};')(...Object.values(deps));
  return {api, state, link, header};
}

for (const active of [0, 1]) test(`Connect logs installed version and ${active ? 'active' : 'fallback'} font without writes`, async () => {
  const f = fixture({active, version: 'X0X 0.0.27'});
  await f.api.run();
  assert.deepEqual(f.state.commands, [1, 50]);
  const text = f.state.logs.join('\n');
  assert.match(text, /X0X 0\.0\.27/);
  assert.match(text, active ? /fonts active/ : /fonts fallback/);
  assert.match(text, /58 58 44 31 d8 1c 00 00 2b 97 9b 39 2b 97 9b 39/);
  assert.equal(f.api.recovery(), null, 'fallback fonts never authorize SAFE MODE recovery');
  assert.equal(f.state.closed, true);
});

for (const fontMode of ['silent', 'short', 'high-bit', 'invalid-status', 'framing', 'update']) {
  test(`Connect ${fontMode} font reply is diagnostic only and never enables recovery`, async () => {
    const f = fixture({fontMode});
    await f.api.run();
    assert.deepEqual(f.state.commands, [1, 50]);
    assert.match(f.state.logs.join('\n'), /font.*unavailable/i);
    assert.doesNotMatch(f.state.logs.join('\n'), /fonts active|fonts fallback/);
    assert.equal(f.api.recovery(), null);
  });
}

for (const version of ['STOCK 0.0.30', 'X0X ', 'X0X 0.0.30\nforged']) {
  test(`unrecognized INFO ${JSON.stringify(version)} does not request fonts`, async () => {
    const f = fixture({version}); await f.api.run();
    assert.deepEqual(f.state.commands, [1]); assert.deepEqual(f.state.logs, []);
    assert.equal(f.api.recovery(), null);
  });
}
test('unterminated INFO does not request fonts', async () => {
  const f = fixture({info: [...new TextEncoder().encode('X0X 0.0.30')]}); await f.api.run();
  assert.deepEqual(f.state.commands, [1]); assert.deepEqual(f.state.logs, []);
});
test('silent INFO keeps existing screen-confirmed recovery eligibility without a font query', async () => {
  const f = fixture({infoMode: 'silent'}); await f.api.run();
  assert.deepEqual(f.state.commands, [1]); assert.ok(f.api.recovery());
});
test('update traffic during INFO cannot enable recovery or request fonts', async () => {
  const f = fixture({infoMode: 'update'}); await f.api.run();
  assert.deepEqual(f.state.commands, [1]); assert.equal(f.api.recovery(), null);
});
for (const point of [1, 50]) for (const mode of ['scan', 'write', 'disconnect', 'extra-port']) {
  test(`${mode} change during command ${point} cannot produce a stale diagnostic`, async () => {
    const f = fixture();
    f.state.onRead = cmd => {
      if (cmd !== point) return;
      if (mode === 'scan') f.api.invalidate();
      if (mode === 'write') f.api.startWrite();
      if (mode === 'disconnect') {f.link.lost = true; f.state.up.binding.lostPort = true;}
      if (mode === 'extra-port') f.state.extraPort = true;
    };
    await f.api.run();
    assert.deepEqual(f.state.commands, point === 1 ? [1] : [1, 50]);
    assert.deepEqual(f.state.logs, []);
    assert.equal(f.api.recovery(), null);
  });
}
