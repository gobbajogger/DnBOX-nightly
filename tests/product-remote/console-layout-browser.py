# SPDX-License-Identifier: GPL-3.0-only
"""Audit the built Remote console and its dense controls in sandboxed Chromium."""
import asyncio
import importlib.util
import subprocess
import tempfile
from pathlib import Path

from playwright.async_api import async_playwright, expect

ROOT = Path(__file__).resolve().parents[2]
spec = importlib.util.spec_from_file_location("funkybeats", Path(__file__).with_name("funkybeats-browser.py"))
core = importlib.util.module_from_spec(spec)
spec.loader.exec_module(core)

SIZES = ((1440, 900), (1024, 640), (768, 1024), (844, 390), (667, 375), (390, 844), (320, 568))
PARTS = ("drum909", "drum808", "breaks", "chicago", "miami")

SHELL_PROBLEMS = """() => {
    const shell = document.querySelector('.daw-top');
    const tabStrip = shell.querySelector('.tabs').getBoundingClientRect();
    const buttons = shell.querySelectorAll('.tabs button, .engine-list button, #connect, #open-help');
    return [...buttons].filter(button => {
        const b = button.getBoundingClientRect();
        const tab = button.classList.contains('tab');
        return b.width < 24 || b.height < 24 || b.left < 0 || b.right > innerWidth + 1 ||
            (tab && (b.left < tabStrip.left - 1 || b.right > tabStrip.right + 1));
    }).map(button => button.textContent.trim());
}"""

CLIPPED_LABELS = """elements => elements.filter(element => {
    if (!element.getClientRects().length) return false;
    return element.scrollWidth - element.clientWidth > 2 ||
        element.scrollHeight - element.clientHeight > 2;
}).map(element => element.textContent.trim())"""


async def workspace(page, name):
    await page.locator(f'.tabs [data-view="{name}"]').click()


async def sound_labels(page, problems, context):
    await expect(page.locator("#other-view .fw-section").first).to_be_visible()
    clipped = await page.locator(".daw-sound .fwc-label, .daw-sound output").evaluate_all(CLIPPED_LABELS)
    if clipped:
        problems.append(f"{context} clipped Sound controls: {clipped}")
    if context.startswith("667x375") and await page.locator("#sound-bank").count():
        collapsed = await page.locator("#other-view .daw-sound .fwc .glyph:not(:empty)").evaluate_all(
            "glyphs => glyphs.filter(g => g.getBoundingClientRect().height < 16).length")
        if collapsed:
            problems.append(f"{context} has {collapsed} collapsed Sound glyphs")


async def layout(page, size, problems):
    width, height = size
    prefix = f"{width}x{height}"
    await page.goto(core.ORIGIN + "/remote/")
    await expect(page.locator("main")).to_have_attribute("aria-busy", "false")
    await page.evaluate("document.fonts.ready")
    shell = await page.evaluate(SHELL_PROBLEMS)
    if shell:
        problems.append(f"{prefix} clipped or undersized shell controls: {shell}")
    if size == (667, 375):
        transport = await page.locator(".transport").bounding_box()
        readouts = await page.locator(".transport-readouts").bounding_box()
        if readouts["y"] >= transport["y"] + transport["height"]:
            problems.append(f"{prefix} the transport unnecessarily consumes two lines")

    for part in PARTS:
        await page.locator(f'[data-engine="{part}"]').click()
        await workspace(page, "roll")
        if part == "breaks":
            labels = page.locator("#break-sequence .break-gen .fwc-label")
            await expect(labels.get_by_text("COMPLEXITY", exact=True)).to_be_visible()
            clipped = await labels.evaluate_all(CLIPPED_LABELS)
            if clipped:
                problems.append(f"{prefix} clipped BREAK Sequence labels: {clipped}")
        if part in ("drum909", "drum808"):
            await expect(page.locator(".sequencer-grid .seq-step")).to_have_count(192)
            if size == (844, 390):
                await expect(page.locator(".accent-row .seq-step").last).to_be_in_viewport(ratio=1)
        await workspace(page, "sound")
        if part in ("drum909", "drum808"):
            variants = page.locator("[data-sound-voice]")
            for index in range(await variants.count()):
                await variants.nth(index).click()
                await sound_labels(page, problems, f"{prefix} {part} voice {index + 1}")
        elif part != "breaks":
            engine = page.locator("#sound-bank")
            options = await engine.locator("option").evaluate_all("options => options.map(o => o.value)")
            original = await engine.input_value()
            for option in options:
                await engine.select_option(option)
                await sound_labels(page, problems, f"{prefix} {part} {option}")
            await engine.select_option(original)
        else:
            await sound_labels(page, problems, f"{prefix} BREAK")

    await workspace(page, "mix")
    await expect(page.locator(".daw-mix .mix-strip")).to_have_count(6)
    if size == (667, 375):
        overhang = await page.locator(".mix-side .fw-section").evaluate_all("""sections => sections.some(section =>
            [...section.querySelectorAll('.fwc')].some(card =>
                card.getBoundingClientRect().bottom > section.getBoundingClientRect().bottom + 1))""")
        if overhang:
            problems.append(f"{prefix} Mix FX controls overflow their section")
    if size == (844, 390):
        last_fx = page.locator(".mix-side .fwc").last
        await expect(last_fx).to_be_in_viewport(ratio=1)

    await workspace(page, "patterns")
    pads = page.locator(".daw-patterns .perform-cell")
    banks = page.locator("[data-pattern-bank]")
    banked = await banks.count() > 0
    await expect(pads).to_have_count(80 if banked else 160)
    if banked:
        await banks.last.click()
        await expect(pads.last).to_have_accessible_name("Bass B P32, not loaded")
    await workspace(page, "song")
    await expect(page.get_by_role("table", name="Arrangement")).to_be_visible()
    await workspace(page, "locks")
    await expect(page.locator("#roll-motion .roll-motion-title")).to_be_visible()
    await page.locator("#roll-actions").click()
    await page.get_by_role("button", name="Zoom in", exact=True).click()
    await page.locator("#roll-actions-dialog").press("Escape")
    await page.locator("#roll-scroll").evaluate("roll => { roll.scrollLeft = 40; }")
    aligned = await page.evaluate("""async () => {
        await new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve)));
        const left = selector => document.querySelector(selector).getBoundingClientRect().left;
        return document.querySelector('#roll-scroll').scrollLeft > 0 &&
            Math.abs(left('[data-motion-step="4"]') - left('.ruler-track [data-beat="2"]')) <= 1;
    }""")
    if not aligned:
        problems.append(f"{prefix} Motion steps drift from the beat ruler after zoom and pan")
    if size == (667, 375):
        first = page.locator('[data-motion-step="0"]')
        last = page.locator('[data-motion-step="15"]')
        await first.focus()
        for _ in range(15):
            await page.keyboard.press("ArrowRight")
        # Zoomed cell edges can be fractional while scroll offsets round to pixels.
        await expect(last).to_be_focused()
        await expect(last).to_be_in_viewport(ratio=0.98)
        await page.keyboard.press("Shift+Tab")
        previous = page.locator('[data-motion-step="14"]')
        await expect(previous).to_be_focused()
        await expect(previous).to_be_in_viewport(ratio=0.98)
    await workspace(page, "files")
    await page.locator('.tabs [data-view="files"]').press("Tab")
    if not await page.get_by_role("link", name="Device Projects").evaluate(
            "link => link === document.activeElement"):
        problems.append(f"{prefix} Projects keyboard order skips the visible destinations")
    actions = page.locator(".project-actions button")
    await expect(actions).to_have_count(3)
    for button in await actions.all():
        await expect(button).to_be_in_viewport(ratio=1)
    await page.locator("#connect").click()
    await expect(page.locator("#connection-result")).to_be_visible()
    await page.locator("#close-connection").click()
    await expect(page.locator("#connect")).to_be_focused()
    assert await page.evaluate("document.documentElement.scrollWidth <= innerWidth"), prefix
    print(f"CONSOLE_LAYOUT {prefix}: seven workspaces and all exposed Sound variants", flush=True)


