import test from'node:test';import assert from'node:assert/strict';import fs from'node:fs';import{createHash}from'node:crypto';
import{WorkspaceDraftFile,installWorkspaceDraft,hasDraftChanges}from'../../web/product-site/remote/draft-file.mjs';
import{SequenceDraft,Arrangement}from'../../web/product-site/remote/sequence.mjs';import{MotionDraft}from'../../web/product-site/remote/motion.mjs';import{LaunchSelection}from'../../web/product-site/remote/workspace.mjs';import{WorkspaceTimeline}from'../../web/product-site/remote/timeline.mjs';import{SourceSounds}from'../../web/product-site/remote/sound.mjs';
const read=n=>JSON.parse(fs.readFileSync(new URL(n,new URL('../../web/product-site/remote/',import.meta.url)))),trace=read('trace.json'),catalog=read('catalog.json'),components=read('components.json'),sound=new SourceSounds(read('source-sounds.json'),catalog),identity=Object.fromEntries(['trace','catalog','components','source-sounds'].map(n=>[n,createHash('sha256').update(fs.readFileSync(new URL(n+'.json',new URL('../../web/product-site/remote/',import.meta.url)))).digest('hex')]));
const parameters=sound.entries().filter(c=>c.enabled).map(c=>({...sound.spec(c.id)}));
function setup(){const state={model:new SequenceDraft({trace}),motion:new MotionDraft(),arrangement:new Arrangement(),launch:new LaunchSelection(),parameterDraft:new Map(),parameterIdentity:new Map(),timeline:new WorkspaceTimeline(),soundBanks:['CHICAGO','MIAMI']};const codec=new WorkspaceDraftFile({trace,identity,parameters});const context={part:'chicago',view:'roll',mode:'select',lane:'velocity',zoom:1,selected:null,selection:[],drumVoice:0,motionSelected:0,multi:false,drumEdit:false};return{state,codec,context};}
function edited(){const a=setup(),s=a.state,m=s.model,n=m.notes.find(n=>!n.pulse&&n.track==='chicago');m.editNote(n.id,{velocity:53,chance:'2:3'});m.selectIds([m.notes.find(x=>x.track==='miami').id]);m.deleteSelected();const id=m.add({track:'miami',note:71,velocity:89,start:110,end:503,channel:1});m.selectIds([id]);a.context.selected=id;a.context.selection=[id];const p=parameters[0];s.parameterDraft.set(p.id,p.value===p.max?p.min:p.max);s.motion.begin(1);s.motion.draw(1,3,99);s.motion.end(1);s.launch.choose(0,31);s.arrangement.add([0,31,2,8,4],8);s.soundBanks[0]='JUNO';a.context.view='sound';return a;}
const capture=a=>a.codec.capture(a.state,a.context);
test('explicit version1 draft roundtrips every authored domain and context without native format/apply',()=>{const a=edited(),d=capture(a),text=a.codec.encode(d),decoded=a.codec.decode(text);assert.deepEqual(decoded,d);assert.equal(d.schema,'dnbox-local-workspace-draft/1');assert.equal(d.kind,'local-preview-only');assert.equal(d.motion.target,'Bass B / MIAMI / CARRIER / WAVE');assert.equal(d.notes.length,a.state.model.notes.length);assert.equal(d.notes.find(n=>n.chance)?.chance,'2:3');assert.equal(d.parameters[0].id,parameters[0].id);assert.equal(d.song[0].repeats,8);assert.equal(d.launch[0],31);assert.deepEqual(d.soundBanks,['JUNO','MIAMI']);assert.ok(!text.includes('canApply": true'));assert.equal(a.state.model.connected,false);});
test('opening validates without mutation, explicit install is atomic and clears histories without replacing originals',()=>{const a=edited(),b=setup(),original=structuredClone(b.state.model.original),doc=b.codec.decode(a.codec.encode(capture(a)));b.state.model.add({track:'chicago',note:60,start:1,end:5});b.state.timeline.record({label:'old',undo(){throw Error('old');},redo(){}});b.state.model.clipboard=[{bad:true}];const before=JSON.stringify(b.state.model.notes);b.codec.decode(a.codec.encode(capture(a)));assert.equal(JSON.stringify(b.state.model.notes),before);const context=installWorkspaceDraft(b.state,b.codec,doc);assert.deepEqual(b.state.model.notes,a.state.model.notes);assert.deepEqual(b.state.model.original,original);assert.deepEqual(b.state.motion.values,a.state.motion.values);assert.deepEqual(b.state.launch.targets,a.state.launch.targets);assert.deepEqual(b.state.arrangement.rows,a.state.arrangement.rows);assert.deepEqual([...b.state.parameterDraft], [...a.state.parameterDraft]);assert.deepEqual(b.state.soundBanks,a.state.soundBanks);assert.deepEqual(context,a.context);for(const m of[b.state.model,b.state.motion,b.state.arrangement]){assert.equal(m.history.length,0);assert.equal(m.future.length,0);}assert.equal(b.state.timeline.canUndo,false);assert.equal(b.state.model.clipboard,null);assert.deepEqual([...b.state.model.selection],a.context.selection);assert.deepEqual(capture({...b,context}),capture(a));const id=b.state.model.add({track:'miami',note:72,start:1,end:9});assert.ok(!doc.notes.some(n=>n.id===id));assert.equal(b.state.model.connected,false);assert.throws(()=>b.state.model.apply());});
test('all bad versions/identities/IDs/ranges/unknown fields are rejected before any state mutation',()=>{const a=edited(),d=capture(a),mutations=[x=>x.schema='native',x=>x.kind='native',x=>x.identity.trace='0'.repeat(64),x=>x.notes.push({...x.notes[0]}),x=>x.notes[0].sourceOrder=999,x=>x.notes[0].track='unreviewed',x=>x.notes[0].end=trace.endSample+1,x=>x.notes[0].deviceApply=true,x=>x.notes[0].id='forged',x=>x.notes[0].pulse=!x.notes[0].pulse,x=>x.notes[0].chance='101%',x=>x.parameters[0].id='unknown',x=>x.parameters[0].value=NaN,x=>x.parameters.push({...x.parameters[0]}),x=>x.motion.values[0]=128,x=>x.motion.target='another sound',x=>x.launch[0]=32,x=>x.launch.push(0),x=>x.song[0].repeats=9,x=>x.soundBanks[0]='SUPERJ6',x=>x.context.zoom=100,x=>x.context.selected='unknown',x=>x.context.selection=['unknown'],x=>x.extra='future'];for(const mutate of mutations){const bad=structuredClone(d);mutate(bad);const before=JSON.stringify(capture(a));assert.throws(()=>installWorkspaceDraft(a.state,a.codec,bad));assert.equal(JSON.stringify(capture(a)),before);}});
test('parser bounds and duplicate keys are strict, malformed/oversized/deep input cannot become a draft',()=>{const a=setup(),text=a.codec.encode(capture(a));for(const input of['{',text.replace('"schema":','"schema":"bad","schema":'),' '.repeat(4*1024*1024+1),'['.repeat(40)+'0'+']'.repeat(40),text.replace('"context": {','"context": {"__proto__":{},')])assert.throws(()=>a.codec.decode(input));});
test('draft capture cancels no gestures silently and no data alias can corrupt baselines',()=>{const a=edited(),d=capture(a),saved=a.codec.encode(d);d.notes[0].velocity=999;assert.notEqual(a.state.model.notes[0].velocity,999);const decoded=a.codec.decode(saved);decoded.parameters.length=0;assert.equal(a.state.parameterDraft.size,1);a.state.motion.begin(2);assert.throws(()=>capture(a),/gesture/i);a.state.motion.cancel();a.state.model.beginGesture(1,a.state.model.notes[0].id);assert.throws(()=>capture(a),/gesture/i);});
test('dirty content includes launch/bank and all domains, not selection context or baseline-equal preview entries',()=>{const a=setup();assert.equal(hasDraftChanges(a.state,a.codec),false);a.context.view='mix';assert.equal(hasDraftChanges(a.state,a.codec),false);a.state.parameterDraft.set(parameters[0].id,parameters[0].value);assert.equal(hasDraftChanges(a.state,a.codec),false);a.state.launch.choose(3,1);assert.equal(hasDraftChanges(a.state,a.codec),true);a.state.launch.targets.fill(null);a.state.soundBanks[0]='MIAMI';assert.equal(hasDraftChanges(a.state,a.codec),true);assert.equal(hasDraftChanges(edited().state,a.codec),true);});
test('duration editor cannot create an unsaveable zero-length non-pulse; existing source pulse stays a pulse',()=>{const a=setup(),n=a.state.model.notes.find(n=>!n.pulse);assert.throws(()=>a.state.model.editNote(n.id,{end:n.start}));const pulse=a.state.model.notes.find(n=>n.pulse);if(pulse){assert.doesNotThrow(()=>a.state.model.editNote(pulse.id,{start:12,end:12}));assert.doesNotThrow(()=>a.codec.encode(capture(a)));}});
test('maximum accepted draft ID wraps Add and Paste into unused bounded IDs, preserving imported identities',()=>{const a=setup(),d=capture(a);for(const i of[1000000000,0,2])d.notes.push({id:'draft'+i,track:'chicago',note:60,velocity:100,channel:0,start:1,end:9,sourceOrder:null,pulse:false});a.context=installWorkspaceDraft(a.state,a.codec,d);const originalIDs=a.state.model.notes.map(n=>n.id);const added=a.state.model.add({track:'chicago',note:61,start:10,end:19});assert.equal(added,'draft1');a.state.model.selectIds(['draft1000000000']);a.state.model.copy();const pasted=a.state.model.paste({track:'chicago',note:70,start:20});assert.deepEqual(pasted,['draft3']);assert.equal(new Set(a.state.model.notes.map(n=>n.id)).size,a.state.model.notes.length);for(const id of originalIDs)assert.ok(a.state.model.notes.some(n=>n.id===id));assert.doesNotThrow(()=>a.codec.encode(capture(a)));a.state.model.undo();assert.doesNotThrow(()=>a.codec.encode(capture(a)));a.state.model.redo();assert.doesNotThrow(()=>a.codec.encode(capture(a)));});
test('a group paste crossing upper ID boundary reserves the whole unique group before commit',()=>{const a=setup(),m=a.state.model;const one=m.add({track:'chicago',note:60,start:1,end:9}),two=m.add({track:'chicago',note:64,start:3,end:11});m.selectIds([one,two]);m.copy();m.next=1000000000;const added=m.paste({track:'chicago',note:65,start:20});assert.deepEqual(added,['draft1000000000','draft2']);assert.equal(new Set(m.notes.map(n=>n.id)).size,m.notes.length);assert.doesNotThrow(()=>a.codec.encode(capture(a)));});
test('per-step pan and drum pitch offset roundtrip without changing source voice',()=>{const a=setup(),n=a.state.model.notes.find(n=>n.track==='drum909');a.state.model.editNote(n.id,{pan:10,pitchOffset:7});const d=a.codec.decode(a.codec.encode(capture(a))),saved=d.notes.find(x=>x.id===n.id);assert.equal(saved.pan,10);assert.equal(saved.pitchOffset,7);assert.equal(saved.note,n.note);const b=setup();installWorkspaceDraft(b.state,b.codec,d);assert.deepEqual(b.state.model.notes,a.state.model.notes);});
test('draft rejects invalid pan and pitch offsets, or drum articulation on a bass note',()=>{const a=setup(),d=capture(a),drum=d.notes.find(n=>n.track==='drum909'),bass=d.notes.find(n=>n.track==='chicago');for(const patch of[{pan:-1},{pan:128},{pan:1.5},{pitchOffset:-25},{pitchOffset:25},{pitchOffset:0.5}]){const changed=structuredClone(d);Object.assign(changed.notes.find(n=>n.id===drum.id),patch);assert.throws(()=>a.codec.validate(changed));}bass.pitchOffset=1;assert.throws(()=>a.codec.validate(d));});

