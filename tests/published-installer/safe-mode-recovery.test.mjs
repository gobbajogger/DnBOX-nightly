import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
import {publishedArtifactPath} from './fixtures.mjs';

const page = readFileSync(new URL('../../web/product-site/install/index.html', import.meta.url), 'utf8');
const section = (from, to) => {
  const a = page.indexOf(from), b = page.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, `${from} .. ${to}`);
  return page.slice(a, b);
};
const hash = bytes => createHash('sha256').update(bytes).digest('hex');
const fail = (code, message) => Object.assign(new Error(message), {code});
const isOta = id => /^ota-/i.test(id.model);
const map = [[0xc2000, 65536], [0xd6000, 53248], [0xb3000, 32768]];
const upgrade = [0xf0, 0x22, 0x24, 0x35, 0x7f, 0xf7];
const hold = new Function(section('function nightlyInstallHold(', 'function hasVerifiedNightlySelection(') +
  'return nightlyInstallHold;')();
const recoverySource = section('function safeModeAppModel(', 'const $ =');
const updaterSource = section('  async install(image, product', '  // resume:');
const encodeHeader = header => [1, ...Array.from(header).flatMap(byte => [byte & 127, byte >> 7])];
const strictSlotRequest = new Function('ED', 'parseRequest',
  section('async function slotReq(', 'async function readSlotLayout(') + 'return slotReq;')([0xf0, 0x7d, 0x58, 0x30], () => null);
const packageTools = new Function(section('const BLOCKS = 20', 'const HS_QUERY') +
  'return {logicalImage,pkOpenController,pkSfc,pkStarts};')();
const extractFittab = new Function('pkOpenController', 'pkSfc', 'pkStarts', 'fail',
  section('function recoveryFittabImage(', '// Silence only offers') + 'return recoveryFittabImage;')(
    packageTools.pkOpenController, packageTools.pkSfc, packageTools.pkStarts, fail);

