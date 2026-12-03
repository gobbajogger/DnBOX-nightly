# SPDX-License-Identifier: GPL-3.0-only
"""The published BREAK editor uses the same names for assignments and auditions."""
import asyncio
import importlib.util
import os
from pathlib import Path
import subprocess
import tempfile

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location(
    'remote_browser', Path(__file__).with_name('funkybeats-browser.py'))
remote = importlib.util.module_from_spec(spec)
spec.loader.exec_module(remote)

BREAKS = (
    ('personal-br1-zone1', 'BR1 1'),
    ('personal-br1-zone2', 'BR1 2'),
    ('personal-br1-zone3', 'Hot Pants'),
    ('personal-br2-zone1', 'BR2 1'),
    ('personal-br2-zone2', 'Tasty'),
)


async def check_breaks(site):
    remote.SOURCE = site
    async with async_playwright() as playwright:
        browser = await playwright.chromium.launch(chromium_sandbox=True)
        try:
            context = await browser.new_context(viewport={'width': 844, 'height': 390})
            await context.route('**/*', remote.serve)
            page = await context.new_page()
            await page.goto(remote.ORIGIN + '/remote/')
            await page.locator('[data-engine=breaks]').click()
            for slot in ('0', '1'):
                chips = page.locator(f'[data-break-loop="{slot}"]')
                await expect(chips).to_have_text(['NO LOOP', *[name for _, name in BREAKS]])
            for identifier, name in BREAKS:
                preview = page.get_by_role('button', name=f'Play {name}', exact=True)
                async with page.expect_response(
                        lambda response: response.url.endswith(f'/{identifier}.wav')
                        and response.ok):
                    await preview.click()
                playing = page.get_by_role('button', name=f'Stop {name}', exact=True)
                await expect(playing).to_have_attribute('aria-pressed', 'true')
                await expect(page.locator('#break-sequence audio')).to_have_js_property('paused', False)
                await playing.click()
                await expect(preview).to_have_attribute('aria-pressed', 'false')
            await page.locator('[data-break-slot="0"] summary').click()
            await page.locator('[data-break-loop="0"][data-break-value="personal-br1-zone3"]').click()
            saved = await remote.draft_state(page)
            assert saved['breakSequence']['loops'] == ['personal-br1-zone3', None]
            await page.locator('[data-break-slot="0"] summary').click()
            await page.locator('[data-break-loop="0"][data-break-value=""]').click()
            await remote.load_draft(page, saved)
            await expect(page.locator('[data-break-slot="0"] [data-break-loop-name]')).to_have_text('Hot Pants')

            # Leaving BREAK pauses the actual media element and drops its object URL.
            await page.get_by_role('button', name='Play BR1 1', exact=True).click()
            await expect(page.get_by_role('button', name='Stop BR1 1', exact=True)).to_be_visible()
            audio = await page.locator('#break-sequence audio').element_handle()
            await page.locator('[data-view="mix"]').click()
            assert await audio.evaluate("audio => audio.paused && !audio.hasAttribute('src')")
            await page.locator('[data-view="roll"].tab').click()
            await expect(page.get_by_role('button', name='Play BR1 1', exact=True)).to_be_visible()

            # A bad contract denies previews without disabling the step editor.
            async def bad_contract(route):
                await route.fulfill(body='{"assets":[]}', content_type='application/json')

            await page.route('**/sample-contract.json', bad_contract)
            await page.reload()
            await page.locator('[data-engine=breaks]').click()
            await expect(page.locator('.break-auditions')).to_have_text(
                'Starting break audio previews unavailable.')
            await expect(page.locator('#break-sequence [data-action="play"]')).to_have_count(0)
            step = page.locator('[data-break-on="0"]')
            await step.click()
            await expect(step).to_have_attribute('aria-pressed', 'true')
        finally:
            await browser.close()


def main():
    if published := os.environ.get('DNBOX_BREAK_BROWSER_SITE'):
        asyncio.run(check_breaks(Path(published).resolve()))
    else:
        output = ROOT / '.output'
        output.mkdir(exist_ok=True)
        with tempfile.TemporaryDirectory(prefix='break-publication-', dir=output) as directory:
            site = Path(directory) / 'site'
            subprocess.run(['node', 'scripts/build-product-site.mjs', '--output', str(site)],
                           cwd=ROOT, check=True)
            asyncio.run(check_breaks(site))
    print('BREAK publication PASS: five labels, five auditions, saved assignment, route teardown, invalid contract isolation')


if __name__ == '__main__':
    main()
