// SPDX-License-Identifier: GPL-3.0-only
// Generated preview only. Never loaded by the production installer.
(() => {
  'use strict';
  const CONFIG = /*__CONFIG__*/;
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

  /*__FIXTURE__*/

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
      stats.stage2 === (refuse ? CONFIG.expected_refusal.stage2 : CONFIG.expected_success.stage2) && stats.editorBefore >= 2 &&
      JSON.stringify(stats.postflight) === JSON.stringify(expectedPostflight) && !stats.unexpected.length;
    simulation.stats = stats || null;
    simulation.byteMismatches = byteMismatches;
    simulation.terminalCode = refuse && finished && stats?.stage2 === CONFIG.expected_refusal.stage2 ? -20 : null;
    simulation.appStatus = status;
    simulation.result = simulation.errors.length || stats?.unexpected.length ? 'FAIL'
      : finished ? (statsPass ? 'PASS' : 'FAIL') : 'WAIT';
    document.getElementById('simulation-result').textContent = `${simulation.result} — ${simulation.phase}`;
    document.getElementById('simulation-summary').textContent =
      `Model: ${model}; scenario: ${refuse ? 'terminal refusal' : 'successful recovery'}; ` +
      `stage 1: ${stats?.stage1 || 0}/22; stage 2: ${stats?.stage2 || 0}/${refuse ? CONFIG.expected_refusal.stage2 : CONFIG.expected_success.stage2}; ` +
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
/*__FAKE_MIDI__*/
    simulation.phase = 'fixture ready';
    render();
  })().catch(error => {
    simulation.phase = 'fixture failed'; simulation.errors.push(String(error)); rejectAccess(error); render();
  });
})();
