# SPDX-License-Identifier: GPL-3.0-only
"""Remote controls in a real browser at the four review sizes; no device access.

Drum tracks open the drum sequencer with all 16 steps of a page on screen, step pages and the
firmware parameter page; BREAK is third; BREAK steps, tempo, double-tap reset and keybed
scrolling work; the only states are Connected / Disconnected, and a connected (mocked Web MIDI,
spec-encoded) instrument receives each edit as its DNR3 request.
"""
import asyncio, re
import mimetypes
import subprocess
import tempfile
import importlib.util
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.async_api import async_playwright, expect
DRAFT_LABEL=re.compile(r'^Draft( · .+)?$')  # DAW map: Draft / Live connection label

ROOT = Path(__file__).resolve().parents[2]

navigation_spec = importlib.util.spec_from_file_location('remote_navigation', Path(__file__).with_name('funkybeats-browser.py'))
navigation = importlib.util.module_from_spec(navigation_spec)
navigation_spec.loader.exec_module(navigation)
open_workspace = navigation.open_workspace

SOURCE = None
ORIGIN = 'https://dnbox.test'
SIZES = [(390, 844), (844, 390), (1024, 640), (1440, 900)]

async def serve(route):
    url = urlparse(route.request.url)
    if url.netloc != 'dnbox.test':
        await route.abort(); return
    path = (SOURCE / unquote(url.path).lstrip('/')).resolve()
    if not path.is_relative_to(SOURCE.resolve()):
        await route.fulfill(status=403, body='Forbidden'); return
    if path.is_dir(): path /= 'index.html'
    if not path.is_file():
        await route.fulfill(status=404, body='Not found'); return
    mime = 'text/javascript' if path.suffix == '.mjs' else mimetypes.guess_type(path)[0] or 'application/octet-stream'
    await route.fulfill(status=200, content_type=mime, body=path.read_bytes())

# A Web MIDI port pair that answers DNR3 like the spec (REMOTE-FW-PROTOCOL.md), or stays silent.
MOCK = r"""
window.__dnr3Sent = [];
window.__dnr3Replies = [];
window.__installDnbox = async (answer, {patternCue = false, motion = false, breakSteps = false} = {}) => {
  const d = await import('/remote/dnr3.mjs');
  const listeners = new Set();
  let bpmX10 = 1250;
  const ppat = Array(5).fill(0), pcue = Array(5).fill(127);
  const motionPoints = [Array(16).fill(255), Array(16).fill(255)];
  if (motion) { ppat[2] = 3; ppat[3] = 7; motionPoints[1][5] = 0; }
  const caps = (patternCue ? d.CAP.CUE | d.CAP.WATCH : 0) |
    (motion ? d.CAP.MOTION_MIAMI_CARRIER : 0) | (breakSteps ? d.CAP.STEP : 0);
  const input = {name: 'DnBOX',state: 'connected', addEventListener: (t, f) => listeners.add(f), removeEventListener: (t, f) => listeners.delete(f), open: async () => {}};
  let revision = 1;
  const reply = (op, seq, fields) => { const frame = d.encodeReply(op, seq, d.STATUS.OK, revision, fields);
    const send = () => { window.__dnr3Replies.push({op, fields}); listeners.forEach(f => f({data: frame})); };
    if (op === d.OP.CUE && window.__holdCueReply) { window.__releaseCueReply = send; return; }
    if (op === d.OP.STATE && window.__holdCuePreflight) {
      window.__holdCuePreflight = false; window.__releaseCuePreflight = send; return;
    }
    setTimeout(send, 1);
  };
  window.__commitCue = part => {
    ppat[part] = pcue[part]; pcue[part] = 127;
    const frame = d.encodeNotify(++revision, d.NOTIFY_KIND.PATTERN, {ppat, pcue});
    listeners.forEach(f => f({data: frame}));
  };
  const output = {name: 'DnBOX',state: 'connected', open: async () => {}, send(bytes) {
    const b = Uint8Array.from(bytes);
    if (b[0] !== 0xF0) { window.__dnr3Sent.push({midi: Array.from(b)}); return; }
    const r = d.decodeRequest(b); window.__dnr3Sent.push({op: r.op, fields: r.fields});
    if (!answer) return;
    const f = r.fields;
    if (r.op === d.OP.TEMPO) bpmX10 = f.bpm_x10;
    if (r.op === d.OP.CUE && patternCue && !window.__rejectCue) pcue[f.part] = f.pat;
    if (r.op === d.OP.MOTION_SET && motion && f.pat === ppat[f.voice + 2] &&
        motionPoints[f.voice]?.[f.step] === f.expect) {
      motionPoints[f.voice][f.step] = f.value;
      reply(r.op, r.seq, {value: f.value});
      return;
    }
    const out = {
      [d.OP.HELLO]: {proto: 3, minor: 0, fw_commit: Array(20).fill(0), board: 1, caps, npat: 32, nsteps: 64, ntracks: 11, ndrum: 11, clip_mode: 0, clk_src: 0, watch_max_hz: 30},
      [d.OP.OPEN]: {epoch: 1, lease_ms: 5000}, [d.OP.KEEPALIVE]: {}, [d.OP.CLOSE]: {},
      [d.OP.WATCH]: {mask: f.mask}, [d.OP.CUE]: {part: f.part, pat: f.pat, ppat, pcue},
      [d.OP.MOTION_GET]: motion && f.pat === ppat[f.voice + 2] ? {points: motionPoints[f.voice]} : undefined,
      [d.OP.STEP_GET]: breakSteps && f.part === 4 ? {part: f.part, pat: f.pat, step: f.step, record: {on: 0, slice: 0}} : undefined,
      [d.OP.STEP_SET]: {part: f.part, pat: f.pat, step: f.step, record: f.record, pattern_crc: 0},
      [d.OP.PARAM_SET]: {kind: f.kind, a: f.a, b: f.b, c: f.c, value: f.value},
      [d.OP.PART_SET]: {part: f.part, pat: f.pat, field: f.field, value: f.value},
      [d.OP.TEMPO]: {bpm_x10: bpmX10},
      [d.OP.STATE]: {playing: Number(!!window.__playHardwareSong), clk_src: 0, clip_mode: 0, send_notes: 0, bpm_x10: bpmX10,
        ppat, pcue, mute: 0, vmute: 0, part_off: 0, song_on: Number(!!window.__playHardwareSong),
        song_pos: 0, ch: [0, 1, 2, 3, 4], step_pos: Array(5).fill(127), pattern_crc: Array(32).fill(0)}}[r.op];
    if (out) reply(r.op, r.seq, out);
  }};
  Object.defineProperty(navigator, 'requestMIDIAccess', {configurable: true, value: async () => ({inputs: new Map([['i', input]]), outputs: new Map([['o', output]])})});
};
"""

