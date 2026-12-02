# SPDX-License-Identifier: GPL-3.0-only
"""Five real-browser FunkyBeats surfaces, local draft only; no device access.

Serve the actual product build through Playwright routing, without a test HTTP server.
Use Playwright's bundled Chromium with its normal sandbox. Never fall back to
an unsandboxed browser. Each case receives a fresh page and tests an edit plus
its persistence/undo, rather than accepting only that a heading is visible.
"""
import asyncio
import json
import mimetypes
import re
import subprocess
import tempfile
import time
from pathlib import Path
from urllib.parse import unquote, urlparse
from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
SOURCE = None
ORIGIN = 'https://dnbox.test'

async def serve(route):
    url = urlparse(route.request.url)
    if url.netloc != 'dnbox.test':
        await route.abort()
        return
    path = (SOURCE / unquote(url.path).lstrip('/')).resolve()
    if not path.is_relative_to(SOURCE.resolve()):
        await route.fulfill(status=403, body='Forbidden')
        return
    if path.is_dir():
        path /= 'index.html'
    if not path.is_file():
        await route.fulfill(status=404, body='Not found')
        return
    mime = 'text/javascript' if path.suffix == '.mjs' else mimetypes.guess_type(path)[0] or 'application/octet-stream'
    await route.fulfill(status=200, content_type=mime, body=path.read_bytes())

async def open_workspace(page, view, *, touch=False):
    """Use the workspace chooser when the direct workspace links are folded."""
    target = page.locator(f'nav.tabs [data-view="{view}"]')
    chooser = page.locator('#workspace-picker')
    if await chooser.is_visible() and not await target.is_visible():
        await (chooser.tap() if touch else chooser.click())
    await (target.tap() if touch else target.click())

async def roll(page):
    note = page.locator('#roll-grid [data-note]').first
    identity = await note.get_attribute('data-note')
    before = await note.get_attribute('aria-label')
    await note.press('ArrowUp')
    target = page.locator(f'#roll-grid [data-note="{identity}"]')
    await expect(target).not_to_have_attribute('aria-label', before)
    await page.locator('#undo').click()
    await expect(target).to_have_attribute('aria-label', before)

async def sequencer(page):
    # DAW map: 909/808 Sequence is the step grid (no separate drums view in the overflow).
    await page.locator('[data-engine="drum909"]').click()
    await open_workspace(page, 'roll')
    cells = page.locator('.funkybeats-sequencer [data-drum-note]')
    await expect(cells).to_have_count(176)
    cell = cells.first
    before = await cell.get_attribute('aria-pressed')
    await cell.click()
    await expect(cells.first).to_have_attribute('aria-pressed', 'false' if before == 'true' else 'true')
    await page.locator('#undo').click()
    await expect(cells.first).to_have_attribute('aria-pressed', before)

async def mixer(page):
    await open_workspace(page, 'mix')
    # DAW map: one mixer; part-coloured LEVEL faders are cards nudged with +/-.
    faders = page.locator('.mixer .fwc.fader')
    await expect(faders).to_have_count(5)
    slider = faders.first
    before = await slider.locator('output').text_content()
    await slider.focus(); await slider.press('+')
    await expect(slider.locator('output')).not_to_have_text(before)
    after = await slider.locator('output').text_content()
    await open_workspace(page, 'roll')
    await open_workspace(page, 'mix')
    await expect(faders.first.locator('output')).to_have_text(after)
    await page.locator('#undo').click()
    await expect(faders.first.locator('output')).to_have_text(before)

    # FX Reverb and Delay are fully visible beside the strips.
    # Actual painted readout changes for an edited delay control.
    feedback = page.locator('.mix-fx button[aria-label^="DELAY FEEDBACK"]')
    canvas = feedback.locator('canvas')
    await expect(canvas).to_be_visible()
    original = await canvas.evaluate('(c) => c.toDataURL()')
    await feedback.press('Enter')
    field = page.locator('#parameter-value')
    raw = await field.input_value()
    minimum, maximum = await field.get_attribute('min'), await field.get_attribute('max')
    await field.fill(minimum if float(raw) != float(minimum) else maximum)
    await field.press('Enter')
    await field.blur()
    await page.wait_for_function(
        "before => document.querySelector('.mix-fx button[aria-label^=\"DELAY FEEDBACK\"] canvas').toDataURL() !== before",
        arg=original)
    await page.locator('#undo').click()

async def launcher(page):
    await open_workspace(page, 'patterns')
    await expect(page.locator('[data-launch-part]')).to_have_count(80)
    cell = page.locator('[data-launch-part="0"][data-pattern="1"]')
    await cell.click()
    await expect(cell).to_have_attribute('aria-pressed', 'true')
    await open_workspace(page, 'roll')
    await open_workspace(page, 'patterns')
    await expect(cell).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('[data-launch-part="0"][aria-pressed="true"]')).to_have_count(1)
    # LIST 8 / 9, app.mjs wiring: assigned cells carry the Song part colour per launcher row; the current mark follows
    # the header rule (Draft: the held target, else P1) per part, not P1 on every row.
    song = ['#ff9628','#ff4840','#82f05a','#46cdff','#d678ff']
    for ch,color in enumerate(song):
        assert color in (await page.locator(f'[data-launch-part="{ch}"][data-pattern="0"]').get_attribute('style') or ''), ch
    await expect(cell).to_have_attribute('data-current','true')
    await expect(page.locator('[data-launch-part="0"][data-pattern="0"]')).not_to_have_attribute('data-current','true')
    for ch in (1,2,3,4):
        await expect(page.locator(f'[data-launch-part="{ch}"][data-pattern="0"]')).to_have_attribute('data-current','true')
        await expect(page.locator(f'[data-launch-part="{ch}"][data-current="true"]')).to_have_count(1)
    other = page.locator('[data-launch-part="3"][data-pattern="4"]')
    await other.click()
    await expect(other).to_have_attribute('data-current','true')
    await expect(page.locator('[data-launch-part="3"][data-current="true"]')).to_have_count(1)

async def synth(page):
    await page.locator('[data-engine="chicago"]').click()
    await open_workspace(page, 'sound')
    # DAW map: Sound controls are label + glyph + value + unit cards; + nudges, Undo restores.
    slider = page.locator('#other-view .fwc[data-param]').first
    await expect(slider).to_be_visible()
    before = await slider.locator('output').text_content()
    await slider.focus(); await slider.press('+')
    await expect(slider.locator('output')).not_to_have_text(before)
    await expect(slider.locator('output')).not_to_have_text('—')
    await page.locator('#undo').click()
    await expect(slider.locator('output')).to_have_text(before)

async def edit_geometry(page, note):
    # Do not scroll here: that would conceal the Undo clipping regression.
    return await note.evaluate("""n=>{
        const rect=e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}};
        const edge=n.querySelector('[data-edge="end"]'),r=edge.getBoundingClientRect();
        const hit=document.elementFromPoint(r.x+r.width/2,r.y+r.height/2);
        return {main:rect(document.querySelector('main')),roll:rect(document.querySelector('#roll-scroll')),
            note:rect(n),edge:rect(edge),endHit:hit===edge||edge.contains(hit)};
    }""")

async def gesture_edits(page):
    for width,height in [(844,390),(390,844),(1440,900)]:
        await page.set_viewport_size({'width':width,'height':height})
        await page.reload()
        await page.wait_for_function('document.getElementById("status").textContent.startsWith("Draft")')
        await gesture_edits_at_size(page)
        print(f'PASS Undo + resize stable geometry {width}x{height}',flush=True)