// Focused protocol fixtures exercise the real recovery and Updater orchestration.
// These synthetic bytes never enter the publication pin registry or touch hardware.
function fixture(model = 'elite', layout = 'external-102') {
  const name = model === 'elite' ? 'SMK-37 Elite' : 'SMK-37 Pro', product = name + '_900';
  const raw = Uint8Array.from({length: 1008}, (_, i) => i & 255), image = raw.slice(20);
  const loader = new Uint8Array([7, 6, 5, 4]), fittab = new Uint8Array(4096), xdata = new Uint8Array(8192);
  fittab.set(new TextEncoder().encode('FTB1')); fittab[8] = 0x93;
  xdata.set(new TextEncoder().encode('XXD1')); xdata[8] = 0x85;
  const bank = new Uint8Array(85380); bank.set(new TextEncoder().encode('S1PK'));
  const pkg = {product, size: raw.length, sha256: hash(raw), controller_strategy: 'bundled'};
  const version = {version: 'test-recovery-pin', source_commit: 'c'.repeat(40), models: {[model]: pkg}};
  const pin = {model, product, catalog_id: version.version, source_commit: version.source_commit,
    size: raw.length, sha256: pkg.sha256, loader_sha256: hash(loader), fittab_layout: layout};
  const flash = new Uint8Array(0x9d000).fill(255), key = 0x980f;
  flash.set(fittab, 0x9be00);
  packageTools.pkSfc(flash, 0x4000, flash.length - 0x4000, key);
  const input = {state: 'connected'}, output = {state: 'connected'};
  const state = {consent: true, editor: false, fitReply: encodeHeader(fittab.subarray(0, 16)),
    fontReply: encodeHeader(xdata.subarray(0, 16)),
    bankReply: encodeHeader(bank.subarray(0, 32)), map: map.map(([off, size]) => ({off, size})),
    controller: true, calls: [], writes: [], steps: [], onProbe() {}, onHash() {}, onStage1() {}, pins: [pin],
    files: {'ota.bin': loader, 'xdata.bin': xdata, ...(layout === 'external-102' ? {'fittab.bin': fittab} : {})}};
  const link = {input, output, lost: false, close() {}, send(bytes) {
    state.writes.push({stage: 'app', bytes}); return true;
  }};
  const device = {text: product, model: name, input, output};
  const observePort = new Function('safeModeRecoveryDevice',
    section('function observeSafeModeRecoveryPort(', 'function resetSafeModeRecovery(') +
    'return observeSafeModeRecoveryPort;')(device);
  const disconnectAndReconnect = () => {
    input.state = 'disconnected'; observePort({port: input}); input.state = 'connected';
  };
  const app = {id: {text: product, model: name}, link, name: 'Keyboard'};
  const otaLink = {close() {}, send(bytes) {state.writes.push({stage: 'loader', bytes}); return true;}};
  const ota = {id: {text: 'ota-' + product, model: 'ota-' + name}, link: otaLink};
  const returned = {id: {...app.id}, link: {close() {}, lost: false}};
  const deps = {
    SAFE_MODE_RECOVERY_PACKAGES: state.pins, nightlyInstallHold: hold, fail, IS_OTA: isOta,
    sha256Hex: async bytes => {state.onHash(bytes); return hash(bytes);}, productOf: () => product, logicalImage: bytes => bytes.slice(20),
    verifyBundledController: async () => {state.calls.push('controller'); if (!state.controller) throw new Error('bad controller');},
    packageSplitBank: async () => bank,
    packageXdata: () => state.files['xdata.bin'] || null,
    slotPackageFiles: () => state.files,
    pkOpenController: (_image, strict) => {assert.equal(strict, true); return {flash, key};},
    pkSfc: packageTools.pkSfc,
    SPLIT_SAMPLE_MAP: map, packageSlotMap: () => map.map(([off, size]) => ({off, size})),
    pkStarts: (bytes, off, text) => [...text].every((c, i) => bytes[off + i] === c.charCodeAt(0)),
    UPGRADE: upgrade,
    slotReq: async (port, cmd) => {
      state.calls.push(cmd);
      if (cmd === 1) {
        state.onProbe(port);
        if (state.editor) return [88, 48, 88];
        throw new Error('The keyboard did not answer (slot command 1).');
      }
      if (cmd === 50) {if (state.fontReply instanceof Error) throw state.fontReply; return state.fontReply;}
      if (cmd === 51) {if (state.fitReply instanceof Error) throw state.fitReply; return state.fitReply;}
      if (cmd === 52) return state.bankReply;
      throw new Error('Unexpected command ' + cmd);
    },
    readSlotLayout: async (_link, ms, tries, strict) => {
      state.calls.push(15); assert.equal(strict, true, 'Recovery must request strict sample-map framing');
      if (state.mapFrame) {
        const read = new Function('slotReq', 'parseInfo',
          section('async function readSlotLayout(', 'async function readSlotBytes(') + 'return readSlotLayout;')(
            strictSlotRequest, () => ({ext: true, slots: state.map}));
        return read({drain() {}, send: () => true, read: async () => state.mapFrame}, ms, tries, strict);
      }
      return {ext: true, slots: state.map};
    },
    flashMap: layout => layout.slots,
  };
  deps.verifyFactoryData = new Function('slotReq', 'findBytes',
    section('async function verifyFactoryData(', 'async function cancelInstallSnapshot(') + 'return verifyFactoryData;')(
      deps.slotReq, (bytes, text) => Buffer.from(bytes).indexOf(text));
  const fontSource = section('function parseXdataReply(', '// ED_FDATA');
  deps.verifyXdata = new Function('slotReq', 'fail', fontSource +
    'return typeof verifyXdata === "function" ? verifyXdata : undefined;')(deps.slotReq, fail);
  const api = new Function(...Object.keys(deps), recoverySource +
    'return {installSafeModeRecovery,safeModeRecoveryPin,safeModeAppModel,safeModeEditorUnavailable,verifyRecoveryFittab};')(...Object.values(deps));
  const U = new Function('IS_OTA', 'sameKeyboard', 'fail', 'sleep', 'packageSplitBank', 'UPGRADE', 'packageXdata', 'verifyXdata',
    'return class {' + updaterSource + '};')(isOta, (a, b) => a === b, fail, async () => {}, deps.packageSplitBank, upgrade,
      deps.packageXdata, deps.verifyXdata);
  const up = new U();
  Object.assign(up, {
    singlePort() {}, bind(dev) {this.binding = {input: dev.link.input, output: dev.link.output};},
    assertContinuous() {}, assertAdmitted() {if (!this.admitted?.()) throw fail('admission', 'Consent revoked');},
    find: async () => app,
    waitFor: async filter => filter(ota.id) ? ota : returned,
    serve: async (_link, _image, address) => {
      state.calls.push(address === 0xe0000000 ? 'stage1' : 'stage2');
      if (address === 0xe0000000) state.onStage1();
      return {finished: true};
    },
  });
  const hooks = {version, pkg, model, raw, device, confirmed: true, admitted: () => state.consent,
    step: (kind, value) => state.steps.push([kind, value])};
  const run = () => api.installSafeModeRecovery(up, image, product, hooks);
  return {state, pin, version, pkg, raw, image, input, output, link, device, app, ota, returned, up, hooks, api, run, fittab, disconnectAndReconnect};
}