async def open_remote(browser, w, h, midi_timeout=None):
    context = await browser.new_context(viewport={'width': w, 'height': h}, has_touch=True)
    await context.route('**/*', serve)
    page = await context.new_page()
    errors = []
    page.on('pageerror', lambda e: errors.append(str(e)))
    await page.add_init_script('navigator.requestMIDIAccess=()=>{throw Error("no device in this test")};' + MOCK)
    if midi_timeout:
        await page.add_init_script(f'window.__DNBOX_MIDI_TIMEOUT = {midi_timeout}')
    await page.goto(ORIGIN + '/remote/')
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    return context, page, errors

async def drums_default(page, w, h):
    order = await page.eval_on_selector_all('[data-engine]', 'e => e.map(x => x.dataset.engine)')
    assert order == ['drum909', 'drum808', 'breaks', 'chicago', 'miami'], order
    for kit in ('drum909', 'drum808'):
        await page.locator(f'[data-engine="{kit}"]').click()
        await expect(page.locator('#other-view .funkybeats-sequencer [data-drum-note]').first).to_be_visible()
        assert not await page.locator('#roll-grid').is_visible(), 'piano roll must not open for ' + kit
        assert await page.get_attribute('.tab[data-view="roll"]', 'aria-current') is not None, 'Sequence tab stays current'
        inview = await page.evaluate("""() => { const vw = document.documentElement.clientWidth;
          const row = [...document.querySelectorAll('#other-view .seq-row:not(.seq-numbers)')][0];
          const cells = [...row.querySelectorAll('.seq-step')];
          return cells.filter(c => { const r = c.getBoundingClientRect(); return r.width > 4 && r.left >= -0.5 && r.right <= vw + 0.5; }).length; }""")
        assert inview == 16, f'{kit} {w}x{h}: {inview} of 16 steps on screen'
        if (w, h) == (844, 390):
            voice_steps = await page.get_by_role('button', name='Voice steps').bounding_box()
            assert min(voice_steps['width'], voice_steps['height']) >= 44, (kit, voice_steps)
            grid = page.locator('#other-view .sequencer-grid')
            geometry = await grid.evaluate("""grid => {
                const bounds = grid.getBoundingClientRect();
                const lane = document.querySelector('#drum-lane').getBoundingClientRect();
                const rows = [...grid.querySelectorAll('.seq-row')];
                return {
                    visible: rows.filter(row => {
                        const cells = [...row.querySelectorAll('.seq-step')];
                        return cells.length === 16 && cells.every(cell => {
                            const r = cell.getBoundingClientRect();
                            return r.height > 4 && r.top >= bounds.top - 0.5 &&
                                r.bottom <= Math.min(bounds.bottom, lane.top) + 0.5;
                        });
                    }).length,
                    scroll: grid.scrollHeight - grid.clientHeight
                };
            }""")
            assert geometry == {'visible': 12, 'scroll': 0}, (kit, geometry)
        if (w, h) == (390, 844):
            rows = await page.locator('#other-view .seq-steps').first.evaluate(
                "row => [...row.children].flatMap(group => [...group.children]).reduce((counts, cell) => {"
                "const y = cell.getBoundingClientRect().top; counts[y] = (counts[y] ?? 0) + 1; return counts;}, {})")
            assert list(rows.values()) == [8, 8], (kit, rows)
    # Switching away and back keeps the default per track type.
    await page.locator('[data-engine="chicago"]').click()
    await expect(page.locator('#roll-grid')).to_be_visible()
    await page.locator('[data-engine="drum909"]').click()
    await expect(page.locator('#other-view [data-drum-note]').first).to_be_visible()