async def rotate_with_safe_area(browser):
    context = await browser.new_context(viewport={"width": 390, "height": 844},
                                        has_touch=True, is_mobile=True)
    try:
        await context.route("**/*", core.serve)
        page = await context.new_page()
        await page.goto(core.ORIGIN + "/remote/")
        await expect(page.locator("main")).to_have_attribute("aria-busy", "false")
        await workspace(page, "mix")
        await page.set_viewport_size({"width": 844, "height": 390})
        session = await context.new_cdp_session(page)
        await session.send("Emulation.setSafeAreaInsetsOverride", {
            "insets": {"left": 24, "right": 24, "top": 0, "bottom": 18},
        })
        await expect(page.locator('.tabs [data-view="mix"]')).to_have_attribute("aria-current", "page")
        assert not await page.evaluate(SHELL_PROBLEMS), "Rotation clipped shell controls"
        pane = await page.locator("#other-view").bounding_box()
        assert pane["x"] >= 24 and pane["x"] + pane["width"] <= 820, pane
        assert pane["y"] + pane["height"] <= 372, f"Mix extends under the bottom safe area: {pane}"
        last_fx = page.locator(".mix-side .fwc").last
        await last_fx.scroll_into_view_if_needed()
        await expect(last_fx).to_be_in_viewport(ratio=1)
        await page.set_viewport_size({"width": 812, "height": 375})
        await session.send("Emulation.setSafeAreaInsetsOverride", {
            "insets": {"left": 59, "right": 59, "top": 0, "bottom": 18},
        })
        assert not await page.evaluate(SHELL_PROBLEMS), "Side insets clipped workspace tabs"
    finally:
        await context.close()
    print("CONSOLE_LAYOUT rotation: active workspace and inset-safe pane", flush=True)


async def run():
    problems = []
    async with async_playwright() as pw:
        browser = await pw.chromium.launch(chromium_sandbox=True)
        try:
            for width, height in SIZES:
                context = await browser.new_context(viewport={"width": width, "height": height},
                                                    has_touch=width < 1024, reduced_motion="reduce")
                await context.route("**/*", core.serve)
                await context.add_init_script("navigator.requestMIDIAccess = undefined")
                page = await context.new_page()
                errors = []
                page.on("pageerror", lambda error: errors.append(str(error)))
                await layout(page, (width, height), problems)
                assert not errors, errors
                await context.close()
            await rotate_with_safe_area(browser)
        finally:
            await browser.close()
    assert not problems, "\n".join(problems)


if __name__ == "__main__":
    (ROOT / ".output").mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="remote-console-", dir=ROOT / ".output") as output:
        core.SOURCE = Path(output)
        subprocess.run(["node", "scripts/build-product-site.mjs", "--output", output], cwd=ROOT, check=True)
        asyncio.run(run())