for (const model of ['elite', 'pro']) for (const layout of ['external-102', 'app-9be00']) {
  test(model + ' ' + layout + ': explicit recovery stages the corrected loader and verifies all postflight data', async () => {
    const f = fixture(model, layout);
    const result = await f.run();
    assert.equal(result.recovery, true); assert.equal(result.move, null);
    assert.equal(f.up.verified, true);
    assert.deepEqual(f.state.writes, [{stage: 'app', bytes: upgrade}, {stage: 'loader', bytes: upgrade}]);
    assert.deepEqual(f.state.calls, ['controller', 1, 'stage1', 'stage2', 50, 51, 52, 15]);
    assert.equal(f.state.steps.at(-1)[0], 'done');
    assert.equal(f.state.calls.some(cmd => [11, 12, 13, 14, 48].includes(cmd)), false);
  });
}

const complete = JSON.parse(readFileSync(new URL('../../web/product-site/versions.json', import.meta.url), 'utf8'))
  .versions.find(version => version.version === 'nightly-f6ecccfc-complete-dev');
for (const model of ['elite', 'pro']) test(model + ': actual embedded FITTAB authenticates and decrypts across the block-address boundary', () => {
  const path = new URL(complete.models[model].pkg).pathname.replace(/^\/DnBOX-nightly/, '');
  const image = packageTools.logicalImage(new Uint8Array(readFileSync(publishedArtifactPath(path))));
  const decoded = packageTools.pkOpenController(image, true);
  assert.ok(decoded.area.length < 0x9be00 - 0x4000, 'FITTAB is beyond the nested app area');
  const expected = extractFittab(image, {}, {fittab_layout: 'app-9be00'});
  assert.equal(expected.length, 4096);
  assert.equal(hash(expected), '61843a9848fed7afe2551e1dbd1e0c9407c9cfbc4567a1e9da197b90fac589f8');
  assert.equal(Buffer.from(expected.subarray(0, 16)).toString('hex'), '465442316c0500000c7219010c721901');
  assert.equal(Buffer.from(expected.subarray(0x580, 0x590)).toString('hex'), '46545231b50900002e51b5bc2e51b5bc');
  assert.throws(() => extractFittab(image, {}, {}), /no approved FITTAB layout/);
  assert.throws(() => extractFittab(image, {'fittab.bin': expected}, {fittab_layout: 'app-9be00'}), /conflicting FITTAB layouts/);
  const corrupt = image.slice(); corrupt[decoded.off + 0x9be00 + 8] ^= 1;
  assert.throws(() => extractFittab(corrupt, {}, {fittab_layout: 'app-9be00'}), /CRC/);
});

