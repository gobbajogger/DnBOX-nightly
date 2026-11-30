// SPDX-License-Identifier: GPL-3.0-only
// The published complete package supplies its two exact BREAK images. Exercise
// the real guarded writer; SAFE MODE recovery must never enter that writer.
import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {imagesFor, STARTING_BREAK_IDS} from '../web/product-site/starting-break-install.mjs';

const site = new URL('../web/product-site/', import.meta.url);
const html = readFileSync(new URL('install/index.html', site), 'utf8');
const slice = (from, to) => {
  const a = html.indexOf(from), b = html.indexOf(to, a + from.length);
  assert.ok(a >= 0 && b > a, from); return html.slice(a, b);
};
const contract = JSON.parse(readFileSync(new URL('sample-contract.json', site), 'utf8'));
const zones = Object.fromEntries(contract.assets.map(asset => [asset.id, {frames: asset.frames,
  adpcm: Uint8Array.from(readFileSync(new URL(`assets/starting-breaks/${asset.id}.adpcm`, site)))}]));
const images = [...imagesFor(STARTING_BREAK_IDS, zones).values()];
const slotmap = [[0xc2000, 65536], [0xd6000, 53248], [0xb3000, 32768]];

function fixture({occupied = false, nonerased = false, failWrite = false, badReadback = false, already = false, custom = false} = {}) {
  const writes = [], layout = {ext: true, count: 3, slots: slotmap.map(([off, size], k) => ({off, size,
    nz: already ? (k === 0 ? 3 : k === 1 ? 2 : 1) : occupied && k === 0 ? 1 : 0,
    used: already || occupied && k === 0 ? 1 : 0}))};
  const bytes = already ? images.map((image, k) => custom && k === 1 ? image.map((b, i) => i === 512 ? b ^ 1 : b) : image) : [null, null];
  const read = async (_link, k, off, n, _progress, strict) => {
    assert.equal(strict, true);
    if (bytes[k]) return bytes[k].slice(off, off + n).map((b, i) => badReadback && writes.length && i === 512 ? b ^ 1 : b);
    return new Uint8Array(n).fill(nonerased && k === 2 ? 42 : 255);
  };
  const write = async (_link, k, image, _progress, strict) => {
    assert.equal(strict, true);
    if (failWrite) throw Error('sample write failed');
    writes.push(k); bytes[k] = image; layout.slots[k].nz = k === 0 ? 3 : 2; layout.slots[k].used = 1;
  };
  const api = new Function('readSlotLayout', 'readSlotBytes', 'writeSlotImage', 'SPLIT_SAMPLE_MAP', 'SLOT_HDR_AREA', 'fail',
    slice('async function requireFreshBreakSlots(', 'async function installKeepingSlots(') + 'return {requireFreshBreakSlots,installDefaultBreaks};')(
      async () => layout, read, write, slotmap, 512,
      (code, message, detail) => Object.assign(new Error(message), {code, detail}));
  return {writes, layout, run: (admitted = () => true) => api.installDefaultBreaks({}, images, admitted)};
}

test('bundled BREAKs write only slots1 and2 and verify each complete image', async () => {
  const f = fixture(); await f.run(); assert.deepEqual(f.writes, [0, 1]);
});
for (const config of [{occupied: true}, {nonerased: true}]) test('existing or non-erased samples are preserved: ' + JSON.stringify(config), async () => {
  const f = fixture(config); await assert.rejects(f.run()); assert.deepEqual(f.writes, []);
});
test('direct default writer refuses occupied slots; preservation uses the separate readback path', async () => {
  const same = fixture({already: true}); await assert.rejects(same.run()); assert.deepEqual(same.writes, []);
  const custom = fixture({already: true, custom: true}); await assert.rejects(custom.run()); assert.deepEqual(custom.writes, []);
});
test('revoked consent, changed layout and write failures cannot complete', async () => {
  const revoked = fixture(); await assert.rejects(revoked.run(() => false)); assert.deepEqual(revoked.writes, []);
  const changed = fixture(); changed.layout.slots[1].size++; await assert.rejects(changed.run()); assert.deepEqual(changed.writes, []);
  const failed = fixture({failWrite: true}); await assert.rejects(failed.run(), /sample write failed/); assert.deepEqual(failed.writes, []);
});
test('failed first readback does not write the second slot', async () => {
  const f = fixture({badReadback: true}); await assert.rejects(f.run(), /readback differs/); assert.deepEqual(f.writes, [0]);
});
test('only a normal backed-up complete install may request the bundled writes', () => {
  const normal = slice('async function installKeepingSlots(', '// Release-owned exact pins.');
  assert.match(normal, /defaults && \(!split \|\| !strict\)/);
  assert.ok(normal.indexOf('saveStrict') < normal.indexOf('installBundledBreaksSafely'));
  assert.ok(normal.indexOf('verifyFactoryData') < normal.indexOf('installBundledBreaksSafely'));
  const recovery = slice('async function installSafeModeRecovery(', 'const $ =');
  assert.doesNotMatch(recovery, /installDefaultBreaks|writeSlotImage|restoreMapped/);
  const click = slice('$("go").addEventListener("click"', '$("stockgo").addEventListener');
  assert.match(click, /defaultBreaks = recoveryChoice \? null : verifiedDownload\?\.defaultBreaks/);
  assert.match(slice('async function run(img', '// Never ignore an Install press'), /opts\.safeModeRecovery && \(opts\.quickInstall \|\| opts\.defaultBreaks\)/);
  assert.doesNotMatch(readFileSync(new URL('install.mjs', site), 'utf8'), /dnboxStartingBreaks|fillChosen/);
});