async def pages_and_params(page, w, h):
    await page.locator('[data-engine="drum909"]').click()
    await page.locator('[data-drum-page="1"]').click()
    cell = page.locator('#other-view [data-drum-step="16"][data-drum-voice="0"]')
    await expect(cell).to_have_attribute('aria-pressed', 'false')
    await cell.click()
    await expect(page.locator('#other-view [data-drum-step="16"][data-drum-voice="0"]')).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('#other-view .seq-numbers span').nth(1)).to_have_text('17')
    await page.locator('#undo').click()
    await expect(page.locator('#other-view [data-drum-step="16"][data-drum-voice="0"]')).to_have_attribute('aria-pressed', 'false')
    await page.locator('[data-drum-params]').click()
    opts = await page.eval_on_selector_all('[data-seq-option]', 'e => e.map(x => x.dataset.seqOption)')
    assert opts == ['R_DLEN', 'R_DRATE', 'R_SWING', 'R_ACCENT'], opts
    await page.locator('[data-seq-opt="R_DRATE"][data-seq-value="4"]').click()
    await expect(page.locator('[data-seq-value-of="R_DRATE"]')).to_have_text('1/8')
    length = page.locator('input[data-seq-opt="R_DLEN"]')
    await length.fill('31')
    await expect(page.locator('[data-seq-value-of="R_DLEN"]')).to_have_text('32 steps')
    await expect(page.locator('.drum-len')).to_have_text('LEN 32')
    await page.locator('input[data-seq-opt="R_DLEN"]').dblclick()
    await expect(page.locator('[data-seq-value-of="R_DLEN"]')).to_have_text('16 steps')
    await page.locator('[data-drum-page="0"]').click()
    await expect(page.locator('#other-view [data-drum-note]').first).to_be_visible()

async def accent_row(page, w, h):
    await page.locator('[data-engine="drum808"]').click()
    acc = page.locator('#other-view [data-drum-accent="3"]')
    await expect(acc).to_have_attribute('aria-pressed', 'false')
    await acc.click()
    await expect(page.locator('#other-view [data-drum-accent="3"]')).to_have_attribute('aria-pressed', 'true')

async def break_screen(page, w, h):
    await page.locator('[data-engine="breaks"]').click()
    await expect(page.locator('#break-sequence [data-break-on]')).to_have_count(16)
    assert await page.locator('#break-sequence select').count() == 0, 'no dropdowns'
    on = page.locator('#break-sequence [data-break-on="4"]')
    await on.click()
    await expect(on).to_have_attribute('aria-pressed', 'true')
    cell = page.locator('#break-sequence [data-break-step="4"]')
    await cell.click()
    await page.locator('[data-break-open-slices]').click()
    await page.locator('[data-break-slice="7"]').click()
    await expect(cell).to_have_attribute('data-value', '7')
    await cell.dblclick()
    await cell.press('ArrowUp')
    await expect(cell).to_have_attribute('data-value', '7')
    await cell.press('ArrowRight')
    await expect(page.locator('[data-break-target]')).to_have_text('Step 6')
    await cell.press('Enter')
    await expect(page.locator('[data-break-target]')).to_have_text('Step 5')
    await page.locator('[data-break-slice="0"]').click()
    await expect(cell).to_have_attribute('data-value', '0')
    await expect(on).to_have_attribute('aria-pressed', 'true')

