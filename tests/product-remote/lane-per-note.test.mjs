// SPDX-License-Identifier: GPL-3.0-only
// LIST 17 Draft velocity is per note (Ableton Live 12 manual, Editing MIDI: "To change velocity for a MIDI note, click and
// drag on the associated marker in the Velocity Editor."). Two notes on one step have two markers; dragging one changes only it.
import assert from 'node:assert/strict';
import {test} from 'node:test';
import {SequenceDraft} from '../../web/product-site/remote/sequence.mjs';
import {stepGroups,StepLaneGesture,renderStepSliders} from '../../web/product-site/remote/step-lane.mjs';
const END=16000,ST=END/16;
function chord(){const m=new SequenceDraft({trace:{sampleRate:44100,endSample:END,events:[]}});
 const lo=m.add({track:'chicago',note:48,start:2*ST,end:3*ST}),hi=m.add({track:'chicago',note:55,start:2*ST,end:3*ST});
 m.editNote(hi,{velocity:90});return {m,lo,hi};}
test('a chord step renders one velocity marker per note, each with its own value',()=>{
 const {m,lo,hi}=chord();const html=renderStepSliders(stepGroups(m.notes,END),{kind:'velocity',perNote:true,selected:hi});
 const markers=[...html.matchAll(/<button[^>]*data-lane-step="2"[^>]*>/g)].map(x=>x[0]);
 assert.equal(markers.length,2);
 assert.match(markers[0],new RegExp(`data-lane-note="${lo}"`));assert.match(markers[0],/aria-valuetext="100"/);
 assert.match(markers[1],new RegExp(`data-lane-note="${hi}"`));assert.match(markers[1],/aria-valuetext="90"/);assert.match(markers[1],/aria-pressed="true"/);
 assert.doesNotMatch(html,/Mixed/);
 assert.equal((html.match(/data-lane-step=/g)||[]).length,17);
});
test('dragging one note marker changes only that note; the other note in the step keeps its velocity',()=>{
 const {m,lo,hi}=chord();const group=stepGroups(m.notes,END)[2],one={step:2,notes:[group.notes.find(n=>n.id===lo)]};
 const g=new StepLaneGesture(m);assert.ok(g.begin(1,one,'velocity',{groups:[one]}));g.preview(1,.2,2);g.preview(1,.25,5);g.end(1);
 const by=id=>m.notes.find(n=>n.id===id);assert.notEqual(by(lo).velocity,100);assert.equal(by(hi).velocity,90);
 m.undo();assert.equal(by(lo).velocity,100);
});
test('without perNote the lane keeps one slider per step (drum lane, pitch, pan)',()=>{
 const {m}=chord();assert.match(renderStepSliders(stepGroups(m.notes,END),{kind:'velocity'}),/Step 3, 2 notes, velocity Mixed/);
});