const v2Sources = ['firmware-labels', 'firmware-engines', 'preset-banks'];
const v2Identity = {
  ...identity,
  ...Object.fromEntries(v2Sources.map(name => {
    const input = new URL('../../web/product-site/remote/' + name + '.json', import.meta.url);
    return [name, createHash('sha256').update(fs.readFileSync(input)).digest('hex')];
  })),
};
const blankBreak = () => ({
  loops: [null, null], rate: '1/16', slices: Array(16).fill(0), steps: Array(16).fill(false),
});
const v2Defaults = {
  firmwareParameters: [], bassValues: [[], []],
  bassPresets: [{index: 0, pick: null}, {index: 0, pick: null}],
  drums: {808: {accents: [], hits: [], options: {}}, 909: {accents: [], hits: [], options: {}}},
  drumShared: {}, tempo: 125,
};

function expandedWorkspace() {
  const target = setup();
  target.codec = new WorkspaceDraftFile({trace, identity: v2Identity, parameters});
  Object.assign(target.state, {
    breakSequence: blankBreak(),
    fwDraft: new Map(),
    bassValues: [new Map(), new Map()],
    bassPresets: [0, 0],
    bassPick: [null, null],
    drums: Object.fromEntries(['808', '909'].map(kit => [kit, {
      accents: Array(64).fill(false),
      extra: Array.from({length: 11}, () => Array(64).fill(false)),
      values: {},
    }])),
    drumShared: {},
    tempo: 125,
  });
  return target;
}