async def tempo(page, w, h):
    t = page.locator('#tempo')
    await expect(t).to_have_text('125 BPM')
    await page.locator('[data-tempo="up"]').click()
    await expect(t).to_have_text('126 BPM')
    tap = page.locator('[data-tempo="tap"]')
    await tap.click()
    await expect(tap).to_have_attribute('aria-pressed', 'true')  # the first tap is acknowledged
    await expect(t).to_have_text('126 BPM')
    await t.click()
    await page.get_by_role('dialog', name='Tempo').get_by_role('button', name='Reset').click()
    await expect(t).to_have_text('125 BPM')
    await t.focus(); await page.keyboard.press('PageUp')
    await expect(t).to_have_text('135 BPM')
    await t.tap()
    await page.get_by_role('dialog', name='Tempo').get_by_role('button', name='Reset').tap()
    await expect(t).to_have_text('125 BPM')

async def keybed(page, w, h):
    await page.locator('[data-engine="chicago"]').click()
    await expect(page.locator('#roll-grid')).to_be_visible()
    rail, scroll = page.locator('#pitch-rail'), page.locator('#roll-scroll')
    await scroll.evaluate('s => { s.scrollTop = 600; }')
    before = await scroll.evaluate('s => s.scrollTop')
    box = await rail.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    await page.mouse.move(x, y); await page.mouse.down(); await page.mouse.move(x, y + 80, steps=6); await page.mouse.up()
    after = await scroll.evaluate('s => s.scrollTop')
    assert after < before - 40, f'mouse drag on the keybed scrolls ({before} -> {after})'
    await page.mouse.click(x, y)
    assert await scroll.evaluate('s => s.scrollTop') == after, 'a tap does not scroll'

async def reset_knob(page, w, h):
    await page.locator('[data-engine="chicago"]').click()
    await open_workspace(page, 'sound')
    # DAW map: Sound controls are cards (label + glyph + value + unit); Enter opens precision controls, including Reset.
    knob = page.locator('#other-view .fwc[data-param]').first
    await expect(knob).to_be_visible()
    level = lambda k: k.evaluate("e=>parseFloat(e.style.getPropertyValue('--v'))")
    start = await level(knob)
    await knob.press('Enter'); field = page.locator('#parameter-value')
    lo, hi = await field.get_attribute('min'), await field.get_attribute('max')
    await field.fill(lo); await field.press('Enter')
    if abs(await level(knob) - start) < 1e-6:
        await knob.press('Enter'); await field.fill(hi); await field.press('Enter')
    assert abs(await level(knob) - start) > 1e-6
    changed = await level(knob)
    await knob.press('Enter')
    dialog = page.locator('#parameter-inspector')
    await dialog.get_by_role('button', name='Cancel').press('Control+z')
    await expect(dialog).to_be_visible()
    assert await level(knob) == changed
    await page.get_by_role('button', name='Reset', exact=True).click()
    await page.get_by_role('button', name='Apply', exact=True).click()
    await page.wait_for_function("s=>Math.abs(parseFloat(document.querySelector('#other-view .fwc[data-param]').style.getPropertyValue('--v'))-s)<1e-4", arg=start)
    # Step lanes: double-click (mouse) and double-tap (touch) reset the step to the default velocity 100.
    await page.locator('[data-engine="drum909"]').click()
    await open_workspace(page, 'roll')
    lane = page.locator('#drum-lane [data-lane-step="0"]')
    await expect(lane).to_have_attribute('aria-label', 'Step 1, 1 notes, velocity 88')
    await lane.dblclick()
    await expect(page.locator('#drum-lane [data-lane-step="0"]')).to_have_attribute('aria-label', 'Step 1, 1 notes, velocity 100')
    await page.locator('[data-engine="chicago"]').click()
    await open_workspace(page, 'roll')
    step = page.locator('#velocity [data-lane-step]').first
    await step.tap(); await step.tap()
    await expect(page.locator('#velocity [data-lane-step]').first).to_contain_text('100')

