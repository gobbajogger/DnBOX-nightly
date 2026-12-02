// LIST 17: Draft roll note-editor behaviour, sourced from the Ableton Live 12 manual, Editing MIDI
// (https://www.ableton.com/en/manual/editing-midi/): double-click adds; Draw on: click/drag adds and click on a note deletes;
// Draw off: click selects / sets the insert point, drag on empty selects a time span, drag a note moves it, double-click a note deletes it.
import test from 'node:test';
import assert from 'node:assert/strict';
import {SequenceDraft} from '../../web/product-site/remote/sequence.mjs';
import {RollGesture} from '../../web/product-site/remote/roll.mjs';
import {bindRollPointers} from '../../web/product-site/remote/workspace.mjs';
const END=16000,ST=END/16;
function setup(mode='auto'){
 const model=new SequenceDraft({trace:{sampleRate:44100,endSample:END,events:[]}});
 const id=model.add({track:'chicago',note:60,start:2*ST,end:4*ST});
 const listeners={},captured=new Set();let m=mode;
 const viewport={scrollLeft:0,scrollTop:0,addEventListener:(n,f)=>listeners[n]=f,removeEventListener:n=>delete listeners[n],setPointerCapture:i=>captured.add(i),hasPointerCapture:i=>captured.has(i),releasePointerCapture:i=>captured.delete(i),getBoundingClientRect:()=>({left:0,top:0})};
 const gesture=new RollGesture(model,{track:()=>'chicago',select:i=>model.selectIds([i])});
 bindRollPointers(viewport,{gesture,mode:()=>m,point:e=>({sample:e.clientX,note:e.clientY}),paint:()=>{},remove:i=>{model.selectIds([i]);model.deleteSelected();}});
 const ev=(name,x,note,time,hit=null)=>listeners[name]({button:0,pointerId:1,clientX:x,clientY:note,timeStamp:time,preventDefault(){},target:{closest:s=>s==='[data-note]'&&hit?{dataset:{note:hit}}:null}});
 const click=(x,note,time,hit)=>{ev('pointerdown',x,note,time,hit);ev('pointerup',x,note,time+20,hit);};
 return {model,id,gesture,ev,click,setMode:v=>{m=v;}};
}
test('Draw off: one click on empty adds no note and sets the insert point',()=>{
 const s=setup();s.click(Math.round(9*ST)+5,64,100);
 assert.equal(s.model.notes.length,1);assert.equal(s.gesture.insert.note,64);assert.equal(s.gesture.stepOf(s.gesture.insert.sample),9);
});
test('Draw off: double-click on empty adds a one-step note at that pitch and step, selected',()=>{
 const s=setup();s.click(Math.round(9*ST)+5,64,100);s.click(Math.round(9*ST)+9,64,300);
 assert.equal(s.model.notes.length,2);const n=s.model.notes.find(x=>x.id!==s.id);
 assert.equal(n.note,64);assert.equal(n.start,Math.round(9*ST));assert.equal(n.end,Math.round(10*ST));assert.ok(s.model.selection.has(n.id));
});
test('Draw off: two slow clicks on empty add nothing',()=>{
 const s=setup();s.click(Math.round(9*ST),64,100);s.click(Math.round(9*ST),64,900);assert.equal(s.model.notes.length,1);
});
test('Draw off: drag on empty selects a time span and every note of the part in it, at any pitch; adds none',()=>{
 const s=setup();const far=s.model.add({track:'chicago',note:90,start:5*ST,end:6*ST});
 s.ev('pointerdown',Math.round(1*ST),40,100);s.ev('pointermove',Math.round(6*ST)-1,40,150);s.ev('pointerup',Math.round(6*ST)-1,40,200);
 assert.equal(s.model.notes.length,2);assert.deepEqual([...s.model.selection].sort(),[s.id,far].sort());
 assert.deepEqual(s.gesture.span,{start:Math.round(1*ST),end:Math.round(6*ST)-1});
 s.click(Math.round(12*ST),40,900);assert.equal(s.gesture.span,null);assert.equal(s.gesture.stepOf(s.gesture.insert.sample),12);
});
test('Draw off: click a note selects it; drag moves it in time and pitch; double-click deletes it',()=>{
 const s=setup();s.model.selectIds([]);s.click(Math.round(2.5*ST),60,100,s.id);assert.ok(s.model.selection.has(s.id));assert.equal(s.model.notes.length,1);
 s.ev('pointerdown',Math.round(2.5*ST),60,1000,s.id);s.ev('pointermove',Math.round(4.5*ST),62,1100,s.id);s.ev('pointerup',Math.round(4.5*ST),62,1200,s.id);
 const n=s.model.notes[0];assert.equal(n.note,62);assert.equal(n.start,Math.round(4*ST));
 s.click(n.start+10,62,2000,n.id);s.click(n.start+10,62,2100,n.id);assert.equal(s.model.notes.length,0);
});
test('Draw on: one click on empty adds a note at that pitch and step; one click on a note deletes it',()=>{
 const s=setup('draw-on');s.click(Math.round(11*ST)+3,67,100);
 assert.equal(s.model.notes.length,2);const n=s.model.notes.find(x=>x.id!==s.id);assert.equal(n.note,67);assert.equal(n.start,Math.round(11*ST));
 s.click(Math.round(2.5*ST),60,500,s.id);assert.equal(s.model.notes.length,1);assert.equal(s.model.notes[0].id,n.id);
});