async def gesture_edits_at_size(page):
    await expect(page.locator('#roll-grid .note').first).to_be_visible()
    # At portrait fit, a one-step note can be narrower than the two pointer regions.
    # Use the real editor's zoom input before testing its move and resize hit targets.
    if await page.evaluate('innerWidth < 430'):
        await page.locator('#zoom').evaluate('(el)=>{el.value="3";el.dispatchEvent(new Event("input"))}')
    await page.wait_for_function("[...document.querySelectorAll('#roll-grid .note')].some(n=>n.getBoundingClientRect().width>24)", timeout=3500)
    identity = await page.locator('#roll-grid .note').evaluate_all('(ns)=>ns.find(n=>n.getBoundingClientRect().width>24).dataset.note')
    note = page.locator(f'#roll-grid [data-note="{identity}"]')
    await note.scroll_into_view_if_needed()
    geometry = await edit_geometry(page,note)
    assert geometry['endHit'],('Resize edge must receive pointer input before feedback',geometry)
    before = await note.get_attribute('aria-label')
    start,end = map(int,re.search(r'(\d+) to (\d+) samples',before).groups())
    box = await note.bounding_box()
    x,y = box['x']+box['width']/2, box['y']+box['height']/2
    await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+20,y,steps=4); await page.mouse.up()
    after = await note.get_attribute('aria-label')
    moved_start,moved_end = map(int,re.search(r'(\d+) to (\d+) samples',after).groups())
    assert moved_start > start and moved_end-moved_start == end-start
    await page.locator('#undo').click()
    await expect(note).to_have_attribute('aria-label',before)
    restored = await edit_geometry(page,note)
    assert restored==geometry,('Undo feedback must preserve main, roll and selected-note hit geometry',geometry,restored)
    edge = await note.locator('[data-edge="end"]').bounding_box()
    x,y = edge['x']+edge['width']/2, edge['y']+edge['height']/2
    await page.mouse.move(x,y); await page.mouse.down(); await page.mouse.move(x+20,y,steps=4); await page.mouse.up()
    resized_start,resized_end = map(int,re.search(r'(\d+) to (\d+) samples',await note.get_attribute('aria-label')).groups())
    assert resized_start == start and resized_end > end
    await page.locator('#undo').click()
    await expect(note).to_have_attribute('aria-label',before)
    empty = await page.locator('#roll-scroll').evaluate("e=>{const r=e.getBoundingClientRect();for(let y=r.y+10;y<r.bottom-12;y+=15)for(let x=r.x+20;x<r.right-30;x+=25){const t=document.elementFromPoint(x,y);if(t?.closest('#roll-grid')&&!t.closest('[data-note]'))return{x,y};}throw Error('No empty visible roll cell');}")
    count = await page.locator('#roll-grid .note').count()
    # LIST 17 (Ableton Live 12 manual, Editing MIDI): Draw off, a drag on empty selects a span and adds nothing;
    # a double-click on empty adds a note; Draw on, a drag on empty adds a note.
    await page.mouse.move(empty['x'],empty['y']); await page.mouse.down(); await page.mouse.move(empty['x']+15,empty['y'],steps=3); await page.mouse.up()
    await expect(page.locator('#roll-grid .note')).to_have_count(count)
    await page.mouse.dblclick(empty['x'],empty['y'])
    await expect(page.locator('#roll-grid .note')).to_have_count(count+1)
    await page.locator('#undo').click()
    await expect(page.locator('#roll-grid .note')).to_have_count(count)
    await page.mouse.click(empty['x'],empty['y'])
    actions=page.get_by_role('button',name='Roll actions')
    await actions.click()
    await page.get_by_role('button',name='Add note').click()
    await expect(page.locator('#roll-grid .note')).to_have_count(count+1)
    await page.locator('#undo').click()
    await expect(page.locator('#roll-grid .note')).to_have_count(count)

async def gesture_delete(page):
    await expect(page.locator('#roll-grid .note').first).to_be_visible()
    await page.wait_for_function("[...document.querySelectorAll('#roll-grid .note')].some(n=>n.getBoundingClientRect().width>24)", timeout=3500)
    identity = await page.locator('#roll-grid .note').evaluate_all('(ns)=>ns.find(n=>n.getBoundingClientRect().width>24).dataset.note')
    note = page.locator(f'#roll-grid [data-note="{identity}"]')
    await note.scroll_into_view_if_needed()
    before = await note.get_attribute('aria-label')
    client = await page.context.new_cdp_session(page)
    await page.evaluate("""() => {
      window.deleteTouchTrace=[];
      window.recordDeleteTouch=e=>{if(e.pointerType==='touch')deleteTouchTrace.push({type:e.type,time:e.timeStamp,note:e.target.closest?.('[data-note]')?.dataset.note,target:e.target.id});};
      for(const type of ['pointerdown','pointerup','pointercancel'])document.addEventListener(type,recordDeleteTouch,true);
    }""")
    try:
        # Input timing is part of the gesture contract. Controller scheduling
        # must not silently turn the positive double tap into two slow taps.
        for name, offsets, expected in [('implicit-delayed',None,1),('fast-stamped',[0,.02,.10,.12],0),('slow-stamped',[0,.02,.50,.52],1)]:
            await page.locator('#roll-scroll').press('Escape')
            await note.scroll_into_view_if_needed()
            box=await note.bounding_box()
            await page.evaluate('deleteTouchTrace=[]')
            base=time.time()-.1
            for i in range(4):
                if i==2: await asyncio.sleep(.6)  # deliberate host delivery delay
                event={'type':'touchStart' if i%2==0 else 'touchEnd','touchPoints':[{'x':box['x']+box['width']/2,'y':box['y']+box['height']/2,'id':1}] if i%2==0 else []}
                if offsets is not None: event['timestamp']=base+offsets[i]
                await client.send('Input.dispatchTouchEvent',event)
            trace=await page.evaluate('deleteTouchTrace')
            downs=[e for e in trace if e['type']=='pointerdown'];ups=[e for e in trace if e['type']=='pointerup']
            assert len(downs)==2 and len(ups)==2 and all(e.get('note')==identity for e in downs),trace
            assert all(e['target']=='roll-scroll' for e in ups) and not any(e['type']=='pointercancel' for e in trace),trace
            delta=ups[1]['time']-ups[0]['time']
            if offsets is None: assert delta>=350,trace
            else:
                assert abs(delta-(offsets[3]-offsets[1])*1000)<2,trace
                assert all(abs(ups[i]['time']-downs[i]['time']-20)<2 for i in range(2)),trace
            await expect(note).to_have_count(expected)
            print('TOUCH_DELETE',name,json.dumps(trace),flush=True)
            if expected==0:
                await page.locator('#undo').click()
                await expect(note).to_have_attribute('aria-label',before)
            else: await expect(note).to_have_attribute('aria-label',before)
    finally:
        await client.detach()
        await page.evaluate("""() => {for(const type of ['pointerdown','pointerup','pointercancel'])document.removeEventListener(type,recordDeleteTouch,true);delete window.recordDeleteTouch;delete window.deleteTouchTrace;}""")

async def gesture_navigation(page):
    viewport = page.locator('#roll-scroll')
    box = await viewport.bounding_box()
    snapshot = await page.locator('#roll-grid .note').evaluate_all('(ns)=>ns.map(n=>n.getAttribute("aria-label"))')
    await page.locator('#zoom').evaluate('(el)=>{el.value="1.5";el.dispatchEvent(new Event("input"))}')
    x,y = box['x']+box['width']/2, box['y']+box['height']/2
    client = await page.context.new_cdp_session(page)
    async def touch(kind, points):
        await client.send('Input.dispatchTouchEvent', {'type':kind,'touchPoints':[{'x':a,'y':b,'id':i,'radiusX':1,'radiusY':1} for i,a,b in points]})
    before = await page.locator('#roll-grid').evaluate('(e)=>e.offsetWidth')
    await touch('touchStart', [(1,x-40,y),(2,x+40,y)])
    await touch('touchMove', [(1,x-80,y),(2,x+80,y)])
    await touch('touchEnd', [])
    await expect(page.locator('#zoom')).to_have_value('3')
    assert abs(await page.locator('#roll-grid').evaluate('(e)=>e.offsetWidth')-before*2) <= 1
    top = await viewport.evaluate('(e)=>e.scrollTop')
    await touch('touchStart', [(1,x-40,y),(2,x+40,y)])
    await touch('touchMove', [(1,x-40,y-20),(2,x+40,y-20)])
    await touch('touchEnd', [])
    assert abs(await viewport.evaluate('(e)=>e.scrollTop')-top-20) < 2
    assert await page.locator('#roll-grid .note').evaluate_all('(ns)=>ns.map(n=>n.getAttribute("aria-label"))') == snapshot
    await client.detach()
    zoomed_width = await page.locator('#roll-grid').evaluate('(e)=>e.offsetWidth')
    async with page.expect_download() as requested:
        await page.evaluate("document.getElementById('draft-save').click()")
    download = await requested.value
    draft = Path(await download.path()).read_bytes()
    await page.locator('#zoom').evaluate('(el)=>{el.value="1";el.dispatchEvent(new Event("input"))}')
    await page.locator('#draft-file').set_input_files({'name':'roundtrip.json','mimeType':'application/json','buffer':draft})
    await page.locator('#draft-replace').click()
    assert await page.locator('#roll-grid').evaluate('(e)=>e.offsetWidth') == zoomed_width

