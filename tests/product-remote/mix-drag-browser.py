# SPDX-License-Identifier: GPL-3.0-only
"""Production Remote pointer and Web MIDI test with a delayed DNR3 peer."""
import asyncio
import importlib.util
from pathlib import Path
from playwright.async_api import async_playwright, expect

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('remote', HERE / 'funkybeats-browser.py')
layout = importlib.util.module_from_spec(spec)
spec.loader.exec_module(layout)
layout.SOURCE = layout.ROOT / 'web/product-site'

PEER = """async () => {
  const d = await import('/remote/dnr3.mjs');
  const input = new EventTarget();
  Object.assign(input,{name:'DnBOX test peer',state:'connected'});
  const values = new Map(), writes = [], tempos = [];
  let bpm = 1240;
  const key = ({a,b,c}) => [a,b,c].join(':');
  const stored = p => values.get(key(p)) ?? 63;
  const output = {name:input.name,state:'connected',send(bytes) {
    if (bytes[0] !== 0xf0) return;
    const {op,seq,fields:f} = d.decodeRequest(bytes);
    let status = d.STATUS.OK, payload = {};
    if (op === d.OP.HELLO) payload = {proto:3,minor:0,fw_commit:Array(20).fill(1),
      board:1,caps:d.CAP.PARAM|d.CAP.TEMPO_GUARD,npat:32,nsteps:64,ntracks:5,ndrum:11,clip_mode:0,clk_src:0,watch_max_hz:0};
    else if (op === d.OP.OPEN) payload = {epoch:1,lease_ms:2000};
    else if (op === d.OP.STATE) payload = {playing:0,clk_src:0,clip_mode:0,send_notes:0,bpm_x10:bpm,
      ppat:Array(5).fill(0),pcue:Array(5).fill(127),mute:0,vmute:0,part_off:0,song_on:0,song_pos:0,
      ch:Array(5).fill(0),step_pos:Array(5).fill(127),pattern_crc:Array(32).fill(0)};
    else if (op === d.OP.TEMPO) {
      tempos.push([f.expect,f.bpm_x10]);
      if (f.expect !== bpm) status = d.STATUS.CONFLICT;
      else { bpm = f.bpm_x10; payload = {bpm_x10:bpm}; }
    }
    else if (op === d.OP.PARAM_GET) payload = {params:f.params.map(p=>({...p,
      value:p.a===4 && p.c===8 ? 6 : stored(p),max:p.a===4 && p.c===8 ? 12 : 127}))};
    else if (op === d.OP.PARAM_SET) {
      writes.push([f.expect,f.value]);
      if (f.expect !== stored(f)) status = d.STATUS.CONFLICT;
      else { values.set(key(f), f.value); payload=f; }
    } else if (op !== d.OP.KEEPALIVE && op !== d.OP.CLOSE) status = d.STATUS.UNSUPPORTED;
    setTimeout(() => {
      const event = new Event('midimessage');
      event.data = d.encodeReply(op,seq,status,1,payload);
      input.dispatchEvent(event);
    }, 22);
  }};
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>({
    inputs:new Map([[1,input]]),outputs:new Map([[1,output]])
  })});
  let revision = 0;
  window.liveMixPeer = {writes,tempos,bpm:()=>bpm,level:()=>stored({a:5,b:0,c:0}),
    setLevelFromDevice(value) {
      const address = {kind:1,a:5,b:0,c:0};
      values.set(key(address),value);
      const event = new Event('midimessage');
      event.data = d.encodeNotify(++revision,d.NOTIFY_KIND.PARAM,{...address,value});
      input.dispatchEvent(event);
    }
  };
}"""


