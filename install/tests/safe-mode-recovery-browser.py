#!/usr/bin/env python3
# SPDX-License-Identifier: GPL-3.0-only
"""Exercise the real recovery page with exact packages and simulated Web MIDI.

No native MIDI access, physical device, external writes, or install reports.
The native loader tests separately verify flash behavior. This test checks the
browser UI and every served byte in both OTA stages, plus terminal refusal UI.
"""
import argparse
import functools
import hashlib
import json
from pathlib import Path
import re
import struct
import threading
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from urllib.parse import unquote, urlsplit

from playwright.sync_api import expect, sync_playwright


class Quiet(SimpleHTTPRequestHandler):
    def log_message(self, *_):
        pass


def decode(data, key=65535):
    out = bytearray(data)
    for i in range(len(out)):
        out[i] ^= key & 255
        key = ((key << 1) ^ (0x1021 if key & 0x8000 else 0)) & 65535
    return out


def package_data(raw):
    logical = b''.join(raw[i * 48:i * 48 + 47] for i in range(20)) + raw[960:]
    head = decode(logical[:64])
    entries = {}
    count = struct.unpack_from('<H', head, 8)[0]
    for i in range(count):
        e = decode(logical[64 + 80 * i:144 + 80 * i])
        typ = struct.unpack_from('<H', e)[0]
        off, size = struct.unpack_from('<II', e, 8)
        entries[typ] = (off, logical[off:off + size])
    # ota_ufw reads in 512-byte blocks; six entries cross its first block.
    header = [[0, 512], [512, 512]]
    ota_off, ota = entries[100]
    body_len = struct.unpack_from('<I', ota, 8)[0]
    stage1 = header + [[ota_off, 512], [ota_off, 512]]
    stage1 += [[ota_off + 32 + i, min(512, body_len - i)] for i in range(0, body_len, 512)]
    stage1 += [[0xE0000000, 8]]

    def chunks(typ):
        off, data = entries[typ]
        assert len(data) % 512 == 0
        return [[off + i, 512] for i in range(0, len(data), 512)]

    stage2 = header + [[entries[0][0] + 0x4000, 32]]
    for typ in (101, 102, 105, 104):
        if typ in entries: stage2 += chunks(typ)
    stage2 += [[entries[0][0] + i, 512] for i in range(0x4000, 0x9D000, 512)]
    for typ in (101, 102, 105, 104):
        if typ in entries: stage2 += chunks(typ) + chunks(typ)
    stage2 += [[0xF0000000, 8]]
    guard_after = 3 + sum(len(chunks(t)) for t in (101, 102) if t in entries)
    assert len(stage1) == 22 and len(stage2) == (1804 if 102 in entries else 1780)
    if 102 in entries:
        fittab = entries[102][1]
    else:
        flash = entries[0][1]
        isd = decode(flash[64:96])
        assert isd[16:32].startswith(b'isd_config.ini')
        key_off = struct.unpack_from('<I', isd, 4)[0]
        key_data = flash[key_off:key_off + 32]
        threshold = sum(key_data[:16]) & 255
        threshold = 170 if threshold >= 224 else 85 if threshold <= 16 else threshold
        key = sum(1 << i for i in range(16) if key_data[16 + i] ^ key_data[15 - i] < threshold)
        encrypted = flash[0x9BE00:0x9CE00]
        fittab = b''.join(decode(encrypted[i:i + 32], key ^ ((0x97E00 + i) >> 2))
                          for i in range(0, 4096, 32))
    assert len(fittab) == 4096 and fittab[:4] == b'FTB1' and fittab[0x580:0x584] == b'FTR1'
    pair7 = lambda data: [x for b in data for x in (b & 127, b >> 7)]
    info = [3, 64, *([0, 0, 0] * 3), 0x58, 1]
    for off, size in ((0xC2000, 0x10000), (0xD6000, 0xD000), (0xB3000, 0x8000)):
        for n in (off // 4096, size // 4096, 0):
            info += [n & 127, n >> 7]
    return dict(logical=list(logical), stage1=stage1, stage2=stage2, guard_after=guard_after,
                replies={'15': info, '51': [1] + pair7(fittab[:16]),
                         '52': [1] + pair7(entries[104][1][:32])})


FAKE_MIDI = r"""
window.board = (() => {
  const access = Object.assign(new EventTarget(), {inputs:new Map(),outputs:new Map()});
  const stats = {stage1:0,stage2:0,upgrade:0,editorBefore:0,postflight:[],bytes:0,unexpected:[]};
  let mode='safe', stage=0, at=0, pending=null;
  const name=FIXTURE.product.split('_')[0];
  const input={id:'dnbox-in',name,state:'connected',type:'input',async open(){}};
  function pack(a){let bits=0,n=0,out=[];for(const b of a){bits|=b<<n;n+=8;while(n>=7){out.push(bits&127);bits>>>=7;n-=7;}}if(n)out.push(bits&127);return out;}
  function unpack(a){let bits=0,n=0,out=[];for(const b of a){bits|=b<<n;n+=7;while(n>=8){out.push(bits&255);bits>>>=8;n-=8;}}return out;}
  function frame(cmd,p){return [240,...pack([0,89,cmd,p.length,0,0,...p,(~p.reduce((a,b)=>a+b,0))&255]),247];}
  function emit(p){queueMicrotask(()=>input.onmidimessage?.({data:Uint8Array.from(p)}));}
  function next(){
    if(stage===2 && FIXTURE.refuse && at===FIXTURE.guard_after){emit(frame(49,[1,236,255,255,255]));return;}
    pending=FIXTURE['stage'+stage][at];
    if(!pending)throw Error('No next simulated request');
    const [a,n]=pending;emit(frame(48,[0,a&255,(a>>>8)&255,(a>>>16)&255,(a>>>24)&255,n&255,n>>>8,0]));
  }
  const output={id:'dnbox-out',name,state:'connected',type:'output',async open(){},send(packet){
    const p=Array.from(packet);
    try {
      if(p.join() === '240,34,36,53,127,247'){
        if(pending)throw Error('UPGRADE during active transfer');
        stats.upgrade++;stage=mode==='safe'?1:mode==='loader'?2:0;
        if(!stage)throw Error('Unexpected UPGRADE after recovery');
        at=0;next();return;
      }
      if(p.slice(0,4).join()==='240,125,70,76'){
        if(mode!=='app'){stats.editorBefore++;return;}
        const cmd=p[4];stats.postflight.push(cmd);
        if(!Object.hasOwn(FIXTURE.replies,String(cmd)))throw Error('Unexpected editor command '+cmd);
        emit([240,125,70,76,cmd,...FIXTURE.replies[String(cmd)],247]);return;
      }
      const u=unpack(p.slice(1,-1));
      if(u[2]===17){
        const id=(mode==='loader'?'ota-':'')+FIXTURE.product;
        emit(frame(17,Array.from(id.padEnd(27,'\0'),c=>c.charCodeAt(0))));return;
      }
      if(u[2]!==48 || !pending)throw Error('Unexpected simulated MIDI message');
      const [a,n]=pending,addr=(u[7]|u[8]<<8|u[9]<<16|u[10]<<24)>>>0;
      if(addr!==a || (u[11]|u[12]<<8|u[13]<<16)!==n)throw Error('Response address/length mismatch');
      const want=a>=0xE0000000?[115,117,99,99,101,115,115,0]:FIXTURE.logical.slice(a,a+n);
      if(want.some((b,i)=>u[14+i]!==b))throw Error('Served firmware byte mismatch');
      stats['stage'+stage]++;stats.bytes+=n;pending=null;
      if(a>=0xE0000000){mode=stage===1?'loader':'app';stage=0;return;}
      at++;next();
    } catch(e){stats.unexpected.push(e.message);throw e;}
  }};
  access.inputs.set(input.id,input);access.outputs.set(output.id,output);
  Object.defineProperty(navigator,'requestMIDIAccess',{value:async()=>access});
  return {stats};
})();
"""


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--site', type=Path, required=True)
    parser.add_argument('--output', type=Path, required=True)
    args = parser.parse_args()
    site = args.site.resolve()
    html = (site / 'install/index.html').read_text()
    pins = json.loads(re.search(r'const SAFE_MODE_RECOVERY_PACKAGES = Object.freeze\((\[.*?\])\);', html, re.S)[1])
    catalog = json.loads(re.search(r'^const catalog = (\{.*\});$', html, re.M)[1])
    assert {p['model'] for p in pins} == {'elite', 'pro'}
    results = []
    with ThreadingHTTPServer(('127.0.0.1', 0), functools.partial(Quiet, directory=str(site))) as server, sync_playwright() as pw:
        threading.Thread(target=server.serve_forever, daemon=True).start()
        origin = f'http://127.0.0.1:{server.server_port}'
        browser = pw.chromium.launch(chromium_sandbox=True)
        try:
            for model, refuse in [('elite',False),('pro',False),('pro',True)]:
                pin = next(p for p in pins if p['model'] == model)
                row = next(v for v in catalog['versions'] if v['version'] == pin['catalog_id'])
                package = row['models'][model]
                path = site / unquote(urlsplit(package['pkg']).path).removeprefix('/DnBOX-nightly/')
                raw = path.read_bytes()
                assert hashlib.sha256(raw).hexdigest() == pin['sha256'] and len(raw) == pin['size']
                fixture = package_data(raw) | dict(model=model,product=pin['product'],refuse=refuse)
                context = browser.new_context(locale='en-US', viewport={'width':1440,'height':900})
                def route(request):
                    url = request.request.url
                    if request.request.method != 'GET':
                        raise AssertionError('Unexpected external/local write '+url)
                    if url.startswith(origin+'/'):
                        return request.continue_()
                    if url.startswith('https://gobbajogger.github.io/DnBOX-nightly/'):
                        local = site / unquote(urlsplit(url).path).removeprefix('/DnBOX-nightly/')
                        if local.is_file():
                            return request.fulfill(body=local.read_bytes(),headers={'Access-Control-Allow-Origin':'*'})
                    if url.startswith('https://api.github.com/'):
                        return request.fulfill(status=200,body='{"total_count":0,"incomplete_results":false,"items":[]}',content_type='application/json',headers={'Access-Control-Allow-Origin':'*'})
                    return request.abort()
                context.route('**/*',route)
                context.add_init_script('window.FIXTURE='+json.dumps(fixture,separators=(',',':'))+';\n'+FAKE_MIDI)
                page=context.new_page()
                errors=[]
                page.on('pageerror',lambda error:errors.append(str(error)))
                try:
                    page.goto(origin+'/install/',wait_until='domcontentloaded')
                    page.locator('#connbtn').click()
                    expect(page.locator('#safe-mode-recovery-panel')).to_be_visible(timeout=15000)
                    assert page.evaluate('board.stats.upgrade') == 0
                    page.locator('#safe-mode-recovery').check()
                    expect(page.locator('#version')).to_have_value(pin['catalog_id'])
                    expect(page.locator('#download')).to_have_attribute('href',re.compile('^blob:'),timeout=25000)
                    page.locator('#devagree').check()
                    expect(page.locator('#go')).to_be_enabled()
                    for width,height in [(390,844),(844,390),(1440,900)]:
                        page.set_viewport_size({'width':width,'height':height})
                        assert page.evaluate('document.documentElement.scrollWidth<=innerWidth'), f'Overflow at {width}x{height}'
                    page.locator('#go').click()
                    expect(page.locator('#inconfirmtext')).to_contain_text('SAFE MODE')
                    page.locator('#inconfirmok').click()
                    if refuse:
                        expect(page.locator('#status')).to_contain_text('sample',timeout=25000)
                        expect(page.locator('#status')).to_contain_text('-20')
                        assert 'done ' not in page.locator('#log').inner_text()
                    else:
                        expect(page.locator('#bar')).to_have_attribute('value','100',timeout=55000)
                        expect(page.locator('#status')).to_contain_text('Recovery installed')
                    stats=page.evaluate('board.stats')
                    assert not stats['unexpected'] and not errors, (stats['unexpected'],errors)
                    assert stats['upgrade']==2 and stats['stage1']==22
                    assert stats['stage2']==(fixture['guard_after'] if refuse else len(fixture['stage2'])),stats
                    assert stats['editorBefore']>=2
                    assert stats['postflight']==([] if refuse else [51,52,15]),stats
                    results.append(dict(model=model,scenario='refused' if refuse else 'complete',package_sha256=pin['sha256'],stats=stats,status=page.locator('#status').inner_text(),page_errors=errors))
                    print('PASS',model,'terminal refusal' if refuse else 'full recovery',flush=True)
                finally:
                    context.close()
        finally:
            browser.close()
            server.shutdown()
    args.output.parent.mkdir(parents=True,exist_ok=True)
    args.output.write_text(json.dumps(dict(status='PASS',hardware_access=False,site_sha256=hashlib.sha256(html.encode()).hexdigest(),cases=results),indent=2)+'\n')


if __name__ == '__main__':
    main()
