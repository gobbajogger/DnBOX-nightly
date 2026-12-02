// SPDX-License-Identifier: GPL-3.0-only
// LIST 8 / 9: Patterns marks use the header's part ids. Catches the undefined colours (every cell amber) and the
// Draft current mark that ignored launch.targets (P1 on every row).
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {TRACKS,LAUNCH_PART_IDS,launchColors,currentPatterns} from '../../web/product-site/remote/daw-ui.mjs';
import {renderFunkyBeatsLauncher} from '../../web/product-site/remote/funkybeats-view.mjs';

test('A compact Live bank shows off-bank confirmations and marks an unconfirmed cue separately',()=>{
  const html=renderFunkyBeatsLauncher({parts:PARTS,targets:[7,null,null,null,null],bank:0,
    firmware:{ppat:[18,0,0,0,0],pcue:[20,127,127,127,127]},pending:{part:0,pat:3},busy:true});
  assert.match(html,/aria-label="P19 active, other bank"[^>]*>P19 Active</);
  assert.match(html,/aria-label="P21 queued, other bank"[^>]*>P21 Queued</);
  assert.match(html,/aria-label="909 P4, confirming"[^>]*>P4<span[^>]*>WAIT</);
  assert.doesNotMatch(html,/aria-label="909 P4, queued/);
  assert.doesNotMatch(html,/selected in Draft/);
  assert.equal((html.match(/data-launch-part=/g)||[]).length,80);
});

test('A compact Draft bank shows a stored off-bank target beside its track',()=>{
  const html=renderFunkyBeatsLauncher({parts:PARTS,targets:[31,null,null,null,null],bank:0});
  assert.match(html,/aria-label="P32 Draft target, other bank"[^>]*>P32</);
  assert.doesNotMatch(html,/active, other bank|queued, other bank/);
});
import {PARTS} from '../../web/product-site/remote/workspace.mjs';
const SONG={drum909:'#ff9628',drum808:'#ff4840',breaks:'#d678ff',chicago:'#82f05a',miami:'#46cdff'};
test('assigned colours are the Song part colours in launcher row order, none undefined',()=>{
  const c=launchColors();
  assert.deepEqual(c,LAUNCH_PART_IDS.map(p=>SONG[p]));
  assert.ok(c.every(x=>typeof x==='string'));
  for(const t of TRACKS)assert.equal(c[t.index],t.color,t.label);
});
test('Draft current = held launch target per part, else P1; connected = confirmed active only',()=>{
  assert.deepEqual(currentPatterns({targets:[null,2,null,4,null]}),[0,2,0,4,0]);
  assert.deepEqual(currentPatterns({targets:[5,null,3,null,6]}),[5,0,3,0,6]);
  assert.deepEqual(currentPatterns({connected:true,active:[1,null,7,40,0]}),[1,null,7,null,0]);
  assert.deepEqual(currentPatterns({connected:true,active:null}),[null,null,null,null,null]);
});
test('rendered launcher: per-part colour and current mark land on the right rows',()=>{
  const h=renderFunkyBeatsLauncher({parts:PARTS,targets:[null,2,null,4,null],partColors:launchColors(),current:currentPatterns({targets:[null,2,null,4,null]})});
  const cell=(ch,p)=>h.match(new RegExp(`<button[^>]*data-pattern="${p}" data-launch-part="${ch}"[^>]*>`))[0];
  assert.match(cell(0,0),/--cell-part:#ff9628/);assert.match(cell(0,0),/data-current="true"/);
  assert.match(cell(1,2),/--cell-part:#ff4840/);assert.match(cell(1,2),/data-current="true"/);assert.match(cell(1,2),/aria-pressed="true"/);
  assert.doesNotMatch(cell(1,0),/data-current/);
  assert.match(cell(3,4),/--cell-part:#46cdff/);assert.match(cell(3,4),/data-current="true"/);
  assert.match(cell(4,0),/--cell-part:#d678ff/);assert.match(cell(2,0),/--cell-part:#82f05a/);
});