async def shift_wheel_pan(page):
    viewport = page.locator('#roll-scroll')
    notes = page.locator('#roll-grid [data-note]')
    before_notes = await notes.evaluate_all(
        'items=>items.map(n=>[n.dataset.note,n.getAttribute("aria-label")])')
    zoom = page.locator('#zoom')
    await zoom.evaluate('el=>{el.value="3";el.dispatchEvent(new Event("input"))}')
    box = await viewport.bounding_box()
    await page.mouse.move(box['x'] + box['width']/2, box['y'] + box['height']/2)

    async def position():
        return await viewport.evaluate('el=>[el.scrollLeft,el.scrollTop]')

    left, top = await position()
    # Use the browser gesture, then cover engines that deliver translated deltaX.
    await page.keyboard.down('Shift')
    try:
        await page.mouse.wheel(0, 48)
    finally:
        await page.keyboard.up('Shift')
    await page.wait_for_function(
        'x=>document.getElementById("roll-scroll").scrollLeft===x', arg=left+48,
        timeout=10000)
    assert await position() == [left+48, top]
    # Let the velocity lane's scroll sync settle; a pending sync event would otherwise pull the next pan back.
    await page.wait_for_function(
        'x=>document.getElementById("velocity").scrollLeft===x', arg=left+48, timeout=3000)
    await page.evaluate('()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(()=>setTimeout(r,0))))')
    await viewport.dispatch_event('wheel', dict(shiftKey=True, deltaX=29, deltaY=29,
                                                bubbles=True, cancelable=True))
    # The gate run saw this read race the scroll update; wait for it, then assert exactly.
    await page.wait_for_function(
        'x=>document.getElementById("roll-scroll").scrollLeft===x', arg=left+77,
        timeout=10000)
    assert await position() == [left+77, top]
    await page.mouse.wheel(0, 24)
    await page.wait_for_function(
        'y=>document.getElementById("roll-scroll").scrollTop===y', arg=top+24,
        timeout=10000)
    assert await position() == [left+77, top+24]
    await expect(zoom).to_have_value('3')
    assert await notes.evaluate_all(
        'items=>items.map(n=>[n.dataset.note,n.getAttribute("aria-label")])') == before_notes


async def no_tool_row(page):
    screenshots = ROOT / 'build/remote-gestures'
    screenshots.mkdir(parents=True, exist_ok=True)
    await expect(page.locator('.roll-tools')).to_have_count(0)
    await expect(page.locator('[data-mode]:visible')).to_have_count(0)
    await page.screenshot(path=str(screenshots / '844x390.png'))
    await page.set_viewport_size({'width':1440,'height':900})
    await expect(page.locator('.roll-tools')).to_have_count(0)
    await expect(page.locator('[data-mode]:visible')).to_have_count(0)
    await page.screenshot(path=str(screenshots / '1440x900.png'))

async def draft_state(page):
    # DAW map: Save lives once, on Projects; the helper triggers that same shared Save action without leaving the page.
    # Chromium drops an 11th download inside about a second, so the helper paces itself the way the old menu clicks did.
    async with page.expect_download() as requested:
        await page.evaluate("document.getElementById('draft-save').click()")
    result = json.loads(Path(await (await requested.value).path()).read_text())
    await page.wait_for_timeout(250)
    return result

async def load_draft(page, state):
    await page.locator('#draft-file').set_input_files({'name':'step-roundtrip.json','mimeType':'application/json','buffer':json.dumps(state).encode()})
    await page.locator('#draft-replace').click()

async def tap_at_center(page, control):
    box = await control.bounding_box()
    assert box, 'The touch target must be rendered'
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
    assert 0 <= x < page.viewport_size['width'] and 0 <= y < page.viewport_size['height'], box
    assert await control.evaluate('(el, [x,y]) => el.contains(document.elementFromPoint(x,y))', [x, y])
    await page.touchscreen.tap(x, y)


async def reachable_navigation(page):
    # DAW map: no overflow menu; Save / Open / Review are reachable once, on Projects, at every phone size.
    await expect(page.locator('.overflow')).to_have_count(0)
    for width, height in [(844,390), (667,375), (320,568)]:
        await page.set_viewport_size({'width':width, 'height':height})
        await open_workspace(page, 'files', touch=True)
        for name in ('Download draft', 'Open draft', 'Review changes'):
            await expect(page.locator('#other-view').get_by_role('button', name=name, exact=True)).to_be_in_viewport(ratio=1)
        review = page.locator('#other-view').get_by_role('button', name='Review changes', exact=True)
        await tap_at_center(page, review)
        await expect(page.locator('#review-dialog')).to_be_visible()
        await page.keyboard.press('Escape')
        await expect(page.locator('#review-dialog')).to_be_hidden()
        await expect(review).to_be_focused()

        await open_workspace(page, 'song', touch=True)
        await expect(page.locator('#song-add')).to_be_visible()
        await page.locator('#song-patterns').tap()
        await expect(page.get_by_role('button', name='Draft Targets')).to_be_focused()
        await expect(page.locator('[data-launch-part]')).to_have_count(80)
        await page.get_by_role('button', name='P17–P32').tap()
        target=page.locator('[data-launch-part="0"][data-pattern="18"]')
        bounds=await target.bounding_box()
        assert min(bounds['height'],bounds['width']) >= 44, bounds
        await target.tap()
        await page.get_by_role('button', name='P1–P16').tap()
        await expect(page.get_by_label('P19 Draft target, other bank')).to_be_visible()
        await page.locator('#patterns-song').tap()
        await expect(page.locator('#song-add')).to_be_focused()
        await page.locator('#song-add').tap()
        for control in await page.locator('.song-head button, .song-composer select, .song-actions button').all():
            bounds=await control.bounding_box()
            assert min(bounds['height'],bounds['width']) >= 44, (width, height, await control.evaluate('e=>e.outerHTML'), bounds)
        pick=page.locator('[data-song-pick="0"]')
        await expect(pick).to_be_focused()
        await expect(pick).to_have_value('18')
        await expect(page.locator('[data-song-pick="1"]')).to_have_value('0')
        await expect(page.locator('[data-song-pick="repeats"]')).to_have_value('1')
        await page.locator('[data-song-pick="repeats"]').select_option('8')
        await page.locator('#song-save').tap()
        await expect(page.locator('[data-song-edit="0"]')).to_be_focused()
        await expect(page.locator('.song-rep')).to_have_text('8')
        await page.locator('#song-add').tap()
        await pick.select_option('30')
        await page.locator('#song-save').tap()
        await page.locator('[data-song-edit="1"]').tap()
        await page.get_by_role('button', name='Move up').tap()
        await expect(page.get_by_role('heading', name='Edit row 1')).to_be_visible()
        await expect(page.locator('#song-save')).to_be_focused()
        await expect(pick).to_have_value('30')
        await page.get_by_role('button', name='Remove row').tap()
        await expect(page.locator('[data-song-edit="0"]')).to_be_focused()
        for _ in range(4):
            await page.locator('#song-undo').tap()
        await expect(page.get_by_text('No song rows')).to_be_visible()
        await expect(page.locator('#song-add')).to_be_focused()

        for kit in ['909','808']:
            await tap_at_center(page, page.get_by_role('button', name=kit, exact=True))
            await open_workspace(page, 'roll', touch=True)
            await expect(page.locator('[data-drum-note]')).to_have_count(176)
            # DAW map: no 909/808 Notes piano roll; the 11x16 step grid is the drum editor.
            await expect(page.get_by_role('button', name='Notes', exact=True)).to_have_count(0)


