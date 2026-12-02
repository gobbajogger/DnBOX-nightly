import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import{SequenceDraft,chanceDomain,chanceFromDrag,Arrangement,drumLaneTarget,encodeChance}from'../../web/product-site/remote/sequence.mjs';
const trace=JSON.parse(fs.readFileSync(new URL('../../web/product-site/remote/trace.json',import.meta.url)));const make=()=>new SequenceDraft({trace});
test('atomic clipboard copy/paste retains relative timing pitch pulse and one undo',()=>{const m=make(),notes=m.notes.filter(n=>n.track==='chicago').slice(0,2);m.selectIds(notes.map(n=>n.id));m.copy();const original=m.notes;m.paste({track:'miami',start:0,note:60});assert.equal(m.notes.length,original.length+2);const added=m.notes.slice(-2);assert.equal(added[1].start-added[0].start,notes[1].start-notes[0].start);assert.equal(added[1].note-added[0].note,notes[1].note-notes[0].note);m.undo();assert.deepEqual(m.notes,original);m.redo();assert.equal(m.notes.length,original.length+2);});
test('paste refuses all on overflow and retains copied selection',()=>{const m=make(),ns=m.notes.filter(n=>n.track==='chicago').slice(0,2);m.selectIds(ns.map(n=>n.id));m.copy();const original=m.notes;assert.throws(()=>m.paste({track:'miami',start:m.endSample-1,note:60}));assert.deepEqual(m.notes,original);assert.equal(m.history.length,0);});
test('group move atomic bounds and delete are undoable including original deletion diff',()=>{const m=make(),ns=m.notes.filter(n=>n.track==='chicago').slice(0,2);m.selectIds(ns.map(n=>n.id));const original=m.notes;assert.throws(()=>m.moveSelected(-100000,0));assert.deepEqual(m.notes,original);m.moveSelected(1,1);assert.equal(m.notes.find(n=>n.id===ns[0].id).note,ns[0].note+1);m.undo();m.deleteSelected();assert.equal(m.changes().filter(c=>c.after===null).length,2);m.undo();assert.deepEqual(m.notes,original);});
test('chance native domain excludes0, admits 5percent and proper conditional boundaries',()=>{assert.equal(chanceDomain.length,55);assert.equal(chanceDomain[0],'100%');assert.equal(chanceDomain[19],'5%');assert.equal(chanceDomain.at(-1),'8:8');const m=make(),id=m.notes.find(n=>n.track==='chicago').id;assert.equal(m.notes.find(n=>n.id===id).chance,undefined);m.editNote(id,{chance:'1:2'});assert.equal(m.notes.find(n=>n.id===id).chance,'1:2');for(const chance of['0%','97%','0:2','3:2','1:9'])assert.throws(()=>m.editNote(id,{chance}));m.undo();assert.equal(m.notes.find(n=>n.id===id).chance,undefined);});
test('drag past 5 percent enters ratios and encodes back',()=>{assert.equal(chanceFromDrag('50%',10),'55%');assert.equal(chanceFromDrag('5%',-10),'1:2');assert.equal(chanceFromDrag('1:2',10),'5%');const ratio=chanceFromDrag('5%',-61);assert.equal(ratio,'3:4');assert.equal(encodeChance(ratio),108);assert.equal(chanceDomain.find(v=>encodeChance(v)===108),'3:4');assert.equal(chanceFromDrag('3:4',129),'50%');assert.equal(encodeChance('50%'),50);});
test('drum velocity/chance retain scoped lane identity and unbound pattern',()=>{const m=make(),id=m.notes.find(n=>n.track==='drum909').id;m.editNote(id,{chance:'5%'});assert.equal(m.notes.find(n=>n.id===id).chance,'5%');assert.deepEqual(drumLaneTarget('drum808',42),{part:1,kit:1,voice:10,packedVoice:26,pattern:null,authority:'local-draft-unbound-pattern',velocityStorage:'T_VEL',none:'legacy-accent-law'});assert.equal(encodeChance('1:2'),101);assert.equal(encodeChance('8:8'),135);assert.equal(encodeChance('5%'),5);assert.throws(()=>encodeChance('0%'));});
test('arrangement has five typed destinations one to8 repeats and independent history',()=>{const a=new Arrangement();a.add([0,1,2,3,31],2);a.update(0,{repeats:8});assert.equal(a.rows[0].repeats,8);a.undo();assert.equal(a.rows[0].repeats,2);assert.throws(()=>a.update(0,{repeats:9}));assert.throws(()=>a.add([0,1,2,3,32],1));a.undo();assert.equal(a.rows.length,0);a.redo();assert.equal(a.rows.length,1);});

test('Song row removal and reordering each undo atomically',()=>{
 const a=new Arrangement(),first={patterns:[0,0,0,0,0],repeats:1},second={patterns:[31,4,0,0,0],repeats:8};
 a.add(first.patterns);a.add(second.patterns,8);
 a.move(1,0);assert.deepEqual(a.rows,[second,first]);
 a.remove(1);assert.deepEqual(a.rows,[second]);
 a.undo();assert.deepEqual(a.rows,[second,first]);
 a.undo();assert.deepEqual(a.rows,[first,second]);
 a.redo();assert.deepEqual(a.rows,[second,first]);
 assert.throws(()=>a.move(0,2),RangeError);assert.throws(()=>a.remove(-1),RangeError);
});

test('A Song at the Draft file row limit can still be edited and rejects a 1025th row',()=>{
 const a=new Arrangement();
 a.rows=Array.from({length:1023},()=>({patterns:[0,0,0,0,0],repeats:1}));
 a.add([31,31,31,31,31],8);
 assert.throws(()=>a.add([0,0,0,0,0]),RangeError);
 assert.equal(a.rows.length,1024);
 assert.equal(a.history.length,1);
 a.update(1023,{repeats:1});assert.equal(a.rows[1023].repeats,1);
});

test('clearing explicit chance removes the property and remains undoable',()=>{const m=make(),id=m.notes.find(n=>n.track==='chicago').id;m.editNote(id,{chance:'1:2'});m.editNote(id,{chance:null});assert.equal(Object.hasOwn(m.notes.find(n=>n.id===id),'chance'),false);m.undo();assert.equal(m.notes.find(n=>n.id===id).chance,'1:2');m.redo();assert.equal(Object.hasOwn(m.notes.find(n=>n.id===id),'chance'),false);});