const denials = [
  ['no screen confirmation', f => {f.hooks.confirmed = false;}],
  ['no firmware consent', f => {f.state.consent = false;}],
  ['wrong model', f => {f.device.model = 'SMK-37 Pro'; f.device.text = 'SMK-37 Pro_900';}],
  ['stock identity', f => {f.device.text = 'SMK-37 Elite_016';}],
  ['already-running update loader', f => {f.app.id = {...f.ota.id};}],
  ['empty pin registry', f => {f.state.pins.length = 0;}],
  ['arbitrary package digest', f => {f.pkg.sha256 = 'a'.repeat(64);}],
  ['arbitrary catalog revision', f => {f.version.version = 'another-revision';}],
  ['wrong source commit', f => {f.version.source_commit = 'b'.repeat(40);}],
  ['missing explicit FITTAB layout', f => {delete f.pin.fittab_layout;}],
  ['unrecognized FITTAB layout', f => {f.pin.fittab_layout = 'automatic';}],
  ['conflicting embedded and external FITTAB layouts', f => {f.pin.fittab_layout = 'app-9be00';}],
  ['absent external FITTAB does not imply embedded layout', f => {delete f.state.files['fittab.bin'];}],
  ['held original 0.0.28 revision', f => {f.pin.catalog_id = f.version.version = 'nightly-d42b9337-906-presets-dev';}],
  ['changed raw package bytes', f => {f.raw[99] ^= 1;}],
  ['changed logical bytes', f => {f.image[99] ^= 1;}],
  ['incorrect RAM-loader pin', f => {f.pin.loader_sha256 = '0'.repeat(64);}],
  ['controller validation failure', f => {f.state.controller = false;}],
  ['different MIDI input', f => {f.link.input = {state: 'connected'};}],
  ['different MIDI output', f => {f.link.output = {state: 'connected'};}],
  ['disconnected keyboard', f => {f.input.state = 'disconnected';}],
  ['editor answered: normal snapshot required', f => {f.state.editor = true;}],
  ['disconnect during probe', f => {f.state.onProbe = () => {f.link.lost = true;};}],
  ['connection replaced during probe', f => {f.state.onProbe = () => {f.link.output = {state: 'connected'};};}],
  ['observed disconnect during probe', f => {f.state.onProbe = () => {f.up.binding.lostPort = true;};}],
  ['consent removed during probe', f => {f.state.onProbe = () => {f.state.consent = false;};}],
  ['disconnect and reconnect during package hash', f => {f.state.onHash = f.disconnectAndReconnect;}],
  ['disconnect and reconnect during loader hash', f => {f.state.onHash = bytes => {if (bytes.length === 4) f.disconnectAndReconnect();};}],
  ['disconnect and reconnect before Updater.bind', f => {f.up.find = async () => {f.disconnectAndReconnect(); return f.app;};}],
];
for (const [name, change] of denials) test(name + ' denies recovery before UPGRADE', async () => {
  const f = fixture(); change(f);
  await assert.rejects(f.run());
  assert.deepEqual(f.state.writes, []);
  assert.equal(f.state.steps.some(([kind]) => kind === 'done'), false);
});

for (const [name, change] of [
  ['font missing', f => {f.state.fontReply.fill(0);}],
  ['font fallback despite matching header', f => {f.state.fontReply[0] = 0;}],
  ['font different', f => {f.state.fontReply[25] ^= 1;}],
  ['font malformed', f => {f.state.fontReply[2] = 2;}],
  ['font timeout', f => {f.state.fontReply = new Error('timeout');}],
  ['FITTAB missing', f => {f.state.fitReply[0] = 0;}],
  ['FITTAB different', f => {f.state.fitReply[1] ^= 1;}],
  ['FITTAB malformed', f => {f.state.fitReply[2] = 2;}],
  ['FITTAB timeout', f => {f.state.fitReply = new Error('timeout');}],
  ['factory bank missing', f => {f.state.bankReply[0] = 0;}],
  ['factory bank different', f => {f.state.bankReply[1] ^= 1;}],
  ['sample map different', f => {f.state.map[0].size++;}],
  ['sample map malformed terminator', f => {f.state.mapFrame = [0xf0, 0x7d, 0x58, 0x30, 15, 3, 0xf6];}],
  ['returned application wrong model', f => {f.returned.id = {model: 'SMK-37 Pro', text: 'SMK-37 Pro_900'};}],
  ['returned application wrong identity', f => {f.returned.id.text = 'SMK-37 Elite_016';}],
]) test(name + ' cannot report recovery complete', async () => {
  const f = fixture(); change(f);
  await assert.rejects(f.run());
  assert.equal(f.state.writes.length, 2);
  assert.equal(f.up.verified, false);
  assert.equal(f.state.steps.some(([kind]) => kind === 'done'), false);
});

test('expected reboot after the exact UPGRADE does not revoke recovery admission', async () => {
  const f = fixture(); f.state.onStage1 = f.disconnectAndReconnect;
  await f.run();
  assert.equal(f.device.upgradeSent, true); assert.notEqual(f.device.lostPort, true);
  assert.equal(f.up.verified, true); assert.equal(f.state.writes.length, 2);
});