async def midi_unavailable_and_denied(page, w, h):
    # Exercise the unsupported API branch, not the generic exception in the default fixture.
    await page.evaluate("""() => Object.defineProperty(navigator, 'requestMIDIAccess',
        {configurable: true, value: undefined})""")
    await page.locator('#connect').tap()
    await expect(page.locator('#connection-message')).to_contain_text('Web MIDI isn’t available')
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    await expect(page.locator('#draft-project-label')).to_be_visible()
    await page.locator('#close-connection').tap()
    await expect(page.locator('#connection-result')).to_be_hidden()

    # Browser rejection happens before the port pair is accessible.
    await page.evaluate("""() => {
        window.__requestedMidi = [];
        Object.defineProperty(navigator, 'requestMIDIAccess', {configurable: true,
          value: async options => {
            window.__requestedMidi.push(options);
            throw new DOMException('Denied', 'NotAllowedError');
          }});
    }""")
    await page.locator('#connect').tap()
    await expect(page.locator('#connection-message')).to_contain_text('Permission denied')  # DAW map: a status, not a how-to
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    assert await page.evaluate('window.__requestedMidi') == [{'sysex': True}]
    await page.locator('#close-connection').tap()
    await expect(page.locator('#draft-project-label')).to_be_visible()
    await expect(page.locator('#tempo')).to_have_text('125 BPM')
    await page.locator('[data-tempo="up"]').tap()
    await expect(page.locator('#tempo')).to_have_text('126 BPM')
    await expect(page.locator('#tempo-state')).to_have_text('Draft')
    assert await page.evaluate('window.__dnr3Sent') == []


async def connection(page, w, h):
    html = await page.content()
    for gone in ('emulator-start', 'emulator-stop', 'data-sound-source', 'data-mix-source', 'Apply to instrument'):
        assert gone not in html, gone
    await page.evaluate('window.__installDnbox(false)')
    await page.locator('#connect').click()
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL, timeout=5000)
    await page.wait_for_timeout(1200)
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    await page.evaluate('window.__installDnbox(true)')
    await page.locator('#connect').click()
    await expect(page.locator('#conn-state')).to_have_text('Live', timeout=5000)
    await page.wait_for_function('window.__dnr3Replies.some(r => r.op === 0x30 && r.fields.bpm_x10 === 1250)')
    await expect(page.locator('#tempo')).to_have_text('125 BPM')
    await expect(page.locator('#tempo-state')).to_have_text('Device')
    await page.evaluate('window.__dnr3Sent.length = 0')
    await page.locator('[data-engine="drum909"]').click()
    await expect(page.locator('[data-drum-source=draft]')).to_have_text('Draft')
    await page.locator('#other-view [data-drum-note="38"]').nth(4).click()
    await page.locator('#other-view [data-drum-accent="5"]').click()
    await page.locator('[data-tempo="up"]').click()
    await page.locator('[data-drum-params]').click()
    await page.locator('[data-seq-opt="R_DRATE"][data-seq-value="1"]').click()
    await page.locator('[data-engine="breaks"]').click()
    await page.locator('#break-sequence [data-break-on="2"]').click()
    await page.wait_for_function('window.__dnr3Sent.some(r => r.op === 0x27 && r.fields.bpm_x10 === 1260)')
    sent = await page.evaluate('window.__dnr3Sent')
    ops = [(s['op'], s['fields']) for s in sent if 'op' in s]
    want = [
        (0x27, lambda f: f['bpm_x10'] == 1260),
    ]
    assert await page.locator('[data-break-source]').get_attribute('data-break-source') == 'draft'
    assert not any(o in (0x21,0x22) for o,f in ops), ops # no STEP capability
    for op, ok in want:
        assert any(o == op and ok(f) for o, f in ops), (hex(op), ops)
    await expect(page.locator('#tempo')).to_have_text('126 BPM')
    await expect(page.locator('#tempo-state')).to_have_text('Device')
    # Reopen the same fixture/firmware session target: read back retained BPM via STATE,
    # not the prior receipt or a local retained optimistic value.
    await page.evaluate('window.__dnr3Replies.length = 0')
    await page.locator('#connect').click()
    await page.wait_for_function('window.__dnr3Replies.some(r => r.op === 0x07)')
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    await page.locator('#connect').click()
    await expect(page.locator('#conn-state')).to_have_text('Live')
    await page.wait_for_function('window.__dnr3Replies.some(r => r.op === 0x30 && r.fields.bpm_x10 === 1260)')
    await expect(page.locator('#tempo')).to_have_text('126 BPM')
    await expect(page.locator('#tempo-state')).to_have_text('Device')