test('seven source fingerprints enable lossless v1 migration with legacy BREAK and unset Motion', () => {
  const legacy = edited();
  legacy.state.motion.values[3] = 0;
  const saved = capture(legacy);
  assert.equal(saved.schema, 'dnbox-local-workspace-draft/1');
  assert.equal(Object.hasOwn(saved, 'local'), false);
  saved.breakSequence = {loops: [null, null], rate: '1/8', slices: Array(16).fill(0)};
  saved.breakSequence.slices[15] = 32;
  const target = expandedWorkspace();
  target.state.tempo = 147.5;
  target.state.drums['808'].accents[10] = true;
  const migrated = target.codec.decode(JSON.stringify(saved));
  target.context = installWorkspaceDraft(target.state, target.codec, migrated);
  const reopened = target.codec.decode(target.codec.encode(capture(target)));
  assert.equal(reopened.schema, 'dnbox-local-workspace-draft/2');
  assert.deepEqual(reopened.local, v2Defaults);
  assert.deepEqual(reopened.identity, v2Identity);
  assert.deepEqual(reopened.notes, saved.notes);
  assert.deepEqual(reopened.soundBanks, ['JUNO', 'MIAMI']);
  assert.deepEqual(reopened.breakSequence, {...saved.breakSequence, steps: Array(16).fill(false)});
  assert.deepEqual(reopened.motion.values, [null, null, null, 0, ...Array(12).fill(null)]);
  assert.throws(() => legacy.codec.decode(JSON.stringify(reopened)), /unsupported version/);
});

