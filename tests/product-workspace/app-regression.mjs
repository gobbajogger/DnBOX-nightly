let failures=0;function check(name,fn){try{fn();console.log('PASS',name);}catch(e){failures++;console.log('FAIL',name,e.message);}}
import fs from 'node:fs';import assert from 'node:assert/strict';
const base=new URL('../../web/product-site/remote/',import.meta.url);
// Deterministic source-event shim only. No DOM engine, browser, server or rendering.
class E{constructor(id=''){this.id=id;this.handlers={};this.dataset={};this.style={setProperty(){}};this.innerHTML='';this.textContent='';this.value='';this.scrollLeft=0;this.scrollTop=0;this.clientHeight=300;this.captures=new Set();this.classList={toggle:()=>false};this.attrs={};}addEventListener(k,f){const prior=this.handlers[k];this.handlers[k]=prior?e=>{prior(e);f(e)}:f;}removeEventListener(k){delete this.handlers[k];}setPointerCapture(id){this.captures.add(id);}hasPointerCapture(id){return this.captures.has(id);}releasePointerCapture(id){this.captures.delete(id);}setAttribute(k,v){this.attrs[k]=v;}removeAttribute(k){delete this.attrs[k];}getBoundingClientRect(){return{left:0,top:0,width:100,height:100};}closest(s){if(s==='button')return this;return (s==='[data-note]'&&this.dataset.note)||(s==='[data-select]'&&this.dataset.select)||(s==='[data-lane-step]'&&this.dataset.laneStep!==undefined)||(s==='[data-param]'&&this.dataset.param)?this:null;}focus(){document.activeElement=this;}showModal(){}querySelector(s){const match=s.match(/data-(note|select)="([^"]+)"/);if(match){const n=new E();n.dataset[match[1]]=match[2];return n;}if(s==='span')return(this.span??=new E());return null;}}
const nodes=new Map(),views=['roll','drums','locks','sound','mix','patterns','song','files'].map(view=>{const e=new E();e.dataset.view=view;return e;}),modes=['select','move','draw','length','pan'].map(mode=>{const e=new E();e.dataset.mode=mode;return e;});
globalThis.document={activeElement:null,getElementById:id=>{if(!nodes.has(id))nodes.set(id,new E(id));return nodes.get(id);},querySelectorAll:s=>s==='[data-view]'?views:s==='[data-mode]'?modes:[],querySelector:()=>new E(),addEventListener(){}};globalThis.window={addEventListener(){}};globalThis.fetch=async path=>new Response(fs.readFileSync(new URL(path,base)));
const $=document.getElementById;$('zoom').value='1';$('lane-kind').value='velocity';$('part').value='chicago';$('part').selectedOptions=[{textContent:'Bass A Chicago'}];await import(new URL('app.mjs',base));
// Repro 1: existing focus A, pointer selects B, repaint restores A, keyboard edits A.
const a=new E();a.dataset.note='n1';document.activeElement=a;const b=new E();b.dataset.note='n5';const down={button:0,pointerId:1,clientX:0,clientY:0,target:b,preventDefault(){}};$('roll-scroll').handlers.pointerdown(down);$('roll-scroll').handlers.pointerup(down);
const selectedBefore=$('inspector').innerHTML.split('</h2>')[0],focusAfter=document.activeElement.dataset.note;
$('roll-scroll').handlers.keydown({key:'ArrowUp',target:document.activeElement,preventDefault(){}});const selectedAfter=$('inspector').innerHTML.split('</h2>')[0];
assert.match(selectedBefore,/G3 /);check('selected pointer owns keyboard',()=>{assert.equal(focusAfter,'n5');assert.match(selectedAfter,/G♯3 /);});
console.log('CORRECTED_POINTER_SELECTION_FOCUS',JSON.stringify({selectedBefore,focusAfter,selectedAfter}));
// Repro 2: edit real example drum velocity, show drums, Undo leaves stale drums.
$('part').value='drum909';$('part').selectedOptions=[{textContent:'909'}];$('part').onchange();$('inspector').handlers.change({target:{dataset:{field:'velocity'},value:'120'}});views.find(e=>e.dataset.view==='drums').onclick();const beforeUndo=$('other-view').innerHTML;assert.match(beforeUndo,/step 1 velocity 120/);$('undo').onclick();const afterUndo=$('other-view').innerHTML,statusAfterUndo=$('status').textContent;check('undo repaints current drums',()=>assert.match(afterUndo,/step 1 velocity 88/));$('part').onchange();const afterRefresh=$('other-view').innerHTML;assert.match(afterRefresh,/step 1 velocity 88/);console.log('CORRECTED_UNDO_DRUM_RENDER',JSON.stringify({staleVelocity120:afterUndo.includes('step 1 velocity 120'),statusAfterUndo,refreshedVelocity88:afterRefresh.includes('step 1 velocity 88')}));
// Repro 3: Sound for Bass A includes Bass B's same-bank descriptors too.
$('part').value='chicago';$('part').selectedOptions=[{textContent:'Bass A Chicago'}];views.find(e=>e.dataset.view==='sound').onclick();const sound=$('other-view').innerHTML,cardCount=(sound.match(/data-param="source-sound\/CHICAGO\/0\|1:/g)||[]).length,waveCount=(sound.match(/<span class="fwc-label">WAVE<\/span>/g)||[]).length;check('selected bass has only own controls',()=>{assert.equal(cardCount,20);assert.equal(waveCount,1);assert.doesNotMatch(sound,/data-param="source-sound\/CHICAGO\/1\|/);});assert.match(sound,/<h2>Bass A <small>CHICAGO<\/small><\/h2>/);console.log('CORRECTED_SELECTED_BASS_VOICE',JSON.stringify({selectedPart:'Bass A Chicago',shownCards:cardCount,expectedBassACards:20,WaveLabels:waveCount}));