async def pattern_modes(page, w, h):
    await open_workspace(page, 'patterns', touch=True)
    live=page.get_by_role('button', name='Live Cue', exact=True)
    draft=page.get_by_role('button', name='Draft Targets', exact=True)
    pad=lambda part, pattern:page.locator(f'[data-launch-part="{part}"][data-pattern="{pattern}"]')
    cues=lambda:page.evaluate('window.__dnr3Sent.filter(r=>r.op===0x24).map(r=>r.fields.pat)')
    await page.evaluate('window.__installDnbox(true)')
    await page.locator('#connect').tap()
    await expect(page.locator('[data-clip-source=unsupported]')).to_be_visible()
    await expect(live).to_be_disabled()
    await pad(0,2).tap()
    await expect(pad(0,2)).to_have_attribute('aria-pressed','true')
    assert await cues()==[]
    await page.locator('#connect').tap()
    await expect(page.locator('#conn-state')).to_have_text(DRAFT_LABEL)
    await page.evaluate('window.__installDnbox(true, {patternCue:true})')
    await page.locator('#connect').tap()
    await expect(live).to_be_enabled()
    await expect(draft).to_have_attribute('aria-pressed','true')
    await pad(1,4).tap()
    await live.tap()
    assert await cues()==[]
    await page.get_by_role('button',name='P17–P32').tap()
    await expect(page.get_by_label('P1 active, other bank').first).to_be_visible()
    await page.evaluate('window.__holdCueReply = true')
    target=pad(0,19)
    await target.scroll_into_view_if_needed()
    stationary = await target.bounding_box()
    await target.tap()
    await expect(target).to_have_attribute('data-cue-pending','true')
    await expect(target).to_have_attribute('data-firmware-pattern','inactive')
    assert await target.bounding_box() == stationary, 'Pending feedback moved a Live cue pad'
    await page.wait_for_function('Boolean(window.__releaseCueReply)')
    await page.evaluate('window.__holdCueReply = false; window.__releaseCueReply()')
    await expect(target).to_have_attribute('data-firmware-pattern','queued')
    assert await target.bounding_box() == stationary, 'Queued feedback moved a Live cue pad'
    assert await cues()==[19]
    await page.get_by_role('button',name='P1–P16').tap()
    await expect(page.get_by_label('P20 queued, other bank')).to_be_visible()
    await page.evaluate('window.__commitCue(0)')
    await expect(page.get_by_label('P20 active, other bank')).to_be_visible()

    await page.evaluate('window.__holdCuePreflight = true')
    await pad(0,3).tap()
    await page.wait_for_function('Boolean(window.__releaseCuePreflight)')
    await page.locator('#patterns-song').tap()
    await page.evaluate('window.__releaseCuePreflight()')
    await page.locator('#song-add').tap()
    await expect(page.locator('[data-song-pick="0"]')).to_have_value('2')
    await expect(page.locator('[data-song-pick="1"]')).to_have_value('4')
    await page.locator('#song-save').tap()
    await page.locator('#song-patterns').tap()
    await expect(draft).to_have_attribute('aria-pressed','true')
    await expect(draft).to_be_focused()
    await expect(pad(0,2)).to_have_attribute('aria-pressed','true')
    assert await cues()==[19]

    await page.evaluate('window.__rejectCue = true')
    await live.tap()
    await pad(0,3).tap()
    await expect(page.get_by_text('Pattern was not confirmed.')).to_be_visible()
    await expect(draft).to_have_attribute('aria-pressed','true')
    await expect(pad(0,2)).to_have_attribute('aria-pressed','true')
    assert await cues()==[19,3]

    await live.tap()
    await page.evaluate('window.__playHardwareSong = true')
    await pad(0,5).tap()
    await expect(page.get_by_text('Hardware Song playing.', exact=False)).to_be_visible()
    await expect(draft).to_have_attribute('aria-pressed','true')
    await expect(live).to_be_disabled()
    await expect(pad(0,2)).to_have_attribute('aria-pressed','true')
    assert await cues()==[19,3], 'Hardware Song became active before CUE preflight'
    await page.evaluate('window.__playHardwareSong = false')
    await page.get_by_role('button',name='Retry Live Cue').tap()
    await expect(live).to_be_enabled()
    await expect(draft).to_have_attribute('aria-pressed','true')

async def draft_motion_feedback(page, w, h):
    # Draft shows local touch feedback. Firmware position and voice feedback need Live.
    await page.locator('[data-engine="drum909"]').click()
    await expect(page.locator('#play')).to_be_disabled()
    await expect(page.locator('#other-view .fw-drum-grid .seq-step.ph')).to_have_count(0)
    await expect(page.locator('#other-view .fw-drum-grid .seq-step.fired')).to_have_count(0)
    box = await page.locator('#other-view .fw-drum-grid [data-channel="2"][data-step="5"]').bounding_box()
    await page.mouse.move(box['x'] + box['width'] / 2, box['y'] + box['height'] / 2)
    await page.mouse.down()
    await expect(page.locator('#other-view .fw-drum-grid [data-channel="2"][data-step="5"]')).to_have_class(re.compile(r'\bheld\b'))
    await page.mouse.up()
    await expect(page.locator('#other-view .fw-drum-grid .held')).to_have_count(0)
    assert await page.locator('#play svg.fw-transport').count() == 1
    assert await page.locator('.engine .fw-lane').count() == 5
    await page.locator('[data-engine="breaks"]').click()
    await expect(page.locator('#play')).to_be_disabled()
    await expect(page.locator('#break-sequence .break-on.ph')).to_have_count(0)

