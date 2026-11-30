import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {runInNewContext} from 'node:vm';
import {sampleBackupStorage} from '../fixtures/sample-backup-storage.mjs';

const page = readFileSync(new URL('../../web/product-site/install/index.html', import.meta.url), 'utf8');
const begin = page.indexOf('const BLOCKS = 20'), end = page.indexOf('const $ = (id)', begin);
const api = runInNewContext(page.slice(begin, end) +
  '\n({backupSlots,splitBackupFits,installBundledBreaksSafely,pack78,crc32})',
  {TextEncoder, TextDecoder, crypto: globalThis.crypto, setTimeout, clearTimeout});
const map = [[0xc2000, 65536], [0xd6000, 53248], [0xb3000, 32768]];
const u14 = n => [n & 127, n >>> 7];
const archive = new TextEncoder().encode('X0XSLOTS123456789012345');
function device({opaque = true, wrongAddress = false} = {}) {
  const slots = map.map(([, size]) => new Uint8Array(size).fill(255));
  if (opaque) { slots[0].fill(0, 0, 512); slots[0][1031] = 42; }
  const commands = [];
  let reply;
  const link = {drain() { reply = null; }, async read() { const r = reply; reply = null; return r; },
    send(frame) {
      const cmd = frame[4], args = frame.slice(5, -1); commands.push(cmd);
      let bytes;
      if (cmd === 15) bytes = [3, 32, ...Array(9).fill(0), 0x58, 1,
        ...map.flatMap(([off, size]) => [...u14(off / 4096), ...u14(size / 4096), 0, 0])];
      else if (cmd === 16) {
        const offset = args[1] | args[2] << 7 | args[3] << 14;
        const address = args.slice(0, 4); if (wrongAddress) address[0] ^= 1;
        bytes = [...address, ...api.pack78(slots[args[0]].slice(offset, offset + args[4] * 2))];
      } else throw Error('Unexpected write command ' + cmd);
      reply = [0xf0, 0x7d, 0x46, 0x4c, cmd, ...bytes, 0xf7]; return true;
    }};
  return {link, slots, commands};
}

test('scanner-empty non-erased data is backed up in full and never replaced by bundled defaults', async () => {
  const d = device(), saved = await api.backupSlots(d.link, undefined, true);
  assert.ok(saved.images.every(image => image === null));
  assert.deepEqual(Buffer.from(saved.rawSlots[0]), Buffer.from(d.slots[0]));
  assert.equal(api.splitBackupFits(saved, 'smk'), true);
  const messages = [];
  await api.installBundledBreaksSafely(d.link, [new Uint8Array(1), new Uint8Array(1)], saved,
    () => true, () => {}, message => messages.push(message));
  assert.deepEqual(messages, ['keepingbreaks']);
  assert.ok(d.commands.every(cmd => [15, 16].includes(cmd)));
  const changed = structuredClone(saved); changed.layout.slots[0].size += 4096;
  assert.equal(api.splitBackupFits(changed, 'smk'), false, 'opaque bytes cannot cross a changed flash extent');
});

test('raw preservation rejects a wrong read address and changed post-install bytes', async () => {
  const wrong = device({wrongAddress: true}); await assert.rejects(api.backupSlots(wrong.link, undefined, true), /invalid readback/);
  const d = device(), saved = await api.backupSlots(d.link, undefined, true);
  d.slots[0][2000] ^= 1;
  await assert.rejects(api.installBundledBreaksSafely(d.link, null, saved, () => true, () => {}, () => {}),
    error => error.code === 'slots' && /changed during the install/.test(error.detail));
  assert.ok(d.commands.every(cmd => [15, 16].includes(cmd)));
});