test('v2 recovery roundtrips expanded scalars, banks, drum records, tempo and authored BREAK', () => {
  const target = expandedWorkspace();
  const {codec, state} = target;
  state.fwDraft.set('fwd/10:0:0:8', 3);
  state.bassValues[0].set('51:2:0:2', 44);
  state.soundBanks[0] = 'SYNTH ONE';
  state.bassPresets.splice(0, 2, 2, 1);
  state.bassPick[0] = {bank: 1, preset: 1};
  state.drums['808'].accents[63] = true;
  state.drums['909'].extra[10][16] = true;
  state.drums['909'].values.R_DLEN = 63;
  state.drumShared.R_SWING = 13;
  state.tempo = 138.7;
  state.breakSequence.steps[4] = true;
  assert.equal(hasDraftChanges(state, codec), true);
  const saved = codec.decode(codec.encode(capture(target)));
  assert.deepEqual(saved.local, {
    firmwareParameters: [{id: 'fwd/10:0:0:8', value: 3}],
    bassValues: [[{id: '51:2:0:2', value: 44}], []],
    bassPresets: [{index: 2, pick: {bank: 1, preset: 1}}, {index: 1, pick: null}],
    drums: {808: {accents: [63], hits: [], options: {}}, 909: {accents: [], hits: [{voice: 10, step: 16}], options: {R_DLEN: 63}}},
    drumShared: {R_SWING: 13}, tempo: 138.7,
  });
  const replacement = expandedWorkspace();
  replacement.state.fwDraft.set('fwd/10:0:0:9', 2);
  replacement.state.drums['909'].accents[18] = true;
  replacement.context = installWorkspaceDraft(replacement.state, replacement.codec, saved);
  assert.deepEqual(capture(replacement), saved);
  assert.equal(replacement.state.breakSequence.steps[4], true);
});

