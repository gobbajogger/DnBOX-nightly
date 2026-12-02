// SPDX-License-Identifier: GPL-3.0-only
// Full-file preservation of the independently reviewed complete-package and
// SAFE MODE installer. Both publication paths consume this canonical snapshot.
import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFileSync, writeFileSync, mkdtempSync, mkdirSync, rmSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {fileURLToPath} from 'node:url';
import {renderInstaller, publicCatalog, copyInstallerRuntime, installerRuntimeFiles} from '../scripts/render-qualified-nightly.mjs';
import {buildProductSite} from '../scripts/build-product-site.mjs';

const root = fileURLToPath(new URL('../', import.meta.url));
const source = path => readFileSync(join(root, 'web/product-site', path));
const canonical = source('install/index.html').toString();
const catalog = JSON.parse(source('versions.json'));
const candidateSha256 = 'b4e43e0b294d23f11a827a6c81f593cdb6156750a9186e11ee4f5f19358113be';
const hash = value => createHash('sha256').update(value).digest('hex');
const sortKeys = value => Array.isArray(value) ? value.map(sortKeys) : value && typeof value === 'object'
  ? Object.fromEntries(Object.keys(value).sort().map(key => [key, sortKeys(value[key])])) : value;
function normalize(html) {
  return html.replace(/^const catalog = (.*);$/m, (_, json) =>
    'const catalog = ' + JSON.stringify(sortKeys(JSON.parse(json))) + ';');
}
function assertCanonicalRendered(html) {
  assert.equal(hash(normalize(html)), hash(normalize(canonical)), 'qualified output must preserve the entire reviewed installer');
}

test('canonical candidate is pinned and qualified rendering retains its complete bytes', () => {
  assert.equal(hash(canonical), candidateSha256);
  assertCanonicalRendered(renderInstaller(catalog));
  assert.deepEqual(publicCatalog(catalog), catalog);
});

test('product generation and qualified staging retain every installer dependency byte', t => {
  const base = join(root, '.output'); mkdirSync(base, {recursive: true});
  const output = mkdtempSync(join(base, 'installer-parity-'));
  const qualified = mkdtempSync(join(tmpdir(), 'qualified-installer-parity-'));
  t.after(() => {rmSync(output, {recursive: true, force: true}); rmSync(qualified, {recursive: true, force: true});});
  const beforePreview = readFileSync(join(root, 'docs/install/index.html'));
  buildProductSite({output});
  copyInstallerRuntime(qualified);
  writeFileSync(join(qualified, 'install/index.html'), renderInstaller(catalog));
  for (const path of installerRuntimeFiles) {
    const product = readFileSync(join(output, path)), staged = readFileSync(join(qualified, path));
    if (path === 'install/index.html') {
      assert.equal(hash(product), candidateSha256);
      assertCanonicalRendered(staged.toString());
    } else {
      assert.deepEqual(product, source(path), 'product ' + path);
      assert.deepEqual(staged, source(path), 'qualified ' + path);
    }
  }
  assert.deepEqual(readFileSync(join(root, 'docs/install/index.html')), beforePreview);
  assert.deepEqual(JSON.parse(readFileSync(join(root, 'docs/versions.json'))).versions, []);
});

test('full-file parity rejects loss of restoration, OPFS, error, recovery and restart protections', () => {
  const html = renderInstaller(catalog);
  for (const text of [
    'img.subarray(SLOT_HDR_LEN, SLOT_HDR_AREA).some(byte => byte !== 0xff) ? SLOT_HDR_AREA : SLOT_HDR_LEN',
    'navigator.storage.getDirectory()', 'function parseLoaderError(pkt)',
    'function recoveryFittabImage(image, files, pin)', 'pin.fittab_layout === "app-9be00"',
    'restartTicket, dev, up.ports().length === 1', 'receiptBuild: selectedInstallBuild(ver, pkg, chosenModel)',
    'const factoryData = hasFactoryData(image), defaultBreaks = recoveryChoice ? null : verifiedDownload?.defaultBreaks;',
  ]) {
    assert.ok(html.includes(text), text);
    assert.throws(() => assertCanonicalRendered(html.replace(text, 'REMOVED')), /entire reviewed installer/);
  }
});

test('catalog projection preserves complete and recovery revisions, pins and the stable default', () => {
  const projected = publicCatalog(catalog);
  assert.equal(projected.latest, 'nightly-94197fc8-dev');
  assert.equal(projected.versions.length, 42);
  assert.ok(projected.versions.some(v => v.version === 'nightly-f6ecccfc-complete-dev'));
  assert.equal(projected.versions.some(v => v.version === 'nightly-d42b9337-906-presets-dev'), false);
  const recovery = projected.versions.find(v => v.version === 'nightly-5d658f83-safe-mode-recovery-dev');
  assert.equal(recovery.test_build, true);
  assert.equal(recovery.display_version, '0.0.28.1');
  assert.equal(recovery.app_source_commit, 'f6ecccfc94d31d619ef95c6207f66472d46d3679');
  const pins = JSON.parse(canonical.match(/^const SAFE_MODE_RECOVERY_PACKAGES = Object.freeze\((.*)\);$/m)[1]);
  assert.deepEqual(pins.map(pin => pin.model).sort(), ['elite', 'pro']);
  for (const pin of pins) {
    assert.equal(pin.catalog_id, recovery.version);
    assert.equal(pin.source_commit, recovery.source_commit);
    assert.equal(pin.fittab_layout, 'app-9be00');
    assert.equal(pin.sha256, recovery.models[pin.model].sha256);
    assert.equal(pin.size, 857761);
  }
  const older = projected.versions.find(v => v.version === 'nightly-79280e76-dev');
  assert.equal(older.display_version, '0.0.25.1');
});


test('ordinary installer has no legacy recovery banner; contextual recovery remains', () => {
  const html = renderInstaller(catalog);
  assert.doesNotMatch(html, /nightly-recovery-notice|nightlyrecoverynotice/);
  assert.match(html, /id="safe-mode-recovery-panel"[^>]*\bhidden\b/);
  assert.ok(html.includes('id="safe-mode-recovery-note"'));
  assert.ok(html.includes('nightlyInstallHold(selection.version, selection.pkg)'));
  assert.ok(html.includes('The keyboard is already requesting update data. SAFE MODE recovery was not started.'));
});

test('the optional BREAK picker is permanently visible without a disclosure', () => {
  const html = renderInstaller(catalog);
  const picker = html.match(/<section\b[^>]*\bid="starting-breaks"[^>]*>[\s\S]*?<\/section>/)?.[0] ?? '';
  assert.match(picker, /aria-labelledby="breaks-title"/);
  assert.match(picker, /<h2\b[^>]*\bid="breaks-title"/);
  assert.match(picker, /id="sample-picker"/);
  assert.match(picker, /id="download-breaks" disabled/);
  assert.doesNotMatch(picker, /<(?:details|summary)\b/);
});
