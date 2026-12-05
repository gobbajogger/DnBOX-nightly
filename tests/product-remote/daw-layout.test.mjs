// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {renderFunkyBeatsLauncher} from '../../web/product-site/remote/funkybeats-view.mjs';
import {dawLayoutFor} from '../../web/product-site/remote/daw-layout.mjs';

const parts=['909','808','Bass A','Bass B','BREAK'],order=[0,1,4,2,3],targets=[0,1,2,3,4];
const cells=html=>[...html.matchAll(/<button[^>]*data-pattern="(\d+)" data-launch-part="(\d+)"[^>]*>/g)].map(m=>[+m[1],+m[2]]);
test('Session lays out native track columns and pattern rows in reading and keyboard order',()=>{
 const html=renderFunkyBeatsLauncher({parts,targets,displayOrder:order});
 assert.ok(html.includes('data-session-layout="columns"'));
 assert.deepEqual(cells(html),Array.from({length:32},(_,p)=>order.map(ch=>[p,ch])).flat());
 assert.equal((html.match(/data-pattern-row=/g)||[]).length,32);
 assert.deepEqual([...html.matchAll(/data-launch-label="(\d+)"/g)].map(m=>+m[1]),order);
 assert.ok(html.includes('data-workspace-track="4"'));
 assert.ok(!html.includes('Launch scene'));
});
test('Touch bank and native pending, queued and active identities survive transposition',()=>{
 const firmware={ppat:[16,17,18,19,20],pcue:[17,127,127,127,127]};
 const html=renderFunkyBeatsLauncher({parts,targets,firmware,bank:1,displayOrder:order,requests:[null,null,{pattern:31,phase:'waiting'},null,null]});
 assert.deepEqual(cells(html),Array.from({length:16},(_,i)=>order.map(ch=>[i+16,ch])).flat());
 const cell=(p,ch)=>html.match(new RegExp('<button[^>]*data-pattern="'+p+'" data-launch-part="'+ch+'"[^>]*>'))?.[0]??'';
 assert.ok(cell(17,0).includes('data-firmware-pattern="queued"'));
 assert.ok(cell(16,0).includes('data-firmware-pattern="active"'));
 assert.ok(cell(31,2).includes('data-launch-request="waiting"'));
 assert.ok(cell(31,2).includes('aria-pressed="false"'));
});
test('Primary workspace survives every existing detail route, including the native Motion routes',()=>{
 for(const route of ['roll','drums','sound','mix','locks','locks-unavailable']){
  assert.deepEqual(dawLayoutFor('patterns',route),{workspace:'patterns',pane:'detail'});
  assert.deepEqual(dawLayoutFor('song',route),{workspace:'song',pane:'detail'});
 }
 assert.deepEqual(dawLayoutFor('patterns','song'),{workspace:'song',pane:'workspace'});
 assert.deepEqual(dawLayoutFor('song','patterns'),{workspace:'patterns',pane:'workspace'});
 assert.deepEqual(dawLayoutFor('song','files'),{workspace:'song',pane:'projects'});
 assert.throws(()=>dawLayoutFor('song','other'));
});