test('v2 rejects invalid source hashes, local fields and an incomplete destination before replacement', () => {
  const target = expandedWorkspace();
  target.state.tempo = 141;
  target.state.model.editNote(target.state.model.notes.find(note => !note.pulse).id, {velocity: 71});
  const current = capture(target);
  const replacement = capture(expandedWorkspace());
  for (const mutate of [
    draft => { draft.identity['preset-banks'] = '0'.repeat(64); },
    draft => { delete draft.identity['firmware-labels']; },
    draft => { draft.local.tempo = 138.71; },
    draft => { draft.local.drums['808'].hits.push({voice: 0, step: 15}); },
  ]) {
    const invalid = structuredClone(replacement);
    mutate(invalid);
    assert.throws(() => installWorkspaceDraft(target.state, target.codec, invalid));
    assert.deepEqual(capture(target), current);
  }
  const incomplete = {...target.state};
  delete incomplete.bassPick;
  assert.throws(() => installWorkspaceDraft(incomplete, target.codec, replacement), /complete v2 workspace state/);
  assert.throws(() => target.codec.capture(incomplete, target.context), /complete v2 workspace state/);
  assert.deepEqual(capture(target), current);
});

test('Song caps authored rows at the last recoverable draft length', () => {
  const target = expandedWorkspace();
  const {arrangement} = target.state;
  arrangement.rows = Array.from({length: 1023}, () => ({patterns: [0, 0, 0, 0, 0], repeats: 1}));
  arrangement.add([31, 0, 0, 0, 0]);
  const full = capture(target);
  assert.equal(full.song.length, 1024);
  assert.throws(() => arrangement.add([0, 0, 0, 0, 0]), RangeError);
  assert.deepEqual(capture(target), full);
});

test('a rejected tempo restore leaves the rest of the existing workspace untouched', () => {
  const target = expandedWorkspace();
  target.state.model.editNote(target.state.model.notes.find(note => !note.pulse).id, {velocity: 71});
  const current = capture(target), replacement = capture(expandedWorkspace());
  Object.defineProperty(target.state, 'tempo', {
    get: () => current.local.tempo,
    set() { throw Error('Tempo adapter rejected recovery'); },
  });
  assert.throws(() => installWorkspaceDraft(target.state, target.codec, replacement), /Tempo adapter rejected/);
  assert.deepEqual(capture(target), current);
});

test('v2 excludes selector entries whose values are stored by the owning Draft fields', () => {
  const target = expandedWorkspace();
  const current = capture(target);
  const invalid = structuredClone(current);
  invalid.local.firmwareParameters.push({id: 'fwd/41:0:0:0', value: 2});
  assert.throws(() => installWorkspaceDraft(target.state, target.codec, invalid), /invalid local control/);
  assert.deepEqual(capture(target), current);
});