async def touch_cancellation(browser):
    context = await browser.new_context(viewport={'width':390,'height':844}, has_touch=True)
    try:
        page = await context.new_page()
        await page.route('**/*', layout.serve)
        await page.goto(layout.ORIGIN + '/remote/')
        await page.evaluate(PEER)
        await layout.open_workspace(page, 'mix', touch=True)
        await page.locator('#connect').tap()
        await expect(page.locator('#conn-state')).to_have_text('Live')
        level = page.locator('.fader[data-runtime-key="5:0:0"]')
        await expect(level).to_be_enabled()
        baseline = await page.evaluate('liveMixPeer.level()')
        box = await level.locator('[data-scalar-drag]').bounding_box()
        x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
        session = await context.new_cdp_session(page)
        async def touch(kind, coordinates):
            await session.send('Input.dispatchTouchEvent', {'type':kind,'touchPoints':coordinates})
        await touch('touchStart',[{'x':x,'y':y}])
        await touch('touchMove',[{'x':x,'y':y-22}])
        await page.wait_for_function('old => liveMixPeer.level() !== old',arg=baseline)
        await touch('touchCancel',[])
        await page.wait_for_function('old => liveMixPeer.level() === old',arg=baseline)
        await expect(level).not_to_have_attribute('data-pending','true')
        await expect(page.locator('#undo')).to_be_disabled()
        print('PASS portrait touch sends before release and touchCancel restores baseline')
    finally:
        await context.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(chromium_sandbox=True)
        try:
            page = await browser.new_page(viewport={'width': 844, 'height': 390})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.route('**/*', layout.serve)
            await page.goto(layout.ORIGIN + '/remote/')
            await page.evaluate(PEER)
            await layout.open_workspace(page, 'mix')
            await page.locator('#connect').click()
            await expect(page.locator('#conn-state')).to_have_text('Live')
            level = page.locator('.fader[data-runtime-key="5:0:0"]')
            await expect(level).to_be_enabled()
            undo = page.locator('#undo')
            await expect(undo).to_be_disabled()

            baseline = await page.evaluate('liveMixPeer.level()')
            strips = page.locator('.mix-strip:not(.master)')
            await expect(strips).to_have_count(5)
            console = await page.locator('#other-view').bounding_box()
            for panel in await page.locator('.mix-strip,.mix-fx').all():
                bounds = await panel.bounding_box()
                assert bounds['x'] >= console['x'] - 1
                assert bounds['x'] + bounds['width'] <= console['x'] + console['width'] + 1
                # Full-size touch cards may extend vertically past the console.
                # Verify the last card in every panel can receive a real pointer.
                last = panel.locator('button.fwc').last
                await last.scroll_into_view_if_needed()
                await expect(last).to_be_in_viewport(ratio=1)
                assert await last.evaluate('el => {const r=el.getBoundingClientRect();return el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));}')
            rail = level.locator('[data-scalar-drag]')
            await expect(rail).to_be_visible(timeout=1000)
            await rail.scroll_into_view_if_needed()
            box = await rail.bounding_box()
            assert box['width'] >= 32 and box['height'] >= 48, box
            x, y = box['x'] + box['width']/2, box['y'] + box['height']/2
            direction = 1 if baseline < 64 else -1
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x, y - 16*direction)
            await expect(level).to_have_attribute('data-pending', 'true')
            await page.wait_for_function('old => liveMixPeer.level() !== old', arg=baseline)
            first = await page.evaluate('liveMixPeer.level()')
            await page.mouse.move(x, y - 32*direction)
            await page.wait_for_function('old => liveMixPeer.level() !== old', arg=first)
            second = await page.evaluate('liveMixPeer.level()')
            assert direction*(second-first) > 0, (first, second)
            await page.mouse.up()
            await expect(undo).to_be_enabled()
            assert await page.evaluate('liveMixPeer.level()') == second
            await undo.click()
            await expect(level).to_be_enabled()
            await expect(undo).to_be_disabled()
            assert await page.evaluate('liveMixPeer.level()') == baseline

            writes = await page.evaluate('liveMixPeer.writes.length')
            await rail.click()
            dialog = page.get_by_role('dialog', name='909 LEVEL')
            await expect(dialog).to_be_visible()
            field = dialog.get_by_role('spinbutton', name='Value')
            await expect(field).to_be_focused()
            await expect(field).to_have_value(str(baseline))
            await dialog.get_by_role('button', name='Increase').click()
            await expect(field).to_have_value(str(baseline + 1))
            assert await page.evaluate('liveMixPeer.writes.length') == writes
            await dialog.get_by_role('button', name='Cancel').click()
            await expect(level).to_be_focused()
            assert await page.evaluate('liveMixPeer.writes.length') == writes
            await level.press('Enter')
            await field.fill(str(baseline + 2))
            await dialog.get_by_role('button', name='Apply').click()
            await expect(dialog).not_to_be_visible()
            await expect(undo).to_be_enabled()
            assert await page.evaluate('liveMixPeer.writes.slice(-1)[0]') == [baseline, baseline + 2]
            await undo.click()
            await expect(level).to_be_enabled()
            await expect(undo).to_be_disabled()
            assert await page.evaluate('liveMixPeer.level()') == baseline

            await level.press('Enter')
            await field.fill(str(baseline + 3))
            writes = await page.evaluate('liveMixPeer.writes.length')
            external = baseline + 4
            await page.evaluate('value => liveMixPeer.setLevelFromDevice(value)',arg=external)
            await expect(dialog).not_to_be_visible()
            await expect(level).to_be_focused()
            assert await page.evaluate('liveMixPeer.writes.length') == writes

            await level.press('Enter')
            await field.fill(str(baseline + 3))
            await page.evaluate("document.querySelector('#connect').click()")
            await expect(dialog).not_to_be_visible()
            assert await page.evaluate('liveMixPeer.level()') == external
            await page.locator('#connect').click()
            await expect(page.locator('#conn-state')).to_have_text('Live')

            tempo = page.locator('#tempo')
            await expect(tempo).to_have_text('124 BPM')
            tempo_box = await tempo.bounding_box()
            x, y = tempo_box['x'] + tempo_box['width']/2, tempo_box['y'] + tempo_box['height']/2
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x, y-8)
            await page.wait_for_function('liveMixPeer.bpm() === 1260')
            await page.mouse.move(x, y-12)
            await page.mouse.up()
            await expect(tempo).to_have_text('127 BPM')
            await expect(page.locator('#tempo-state')).to_have_text('Device')
            assert await page.evaluate('liveMixPeer.tempos') == [[1240,1260],[1260,1270]]

            await tempo.click()
            await expect(page.locator('#tempo-dialog')).to_be_visible()
            await page.evaluate("document.querySelector('#connect').click()")
            await expect(page.locator('#tempo-dialog')).not_to_be_visible()
            assert await page.evaluate('liveMixPeer.bpm()') == 1270
            assert not errors, errors
            print(f'PASS DNR3 peer levels before release: {baseline} → {first} → {second}, one Undo')
            print('PASS guarded tempo sends before release, confirms final readback and retires the dialog with its lease')
            await touch_cancellation(browser)
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
