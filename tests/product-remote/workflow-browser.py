# SPDX-License-Identifier: GPL-3.0-only
"""Exercise grouped Remote navigation and retained context on the built site."""
import asyncio
import importlib.util
import subprocess
import tempfile
from pathlib import Path

from playwright.async_api import async_playwright, expect


ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("funky", Path(__file__).with_name("funkybeats-browser.py"))
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)
peer_spec = importlib.util.spec_from_file_location("remote_peer", Path(__file__).with_name("remote-controls-browser.py"))
peer = importlib.util.module_from_spec(peer_spec)
peer_spec.loader.exec_module(peer)
VIEWS = (
    ("patterns", "patterns", "Perform", "Patterns"),
    ("mix", "mix", "Perform", "Mix"),
    ("sequence", "roll", "Edit", "Sequence"),
    ("sound", "sound", "Edit", "Sound"),
    ("motion", "locks", "Edit", "Motion"),
    ("song", "song", "Edit", "Song"),
    ("projects", "files", "Projects", "Projects"),
)
VIEWPORTS = ((1440, 900, False), (844, 390, True), (390, 844, True),
             (320, 700, True), (768, 1024, True), (1024, 768, True))


async def verify_viewports(browser):
    url = core.ORIGIN + "/remote/"
    for width, height, touch in VIEWPORTS:
        page = await browser.new_page(viewport={"width": width, "height": height}, has_touch=touch)
        errors = []
        page.on("pageerror", lambda error: errors.append(str(error)))
        await page.route("**/*", core.serve)
        await page.goto(url)
        await expect(page.locator("main")).to_have_attribute("aria-busy", "false")
        await expect(page.locator('.tab[data-view="roll"]')).to_have_attribute("aria-current", "page")
        assert await page.locator(".workspace-group").count() == 3, "workspace groups missing"
        chooser = page.locator("#workspace-picker")
        await expect(page.locator("#roll-actions")).to_have_accessible_name(
            "Notes · Roll actions" if touch else "Edit · Roll actions"
        )
        if touch:
            await expect(chooser).to_be_visible()
            await chooser.press("Enter")
            await expect(chooser).to_have_attribute("aria-expanded", "true")
            await expect(page.locator('.tab[data-view="roll"]')).to_be_focused()
            await page.keyboard.press("Escape")
            await expect(chooser).to_be_focused()
            await expect(chooser).to_have_attribute("aria-expanded", "false")
            for selector in ("#workspace-picker", "#connect", "#undo", '[data-engine="chicago"]',
                             '[data-tempo="tap"]', "#roll-actions", "#open-synth-sequence"):
                bounds = await page.locator(selector).bounding_box()
                assert min(bounds["width"], bounds["height"]) >= 44, (selector, bounds)
            await core.open_workspace(page, "sound", touch=True)
            for selector in ("#sound-bank", "#sound-preset"):
                bounds = await page.locator(selector).bounding_box()
                assert min(bounds["width"], bounds["height"]) >= 44, (selector, bounds)
            await core.open_workspace(page, "roll", touch=True)
        if (width, height) == (844, 390):
            roll = page.locator("#roll-scroll")
            bounds = await roll.bounding_box()
            assert bounds["height"] >= 16 * 16, bounds
            full_rows = await page.locator("#pitch-rail").evaluate("""rail => {
                const view = rail.getBoundingClientRect();
                return [...rail.querySelectorAll('[data-key-note]')].filter(row => {
                    const box = row.getBoundingClientRect();
                    return box.top >= view.top && box.bottom <= view.bottom;
                }).length;
            }""")
            assert full_rows >= 16, full_rows
            await roll.evaluate("el => { el.scrollTop = 192; }")
            await core.open_workspace(page, "mix", touch=True)
            await core.open_workspace(page, "roll", touch=True)
            assert await roll.evaluate("el => el.scrollTop") == 192

        await page.locator('[data-engine="drum909"]').click()
        for fragment, view, group, title in VIEWS:
            if touch:
                await chooser.tap()
            link = page.locator(f'.tab[data-view="{view}"]')
            await expect(link.locator("xpath=..")).to_have_attribute("aria-label", group)
            await (link.tap() if touch else link.click())
            await expect(page).to_have_url(url + "#" + fragment)
            await expect(link).to_have_attribute("aria-current", "page")
            await expect(page.locator('[data-engine="drum909"]')).to_have_attribute("aria-pressed", "true")
            if touch and view == "sound":
                for voice in await page.locator(".voice-chips button").all():
                    bounds = await voice.bounding_box()
                    assert min(bounds["width"], bounds["height"]) >= 44, bounds
            if touch:
                await expect(chooser).to_contain_text(title)
                await expect(chooser).to_have_attribute("aria-expanded", "false")
            assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), (width, height, view)
        await page.locator('[data-project-action="review"]').focus()
        await page.go_back()
        await expect(page).to_have_url(url + "#song")
        await expect(page.locator('.tab[data-view="song"]')).to_have_attribute("aria-current", "page")
        await expect(page.locator("#workspace-main")).to_be_focused()
        await page.go_forward()
        await expect(page.locator('.tab[data-view="files"]')).to_have_attribute("aria-current", "page")
        if (width, height) == (390, 844):
            review = page.get_by_role("dialog", name="Review changes")
            await page.locator('[data-project-action="review"]').tap()
            await expect(review).to_be_visible()
            await page.go_back()
            await expect(review).to_be_hidden()
            await expect(page.locator("#workspace-main")).to_have_attribute("aria-label", "Song")
            await page.go_forward()
        await page.reload()
        await expect(page.locator('.tab[data-view="files"]')).to_have_attribute("aria-current", "page")
        assert not errors, errors
        print(f"WORKFLOWS PASS {width}x{height}", flush=True)
        await page.close()