async def keyboard_note_navigation(page):
    state = await draft_state(page)
    end = json.loads((ROOT / 'web/product-site/remote/trace.json').read_text())['endSample']
    pulse = dict(track='drum909', note=36, velocity=88, channel=9, sourceOrder=None, pulse=True)
    state['notes'] = [dict(pulse, id=f'draft{id}', start=at, end=at)
                      for id, at in [(903,end), (902,end//2), (901,0)]]
    state['context'].update(part='drum909', view='roll', selected='draft901', selection=['draft901'])
    await load_draft(page, state)
    roll = page.get_by_label('Piano roll')
    await expect(roll).to_be_visible()  # Explicit view in an older draft stays a roll.
    await expect(roll).to_have_accessible_description(re.compile(r'Page Up.*Page Down.*Delete', re.I))
    first, middle, terminal = (roll.locator(f'[data-note="draft{id}"]') for id in [901,902,903])
    await page.locator('#zoom').evaluate('el => {el.value="2"; el.dispatchEvent(new Event("input"));}')
    await roll.press('PageDown')
    await expect(first).to_be_focused()
    await expect(terminal).not_to_be_in_viewport()
    await page.keyboard.press('PageDown')
    await expect(middle).to_be_focused()
    await page.keyboard.press('PageDown')
    await expect(terminal).to_be_focused()
    await expect(terminal).to_be_in_viewport()
    await page.get_by_role('button',name='Roll actions').press('Enter')
    await expect(page.get_by_role('combobox',name='Step',exact=True)).to_have_value('16')
    await page.keyboard.press('Escape')
    await terminal.focus()
    await page.keyboard.press('PageDown')
    await expect(terminal).to_be_focused()
    await page.keyboard.press('PageUp')
    await expect(middle).to_be_focused()
    await expect(page.get_by_role('button', name='Undo', exact=True)).to_be_disabled()
    assert (await draft_state(page))['notes'] == state['notes']

    await middle.press('Delete')
    await expect(middle).to_have_count(0)
    await expect(terminal).to_be_focused()
    await page.keyboard.press('Backspace')
    await expect(terminal).to_have_count(0)
    await expect(first).to_be_focused()
    await page.keyboard.press('Delete')
    await expect(first).to_have_count(0)
    await expect(roll).to_be_focused()


async def redraw_keyboard_focus(page):
    await page.get_by_role('button', name='909', exact=True).click()
    await open_workspace(page, 'roll')
    cell = page.locator('[data-drum-note]').last
    before = await cell.get_attribute('aria-pressed')
    await cell.focus()
    await expect(cell).to_be_in_viewport()
    await cell.press('Enter')
    await expect(cell).to_have_attribute('aria-pressed', 'false' if before == 'true' else 'true')
    await expect(cell).to_be_focused()
    await expect(cell).to_be_in_viewport()
    lane = page.locator('[data-lane-cycle]')
    await lane.press('Space')
    await expect(lane).to_have_accessible_name(re.compile(r'^CHANCE\b'))
    await expect(lane).to_be_focused()
    # DAW map: the voice is picked from its row name in the grid, not a separate select.
    snare = page.get_by_role('button', name='SNARE', exact=True)
    await snare.press('Enter')
    voice_dialog = page.get_by_role('dialog', name='Voice steps')
    await expect(voice_dialog.get_by_role('combobox', name='Voice')).to_have_value('1')
    await voice_dialog.get_by_role('button', name='Close').press('Enter')
    await expect(snare).to_be_focused()
    await expect(snare.locator('xpath=ancestor::*[contains(@class,"seq-row")][1]')).to_have_class(re.compile(r'\bsel\b'))

    await page.locator('[data-engine="chicago"]').click()
    await open_workspace(page, 'sound')
    bank = page.get_by_role('combobox', name='Engine')
    await bank.focus()
    await bank.select_option('JUNO')
    await expect(bank).to_have_value('JUNO')
    await expect(bank).to_be_focused()


async def motion_keyboard_selection(page):
    await open_workspace(page, 'locks')
    await expect(page.locator('[data-engine="chicago"]')).to_have_attribute('aria-pressed', 'true')
    await page.locator('#other-view').get_by_role('button', name='Bass B', exact=True).press('Enter')
    await expect(page.locator('[data-engine="miami"]')).to_have_attribute('aria-pressed', 'true')
    lane = page.locator('#roll-motion')
    await expect(lane).to_contain_text('WAVE')
    clear = lane.get_by_role('button', name='Clear the selected WAVE step')
    assert (await clear.bounding_box())['height']>=24
    undo = page.locator('#undo')
    for number, key in [(6,'Enter'), (9,'Space')]:
        cell = page.get_by_role('button', name=f'Step {number}, unset', exact=True)
        await cell.press(key)
        await expect(cell).to_be_focused()
        await expect(cell).to_have_attribute('aria-pressed', 'true')
        await expect(page.locator('#motion-readout')).to_have_text(f'Step {number} · unset')
        await expect(undo).to_be_disabled()


async def song_arrangement_table(page):
    await open_workspace(page, 'patterns')
    for part, pattern in enumerate([2, 4, 6, 8, 10]):
        await page.locator(f'[data-launch-part="{part}"][data-pattern="{pattern}"]').click()
    await open_workspace(page, 'song')
    table = page.get_by_role('table', name='Arrangement')
    await expect(table.get_by_role('columnheader')).to_have_text(
        ['Row', '909', '808', 'BREAK', 'Bass A', 'Bass B', 'Repeats'])
    add = page.get_by_role('button', name='Add row')
    save = page.get_by_role('button', name='Save row')
    for _ in range(2):
        await add.press('Enter')
        await save.press('Enter')
    row = table.get_by_role('row').nth(1)
    await expect(row.get_by_role('cell')).to_have_text(['P3', 'P5', 'P11', 'P7', 'P9', '1'])
    edit = page.get_by_role('button', name='Edit row 1')
    repeat = page.get_by_role('combobox', name='Repeats')
    for value, total in [('4', '5'), ('5', '6')]:
        await edit.press('Enter')
        await repeat.select_option(value)
        await save.press('Enter')
        await expect(edit).to_be_focused()
        await expect(row.locator('.song-rep')).to_have_text(value)
        await expect(page.locator('.song-len')).to_have_text(f'2 rows · {total} bars', ignore_case=True)


async def desktop_pattern_overview(page):
    await page.set_viewport_size({'width': 1440, 'height': 900})
    await open_workspace(page, 'patterns')
    await expect(page.locator('[data-launch-part]')).to_have_count(160)
    await expect(page.get_by_role('group', name='Pattern bank')).to_have_count(0)
    pad = page.get_by_role('button', name='909 P17, not loaded', exact=True)
    await pad.click()
    await expect(pad).to_have_count(0)
    selected = page.get_by_role('button', name='909 P17, selected in Draft, not loaded', exact=True)
    await expect(selected).to_be_focused()
    await expect(selected).to_have_attribute('aria-pressed', 'true')


async def motion_precision_entry(page):
    await open_workspace(page, 'locks')
    await page.locator('#other-view').get_by_role('button', name='Bass B', exact=True).tap()
    step = page.locator('#motion-grid [data-motion-step="5"]')
    await step.tap()
    dialog = page.get_by_role('dialog', name='MIAMI WAVE · Step 6')
    await expect(dialog).to_be_visible()
    await expect(page.locator('#undo')).to_be_disabled()
    value = dialog.get_by_role('spinbutton', name='Raw value')
    await value.fill('73')
    await dialog.get_by_role('button', name='Cancel').click()
    await expect(step).to_be_focused()
    await expect(step).to_have_accessible_name('Step 6, unset')
    await step.tap()
    await value.fill('73')
    await dialog.get_by_role('button', name='Set point').click()
    await expect(step).to_be_focused()
    await expect(step).to_have_accessible_name(re.compile(r'Step 6, 73 '))
    await expect(page.locator('#motion-selection span')).to_have_text('Step 6')
    await page.locator('#undo').click()
    await expect(step).to_have_accessible_name('Step 6, unset')
    next_step = page.locator('#motion-grid [data-motion-step="6"]')
    await next_step.press('ArrowUp')
    await expect(next_step).to_be_focused()
    await expect(next_step).to_have_accessible_name(re.compile(r'Step 7, 1 '))
    await expect(step).to_have_accessible_name('Step 6, unset')
    box = await step.bounding_box()
    x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] - 3
    await page.mouse.move(x, y)
    await page.mouse.down()
    await page.mouse.move(x, y - 13, steps=4)
    await page.mouse.up()
    await expect(dialog).to_be_hidden()
    await expect(step).not_to_have_accessible_name('Step 6, unset')
    await page.locator('#undo').click()
    await expect(step).to_have_accessible_name('Step 6, unset')


async def project_action_labels(page):
    await open_workspace(page, 'files')
    await expect(page.get_by_role('button', name='Download draft')).to_be_enabled()
    await expect(page.get_by_role('button', name='Open draft')).to_be_enabled()
    review = page.get_by_role('button', name='Review changes')
    await review.click()
    await expect(page.get_by_role('dialog', name='Review changes')).to_be_visible()
    await page.get_by_role('button', name='Close', exact=True).click()
    await expect(review).to_be_focused()


async def step_roll(page):
    state = await draft_state(page)
    first = next(n for n in state['notes'] if n['track']=='chicago')
    chord = dict(first, id='draft999', sourceOrder=None, note=first['note']+4, velocity=80)
    state['notes'].append(chord)
    await load_draft(page, state)
    before = (await draft_state(page))['notes']
    cell = page.locator('#velocity [data-lane-step="0"]')
    # LIST 17 (Ableton Live 12 manual, Editing MIDI): Velocity and Chance have one marker per note, so the chord step has two.
    await expect(page.locator('#velocity [data-lane-step]')).to_have_count(17)
    await expect(cell).to_have_count(2)
    marker = page.locator(f'#velocity [data-lane-note="{chord["id"]}"]')
    await expect(marker).to_have_attribute('aria-valuetext','80')
    await expect(page.locator(f'#velocity [data-lane-note="{first["id"]}"]')).not_to_have_attribute('aria-valuetext','80')
    for kind, key in [('velocity','velocity'),('chance','chance'),('pan','pan'),('pitch','note')]:
        await page.locator('#lane-kind').evaluate('(e,k)=>{e.value=k;e.dispatchEvent(new Event("change"))}',kind)
        original = (await draft_state(page))['notes']
        per_note = kind in ('velocity','chance')
        if not per_note:
            await expect(cell).to_have_attribute('aria-label', re.compile('2 notes'))
        await (marker if per_note else cell).press('ArrowDown' if kind=='chance' else 'ArrowUp')
        edited = (await draft_state(page))['notes']
        ids = {chord['id']} if per_note else {first['id'],chord['id']}
        for old,new in zip(original,edited):
            if old['id'] in ids:
                assert old.get(key) != new.get(key), (kind,old,new)
                assert (old['start'],old['end'],old['id']) == (new['start'],new['end'],new['id'])
            else:
                assert old == new
        await page.locator('#undo').click()
        assert (await draft_state(page))['notes'] == original
        await page.locator('#redo').click()
        assert (await draft_state(page))['notes'] == edited
        await page.locator('#undo').click()
    assert (await draft_state(page))['notes'] == before
    await page.locator('#lane-kind').evaluate('(e)=>{e.value="velocity";e.dispatchEvent(new Event("change"))}')
    await marker.scroll_into_view_if_needed()
    track = await page.locator('#velocity .lane-track').bounding_box()
    lane_box = await page.locator('#velocity').bounding_box()
    # Draw off: a marker drag changes only its own note, even when the pointer crosses into other steps.
    mb = await marker.bounding_box()
    await page.mouse.move(mb['x']+mb['width']/2,lane_box['y']+lane_box['height']-10)
    await page.mouse.down()
    await page.mouse.move(track['x']+track['width']*4.5/16,lane_box['y']+10,steps=3)
    await page.mouse.up()
    one = (await draft_state(page))['notes']
    assert [b['id'] for a,b in zip(before,one) if a!=b]==[chord['id']], [(a,b) for a,b in zip(before,one) if a!=b]
    await page.locator('#undo').click()
    assert (await draft_state(page))['notes']==before
    await page.locator('#lane-kind').evaluate('(e)=>{e.value="pan";e.dispatchEvent(new Event("change"))}')
    await cell.scroll_into_view_if_needed()
    box = await cell.bounding_box()
    client = await page.context.new_cdp_session(page)
    x,y = box['x']+box['width']/2,box['y']+10
    await client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'id':1,'x':x,'y':y}]})
    await client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[{'id':1,'x':x,'y':y},{'id':2,'x':x+30,'y':y+10}]})
    await client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
    assert (await draft_state(page))['notes'] == before
    note = page.locator('#roll-grid [data-note="'+first['id']+'"]')
    await note.scroll_into_view_if_needed()
    nb = await note.bounding_box()
    lb = await cell.bounding_box()
    roll_point = {'id':11,'x':nb['x']+nb['width']/2,'y':nb['y']+nb['height']/2}
    lane_point = {'id':12,'x':lb['x']+lb['width']/2,'y':lb['y']+10}
    for start,second in [(roll_point,lane_point),(lane_point,roll_point)]:
        await client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[start]})
        await client.send('Input.dispatchTouchEvent',{'type':'touchStart','touchPoints':[start,second]})
        await client.send('Input.dispatchTouchEvent',{'type':'touchEnd','touchPoints':[]})
        assert (await draft_state(page))['notes'] == before
    await client.detach()
    await cell.press('ArrowRight')
    exported = await draft_state(page)
    await load_draft(page,exported)
    assert (await draft_state(page))['notes'] == exported['notes']

