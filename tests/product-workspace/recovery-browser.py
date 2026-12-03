"""Real startup failure/retry and invalid first draft recovery on built files."""
import asyncio,importlib.util,json,re,subprocess,tempfile
from pathlib import Path
from playwright.async_api import async_playwright,expect
ROOT=Path(__file__).resolve().parents[2]
spec=importlib.util.spec_from_file_location('core',ROOT/'tests/product-remote/envelope-browser.py');core=importlib.util.module_from_spec(spec);spec.loader.exec_module(core)
async def geometry(page):
 return await page.locator('main').evaluate("e=>{const r=e.getBoundingClientRect();return {x:r.x,y:r.y,width:r.width,height:r.height}}")

async def readable(page, selector):
 # A box alone can still contain clipped text. Check actual rendered text ranges.
 result=await page.locator(selector).evaluate("""e=>{
  const box=e.getBoundingClientRect(),style=getComputedStyle(e),range=document.createRange();range.selectNodeContents(e);
  const rects=[...range.getClientRects()].filter(r=>r.width&&r.height);
  return {box:{x:box.x,y:box.y,width:box.width,height:box.height},font:parseFloat(style.fontSize),
   visible:rects.length>0&&rects.every(r=>r.left>=box.left-1&&r.right<=box.right+1&&r.top>=box.top-1&&r.bottom<=box.bottom+1),
   viewport:box.left>=0&&box.right<=innerWidth&&box.top>=0&&box.bottom<=innerHeight};
 }""")
 assert result['font']>=11 and result['visible'] and result['viewport'],(selector,'Text must be readable without clipping',result)
 return result['box']

async def draft_dialogs(page, origin):
 await page.goto(origin+'/remote/')
 await expect(page.locator('main')).to_have_attribute('aria-busy','false')
 projects=page.get_by_role('button',name='Projects',exact=True)
 sound=page.locator('[data-tab][data-view="sound"]')
 patterns=page.locator('[data-tab][data-view="patterns"]')
 await projects.click()
 project_review=page.locator('[data-project-action="review"]')
 project_open=page.locator('[data-project-action="open"]')
 review=page.get_by_role('dialog',name='Review changes',exact=True)
 opened=page.get_by_role('dialog',name='Open draft',exact=True)

 # The draft actions are reachable on Projects.
 await expect(page.locator('.overflow')).to_have_count(0)
 await expect(page.get_by_role('button',name='Review changes',exact=True)).to_have_count(1)
 await project_review.press('Enter')
 await expect(review).to_be_visible()
 await expect(review.locator('#changes')).to_have_text('No changes.')
 await page.keyboard.press('Escape')
 await expect(project_review).to_be_focused()

 await patterns.click()
 await page.locator('[data-launch-part="0"][data-pattern="0"]').click()
 bank=page.get_by_role('button',name='P17–P32',exact=True)
 if await bank.count():await bank.click()
 await page.locator('[data-launch-part="4"][data-pattern="31"]').click()
 await sound.click()
 await page.locator('[data-engine="chicago"]').click()
 await page.locator('#sound-bank').select_option('MIAMI')
 await page.locator('[data-engine="miami"]').click()
 await page.locator('#sound-bank').select_option('CHICAGO')
 await projects.click()
 await project_review.press('Enter')
 await expect(review).to_be_visible()
 for line in ('Launch · 909: P1','Launch · BREAK: P32','Sound bank · Bass A: CHICAGO → MIAMI','Sound bank · Bass B: MIAMI → CHICAGO'):
  await expect(review.locator('#changes')).to_contain_text(line)
 await review.get_by_role('button',name='Close').click()
 await expect(project_review).to_be_focused()
 async with page.expect_download() as requested:
  await page.locator('[data-project-action="save"]').click()
 saved_projects=Path(await (await requested.value).path()).read_bytes()
 # The same Draft saved while editing Sound: its context reopens Sound (DAW map: Save lives on Projects).
 sound_file=json.loads(saved_projects);sound_file['context'].update(view='sound');saved_sound=json.dumps(sound_file).encode()
 await page.locator('[data-engine="drum808"]').click()

 async def choose(button, data):
  async with page.expect_file_chooser() as chosen:
   await button.press('Enter')
  await (await chosen.value).set_files({'name':'draft.json','mimeType':'application/json','buffer':data})
  await expect(opened).to_be_visible()

 await choose(project_open,b'invalid')
 await expect(opened.get_by_role('button',name='Replace local draft')).to_be_disabled()
 await opened.get_by_role('button',name='Cancel').click()
 await expect(project_open).to_be_focused()
 await choose(project_open,saved_projects)
 await page.keyboard.press('Escape')
 await expect(project_open).to_be_focused()
 await choose(project_open,saved_projects)
 await opened.get_by_role('button',name='Replace local draft').click()
 await expect(project_open).to_be_focused()
 await expect(page.locator('[data-engine="miami"]')).to_have_attribute('aria-pressed','true')
 await expect(page.locator('[data-engine="drum808"]')).to_have_attribute('aria-pressed','false')
 await choose(project_open,saved_sound)
 await opened.get_by_role('button',name='Replace local draft').click()
 await expect(sound).to_be_focused()
 await expect(page.locator('#sound-bank')).to_have_value('CHICAGO')
 await expect(page.get_by_role('button',name='Undo',exact=True)).to_be_disabled()

 await projects.click()
 await choose(project_open,saved_projects)
 await opened.get_by_role('button',name='Replace local draft').click()
 await expect(project_open).to_be_visible()
 await expect(project_open).to_be_focused()

 sequence_file=json.loads(saved_projects)
 sequence_file['context'].update(part='chicago',view='roll',zoom=1.25,selected='n1',selection=['n1'])
 await choose(project_open,json.dumps(sequence_file).encode())
 await opened.get_by_role('button',name='Replace local draft').click()
 await expect(page.locator('[data-tab][data-view="roll"]')).to_be_focused()
 roll=page.locator('#roll-scroll')
 await expect(roll).to_be_visible()
 dims=await roll.evaluate("""el=> {
  const view=el.getBoundingClientRect();
  const grid=document.getElementById('roll-grid').getBoundingClientRect();
  const note=el.querySelector('[data-note="n1"]').getBoundingClientRect();
  return {width:el.clientWidth,gridWidth:grid.width,noteVisible:note.top>=view.top
    && note.bottom<=view.bottom && note.left>=view.left && note.right<=view.right};
 }""")
 assert abs(dims['gridWidth']-dims['width']*1.25)<=1 and dims['noteVisible'],dims

