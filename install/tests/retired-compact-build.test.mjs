import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

test("retire only the separate compact effects build", () => {
  const page=readFileSync(new URL("../index.html",import.meta.url),"utf8");
  const catalog=JSON.parse(page.match(/^const catalog = (\{.*\});$/m)[1]);
  const assignments=JSON.parse(page.match(/^  const assignments = (\[.*\]);$/m)[1]);
  const stored=JSON.parse(readFileSync(new URL("../../versions.json",import.meta.url),"utf8"));
  const ledger=JSON.parse(readFileSync(new URL("../../package-version-assignments.json",import.meta.url),"utf8"));
  assert.deepEqual(assignments,ledger.assignments);
  for (const index of [catalog,stored]) {
    assert.equal(index.latest,"nightly-94197fc8-dev");
    assert.ok(!index.versions.some(v=>v.version==="nightly-6d62fc38-compact-fx-dev"));
    assert.ok(!index.versions.some(v=>v.version==="nightly-d42b9337-906-presets-dev"));
    const build=index.versions.find(v=>v.version==="nightly-f6ecccfc-complete-dev");
    assert.equal(build.display_version,"0.0.29");
    const item=assignments.find(x=>x.catalog_id===build.version);
    assert.equal(item.package_version,"0.0.29");
    for (const model of ["elite","pro"]) assert.equal(build.models[model].sha256,item.models[model].sha256);
  }
});
