# SPDX-License-Identifier: GPL-3.0-only
"""Sequence, Sound and Motion interactions in the shipped Remote."""
import asyncio
import importlib.util
import re
from pathlib import Path

from playwright.async_api import async_playwright, expect

spec = importlib.util.spec_from_file_location(
    'funkybeats', Path(__file__).resolve().parents[1] / 'product-remote/funkybeats-browser.py'
)
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)
core.SOURCE = core.ROOT / 'web/product-site'


peer_spec = importlib.util.spec_from_file_location(
    'remote_controls', Path(__file__).resolve().parents[1] / 'product-remote/remote-controls-browser.py'
)
peer = importlib.util.module_from_spec(peer_spec)
peer_spec.loader.exec_module(peer)
workspace = core.open_workspace


async def draft_motion(page):
    bass_a = page.locator('[data-engine="chicago"]')
    bass_b = page.locator('[data-engine="miami"]')
    await workspace(page, 'locks')
    await expect(bass_a).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('#other-view [data-motion-step]')).to_have_count(0)
    cross_track = page.locator('#other-view').get_by_role('button', name='Bass B', exact=True)
    await cross_track.click()
    await expect(bass_b).to_have_attribute('aria-pressed', 'true')
    await page.set_viewport_size({'width': 390, 'height': 844})
    step = page.locator('#motion-grid [data-motion-step="5"]')
    await expect(page.locator('#motion-grid [data-motion-step]')).to_have_count(16)
    selected_step = page.locator('#motion-selection')
    await selected_step.tap()
    dialog = page.get_by_role('dialog', name=re.compile(r'MIAMI WAVE · Step'))
    step_picker = dialog.get_by_role('combobox', name='Step', exact=True)
    await expect(step_picker).to_have_value('0')
    assert (await step_picker.bounding_box())['height'] >= 44
    await expect(step_picker.locator('option')).to_have_count(16)
    await step_picker.select_option(label='6')
    dialog = page.get_by_role('dialog', name='MIAMI WAVE · Step 6')
    wave = dialog.get_by_role('combobox', name='Waveform')
    raw = dialog.get_by_role('spinbutton', name='Raw value')
    await expect(wave).to_be_focused()
    await expect(wave.locator('option')).to_have_text(['Choose waveform', 'TRI', 'SAW', 'SQR'])
    await wave.select_option(label='SAW')
    await dialog.get_by_role('button', name='Set point').click()
    await expect(selected_step).to_be_focused()
    await expect(step).to_have_accessible_name(re.compile(r'Step 6, \d+ SAW'))
    clear = page.get_by_role('button', name='Clear the selected WAVE step')
    hit = await clear.bounding_box()
    assert min(hit['width'], hit['height']) >= 44, hit
    await step.tap()
    await raw.fill('73')
    await dialog.get_by_role('button', name='Set point').click()
    await expect(step).to_have_accessible_name(re.compile(r'Step 6, 73 '))
    await page.get_by_role('button', name='Undo', exact=True).click()
    await expect(step).to_have_accessible_name(re.compile(r'Step 6, \d+ SAW'))
    await workspace(page, 'sound')
    await page.get_by_role('combobox', name='Engine').select_option(label='CHICAGO')
    await workspace(page, 'locks')
    await expect(bass_b).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('#motion-grid')).to_have_count(0)
    await page.locator('#other-view').get_by_role('button', name='Bass B Sound').click()
    await expect(page.get_by_role('combobox', name='Engine')).to_be_focused()


async def break_precision(page):
    await page.locator('[data-engine="breaks"]').click()
    card = page.locator('#break-sequence [data-break-gen] button[data-param]').first
    output = card.locator('output')
    before = await output.inner_text()
    await card.tap()
    dialog = page.locator('#parameter-inspector')
    field = dialog.get_by_role('spinbutton', name='Value')
    await expect(field).to_be_focused()
    value = await field.input_value()
    minimum = await field.get_attribute('min')
    maximum = await field.get_attribute('max')
    edited = minimum if value != minimum else maximum
    await field.fill(edited)
    await field.press('Escape')
    await expect(card).to_be_focused()
    await expect(output).to_have_text(before)
    await expect(page.get_by_role('button', name='Undo', exact=True)).to_be_disabled()
    await card.press('Enter')
    await expect(field).to_be_focused()
    await field.fill(edited)
    await field.press('Enter')
    await expect(card).to_be_focused()
    await expect(output).not_to_have_text(before)
    await page.get_by_role('button', name='Undo', exact=True).click()
    await expect(output).to_have_text(before)


async def sound_arp_and_focus(page):
    await page.locator('[data-engine="miami"]').click()
    await workspace(page, 'sound')
    engine = page.get_by_role('combobox', name='Engine')
    await engine.focus()
    await engine.select_option(label='SUPERJ6')
    await expect(engine).to_be_focused()
    for selector in ['#sound-preset-bank', '#sound-preset']:
        select = page.locator(selector)
        await expect(select).to_be_visible()
        await select.focus()
        await select.select_option(index=1)
        await expect(select).to_be_focused()
    await workspace(page, 'roll')
    arp = page.locator('#open-synth-sequence')
    await arp.press('Enter')
    await expect(page.locator('#other-view .fw-section.current')).to_have_attribute(
        'aria-label', re.compile(r'^\d+ ARP')
    )
    await expect(page.locator('#other-view .fw-section.current button[data-param]').first).to_be_focused()
    await page.locator('#return-draft-roll').press('Enter')
    await expect(page.locator('[data-engine="miami"]')).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('#roll-view')).to_be_visible()
    await expect(arp).to_be_focused()


