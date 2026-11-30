import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
const html = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const from = html.indexOf("function quickInstallSelection(");
const to = html.indexOf("function buildBadge(", from);
function setup({match=true, link="normal", held=false, verified=true, stable=true, recovery=false, recoveryValid=false} = {}) {
  assert.ok(from >= 0 && to > from, "quick install policy");
  const v = {version: stable ? "stable" : "test"}, p = {product:"SMK-37 Elite_900", controller_strategy:"bundled"};
  const dom = Object.fromEntries(["devagree","go","installhint","install-safety","quick-build","safe-mode-recovery"].map(k=>[k,{}]));
  dom["safe-mode-recovery"].checked = recovery;
  const f = new Function("ownerTestedRelease","catalogLive","currentSelection","nightlyInstallHold","hasVerifiedNightlySelection","connected","lastId","sameKeyboard","isCatalogChecked","writing","image","$","t","buildDisplayLabel","currentSafeModeRecovery","refreshSafeModeRecovery", html.slice(from,to) + "\nreturn {quickInstallSelection,updateInstallGate};");
  const m = match ? "SMK-37 Elite" : "SMK-37 Pro";
  const id = link === "missing" ? null : {model:(link === "ota"?"ota-":"") + m};
  const api = f(()=>stable,{latest:"stable"},()=>({version:v,pkg:p}),()=>held,()=>verified,Boolean(id),id,(a,b)=>a===b,()=>true,false,verified, k=>dom[k],x=>x,()=> "DnBOX 0.0.26",()=>recoveryValid?{}:null,()=>{});
  return { ...api, dom };
}
test("published stable: connect a matching running keyboard then Install, without a checkbox", () => {
  const s=setup(); s.updateInstallGate(); assert.equal(s.dom.go.disabled,false); assert.equal(s.dom.installhint.textContent,"hintready");
});
for (const scenario of [{match:false},{link:"missing"},{link:"ota"},{held:true},{verified:false}]) {
  test("quick install cannot proceed: "+JSON.stringify(scenario),()=>{
    const s=setup(scenario); s.dom.devagree.checked=true; s.updateInstallGate(); assert.equal(s.dom.go.disabled,true);
  });
}
test("advanced test builds still require explicit DEV acknowledgement",()=>{
  const s=setup({stable:false}); s.updateInstallGate(); assert.equal(s.dom.go.disabled,true);
  s.dom.devagree.checked=true; s.updateInstallGate(); assert.equal(s.dom.go.disabled,false);
});
test("a recovery choice cannot inherit the stable quick-install consent exception",()=>{
  const s=setup({recovery:true,recoveryValid:true});s.updateInstallGate();assert.equal(s.dom.go.disabled,true);
  s.dom.devagree.checked=true;s.updateInstallGate();assert.equal(s.dom.go.disabled,false);
  const invalid=setup({recovery:true});invalid.dom.devagree.checked=true;invalid.updateInstallGate();assert.equal(invalid.dom.go.disabled,true);
});
test("default choices are collapsed and quick writes use the verified backup flow",()=>{
  assert.match(html, /<details id="firmware-options"[^>]*>/);
  assert.match(html, /saveStrict: saveVerifiedSlotBackup,[\s\S]{0,140}requireSampleSnapshot: opts\.quickInstall === true/);
  assert.match(html, /if \(ota && \(opts\.factoryData \|\| opts\.quickInstall\)\)/);
});