assert.equal(failures,0);

// Actual-app event-shim action result, not DOM/browser proof.
$('part').value='chicago';$('part').onchange();views.find(e=>e.dataset.view==='roll').onclick();
// Lane is absolute (value follows the finger), shared lane.mjs mapping.
const L=await import(new URL('lane.mjs',base));const vAt=y=>L.velocityFromLane(L.laneP(y,0,100)),cAt=y=>L.chanceFromLane(L.laneP(y,0,100));
const bar=new E();bar.dataset.select='n1';bar.dataset.laneStep='0';const laneDown={button:0,pointerId:7,clientX:0,clientY:20,target:bar,preventDefault(){}};
$('velocity').handlers.pointerdown(laneDown);$('velocity').handlers.pointermove({...laneDown,clientY:12});$('velocity').handlers.pointerup(laneDown);
assert.match($('inspector').innerHTML,new RegExp('data-field="velocity"[^>]*value="'+vAt(12)+'"'));$('undo').onclick();assert.match($('inspector').innerHTML,/data-field="velocity"[^>]*value="93"/);
$('velocity').handlers.pointerdown(laneDown);$('velocity').handlers.pointermove({...laneDown,clientY:2});$('velocity').handlers.pointercancel(laneDown);assert.match($('inspector').innerHTML,/data-field="velocity"[^>]*value="93"/);console.log('PASS actual-app aligned velocity 93→'+vAt(12)+', Undo93, cancel93');
views.find(e=>e.dataset.view==='mix').onclick();const surface=new E();surface.dataset.param='current-state-and-reference/mix-master.svg|1:4:0:2';const paramDown={button:0,pointerId:8,clientX:0,clientY:50,target:surface,preventDefault(){}};
$('other-view').handlers.pointerdown(paramDown);$('other-view').handlers.pointermove({...paramDown,clientX:14});$('other-view').handlers.pointerup({...paramDown,clientX:14});assert.equal($('parameter-value').value,53);$('undo').onclick();assert.equal($('parameter-value').value,41);
$('other-view').handlers.pointerdown(paramDown);$('other-view').handlers.pointermove({...paramDown,clientY:30});$('other-view').handlers.pointercancel(paramDown);assert.equal($('parameter-value').value,41);console.log('PASS actual-app Drive raw41→53, Undo41, cancel41');