async def step_drums(page):
    for kit in ['909','808']:
        await page.locator('[data-engine="drum'+kit+'"]').click()
        await open_workspace(page, 'roll')
        cells = page.locator('#drum-lane [data-lane-step]')
        await expect(cells).to_have_count(16)
        if kit=='808':
            await expect(page.locator('#drum-lane [data-lane-step]:disabled')).to_have_count(16)
            await page.locator('[data-select-voice="1"]').click()
            await page.get_by_role('dialog', name='Voice steps').get_by_role('button', name='Close').click()
        cell = page.locator('#drum-lane [data-lane-step]:not(:disabled)').first
        before = (await draft_state(page))['notes']
        for _ in range(4):
            kind = await page.locator('#lane-kind').input_value()
            print('STEP_DRUM_CONTROL',kit,kind,flush=True)
            await cell.press('ArrowDown' if kind=='chance' else 'ArrowUp')
            after = (await draft_state(page))['notes']
            changes = [(a,b) for a,b in zip(before,after) if a!=b]
            assert changes, (kit,kind)
            for a,b in changes:
                assert a['track']==b['track']=='drum'+kit
                assert (a['note'],a['start'],a['end'])==(b['note'],b['start'],b['end'])
                if kind=='pitch': assert b['pitchOffset']==1
            if kind=='pitch':
                # DAW map: no 909/808 Notes roll; pitch stays a lane under the steps.
                await expect(page.locator('#drum-lane')).to_contain_text('+1')
            await page.locator('#undo').click()
            assert (await draft_state(page))['notes']==before
            await page.locator('[data-lane-cycle]').click()
        assert await page.locator('.drum-step-lane').evaluate('e=>e.getBoundingClientRect().height') <= 49
        assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        await expect(page.locator('#inspector')).to_have_count(0)

