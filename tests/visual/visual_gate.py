#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Visual-regression gate for the DnBOX website, Remote, emulator and offline edition.

  python3 tests/visual/visual_gate.py            # compare against approved baselines (fails on any diff)
  python3 tests/visual/visual_gate.py --update   # write baselines; committing them through a merged PR is the approval

Baselines: tests/visual/__snapshots__/<name>.png (approved reference, generated from the polished head).
Remote header acceptance uses rendered control and interaction contracts. Historical Page-01 SSIM is reported separately.
Deterministic: bundled Barlow, prefers-reduced-motion + animations/transitions off, fixed clock and random seed,
DPR 1, Chromium. Diff images for failures go to $VISUAL_OUT (default test-results/visual/).
"""
import os, sys, json, socket, subprocess, time, re, hashlib, shutil, io, stat, uuid
from contextlib import closing
from pathlib import Path
from urllib.parse import urlencode
import numpy as np
from PIL import Image
from playwright.sync_api import sync_playwright
from grid_continuity import assert_grid_continuity
from full_page_capture import capture_full_page

ROOT = Path(__file__).resolve().parents[2]
SNAP = ROOT / 'tests/visual/__snapshots__'
FIX = ROOT / 'tests/visual/fixtures/page-01.png'
OUT = Path(os.environ.get('VISUAL_OUT', ROOT / 'test-results/visual'))
UPDATE = '--update' in sys.argv
ONLY = os.environ.get('VISUAL_ONLY')  # regex filter
MAX_DIFF_RATIO = 0.001      # ~ toHaveScreenshot maxDiffPixelRatio
PIXEL_THRESHOLD = 0.1 * 255  # per-channel tolerance before a pixel counts as different (AA noise)
SIZES = [(1440, 900), (1024, 640), (844, 390), (390, 844)]
SITE = ['index.html', 'install/index.html', 'breaks/index.html', 'starting-breaks/index.html', 'projects/index.html',
        'presets/index.html', 'presets/legacy/index.html', 'manual/index.html', 'manual/original/index.html',
        'manual/legacy.html', 'manual/projects-guide.html', 'manual/protocol.html',
        'builds/index.html', 'tools/index.html', 'help/index.html', 'new/index.html', 'remote/identity/index.html']
REMOTE_ALIASES = {'remote/identity/index.html', 'remote/device/index.html'}
OFFLINE = ['x0x_installer.html', 'x0x_breaks.html', 'x0x_projects.html']
# The web/x0x_*.html files are templates (/*LIB*/, /*CATALOG*/); npm run build compiles
# them into docs/. The offline edition is the compiled page, so that is what is captured.
OFFLINE_BUILT = {'x0x_installer.html': 'install/index.html', 'x0x_breaks.html': 'breaks/index.html',
                 'x0x_projects.html': 'projects/index.html'}
FREEZE_JS = """
(()=>{const T=1794790800000;let n=0;const D=Date;class FD extends D{constructor(...a){super(...(a.length?a:[T]))}static now(){return T}}
globalThis.Date=FD;let s=42;Math.random=()=>{s=(s*1103515245+12345)%2147483648;return s/2147483648};})();
"""
FREEZE_CSS = "*,*::before,*::after{animation:none!important;transition:none!important;caret-color:transparent!important}"

def port():
    s = socket.socket(); s.bind(('127.0.0.1', 0)); p = s.getsockname()[1]; s.close(); return p

def remote_states():
    def lane(n):
        def f(pg):
            for _ in range(n): pg.click('#lane-param')
        return f
    def show(*selectors):
        def f(pg):
            for selector in selectors: pg.click(selector)
        return f
    def no_midi(pg):
        pg.evaluate("Object.defineProperty(navigator,'requestMIDIAccess',{value:undefined,configurable:true})")
        pg.click('#connect')
        pg.wait_for_selector('#connection-result:not([hidden])')
    st = [('sequence', None), ('lane-chance', lane(1)), ('lane-pitch', lane(2)), ('lane-pan', lane(3))]
    for label, view in [('sound', 'sound'), ('mix', 'mix'), ('patterns', 'patterns'),
                        ('song', 'song'), ('motion', 'locks'), ('files', 'files')]:
        st.append((label, show(f'[data-view="{view}"]')))
    parts = ('drum909', 'drum808', 'breaks', 'miami')
    st.extend((f'{part}-sequence', show(f'[data-engine="{part}"]')) for part in parts)
    st.extend((f'{part}-sound', show(f'[data-engine="{part}"]', '[data-view="sound"]')) for part in parts)
    st.append(('projects-review', show('[data-view="files"]', '[data-project-action="review"]')))
    st.append(('connection-unavailable', no_midi))
    return st

def ssim(a, b):
    """Gaussian-window SSIM on grayscale float arrays (Wang et al. 2004)."""
    a = a.astype(np.float64); b = b.astype(np.float64)
    C1, C2 = (0.01 * 255) ** 2, (0.03 * 255) ** 2
    k = np.exp(-0.5 * (np.arange(11) - 5) ** 2 / 1.5 ** 2); k /= k.sum()
    def blur(x):
        x = np.apply_along_axis(lambda r: np.convolve(r, k, 'valid'), 1, x)
        return np.apply_along_axis(lambda c: np.convolve(c, k, 'valid'), 0, x)
    mu1, mu2 = blur(a), blur(b)
    s11, s22, s12 = blur(a * a) - mu1 ** 2, blur(b * b) - mu2 ** 2, blur(a * b) - mu1 * mu2
    m = ((2 * mu1 * mu2 + C1) * (2 * s12 + C2)) / ((mu1 ** 2 + mu2 ** 2 + C1) * (s11 + s22 + C2))
    return float(m.mean())

def validate_capture_output():
    if any(p.is_symlink() for p in (OUT, *OUT.parents)):
        raise ValueError('capture output directory must not contain symlinks')
    target, baseline = OUT.resolve(), SNAP.resolve()
    if target == baseline or baseline in target.parents:
        raise ValueError('capture output must be outside the baseline directory')

def write_actual_output(filename, data):
    # Output artifacts must never follow a link into an approved reference.
    if not re.fullmatch(r'[A-Za-z0-9][A-Za-z0-9_.-]*', filename):
        raise ValueError('capture filename must be a simple basename')
    if any(p.is_symlink() for p in (OUT, *OUT.parents)):
        raise ValueError('capture output directory must not contain symlinks')
    OUT.mkdir(parents=True, exist_ok=True)
    directory = os.open(OUT, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
    temporary = '.capture-' + uuid.uuid4().hex
    created = False
    try:
        try:
            existing = os.stat(filename, dir_fd=directory, follow_symlinks=False)
        except FileNotFoundError:
            existing = None
        if existing is not None and (not stat.S_ISREG(existing.st_mode) or existing.st_nlink != 1):
            raise ValueError('capture output must not be a link or special file')
        fd = os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL | os.O_NOFOLLOW, 0o600, dir_fd=directory)
        created = True
        with os.fdopen(fd, 'wb') as output:
            output.write(data)
        # Atomic replacement replaces a raced-in link itself, never its target.
        os.replace(temporary, filename, src_dir_fd=directory, dst_dir_fd=directory)
        created = False
    finally:
        if created:
            os.unlink(temporary, dir_fd=directory)
        os.close(directory)
    return OUT / filename

def compare(name, png_bytes, results):
    validate_capture_output()
    OUT.mkdir(parents=True, exist_ok=True)
    base = SNAP / f'{name}.png'
    tmp = write_actual_output(f'{name}-actual.png', png_bytes)
    if UPDATE:
        SNAP.mkdir(parents=True, exist_ok=True)
        base.write_bytes(png_bytes); results.append((name, 'BASELINE', 0.0)); return
    if not base.exists():
        # No committed baseline: the page still had to render with no errors, header or overflow
        # findings; only the pixel comparison is skipped and reported. Never written automatically.
        tmp.unlink(missing_ok=True)
        results.append((name, 'NOBASE', 0.0)); return
    a = np.asarray(Image.open(tmp).convert('RGB'), dtype=np.int16)
    b = np.asarray(Image.open(base).convert('RGB'), dtype=np.int16)
    if a.shape != b.shape:
        results.append((name, 'FAIL', 1.0)); print(f'FAIL {name}: size {a.shape} != baseline {b.shape}'); return
    diff = (np.abs(a - b).max(axis=2) > PIXEL_THRESHOLD)
    ratio = float(diff.mean())
    if ratio > MAX_DIFF_RATIO:
        vis = (np.asarray(Image.open(base).convert('RGB')) * 0.3).astype(np.uint8); vis[diff] = [255, 0, 255]
        diff_png = io.BytesIO(); Image.fromarray(vis).save(diff_png, format='PNG')
        write_actual_output(f'{name}-diff.png', diff_png.getvalue())
        results.append((name, 'FAIL', ratio)); print(f'FAIL {name}: {ratio:.5f} of pixels differ -> {OUT / (name + "-diff.png")}')
    else:
        tmp.unlink(missing_ok=True)
        results.append((name, 'PASS', ratio))

CURRENT_HEADER_JS = Path(__file__).with_name('remote_header_contract.js').read_text()

def current_header_actions(page):
    """Exercise the actual header, not an aria-current-only inspection."""
    for view in ('sound', 'mix', 'patterns', 'song', 'locks', 'files', 'roll'):
        tab = page.locator(f'nav.tabs [data-view="{view}"]')
        tab.click()
        if tab.get_attribute('aria-current') != 'page':
            raise AssertionError(f'{view} navigation did not select its workspace')
    # No browser/firmware permissions: this visual gate runs Draft. The real native
    # Web MIDI flow exercises the same rendered predicates in the scoped WASM test.
    for key, expected in (('up', '126 BPM'), ('down', '125 BPM'), ('up', '126 BPM')):
        page.locator(f'[data-tempo="{key}"]').click()
        if page.locator('#tempo').inner_text() != expected:
            raise AssertionError(f'BPM {key} did not produce {expected} in Draft')
    page.locator('#tempo').press('Enter')
    page.locator('#tempo-dialog-reset').click()
    if page.locator('#tempo').inner_text() != '125 BPM':
        raise AssertionError('The tempo dialog did not reset Draft BPM')


def exit_status(results, header_fails, errors):
    # Proposals, empty/filtered coverage, browser errors and any failed check are non-passing.
    return int(bool(ONLY) or not results or any(r[1] not in ('PASS', 'NOBASE') for r in results) or bool(header_fails) or bool(errors))

def installer_responses():
    # Match only the two public requests made by the installer's initial state.
    report_url = 'https://api.github.com/search/issues?' + urlencode({
        'q': 'repo:gobbajogger/DnBOX is:issue in:title "Install report"', 'per_page': 100, 'page': 1,
    })
    source = (ROOT / 'web/product-site/install/index.html').read_text()
    catalog = json.loads(re.search(r'^const catalog = (.+);$', source, re.M)[1])
    version = next((row for row in catalog['versions'] if row['version'] == catalog['latest']), None)
    models = version['models'] if version else {}
    default_model = 'pro' if 'pro' in models else 'elite'
    package = models.get(default_model)
    if package:
        digest = package['sha256']
        if not re.fullmatch(r'[a-f0-9]{64}', digest) or not package['pkg'].startswith(
            'https://gobbajogger.github.io/DnBOX-nightly/artifacts/nightly-dev/' + digest + '/'
        ):
            raise ValueError('Default installer package must have an immutable nightly URL')
    saved = os.environ.get('DNBOX_RELEASE_PACKAGES')
    data = None

    def respond(route):
        nonlocal data
        if route.request.method != 'GET':
            return route.fallback()
        if data is None:
            if saved:
                v = version['display_version']
                if not re.fullmatch(r'\d+(?:\.\d+){2,3}', v):
                    raise ValueError('Unexpected release package version')
                body = (Path(saved) / ('v' + v) / f'dnbox-x0x37-{v}-{default_model}.fwsc').read_bytes()
            else:
                response = route.fetch(max_redirects=0)
                if not response.ok:
                    raise ValueError(f'Default package returned HTTP {response.status}. Set DNBOX_RELEASE_PACKAGES for offline captures.')
                body = response.body()
            if len(body) != package['size'] or hashlib.sha256(body).hexdigest() != digest:
                raise ValueError('Default installer package does not match its committed size and SHA-256')
            data = body
        route.fulfill(body=data, content_type='application/octet-stream', headers={'Access-Control-Allow-Origin': '*'})

    def attach(page):
        def report(route):
            if route.request.method != 'GET':
                return route.fallback()
            route.fulfill(json={'total_count': 0, 'incomplete_results': False, 'items': []},
                          headers={'Access-Control-Allow-Origin': '*'})
        page.route(re.compile('^' + re.escape(report_url) + '$'), report)
        if package:
            page.route(re.compile('^' + re.escape(package['pkg']) + '$'), respond)

    return attach

SETTLE_MS = 120_000
QUIET_SECONDS = 0.5


def network_tracker(pg):
    """Count this page's in-flight requests from Playwright's own request events."""
    state = {'inflight': set(), 'changed': time.monotonic()}
    def start(request):
        state['inflight'].add(request); state['changed'] = time.monotonic()
    def end(request):
        state['inflight'].discard(request); state['changed'] = time.monotonic()
    pg.on('request', start); pg.on('requestfinished', end); pg.on('requestfailed', end)
    return state


def wait_network_quiet(pg, state, budget=SETTLE_MS / 1000):
    """Same rule as Playwright's networkidle (no request for 500 ms), measured here.

    Under heavy shared-box load Playwright's networkidle lifecycle event was seen
    never to fire although no request was pending, so the quiet window is
    checked directly from request events instead."""
    deadline = time.monotonic() + budget
    while True:
        now = time.monotonic()
        if not state['inflight'] and now - state['changed'] >= QUIET_SECONDS:
            return
        if now > deadline:
            raise TimeoutError(f'network not quiet after {budget:.0f} s; pending: '
                               + ', '.join(r.url for r in list(state['inflight'])[:5]))
        pg.wait_for_timeout(100)


def viewport_contexts(pw):
    # Reclaim Chromium's compositor and caches along with the context after each viewport.
    for w, h in SIZES:
        with pw.chromium.launch(chromium_sandbox=True, args=['--font-render-hinting=none', '--disable-lcd-text', '--force-color-profile=srgb']) as browser:
            with browser.new_context(viewport={'width': w, 'height': h}, device_scale_factor=1,
                                     has_touch=w < 900, reduced_motion='reduce', locale='en-US',
                                     timezone_id='UTC') as context:
                context.add_init_script(FREEZE_JS)
                # Shared-box load: allow slow settles and screenshots without changing what is compared.
                context.set_default_timeout(SETTLE_MS)
                yield w, h, context


def main():
    validate_capture_output()  # reject unsafe output before any browser/server starts
    p = port()
    srv = subprocess.Popen([sys.executable, '-m', 'http.server', str(p), '-d', str(ROOT / 'web')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    p2 = port()
    srv2 = subprocess.Popen([sys.executable, '-m', 'http.server', str(p2), '-d', str(ROOT / 'docs')], stdout=subprocess.DEVNULL, stderr=subprocess.DEVNULL)
    time.sleep(0.8)
    built = f'http://127.0.0.1:{p2}'
    results, header_fails, errors = [], [], []
    historical = {}
    base = f'http://127.0.0.1:{p}'
    try:
        with sync_playwright() as pw, closing(viewport_contexts(pw)) as viewports:
            attach_installer_responses = installer_responses()
            def settle(pg, url, name, *, expected_url=None):
                try:
                    inflight = network_tracker(pg)
                    if expected_url:
                        # Meta refresh replaces the compatibility document. Freeze only the
                        # canonical Remote after the expected document has loaded and started.
                        pg.goto(url, wait_until='commit')
                        pg.wait_for_url(expected_url, wait_until='load')
                        pg.locator('main[aria-busy="false"]').wait_for()
                    else:
                        pg.goto(url)
                    pg.add_style_tag(content=FREEZE_CSS)
                    pg.evaluate('document.fonts.ready'); wait_network_quiet(pg, inflight); pg.wait_for_timeout(250)
                    if expected_url and pg.url != expected_url:
                        raise AssertionError(f'Expected canonical Remote at {expected_url}, got {pg.url}')
                except Exception as error:
                    raise RuntimeError(f'{name} failed to settle at {url}: {error}') from error
            for w, h, c in viewports:
                tag = f'{w}x{h}'
                # Remote: header conformance + every tab/lane/overflow state
                for name, act in remote_states():
                    full = f'remote-{name}-{tag}'
                    if ONLY and not re.search(ONLY, full): continue
                    pg = c.new_page(); pg.on('pageerror', lambda e, n=full: errors.append(f'{n}: {e}'))
                    settle(pg, base + '/product-site/remote/index.html', full)
                    if name == 'sequence':
                        header_fails.extend(f'{tag}: {issue}' for issue in pg.evaluate(CURRENT_HEADER_JS, 'draft'))
                        try:
                            coverage=assert_grid_continuity(pg);results.append((f'grid-continuity-{tag}', 'PASS', coverage['samples']))
                        except AssertionError as error:
                            header_fails.append(f'grid-continuity-{tag}: {error}')
                        if (w, h) == (1024, 640):
                            # The retired reference is reported for historical comparison only.
                            from PIL import ImageFilter
                            shot = Image.open(__import__('io').BytesIO(pg.screenshot(clip={'x': 0, 'y': 0, 'width': 1024, 'height': 148}))).convert('L')
                            ref = Image.open(FIX).convert('L'); s = ref.width / 1024
                            ref = ref.crop((0, 0, ref.width, round(148 * s))).resize((1024, 148), Image.LANCZOS)
                            prep = lambda im: np.asarray(im.crop((0, 0, 720, 100)).filter(ImageFilter.GaussianBlur(2)))
                            score = ssim(prep(shot), prep(ref))
                            historical['page01_header_ssim_1024x640'] = {'score': score, 'previous_minimum': .90}
                            print(f"HISTORICAL header SSIM vs retired page-01 = {score:.4f} (former minimum 0.90)")
                    try:
                        if act: act(pg); pg.wait_for_timeout(150)
                        screenshot = pg.screenshot()
                    except Exception as error:
                        raise RuntimeError(f'{full} interaction or screenshot failed: {error}') from error
                    compare(full, screenshot, results)
                    if name == 'sequence':
                        try:
                            current_header_actions(pg)
                        except AssertionError as error:
                            header_fails.append(f'{tag}: {error}')
                    pg.close()
                for rel in SITE + ['remote/device/index.html']:
                    full = 'site-' + rel.replace('/index.html', '').replace('/', '-').replace('.html', '') + '-' + tag
                    if ONLY and not re.search(ONLY, full): continue
                    pg = c.new_page(); pg.on('pageerror', lambda e, n=full: errors.append(f'{n}: {e}'))
                    if rel == 'install/index.html':
                        attach_installer_responses(pg)
                    expected_url = base + '/product-site/remote/' if rel in REMOTE_ALIASES else None
                    settle(pg, base + '/product-site/' + rel, full, expected_url=expected_url)
                    scroll_width = pg.evaluate('document.documentElement.scrollWidth')
                    if scroll_width > w:
                        errors.append(f'{full}: page extends to {scroll_width}px in a {w}px viewport')
                    compare(full, capture_full_page(pg, rel, full), results); pg.close()
                for rel in OFFLINE:
                    full = 'offline-' + rel.replace('.html', '') + '-' + tag
                    if ONLY and not re.search(ONLY, full): continue
                    pg = c.new_page(); pg.on('pageerror', lambda e, n=full: errors.append(f'{n}: {e}'))
                    if OFFLINE_BUILT[rel] == 'install/index.html':
                        attach_installer_responses(pg)
                    settle(pg, built + '/' + OFFLINE_BUILT[rel], full)
                    compare(full, capture_full_page(pg, rel, full), results); pg.close()
    finally:
        srv.terminate(); srv2.terminate()
    passed = sum(1 for r in results if r[1] == 'PASS'); failed = sum(1 for r in results if r[1] == 'FAIL'); made = sum(1 for r in results if r[1] == 'BASELINE')
    for f in header_fails: print('FAIL header', f)
    for e in errors: print('PAGEERROR', e)
    nobase = sum(1 for r in results if r[1] == 'NOBASE')
    if nobase: print(f'NOTE {nobase} screens have no committed baseline (rendered and checked; pixel compare not run)')
    summary = {'screens': len(results), 'pass': passed, 'fail': failed, 'no_baseline': nobase, 'baseline_written': made, 'header_fail': len(header_fails), 'page_errors': len(errors)}
    write_actual_output('summary.json', json.dumps({'summary': summary, 'results': results, 'header_fails': header_fails, 'errors': errors, 'historical_non_gating': historical}, indent=1).encode())
    print('VISUAL', json.dumps(summary))
    sys.exit(exit_status(results, header_fails, errors))

if __name__ == '__main__':
    main()