const clickView=(id,dataset={})=>{$('other-view').handlers.click({target:Object.assign(new E(id),{dataset})});};
const changeSong=(key,value)=>{$('other-view').handlers.change({target:{dataset:{songPick:key},value}});};
views.find(e=>e.dataset.view==='patterns').onclick();
clickView('',{launchPart:'0',pattern:'31'});
clickView('patterns-song');
clickView('song-add');
assert.match($('other-view').innerHTML,/<option value="31" selected>P32<\/option>/);
assert.equal(($('other-view').innerHTML.match(/<option value="0" selected>P1<\/option>/g)||[]).length,4);
assert.match($('other-view').innerHTML,/<option value="1" selected>1<\/option>/);
assert.doesNotMatch($('other-view').innerHTML,/class="song-cell"/);
changeSong('1','4');
changeSong('repeats','8');
clickView('song-save');
assert.match($('other-view').innerHTML,/class="song-cell"[^>]*>P32<\/td>/);
assert.match($('other-view').innerHTML,/class="song-cell"[^>]*>P5<\/td>/);
assert.match($('other-view').innerHTML,/class="song-rep">8<\/td>/);
clickView('',{songEdit:'0'});changeSong('0','5');clickView('song-save');
assert.match($('other-view').innerHTML,/class="song-cell"[^>]*>P6<\/td>/);
clickView('song-add');clickView('song-save');clickView('',{songEdit:'1'});clickView('',{songMove:'-1'});
assert.match($('other-view').innerHTML,/<h3[^>]*>Edit row 1<\/h3>/);
clickView('song-remove');assert.doesNotMatch($('other-view').innerHTML,/class="song-n"[^>]*>[\s\S]*data-song-edit="1"/);
clickView('song-undo');assert.match($('other-view').innerHTML,/data-song-edit="1"/);
clickView('song-patterns');assert.match($('other-view').innerHTML,/data-clip-source="draft"/);
assert.match($('other-view').innerHTML,/data-pattern="31"[^>]*data-clip-state="selected"/);
console.log('PASS actual-app Patterns ↔ Song, composer defaults, edit, reorder, remove and local Undo');
views.find(e=>e.dataset.view==='mix').onclick();
clickView('',{mixPart:'breaks'});
assert.match($('other-view').innerHTML,/data-mix-part="breaks" aria-pressed="true"/);
assert.match($('other-view').innerHTML,/data-mix-edit-sound/);
clickView('',{mixEditSound:''});assert.match($('other-view').innerHTML,/<h2>BREAK<\/h2>/);
clickView('',{soundReturnMix:''});assert.match($('other-view').innerHTML,/data-mix-part="breaks" aria-pressed="true"/);
console.log('PASS actual-app distinct Mix selection and Sound edit with selected strip restored');
$('part').value='miami';$('part').onchange();views.find(e=>e.dataset.view==='locks').onclick();const mg=$('motion-grid'),me={button:0,pointerId:9,clientX:1,clientY:100,preventDefault(){}};mg.onpointerdown(me);for(let i=1;i<6;i++)mg.onpointermove({...me,clientX:i*6.25+1,clientY:100-i*15});mg.onpointerup({...me,clientX:5*6.25+1,clientY:25});assert.match(mg.innerHTML,/Step 6, 95/);$('undo').onclick();assert.doesNotMatch(mg.innerHTML,/Step 6, 95/);$('redo').onclick();assert.match(mg.innerHTML,/Step 6, 95/);console.log('PASS actual-app six motion points→Undo empty→Redo');
$('part').value='drum909';$('part').selectedOptions=[{textContent:'909'}];views.find(e=>e.dataset.view==='drums').onclick();const toggle=new E('drum-edit');$('other-view').handlers.click({target:toggle});const hit=new E();hit.dataset={drumNote:'36',drumStart:'0',drumTrack:'drum909'};$('other-view').handlers.click({target:hit});assert.doesNotMatch($('other-view').innerHTML,/KICK step 1 velocity/);$('undo').onclick();assert.match($('other-view').innerHTML,/KICK step 1 velocity 88/);console.log('PASS actual-app explicit drum toggle→Undo');
$('part').value='chicago';$('part').selectedOptions=[{textContent:'Bass A Chicago'}];$('part').onchange();views.find(e=>e.dataset.view==='roll').onclick();$('inspector').handlers.change({target:{id:'chance-value',value:'1:2',dataset:{}}});assert.match($('inspector').innerHTML,/option selected>1:2/);$('undo').onclick();assert.doesNotMatch($('inspector').innerHTML,/option selected>1:2/);console.log('PASS actual-app exact conditional1:2→Undo unset');