async def step_window_boundary(page):
    state = await draft_state(page)
    end = json.loads((ROOT / 'web/product-site/remote/trace.json').read_text())['endSample']
    state['notes'] = [dict(id='draft900', track='drum909', note=36, velocity=88,
                           channel=9, start=end, end=end, sourceOrder=None, pulse=True)]
    state['context'].update(part='drum909', view='drums', lane='velocity',
                            selected=None, selection=[], drumVoice=0)
    await load_draft(page, state)
    last = page.locator('#drum-lane [data-lane-step="15"]')
    await expect(last).to_be_disabled(timeout=3000)
    start = round(15 * end / 16)
    state['notes'].append(dict(state['notes'][0], id='draft901', start=start,
                               end=start, velocity=100))
    await load_draft(page, state)
    await expect(last).to_have_attribute('aria-label', 'Step 16, 1 notes, velocity 100')
    await last.press('ArrowUp')
    edited = {note['id']: note for note in (await draft_state(page))['notes']}
    assert edited['draft900'] == state['notes'][0]
    assert edited['draft901'] == dict(state['notes'][1], velocity=101)
    await page.locator('#undo').click()
    assert (await draft_state(page))['notes'] == state['notes']


async def thin_step_lanes(page):
    await expect(page.locator('#inspector')).to_have_count(0)
    for width,height in [(844,390),(1440,900)]:
        await page.set_viewport_size({'width':width,'height':height})
        assert await page.locator('.lane').evaluate('e=>e.getBoundingClientRect().height') <= 49
        assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
        target = ROOT/'build/remote-step-lanes'
        target.mkdir(parents=True,exist_ok=True)
        await page.screenshot(path=str(target/f'{width}x{height}.png'))

async def full_envelopes(page):
    # DAW map: the envelope is a numbered firmware section of four label + glyph + value + unit cards.
    await open_workspace(page, 'sound')
    root = page.locator('#other-view .fw-section', has=page.locator('h3', has_text='ENVELOPE'))
    buttons = root.locator('.fwc[data-param]')
    for part in ['chicago','miami']:
        await page.locator('[data-engine="'+part+'"]').click()
        for bank in ['CHICAGO','JUNO']:
            await page.locator('#sound-bank').select_option(bank)
            await expect(buttons).to_have_count(4)
            for width,height in [(390,844),(844,390),(1440,900)]:
                await page.set_viewport_size({'width':width,'height':height})
                await expect(root).to_be_visible()
            for button in await buttons.all():
                initial = await button.locator('output').inner_text()
                start = await button.evaluate("e=>e.style.getPropertyValue('--v')")
                await button.press('Enter')
                field = page.locator('#parameter-value')
                await field.fill('115')
                await field.press('Enter')
                await expect(button.locator('output')).not_to_have_text(initial)
                assert await button.evaluate("e=>e.style.getPropertyValue('--v')") != start
                await page.locator('#undo').click()
                await expect(button.locator('output')).to_have_text(initial)
            await buttons.first.focus(); await buttons.first.press('+')
            saved = await draft_state(page)
            shown = await buttons.first.locator('output').inner_text()
            await load_draft(page,saved)
            await expect(buttons.first.locator('output')).to_have_text(shown)

async def break_and_tape(page):
    await page.locator('[data-engine="breaks"]').click()
    await expect(page.locator('[data-break-step]')).to_have_count(16)
    # DAW map: the site's starting-break preview picker is not part of the firmware BREAK page.
    await expect(page.locator('#break-sequence [data-action="play"]')).to_have_count(0)
    await expect(page.locator('#break-sequence')).not_to_contain_text('Starting break')
    await expect(page.locator('[data-break-loop="0"][data-break-value=""]')).to_have_attribute('aria-pressed','true')
    await page.locator('[data-break-slot="0"] summary').click()
    await page.locator('[data-break-loop="0"][data-break-value="personal-br1-zone2"]').click()
    await page.locator('[data-break-slot="1"] summary').click()
    await page.locator('[data-break-loop="1"][data-break-value="personal-br2-zone1"]').click()
    await page.locator('[data-break-rate="1/8"]').click()
    await page.locator('[data-break-step="15"]').click()
    await page.locator('[data-break-open-slices]').click()
    await page.locator('[data-break-slice="32"]').click()
    await page.locator('#undo').click()
    await expect(page.locator('[data-break-step="15"]')).to_have_attribute('data-value','0')
    await page.locator('#redo').click()
    await expect(page.locator('[data-break-step="15"]')).to_have_attribute('data-value','32')
    await open_workspace(page, 'mix')  # DAW map: FX are always visible beside the mixer
    wear = page.locator('button[data-mix-param-label="Tape Wear"]')
    await expect(wear.locator('output')).to_have_text('50%')
    painted = await wear.locator('canvas').evaluate('el => el.toDataURL()')
    await wear.press('Enter')
    field = page.locator('#parameter-value')
    await field.fill('127')
    await field.press('Enter')
    await expect(wear.locator('output')).to_have_text('100%')
    await page.wait_for_function("before => document.querySelector('[data-mix-param-label=\"Tape Wear\"] canvas').toDataURL() !== before",arg=painted)
    state = await draft_state(page)
    assert state['breakSequence'] == {'loops':['personal-br1-zone2','personal-br2-zone1'], 'rate':'1/8', 'slices':[0]*15+[32], 'steps':[False]*16}
    assert {'id':'catalog/1551', 'value':127} in state['parameters']
    await load_draft(page, state)
    await expect(wear.locator('output')).to_have_text('100%')
    await open_workspace(page, 'roll')
    await expect(page.locator('[data-break-step="15"]')).to_have_attribute('data-value','32')
    broken = dict(state, breakSequence=dict(state['breakSequence'],loops=['unknown-loop',None]))
    await page.locator('#draft-file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':json.dumps(broken).encode()})
    await expect(page.locator('#status')).to_have_text('Invalid BREAK sequence')
    await expect(page.locator('[data-break-loop="0"][data-break-value="personal-br1-zone2"]')).to_have_attribute('aria-pressed','true')
    old = dict(state)
    del old['breakSequence']
    old['notes'].append(dict(id='draft998', track='breaks', note=60, velocity=100, channel=0, start=0, end=500, sourceOrder=None, pulse=False))
    await load_draft(page, old)
    await open_workspace(page, 'roll')
    await expect(page.locator('[data-break-step="15"]')).to_have_attribute('data-value','0')
    await expect(page.locator('[data-break-loop="0"][data-break-value=""]')).to_have_attribute('aria-pressed','true')
    assert not await page.locator('#roll-view').is_visible()
    # DAW map: BREAK Sequence is the 16 slice + HIT view only; there is no BREAK Notes roll.
    await expect(page.locator('[data-break-view]')).to_have_count(0)
    await expect(page.locator('[data-note="draft998"]')).to_be_hidden()
    legacy_file = await draft_state(page)
    assert next(n for n in legacy_file['notes'] if n['id']=='draft998')['note'] == 60  # kept untouched in the Draft
    assert 'breakSequence' not in legacy_file
    await page.locator('[data-engine="chicago"]').click()
    await expect(page.locator('#roll-view')).to_be_visible()
    await page.locator('#connect').click()
    await expect(page.locator('#conn-state')).to_have_text(re.compile(r'^Draft( · .+)?$'))
    await page.locator('[data-engine="breaks"]').click()
    await expect(page.locator('#break-sequence')).not_to_contain_text('Starting break')
    await expect(page.locator('#break-sequence [data-action="play"]')).to_have_count(0)
    await page.locator('[data-break-step="2"]').click()
    await page.locator('[data-break-open-slices]').click()
    await page.locator('[data-break-slice="6"]').click()
    await expect(page.locator('[data-break-step="2"]')).to_have_attribute('data-value','6')
    assert await page.locator('#apply').count() == 0