async def preset_banks(page, w, h):
    # SuperJ6 / Synth One: bank selector, then that bank's presets in the original order with real names.
    await page.locator('[data-engine="miami"]').click()
    await open_workspace(page, 'sound')
    await page.locator('#sound-bank').select_option('JUNO')
    await expect(page.locator('#sound-preset-bank option')).to_have_count(13)
    await page.locator('#sound-preset-bank').select_option('3')
    await expect(page.locator('#sound-preset option')).to_have_count(21)
    await expect(page.locator('#sound-preset option').first).to_have_text('001 DelicateCutters-DD')
    await expect(page.locator('[data-preset-unsent]')).to_be_visible()
    await page.locator('#sound-preset-bank').select_option('0')
    await page.locator('#sound-preset').select_option('0:1')
    await expect(page.locator('[data-preset-unsent]')).to_have_count(0)
    await page.locator('#sound-bank').select_option('SYNTH ONE')
    await page.locator('#sound-preset-bank').select_option('1')
    await expect(page.locator('#sound-preset option')).to_have_count(135)
    await expect(page.locator('#sound-preset option').first).to_have_text('001 Synthwave 1974')
    await page.locator('#sound-preset').select_option('1:4')
    await expect(page.locator('#sound-preset')).to_have_value('1:4')
    await expect(page.locator('#sound-preset-bank')).to_have_value('1')

# Spec-encoded Web MIDI fixture; this is not firmware evidence.
TYPED_SEQUENCE_MOCK = MOCK.replace(
    'let bpmX10 = 1250;', """let bpmX10 = 1250;
    const vals = [12, 12], ctl = [82, 162], arp = [62, 63], active = [0, 1];
    function id(q) {
      return q.b <= 1 && (q.kind === 112 || q.kind === 113) && q.a === q.b + 2 ?
        q.c + 128 * (q.kind - 112) : -1;
    }
    function ours(q) { return ctl[q.b] === id(q); }
    function isArp(q) { return arp[q.b] === id(q); }
    """).replace(
    'board: 1, caps, npat', 'board: 1, caps: caps|d.CAP.PARAM|d.CAP.WATCH|d.CAP.BASS_BANK_GUARD|d.CAP.TYPED_SYNTH|d.CAP.SYNTH_OWNER, npat'
).replace(
    '    const out = {', """    if (r.op === d.OP.SYNTH_OWNER) {
      if (f.slot === 1 && window.__observeBassBOwner) {
        window.__observeBassBOwner = false;
        window.__pendingBassBArp = {
          hidden: document.getElementById('synth-sequence-nav').hidden,
          lamp: document.getElementById('open-synth-sequence').getAttribute('data-on')
        };
      }
      reply(r.op,r.seq,{slot:f.slot,bank:f.slot+2,preset:0,settled:1,owner_generation:17});
      return;
    }
    if (r.op === d.OP.DESCRIBE && isArp(f)) {reply(r.op,r.seq,{name:'ARP ON',max:1,def:0,unit:96,names:[]});return;}
    if (r.op === d.OP.DESCRIBE && ours(f)) {reply(r.op,r.seq,{name:'STEP',max:24,def:12,unit:96,names:[]});return;}
    if (r.op === d.OP.PARAM_GET) {reply(r.op,r.seq,{params:f.params.map(q => ({...q,
      value:q.kind===41?q.b+2:q.kind===42?0:q.kind===43?1:isArp(q)?active[q.b]:ours(q)?vals[q.b]:d.KEEP,
      max:q.kind===41?3:q.kind===42?0:q.kind===43?1:isArp(q)?1:ours(q)?24:0}))});return;}
    if (r.op === d.OP.PARAM_SET && ours(f)) {
      if(f.owner_generation!==17||f.expect_bank!==f.a||f.expect!==vals[f.b])return;
      vals[f.b]=f.value;
    }
    if (r.op === d.OP.WATCH) {reply(r.op,r.seq,{mask:f.mask});return;}
    const out = {"""
)

async def first_load_draft_arp(page, w, h):
    await expect(page.locator('#roll-grid')).to_be_visible()
    arp = page.locator('#open-synth-sequence')
    await expect(arp).to_be_visible()
    await expect(arp).to_have_attribute('aria-controls', 'other-view')
    await expect(arp).to_have_attribute('data-on', 'true')