// R9 regression: clear must remove a prior explicit condition, not silently ignore it.
$('inspector').handlers.change({target:{id:'chance-value',value:'1:2',dataset:{}}});
$('inspector').handlers.change({target:{id:'chance-value',value:'',dataset:{}}});
check('actual-app Not set removes a condition',()=>assert.doesNotMatch($('inspector').innerHTML,/option selected>1:2/));
$('undo').onclick();check('actual-app Undo clear restores condition',()=>assert.match($('inspector').innerHTML,/option selected>1:2/));
$('redo').onclick();check('actual-app Redo clear restores unset',()=>assert.doesNotMatch($('inspector').innerHTML,/option selected>1:2/));
// Conditional cycles use the lower travel range of the shared Chance lane.
$('lane-kind').value='chance';$('lane-kind').onchange();
$('inspector').handlers.change({target:{id:'chance-value',value:'1:2',dataset:{}}});
const laneHeight=()=>Number($('velocity').innerHTML.match(/data-select="n1"[^>]*--v:([0-9.]+)/)?.[1]);
const half=laneHeight();$('inspector').handlers.change({target:{id:'chance-value',value:'8:8',dataset:{}}});
check('conditional cycles occupy the lower Chance travel range',()=>{assert.equal(half,0.4);assert.equal(laneHeight(),0);});
check('conditional lane is correctly announced',()=>assert.match($('velocity').innerHTML,/aria-label="Step 1, note 1 of 1, chance 8:8"/));
// Explicit percentage supports direct aligned drag, with one Undo and safe cancel.
$('inspector').handlers.change({target:{id:'chance-value',value:'50%',dataset:{}}});
$('velocity').handlers.pointerdown({...laneDown,pointerId:70});$('velocity').handlers.pointermove({...laneDown,pointerId:70,clientY:30});$('velocity').handlers.pointerup({...laneDown,pointerId:70});
check('chance drag sets the percentage under the finger',()=>assert.match($('inspector').innerHTML,new RegExp('option selected>'+cAt(30)+'<')));
$('undo').onclick();check('chance drag is one undoable action',()=>assert.match($('inspector').innerHTML,/option selected>50%/));
$('velocity').handlers.pointerdown({...laneDown,pointerId:71});$('velocity').handlers.pointermove({...laneDown,pointerId:71,clientY:0});$('velocity').handlers.pointercancel({...laneDown,pointerId:71});
check('chance drag cancellation restores percentage',()=>assert.match($('inspector').innerHTML,/option selected>50%/));
assert.equal(failures,0);

