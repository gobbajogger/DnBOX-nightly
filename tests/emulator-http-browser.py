#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the current emulator through real HTTP content encoding in Chromium."""
import gzip
import json
import os
import subprocess
import tempfile
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from threading import Thread

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


class RuntimeHandler(SimpleHTTPRequestHandler):
    def log_message(self, *args):
        pass

    def do_GET(self):
        paths = {"/emu/runtime.json", "/emu/kernel.wasm"}
        if self.path not in paths:
            return super().do_GET()
        data = Path(self.translate_path(self.path)).read_bytes()
        mode = self.server.mode
        content_type = "application/wasm" if self.path.endswith("kernel.wasm") else "application/json"
        if self.path == "/emu/kernel.wasm":
            if mode in {"identity-short", "gzip-short"}:
                data = data[:-1]
            if mode == "gzip-long":
                data += b"\x00"
            if mode == "gzip-wrong-digest":
                data = data[:-1] + bytes([data[-1] ^ 1])
        self.send_response(200)
        self.send_header("Content-Type", content_type)
        self.send_header("Cache-Control", "no-store")
        if mode.startswith("gzip"):
            assert "gzip" in self.headers.get("Accept-Encoding", "")
            data = gzip.compress(data, mtime=0)
            self.send_header("Content-Encoding", "gzip")
        self.send_header("Content-Length", str(len(data)))
        self.end_headers()
        self.wfile.write(data)


def check_boot(browser, origin, route, mode, wasm_bytes):
    page = browser.new_page()
    page.add_init_script('''
        window.midiRequests = 0;
        navigator.requestMIDIAccess = () => {
            window.midiRequests++;
            throw Error("Unexpected MIDI request");
        };
    ''')
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    try:
        page.goto(origin + route)
        if route == "/remote/":
            page.locator(".overflow summary").click()
            start = "#emulator-start"
            success = "Emulator running"
            failure = "Emulator unavailable"
        else:
            start = "#start"
            success = "Current native host running. Local audio only."
            failure = "Not started:"
        with page.expect_response(lambda response: response.url.endswith("/emu/kernel.wasm")) as kernel:
            page.locator(start).click()
        headers = kernel.value.headers
        wire_bytes = int(headers["content-length"])
        if mode.startswith("gzip"):
            assert headers["content-encoding"] == "gzip" and wire_bytes < wasm_bytes, headers
        else:
            assert "content-encoding" not in headers, headers
            assert wire_bytes == wasm_bytes - (mode == "identity-short"), headers
        page.wait_for_function("([ok, fail]) => { const status = document.querySelector('#status').textContent; return status.includes(ok) || status.includes(fail); }",
                               arg=[success, failure], timeout=20000)
        status = page.locator("#status").text_content()
        if mode in {"identity", "gzip"}:
            assert success in status, (route, mode, wire_bytes, status)
            if route == "/emu/":
                page.wait_for_function("Number(document.querySelector('#lcd').dataset.time) > 0")
        elif mode == "gzip-wrong-digest":
            assert "Runtime bytes do not match this build." in status, status
        else:
            assert "Local build input size mismatch" in status, status
        assert page.evaluate("window.midiRequests") == 0
        assert not errors, errors
        print(f"PASS {route} {mode}, {wire_bytes} wire bytes, {status}", flush=True)
    finally:
        page.close()


def check_length_header(browser, origin):
    page = browser.new_page()
    try:
        page.goto(origin + "/emu/")
        results = page.evaluate('''async () => {
            const { boundedBytes } = await import('/emu/native-session.mjs');
            return await Promise.all(['identity', 'gzip'].map(async encoding => {
                // The HTTP stack filters malformed Content-Length, so construct
                // the Fetch Response to exercise the loader's own syntax check.
                const response = new Response('body', {headers: {
                    'content-length': 'invalid', 'content-encoding': encoding,
                }});
                try {
                    await boundedBytes(response, 4, 4, new AbortController().signal);
                    return 'accepted';
                } catch (error) {
                    return error.message;
                }
            }));
        }''')
        assert results == ["Local build input size mismatch"] * 2, results
        print("PASS malformed Content-Length is rejected for identity and gzip", flush=True)
    finally:
        page.close()


def main():
    assert os.environ.get("DNBOX_EMULATOR_RUNTIME"), "DNBOX_EMULATOR_RUNTIME (pinned emulator) required"
    output = ROOT / ".output"
    output.mkdir(exist_ok=True)
    with tempfile.TemporaryDirectory(prefix="emulator-http-", dir=output) as target:
        site = Path(target) / "site"
        build = ["node", "scripts/build-product-site.mjs", "--output", str(site)]
        subprocess.run(build, cwd=ROOT, check=True)
        subprocess.run([*build, "--check"], cwd=ROOT, check=True)
        wasm_bytes = json.loads((site / "emu/runtime.json").read_text())["wasm_bytes"]
        with ThreadingHTTPServer(("127.0.0.1", 0), partial(RuntimeHandler, directory=str(site))) as server:
            thread = Thread(target=server.serve_forever, daemon=True)
            thread.start()
            try:
                with sync_playwright() as pw:
                    browser = pw.chromium.launch(chromium_sandbox=True)
                    try:
                        origin = f"http://127.0.0.1:{server.server_port}"
                        for route in ("/remote/", "/emu/"):
                            for mode in ("identity", "gzip"):
                                server.mode = mode
                                check_boot(browser, origin, route, mode, wasm_bytes)
                        for mode in ("identity-short", "gzip-short", "gzip-long", "gzip-wrong-digest"):
                            server.mode = mode
                            check_boot(browser, origin, "/emu/", mode, wasm_bytes)
                        check_length_header(browser, origin)
                    finally:
                        browser.close()
            finally:
                server.shutdown()
                thread.join()


if __name__ == "__main__":
    main()
