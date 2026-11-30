// SPDX-License-Identifier: GPL-3.0-only
// JavaScript port of package_data in install/tests/safe-mode-recovery-browser.py.
// Raw bytes are fetched and SHA-256 checked by bootstrap.js before this runs.
function packageData(raw) {
  const logical = new Uint8Array(raw.length - 20);
  for (let i = 0; i < 20; i++) logical.set(raw.subarray(i * 48, i * 48 + 47), i * 47);
  logical.set(raw.subarray(960), 940);
  function decode(data) {
    const out = Uint8Array.from(data);
    let key = 65535;
    for (let i = 0; i < out.length; i++) {
      out[i] ^= key & 255;
      key = ((key << 1) ^ (key & 0x8000 ? 0x1021 : 0)) & 65535;
    }
    return out;
  }
  const view = data => new DataView(data.buffer, data.byteOffset, data.byteLength);
  const head = view(decode(logical.subarray(0, 64)));
  const entries = new Map();
  for (let i = 0; i < head.getUint16(8, true); i++) {
    const e = view(decode(logical.subarray(64 + 80 * i, 144 + 80 * i)));
    const type = e.getUint16(0, true), offset = e.getUint32(8, true), size = e.getUint32(12, true);
    if (offset + size > logical.length) throw Error('Fixture entry outside package');
    entries.set(type, [offset, logical.subarray(offset, offset + size)]);
  }
  const header = [[0, 512], [512, 512]];
  const [otaOffset, ota] = entries.get(100);
  const bodyLength = view(ota).getUint32(8, true);
  const stage1 = [...header, [otaOffset, 512], [otaOffset, 512]];
  for (let i = 0; i < bodyLength; i += 512) stage1.push([otaOffset + 32 + i, Math.min(512, bodyLength - i)]);
  stage1.push([0xE0000000, 8]);
  function chunks(type) {
    const [offset, data] = entries.get(type);
    if (data.length % 512) throw Error('Unaligned fixture entry');
    const out = [];
    for (let i = 0; i < data.length; i += 512) out.push([offset + i, 512]);
    return out;
  }
  const stage2 = [...header, [entries.get(0)[0] + 0x4000, 32]];
  for (const type of [101, 102, 105, 104]) stage2.push(...chunks(type));
  for (let i = 0x4000; i < 0x9D000; i += 512) stage2.push([entries.get(0)[0] + i, 512]);
  for (const type of [101, 102, 105, 104]) stage2.push(...chunks(type), ...chunks(type));
  stage2.push([0xF0000000, 8]);
  if (stage1.length !== 22 || stage2.length !== 1804) throw Error('Fixture request-count mismatch');
  const pair7 = data => Array.from(data).flatMap(b => [b & 127, b >> 7]);
  const info = [3, 64, ...Array(9).fill(0), 0x58, 1];
  for (const [offset, size] of [[0xC2000, 0x10000], [0xD6000, 0xD000], [0xB3000, 0x8000]]) {
    for (const n of [offset / 4096, size / 4096, 0]) info.push(n & 127, n >> 7);
  }
  return {logical, stage1, stage2, replies: {
    '15': info,
    '51': [1, ...pair7(entries.get(102)[1].subarray(0, 16))],
    '52': [1, ...pair7(entries.get(104)[1].subarray(0, 32))]
  }};
}