async def draft_arp_navigation(page):
    # Pass22 s18 was Miami Sequence + WAVE, not ARP. Use all source-backed ARP engines,
    # and explicitly prove that Miami does not advertise an ARP shortcut.
    for width, height in [(844,390), (390,844), (1024,640)]:
        await page.set_viewport_size({'width':width, 'height':height})
        await page.locator('[data-engine="chicago"]').click()
        await open_workspace(page, 'sound')
        for engine in ['CHICAGO', 'SUPERJ6', 'SYNTH ONE']:
            await page.locator('#sound-bank').select_option(label=engine)
            await open_workspace(page, 'roll')
            arp = page.locator('#open-synth-sequence')
            await expect(arp).to_be_visible()
            await expect(arp).to_have_attribute('aria-controls', 'other-view')
            await arp.press('Enter')
            await expect(page.locator('.tab[data-view="sound"]')).to_have_attribute('aria-current', 'page')
            section = page.locator('#other-view .daw-sound .fw-section.current')
            await expect(section).to_have_attribute('aria-label', re.compile(r'^\d+ ARP'))
            card = section.locator('.fwc[data-param]').first
            await expect(card).to_be_focused()
            await expect(card).to_be_in_viewport()
            await expect(page.locator('#live-synth-sequence')).to_be_hidden()
            await page.locator('#return-draft-roll').press('Enter')
            await expect(arp).to_be_focused()
            await open_workspace(page, 'sound')
        await page.locator('#sound-bank').select_option(label='MIAMI')
        await open_workspace(page, 'roll')
        await expect(page.locator('#open-synth-sequence')).to_be_hidden()
        await page.locator('#open-synth-sequence').evaluate('el => el.click()')
        await expect(page.locator('#roll-view')).to_be_visible()


async def connection_notice_layout(page):
    shell = page.locator('.daw-top')
    button = page.locator('#connect')
    status = page.locator('#conn-state')
    panel = page.locator('#connection-result')
    message = page.locator('#connection-message')
    close = page.locator('#close-connection')

    async def geometry():
        return [await page.locator(selector).bounding_box() for selector in (
            '.daw-top', '.transport-bar', '.strip-row', '#connect', '#roll-scroll', '#velocity',
        )]

    for width, height in [(844, 390), (390, 844), (320, 568), (667, 375), (1440, 900)]:
        await page.set_viewport_size({'width': width, 'height': height})
        await page.evaluate('document.fonts.ready.then(() => true)')
        before = await geometry()
        if (width, height) == (844, 390):
            # The approved touch header uses two 44px rows plus the separator.
            assert all(row['height'] == 44 for row in before[1:3]), before
            assert before[0]['height'] == 89, before[0]
            assert before[1]['y'] + before[1]['height'] <= before[2]['y'], before
        await button.press('Enter')
        await expect(panel).to_be_visible()
        await expect(status).to_have_text('Draft · MIDI blocked')
        await expect(message).to_have_text('Browser rejected')
        bounds = await panel.bounding_box()
        header = await shell.bounding_box()
        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width, bounds
        assert bounds['y'] >= header['y'] + header['height'], (bounds, header)
        assert bounds['y'] + bounds['height'] <= height, bounds
        assert await geometry() == before, (width, height, before, await geometry())
        assert await status.evaluate("""e => {
            const r = document.createRange();
            r.selectNodeContents(e);
            const text = r.getBoundingClientRect(), box = e.getBoundingClientRect();
            return text.left >= box.left && text.right <= box.right + 1 && text.right <= innerWidth;
        }""")
        await expect(close).to_be_focused()
        await close.press('Escape')
        await expect(panel).to_be_hidden()
        await expect(button).to_be_focused()
        await button.click()
        await close.click()
        await expect(panel).to_be_hidden()
        await expect(button).to_be_focused()

    # Simulate the side padding that viewport-fit applies on a notched phone.
    await page.set_viewport_size({'width': 844, 'height': 390})
    await page.locator('body').evaluate("e => { e.style.paddingInline = '48px'; }")
    before = await geometry()
    help_box = await page.locator('#open-help').bounding_box()
    assert before[0]['height'] == 89 and help_box['x'] + help_box['width'] <= 844 - 48, (before[0], help_box)
    await button.click()
    bounds = await panel.bounding_box()
    assert 48 <= bounds['x'] and bounds['x'] + bounds['width'] <= 844 - 48, bounds
    assert await geometry() == before, (before, await geometry())
    await close.click()
    await page.locator('body').evaluate("e => { e.style.paddingInline = ''; }")

    # Use the real unsupported-Web-MIDI diagnostic, which has enough text to
    # expose horizontal clipping in a narrow portrait overlay.
    await page.set_viewport_size({'width': 320, 'height': 568})
    await page.evaluate("Object.defineProperty(navigator, 'requestMIDIAccess', {value: undefined})")
    before = await geometry()
    await button.click()
    await expect(status).to_have_text('Draft · no Web MIDI')
    await expect(message).to_contain_text('Web MIDI isn’t available')
    assert await message.evaluate("""e => {
        const r = document.createRange();
        r.selectNodeContents(e);
        const panel = e.closest('aside').getBoundingClientRect();
        return [...r.getClientRects()].every(text =>
            text.top >= panel.top && text.bottom <= panel.bottom &&
            text.left >= panel.left && text.right <= panel.right
        );
    }""")
    assert await geometry() == before, (before, await geometry())
    await page.locator('[data-engine="miami"]').click()
    await expect(panel).to_be_hidden()
    await expect(page.locator('[data-engine="miami"]')).to_have_attribute('aria-pressed', 'true')


async def visible_help(page):
    for width, height in [(844, 390), (390, 844), (320, 568), (667, 375), (1440, 900)]:
        await page.set_viewport_size({'width': width, 'height': height})
        button = page.get_by_role('button', name='Help', exact=True)
        await expect(button).to_be_visible(timeout=1000)
        bounds = await button.bounding_box()
        assert bounds['x'] >= 0 and bounds['x'] + bounds['width'] <= width, bounds
        await button.press('Enter')
        sheet = page.get_by_role('dialog', name='Help')
        await expect(sheet).to_be_visible()
        await expect(sheet).to_contain_text('Ctrl + wheel zooms the roll')
        await page.keyboard.press('Escape')
        await expect(sheet).to_be_hidden()
        await expect(button).to_be_focused()


async def sound_surface_layout(page):
    # Pass22 evidence: every real voice, the sparse RIMSHOT, and BREAK.
    labels=json.loads((SOURCE/'remote/firmware-labels.json').read_text())
    def expected(part,voice):
        pages=labels['pages'][f'PART/part{part}/sel{voice}/mix0']
        return len({r for p in pages for r in p['refs'] if r and int(r.split(':')[0]) not in (41,42,43)})
    async def verify(count):
        root=page.locator('#other-view')
        await expect(root.locator('.daw-sound .fwc')).to_have_count(count)
        report=await root.evaluate("""e=>{
            const b=e.getBoundingClientRect(),secs=[...e.querySelectorAll('.daw-sound .fw-section')],cards=[...e.querySelectorAll('.daw-sound .fwc')];
            const rect=x=>x.getBoundingClientRect(),bottom=b.bottom-parseFloat(getComputedStyle(e).paddingBottom);
            return {blank:bottom-Math.max(...secs.map(x=>rect(x).bottom)),scroll:e.scrollHeight-e.clientHeight,
              bad:cards.filter(c=>{const r=rect(c),g=c.querySelector('.glyph');if(r.width<44||r.height<28||r.left<b.left-1||r.right>b.right+1||r.bottom>b.bottom+1)return true;if(!g||!g.childElementCount)return false;const q=rect(g);return q.width<1||q.height<1||q.left<r.left-1||q.right>r.right+1||q.top<r.top-1||q.bottom>r.bottom+1}).length};
        }""")
        assert report['bad']==0 and report['scroll']<=2 and abs(report['blank'])<=12, report
    for width,height in [(1024,640),(1440,900)]:
        await page.set_viewport_size({'width':width,'height':height})
        for part,track in [(0,'drum909'),(1,'drum808')]:
            await page.locator(f'[data-engine="{track}"]').click()
            await open_workspace(page, 'sound')
            for voice in range(11):
                await page.locator(f'[data-sound-voice="{voice}"]').click()
                await verify(expected(part,voice))
        await page.locator('[data-engine="breaks"]').click()
        await open_workspace(page, 'sound')
        await verify(expected(4,0))
    await page.set_viewport_size({'width':844,'height':390})
    await page.locator('[data-engine="drum909"]').click()
    await open_workspace(page, 'sound')
    await page.locator('[data-sound-voice="5"]').click()
    await verify(expected(0,5))
    tune=page.locator('.daw-sound .fw-section').first
    grid=page.locator('.daw-sound .fw-sections')
    assert (await tune.bounding_box())['width'] <= (await grid.bounding_box())['width']*.55


