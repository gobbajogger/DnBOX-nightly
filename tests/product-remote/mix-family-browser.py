"""Reconstructed coherent Mix journey: actual unique shipped build, normal sandbox, no device."""
import asyncio,importlib.util,json,subprocess,tempfile
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('funky',Path(__file__).with_name('funkybeats-browser.py'));core=importlib.util.module_from_spec(spec);spec.loader.exec_module(core)
async def state(page):return await core.draft_state(page)
async def mode(page,name):await page.locator('[data-mix-mode="'+name+'"]').click()
MASTER_DEFAULTS={'1:4:0:2':41,'1:6:0:12':95,'1:6:0:6':21,'1:6:0:13':64}
def values(document):return {x['id']:x['value'] for x in document['parameters']}
async def main():
 (ROOT/'.output').mkdir(exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='mix-family-',dir=ROOT/'.output') as tmp:
  core.SOURCE=Path(tmp)/'site';subprocess.run(['node','scripts/build-product-site.mjs','--output',str(core.SOURCE)],cwd=ROOT,check=True)
  async with async_playwright() as pw:
   browser=await pw.chromium.launch(chromium_sandbox=True)
   try:
    for w,h in [(1440,900),(390,844),(844,390)]:
     context=await browser.new_context(viewport={'width':w,'height':h},has_touch=True);await context.route('**/*',core.serve);page=await context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
     await page.add_init_script('window.midiCalls=0;navigator.requestMIDIAccess=()=>{window.midiCalls++;throw Error("No device")}')
     await page.goto(core.ORIGIN+'/remote/');await core.open_workspace(page, 'mix');await page.locator('.mixer .fwc.fader').first.wait_for()
     before=await state(page)
     # One mixer: 5 part strips (LEVEL fader, PAN, REV, DLY) and a MASTER strip, plus REVERB/DELAY/MASTER sections.
     assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth'),(w,'mix')
     assert await page.locator('.mixer .mix-strip:not(.master)').count()==5
     for target in await page.locator('.mixer [data-param]').all():assert (await target.bounding_box())['height']>=38,(w,await target.get_attribute('aria-label'))
     for target in await page.locator('.master-cards [data-param], .mix-side [data-param], .mixer button.mix-name, [data-mix-edit-sound]').all():
      box=await target.bounding_box()
      assert min(box['width'],box['height'])>=44,(w,await target.get_attribute('aria-label'),box)
     pans=page.locator('.mixer [data-mix-param-label$=" PAN"] .fwc-label')
     await expect(pans).to_have_count(5)
     assert await pans.evaluate_all('''labels => labels.every(label => {
      const box=label.getBoundingClientRect();
      const hit=document.elementFromPoint(box.x+box.width/2,box.y+box.height/2);
      return box.height>=10 && hit?.closest('button')===label.closest('button');
     })'''),(w,'PAN labels must be visible above their fader-adjacent controls')
     out=ROOT/'test-results/mix-family';out.mkdir(parents=True,exist_ok=True);await page.screenshot(path=str(out/f'mix-{w}x{h}.png'),full_page=True)
     async def nudge(target):
      identity=await target.get_attribute('data-param');prior=await state(page);await target.scroll_into_view_if_needed();await target.focus();await target.press('+');edited=await state(page)
      assert values(edited).get(identity)!=values(prior).get(identity),(w,identity);key=identity.split('|')[1];aliases=[p['value'] for p in edited['parameters'] if p['id'].endswith('|'+key)];assert len(set(aliases))==1,(w,identity)
      await page.locator('#undo').click();restored=await state(page)
      # Master defaults are written back on Undo rather than dropped (as before this map).
      if key in MASTER_DEFAULTS:assert values(restored).get(identity)==values(prior).get(identity,MASTER_DEFAULTS[key]),(w,identity)
      else:assert restored['parameters']==prior['parameters'],(w,identity)
     faders=page.locator('.mixer .fwc.fader');assert await faders.count()==5
     for i in range(5):await nudge(faders.nth(i))
     sends=page.locator('.mixer .mix-strip:not(.master) .fwc[data-mix-param-label$=" REV"],.mixer .mix-strip:not(.master) .fwc[data-mix-param-label$=" DLY"]')
     assert await sends.count()==10
     for i in range(10):await nudge(sends.nth(i))
     master=page.locator('.mixer .mix-strip.master [data-param]');assert await master.count()>=1
     async def nudge_local(target):
      # DAW map: Draft-only master rows (fwd/ ids, no Remote catalog entry) live on the MASTER strip; they are never sent or saved, so check the shown value and Undo.
      ident=await target.get_attribute('data-param');card=page.locator(f'.mixer .mix-strip.master [data-param="{ident}"]')
      shown=lambda:card.evaluate('e=>{const c=e.closest(".fwc");return Number(c.style.getPropertyValue("--v")).toFixed(3)+"|"+c.querySelector("output")?.textContent}')
      await card.scroll_into_view_if_needed();await card.focus();before_v=await shown();await card.press('-' if before_v.startswith('1.000') else '+');after_v=await shown()
      # Rows whose firmware readout is one fixed value (e.g. 100%) keep their face; the edit still lands in Draft history.
      assert after_v!=before_v or await page.locator('#undo').is_enabled(),(w,ident,before_v)
      await page.locator('#undo').click();back=await shown();assert back==before_v,(w,ident,before_v,after_v,back)
     for index in range(await master.count()):
      t=master.nth(index)
      if (await t.get_attribute('data-param') or '').startswith('fwd/'):await nudge_local(t)
      else:await nudge(t)
     fresh=await state(page);legacy=json.loads(json.dumps(fresh));legacy['parameters']=[{'id':'current-state-and-reference/mix-parts-live.svg|1:5:0:1','value':32}];await core.load_draft(page,legacy);imported=await state(page);assert len([p for p in imported['parameters'] if p['id'].endswith('|1:5:0:1') and p['value']==32])==3
     conflict=json.loads(json.dumps(imported));conflict['parameters'][0]['value']=0
     await page.locator('#draft-file').set_input_files({'name':'conflict.json','mimeType':'application/json','buffer':json.dumps(conflict).encode()})
     await expect(page.locator('#draft-dialog')).to_be_visible();await expect(page.locator('#draft-replace')).to_be_disabled();await expect(page.locator('#draft-preview')).to_have_text('Conflicting mixer aliases');await expect(page.locator('#status')).to_have_text('Conflicting mixer aliases')
     # Invalid imports stay modal; dismiss through the real UI before exporting to prove no mutation.
     await page.locator('#draft-cancel').click();await expect(page.locator('#draft-dialog')).to_be_hidden()
     assert (await state(page))['parameters']==imported['parameters'];await core.load_draft(page,before)
     for part in ['drum909','drum808','chicago','miami','breaks']:
      strip=page.locator(f'.mix-name[data-mix-part="{part}"]')
      await strip.click();await expect(strip).to_have_attribute('aria-pressed','true')
      await expect(page.locator('.tab[data-view="mix"]')).to_have_attribute('aria-current','page')
      await page.locator('[data-mix-edit-sound]').click()
      await expect(page.locator('.tab[data-view="sound"]')).to_have_attribute('aria-current','page')
      await page.locator('[data-sound-return-mix]').click()
      await expect(strip).to_have_attribute('aria-pressed','true')
      await expect(strip).to_be_focused()
     assert not errors,errors;assert await page.evaluate('window.midiCalls')==0;print('MIX_FAMILY',w,h,'PASS',flush=True);await context.close()
   finally:await browser.close()
 print('MIX_FAMILY PASS actual shipped build,3sizes,5faders,10sends,master,Undo,5Soundroutes; no device')
if __name__=='__main__':asyncio.run(main())