async def expanded_draft(page, origin):
 await page.goto(origin+'/remote/')
 await expect(page.locator('main')).to_have_attribute('aria-busy','false')
 tempo=page.locator('#tempo')
 await tempo.press('ArrowUp')
 await expect(tempo).to_have_text('126 BPM')

 await page.locator('[data-tab][data-view="sound"]').click()
 await page.locator('#sound-bank').select_option('SYNTH ONE')
 await page.locator('#sound-preset-bank').select_option('1')
 await page.locator('#sound-preset').select_option('1:1')
 cutoff=page.locator('[data-param="fwd/51:2:0:2"]')
 await cutoff.press('Enter')
 await page.locator('#parameter-value').fill('53')
 await page.locator('#parameter-value').press('Enter')

 await page.locator('[data-tab][data-view="roll"]').click()
 await page.locator('[data-engine="drum808"]').click()
 await page.locator('[data-drum-page="3"]').click()
 hit=page.locator('[data-drum-step="63"][data-drum-voice="0"]')
 accent=page.locator('[data-drum-accent="63"]')
 await hit.click();await accent.click()
 await page.locator('[data-drum-params]').click()
 await page.locator('[data-seq-opt="R_DLEN"]').press('End')
 await page.locator('[data-seq-opt="R_SWING"]').press('End')

 await page.locator('[data-tab][data-view="files"]').click()
 await page.locator('[data-project-action="review"]').click()
 changes=page.locator('#changes')
 for expected in ('Sound bank · Bass A: CHICAGO → SYNTH ONE','Dat Bomb Bass, Yo','Step 64','SWING','126 BPM'):
  await expect(changes).to_contain_text(expected)
 await page.get_by_role('dialog',name='Review changes').get_by_role('button',name='Close').click()
 async with page.expect_download() as requested:
  await page.locator('[data-project-action="save"]').click()
 download=await requested.value
 assert download.suggested_filename=='DnBOX-local-draft-v2.json'
 saved=Path(await download.path()).read_bytes()
 document=json.loads(saved)
 assert document['local']['drums']['808']=={'accents':[63],'hits':[{'voice':0,'step':63}],'options':{'R_DLEN':63}},document['local']
 assert document['local']['firmwareParameters']==[{'id':'fwd/51:2:0:2','value':53}],document['local']

 # A fresh page recovers from the actual file bytes using the picker and confirmation.
 page=await page.context.new_page()
 await page.goto(origin+'/remote/')
 await expect(page.locator('main')).to_have_attribute('aria-busy','false')
 tempo=page.locator('#tempo')
 hit=page.locator('[data-drum-step="63"][data-drum-voice="0"]')
 accent=page.locator('[data-drum-accent="63"]')
 await expect(tempo).to_have_text('125 BPM')
 document['identity']['preset-banks']='0'*64
 await page.locator('#draft-file').set_input_files({'name':'wrong-presets.json','mimeType':'application/json','buffer':json.dumps(document).encode()})
 await expect(page.locator('#draft-preview')).to_have_text('source identity mismatch; no automatic migration')
 await expect(page.locator('#draft-replace')).to_be_disabled()
 await page.locator('#draft-cancel').click()
 await expect(tempo).to_have_text('125 BPM')
 await page.locator('[data-tab][data-view="files"]').click()
 async with page.expect_file_chooser() as chosen:
  await page.locator('[data-project-action="open"]').click()
 await (await chosen.value).set_files({'name':'draft.json','mimeType':'application/json','buffer':saved})
 await expect(page.locator('#draft-preview')).to_contain_text('126 BPM')
 await page.locator('#draft-replace').click()
 await expect(tempo).to_have_text('126 BPM')
 await page.locator('[data-tab][data-view="roll"]').click()
 await page.locator('[data-drum-page="3"]').click()
 await expect(hit).to_have_attribute('aria-pressed','true')
 await expect(accent).to_have_attribute('aria-pressed','true')

 # An existing v1 layout replaces v2-only values without dropping its own fields.
 legacy=json.loads(saved)
 legacy['schema']='dnbox-local-workspace-draft/1'
 del legacy['local']
 for name in ('firmware-labels','firmware-engines','preset-banks'):
  del legacy['identity'][name]
 legacy['soundBanks']=['JUNO','MIAMI']
 legacy['breakSequence']={'loops':[None,None],'rate':'1/8','slices':[32,*([0]*15)]}
 legacy['motion']['values'][3]=0
 await page.locator('[data-tab][data-view="files"]').click()
 async with page.expect_file_chooser() as chosen:
  await page.locator('[data-project-action="open"]').click()
 await (await chosen.value).set_files({'name':'legacy.json','mimeType':'application/json','buffer':json.dumps(legacy).encode()})
 await expect(page.locator('#draft-preview')).to_contain_text('125 BPM')
 await page.locator('#draft-replace').click()
 await expect(tempo).to_have_text('125 BPM')
 async with page.expect_download() as requested:
  await page.locator('[data-project-action="save"]').click()
 migrated=json.loads(Path(await (await requested.value).path()).read_bytes())
 assert migrated['schema']=='dnbox-local-workspace-draft/2'
 assert migrated['breakSequence']=={**legacy['breakSequence'],'steps':[False]*16}
 assert migrated['motion']==legacy['motion']
 assert migrated['soundBanks']==legacy['soundBanks']
 assert migrated['local']['drums']['808']=={'accents':[],'hits':[],'options':{}}
 assert migrated['local']['firmwareParameters']==[]

 if await page.evaluate('innerWidth')==1440:
  migrated['launch']=[0]*5
  migrated['song']=[{'patterns':[0]*5,'repeats':1} for _ in range(1024)]
  migrated['context']['view']='song'
  await page.locator('#draft-file').set_input_files({'name':'full-song.json','mimeType':'application/json','buffer':json.dumps(migrated).encode()})
  await page.locator('#draft-replace').click()
  await expect(page.locator('.song-len')).to_have_text('1024 rows · 1024 bars')
  await page.locator('#song-add').click()
  await expect(page.locator('#status')).to_have_text('Song has 1024 rows')
  await expect(page.locator('.song-len')).to_have_text('1024 rows · 1024 bars')