async def adjacent_arp_steps(page, w, h):
    async def tap(selector):
        await page.locator(selector).tap()
    roll = page.locator('#roll-grid')
    panel = page.locator('#live-synth-sequence')
    nav = page.locator('#synth-sequence-nav')
    arp = page.locator('#open-synth-sequence')
    await tap('[data-engine="miami"]')
    await expect(roll).to_be_visible()
    await expect(nav).to_be_hidden()
    await tap('[data-engine="chicago"]')
    await expect(roll).to_be_visible()
    await page.evaluate(TYPED_SEQUENCE_MOCK)
    await page.evaluate('window.__installDnbox(true)')
    await tap('#connect')
    await expect(page.locator('#conn-state')).to_have_text('Live')
    for track, slot, cid, target, raw in [('chicago',0,82,'1',13), ('miami',1,162,'11',11)]:
        if slot == 1:
            await page.evaluate('window.__observeBassBOwner = true')
        await tap(f'[data-engine="{track}"]')
        if slot == 1:
            await page.wait_for_function('window.__pendingBassBArp')
            assert await page.evaluate('window.__pendingBassBArp') == {'hidden': True, 'lamp': None}
        await expect(roll).to_be_visible()
        await expect(panel).to_be_hidden()
        await expect(nav).to_be_visible()
        await expect(arp).to_have_attribute('data-on', 'false' if slot == 0 else 'true')
        await tap('#open-synth-sequence')
        await expect(roll).to_be_hidden()
        await expect(panel).to_be_visible()
        await expect(page.locator('#return-bass-roll')).to_be_focused()
        await expect(panel.locator('.synth-step-grid tbody tr')).to_have_count(16)
        control = panel.locator(f'[data-live-typed-synth="{cid}"]')
        await control.fill(target)
        await control.press('Tab')
        await expect(control).to_have_attribute('value',target)
        assert await page.evaluate("""async ([slot, id, value]) => {
          const d = await import('/remote/dnr3.mjs');
          const journal=window.__dnr3Sent;
          const matches=q=>q.kind===112+slot&&q.a===slot+2&&q.b===slot&&q.c===(id&127);
          const n=journal.findIndex(x=>x.op===d.OP.PARAM_SET&&matches(x.fields)&&
             x.fields.expect_bank===slot+2&&x.fields.expect===12&&x.fields.value===value);
          return n>=0&&journal.slice(n+1).some(x=>x.op===d.OP.PARAM_GET&&x.fields.params.some(matches));
        }""",[slot,cid,raw])
        await tap('#return-bass-roll')
        await expect(roll).to_be_visible()
        await expect(panel).to_be_hidden()
        await expect(page.locator('#open-synth-sequence')).to_be_focused()
    await tap('#open-synth-sequence')
    for kit in ('drum909','drum808'):
        await tap(f'[data-engine="{kit}"]')
        await expect(roll).to_be_hidden()
        await expect(nav).to_be_hidden()
        await expect(page.locator('#other-view [data-drum-note]').first).to_be_visible()
    await tap('[data-engine="breaks"]')
    await expect(roll).to_be_hidden()
    await expect(page.locator('#break-sequence')).to_be_visible()
    await expect(nav).to_be_hidden()
    # DAW map: BREAK Sequence has no Notes roll.
    await expect(page.locator('[data-break-view]')).to_have_count(0)
    await expect(roll).to_be_hidden()
    await tap('[data-engine="miami"]')
    await expect(roll).to_be_visible()
    await expect(panel).to_be_hidden()

async def main():
    global SOURCE
    out_root = ROOT / '.output'; out_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='remote-controls-', dir=out_root) as output:
        SOURCE = Path(output)
        subprocess.run(['node', 'scripts/build-product-site.mjs', '--output', output], cwd=ROOT, check=True, stdout=subprocess.DEVNULL)
        async with async_playwright() as pw:
            browser = await pw.chromium.launch(chromium_sandbox=True)
            n = 0
            try:
                for w, h in SIZES:
                    for case in (drums_default, pages_and_params, accent_row, break_screen, tempo, keybed, reset_knob, midi_unavailable_and_denied, connection, pattern_modes, draft_motion_feedback, preset_banks, first_load_draft_arp, adjacent_arp_steps):
                        context, page, errors = await open_remote(browser, w, h, midi_timeout=2000 if case is pattern_modes else None)
                        await case(page, w, h)
                        assert not errors, errors
                        await context.close(); n += 1
                        print(f'PASS remote {case.__name__} {w}x{h}', flush=True)
            finally:
                await browser.close()
    print(f'REMOTE-CONTROLS-BROWSER cases={n} failures=0')

if __name__ == '__main__':
    asyncio.run(main())
