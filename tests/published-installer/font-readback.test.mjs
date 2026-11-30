import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {publishedArtifactPath} from './fixtures.mjs';

// Exercise the code actually shipped in install/index.html, not the firmware
// repository's separate updater module, which already had this check.
const page = readFileSync(new URL('../../web/product-site/install/index.html', import.meta.url), 'utf8');
const section = (from, to) => {
  const a = page.indexOf(from), b = page.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${from} .. ${to}`);
  return page.slice(a, b);
};
const tools = new Function(section('const BLOCKS = 20', 'const HS_QUERY') +
  'return {logicalImage,packageSplitBank,pkEnc,pkCrc16,pkU16,pkU32,pkPut16,' +
  'packageXdata: typeof packageXdata === "function" ? packageXdata : undefined};')();
const catalog = JSON.parse(readFileSync(new URL('../../web/product-site/versions.json', import.meta.url), 'utf8'));
const fail = (code, message, detail = '') => Object.assign(new Error(message), {code, detail});
const isOta = id => /^ota-/i.test(id.model);
const slotReq = new Function('ED', 'parseRequest',
  section('async function slotReq(', 'async function readSlotLayout(') + 'return slotReq;')(
    [0xf0, 0x7d, 0x46, 0x4c], () => null);
const verifySource = section('function parseXdataReply(', '// ED_FDATA');
const verifyXdata = new Function('slotReq', 'fail', verifySource +
  'return typeof verifyXdata === "function" ? verifyXdata : undefined;')(slotReq, fail);
const Updater = new Function('packageSplitBank', 'packageXdata', 'verifyXdata',
  'IS_OTA', 'sameKeyboard', 'fail', 'sleep', 'UPGRADE',
  section('class Updater {', '// SPDX-License-Identifier: GPL-3.0-only') + 'return Updater;')(
    tools.packageSplitBank, tools.packageXdata, verifyXdata, isOta, (a, b) => a === b,
    fail, async () => {}, [0xf0, 0x22, 0x24, 0x35, 0x7f, 0xf7]);

function packageFor(model, version = '0.0.30') {
  const entry = catalog.versions.find(v => v.display_version === version);
  const pkg = entry.models[model];
  const path = new URL(pkg.pkg).pathname.replace(/^\/DnBOX-nightly/, '');
  const image = tools.logicalImage(new Uint8Array(readFileSync(publishedArtifactPath(path))));
  const header = image.slice(0, 64); tools.pkEnc(header, 0, 64);
  const entries = Array.from({length: tools.pkU16(header, 8)}, (_, i) => {
    const entry = image.slice(64 + i * 80, 144 + i * 80); tools.pkEnc(entry, 0, 80);
    return {index: i, entry, type: tools.pkU16(entry, 0), off: tools.pkU32(entry, 8), size: tools.pkU32(entry, 12)};
  });
  const font = entries.find(e => e.type === 101);
  return {image, header, entries, font, expected: font ? image.slice(font.off, font.off + font.size) : null, product: pkg.product};
}

const encodeReply = (ok, header) => [ok, ...Array.from(header).flatMap(b => [b & 127, b >> 7])];
function fixture(model = 'elite', mode = 'valid', version = '0.0.30') {
  const pkg = packageFor(model, version), state = {commands: [], steps: [], postflight: 0, stages: []};
  let reply = encodeReply(1, pkg.expected?.subarray(0, 16) || new Uint8Array(16));
  if (mode === 'missing') reply = encodeReply(0, new Uint8Array(16));
  if (mode === 'fallback') reply[0] = 0; // Matching bytes are insufficient when firmware rejected its font.
  if (mode === 'wrong') reply[25] ^= 1; // A different build ID.
  if (mode === 'short') reply.pop();
  if (mode === 'high-bit') reply[2] = 2;
  if (mode === 'non-midi') reply[1] = 128;
  const queue = [], link = {
    lost: false, close() {}, drain() {queue.length = 0;},
    send(bytes) {
      state.commands.push(bytes[4]);
      assert.deepEqual(bytes, [0xf0, 0x7d, 0x46, 0x4c, 50, 0xf7]);
      if (mode === 'disconnected') return false;
      if (mode !== 'silent') queue.push([0xf0, 0x7d, 0x46, 0x4c, 50, ...reply, mode === 'framing' ? 0xf6 : 0xf7]);
      return true;
    },
    async read() {state.onRead?.(link); return queue.shift() || null;},
  };
  const modelName = pkg.product.split('_')[0];
  const app = {id: {text: pkg.product, model: modelName}, link, name: 'Keyboard'};
  const transport = {close() {}, send: () => true};
  const before = {...app, link: transport};
  const ota = {id: {text: 'ota-' + pkg.product, model: 'ota-' + modelName}, link: transport};
  // Only hardware discovery, transport and time are replaced. The shipped
  // install/resume, font request, reply decoder and completion methods run.
  const up = Object.create(Updater.prototype);
  Object.assign(up, {
    singlePort() {if (state.extraPort) throw fail('ambiguous', 'Another keyboard appeared');},
    bind() {}, assertContinuous() {}, assertAdmitted() {},
    find: async filter => [before, ota].find(d => filter(d.id)),
    waitFor: async filter => [ota, app].find(d => filter(d.id)),
    serve: async (_link, _image, address) => {state.stages.push(address); return {finished: true};},
  });
  const step = kind => state.steps.push(kind);
  const run = () => up.install(pkg.image, pkg.product, step, async () => {}, () => true,
    async () => {state.postflight++;});
  const resume = () => up.resume(pkg.image, step, pkg.product, () => true);
  return {pkg, state, up, run, resume};
}

for (const model of ['elite', 'pro']) {
  for (const mode of ['missing', 'fallback', 'wrong', 'short', 'high-bit', 'non-midi', 'framing', 'silent', 'disconnected']) {
    test(`${model}: ${mode} font reply cannot report a completed install`, async () => {
      const f = fixture(model, mode);
      await assert.rejects(f.run(), error => {
        assert.equal(error.code, 'xdata');
        assert.match(error.detail, /ED_XDATA status=/);
        assert.match(error.detail, /observed_header=/);
        const expectedHex = Array.from(f.pkg.expected.subarray(0, 16), b => b.toString(16).padStart(2, '0')).join(' ');
        assert.ok(error.detail.includes('expected_header=' + expectedHex));
        return true;
      });
      assert.equal(f.up.verified, false);
      assert.equal(f.state.steps.includes('done'), false);
      assert.equal(f.state.postflight, 0, 'font failure precedes optional sample writes');
      assert.ok(f.state.commands.includes(50));
    });
  }
  test(`${model}: exact accepted font header permits the remaining postflight and done`, async () => {
    const f = fixture(model);
    assert.equal(await f.run(), f.pkg.product);
    assert.equal(f.up.verified, true);
    assert.deepEqual(f.state.commands, [50]);
    assert.equal(f.state.postflight, 1);
    assert.equal(f.state.steps.at(-1), 'done');
  });
  test(`${model}: corrupt packaged XDATA is refused before any update stage`, async () => {
    const f = fixture(model);
    f.pkg.image[f.pkg.font.off + 32] ^= 1;
    await assert.rejects(f.run(), /xdata.*CRC/i);
    assert.deepEqual(f.state.stages, []);
    assert.equal(f.state.steps.includes('done'), false);
  });
  test(`${model} 0.0.31: exact accepted font header permits postflight and done`, async () => {
    const f = fixture(model, 'valid', '0.0.31');
    assert.equal(f.pkg.expected?.length, 0x2000, 'the actual 0.0.31 package contains its font region');
    assert.equal(await f.run(), f.pkg.product);
    assert.equal(f.up.verified, true);
    assert.deepEqual(f.state.commands, [50]);
    assert.equal(f.state.postflight, 1);
    assert.ok(f.state.steps.includes('fontcheck'));
    assert.equal(f.state.steps.at(-1), 'done');
  });
  test(`${model} 0.0.31: fallback with a matching font header cannot report success`, async () => {
    const f = fixture(model, 'fallback', '0.0.31');
    assert.equal(f.pkg.expected?.length, 0x2000, 'the actual 0.0.31 package contains its font region');
    const expectedHex = Array.from(f.pkg.expected.subarray(0, 16), b => b.toString(16).padStart(2, '0')).join(' ');
    await assert.rejects(f.run(), error => {
      assert.equal(error.code, 'xdata');
      assert.match(error.detail, /ED_XDATA status=0;/);
      assert.ok(error.detail.includes('observed_header=' + expectedHex));
      assert.ok(error.detail.includes('expected_header=' + expectedHex));
      return true;
    });
    assert.deepEqual(f.state.commands, [50]);
    assert.equal(f.up.verified, false);
    assert.equal(f.state.postflight, 0, 'fallback stops before optional sample writes');
    assert.equal(f.state.steps.includes('done'), false);
  });
}

test('font-bearing legacy resume requires the same font acceptance', async () => {
  const f = fixture('elite', 'fallback', '0.0.27');
  await assert.rejects(f.resume(), error => error.code === 'xdata');
  assert.equal(f.up.verified, false);
  assert.equal(f.state.steps.includes('done'), false);
});

for (const mode of ['disconnect', 'extra-port']) test(`font-only completion rejects ${mode} during readback`, async () => {
  const f = fixture('elite', 'valid', '0.0.27');
  f.state.onRead = link => {if (mode === 'disconnect') link.lost = true; else f.state.extraPort = true;};
  await assert.rejects(f.resume(), error => ['noreturn', 'ambiguous', 'lost'].includes(error.code));
  assert.equal(f.up.verified, false);
  assert.equal(f.state.steps.includes('done'), false);
});

test('packages without a type-101 record keep the existing completion behavior', async () => {
  const f = fixture('elite', 'silent', '0.0.26');
  assert.equal(f.pkg.font, undefined, 'the stable package has no external font entry');
  assert.equal(await f.run(), f.pkg.product);
  assert.equal(f.up.verified, true);
  assert.deepEqual(f.state.commands, []);
});