test('a read-only editor timeout offers a choice but cannot start recovery without confirmation', async () => {
  const f = fixture();
  assert.equal(await f.api.safeModeEditorUnavailable(f.link), true);
  assert.deepEqual(f.state.writes, []);
  f.hooks.confirmed = false;
  await assert.rejects(f.run());
  assert.deepEqual(f.state.writes, []);
});

test('screen confirmation chooses the pinned revision and detected model automatically', () => {
  const f = fixture(), nodes = new Map(), events = new Map();
  const $ = key => {if (!nodes.has(key)) nodes.set(key, {checked: false, value: '', addEventListener: (_, fn) => events.set(key, fn)}); return nodes.get(key);};
  const counts = {loads: 0};
  const make = new Function('$', 'safeModeAppModel', 'safeModeRecoveryPin', 'versions', 'availableModels',
    'refreshModelUi', 'loadSelectedPackage', 'updateInstallGate', 'initialDevice', 't', 'ownerTestedRelease',
    'let safeModeRecoverySerial=0,safeModeRecoveryDevice=initialDevice,writing=false,chosenModel="pro";' +
    'function currentSelection(){const version=versions().find(v=>v.version===$("version").value);return {version,pkg:version?.models?.[chosenModel]};}' +
    section('function resetSafeModeRecovery(', '// Same exact firmware numeric codec') +
    'return {refreshSafeModeRecovery,currentSafeModeRecovery,resetSafeModeRecovery,getModel:()=>chosenModel};');
  const ui = make($, f.api.safeModeAppModel, f.api.safeModeRecoveryPin, () => [f.version], () => ['elite'],
    () => {}, () => {counts.loads++; $('devagree').checked = false;}, () => {}, f.device, key => key, () => false);
  ui.refreshSafeModeRecovery();
  assert.equal($('safe-mode-recovery-panel').hidden, false);
  assert.equal($('safe-mode-recovery').checked, false);
  assert.equal(ui.currentSafeModeRecovery(), null);
  $('safe-mode-recovery').checked = true;
  events.get('safe-mode-recovery')();
  assert.equal($('version').value, f.pin.catalog_id);
  assert.equal(ui.getModel(), 'elite'); assert.equal(counts.loads, 1);
  assert.equal(ui.currentSafeModeRecovery().pin, f.pin);
  assert.equal($('devagree').checked, false);
  ui.resetSafeModeRecovery(true);
  assert.equal($('safe-mode-recovery').checked, false);
  assert.equal($('safe-mode-recovery-panel').hidden, true);
  assert.equal(ui.currentSafeModeRecovery(), null);
});

for (const accessFails of [false, true]) test((accessFails ? 'MIDI access failure' : 'stage-1 failure') +
  ' consumes screen consent before any retry can reuse its UPGRADE marker', async () => {
  const nodes = new Map(), telemetry = {attempts: 0};
  const $ = key => {if (!nodes.has(key)) nodes.set(key, {checked: false, textContent: ''}); return nodes.get(key);};
  $('safe-mode-recovery').checked = true;
  const device = {input: {state: 'connected'}, output: {state: 'connected'}, upgradeSent: false};
  const deps = {
    $, hasFactoryData: () => true, getSampleWorkspace: () => null, getProjectWorkspace: () => null,
    midiAccess: async () => {if (accessFails) throw new Error('MIDI unavailable'); return {};},
    Updater: class {async find() {return null;} close() {}},
    installSafeModeRecovery: async (_up, _img, _product, hooks) => {
      telemetry.attempts++; hooks.device.upgradeSent = true;
      throw new Error('stage 1 failed after UPGRADE');
    },
    refreshSafeModeRecovery() {}, updateInstallGate() {}, led() {}, log() {}, sayK() {}, say() {},
    t: key => key, TEXT: {en: {}}, lang: 'en', stock: null, scan: async () => {},
  };
  const make = new Function(...Object.keys(deps), 'initialDevice',
    'let writing=false,workspaceActive=true,scanSerial=0,ctlLoadSerial=0,stockLoadSerial=0;' +
    'let safeModeRecoverySerial=0,safeModeRecoveryDevice=initialDevice;' +
    section('function observeSafeModeRecoveryPort(', 'function recoveryChoiceForDevice(') +
    section('async function run(img', '// Never ignore an Install press') +
    'const serial=safeModeRecoverySerial;' +
    'return {run,admitted:()=>safeModeRecoverySerial===serial&&safeModeRecoveryDevice===initialDevice&&$("safe-mode-recovery").checked,getDevice:()=>safeModeRecoveryDevice};');
  const api = make(...Object.values(deps), device);
  const opts = {factoryData: true, safeModeRecovery: {device}, admitted: api.admitted};
  await api.run(new Uint8Array(), 'SMK-37 Elite_900', opts);
  assert.equal(api.getDevice(), null);
  assert.equal($('safe-mode-recovery').checked, false);
  assert.equal(api.admitted(), false);
  device.input.state = 'disconnected'; device.input.state = 'connected';
  await api.run(new Uint8Array(), 'SMK-37 Elite_900', opts);
  assert.equal(telemetry.attempts, accessFails ? 0 : 1);
});

