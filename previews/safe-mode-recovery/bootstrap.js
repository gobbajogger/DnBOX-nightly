// SPDX-License-Identifier: GPL-3.0-only
// Generated preview only. Never loaded by the production installer.
(() => {
  'use strict';
  const CONFIG = {"purpose":"Public isolated UI simulation; no hardware evidence","source_html_sha256":"949ac0c2b650cb2c0e022ff620f9562e9c3403fc9f488818eb9821d569e437c5","harness_sha256":"39a3ca5fb08be4f367be5e0b5b7479ea5bac50b6ba7b23d9df0d3d52f0487d8c","fake_midi_sha256":"352cb7c837b5aa8fc7733360417bb2a6d940da01b6a8b31f14a4ea97f3d09c98","fake_midi_change":"Only replace Web MIDI property installation with resolution of the already-installed immutable fake-access promise.","packages":[{"model":"elite","catalog_id":"nightly-9891be98-safe-mode-recovery-dev","source_commit":"9891be9827d2d5c3c800d50c62840d88e95200e3","product":"SMK-37 Elite_900","size":751380,"sha256":"31e79d6c75cce179f41018767361d10066a0c5643ba48fada93489607b5663bc","loader_sha256":"800c5ea56487f85c047466ed4e3970b2d070c4f73551582c926e3de82622d4fa","pkg":"https://gobbajogger.github.io/DnBOX-nightly/artifacts/nightly-dev/31e79d6c75cce179f41018767361d10066a0c5643ba48fada93489607b5663bc/DnBOX-0.0.28.1-SMK37-Elite-recovery.fwsc"},{"model":"pro","catalog_id":"nightly-9891be98-safe-mode-recovery-dev","source_commit":"9891be9827d2d5c3c800d50c62840d88e95200e3","product":"SMK-37 Pro_900","size":751380,"sha256":"bccb89e62d7ec532186188628f30801aea97d9d8e1ea2f58f14fe284c3ef2549","loader_sha256":"67ffe2a63fc555e0462f0e0ab783f510cecb7a64fa870a4d3a1a007644a6b9b4","pkg":"https://gobbajogger.github.io/DnBOX-nightly/artifacts/nightly-dev/bccb89e62d7ec532186188628f30801aea97d9d8e1ea2f58f14fe284c3ef2549/DnBOX-0.0.28.1-SMK37-Pro-recovery.fwsc"}],"source_module_tags_and_contents_preserved":true,"frame_policy":"frame-src 'none'; object-src 'none'","expected_success":{"stage1":22,"stage2":1804,"byte_mismatches":0,"postflight":[51,52,15]},"expected_refusal":{"stage1":22,"stage2":27,"terminal_code":-20,"byte_mismatches":0,"postflight":[]}};
  const params = new URLSearchParams(location.search);
  const model = params.get('model') || 'elite';
  const refuse = params.get('refuse') === '1';
  const pin = CONFIG.packages.find(p => p.model === model);
  const simulation = window.simulation = {
    model, refuse, hardwareAccess: false, phase: 'loading', result: 'WAIT',
    packageSha256: pin?.sha256 || '', sourceHtmlSha256: CONFIG.source_html_sha256,
    errors: [], stats: null, terminalCode: null
  };
  // The inline head guard is installed even if this external bootstrap fails.
  const {resolve: resolveAccess, reject: rejectAccess} = window.__dnboxSimulationAccess;
  const realFetch = window.fetch.bind(window);
  window.fetch = (input, options = {}) => {
    const method = (options.method || (input instanceof Request ? input.method : 'GET')).toUpperCase();
    if (!['GET', 'HEAD'].includes(method)) return Promise.reject(Error('Simulation blocks network writes'));
    const url = new URL(input instanceof Request ? input.url : input, document.baseURI);
    if (url.origin === 'https://api.github.com') return Promise.resolve(new Response(
      '{"total_count":0,"incomplete_results":false,"items":[]}',
      {headers: {'Content-Type': 'application/json'}}));
    return realFetch(input, options);
  };
  window.open = () => null;
  window.addEventListener('error', e => { simulation.errors.push(e.message || 'Page error'); render(); });
  window.addEventListener('unhandledrejection', e => { simulation.errors.push(String(e.reason)); render(); });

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


  function render() {
    const banner = document.getElementById('simulation-banner');
    if (!banner) return;
    const stats = window.board?.stats;
    const status = document.getElementById('status')?.textContent || '';
    const log = document.getElementById('log')?.textContent || '';
    const byteMismatches = stats?.unexpected.filter(s => s.includes('firmware byte mismatch')).length || 0;
    const expectedPostflight = refuse ? [] : [51, 52, 15];
    const finished = refuse ? /sample/i.test(status) && status.includes('-20') && !log.includes('done ')
      : document.getElementById('bar')?.value === 100 && status.includes('Recovery installed');
    const statsPass = stats && stats.upgrade === 2 && stats.stage1 === 22 &&
      stats.stage2 === (refuse ? 27 : 1804) && stats.editorBefore >= 2 &&
      JSON.stringify(stats.postflight) === JSON.stringify(expectedPostflight) && !stats.unexpected.length;
    simulation.stats = stats || null;
    simulation.byteMismatches = byteMismatches;
    simulation.terminalCode = refuse && finished && stats?.stage2 === 27 ? -20 : null;
    simulation.appStatus = status;
    simulation.result = simulation.errors.length || stats?.unexpected.length ? 'FAIL'
      : finished ? (statsPass ? 'PASS' : 'FAIL') : 'WAIT';
    document.getElementById('simulation-result').textContent = `${simulation.result} — ${simulation.phase}`;
    document.getElementById('simulation-summary').textContent =
      `Model: ${model}; scenario: ${refuse ? 'terminal refusal' : 'successful recovery'}; ` +
      `stage 1: ${stats?.stage1 || 0}/22; stage 2: ${stats?.stage2 || 0}/${refuse ? 27 : 1804}; ` +
      `byte mismatches: ${byteMismatches}; terminal: ${simulation.terminalCode ?? 'none'}; ` +
      `postflight: [${stats?.postflight || []}]; errors: ${simulation.errors.length}.`;
    document.getElementById('simulation-json').textContent = JSON.stringify(simulation, null, 2);
    banner.dataset.result = simulation.result;
  }
  function mount() {
    const style = document.createElement('style');
    style.textContent = `#simulation-banner{box-sizing:border-box;margin:0;padding:12px 20px;border:4px solid #ffbd29;background:#fff2bd;color:#211800;font:14px/1.45 system-ui,sans-serif;overflow-wrap:anywhere}#simulation-banner h2{font-size:18px;margin:0 0 4px;color:inherit}#simulation-banner p{margin:4px 0}#simulation-banner nav{display:flex;gap:18px;flex-wrap:wrap;margin:6px 0}#simulation-banner a{color:#342000;text-decoration:underline}#simulation-banner output{display:block;font-weight:700}#simulation-banner pre{white-space:pre-wrap;font-size:12px;color:#211800;max-height:240px;overflow:auto}#simulation-banner[data-result=PASS]{border-color:#167438}#simulation-banner[data-result=FAIL]{border-color:#b50018}`;
    document.head.append(style);
    const banner = document.createElement('aside');
    banner.id = 'simulation-banner'; banner.setAttribute('aria-label', 'Simulation evidence');
    banner.innerHTML = `<h2>SIMULATED KEYBOARD — no hardware connection</h2>
      <p>This preview runs the candidate installer against a simulated keyboard. Browser simulation does not prove physical-device recovery. Sample/project frames and report submission are disabled.</p>
      <nav aria-label="Simulation scenario"><a href="/DnBOX-nightly/previews/safe-mode-recovery/?model=elite">Elite success</a><a href="/DnBOX-nightly/previews/safe-mode-recovery/?model=pro">Pro success</a><a href="/DnBOX-nightly/previews/safe-mode-recovery/?model=pro&amp;refuse=1">Pro refusal −20</a></nav>
      <p>When the fixture is ready: Connect USB → check “Keyboard shows DnBOX SAFE MODE” → accept the development-build checkbox → Install firmware → confirm.</p>
      <output id="simulation-result" aria-live="polite">WAIT — loading</output>
      <p id="simulation-summary"></p><details><summary>Simulation evidence and source hashes</summary><pre id="simulation-json"></pre></details>`;
    document.body.prepend(banner);
    // Keep users in the isolated firmware simulation, including after a receipt.
    document.addEventListener('click', e => {
      if (e.target.closest?.('#report-install')) { e.preventDefault(); e.stopImmediatePropagation(); return; }
      const link = e.target.closest?.('a');
      if (!link || banner.contains(link)) return;
      const url = new URL(link.href, document.baseURI);
      if (url.protocol !== 'blob:') { e.preventDefault(); e.stopImmediatePropagation(); }
    }, true);
    render();
    setInterval(render, 250);
  }
  document.addEventListener('DOMContentLoaded', mount, {once: true});
  (async () => {
    if (!pin) throw Error('Unsupported simulation model; use elite or pro');
    const response = await realFetch(pin.pkg, {redirect: 'error', cache: 'no-store'});
    if (!response.ok) throw Error(`Simulation package fetch failed (${response.status})`);
    const raw = new Uint8Array(await response.arrayBuffer());
    const sha = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', raw)), b => b.toString(16).padStart(2, '0')).join('');
    if (raw.length !== pin.size || sha !== pin.sha256) throw Error('Simulation package SHA-256/size mismatch');
    const FIXTURE = {...packageData(raw), model, product: pin.product, refuse};

window.board = (() => {
  const access = Object.assign(new EventTarget(), {inputs:new Map(),outputs:new Map()});
  const stats = {stage1:0,stage2:0,upgrade:0,editorBefore:0,postflight:[],bytes:0,unexpected:[]};
  let mode='safe', stage=0, at=0, pending=null;
  const name=FIXTURE.product.split('_')[0];
  const input={id:'dnbox-in',name,state:'connected',type:'input',async open(){}};
  function pack(a){let bits=0,n=0,out=[];for(const b of a){bits|=b<<n;n+=8;while(n>=7){out.push(bits&127);bits>>>=7;n-=7;}}if(n)out.push(bits&127);return out;}
  function unpack(a){let bits=0,n=0,out=[];for(const b of a){bits|=b<<n;n+=7;while(n>=8){out.push(bits&255);bits>>>=8;n-=8;}}return out;}
  function frame(cmd,p){return [240,...pack([0,89,cmd,p.length,0,0,...p,(~p.reduce((a,b)=>a+b,0))&255]),247];}
  function emit(p){queueMicrotask(()=>input.onmidimessage?.({data:Uint8Array.from(p)}));}
  function next(){
    if(stage===2 && FIXTURE.refuse && at===27){emit(frame(49,[1,236,255,255,255]));return;}
    pending=FIXTURE['stage'+stage][at];
    if(!pending)throw Error('No next simulated request');
    const [a,n]=pending;emit(frame(48,[0,a&255,(a>>>8)&255,(a>>>16)&255,(a>>>24)&255,n&255,n>>>8,0]));
  }
  const output={id:'dnbox-out',name,state:'connected',type:'output',async open(){},send(packet){
    const p=Array.from(packet);
    try {
      if(p.join() === '240,34,36,53,127,247'){
        if(pending)throw Error('UPGRADE during active transfer');
        stats.upgrade++;stage=mode==='safe'?1:mode==='loader'?2:0;
        if(!stage)throw Error('Unexpected UPGRADE after recovery');
        at=0;next();return;
      }
      if(p.slice(0,4).join()==='240,125,70,76'){
        if(mode!=='app'){stats.editorBefore++;return;}
        const cmd=p[4];stats.postflight.push(cmd);
        if(!Object.hasOwn(FIXTURE.replies,String(cmd)))throw Error('Unexpected editor command '+cmd);
        emit([240,125,70,76,cmd,...FIXTURE.replies[String(cmd)],247]);return;
      }
      const u=unpack(p.slice(1,-1));
      if(u[2]===17){
        const id=(mode==='loader'?'ota-':'')+FIXTURE.product;
        emit(frame(17,Array.from(id.padEnd(27,'\0'),c=>c.charCodeAt(0))));return;
      }
      if(u[2]!==48 || !pending)throw Error('Unexpected simulated MIDI message');
      const [a,n]=pending,addr=(u[7]|u[8]<<8|u[9]<<16|u[10]<<24)>>>0;
      if(addr!==a || (u[11]|u[12]<<8|u[13]<<16)!==n)throw Error('Response address/length mismatch');
      const want=a>=0xE0000000?[115,117,99,99,101,115,115,0]:FIXTURE.logical.slice(a,a+n);
      if(want.some((b,i)=>u[14+i]!==b))throw Error('Served firmware byte mismatch');
      stats['stage'+stage]++;stats.bytes+=n;pending=null;
      if(a>=0xE0000000){mode=stage===1?'loader':'app';stage=0;return;}
      at++;next();
    } catch(e){stats.unexpected.push(e.message);throw e;}
  }};
  access.inputs.set(input.id,input);access.outputs.set(output.id,output);
  resolveAccess(access);
  return {stats};
})();

    simulation.phase = 'fixture ready';
    render();
  })().catch(error => {
    simulation.phase = 'fixture failed'; simulation.errors.push(String(error)); rejectAccess(error); render();
  });
})();
