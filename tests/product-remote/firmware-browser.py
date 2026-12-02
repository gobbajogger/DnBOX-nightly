# SPDX-License-Identifier: GPL-3.0-only
"""Drive the Remote page against the copied DNR2 C core. Not a device test."""
import asyncio, hashlib, json, os, subprocess, tempfile, threading
from http.server import ThreadingHTTPServer, SimpleHTTPRequestHandler
import importlib.util
from pathlib import Path
from playwright.async_api import async_playwright

ROOT = Path(__file__).resolve().parents[2]

navigation_spec = importlib.util.spec_from_file_location('remote_navigation', Path(__file__).with_name('funkybeats-browser.py'))
navigation = importlib.util.module_from_spec(navigation_spec)
navigation_spec.loader.exec_module(navigation)
open_workspace = navigation.open_workspace

SOURCE = ROOT / 'web/product-site'
REF = ROOT / 'tests/product-remote/tests'
CORE = '4f7fae3087e3477d8bf8a65f77c3189dddddd3e1d34b8c264b3b1017578f97d4'
WIRE = '81b4a8729cab7af75bb8495f528d9979d0fc02abbedfba05aaac3f0dae659390'
for name, sha in (('remote_core.c', CORE), ('remote_wire.c', WIRE)):
    digest = hashlib.sha256((REF / 'c-reference' / name).read_bytes()).hexdigest()
    if digest != sha:
        raise SystemExit(f'{name} hash mismatch')
TMP = Path(tempfile.mkdtemp(prefix='dnr2-browser-'))
BINARY = TMP / 'fixture'
subprocess.check_call(['cc', '-std=c11', '-Wall', '-Wextra', '-Werror', '-O2', 'c_fixture.c', 'c-reference/remote_core.c', 'c-reference/remote_wire.c', '-o', str(BINARY)], cwd=REF)
PROC = subprocess.Popen([str(BINARY)], stdin=subprocess.PIPE, stdout=subprocess.PIPE, text=True)
LOCK = threading.Lock()
OPS = []

def fixture(line):
    with LOCK:
        PROC.stdin.write(line + '\n')
        PROC.stdin.flush()
        return json.loads(PROC.stdout.readline())

BUNDLE = json.dumps({
    'catalog': {'crc': 0x12345678, 'count': 3, 'admitted': True, 'controls': [
        {'id': 1, 'kind': 1, 'min': 0, 'max': 1000, 'label': 'Scalar'},
        {'id': 2, 'kind': 2, 'min': -1000, 'max': 1000, 'label': 'Level'},
        {'id': 37, 'kind': 3, 'min': 1, 'max': 127, 'readMin': 0, 'readMax': 2, 'label': 'Hold'}]},
    'admission': {'catalogCrc': 0x12345678, 'sourceSha': CORE, 'reviewSha': WIRE, 'testOnly': True}})
MIDI = r'''
window.__DNBOX_FIRMWARE_BUNDLE = __FIXTURE_BUNDLE_JSON__;
navigator.requestMIDIAccess = async () => {
  const input = {state:'connected', type:'input', fn:null, addEventListener(t,f){if(t==='midimessage')this.fn=f;}, removeEventListener(){this.fn=null;}, open:async()=>{}, close:async()=>{}, deliver(data){this.fn&&this.fn({data});}};
  const output = {state:'connected', type:'output', open:async()=>{}, close:async()=>{}, send(bytes){
    const hex=[...bytes].map(b=>b.toString(16).padStart(2,'0')).join('');
    const reply = window.dnboxMidi(hex);
    reply.then(value=>{if(value&&value.hex){const raw=value.hex.match(/../g).map(h=>parseInt(h,16));input.deliver(new Uint8Array(raw));}}).catch(()=>{});
  }};
  return {inputs:new Map([['in',input]]), outputs:new Map([['out',output]])};
};
'''.replace('__FIXTURE_BUNDLE_JSON__', BUNDLE)

