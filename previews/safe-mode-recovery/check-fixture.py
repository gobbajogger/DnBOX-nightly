#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Check the browser fixture port against the original Python harness, without MIDI."""
import ast
import hashlib
import json
from pathlib import Path
import re
import struct
import subprocess
from urllib.parse import unquote, urlsplit


def main():
    directory = Path(__file__).resolve().parent
    site = directory.parents[1]
    manifest = json.loads((directory / 'manifest.json').read_text())
    original = site / 'install/tests/safe-mode-recovery-browser.py'
    tree = ast.parse(original.read_text())
    functions = ast.Module(body=[n for n in tree.body if isinstance(n, ast.FunctionDef)
                                 and n.name in ('decode', 'package_data')], type_ignores=[])
    namespace = {'struct': struct}
    exec(compile(functions, str(original), 'exec'), namespace)
    cases = []
    js = '''const fs=require('node:fs'),vm=require('node:vm');
      vm.runInThisContext(fs.readFileSync(process.argv[1],'utf8'));
      const fixture=packageData(new Uint8Array(fs.readFileSync(process.argv[2])));
      fixture.logical=Array.from(fixture.logical);
      process.stdout.write(JSON.stringify(fixture));'''
    for package in manifest['packages']:
        path = site / unquote(urlsplit(package['pkg']).path).removeprefix('/DnBOX-nightly/')
        raw = path.read_bytes()
        assert hashlib.sha256(raw).hexdigest() == package['sha256']
        expected = namespace['package_data'](raw)
        actual = json.loads(subprocess.check_output(['node', '-e', js, str(directory / 'fixture.js'), str(path)]))
        assert actual == expected, package['model']
        cases.append({'model': package['model'], 'package_sha256': package['sha256'],
                      'logical_bytes': len(actual['logical']), 'stage1': len(actual['stage1']),
                      'stage2': len(actual['stage2']), 'all_bytes_requests_and_replies_equal': True})
    source = (site / 'install/index.html').read_text()
    preview = (directory / 'index.html').read_text()
    modules = lambda s: re.findall(r'<script type="module"[^>]*>.*?</script>', s, re.S)
    assert modules(source) == modules(preview)
    guard = re.search(r'<script>(.*?)</script>', preview, re.S)[1]
    js_guard = '''const vm=require('node:vm'),assert=require('node:assert/strict');
      let nativeCalls=0;
      const context={window:{},navigator:{requestMIDIAccess(){nativeCalls++;}}};
      vm.runInNewContext(process.argv[1],context);
      const descriptor=Object.getOwnPropertyDescriptor(context.navigator,'requestMIDIAccess');
      assert.equal(descriptor.configurable,false);assert.equal(descriptor.writable,false);
      const pending=context.navigator.requestMIDIAccess();
      assert.equal(typeof pending.then,'function');assert.equal(nativeCalls,0);
      assert.equal(typeof context.window.__dnboxSimulationAccess.resolve,'function');
      process.stdout.write('PASS');'''
    assert subprocess.check_output(['node', '-e', js_guard, guard], text=True) == 'PASS'
    subprocess.run(['node', '--check', str(directory / 'bootstrap.js')], check=True)
    result = {'status': 'PASS', 'scope': 'Static fixture parity and fail-closed Web MIDI override; browser UI still requires manual scenarios',
              'source_html_sha256': hashlib.sha256(source.encode()).hexdigest(),
              'source_modules_preserved': True, 'missing_bootstrap_keeps_native_midi_blocked': True,
              'bootstrap_syntax_valid': True, 'cases': cases}
    (directory / 'static-checks.json').write_text(json.dumps(result, indent=2) + '\n')
    print(json.dumps(result, indent=2))


if __name__ == '__main__':
    main()
