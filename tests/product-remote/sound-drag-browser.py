# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the actual Remote Sound panel against the delayed Web MIDI peer."""
import asyncio
import importlib.util
from pathlib import Path
from playwright.async_api import async_playwright, expect

spec = importlib.util.spec_from_file_location('mix', Path(__file__).with_name('mix-drag-browser.py'))
mix = importlib.util.module_from_spec(spec)
spec.loader.exec_module(mix)


async def touch_card(browser):
    context = await browser.new_context(viewport={'width': 390, 'height': 600}, has_touch=True)
    try:
        page = await context.new_page()
        await page.route('**/*', mix.layout.serve)
        await page.goto(mix.layout.ORIGIN + '/remote/')
        await page.locator('[data-engine=chicago]').tap()
        await page.locator('[data-tab][data-view=sound]').tap()
        card = page.locator('.daw-sound .fwc[data-param]').first
        label = card.locator('.fwc-label')
        region = card.locator('[data-scalar-drag].glyph')
        await expect(region).to_be_visible(timeout=1000)
        assert await label.evaluate('node => getComputedStyle(node.closest("button")).touchAction') == 'pan-y'
        assert await region.evaluate('node => getComputedStyle(node).touchAction') == 'none'
        start = await card.locator('output').inner_text()
        box = await label.bounding_box()
        x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
        session = await context.new_cdp_session(page)
        await session.send('Input.dispatchTouchEvent', {'type': 'touchStart', 'touchPoints': [{'x': x, 'y': y}]})
        for distance in range(16, 130, 16):
            await session.send('Input.dispatchTouchEvent', {
                'type': 'touchMove', 'touchPoints': [{'x': x, 'y': y - distance}],
            })
        await session.send('Input.dispatchTouchEvent', {'type': 'touchEnd', 'touchPoints': []})
        await page.wait_for_function("document.querySelector('#other-view').scrollTop > 0")
        await expect(card.locator('output')).to_have_text(start)
        await expect(page.get_by_role('dialog')).to_have_count(0)

        await label.tap()
        dialog = page.get_by_role('dialog')
        field = dialog.get_by_role('spinbutton', name='Value')
        await expect(field).to_be_focused()
        initial = await field.input_value()
        await field.fill('127' if initial != '127' else '0')
        await dialog.get_by_role('button', name='Reset').click()
        await expect(field).to_have_value(initial)
        await expect(card.locator('output')).to_have_text(start)
        await field.press('Escape')
        await expect(dialog).not_to_be_visible()
        await expect(card).to_be_focused()
        print('PASS Sound card body swipe scrolls and tap opens a staged precision editor')
    finally:
        await context.close()


async def main():
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(chromium_sandbox=True)
        try:
            page = await browser.new_page(viewport={'width': 844, 'height': 390})
            errors = []
            page.on('pageerror', lambda error: errors.append(str(error)))
            await page.route('**/*', mix.layout.serve)
            await page.goto(mix.layout.ORIGIN + '/remote/')
            await page.evaluate(mix.PEER)
            await page.locator('[data-engine=drum909]').click()
            await page.locator('[data-tab][data-view=sound]').click()
            await page.locator('#connect').click()
            await expect(page.locator('#conn-state')).to_have_text('Live')
            control = page.locator('[data-sound-control=live][data-param$="1:0:0:0"]').first
            await expect(control).to_be_enabled()

            box = await control.locator('[data-scalar-drag].glyph').bounding_box()
            x, y = box['x'] + box['width'] / 2, box['y'] + box['height'] / 2
            await page.mouse.move(x, y)
            await page.mouse.down()
            await page.mouse.move(x, y + 23)
            await page.wait_for_function('liveMixPeer.writes.length === 1')
            await expect(control).to_have_attribute('data-pending', 'true')
            await page.mouse.move(x, y)
            await page.mouse.up()
            await page.wait_for_function('liveMixPeer.writes.length === 2')
            await expect(control).not_to_have_attribute('data-pending', 'true')
            await expect(page.locator('#undo')).to_be_disabled()

            await control.press('+')
            await page.wait_for_function('liveMixPeer.writes.length === 3')
            await expect(page.locator('#undo')).to_be_enabled()
            await page.locator('#undo').click()
            await page.wait_for_function('liveMixPeer.writes.length === 4')
            await expect(page.locator('#undo')).to_be_disabled()
            assert await page.evaluate('liveMixPeer.writes.at(-1)[1]') == 63
            assert not errors, errors
            print('PASS Live 909 Sound streams while down, settles at origin, then supports keyboard and guarded Undo')
            await touch_card(browser)
        finally:
            await browser.close()


if __name__ == '__main__':
    asyncio.run(main())
