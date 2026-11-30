// SPDX-License-Identifier: GPL-3.0-only
// JavaScript port of package_data in install/tests/safe-mode-recovery-browser.py.
// Raw bytes are fetched and SHA-256 checked by bootstrap.js before this runs.
function packageData(raw) {
  const logical = new Uint8Array(raw.length - 20);
  for (let i = 0; i < 20; i++) logical.set(raw.subarray(i * 48, i * 48 + 47), i * 47);
  logical.set(raw.subarray(960), 940);
  function decode(data, key = 65535) {
    const out = Uint8Array.from(data);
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
  for (const type of [101, 102, 105, 104]) if (entries.has(type)) stage2.push(...chunks(type));
  for (let i = 0x4000; i < 0x9D000; i += 512) stage2.push([entries.get(0)[0] + i, 512]);
  for (const type of [101, 102, 105, 104]) if (entries.has(type)) stage2.push(...chunks(type), ...chunks(type));
  stage2.push([0xF0000000, 8]);
  const guard_after = 3 + [101, 102].filter(t => entries.has(t)).reduce((n, t) => n + chunks(t).length, 0);
  if (stage1.length !== 22 || stage2.length !== (entries.has(102) ? 1804 : 1780)) throw Error('Fixture request-count mismatch');
  let fittab = entries.get(102)?.[1];
  if (!fittab) {
    const flash = entries.get(0)[1], isd = decode(flash.subarray(64, 96));
    const keyOffset = view(isd).getUint32(4, true), keyData = flash.subarray(keyOffset, keyOffset + 32);
    let threshold = Array.from(keyData.subarray(0, 16)).reduce((a, b) => a + b, 0) & 255;
    threshold = threshold >= 224 ? 170 : threshold <= 16 ? 85 : threshold;
    let key = 0;
    for (let i = 0; i < 16; i++) if ((keyData[16 + i] ^ keyData[15 - i]) < threshold) key |= 1 << i;
    fittab = new Uint8Array(4096);
    for (let i = 0; i < 4096; i += 32)
      fittab.set(decode(flash.subarray(0x9BE00 + i, 0x9BE00 + i + 32), key ^ ((0x97E00 + i) >> 2)), i);
  }
  if (String.fromCharCode(...fittab.subarray(0, 4)) !== 'FTB1' ||
      String.fromCharCode(...fittab.subarray(0x580, 0x584)) !== 'FTR1') throw Error('Fixture FITTAB mismatch');
  const pair7 = data => Array.from(data).flatMap(b => [b & 127, b >> 7]);
  const info = [3, 64, ...Array(9).fill(0), 0x58, 1];
  for (const [offset, size] of [[0xC2000, 0x10000], [0xD6000, 0xD000], [0xB3000, 0x8000]]) {
    for (const n of [offset / 4096, size / 4096, 0]) info.push(n & 127, n >> 7);
  }
  return {logical, stage1, stage2, guard_after, replies: {
    '15': info,
    '51': [1, ...pair7(fittab.subarray(0, 16))],
    '52': [1, ...pair7(entries.get(104)[1].subarray(0, 32))]
  }};
}