async def exact_roll_lane(page):
    opener = page.get_by_role('button', name='Roll actions')
    step = page.locator('#velocity [data-lane-step="0"]').first
    for kind, value in [('velocity', '35'), ('chance', '1:2'), ('pitch', '-4st'), ('pan', 'R11')]:
        await opener.press('Enter')
        editor = page.get_by_role('group', name='Step lane', exact=True)
        lane = editor.get_by_role('combobox', name='Lane', exact=True)
        await lane.select_option(kind)
        step_picker = editor.get_by_role('combobox', name='Lane step', exact=True)
        await step_picker.select_option('0')
        assert (await step_picker.bounding_box())['height'] >= 44
        choice = editor.get_by_role('combobox', name='Value', exact=True)
        await choice.select_option(label=value)
        apply = editor.get_by_role('button', name='Set value', exact=True)
        await apply.click()
        await expect(opener).to_be_focused()
        await expect(step).to_have_attribute('aria-valuetext', value)
        await page.get_by_role('button', name='Undo', exact=True).click()
        await expect(step).not_to_have_attribute('aria-valuetext', value)

    await page.locator('#lane-param').click()
    box = await step.bounding_box()
    session = await page.context.new_cdp_session(page)
    values = []
    for event,position in (('touchStart', 0.33), ('touchMove', 0.67)):
        await session.send('Input.dispatchTouchEvent', {
            'type': event,
            'touchPoints': [{'x': box['x'] + box['width'] / 2, 'y': box['y'] + box['height'] * position}],
        })
        values.append(int(await step.get_attribute('aria-valuetext')))
    await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
    assert 1 < values[1] < values[0] < 127, values


async def live_motion_and_break_draft(page):
    await page.evaluate(peer.MOCK)
    await page.evaluate('window.__installDnbox(true, {motion: true, breakSteps: true})')
    await workspace(page, 'locks')
    await page.get_by_role('button', name='Connect', exact=True).click()
    await expect(page.locator('#conn-state')).to_have_text('Live')
    await expect(page.locator('[data-engine="chicago"]')).to_have_attribute('aria-pressed', 'true')
    await expect(page.locator('#motion-grid')).to_have_count(0)
    await expect(page.locator('[data-live-motion-step]')).to_have_count(16)
    point = page.locator('[data-live-motion-step="5"]')
    await expect(point).to_be_enabled()
    await point.click()
    wave = page.get_by_role('combobox', name='Carrier waveform')
    await wave.select_option(label='SAW')
    value = int(await wave.input_value())
    await page.get_by_role('button', name='Set point').click()
    await expect(point).to_have_text('6 · SAW')
    assert await page.evaluate('window.__dnr3Sent.filter(r => r.op === 0x2B).map(r => r.fields)') == [
        {'epoch': 1, 'voice': 0, 'pat': 3, 'step': 5, 'expect': 255, 'value': value}
    ]
    await page.locator('[data-engine="miami"]').click()
    await expect(point).to_have_text('6 · TRI')
    await page.locator('[data-engine="breaks"]').click()
    await expect(page.locator('[data-live-motion-step]')).to_have_count(0)
    await workspace(page, 'roll')
    await expect(page.locator('[data-break-source]')).to_have_attribute('data-break-source', 'firmware')
    card = page.locator('#break-sequence [data-break-gen] button[data-param]').first
    before = await card.locator('output').inner_text()
    mark = await page.evaluate('window.__dnr3Sent.length')
    await card.press('Enter')
    field = page.locator('#parameter-value')
    await field.fill(await field.get_attribute('min'))
    await field.press('Enter')
    await expect(card.locator('output')).not_to_have_text(before)
    undo = page.get_by_role('button', name='Undo', exact=True)
    await expect(undo).to_be_enabled()
    await undo.click()
    await expect(card.locator('output')).to_have_text(before)
    assert not await page.evaluate(
        'mark => window.__dnr3Sent.slice(mark).some(r => [0x12, 0x21, 0x22, 0x2B].includes(r.op))', mark
    )
    await expect(page.get_by_role('button', name='Redo', exact=True)).to_be_enabled()
    await page.locator('[data-break-on]').first.focus()
    await expect(page.get_by_role('button', name='Redo', exact=True)).to_be_disabled()


async def main():
    failures = []
    async with async_playwright() as p:
        browser = await p.chromium.launch(chromium_sandbox=True)
        try:
            for case in (draft_motion, break_precision, sound_arp_and_focus, exact_roll_lane, live_motion_and_break_draft):
                context = await browser.new_context(viewport={'width': 844, 'height': 390}, has_touch=True)
                try:
                    await context.route('**/*', core.serve)
                    page = await context.new_page()
                    errors = []
                    page.on('pageerror', lambda error: errors.append(str(error)))
                    await page.goto(core.ORIGIN + '/remote/')
                    await page.wait_for_function('document.getElementById("status").textContent.startsWith("Draft")')
                    await case(page)
                    assert not errors, errors
                    print(f'PASS {case.__name__}', flush=True)
                except AssertionError as error:
                    failures.append(f'{case.__name__}: {error}')
                finally:
                    await context.close()
        finally:
            await browser.close()
    assert not failures, '\n'.join(failures)


if __name__ == '__main__':
    asyncio.run(main())
