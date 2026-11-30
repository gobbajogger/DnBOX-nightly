// Execute the shipped retention code with an in-memory OPFS boundary.
// A successful save must close and reread both the archive and any raw sidecar.
import assert from 'node:assert/strict';

export function sampleBackupStorage(page, {corrupt = false, failClose = false, available = true,
  validate = bytes => assert.equal(new TextDecoder().decode(bytes.subarray(0, 8)), 'X0XSLOTS')} = {}) {
  const store = new Map(), nodes = new Map(), events = [], operations = [];
  const crcStart = page.indexOf('let CRC_T = null;'), crcEnd = page.indexOf('function keySplit(', crcStart);
  const start = page.indexOf('function makeRawSlotArchive('), end = page.indexOf('async function run(img', start);
  assert.ok(crcStart >= 0 && crcEnd > crcStart && start >= 0 && end > start);
  const make = new Function('$', 'navigator', 'crypto', 'readArchive', 'saveSlotBackup', 'log',
    page.slice(crcStart, crcEnd) + page.slice(start, end) +
    '\nreturn {saveVerifiedSlotBackup,downloadLatestSampleBackup,downloadLatestRawSlotBackup};');
  function handle(name) {
    return {
      async createWritable() {
        let data;
        return {async write(bytes) { data = bytes.slice(); operations.push(['write', name]); },
          async close() {
            operations.push(['close', name]);
            if (failClose) throw Error('Storage full');
            if (corrupt === true || corrupt === 'raw' && name.endsWith('.json') || corrupt === 'archive' && !name.endsWith('.json')) data[7] ^= 1;
            store.set(name, data);
          }, async abort() { operations.push(['abort', name]); }};
      },
      async getFile() {
        operations.push(['read', name]);
        const bytes = store.get(name);
        if (!bytes) throw Error('Missing file');
        return {size: bytes.length, arrayBuffer: async () => bytes.slice().buffer};
      },
    };
  }
  const folder = {async getFileHandle(name, options = {}) {
    if (!options.create && !store.has(name)) throw Error('Missing file');
    return handle(name);
  }, async removeEntry(name) { operations.push(['remove', name]); store.delete(name); },
  async *entries() { for (const name of store.keys()) yield [name, {kind: 'file', ...handle(name)}]; }};
  const nav = available ? {storage: {getDirectory: async () => ({getDirectoryHandle: async () => folder})}} : {};
  const $ = id => { if (!nodes.has(id)) nodes.set(id, {}); return nodes.get(id); };
  let sequence = 0;
  const crypto = {randomUUID: () => `00000000-0000-4000-8000-${String(++sequence).padStart(12, '0')}`};
  const newPage = () => make($, nav, crypto, validate, async (bytes, name) => events.push([bytes, name]), () => {});
  return {api: newPage(), newPage, store, events, operations, nodes};
}