async def sequence_surface_routing(page):
    for width,height in [(844,390),(390,844),(1024,640)]:
        await page.set_viewport_size({'width':width,'height':height})
        for track in ['drum909','drum808','breaks','chicago','miami']:
            await page.locator(f'[data-engine="{track}"]').click()
            await open_workspace(page, 'roll')
            roll=page.locator('#roll-view')
            if track in ('chicago','miami'):
                await expect(roll).to_be_visible()
                await expect(page.locator('#roll-grid')).to_be_visible()
                if (width, height) == (844, 390):
                    visible_rows = await page.locator('#roll-scroll').evaluate("""roll => {
                        const row = parseFloat(getComputedStyle(roll).getPropertyValue('--row'));
                        return Math.floor((roll.scrollTop + roll.clientHeight) / row) - Math.ceil(roll.scrollTop / row);
                    }""")
                    assert visible_rows >= 16, (track, visible_rows)
            else:
                await expect(roll).to_be_hidden()
                if track=='breaks':
                    await expect(page.locator('#break-sequence')).to_be_visible()
                else:
                    await expect(page.locator('[data-drum-note]')).to_have_count(176)


async def touch_workspaces(page):
    assert await page.locator('#roll-scroll').evaluate('e=>e.clientHeight')>=16*16
    await expect(page.get_by_role('button', name='Draw', exact=True)).to_have_count(0)
    roll_actions=page.get_by_role('button',name='Roll actions')
    assert (await roll_actions.bounding_box())['height']>=24
    await roll_actions.tap()
    roll_dialog=page.get_by_role('dialog',name='Roll actions')
    before=(await draft_state(page))['notes']
    await roll_dialog.get_by_role('button',name='Raise pitch').tap()
    assert (await draft_state(page))['notes']!=before
    await page.locator('#undo').tap()
    assert (await draft_state(page))['notes']==before
    await roll_actions.press('Enter')
    await roll_dialog.get_by_role('combobox',name='Step',exact=True).select_option('6')
    await roll_dialog.get_by_role('combobox',name='Pitch').select_option('84')
    await roll_dialog.get_by_role('button',name='Add note').press('Enter')
    added=page.get_by_role('button',name=re.compile(r'^C6, velocity'))
    await expect(added).to_be_focused()
    await expect(added).to_be_in_viewport()
    assert len((await draft_state(page))['notes'])==len(before)+1
    await page.locator('#undo').tap()
    assert (await draft_state(page))['notes']==before
    await page.keyboard.press('1')
    await expect(page.locator('#part')).to_have_value('drum909')
    await expect(page.locator('#roll-view')).to_be_hidden()
    params = page.locator('[data-drum-params]')
    await params.press('Enter')
    await expect(params).to_be_focused()
    await page.get_by_role('button',name='Voice steps').tap()
    voice_dialog=page.get_by_role('dialog',name='Voice steps')
    step=voice_dialog.locator('[data-voice-step="0"]')
    target=page.locator('.sequencer-grid [data-drum-note="36"]').first
    before=await target.get_attribute('aria-pressed')
    assert (await step.bounding_box())['height']>=44
    await step.tap()
    await expect(step).to_have_attribute('aria-pressed', 'false' if before=='true' else 'true')
    await voice_dialog.get_by_role('button',name='Close').tap()
    await expect(page.get_by_role('button',name='Voice steps')).to_be_focused()
    await page.set_viewport_size({'width':320,'height':667})
    for cell in (page.locator('.sequencer-grid [data-drum-note="36"]').first,
                 page.locator('.sequencer-grid [data-drum-accent]').first):
        assert (await cell.bounding_box())['height']>=16
    accent=page.get_by_role('button',name='ACCENT',exact=True)
    await accent.tap()
    await expect(voice_dialog.get_by_role('combobox',name='Voice')).to_have_value('11')
    await voice_dialog.get_by_role('button',name='Close').tap()
    await expect(accent).to_be_focused()
    await page.set_viewport_size({'width':844,'height':390})
    await page.keyboard.press('4')
    await expect(page.locator('#roll-view')).to_be_visible()
    await open_workspace(page, 'patterns')
    await expect(page.locator('[data-launch-part]')).to_have_count(80)
    await expect(page.locator('[data-launch-part][data-pattern="31"]')).to_have_count(0)
    await page.get_by_role('button', name='P17–P32', exact=True).click()
    await expect(page.locator('[data-launch-part][data-pattern="31"]')).to_have_count(5)
    box = await page.locator('[data-launch-part="4"][data-pattern="31"]').bounding_box()
    assert box['width'] >= 44 and box['height'] >= 44, box
    await page.set_viewport_size({'width':390,'height':844})
    await expect(page.get_by_role('button', name='P17–P32', exact=True)).to_have_attribute('aria-pressed','true')
    pad=page.locator('[data-launch-part="4"][data-pattern="31"]')
    await pad.scroll_into_view_if_needed()
    launcher=page.locator('.launch-scroll')
    old_scroll=await launcher.evaluate('e=>e.scrollTop')
    assert old_scroll > 0
    await pad.tap()
    await expect(pad).to_have_attribute('aria-pressed','true')
    assert await launcher.evaluate('e=>e.scrollTop')==old_scroll
    await page.locator('[data-engine=miami]').click()
    await open_workspace(page, 'sound')
    await page.locator('#sound-bank').select_option(label='CHICAGO')
    await open_workspace(page, 'locks')
    await expect(page.locator('#roll-motion')).to_be_hidden()


async def browser_cases():
    notice = (ROOT / 'LICENSES/FunkyBeats-MIT.md').read_text()
    assert 'Permission is hereby granted' in notice
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(chromium_sandbox=True)
        try:
            cases = (
                reachable_navigation, keyboard_note_navigation, redraw_keyboard_focus, motion_keyboard_selection,
                song_arrangement_table, desktop_pattern_overview, motion_precision_entry, project_action_labels,
                roll, sequencer, mixer, launcher, synth, gesture_edits, gesture_delete, gesture_navigation,
                shift_wheel_pan, no_tool_row, step_roll, step_drums, step_window_boundary, thin_step_lanes,
                break_and_tape, full_envelopes, draft_arp_navigation, connection_notice_layout, visible_help,
                sound_surface_layout, sequence_surface_routing, touch_workspaces,
            )
            for case in cases:
                context = await browser.new_context(viewport={'width': 844, 'height': 390}, has_touch=case is not desktop_pattern_overview)
                await context.route('**/*', serve)
                page = await context.new_page()
                errors = []
                page.on('pageerror', lambda error: errors.append(str(error)))
                await page.add_init_script('navigator.requestMIDIAccess=()=>{throw Error("Device access forbidden in local draft test")};')
                await page.goto(ORIGIN + '/remote/')
                await page.wait_for_function('document.getElementById("status").textContent.startsWith("Draft")')
                await case(page)
                assert not errors, errors
                print(f'PASS FunkyBeats {case.__name__}', flush=True)
                await context.close()
        finally:
            await browser.close()
    print(f'FUNKYBEATS-BROWSER pages={len(cases)} failures=0')

async def main():
    global SOURCE
    output_root = ROOT / '.output'
    output_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix='funkybeats-browser-', dir=output_root) as output:
        SOURCE = Path(output)
        subprocess.run(['node', 'scripts/build-product-site.mjs', '--output', output], cwd=ROOT, check=True)
        await browser_cases()

if __name__ == '__main__':
    asyncio.run(main())