class Handler(SimpleHTTPRequestHandler):
    def __init__(self, *args, **kwargs):
        super().__init__(*args, directory=str(SOURCE), **kwargs)
    def log_message(self, *args):
        pass

checks = []
def check(value, label):
    checks.append((label, bool(value)))
    print(('PASS ' if value else 'FAIL ') + label, flush=True)

async def main():
    server = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
    threading.Thread(target=server.serve_forever, daemon=True).start()
    base = f'http://127.0.0.1:{server.server_port}'
    async def midi(_source, hexline):
        raw = bytes.fromhex(hexline)
        OPS.append(raw[5])
        return fixture(hexline)
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(chromium_sandbox=True)
        unsupported = await browser.new_page(viewport={'width': 390, 'height': 844})
        await unsupported.add_init_script('Object.defineProperty(navigator,"requestMIDIAccess",{value:undefined});')
        await unsupported.goto(base + '/remote/', wait_until='networkidle')
        await unsupported.locator('#connect').click()
        check(await unsupported.locator('#conn-state').inner_text() == 'MIDI unavailable', 'missing Web MIDI has a compact browser-support status')
        check('browser that supports Web MIDI' in await unsupported.locator('#connection-message').inner_text(), 'missing Web MIDI explains what to try')
        check(await unsupported.locator('#apply').is_disabled(), 'unsupported browsers keep Apply disabled')
        plain_errors = []
        unadmitted = json.loads(BUNDLE)
        unadmitted['admission']['testOnly'] = False
        for scenario, candidate in (('missing', None), ('non-simulator', unadmitted)):
            plain = await browser.new_page(viewport={'width': 390, 'height': 844})
            plain.on('pageerror', lambda error: plain_errors.append(str(error)))
            await plain.add_init_script('window.__DNBOX_FIRMWARE_BUNDLE='+json.dumps(candidate)+';window.__midiCalls=0;navigator.requestMIDIAccess=()=>{window.__midiCalls++;throw Error("unused");};')
            await plain.goto(base + '/remote/', wait_until='networkidle')
            await plain.locator('#connect').click()
            check(await plain.locator('#conn-state').inner_text() == 'Not connected', scenario+' catalog has a compact disconnected status')
            check('this remote build' in (await plain.locator('#connection-message').inner_text()).lower(), scenario+' catalog explains the build limitation')
            check(await plain.evaluate('window.__midiCalls') == 0, scenario+' catalog never requests MIDI access')
            check(await plain.locator('#apply').is_disabled(), scenario+' catalog keeps Apply disabled')
        retry = await browser.new_page(viewport={'width': 844, 'height': 390})
        await retry.add_init_script('window.__DNBOX_FIRMWARE_BUNDLE='+BUNDLE+''';
            window.__midiCalls=0;
            navigator.requestMIDIAccess=async()=>{
                if(++window.__midiCalls===1)throw new DOMException('Permission rejected','NotAllowedError');
                return {inputs:new Map(),outputs:new Map()};
            };''')
        await retry.goto(base + '/remote/', wait_until='networkidle')
        await retry.locator('#connect').click()
        check(await retry.locator('#conn-state').inner_text() == 'Access denied', 'permission rejection has a compact denied status')
        check('MIDI access blocked' in await retry.locator('#connection-message').inner_text(), 'permission rejection is reported')
        check(await retry.locator('#apply').is_disabled(), 'permission denial keeps Apply disabled')
        await retry.locator('#close-connection').click()
        check(await retry.locator('#connection-result').is_hidden(), 'Return to draft dismisses connection details')
        check(await retry.locator('#connect').evaluate('el=>el===document.activeElement'), 'Return to draft restores focus to Connect')
        await retry.locator('#connect').click()
        check(await retry.evaluate('window.__midiCalls') == 2, 'Connect retries MIDI permission after returning to draft')
        check(await retry.locator('#conn-state').inner_text() == 'No MIDI ports', 'missing ports have a compact status')
        check('No MIDI input and output pair' in await retry.locator('#connection-message').inner_text(), 'missing ports show an actionable message')
        check(await retry.locator('#apply').is_disabled(), 'missing ports keep Apply disabled')
        page = await browser.new_page(viewport={'width': 1280, 'height': 900})
        errors = []
        page.on('pageerror', lambda error: errors.append(str(error)))
        await page.expose_binding('dnboxMidi', midi)
        await page.add_init_script(MIDI)
        await page.goto(base + '/remote/', wait_until='networkidle')
        await page.wait_for_function('document.getElementById("status").textContent !== "Loading…"')
        check(OPS == [], 'loading the Remote sends no SysEx')
        await page.locator('#connect').click()
        await page.wait_for_function('document.getElementById("conn-state").textContent.startsWith("Connected")')
        check(await page.locator('#fw-1').input_value() == '500', 'READ returns the C scalar')
        check(await page.locator('#fw-2').input_value() == '128.5', 'READ returns the C float')
        check(3 not in OPS, 'connect does not SET')
        before_local_edits = list(OPS)
        await page.locator('[data-engine="breaks"]').click()
        await page.locator('[data-break-loop="0"]').select_option('personal-br1-zone1')
        await page.locator('[data-break-step="4"]').select_option('12')
        await open_workspace(page, 'mix')
        await page.locator('[data-mix-mode="fx"]').click()
        check(await page.locator('[data-mix-mode="fx"]').get_attribute('aria-pressed') == 'true', 'FX workspace selected before local Wear edit')
        await page.locator('button[data-mix-param-label="Tape Wear"]').press('ArrowRight')
        check(before_local_edits == OPS, 'BREAK assignments, slices and Wear edits send zero protocol frames')
        check('Simulator connected' in await page.locator('#status').text_content(), 'draft status retains confirmed simulator identity')
        await page.locator('#undo').click()
        check('Simulator connected' in await page.locator('#status').text_content(), 'Undo preserves simulator status')
        for button in ['play','stop','rec']:
            await page.locator('#'+button).click()
            check('Local transport · Simulator connected' == await page.locator('#status').text_content(), button+' reports the local transport and actual connection')
        check(before_local_edits == OPS, 'draft history and transport buttons send zero protocol frames')
        check(await page.locator('#apply').is_disabled(), 'offline edits do not arm native Apply')
        await page.locator('#apply').is_disabled()
        check(await page.locator('#apply').is_disabled(), 'Apply stays disabled before an edit')
        await page.locator('#fw-1').evaluate('el=>{el.value="800";el.dispatchEvent(new Event("input"));}')
        check(not await page.locator('#apply').is_disabled(), 'an edit arms Apply and still sends nothing')
        check(3 not in OPS, 'editing does not SET')
        await page.locator('details.overflow').evaluate('d=>{d.open=true}');await page.locator('#apply').click()
        await page.wait_for_function('document.getElementById("conn-state").textContent === "Firmware confirmed 800."')
        check(OPS.count(3) == 1, 'Apply writes the edited control once')
        fixture('change')
        await page.locator('#fw-1').evaluate('el=>{el.value="700";el.dispatchEvent(new Event("input"));}')
        await page.locator('details.overflow').evaluate('d=>{d.open=true}');await page.locator('#apply').click()
        await page.wait_for_function('document.getElementById("conn-state").textContent.includes("instrument changed")')
        check(True, 'a C revision conflict is shown and not treated as applied')
        await page.locator('#connect').click()
        await page.wait_for_function('document.getElementById("conn-state").textContent === "Disconnected"')
        check(fixture('tick 0')['active'] == 0, 'Disconnect closes the C lease')
        check(errors == [] and plain_errors == [], 'the page raised no script errors')
        await browser.close()
    server.shutdown()
    PROC.kill()
    if not all(ok for _, ok in checks):
        raise SystemExit(1)

if __name__ == '__main__':
    asyncio.run(main())
