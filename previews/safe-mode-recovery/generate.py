#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Snapshot candidate installer into an isolated, hardware-free browser preview.

Run from any directory: python3 -B previews/safe-mode-recovery/generate.py
No source page, package, catalog, Git state, or public deployment is modified.
"""
import ast
import hashlib
import json
from pathlib import Path
import re
from urllib.parse import unquote, urlsplit


def sha(data):
    return hashlib.sha256(data).hexdigest()


def main():
    directory = Path(__file__).resolve().parent
    site = directory.parents[1]
    source_bytes = (site / 'install/index.html').read_bytes()
    source = source_bytes.decode()
    harness_bytes = (site / 'install/tests/safe-mode-recovery-browser.py').read_bytes()
    tree = ast.parse(harness_bytes)
    fake = next(ast.literal_eval(n.value) for n in tree.body if isinstance(n, ast.Assign)
                and any(isinstance(t, ast.Name) and t.id == 'FAKE_MIDI' for t in n.targets))
    binding = "Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});"
    assert fake.count(binding) == 1, 'Review changed harness Web MIDI binding'
    # Protocol behavior is verbatim. Resolve the immutable early override instead.
    fake_preview = fake.replace(binding, 'resolveAccess(access);')
    pins = json.loads(re.search(r'const SAFE_MODE_RECOVERY_PACKAGES = Object.freeze\((\[.*?\])\);', source, re.S)[1])
    catalog = json.loads(re.search(r'^const catalog = (\{.*\});$', source, re.M)[1])
    assert {p['model'] for p in pins} == {'elite', 'pro'}
    packages = []
    for pin in pins:
        row = next(v for v in catalog['versions'] if v['version'] == pin['catalog_id'])
        package = row['models'][pin['model']]
        url = urlsplit(package['pkg'])
        assert url.scheme == 'https' and url.netloc == 'gobbajogger.github.io'
        assert url.path.startswith('/DnBOX-nightly/artifacts/nightly-dev/' + pin['sha256'] + '/')
        raw = (site / unquote(url.path).removeprefix('/DnBOX-nightly/')).read_bytes()
        assert len(raw) == pin['size'] and sha(raw) == pin['sha256']
        packages.append(pin | {'pkg': package['pkg']})
    manifest = {
        'purpose': 'Public isolated UI simulation; no hardware evidence',
        'source_html_sha256': sha(source_bytes),
        'harness_sha256': sha(harness_bytes),
        'fake_midi_sha256': sha(fake.encode()),
        'fake_midi_change': 'Only replace Web MIDI property installation with resolution of the already-installed immutable fake-access promise.',
        'packages': packages,
        'source_module_tags_and_contents_preserved': True,
        'frame_policy': "frame-src 'none'; object-src 'none'",
        'expected_success': {'stage1': 22, 'stage2': 1804, 'byte_mismatches': 0, 'postflight': [51, 52, 15]},
        'expected_refusal': {'stage1': 22, 'stage2': 27, 'terminal_code': -20, 'byte_mismatches': 0, 'postflight': []}
    }
    bootstrap = (directory / 'bootstrap.template.js').read_text()
    for marker, value in {
        '/*__CONFIG__*/': json.dumps(manifest, separators=(',', ':')),
        '/*__FIXTURE__*/': (directory / 'fixture.js').read_text(),
        '/*__FAKE_MIDI__*/': fake_preview,
    }.items():
        assert bootstrap.count(marker) == 1
        bootstrap = bootstrap.replace(marker, value)
    injection = '\n'.join([
        '<!-- Isolated simulation additions; the source installer below is unchanged. -->',
        '<base href="/DnBOX-nightly/install/">',
        '<meta http-equiv="Content-Security-Policy" content="frame-src \'none\'; object-src \'none\'">',
        '<script>(()=>{let resolve,reject;const ready=new Promise((a,b)=>{resolve=a;reject=b});ready.catch(()=>{});Object.defineProperty(navigator,"requestMIDIAccess",{configurable:false,writable:false,value:async()=>ready});Object.defineProperty(window,"__dnboxSimulationAccess",{value:Object.freeze({resolve,reject,ready})})})();</script>',
        '<script src="/DnBOX-nightly/previews/safe-mode-recovery/bootstrap.js"></script>',
        ''
    ])
    assert source.count('<head>\n') == 1
    preview = source.replace('<head>\n', '<head>\n' + injection, 1)
    assert preview.replace(injection, '', 1) == source
    modules = lambda s: re.findall(r'<script type="module"[^>]*>.*?</script>', s, re.S)
    assert modules(source) == modules(preview)
    (directory / 'index.html').write_text(preview)
    (directory / 'bootstrap.js').write_text(bootstrap)
    manifest['preview_html_sha256'] = sha(preview.encode())
    manifest['bootstrap_sha256'] = sha(bootstrap.encode())
    manifest['fixture_builder_sha256'] = sha((directory / 'fixture.js').read_bytes())
    (directory / 'manifest.json').write_text(json.dumps(manifest, indent=2) + '\n')
    print(json.dumps({k: manifest[k] for k in ['source_html_sha256', 'preview_html_sha256', 'bootstrap_sha256']}, indent=2))


if __name__ == '__main__':
    main()
