// SPDX-License-Identifier: GPL-3.0-only
// Bluetooth MIDI admission: the firmware advertises "<SMK_MODEL>-XXXX" over BLE
// (firmware/src/ble/ble_glue.h ble_addr_of; "SMK-37 Elite-" / "SMK-37 Pro-" in the native-fd14
// images), not "DnBOX". Remote must take that port with the same DNR3 SysEx as USB, keep the
// one-DnBOX rule, never take other MIDI devices, and stay Draft until HELLO answers.
import assert from 'node:assert/strict';
import test from 'node:test';
import {mountDnr3Link, isDnboxPortName} from '../../web/product-site/remote/dnr3-link.mjs';
import {decodeRequest} from '../../web/product-site/remote/dnr3.mjs';

globalThis.__DNBOX_MIDI_TIMEOUT = 20;

const DNBOX = [
  'DnBOX 0.0.31 SMK-37 Elite',          // USB product name (usb_product_name.h)
  'DnBOX 0.0.31 SMK-37 Pro',
  'SMK-37 Elite-1A2B',                   // BLE advertised name, as macOS / Windows show it
  'SMK-37 Pro-00FF',
  'SMK-37 Pro-C3D4 Bluetooth',           // Linux BlueZ/ALSA style suffix
  'SMK-37 Elite-9E0A:0',
];
const OTHER = [
  'SMC-Mixer', 'SMK-37 Pro', 'SMK-37 Elite', 'SMK-37 Pro_900', 'SMK-37 Elite_900',
  'SMK-37 Pro-1A2', 'SMK-37 Pro-1A2BC', 'SMK-37 Pro-1a2b', 'SMK-25 Pro-1A2B', 'MKE-P37-1A2B',
  'XSMK-37 Pro-1A2B', 'Arturia KeyStep 37', 'IAC Driver Bus 1', 'Midi Through Port-0', '', undefined,
];

test('the advertised BLE name of Elite and Pro is a DnBOX port, as the USB name is', () => {
  for (const n of DNBOX) assert.equal(isDnboxPortName(n), true, n);
});
test('other MIDI devices, the model alone and malformed suffixes are not', () => {
  for (const n of OTHER) assert.equal(isDnboxPortName(n), false, String(n));
});

function port(name, sent) {
  return {name, state: 'connected', async open() {}, addEventListener() {}, removeEventListener() {},
    send(b) { sent.push([name, [...b]]); }};
}
function mount(names) {
  const sent = [];
  const inputs = new Map(names.map((n, i) => [`i${i}`, port(n, sent)]));
  const outputs = new Map(names.map((n, i) => [`o${i}`, port(n, sent)]));
  const nav = {async requestMIDIAccess() { return {inputs, outputs}; }};
  const nodes = new Map(['connect', 'conn-state', 'draft-project-label', 'connection-result',
    'connection-message', 'close-connection'].map(id => [id, {dataset: {}, setAttribute(k, v) { this[k] = v; },
    addEventListener(k, fn) { this[k] = fn; }, focus() {}}]));
  const get = id => nodes.get(id);
  return {link: mountDnr3Link({document: {getElementById: get}, navigator: nav}), get, sent};
}

test('a lone Bluetooth DnBOX gets the same DNR3 HELLO as USB and stays Draft without a reply', async () => {
  const usb = mount(['DnBOX 0.0.31 SMK-37 Pro', 'Arturia KeyStep 37']);
  const ble = mount(['SMK-37 Pro-1A2B', 'Arturia KeyStep 37']);
  await usb.link.connect(); await ble.link.connect();
  for (const s of [usb, ble]) {
    assert.ok(s.sent.length >= 1);
    assert.deepEqual(s.sent[0][1].slice(0, 4), [0xF0, 0x7D, 0x44, 0x4E]);
    assert.ok(s.sent.every(([n]) => n !== 'Arturia KeyStep 37'), 'nothing goes to another device');
    assert.equal(s.link.connected(), false);
    assert.equal(s.get('conn-state').textContent, 'Draft · no reply');
  }
  assert.ok(ble.sent.every(([n]) => n === 'SMK-37 Pro-1A2B'));
  const exchanges = sent => sent.map(([, bytes]) => {
    const {op,fields} = decodeRequest(bytes);
    return {op,fields};
  });
  assert.deepEqual(exchanges(ble.sent),exchanges(usb.sent),'same request fields over BLE and USB');
});

test('no DnBOX: other devices only, nothing is sent', async () => {
  const s = mount(['SMC-Mixer', 'SMK-37 Pro', 'Arturia KeyStep 37']);
  await s.link.connect();
  assert.deepEqual(s.sent, []);
  assert.equal(s.link.connected(), false);
  assert.equal(s.get('conn-state').textContent, 'Draft · no DnBOX found');
  assert.match(s.get('connection-message').textContent, /USB.*Bluetooth MIDI/);
  assert.doesNotMatch(s.get('connection-message').textContent, /Connect it over USB, then/);
});

test('one-DnBOX safety: USB and Bluetooth at once, or two units, is refused', async () => {
  for (const names of [['DnBOX 0.0.31 SMK-37 Pro', 'SMK-37 Pro-1A2B'], ['SMK-37 Pro-1A2B', 'SMK-37 Elite-3C4D']]) {
    const s = mount(names);
    await s.link.connect();
    assert.deepEqual(s.sent, []);
    assert.equal(s.link.connected(), false);
    assert.equal(s.get('conn-state').textContent, 'Draft · one DnBOX only');
    assert.match(s.get('connection-message').textContent, /just one DnBOX, over USB or Bluetooth MIDI/);
  }
});