const codec = new Function('fail', section('function pack7(', 'function response(') +
  section('function parseLoaderError(', 'function parseIdentity(') + 'return {pack7,unpack7,parseLoaderError};')(fail);
const errorFrame = (code, version = 1) => {
  const body = [version, code & 255, code >>> 8 & 255, code >>> 16 & 255, code >>> 24 & 255];
  return [0xf0, ...codec.pack7([0, 0x59, 0x31, 5, 0, 0, ...body, ~body.reduce((a, b) => a + b, 0) & 255]), 0xf7];
};
test('terminal error decoder matches the actual native -20 golden SysEx', () => {
  const golden = [0xf0, 0, 0x32, 0x45, 0x29, 0, 0, 0x40, 0, 0x6c, 0x7f, 0x7f, 0x7f, 0x5f, 2, 0xf7];
  assert.deepEqual(errorFrame(-20), golden);
  assert.equal(codec.parseLoaderError(golden), -20);
  assert.equal(codec.parseLoaderError(errorFrame(-15)), -15);
  assert.equal(codec.parseLoaderError(upgrade), null);
});

test('ordinary app identity during OTA cannot turn queued update reads into SAFE MODE eligibility', async () => {
  const parseRequest = new Function('pack7', 'unpack7',
    section('function parseRequest(', '// Versioned terminal errors') + 'return parseRequest;')(codec.pack7, codec.unpack7);
  const body = [0, 0, 0, 0, 0, 64, 0, 0];
  const queued = [0xf0, ...codec.pack7([0, 0x59, 0x30, 8, 0, 0, ...body,
    ~body.reduce((a, b) => a + b, 0) & 255]), 0xf7];
  assert.equal(parseRequest(queued).len, 64);
  const slotReq = new Function('ED', 'parseRequest',
    section('async function slotReq(', 'async function readSlotLayout(') + 'return slotReq;')([0xf0, 0x7d, 0x58, 0x30], parseRequest);
  const probe = new Function('slotReq',
    section('async function safeModeEditorUnavailable(', 'async function verifyRecoveryFittab(') + 'return safeModeEditorUnavailable;')(slotReq);
  const sends = [], link = {lost: false, drain() {throw new Error('Recovery must not discard queued update reads');},
    send: bytes => {sends.push(bytes); return true;}, read: async () => queued};
  await assert.rejects(probe(link), /already requesting update data/);
  assert.equal(sends.length, 1); assert.equal(sends[0][4], 1);
  assert.notDeepEqual(sends[0], upgrade);
});
for (const [name, corrupt] of [
  ['checksum', p => {p[p.length - 2] ^= 1;}],
  ['padding', p => {p[p.length - 2] |= 0x40;}],
  ['extra data', p => {p.splice(-1, 0, 0);}],
  ['end framing', p => {p[p.length - 1] = 0;}],
  ['status data', p => {p[8] |= 0x80;}],
]) test('terminal ' + name + ' is rejected without success', () => {
  const frame = errorFrame(-20); corrupt(frame);
  assert.throws(() => codec.parseLoaderError(frame), e => e.code === 'badreq');
});
test('unsupported error version and nonnegative code cannot be completion tokens', () => {
  for (const frame of [errorFrame(-20, 2), errorFrame(0), errorFrame(1)])
    assert.throws(() => codec.parseLoaderError(frame), e => e.code === 'badreq');
});