async def verify_live_boundary(browser):
    page = await browser.new_page(viewport={"width": 844, "height": 390}, has_touch=True)
    await page.route("**/*", core.serve)
    await page.add_init_script(peer.MOCK)
    await page.goto(core.ORIGIN + "/remote/")
    await expect(page.locator("main")).to_have_attribute("aria-busy", "false")
    await page.evaluate("() => window.__installDnbox(true, {patternCue:true})")
    await page.locator("#connect").tap()
    await expect(page.locator("#conn-state")).to_have_text("Live")
    await expect(page.locator('[data-engine-name="0"]')).to_be_hidden()

    async def mutations():
        return await page.evaluate("""async () => {
            const {OP} = await import('/remote/dnr3.mjs');
            const writes = [OP.CUE,OP.PARAM_SET,OP.STEP_SET,OP.PART_SET,OP.MOTION_SET,OP.TRANSPORT,OP.TEMPO];
            return window.__dnr3Sent.filter(request => request.midi || writes.includes(request.op));
        }""")

    for _, view, _, _ in VIEWS:
        await core.open_workspace(page, view, touch=True)
    assert await mutations() == []
    await core.open_workspace(page, "song", touch=True)
    await page.locator("#song-patterns").tap()
    await expect(page.get_by_role("button", name="Draft Targets")).to_have_attribute("aria-pressed", "true")
    pad = page.locator('[data-launch-part="0"][data-pattern="2"]')
    await pad.tap()
    await expect(pad).to_have_attribute("aria-pressed", "true")
    assert await mutations() == []
    cue_mode = page.get_by_role("button", name="Live Cue")
    await expect(cue_mode).to_have_attribute("aria-disabled", "false")
    await cue_mode.tap()
    await page.locator('[data-pattern-bank="1"]').tap()
    pad = page.locator('[data-launch-part="0"][data-pattern="16"]')
    await pad.focus()
    assert await mutations() == []
    await pad.tap()
    await expect(pad).to_have_accessible_name("909 P17, queued")
    assert [entry["fields"]["pat"] for entry in await mutations()] == [16]
    await page.locator('[data-pattern-bank="0"]').tap()
    await expect(page.locator('[data-launch-label="0"]')).to_contain_text("P17")
    await page.locator("#connect").tap()
    await expect(page.locator("#conn-state")).to_have_text("Draft")
    await expect(page.get_by_role("button", name="Draft Targets")).to_have_attribute("aria-pressed", "true")
    assert len(await mutations()) == 1
    print("WORKFLOWS PASS Draft/Live cue isolation and session exit", flush=True)
    await page.close()


async def main():
    output_root = ROOT / ".output"
    output_root.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="remote-workflows-", dir=output_root) as output:
        core.SOURCE = Path(output)
        subprocess.run(["node", "scripts/build-product-site.mjs", "--output", output], cwd=ROOT, check=True)
        async with async_playwright() as playwright:
            browser = await playwright.chromium.launch(chromium_sandbox=True)
            try:
                await verify_viewports(browser)
                await verify_live_boundary(browser)
            finally:
                await browser.close()


if __name__ == "__main__":
    asyncio.run(main())