async def cases(origin):
 async with async_playwright() as pw:
  browser=await pw.chromium.launch(chromium_sandbox=True)
  try:
   for width,height in [(1440,900),(390,844),(844,390)]:
    context=await browser.new_context(viewport={'width':width,'height':height},accept_downloads=True)
    try:
     await draft_dialogs(await context.new_page(),origin)
     await expanded_draft(await context.new_page(),origin)
     print(f'PASS expanded Draft v2 {width}x{height}: actual download, picker, confirmation and complete local recovery',flush=True)
     print(f'PASS draft dialogs {width}x{height}: named dialogs, Review targets and banks, picker and replacement focus',flush=True)
    finally:await context.close()
    for bad in (['trace','catalog','components','source-sounds','malformed'] if width==1440 else ['malformed']):
     context=await browser.new_context(viewport={'width':width,'height':height});page=await context.new_page();errors=[];page.on('pageerror',lambda e:errors.append(str(e)))
     try:
      source='catalog' if bad=='malformed' else bad
      async def refuse(route):await route.fulfill(status=200 if bad=='malformed' else 503,content_type='application/json',body='invalid')
      await page.route('**/remote/'+source+'.json',refuse)
      await page.goto(origin+'/remote/');await expect(page.locator('#workspace-error')).to_be_visible();await expect(page.locator('#workspace-retry')).to_be_focused();await expect(page.locator('[data-view="sound"]')).to_be_disabled();assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth')
      await page.unroute('**/remote/'+source+'.json',refuse);await page.locator('#workspace-retry').click();await expect(page.locator('main')).to_have_attribute('aria-busy','false');await expect(page.locator('[data-view="sound"]')).to_be_enabled();await page.locator('[data-view="sound"]').click();await page.locator('#part').select_option('chicago');await expect(page.locator('#workspace-error')).to_be_hidden()
      wave=page.locator('.fwc[data-param="source-sound/CHICAGO/0|1:2:0:0:0"]');await wave.press('Enter');await page.locator('#parameter-value').fill('1');await page.locator('#parameter-value').press('Enter');await expect(wave).to_have_attribute('style',WAVE_ONE)
      main_geometry=await geometry(page)
      await page.locator('#draft-file').set_input_files({'name':'bad.json','mimeType':'application/json','buffer':b'invalid'})
      await expect(page.locator('#draft-dialog')).to_be_visible();await expect(page.locator('#draft-replace')).to_be_disabled();assert await page.locator('#draft-preview').inner_text();await readable(page,'#draft-preview')
      await page.locator('#draft-cancel').click();await expect(wave).to_have_attribute('style',WAVE_ONE)
      assert await geometry(page)==main_geometry,('Feedback must not shrink editing geometry',main_geometry,await geometry(page))
      status_box=await readable(page,'#status');assert status_box['width']>=100 and status_box['height']>=16,('Feedback must be visibly readable',status_box)
      # This longer real validation failure wraps on phones; every word remains available.
      invalid=dict(schema='dnbox-local-workspace-draft/1',kind='local-preview-only',identity={k:'0'*64 for k in ['trace','catalog','components','source-sounds']},notes=[],parameters=[],motion={},launch=[],song=[],soundBanks=[],context={})
      await page.locator('#draft-file').set_input_files({'name':'wrong-source.json','mimeType':'application/json','buffer':json.dumps(invalid).encode()})
      message='source identity mismatch; no automatic migration'
      await expect(page.locator('#draft-preview')).to_have_text(message);await readable(page,'#draft-preview');await expect(page.locator('#draft-replace')).to_be_disabled();await page.locator('#draft-cancel').click();await expect(page.locator('#status')).to_have_text(message)
      assert await geometry(page)==main_geometry,'Long error feedback must not shrink editing geometry'
      await expect(wave).to_have_attribute('style',WAVE_ONE);assert await page.evaluate('document.documentElement.scrollWidth<=innerWidth');assert not errors,errors
      print(f'PASS recovery {bad} {width}x{height}: retry, visible invalid draft + full source mismatch, stable main geometry, authored value retained',flush=True)
     finally:await context.close()
  finally:await browser.close()
# DAW map: Sound cards carry their value as --v (0..1); raw 1 of 0..127.
WAVE_ONE=re.compile(r'--v: ?0\.007874')
def main():
 output=ROOT/'.output';output.mkdir(exist_ok=True)
 with tempfile.TemporaryDirectory(prefix='recovery-',dir=output) as tmp:
  subprocess.run(['node','scripts/build-product-site.mjs','--output',tmp],cwd=ROOT,check=True)
  # Recover from the injected source fault without the fixture server's
  # conditional-cache replay of the preceding failed module load.
  with core.server(tmp,cache_control='no-store') as origin:asyncio.run(cases(origin))
if __name__=='__main__':main()