test('terminal errors are read only from the selected stage-2 link', async () => {
  const U = new Function('parseLoaderError', 'parseRequest', 'fail', 'sleep',
    'return class {' + section('  async serve(link, image,', '  // full install:') + '};')(
      codec.parseLoaderError, () => null, fail, async () => {});
  for (const [stage, bound, expected] of [[0xf0000000, true, true], [0xe0000000, true, false], [0xf0000000, false, false]]) {
    const u = new U(); let reads = 0;
    const link = {lost: true, read: async () => reads++ === 0 ? errorFrame(-20) : null};
    u.loaderErrorLink = bound ? link : {}; u.singlePort = () => {};
    const result = u.serve(link, new Uint8Array(), stage, 1, () => {});
    if (expected) await assert.rejects(result, e => e.code === 'loaderrefused' && /protect your samples/.test(e.message));
    else assert.equal((await result).finished, false);
  }
});

test('normal backup branch, old-package hold, OPFS saving and no recovery restore remain present', () => {
  const run = section('async function run(img', '// Never ignore an Install press');
  assert.match(run, /opts\.safeModeRecovery\s*\? await installSafeModeRecovery[\s\S]*: await installKeepingSlots/);
  assert.match(run, /if \(ota && \(opts\.factoryData \|\| opts\.quickInstall\)\)/);
  assert.match(page, /saveStrict: saveVerifiedSlotBackup/);
  assert.doesNotMatch(recoverySource, /restoreMapped|beginInstallSnapshot|commitInstallSnapshot|saveVerifiedSlotBackup/);
  assert.match(section('function confirmWrite(', ' $("version")'), /No fresh sample backup can be made in SAFE MODE/);
  assert.match(section('function confirmWrite(', ' $("version")'), /automatically save and verify the sample backup/);
  assert.equal(hold({version: 'nightly-d42b9337-906-presets-dev'}, {sha256: 'other'}), true);
});

test('recovery confirmation takes priority over bundled BREAK and quick-install wording', async () => {
  const nodes = new Map();
  const $ = key => {if (!nodes.has(key)) nodes.set(key, {}); return nodes.get(key);};
  const confirmWrite = new Function('$', 'lastId', 't',
    section('let confirmPending = false;', ' $("version")') + 'return confirmWrite;')(
      $, {text: 'SMK-37 Elite_900'}, key => '[' + key + ']');
  const recovery = confirmWrite('SMK-37 Elite_900', true, true, true, true);
  assert.match($('inconfirmtext').textContent, /No fresh sample backup can be made in SAFE MODE/);
  assert.doesNotMatch($('inconfirmtext').textContent, /\[freshbreakconfirm\]|\[quickconfirm\]/);
  $('inconfirmno').onclick(); assert.equal(await recovery, false);
  const defaults = confirmWrite('SMK-37 Elite_900', true, false, true, false);
  assert.match($('inconfirmtext').textContent, /\[freshbreakconfirm\]/);
  $('inconfirmno').onclick(); assert.equal(await defaults, false);
  const quick = confirmWrite('SMK-37 Elite_900', false, true, false, false);
  assert.match($('inconfirmtext').textContent, /\[quickconfirm\]/);
  $('inconfirmno').onclick(); assert.equal(await quick, false);
});

for (const extra of [{quickInstall: true}, {defaultBreaks: [new Uint8Array(512)]}])
  test('mixed recovery options are refused before MIDI access: ' + Object.keys(extra)[0], async () => {
    const observed = [];
    const run = new Function('sayK', 'resetSafeModeRecovery', 'updateInstallGate',
      'let writing=false,workspaceActive=true;' +
      section('async function run(img', '// Never ignore an Install press') + 'return run;')(
        (code, text) => observed.push([code, text]), value => observed.push(['reset', value]), () => {});
    await run(new Uint8Array(), 'SMK-37 Elite_900', {safeModeRecovery: {}, ...extra});
    assert.match(observed[0][1], /cannot use quick install or bundled BREAK writes/);
    assert.deepEqual(observed[1], ['reset', true]);
  });
