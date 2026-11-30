import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {test} from 'node:test';
const page = readFileSync(new URL('../../web/product-site/install/index.html', import.meta.url), 'utf8');
const catalog = JSON.parse(page.match(/^const catalog = (\{.*\});$/m)[1]);
const version = catalog.versions.find(v => v.version === 'nightly-d42b9337-906-presets-dev');
const stable = catalog.versions.find(v => v.version === catalog.latest);
const slice=(a,b)=>page.slice(page.indexOf(a),page.indexOf(b,page.indexOf(a)+1));
const make = new Function('packageSplitBank','IS_OTA','sameKeyboard','fail','sleep','packageXdata',
   'return class {' + slice('  async install(image, product','  // Observe a fresh application') + '}');
for (const model of ['Pro','Elite']) {
  for (const scenario of ['stalled','disconnected','missing']) {
    test(model+' '+scenario+' split-bank loader does not offer a blind retry',async()=>{
      const U=make(async()=>true, id=>id.model.startsWith('ota-'),(a,b)=>a===b,
        (code,message,detail)=>Object.assign(new Error(message),{code,detail}),async()=>{},()=>null);
      const u=new U();
      const link={close(){},send:()=>true};
      const product='SMK-37 '+model+'_900';
      u.find=async()=>({id:{model:'SMK-37 '+model},link});
      Object.assign(u,{bind(){},assertContinuous(){},assertAdmitted(){},serve:async()=>({finished:true}),
        waitFor:async()=>scenario==='missing'?null:{link},
        write:async()=>({finished:false,served:27,lost:scenario==='disconnected'})});
      await assert.rejects(u.install(new Uint8Array(),product,()=>{},async()=>{}),e=>{
        assert.equal(e.code,'splitrecovery');
        assert.doesNotMatch(e.message,/press install again|replug/i);
        if(scenario!=='missing') assert.match(e.detail,/27/);
        return true;
      });
    });
  }
}
test('the exact 0.0.28 packages cannot reach the install gate; stable is not held',()=>{
  const hold = new Function(slice('function nightlyInstallHold(', 'function hasVerifiedNightlySelection(') +
    'return typeof nightlyInstallHold === "function" ? nightlyInstallHold : null;')();
  assert.ok(hold,'missing package hold');
  for(const model of ['pro','elite']) {
    assert.equal(version, undefined);
    assert.ok(hold({version:"nightly-d42b9337-906-presets-dev"},{}));
    assert.equal(hold(stable,stable.models[model]),false);
  }
  assert.match(slice('function hasCurrentVerifiedSelection(', 'function buildBadge('),/nightlyInstallHold/);
  assert.match(page,/0\.0\.28.*withdrawn/i);
  assert.doesNotMatch(page,/Update mode\. Choose a package and press Install/);
});