test('both raw sidecar and regular archive are committed and reread before backup succeeds', async () => {
  const d = device(), saved = await api.backupSlots(d.link, undefined, true);
  const storage = sampleBackupStorage(page);
  assert.equal(await storage.api.saveVerifiedSlotBackup(archive, 'samples.x0xslots', saved.rawSlots, saved.layout), true);
  assert.equal(storage.store.size, 2);
  assert.deepEqual(storage.operations.map(x => x[0]), ['write', 'close', 'read', 'write', 'close', 'read']);
  const raw = JSON.parse(new TextDecoder().decode([...storage.store].find(([name]) => name.endsWith('.json'))[1]));
  assert.equal(raw.slots[0].size, map[0][1]); assert.equal(raw.slots[0].flash, map[0][0]);
  assert.equal(raw.slots[0].crc32, api.crc32(d.slots[0]));
  assert.equal(Buffer.from(raw.slots[0].data_hex, 'hex').compare(Buffer.from(d.slots[0])), 0);
  assert.equal(await storage.newPage().downloadLatestSampleBackup(), true);
  assert.equal(await storage.newPage().downloadLatestRawSlotBackup(), true);
  assert.equal(storage.events.length, 2);
});

for (const corrupt of ['raw', 'archive']) test(corrupt + ' readback corruption removes both incomplete backup files', async () => {
  const d = device(), saved = await api.backupSlots(d.link, undefined, true);
  const storage = sampleBackupStorage(page, {corrupt});
  await assert.rejects(storage.api.saveVerifiedSlotBackup(archive, 'samples.x0xslots', saved.rawSlots, saved.layout));
  assert.equal(storage.store.size, 0);
});

test('local intake cannot downgrade known raw occupancy after an unreadable slot backup', async () => {
  const start = page.indexOf('async function installKeepingSlots('), end = page.indexOf('// Release-owned exact pins.', start);
  const layout = {ext: true, count: 3, slots: map.map(([off, size]) => ({off, size, nz: 0, used: 0}))};
  let writes = 0, cancellations = 0;
  const deps = {packageSplitBank: async () => null, packageSlotMap: () => map.map(([off, size]) => ({off, size})),
    hasInstallSnapshot: async () => true, beginInstallSnapshot: async () => ({}), readSlotLayout: async () => layout,
    backupSlots: async (_link, _progress, _strict, _preflight, onOccupied) => { onOccupied(); throw Error('raw extent read failed'); },
    cancelInstallSnapshot: async () => { cancellations++; }};
  const install = new Function(...Object.keys(deps), page.slice(start, end) + 'return installKeepingSlots;')(...Object.values(deps));
  const up = {find: async () => ({id: {model: 'SMK-37 Pro', text: 'SMK-37 Pro_900'}, link: {close() {}}}),
    bind() {}, install: async () => { writes++; }};
  await assert.rejects(install(up, new Uint8Array(1), 'SMK-37 Pro_900', 'smk', {}),
    error => error.code === 'slotbackup' && /raw extent read failed/.test(error.message));
  assert.equal(cancellations, 1); assert.equal(writes, 0);
});

test('local intake keeps its existing warning fallback when no occupied or raw data was observed', async () => {
  const start=page.indexOf('async function installKeepingSlots('), end=page.indexOf('// Release-owned exact pins.',start);
  const layout={ext:true,count:3,slots:map.map(([off,size])=>({off,size,nz:0,used:0}))};
  let writes=0,cancellations=0;
  const deps={packageSplitBank:async()=>null,packageSlotMap:()=>map.map(([off,size])=>({off,size})),
    hasInstallSnapshot:async()=>true,beginInstallSnapshot:async()=>({}),readSlotLayout:async()=>layout,
    backupSlots:async()=>{throw Error('legacy read unavailable');},cancelInstallSnapshot:async()=>{cancellations++;}};
  const install=new Function(...Object.keys(deps),page.slice(start,end)+'return installKeepingSlots;')(...Object.values(deps));
  const up={find:async()=>({id:{model:'SMK-37 Pro',text:'SMK-37 Pro_900'},link:{close(){}}}),bind(){},
    install:async(_image,product,_step,start)=>{assert.equal(start,null);writes++;return product;}};
  const result=await install(up,new Uint8Array(1),'SMK-37 Pro_900','smk',{});
  assert.equal(result.unprotected,true);assert.equal(cancellations,1);assert.equal(writes,1);
});