// R10 group is changed as one pointer-owned action, not one selected note.
$('multi').onclick();
function rollPress(id,pointerId){const target=new E();target.dataset.note=id;const e={button:0,pointerId,clientX:0,clientY:0,target,preventDefault(){}};$('roll-scroll').handlers.pointerdown(e);$('roll-scroll').handlers.pointerup(e);}
rollPress('n1',81);rollPress('n5',82);modes.find(x=>x.dataset.mode==='move').onclick();
const groupTarget=new E();groupTarget.dataset.note='n1';const groupDown={button:0,pointerId:83,clientX:0,clientY:0,target:groupTarget,preventDefault(){}};
$('roll-scroll').handlers.pointerdown(groupDown);$('roll-scroll').handlers.pointermove({...groupDown,clientX:10});$('roll-scroll').handlers.pointerup(groupDown);
check('actual-app group pointer moves both onsets',()=>{assert.match($('roll-grid').innerHTML,/data-note="n1"[^>]*left:10px/);assert.ok(Math.abs(Number($('roll-grid').innerHTML.match(/data-note="n5"[^>]*left:([0-9.]+)px/)[1])-360)<1e-9);});
$('undo').onclick();check('actual-app group pointer is one Undo',()=>{assert.match($('roll-grid').innerHTML,/data-note="n1"[^>]*left:0px/);assert.match($('roll-grid').innerHTML,/data-note="n5"[^>]*left:350px/);});
$('part').value='drum909';$('part').selectedOptions=[{textContent:'909'}];$('part').onchange();$('part').value='chicago';$('part').selectedOptions=[{textContent:'Bass A Chicago'}];$('part').onchange();
check('part change clears hidden group membership',()=>assert.match($('roll-grid').innerHTML,/data-note="n5" aria-selected="false"/));
assert.equal(failures,0);

// Keyboard lane alternative operates the same source-domain value, not a new scale.
$('lane-kind').value='chance';$('lane-kind').onchange();$('inspector').handlers.change({target:{id:'chance-value',value:'50%',dataset:{}}});
const keyTarget=new E();keyTarget.dataset.select='n1';keyTarget.dataset.laneStep='0';document.activeElement=keyTarget;
$('velocity').handlers.keydown?.({key:'ArrowUp',target:keyTarget,preventDefault(){}});
check('lane keyboard increments explicit percentage by5',()=>assert.match($('inspector').innerHTML,/option selected>55%/));
check('lane keyboard repaint restores replacement-button focus',()=>{assert.equal(document.activeElement?.dataset.select,'n1');assert.notEqual(document.activeElement,keyTarget)});
$('velocity').handlers.keydown?.({key:'Enter',target:keyTarget,preventDefault(){}});
check('lane keyboard remains on the step instead of opening a selected-note panel',()=>assert.equal(document.activeElement?.dataset.select,'n1'));
assert.equal(failures,0);

views.find(e=>e.dataset.view==='mix').onclick();check('owner correction: Mix labels native controls without captured telemetry',()=>{assert.match($('other-view').innerHTML,/class="mixer"/);assert.match($('other-view').innerHTML,/data-param=/);assert.match($('other-view').innerHTML,/Master/);assert.doesNotMatch($('other-view').innerHTML,/CPU/)});
$('part').value='drum909';$('part').selectedOptions=[{textContent:'909'}];$('part').onchange();views.find(e=>e.dataset.view==='sound').onclick();check('all11 captured909voice contexts available',()=>assert.match($('other-view').innerHTML,/data-sound-voice="10" aria-pressed="false">RIDE<\/button>/));
$('other-view').handlers.click({target:{dataset:{},closest:s=>s==='[data-sound-voice]'?{dataset:{soundVoice:'10'}}:null}});check('choosing909RD changes whole captured source context',()=>assert.match($('other-view').innerHTML,/909-voice-10.svg/));
assert.equal(failures,0);

views.find(e=>e.dataset.view==='mix').onclick();const aliasSurface=new E();aliasSurface.dataset={param:'current-state-and-reference/mix-parts-live.svg|1:5:0:0',paramOccurrence:'5'};const aliasDown={button:0,pointerId:119,clientX:0,clientY:50,target:aliasSurface,preventDefault(){}};$('other-view').handlers.pointerdown(aliasDown);$('other-view').handlers.pointerup(aliasDown);check('same-target alias preserves actual touched occurrence name',()=>assert.match($('parameter-inspector').querySelector('span').textContent,/LEVEL/));assert.equal(failures,0);

views.find(e=>e.dataset.view==='mix').onclick();check('no connection caption text in views (state shown only by Connect)',()=>assert.equal(($('other-view').innerHTML.match(/class="source-caption"/g)||[]).length,0));assert.equal(failures,0);
