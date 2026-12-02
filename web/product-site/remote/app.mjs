import{createLiveDrumPages,supportsDrumPages}from'./live-drum-pages.mjs';
import {chicagoControlBindings} from './runtime-sound-map.mjs';
import {createRuntimeSoundState} from './runtime-sound-state.mjs';
import {mixControlBindings} from './runtime-mix-map.mjs';
import {createRuntimeMixState} from './runtime-mix-state.mjs';
import {createLocalInstrument} from './local-instrument.mjs';
import {mountEnvelopeObservations} from './envelope-view.mjs';
import {emptyBreakSequence,mountBreakSequence} from './break-sequence.mjs';
import {createBreakSteps} from './dnr3-break-steps.mjs';
import{mixAliases,mixRead,mixChange,normalizeMixEdits}from'./mix-aliases.mjs';
import{renderMixWorkspace}from'./mix-workspace.mjs';
import{stepGroups,StepLaneGesture,renderStepSliders}from'./step-lane.mjs';
import{DRUM_VOICES,renderFunkyBeatsDrums,renderFunkyBeatsLauncher,renderTypedFunkyBeatsParameter,renderTypedFunkyBeatsMixer}from'./funkybeats-view.mjs';
import{mixerDisplay}from'./mixer-format.mjs';
import{continuousMixGroup}from'./dnr3-mix.mjs';
import{waveDisplay}from'./wave-display.mjs';
import{verticalGrid}from'./grid.mjs';import{createPlayhead,tempoFrom,STEPS_PER_BAR,STEPS_PER_BEAT}from'./playhead.mjs';
import{WorkspaceDraftFile,workspaceDraftChanges}from'./draft-file.mjs';
import{readDraftSource,V1_DRAFT_SOURCES}from'./draft-identity.mjs';
import{FIRMWARE_ENGINES_SHA256,PRESET_BANKS_SHA256}from'./bass-engines.mjs';
import{FIRMWARE_LABELS_SHA256}from'./firmware-labels.mjs';
import{bindDraftFiles}from'./draft-ui.mjs';
import{SourceSounds}from'./sound.mjs';
import{WorkspaceTimeline}from'./timeline.mjs';
import{sourceFrame}from'./frame.mjs';
import{MotionDraft}from'./motion.mjs';
import{renderLiveMotion,bindLiveMotion,motionWaveOptions}from'./dnr3-motion.mjs';
import{createLiveClips}from'./dnr3-clips.mjs';
import{createChicagoView}from'./dnr3-chicago.mjs';
import{createPartSoundControls}from'./dnr3-sound-controls.mjs';
import{renderSynthEditor}from'./dnr3-synth-editor.mjs';
import{createSynthView}from'./dnr3-typed-synth.mjs';
import{SequenceDraft,chanceDomain,chanceFromDrag,Arrangement,ARRANGEMENT_ROW_LIMIT}from'./sequence.mjs';
import{ParameterGesture}from'./parameter.mjs';
import{PARTS,DESTINATIONS,LaunchSelection,bindRollPointers,liveRollAdmit}from'./workspace.mjs';
import{groupsFromCatalog}from'./model.mjs';import{RollDraft,RollGesture,pointAt}from'./roll.mjs';
import{STEP_LANES,envelopeCurve,formatPan,formatParameterValue,glyphFor,isPanLabel,panCell}from'./glyphs.mjs';
import{mountLiveGlyphs,setGlyphValue}from'./glyph-live.mjs';import{setGlyphContext,renderSvg as glyphSvg}from'./glyph-render.mjs';import{firmwareName,firmwareValue,firmwarePages,firmwareKey,firmwareParam}from'./firmware-labels.mjs';import{pictogramSvg,cssVars as fwCssVars,playIconSvg,stopIconSvg,recIconSvg,playColour,firedWindowMs}from'./fw-glyphs.mjs';
import{CAP,NOTIFY_KIND}from'./dnr3.mjs';
import{TRACKS,trackOf,launchColors,currentPatterns,VOICE_NAMES,unitText,soundRows,refLabel,card as fwCard,stateCard,sectionsHtml,helpHtml,moveFocus,roleGlyph,firmwareGlyph}from'./daw-ui.mjs';import{publicName}from'./bass-engines.mjs';import{startingBreakName,STARTING_BREAK_NAMES}from'../starting-break-names.mjs';
import{mountBassRoll}from'./dnr3-bass-roll.mjs';
import{mountDnr3Link,paramEdit,prefFromId,bassParamPref}from'./dnr3-link.mjs';import{mountTempoControl}from'./tempo-control.mjs';import{mountResetGesture,applyRangeReset}from'./reset-gesture.mjs';import{mountKeybedScroll}from'./keybed-scroll.mjs';import{laneDefault}from'./lane.mjs';import{padOn,padOff}from'./midi-out.mjs';import{renderDrumNav,renderDrumParams,drumOptions,optionDefaults,formatOption,PAGE_STEPS}from'./drum-options.mjs';import{engineOptions,presetSelect,firmwareOnlyBank,firmwareSoundControls,FIRMWARE_ENGINES,bankValues,presetBanksFor,presetFirmwareIndex}from'./bass-engines.mjs';
import{LANE_KINDS,LANE_WORDS,PITCH_RANGE,nextLane,chanceFromLane,panFromLane,velocityFromLane,pitchOffsetFromLane,laneFraction,laneText,laneP,RAIL_OFFSET,CHANCE_SPLIT}from'./lane.mjs';
const $=id=>document.getElementById(id),esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const draftSources=await Promise.all(V1_DRAFT_SOURCES.map(readDraftSource));
const [trace,catalog,components,soundSource]=draftSources.map(source=>source.data);
const sourceIdentity={
 ...Object.fromEntries(V1_DRAFT_SOURCES.map((name,index)=>[name,draftSources[index].sha256])),
 'firmware-labels':FIRMWARE_LABELS_SHA256,'firmware-engines':FIRMWARE_ENGINES_SHA256,'preset-banks':PRESET_BANKS_SHA256,
};
// Names and value text as the instrument's screen shows them (firmware-labels.json).
for(const screen of components.screens)for(const c of screen.controls){const n=firmwareName(c.identity),v=firmwareValue(c.identity,Number(c.context.raw));if(n)c.context.name=n;if(v!==null)c.context.display=v;}
function fwIdentity(id){const t=String(id).split('|').pop().split(':');return t.length===5?t.slice(0,4).join(':'):id;}
// DIST is a mode. The firmware tables spell it two ways (drum909.c "Diode", drum808.c "DIODE"); the Remote shows
// one spelling, upper case like every other mode readout (SAT, BFZ, PDIST, TOM, SQR, OFF).
const modeCase=(label,text)=>String(label).toUpperCase()==='DIST'?String(text).toUpperCase():text;
function fwText(id,label,value){if(String(id).startsWith('fwd/'))return modeCase(label,unitText(firmwareValue(String(id).slice(4),value)??String(value)));const m=/^source-sound\/([^/]+)\//.exec(String(id));return modeCase(label,unitText(firmwareValue(fwIdentity(id),value,m?.[1])??formatParameterValue(label,value)));}
// Firmware rows with no Remote catalog entry yet: edited as a local Draft only (ids start fwd/, never sent).
const fwDraft=new Map();const draftSet=(id,v)=>(String(id).startsWith('fwd/')?fwDraft:parameterDraft).set(id,v);
const sourceSounds=new SourceSounds(soundSource,catalog);
const partSound=createPartSoundControls(()=>{if(view==='sound'&&!partSound.busy()&&!parameterGesture.current)other();});
const defaultSoundBanks=['CHICAGO','MIAMI'],soundBanks=[...defaultSoundBanks];
let nativeEnvelopeBinding=null,localInstrumentPhase='stopped',nativeMixMode=false,nativeProviderFactory=null,nativeMixGeneration=0,nativeSoundMode=false,nativeSoundFactory=null,nativeSoundGeneration=0,nativeSoundRetry=null;
export function attachEnvelopeObserver(port,pin){
 const old=nativeEnvelopeBinding;
 const targets=()=>{
  if(!['sound','drums'].includes(view))return [];
  const part=$('part').value;
  if(part==='drum909')return [['909',drumVoice,'amp']];
  const slot=part==='chicago'?0:part==='miami'?1:-1;if(slot<0)return [];
  const bank=view==='sound'&&nativeSoundMode?nativeSounds[slot].snapshot().engine:soundBanks[slot];return bank==='JUNO'?[['JUNO',slot,'amp-filter']]:bank==='CHICAGO'?[['CHICAGO',slot,'amp'],['CHICAGO',slot,'filter']]:[];
 };
 const next=mountEnvelopeObservations(port,pin,{host:()=>$('native-envelopes'),targets});
 old?.close();nativeEnvelopeBinding=next;next.render();
 return next;
}
const timeline=new WorkspaceTimeline();const motion=new MotionDraft();let drumVoice=0,drumEdit=false;let motionSelected=0;const arrangement=new Arrangement();const launch=new LaunchSelection();const model=new SequenceDraft({trace}),groups=groupsFromCatalog(catalog);let multi=false;let focusSelection=false;let selected=null,mode='auto',view='roll',synthSequenceOpen=false,disposed=false,width=1400,row=44,fitted=false;const grid=$('roll-grid'),scroll=$('roll-scroll'),names=['C','C♯','D','D♯','E','F','F♯','G','G♯','A','A♯','B'];
let playheadState=null;function paintPlayhead(state){playheadState=state;fwAnimate(state);const head=grid.querySelector('.roll-playhead');if(head){if(state){head.style.transform=`translateX(${Math.max(0,state.position*width/STEPS_PER_BAR-1)}px)`;head.dataset.step=String(state.step+1);head.classList.toggle('on-beat',state.step%STEPS_PER_BEAT===0);head.setAttribute('aria-label',`Playhead at beat ${state.beat+1}, step ${state.step+1}`);}else{head.style.transform='';delete head.dataset.step;head.classList.remove('on-beat');head.setAttribute('aria-label','Playhead at start');}}document.querySelectorAll('#beat-ruler [data-beat]').forEach(e=>e.classList.toggle('current',Boolean(state)&&Number(e.dataset.beat)===state.beat+1));}const playhead=createPlayhead({bpm:()=>tempoFrom($('tempo')?.textContent),paint:paintPlayhead});
const moreActions=$('more-actions'),moreToggle=$('more-actions-toggle');
function fitMoreActions(){
 if(!moreActions||!globalThis.innerWidth)return;
 const {bottom,right}=moreActions.getBoundingClientRect();
 moreActions.style.setProperty('--more-top',bottom+8+'px');
 moreActions.style.setProperty('--more-right',innerWidth-right+'px');
}
function closeMoreActions(restore=true){
 if(!moreActions?.open)return;
 const restoreFocus=restore&&moreActions.contains(document.activeElement);
 moreActions.open=false;
 if(restoreFocus)moreToggle.focus({preventScroll:true});
}
moreToggle?.addEventListener('click',fitMoreActions);
moreActions?.addEventListener('toggle',()=>{if(moreActions.open)fitMoreActions();});
window.addEventListener('resize',fitMoreActions);
document.addEventListener('keydown',e=>{
 if(e.key==='Escape'&&moreActions?.open&&!e.target.closest?.('dialog[open]')){
  e.preventDefault();
  closeMoreActions();
  moreToggle.focus({preventScroll:true});
 }
});
const breakSequence = emptyBreakSequence();
const breakSteps = createBreakSteps(()=>remoteLink?.breakClient(),()=>breakEditor?.paint());
const breakEditor = $('break-sequence') && mountBreakSequence($('break-sequence'), breakSequence, next => {
 const before = structuredClone(breakSequence);
 if (JSON.stringify(before) === JSON.stringify(next)) return;
 const apply = value => { Object.assign(breakSequence, value); breakEditor.paint(); };
 apply(next); timeline.record({label:'BREAK sequence',undo:()=>apply(before),redo:()=>apply(next)}); status();
},{device:breakSteps,generator:()=>breakGeneratorHtml(),mountGlyphs:root=>mountLiveGlyphs(root),onHold:(name,down)=>status(down?'BREAK '+name+' held · Draft':undefined)});
let breakView = 'slices';
for(const button of document.querySelectorAll('[data-break-view]'))button.onclick = () => {
 closeMoreActions();
 breakView = button.dataset.breakView;
 syncBreakView();
 if (breakView === 'notes') {paintNotes(); fitPattern(); paintNotes();}
};
var liveBassRoll;
function syncBreakView() {
 const editingBreak = view === 'roll' && $('part').value === 'breaks';
 const active = editingBreak && breakView === 'slices';
 if ($('break-views')) $('break-views').hidden = !editingBreak;
 for (const button of document.querySelectorAll('[data-break-view]')) button.setAttribute('aria-pressed',String(button.dataset.breakView === breakView));
 $('roll-view').hidden = view !== 'roll' || active || synthSequenceOpen;
 const modes=$('mode-tools');if(modes)modes.hidden=view!=='roll'||synthSequenceOpen;
 liveBassRoll?.sync();
 if (breakEditor) {
  $('break-sequence').hidden = !active;
  if (active) {breakSteps.start();void breakEditor.show();} else {breakSteps.stop();breakEditor.stop();}
 }
 syncHistory();
}
const name=n=>names[n%12]+(Math.floor(n/12)-1),notes=()=>liveRoll()?liveBassRoll.rollNotes(trace.endSample,$('part').value):model.notes.filter(n=>n.track===$('part').value),current=()=>notes().find(n=>n.id===selected),point=e=>{const r=grid.getBoundingClientRect();return pointAt(e.clientX-r.left,e.clientY-r.top,{width,row,endSample:model.endSample});};
function connectionLabel(){return remoteLink?.connected()?'Live':'Draft';}
function editorHistory(){
 if(!remoteLink?.connected())return 'draft';
 if(view==='mix'&&nativeMixMode)return 'mix';
 if(view==='sound'){
  if(nativeSoundMode)return 'emulator';
  if(soundSlot()<0)return activeParameter&&partSound.value(activeParameter)===undefined?'draft':'part-sound';
  if(confirmedChicago?.phase==='ready'||confirmedChicago?.phase==='loading')return 'chicago';
 }
 if(view==='roll'&&synthSequenceOpen)return 'device';
 if(view==='roll'&&$('part').value==='breaks'&&breakView==='slices'&&breakGeneratorParam(activeParameter))return 'draft';
 if((view==='roll'&&$('roll-view')?.dataset.bassRollSource==='firmware')||
    (view==='roll'&&$('part')?.value==='breaks'&&breakView==='slices'&&breakSteps.mode()==='firmware')||
    (view==='drums'&&supportsDrumPages(remoteLink.drumClient()))||
    (view==='patterns'&&clipView?.mode==='live')||view==='locks')return 'device';
 return 'draft';
}
function syncEditScope(){
 const el=$('edit-scope');if(!el)return;
 const history=editorHistory(),connected=remoteLink?.connected();
 const copy=!connected?(remoteLink?.noRemoteReply()?'Draft · MIDI found, but DnBOX didn’t answer Remote':'Draft · Connect via USB or Bluetooth MIDI to edit your DnBOX'):
  history==='draft'?'Draft · Changes stay in this project':
  history==='part-sound'?'Sound · Check each control for Live or Draft ownership':
  history==='device'?'DnBOX · Undo unavailable in this editor':
  history==='emulator'?'Emulator · Edits don’t change your DnBOX':
  'DnBOX · Undo applies to confirmed edits in this editor';
 if(el.textContent!==copy)el.textContent=copy;
}
function syncHistory(){
 const h=editorHistory(),native=h==='part-sound'?{canUndo:partSound.canUndo()}:h==='chicago'?confirmedChicago:h==='mix'||h==='emulator'?nativeEditState():null;
 for(const id of ['undo','motion-undo'])if($(id))$(id).disabled=h==='draft'?!timeline.canUndo:!native?.canUndo;
 for(const id of ['redo','motion-redo'])if($(id))$(id).disabled=h!=='draft'||!timeline.canRedo;
 if($('song-undo'))$('song-undo').disabled=timeline.past.at(-1)?.label!=='Song';
 syncEditScope();
}
function status(message){$('status').className=message?'status-message':'sr-only';const chicago=view==='sound'&&remoteLink?.connected()&&confirmedChicago?.phase==='ready';const native=chicago||nativeEditing();const ns=chicago?confirmedChicago:native?nativeEditState():null;const source=view==='mix'||chicago?'Firmware':'Emulator';$('status').textContent=message??(native?(ns?.phase==='ready'?(view==='mix'?'Mix':'Sound')+' · '+source:ns?.phase==='busy'?'Updating '+source.toLowerCase():source+' controls unavailable'):null)??connectionLabel();syncHistory();}
function select(id,{preserve=false,replace=false}={}){selected=id;focusSelection=true;if(preserve)return;if(multi&&!replace){const ids=new Set(model.selection);if(ids.has(id))ids.delete(id);else ids.add(id);model.selectIds([...ids]);}else model.selectIds([id]);}
function laneKind(){return LANE_KINDS.includes($('lane-kind').value)?$('lane-kind').value:'velocity';}
function laneSpan(){const h=$('velocity')?.clientHeight;return h>=24?h:72;}
function laneBar(n){const span=laneSpan(),kind=laneKind();if(kind==='chance')return n.chance?.endsWith('%')?Math.max(8,Number(n.chance.slice(0,-1))/100*span):Math.min(24,span);if(kind==='pitch')return Math.max(8,n.note/127*span);return Math.max(8,n.velocity/127*span);}
function laneSpoken(n){const kind=laneKind();if(kind==='pan')return `${name(n.note)}, pan ${laneText('pan',n)}`;if(kind==='chance')return `${name(n.note)}, ${n.chance?(n.chance.endsWith('%')?'chance ':'condition ')+n.chance:'chance not set'}`;if(kind==='pitch')return `${name(n.note)}, pitch ${n.note}`;return `${name(n.note)}, velocity ${n.velocity}`;}
function laneFigure(n){if(n.id!==selected)return '';const kind=laneKind();if(kind==='chance')return n.chance??'—';if(kind==='pitch')return name(n.note);return n.velocity;}
function syncLaneLabel(){const kind=laneKind(),btn=$('lane-param');if(!btn)return;const word=btn.querySelector?.('.lane-word');if(word)word.textContent=LANE_WORDS[kind];else btn.textContent=LANE_WORDS[kind];const n=current(),out=btn.querySelector?.('output');if(out)out.textContent=n?laneText(kind,n,laneBase(n)):'';const dots=btn.querySelector?.('.lane-dots');if(dots)dots.textContent=LANE_WORDS[nextLane(kind)];btn.setAttribute('aria-label',LANE_WORDS[kind]+(n?' '+laneText(kind,n,laneBase(n)):''));if($('velocity')?.setAttribute)$('velocity').setAttribute('aria-label',LANE_WORDS[kind]);}
const laneBases=new Map();function laneBase(n){return laneBases.get(n.id)??n.note;}
function minRow(){const w=globalThis.innerWidth??1024,h=globalThis.innerHeight??640;if(h<=500&&w>h)return 16;if(w<=600&&h>w)return 28;return 20;}
function applyRow(){const h=scroll?.clientHeight||0;const ns=notes();const span=24/* One row height for Bass A and Bass B: two octaves fill the roll whatever the notes are. */;if(h<80&&scroll&&$('roll-view')?.hidden)return;/* Hidden roll: keep the row and scroll, so coming back shows the same rows. */const next=h>=80?Math.max(minRow(),Math.min(40,Math.floor(h/span))):24;if(next!==row&&scroll){const ratio=row?scroll.scrollTop/row:0;row=next;scroll.scrollTop=ratio*row;}else row=next;document.documentElement?.style.setProperty('--row',row+'px');}
function fitPattern(){const ns=notes();if(!ns.length||(scroll?.clientHeight||0)<80)return;applyRow();const lo=Math.min(...ns.map(n=>n.note)),hi=Math.max(...ns.map(n=>n.note));grid.style.height=(128*row)+'px';const top=(127-hi)*row,bottom=(127-lo+1)*row,view=scroll.clientHeight,band=bottom-top;scroll.scrollTop=Math.max(0,band<=view?top-(view-band)/2:top-row);revealSelectedNote(current()??ns[0]);alignRows();const start=Math.min(...ns.map(n=>n.start)),end=Math.max(...ns.map(n=>n.end)),basis=rollBasis(),frac=Math.max(.2,(end-start)/trace.endSample);const zoom=Math.min(4,Math.max(1,Math.round((0.92/frac)*4)/4));if($('zoom')){$('zoom').value=String(zoom);width=Math.round(basis*zoom);if($('zoom-step'))$('zoom-step').textContent='Zoom '+Math.round(zoom*100)+'%';}}
function onsetX(n){return n.start/trace.endSample*width;}
function laneHtml(ns,span=width,perNote=false){return `<div class="lane-track" style="width:${typeof span==='number'?span+'px':span}">${renderStepSliders(stepGroups(ns,trace.endSample),{kind:laneKind(),base:laneBase,selected,perNote:perNote&&['velocity','chance'].includes(laneKind())})}</div>`;}
function drumLaneNotes(){const kit=$('part').value==='drum808'?'808':'909';return model.notes.filter(n=>n.track==='drum'+kit&&n.note===DRUM_VOICES[kit][drumVoice][1]);}
function drumGridHtml(kit,st,len){const off=st.page*PAGE_STEPS;if(st.page===0)return renderFunkyBeatsDrums({kit,notes:model.notes,endSample:trace.endSample,accents:accentsFor(kit).slice(0,PAGE_STEPS),length:len,selected:drumVoice}).replace(/<\/div>$/,drumLaneHtml()+'</div>');return renderFunkyBeatsDrums({kit,notes:[],endSample:trace.endSample,accents:accentsFor(kit).slice(off,off+PAGE_STEPS),offset:off,hits:st.extra.map(r=>r.slice(off,off+PAGE_STEPS)),length:len,selected:drumVoice});}
function drumsWithLane(kit){const st=drumSeq(kit),len=drumValues(kit).R_DLEN+1,nav=renderDrumNav({page:st.page,params:st.params,length:len});return nav+(st.params?renderDrumParams({kit,values:drumValues(kit)}):'')+drumGridHtml(kit,st,len);}
// pass14 #5/#6: the drum lane box is the roll's box: lane name, the lane's value (one value when every hit of the voice
// agrees, MIXED when they differ, -- with no hits) and the lane it switches to.
function drumLaneValue(){const kind=laneKind(),ns=drumLaneNotes(),t=new Set(ns.map(n=>laneText(kind,n,laneBase(n))));return t.size===1?[...t][0]:t.size?'MIXED':'--';}
function drumLaneHtml(){return `<div class="lane drum-step-lane"><button data-lane-cycle aria-label="${LANE_WORDS[laneKind()]} ${esc(drumLaneValue())}, switch to ${LANE_WORDS[nextLane(laneKind())]}"><span class="lane-word">${LANE_WORDS[laneKind()]}</span><output class="lane-value">${esc(drumLaneValue())}</output><i class="lane-dots" aria-hidden="true">${LANE_WORDS[nextLane(laneKind())]}</i></button><div id="drum-lane">${laneHtml(drumLaneNotes(),'100%')}</div></div>`;}
function paintRuler(){const r=$('beat-ruler');if(!r)return;const steps=16;r.innerHTML=`<div class="ruler-track" style="width:${width}px;transform:translateX(${-(scroll?.scrollLeft||0)}px)">${Array.from({length:steps/4},(_,i)=>`<span class="${i?'ruler-beat':'ruler-bar'}" data-beat="${i+1}" style="left:${i*4*width/steps}px">${i?'<i class="ruler-word">Beat </i>'+(i+1):'Bar 1'}</span>`).join('')}</div>`;paintPlayhead(playheadState);}
function paintNotes(){if(disposed)return;if(!fitted){fitted=true;fitPattern();}applyRow();const focusId=document.activeElement?.closest?.("[data-note]")?.dataset.note,laneFocus=document.activeElement?.closest?.("[data-select]")?.dataset.select;const ns=notes();if(liveRoll())selected=liveBassRoll.selectedId();else if(!ns.some(n=>n.id===selected))selected=ns[0]?.id??null;grid.style.width=width+'px';grid.style.height=(128*row)+'px';grid.style.setProperty("--step",`${width/16}px`);grid.style.setProperty("--vertical-grid",verticalGrid(width));paintRuler();const noteH=row<20?row-4:Math.max(14,row-8);const pitchNames=Array.from({length:128},(_,n)=>`<span class="pitch" data-key-note="${n}" style="top:${(127-n)*row}px;height:${row}px;line-height:${row}px">${name(n)}</span>`).join('');const rail=$('pitch-rail');if(rail){rail.innerHTML=`<div class="pitch-names" style="height:${128*row}px">${pitchNames}</div>`;rail.scrollTop=scroll.scrollTop;}const black=Array.from({length:128},(_,k)=>[1,3,6,8,10].includes(k%12)?`<i class="black-key" style="top:${(127-k)*row}px;height:${row-1}px"></i>`:'').join('');grid.innerHTML='<i class="roll-playhead" aria-label="Playhead at start"></i>'+(rail?'':pitchNames)+black+rollMarks()+ns.map(n=>`<button class="note ${n.pulse?'pulse':''}${(n.pulse||(n.end-n.start)/trace.endSample*width-2<16)?' narrow':''}${n.pulse&&n.start===trace.endSample?' at-end':''}" data-note="${n.id}" aria-selected="${model.selection.has(n.id)||n.id===selected}" aria-label="${name(n.note)}, velocity ${n.velocity}, ${n.start} to ${n.end} samples" style="left:${n.pulse&&n.start===trace.endSample?width-6:onsetX(n)}px;top:${(127-n.note)*row+2}px;height:${noteH}px;width:${Math.max(6,(n.end-n.start)/trace.endSample*width-2)}px" tabindex="${n.id===selected?0:-1}"><span class="note-name" style="max-width:${Math.max(28,width-n.start/trace.endSample*width)}px">${name(n.note)}</span><span class="resize-edge resize-start" data-edge="start" aria-hidden="true"></span><span class="resize-edge" data-edge="end" aria-hidden="true"></span></button>`).join('');$('velocity').innerHTML=laneHtml(ns,width,true);syncLaneLabel();$('velocity').scrollLeft=scroll.scrollLeft;inspect();status();if(focusSelection||focusId)grid.querySelector(`[data-note="${focusSelection?selected:focusId}"]`)?.focus({preventScroll:true});if(laneFocus)$('velocity').querySelector(`[data-select="${laneFocus}"]`)?.focus({preventScroll:true});focusSelection=false;paintSoundPanel();}
// LIST 17 Draft: the insert point (click on empty) and the selected time span (drag on empty) are shown on the roll.
function rollMarks(){if(liveRoll())return '';const x=v=>Math.round(v/trace.endSample*width);const sp=gesture.span;if(sp)return `<i class="roll-span" aria-hidden="true" style="left:${x(sp.start)}px;width:${Math.max(2,x(sp.end)-x(sp.start))}px"></i>`;const at=gesture.insert;return at?`<i class="roll-insert" aria-hidden="true" style="left:${x(at.sample)}px"></i>`:'';}
function inspect(){const n=current();const inspector=$('inspector');if(inspector)inspector.innerHTML=n?`<h2>${name(n.note)} <small>· local draft</small></h2>`+[['Pitch','note',n.note,0,127,1],['Velocity','velocity',n.velocity,1,127,1],['Start (samples)','start',n.start,0,trace.endSample,1],['End (samples)','end',n.end,n.start+(n.pulse?0:1),trace.endSample,1]].map(([label,field,v,min,max,step])=>`<label>${label}<input data-field="${field}" aria-label="${label}" type="number" min="${min}" max="${max}" step="${step}" value="${v}"></label>`).join('')+`<p>${n.pulse?'Pulse':'Move or change length.'}</p>${['chicago','miami','drum909','drum808'].includes(n.track)?`<label>Chance<select id="chance-value"><option value="">Not set</option>${chanceDomain.map(v=>`<option ${n.chance===v?'selected':''}>${v}</option>`).join('')}</select></label>`:''}`:'<h2>Select a note</h2><p>Draw a note.</p>';if($('context-controls')){const part=$('part').value,voice=part==='chicago'?'BASS A':part==='miami'?'BASS B':part==='drum909'?'BD':'BD',bank=part==='chicago'?soundBanks[0]:part==='miami'?soundBanks[1]:'';const g=groups.filter(g=>g.voice===voice&&(!bank||g.bank===bank));$('context-controls').innerHTML='<strong>'+esc($('part').selectedOptions[0].textContent)+'</strong>'+g.flatMap(g=>g.controls).slice(0,20).map(c=>'<span class="context-param">'+esc(c.label)+' <output>—</output></span>').join('');}}
const gesture=new RollGesture(model,{track:()=>$('part').value,select,changed:paintNotes});
// LIST 17: Draw toggle. Off (default): click selects / sets the insert point, drag on empty selects a span, double-click adds or deletes. On: click/drag on empty adds, click a note deletes.
// LIST 17 Live: the same roll edits the firmware pattern, one note per step. A click goes to the live roll
// (Rest: place that pitch at that step; Note/Tie: select it). Nothing else on the roll writes live.
function liveRoll(){return !!liveBassRoll?.active?.();}
const rollBinding=bindRollPointers(scroll,{admit:liveRollAdmit({active:liveRoll,tapRoll:(col,note)=>liveBassRoll.tapRoll(col,note),point,endSample:()=>trace.endSample,otherwise:()=>{if(!laneCaptures.size)return true;cancelStepLane();return false;}}),gesture,mode:()=> 'auto',point,paint:paintNotes,
 getScale:()=>Number($('zoom').value),setScale:scale=>{$('zoom').value=String(scale);width=Math.round(rollBasis()*scale);paintNotes();},
 remove:id=>{model.selectIds([id]);model.deleteSelected();selected=null;}});
function focusNote(id){
 if(id){
  select(id,{replace:true});
  paintNotes();
  grid.querySelector(`[data-note="${id}"]`)?.scrollIntoView?.({block:'nearest',inline:'nearest'});
 }else{
  selected=null;
  paintNotes();
  scroll.focus({preventScroll:true});
 }
}
scroll.addEventListener('keydown',e=>{
 if(e.key==='Escape'){rollBinding.cancel();return;}
 if(liveRoll())return;
 const hit=e.target.closest('[data-note]');
 if(['PageUp','PageDown','Delete','Backspace'].includes(e.key)){
  const ordered=notes().sort((a,b)=>a.start-b.start);
  const index=ordered.findIndex(n=>n.id===hit?.dataset.note);
  if(e.key==='PageUp'||e.key==='PageDown'){
   if(e.altKey||e.ctrlKey||e.metaKey)return;
   e.preventDefault();
   const target=index<0?ordered[e.key==='PageUp'?ordered.length-1:0]:ordered[index+(e.key==='PageUp'?-1:1)];
   if(target)focusNote(target.id);
   return;
  }
  if(index<0)return;
  e.preventDefault();
  rollBinding.cancel();
  model.selectIds([ordered[index].id]);
  model.deleteSelected();
  focusNote((ordered[index+1]??ordered[index-1])?.id);
  return;
 }
 if(!hit)return;
 selected=hit.dataset.note;
 applyRollArrow(e.key,e.shiftKey,()=>e.preventDefault());
});
function applyRollArrow(key,shift,preventDefault=()=>{}){
 const n=current();if(!n||liveRoll())return;
 let patch;
 // Arrows move the selection (Shift + Up/Down = octave); Shift + Left/Right shortens / extends by one grid step.
 if(key==='ArrowUp'||key==='ArrowDown')patch={note:n.note+(key==='ArrowUp'?1:-1)*(shift?12:1)};
 if(key==='ArrowLeft'||key==='ArrowRight'){
  const d=Math.round(trace.endSample/16)*(key==='ArrowLeft'?-1:1);
  patch=shift?(n.pulse?null:{end:Math.max(n.start+Math.round(trace.endSample/16),Math.min(trace.endSample,n.end+d))}):{start:n.start+d,end:n.end+d};
 }
 if(patch){
  preventDefault();
  if(model.selection.size>1&&(patch.start!==undefined||patch.note!==undefined)){
   try{model.moveSelected((patch.start??n.start)-n.start,(patch.note??n.note)-n.note);paintNotes();}
   catch{status('Keep the whole selection within range.');}
  }else edit(patch);
  grid.querySelector(`[data-note="${selected}"]`)?.focus();
 }
}
const rollActions=$('roll-actions-dialog');
if(rollActions){
 const opener=$('roll-actions');
 const stepField=$('roll-add-step'), pitchField=$('roll-add-pitch');
 const laneEditor=$('roll-lane-editor'),lanePick=$('roll-lane-kind'),laneStep=$('roll-lane-step');
 const laneTargetLabel=$('roll-lane-target-label'),laneTarget=$('roll-lane-target');
 const laneValue=$('roll-lane-value'),applyLane=$('roll-lane-apply');
 const detents={
  velocity:Array.from({length:127},(_,i)=>i+1),
  chance:chanceDomain,
  pitch:Array.from({length:2*PITCH_RANGE+1},(_,i)=>i-PITCH_RANGE),
  pan:Array.from({length:101},(_,i)=>panFromLane(i/100)),
 };
 const laneGroups=()=>stepGroups(notes(),trace.endSample);
 const targetGroup=()=>{
  const group=laneGroups()[Number(laneStep.value)];
  if(!group||laneTargetLabel.hidden)return group;
  const target=group.notes.find(note=>note.id===laneTarget.value);
  return target?{step:group.step,notes:[target]}:group;
 };
 const checkLaneValue=()=>{applyLane.disabled=laneValue.disabled||laneValue.value==='';};
 function paintLaneValue(){
  const kind=lanePick.value,group=targetGroup(),targets=group?.notes??[];
  const readouts=new Set(targets.map(note=>laneText(kind,note,laneBase(note))));
  const label=readouts.size===1?[...readouts][0]:null;
  laneValue.innerHTML='<option value="">Choose value</option>'+(detents[kind]??[]).map(value=>{
   const text=kind==='pan'?formatPan(value):kind==='pitch'?(value>0?'+':'')+value+'st':String(value);
   return `<option value="${value}"${text===label?' selected':''}>${text}</option>`;
  }).join('');
  laneValue.disabled=!targets.length;
  checkLaneValue();
 }
 function paintLaneTargets(){
  const targets=laneGroups()[Number(laneStep.value)]?.notes??[];
  laneTargetLabel.hidden=targets.length<2||!['velocity','chance'].includes(lanePick.value);
  laneTarget.innerHTML='<option value="">All notes</option>'+targets.map(note=>
   `<option value="${esc(note.id)}">${name(note.note)}</option>`).join('');
  paintLaneValue();
 }
 lanePick.onchange=laneStep.onchange=paintLaneTargets;
 laneTarget.onchange=paintLaneValue;
 laneValue.onchange=checkLaneValue;
 applyLane.onclick=()=>{
  const kind=lanePick.value,group=targetGroup();
  if(liveRoll()||!group?.notes.length||applyLane.disabled)return;
  const value=kind==='chance'?laneValue.value:Number(laneValue.value);
  rollBinding.cancel();cancelStepLane();
  for(const note of group.notes)laneBases.set(note.id,laneBases.get(note.id)??note.note);
  $('lane-kind').value=kind;
  selected=group.notes[0].id;
  laneGesture.setValue(group,kind,value);
  rollActions.close();
 };
 stepField.innerHTML=Array.from({length:16},(_,i)=>`<option value="${i+1}">${i+1}</option>`).join('');
 pitchField.innerHTML=Array.from({length:128},(_,i)=>`<option value="${i}">${name(i)}</option>`).join('');
 opener.onclick=()=>{
  const live=liveRoll(), note=current();
  const cursor=(!live&&gesture.insert)||{sample:note?.start??0,note:note?.note??48};
  stepField.value=String(Math.min(16,gesture.stepOf(cursor.sample)+1));
  pitchField.value=String(cursor.note);
  laneEditor.hidden=live;
  if(!live){
   const kinds=LANE_KINDS.filter(kind=>kind!=='chance'||$('part').value!=='breaks');
   lanePick.innerHTML=kinds.map(kind=>`<option value="${kind}">${LANE_WORDS[kind]}</option>`).join('');
   lanePick.value=kinds.includes(laneKind())?laneKind():kinds[0];
   const groups=laneGroups(),at=groups.find(group=>group.notes.some(target=>target.id===note?.id));
   laneStep.innerHTML=groups.map(group=>`<option value="${group.step}"${group.notes.length?'':' disabled'}>${group.step+1}</option>`).join('');
   laneStep.value=String(at?.step??groups.find(group=>group.notes.length)?.step??'');
   paintLaneTargets();
  }
  rollActions.querySelectorAll('[data-note-action]:not([data-note-action="Add"])').forEach(button=>{
   button.disabled=live||!note||(button.hasAttribute('data-resize')&&!!note.pulse);
  });
  rollActions.showModal();
 };
 rollActions.addEventListener('click',event=>{
  const button=event.target.closest('button');
  if(!button||button.disabled)return;
  const {noteAction,rollZoom,rollPan}=button.dataset;
  if(!noteAction&&!rollZoom&&!rollPan)return;
  rollActions.close();
  if(rollZoom){
   const zoom=$('zoom');
   zoom.value=Math.max(1,Math.min(4,Number(zoom.value)+Number(rollZoom)));
   zoom.oninput();
  }
  if(rollPan==='earlier')scroll.scrollLeft-=scroll.clientWidth/2;
  if(rollPan==='later')scroll.scrollLeft+=scroll.clientWidth/2;
  if(rollPan==='higher')scroll.scrollTop-=row*4;
  if(rollPan==='lower')scroll.scrollTop+=row*4;
  if(noteAction==='Add'){
   const step=Number(stepField.value)-1, note=Number(pitchField.value);
   if(liveRoll()){
    const outcome=liveBassRoll.tapRoll(step,note);
    if(outcome==='select')status('Step already has a note or tie.');
    if(outcome==='busy')status('Bass roll is updating.');
    if(outcome==='none')status('Step is outside the pattern.');
   }else{
    const at={sample:Math.floor((step+.5)*trace.endSample/16),note};
    gesture.lastEmpty=null;
    gesture.addAt(at,at);
    focusNote(selected);
   }
  }else if(noteAction&&!liveRoll()){
   if(noteAction==='Delete'&&current()){
    model.selectIds([selected]);model.deleteSelected();focusNote(null);
   }else if(noteAction.startsWith('Arrow'))applyRollArrow(noteAction,button.hasAttribute('data-resize'));
  }
 });
}
function edit(patch){if(liveRoll())return;try{model.editNote(selected,patch);paintNotes();}catch{status('Keep pitch, velocity and timing within range.');inspect();}}
if($('inspector'))$('inspector').addEventListener('change',e=>{if(e.target.id==='chance-value'){edit({chance:e.target.value||null});return;}if(e.target.dataset.field)edit({[e.target.dataset.field]:Number(e.target.value)});});
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{rollBinding.cancel();mode=b.dataset.mode;document.querySelectorAll('[data-mode]').forEach(x=>x.setAttribute('aria-pressed',String(x===b)));};
function rollBasis(){const box=$('roll-scroll')?.clientWidth;return box>=80?box:1400;}
$('zoom').oninput=()=>{rollBinding.cancel();const ratio=scroll.scrollLeft/width;width=rollBasis()*Number($('zoom').value);paintNotes();scroll.scrollLeft=ratio*width;if($('zoom-step'))$('zoom-step').textContent='Zoom '+Math.round(Number($('zoom').value)*100)+'%';};
const mixGesturePreviews=new Map();function restoreMixPreview(id){const undo=mixGesturePreviews.get(id);if(undo){undo();mixGesturePreviews.delete(id);}}
const parameterDraft=new Map(),parameterIdentity=new Map(),mixAliasIndex=mixAliases(components,catalog);let mixMode='levels';const component=(screen)=>{const selected=components.screens.find(s=>s.path.endsWith('/'+screen));return selected?sourceFrame(selected):'';};
// The exact captured raw baseline is distinct from explicit preview/cancel Map entries.
const runtimeMixBindings=mixControlBindings(catalog,components,{livePan:true});
let mixDrag = null;
const nativeMix=createRuntimeMixState(runtimeMixBindings.groups,{onState:()=>{
 if(view==='mix'&&nativeMixMode&&!mixDrag)other();
}});
function previewMixDrag(spec){
 const key=runtimeMixKey(spec.id),group=runtimeMixBindings.groups.get(key);
 if(!continuousMixGroup(group))return false;
 if(!mixDrag){
  // Hold the existing DOM while firmware acknowledges values so the pointer stays captured.
  const drag=mixDrag={id:spec.id,edit:null,settled:null};
  const confirmed=nativeMix.snapshot().values.get(key);
  if(parameterGesture.current?.target.value!==confirmed){
   mixDrag=null;parameterGesture.cancel();status('Firmware Mix changed. Drag again.');
   return true;
  }
  try{drag.edit=nativeMix.drag(key);}
  catch{mixDrag=null;status('Firmware Mix edit unavailable');return true;}
  if(!drag.edit){mixDrag=null;return false;}
  syncHistory();
 }
 if(mixDrag.id!==spec.id||mixDrag.settled)return true;
 mixDrag.edit.update(spec.value);
 for(const control of $('other-view').querySelectorAll(`[data-runtime-key="${key}"]`)){
  const id=control.dataset.param,shown=unitText(mixerDisplay(id,spec.value)??fwText(id,spec.label,spec.value));
  const fraction=(spec.value-group.min)/(group.max-group.min);
  control.style.setProperty('--v',String(fraction));
  const output=control.querySelector('output');if(output)output.textContent=shown;
  for(const glyph of control.querySelectorAll('[data-glyph-fn]'))setGlyphValue(glyph,id===wearId?wearGlyph(spec.value):fraction);
  control.setAttribute('aria-label',(control.dataset.mixParamLabel??spec.label)+' '+shown+' · pending');
  control.dataset.pending='true';
 }
 return true;
}
function finishMixDrag(cancel){
 const drag=mixDrag;
 if(!drag||drag.settled)return drag?.settled;
 drag.settled=drag.edit.finish(cancel).catch(()=>false).then(confirmed=>{
  if(mixDrag!==drag)return;
  mixDrag=null;
  if(view==='mix'&&nativeMixMode){
   other();
   if(!confirmed)status('Firmware Mix edit not confirmed');
  }
 });
 return drag.settled;
}
const runtimeSoundBindings=chicagoControlBindings(sourceSounds.entries());
const soundSlot=()=>$('part').value==='chicago'?0:$('part').value==='miami'?1:-1;
const nativeSounds=[0,1].map(voice=>createRuntimeSoundState(runtimeSoundBindings.groups,{voice,onState:()=>{if(view==='sound'&&nativeSoundMode&&soundSlot()===voice)other();}}));
const nativeSound=()=>nativeSounds[soundSlot()];
const soundKey=id=>runtimeSoundBindings.byId.get(id)?.key;
const soundNativeId=id=>view==='sound'&&nativeSoundMode&&!!soundKey(id);
const nativeEditing=()=>view==='mix'&&nativeMixMode||view==='sound'&&nativeSoundMode;
const nativeEditState=()=>view==='mix'?nativeMix.snapshot():nativeSound()?.snapshot();
function retireNativeSound(){++nativeSoundGeneration;nativeSoundRetry=null;nativeSoundMode=false;for(const state of nativeSounds)state.close();}
function nativeSoundDisplay(id){const row=nativeSound()?.snapshot().displays.get(soundKey(id));return row?row.display+(row.unit?' '+row.unit:''):'—';}
function soundSourceBar(){
 return remoteLink?.connected()&&soundSlot()>=0&&!nativeSoundMode?'<p class="sound-owner">Draft</p>':'';
}
async function chooseSoundSource(source){cancelParameters();retireNativeSound();if(source==='draft'){other();return;}const endpoint=localInstrument.controlEndpoint(),voice=soundSlot();nativeSoundMode=true;const generation=nativeSoundGeneration;if(!endpoint||voice<0||typeof nativeSoundFactory!=='function'){other();return;}try{await nativeSounds[voice].connect(nativeSoundFactory({...endpoint,voice}));}catch{if(generation===nativeSoundGeneration&&view==='sound'&&nativeSoundMode)status('Emulator Sound unavailable');}}
function runSoundAction(operation){const generation=nativeSoundGeneration,state=nativeSound();nativeSoundRetry=null;const action=operation.kind==='undo'?state.undo():state.change(operation.key,operation.value);void action.catch(error=>{if(generation!==nativeSoundGeneration||view!=='sound'||!nativeSoundMode||nativeSound()!==state)return;if(error?.code==='busy'&&error.noWrite===true){nativeSoundRetry=operation;other();status('Emulator busy · Retry '+(operation.kind==='undo'?'Undo':'edit'));}else status('Emulator Sound unavailable');});}
function nativeSoundControls(){const state=nativeSound()?.snapshot();if(!state||!['ready','busy'].includes(state.phase))return '<p role="status">Emulator Sound unavailable</p>';const slot=soundSlot(),rows=sourceSounds.controls('CHICAGO',slot).filter(c=>soundKey(c.id));let section='';return '<h2>CHICAGO · '+(slot?'B':'A')+' · Emulator</h2>'+(nativeSoundRetry?'<button type="button" data-sound-retry>Retry '+(nativeSoundRetry.kind==='undo'?'Undo':'edit')+'</button>':'')+'<div class="source-sound-list">'+rows.map(c=>{const heading=c.sourceSection!==section?'<h3>'+esc(c.sourceSection)+'</h3>'+(envelopeRows(c)?envelopeGraph('CHICAGO',slot,rows.filter(envelopeRows)):''):'';section=c.sourceSection;const value=state.values.get(soundKey(c.id));return heading+renderTypedFunkyBeatsParameter({id:c.id,label:c.label,value,min:c.min,max:c.max,step:1,display:nativeSoundDisplay(c.id),enabled:state.phase==='ready',engine:'chicago'});}).join('')+'</div>';}
const runtimeMixKey=id=>runtimeMixBindings.byId.get(id)?.key;
function runtimeMixValue(id,fallback){return nativeMixMode&&view==='mix'&&runtimeMixKey(id)?nativeMix.snapshot().values.get(runtimeMixKey(id)):fallback;}
function mixSourceBar(){return '';}
async function chooseMixSource(source){
 const generation=++nativeMixGeneration;cancelParameters();
 if(source==='draft'){
  nativeMixMode=false;
  // A connected view change can restore the cancelled gesture before retiring its provider.
  if(remoteLink?.connected()&&mixDrag)await finishMixDrag(true);
  if(generation!==nativeMixGeneration)return;
  nativeMix.close();if(view==='mix')other();return;
 }
 nativeMixMode=true;
 if(mixDrag)await finishMixDrag(true);
 if(generation!==nativeMixGeneration)return;
 try{await nativeMix.connect(remoteLink.mixProvider(runtimeMixBindings.groups));}
 catch{if(generation===nativeMixGeneration&&view==='mix'&&nativeMixMode)status('Firmware Mix unavailable');}
}
function syncConnectionMix(){
 const connected=remoteLink?.connected()===true;
 if(connected&&view==='mix'&&!nativeMixMode)void chooseMixSource('firmware');
 else if((!connected||view!=='mix')&&nativeMixMode)void chooseMixSource('draft');
}
function nativeMixAction(action,message){const generation=nativeMixGeneration;void action.catch(()=>{if(generation===nativeMixGeneration&&view==='mix'&&nativeMixMode)status(message);});}
function markRuntimeMixControls(){if(view!=='mix'||!nativeMixMode)return;const state=nativeMix.snapshot();for(const input of $('other-view').querySelectorAll('[data-native-param],[data-param]')){const id=input.dataset.nativeParam??input.dataset.param,key=runtimeMixKey(id);if(key){input.dataset.runtimeKey=key;input.disabled=state.phase!=='ready';}}}
const parameterBaseline=new Map(components.screens.flatMap(screen=>screen.controls.map(c=>[screen.path+'|'+c.identity,{value:Number(c.context.raw),label:c.context.name}])));
for(const c of sourceSounds.entries())if(c.enabled)parameterBaseline.set(c.id,{value:c.raw,label:c.label,context:c.context});
// Native FX_DL_WEAR has a stored default of 64 in fxbus.c. This is a local draft of catalog ID 1551.
const wearControl = catalog.controls.find(d => d.id === 1551 && d.target === 4 && d.voice === 0 && d.parameter === 14 && d.kind === 'U32' && d.min === 0 && d.max === 127);
const wearId = 'catalog/1551';
if (wearControl) parameterBaseline.set(wearId, {value:64,label:'Wear',context:'Tape'});
const wearGlyph = value => (16 + value * 111 / 127) / 127;
const wearDisplay = value => Math.round(value * 100 / 127) + '%';
function wearPanel() {
 if (!wearControl) return '';
 const value = runtimeMixValue(wearId,parameterDraft.get(wearId) ?? 64);
 return '<section class="mix-panel"><h3>Tape</h3><div class="encoder-grid"><button type="button" class="parameter encoder" data-param="'+wearId+'" data-mix-param-label="Tape Wear" aria-label="Tape Wear '+wearDisplay(value)+'"><span class="glyph" data-glyph-fn="TAPE" data-glyph-engine="mixer" data-glyph-value="'+wearGlyph(value)+'"></span><output data-param-value="'+wearId+'">'+wearDisplay(value)+'</output><span>Wear</span></button></div></section>';
}
function captureDraftChanges(){
 return workspaceDraftChanges(draftCodec.capture(draftState,draftContext()),draftCodec);
}
function changeLines(){
 const noteText=n=>`${name(n.note)}, velocity ${n.velocity}, start ${n.start}, end ${n.end}, chance ${n.chance??'not set'}${n.pan===undefined?'':', pan '+formatPan(n.pan)}${n.pitchOffset===undefined?'':', pitch offset '+n.pitchOffset}${n.pulse?', pulse':''}`;
 const changes=captureDraftChanges();
 const trackRank=part=>TRACKS.findIndex(track=>track.index===part);
 changes.sort((a,b)=>a.type==='launch'&&b.type==='launch'?trackRank(a.part)-trackRank(b.part):0);
 return changes.map(change=>{
  const {type,before,value,step,slot,kit,spec}=change;
  switch(type){
   case 'note':return `Notes · ${(change.after??before).track}: ${before?noteText(before):'new'} → ${change.after?noteText(change.after):'deleted'}`;
   case 'noteOrder':return 'Notes · Order changed';
   case 'parameter':
   case 'firmwareParameter':{
    const identity=type==='firmwareParameter'?spec:parameterIdentity.get(change.id)??spec;
    const shown=v=>type==='firmwareParameter'?fwText(change.id,identity.label,v):isPanLabel(identity.label)?formatPan(v):v;
    const oldText=shown(spec.value),newText=shown(value);
    if(oldText===newText)return 'Parameter · '+identity.context+' · '+identity.label+': '+oldText+' (raw '+spec.value+') → '+newText+' (raw '+value+')';
    return `Parameter · ${identity.context?identity.context+' · ':''}${identity.label}: ${shown(spec.value)} → ${shown(value)}`;
   }
   case 'break':return `BREAK · ${value.rate} · ${value.slices.filter(Boolean).length} assigned slices · loops ${value.loops.map(id=>id??'NO LOOP').join(' / ')}`;
   case 'motion':return `Motion · MIAMI Wave · Step ${step+1}: unset → ${value} raw`;
   case 'launch':return `Launch · ${TRACKS.find(t=>t.index===change.part).label}: P${value+1}`;
   case 'bank':return `Sound bank · ${PARTS[slot+2]}: ${publicName(before)} → ${publicName(value)}`;
   case 'preset':return `Preset · ${PARTS[slot+2]}: ${change.name}`;
   case 'bassValue':{
    const shown=v=>firmwareValue(change.id,v,spec.engine)??v;
    return `Sound · ${PARTS[slot+2]} · ${spec.engine} · ${spec.name}: ${shown(spec.default)} → ${shown(value)}`;
   }
   case 'accent':return `Accent · ${kit} · Step ${step+1}`;
   case 'hit':return `Step ${step+1} · ${kit} ${VOICE_NAMES[kit][change.voice]}`;
   case 'drumOption':{
    const {option}=change,shown=v=>formatOption(option,v,kit==='808'?1:0);
    return `${kit??(option.scope==='pattern'?'All parts':'Global')} · ${option.label}: ${shown(option.default)} → ${shown(value)}`;
   }
   case 'tempo':return `Tempo · ${before} → ${value} BPM`;
   case 'song':return `Song row ${change.index+1}: ${TRACKS.map(t=>'P'+(value.patterns[t.index]+1)).join(' / ')} · ${value.repeats} repeat${value.repeats===1?'':'s'}`;
  }
 }).map(line=>line.replace(/\bJUNO\b/g,'SUPERJ6'));
}
// Commands call each existing model's own undo/redo, not an intermediate after snapshot.
const pushNotes=model.push.bind(model);model.push=before=>{const changed=pushNotes(before);if(changed)timeline.record({label:'Notes',undo:()=>model.undo(),redo:()=>model.redo()});return changed;};
const saveRows=arrangement.save.bind(arrangement);arrangement.save=next=>{if(JSON.stringify(next)===JSON.stringify(arrangement.rows))return;saveRows(next);timeline.record({label:'Song',undo:()=>arrangement.undo(),redo:()=>arrangement.redo()});};
const endMotion=motion.end.bind(motion),clearMotion=motion.clear.bind(motion),recordMotion=()=>timeline.record({label:'Motion',undo:()=>motion.undo(),redo:()=>motion.redo()});
motion.end=owner=>{const count=motion.history.length;endMotion(owner);if(motion.history.length>count)recordMotion();};
motion.clear=step=>{if(!Number.isInteger(step)||step<0||step>=16)throw Error('Invalid step');motion.cancel();if(motion.values[step]===null)return;clearMotion(step);recordMotion();};
function settlePartSound(cancel=false){
 void partSound.finish(cancel).then(confirmed=>{if(!confirmed&&view==='sound')status('Sound edit not confirmed');});
}
function recordParameter(c){
 const owner=c.revision?.partSound?c.revision:null;
 if(owner&&owner.client!==remoteLink?.drumClient())return;
 if(view==='sound'&&(owner?owner.live:partSound.value(c.id)!==undefined)){
  if(partSound.current(c.id)||partSound.preview(c.id,c.after,true))settlePartSound();
  return;
 }sendParameter(c);if(view==='sound'&&nativeSoundMode){const key=soundKey(c.id),state=nativeSound()?.snapshot();if(key&&state?.phase==='ready'&&c.after!==state.values.get(key))runSoundAction({kind:'change',key,value:c.after});return;}if(view==='mix'&&nativeMixMode&&runtimeMixKey(c.id)){if(nativeMix.snapshot().phase==='ready'&&c.after!==nativeMix.snapshot().values.get(runtimeMixKey(c.id)))nativeMixAction(nativeMix.change(runtimeMixKey(c.id),c.after),'Firmware Mix edit not confirmed');return;}restoreMixPreview(c.id);if(c.before===c.after)return;const group=mixAliasIndex.byId.get(c.id);if(group){const edit=mixChange(group,parameterDraft,c.after);edit.redo();timeline.record({label:c.label||'Mix',undo:edit.undo,redo:edit.redo});return;}const source=findSpec(c.id),identity={label:c.label||source.label,context:c.context||source.context};parameterIdentity.set(c.id,identity);draftSet(c.id,c.after);timeline.record({label:[identity.context,identity.label].filter(Boolean).join(' · '),undo:()=>draftSet(c.id,c.before),redo:()=>draftSet(c.id,c.after)});}
function performHistory(redo=false){
 if(view==='roll'&&liveRoll())return;
 const h=editorHistory();
 if(h==='device')return;
 if(h==='part-sound'){
  if(!redo)void partSound.undo().then(restored=>{if(!restored&&view==='sound')status('Sound Undo not confirmed');});
  return;
 }
 rollBinding.cancel();cancelParameters();
 if(view==='sound'&&remoteLink?.connected()&&confirmedChicago?.phase==='ready'){
  if(!redo&&confirmedChicago.canUndo)void chicagoView.undo();
  return;
 }
 if(h==='chicago')return;
 if(view==='sound'&&nativeSoundMode){
  if(!redo&&nativeSound()?.snapshot().canUndo)runSoundAction({kind:'undo'});
  return;
 }
 if(view==='mix'&&nativeMixMode){
  if(!redo&&nativeMix.snapshot().canUndo)nativeMixAction(nativeMix.undo(),'Firmware Mix Undo not confirmed');
  return;
 }
 const label=redo?timeline.redo():timeline.undo();
 const composerIndex=label==='Song'?songComposer?.index:undefined;
 if(composerIndex!==undefined)songComposer=null;
 paintNotes();
 if(view==='locks')motionPaint();
 else if(view!=='roll')other();
 if(view==='song'&&composerIndex!==undefined)focusSongRow(composerIndex===null?null:Math.min(composerIndex,arrangement.rows.length-1));
 const breakRoot=$('break-sequence');
 if(view==='roll'&&breakRoot&&!breakRoot.hidden){
  const focus=breakRoot.contains?.(document.activeElement)?editorFocus():null;
  breakEditor?.refreshGenerator();
  if(focus)breakRoot.querySelector(focus)?.focus({preventScroll:true});
 }
 if(['mix','sound','drums'].includes(view)&&activeParameter&&$('other-view').innerHTML.includes('data-param="'+esc(activeParameter)+'"')){
  const spec=findSpec(activeParameter);if(spec)showParameter(spec.id,spec.value);
 }
 status(label?`${redo?'Redo':'Undo'} ${label} · Draft`:undefined);
}
function cards(list){return'<div class="source-controls">'+list.map(c=>`<div class="parameter"><span>${esc(c.voiceLabel?c.voiceLabel+' · '+c.label:c.label)}</span><output aria-label="${esc(c.label)}, not connected">—</output></div>`).join('')+'</div>';}
function voiceSelector(kit){const voices=components.screens.filter(s=>s.successor?.recomposedDrum&&s.path.includes('/'+kit+'-voice-'));return'<label>Sound voice <select id="sound-voice">'+voices.map(s=>{const v=s.successor.sourceVoice;return'<option value="'+v.voice+'"'+(v.voice===drumVoice?' selected':'')+'>'+esc(v.nativeName)+'</option>';}).join('')+'</select></label>';}
const nativePreview=new Map(),soundInputIntent=new WeakMap();
function typedSourceDisplay(c,value){{const m=/^source-sound\/([^/]+)\//.exec(String(c.id)),fw=firmwareValue(fwIdentity(c.id),value,m?.[1]);if(fw!==null)return fw;}const mixed=mixerDisplay(c.id,value);if(mixed!==null)return mixed;if(c.id?.startsWith('source-sound/CHICAGO/')&&c.label.toUpperCase()==='WAVE'){const wave=waveDisplay('CHICAGO',value,c.max);if(wave)return wave;}if(value===c.raw)return c.display;return '—';}
function qualifiedNativeFormat(c){return !!c&&c.id?.startsWith('source-sound/CHICAGO/')&&c.label.toUpperCase()==='WAVE';}
function nativeInputValue(input){if(soundNativeId(input.dataset.nativeParam)){const spec=findSpec(input.dataset.nativeParam),value=Number(input.value);return spec&&Number.isSafeInteger(value)&&value>=spec.min&&value<=spec.max?{spec,value}:null;}const spec=findSpec(input.dataset.nativeParam,input.dataset.paramOccurrence),value=Number(input.value),source=sourceSounds.entries().find(c=>c.id===spec?.id);return (qualifiedNativeFormat(source)||mixerDisplay(spec?.id,value)!==null)&&spec&&Number.isFinite(value)&&value>=spec.min&&value<=spec.max&&Math.abs((value-spec.min)/spec.step-Math.round((value-spec.min)/spec.step))<1e-6?{spec,value}:null;}
function previewNativeInput(input,propagate=true){if(soundNativeId(input.dataset.nativeParam)){const valid=nativeInputValue(input);if(valid){soundInputIntent.set(input,valid.value);input.value=String(valid.spec.value);}return;}const valid=nativeInputValue(input);if(!valid)return;if(view==='mix'&&nativeMixMode&&runtimeMixKey(valid.spec.id)){nativePreview.set(input,valid.spec.value);return;}const {spec,value}=valid;nativePreview.set(input,spec.value);const row=sourceSounds.entries().find(c=>c.id===spec.id)??{id:spec.id,label:spec.label},display=typedSourceDisplay(row,value);input.setAttribute('aria-valuetext',display);const cell=input.closest?.('.funkybeats-typed-unit');const out=cell?.querySelector?.('[data-param-value]');if(out)out.textContent=display;for(const glyph of cell?.querySelectorAll?.('[data-glyph-fn]')??[])setGlyphValue(glyph,(value-spec.min)/(spec.max-spec.min||1));if(propagate)for(const alias of document.querySelectorAll('[data-native-param]'))if(alias!==input&&(alias.dataset.nativeParam===spec.id||mixAliasIndex.byId.get(spec.id)?.ids.includes(alias.dataset.nativeParam))){alias.value=String(value);previewNativeInput(alias,false);}}
function commitNativeInput(input){if(soundNativeId(input.dataset.nativeParam)){const spec=findSpec(input.dataset.nativeParam),value=soundInputIntent.get(input)??Number(input.value);soundInputIntent.delete(input);if(spec){input.value=String(spec.value);recordParameter({id:spec.id,after:value});}return;}const valid=nativeInputValue(input);if(!valid){cancelNativeInputs();return;}if(view==='mix'&&nativeMixMode&&runtimeMixKey(valid.spec.id)){nativePreview.clear();recordParameter({id:valid.spec.id,after:valid.value});return;}const {spec,value}=valid;recordParameter({id:spec.id,label:spec.label,before:spec.value,after:value});previewNativeInput(input);for(const key of nativePreview.keys())if(key.dataset.nativeParam===spec.id||mixAliasIndex.byId.get(spec.id)?.ids.includes(key.dataset.nativeParam))nativePreview.delete(key);status();}
const envelopeRows = row => row?.sourceSection === 'ENVELOPE';
const valueOfSound = row => soundNativeId(row.id)?nativeSound()?.snapshot().values.get(soundKey(row.id)):parameterDraft.get(row.id) ?? row.raw;
const envelopeValue = (row,value) => Math.round(100*(value-row.min)/(row.max-row.min))+'%';
function envelopeGraph(bank,slot,rows) {
 const svg = envelopeCurve(rows,bank.toLowerCase(),valueOfSound);
 return svg ? `<div class="envelope-row" data-envelope-bank="${bank}" data-envelope-slot="${slot}">${svg}</div>` : '';
}
function refreshEnvelope(row) {
 if (!envelopeRows(row)) return;
 for (const host of document.querySelectorAll('[data-envelope-bank]')) {
  const bank=host.dataset.envelopeBank, group=sourceSounds.controls(bank,Number(host.dataset.envelopeSlot)).filter(envelopeRows);
  if (group.some(c=>c.id===row.id)) host.innerHTML=envelopeCurve(group,bank.toLowerCase(),valueOfSound);
 }
}
function chicagoSoundSection(){
 if(!remoteLink?.connected()||soundSlot()<0)return null;
 if(confirmedChicago.phase==='unsupported'||confirmedChicago.phase==='unavailable')return null;
 if(confirmedChicago.phase!=='ready')return '<p role="status">'+esc(confirmedChicago.message??'Reading active Chicago sound…')+'</p>';
 const rows=sourceSounds.controls('CHICAGO',soundSlot()),confirmed=new Map(confirmedChicago.rows.map(row=>[row.id,row]));
 let section=null;
 return '<h2>Sound · CHICAGO · Live</h2><p>Use the instrument to change the active engine and preset.</p><div class="source-sound-list" data-sound-source="firmware">'+rows.map(info=>{
  const value=confirmed.get(info.id);if(!value)return '';
  const heading=info.sourceSection!==section, prefix=heading?(section===null?'':'</div>')+'<h3>'+esc(info.sourceSection)+'</h3><div class="encoder-grid">':'';
  if(heading)section=info.sourceSection;
  const title=firmwareName(fwIdentity(info.id),'CHICAGO')??info.label;const label=esc(info.context+' · '+title);
  const verifiedText=firmwareValue(fwIdentity(info.id),value.value,'CHICAGO');
  const shown=verifiedText??(info.label.toUpperCase()==='WAVE'?waveDisplay('CHICAGO',value.value,value.max)??value.value:
    info.sourceSection==='ENVELOPE'?envelopeValue(info,value.value):value.value);
  return prefix+'<label class="parameter"><span>'+esc(title)+'</span><span class="glyph" aria-hidden="true">'+
    glyphFor(info.label,'chicago',value.value/(value.max||1),{live:false})+'</span><output>'+esc(String(shown))+'</output>'+
    '<input type="range" min="'+value.min+'" max="'+value.max+'" value="'+value.value+'" data-live-chicago="'+value.parameter+
    '" aria-label="'+label+'" aria-valuetext="'+esc(String(shown))+'"'+(confirmedChicago.busy?' aria-disabled="true"':'')+'></label>';
 }).join('')+(section===null?'':'</div>')+'</div>';
}
function soundControls(part){{const slot0=part==='chicago'?0:part==='miami'?1:-1;if(slot0>=0&&firmwareOnlyBank(soundBanks[slot0]))return '<label class="fw-sound-pick">'+pictogramSvg('SOUND')+esc(firmwareName('41:0:0:0')??'ENGINE')+' <select id="sound-bank" aria-label="Engine">'+engineOptions(soundBanks[slot0])+'</select></label>'+presetSelect(slot0,soundBanks[slot0],bassPresets[slot0],bassPick[slot0])+firmwareSoundControls(soundBanks[slot0],bassValues(slot0),slot0);}
 const slot=part==='chicago'?0:part==='miami'?1:-1,bank=slot<0?'BREAK':soundBanks[slot],rows=sourceSounds.controls(bank,slot);
 const selector=slot<0?'':'<label class="fw-sound-pick">'+pictogramSvg('SOUND')+esc(firmwareName('41:0:0:0')??'ENGINE')+' <select id="sound-bank" aria-label="Engine">'+engineOptions(bank)+'</select></label>'+presetSelect(slot,bank,bassPresets[slot],bassPick[slot]);
 let section=null,section0=0;return selector+'<div class="source-sound-list'+(bank==='JUNO'?' juno-sections':'')+'" aria-label="'+esc(rows[0].context)+' source controls">'+rows.map(c=>{
  const heading=c.sourceSection&&section!==c.sourceSection?'<h3>'+esc(c.sourceSection)+'</h3>':'';section=c.sourceSection;const label=esc(c.label),display=esc(c.display),id=esc(c.id),value=parameterDraft.has(c.id)?parameterDraft.get(c.id):c.raw;
  const open=heading?(section0++?'</div>':'')+heading+(envelopeRows(c)?'<div class="encoder-grid envelope-controls">':'<div class="encoder-grid">'):(section0?'':(section0++,'<div class="encoder-grid">'));
  if(envelopeRows(c) && c.enabled) {
   const graph=heading?envelopeGraph(bank,slot,rows.filter(envelopeRows)):'';
   return open+graph+`<button type="button" class="parameter envelope-stage" data-param="${id}"><span>${label}</span><output data-param-value="${id}">${envelopeValue(c,value)}</output></button>`;
  }
  return open+(c.enabled?(qualifiedNativeFormat(c)?renderTypedFunkyBeatsParameter({id:c.id,label:c.label,value,min:c.min,max:c.max,step:c.step,display:typedSourceDisplay(c,value),enabled:qualifiedNativeFormat(c),engine:bank.toLowerCase()}):'<button type="button" class="parameter encoder" data-param="'+id+'" aria-label="'+esc(c.context+' · '+c.label+', '+c.display+'')+'"><span class="glyph" data-glyph-fn="'+esc(c.label)+'" data-glyph-engine="'+esc(bank.toLowerCase())+'" data-glyph-domain="normalized" data-glyph-value="'+((value-c.min)/(c.max-c.min||1))+'">'+glyphFor(c.label,bank.toLowerCase(),(value-c.min)/(c.max-c.min||1),{live:false})+'</span><output data-param-value="'+id+'">'+esc(value===c.raw?c.display:fwText(c.id,c.label,value))+'</output><span>'+label+'</span></button>'):'<div class="encoder unavailable" aria-disabled="true" title="'+esc(c.reason||'')+'" aria-label="'+esc(label+', '+display+(c.reason?', '+c.reason:''))+'"><span>'+label+'</span><output>'+display+'</output></div>');
 }).join('')+(section0?'</div>':'')+'</div>';
}
function mixerSource(file,identity,label){const screen=components.screens.find(s=>s.path.endsWith('/'+file));if(!screen)return null;const occurrence=screen.controls.findIndex(c=>c.identity===identity);if(occurrence<0)return null;const id=screen.path+'|'+identity,s=findSpec(id,String(occurrence));return s?{...s,id,label:label??s.label,display:mixerDisplay(id,s.value),occurrence}:null;}
function typedMixer(){const labels=['909','808','BASS A','BASS B','BREAK'],rows=labels.map((label,i)=>mixerSource('mix-parts-live.svg','1:5:'+i+':0',label));if(rows.some(c=>!c||c.display===null))return '';return renderTypedFunkyBeatsMixer({channels:rows});}
function mixPan(voice){
 const id='native-mix-pan|1:5:'+voice+':3';
 const spec=findSpec(id);
 return spec?{...spec,display:mixerDisplay(id,spec.value)}:null;
}
function typedMixSends(mode){const labels=['909','808','BASS A','BASS B','BREAK'],colors=['#ff9628','#ff4840','#82f05a','#46cdff','#d678ff'];return '<div class="mix-strip-grid">'+labels.map((label,i)=>{const params=mode==='pan'?[3]:[1,2];return '<section class="mix-send-strip" style="--part-color:'+colors[i]+'"><button type="button" class="mix-part-route" data-mix-part="'+['drum909','drum808','chicago','miami','breaks'][i]+'" aria-label="Open '+label+' sound controls">'+label+'<small>Sound</small></button>'+params.map(p=>{const c=mixerSource(p===3?'mix-parts-live.svg':'fx-reverb-direct.svg','1:5:'+i+':'+p,p===3?'PAN':p===1?'REV':'DLY')||(p===3?mixPan(i):null);return c?renderTypedFunkyBeatsParameter({...c,engine:'mixer'}):'<div class="mix-unread" aria-label="'+label+' pan not read">—</div>';}).join('')+'</section>';}).join('')+'</div>';}
function mixControlPanel(file,title){const screen=components.screens.find(s=>s.path.endsWith('/'+file));if(!screen)return '';const rows=screen.controls.filter(c=>!file.startsWith('fx-')||c.identity.split(':')[1]!=='5');return '<section class="mix-panel"><h3>'+esc(title)+'</h3><div class="encoder-grid">'+rows.map(c=>{const id=screen.path+'|'+c.identity,value=runtimeMixValue(id,parameterDraft.has(id)?parameterDraft.get(id):Number(c.context.raw)),spec=findSpec(id),display=value===Number(c.context.raw)?c.context.display:fwText(id,c.context.name,value),name=title+' '+c.context.name;return '<button type="button" class="parameter encoder" data-param="'+esc(id)+'" data-mix-param-label="'+esc(name)+'" aria-label="'+esc(name+' '+display)+'"><span class="glyph"'+(spec?' data-glyph-fn="'+esc(c.context.name)+'" data-glyph-engine="mixer" data-glyph-value="'+((value-spec.min)/(spec.max-spec.min||1))+'"':'')+'>'+glyphFor(c.context.name,'mixer',spec?(value-spec.min)/(spec.max-spec.min||1):0,{live:false})+'</span><output data-param-value="'+esc(id)+'">'+esc(display)+'</output><span>'+esc(c.context.name)+'</span></button>';}).join('')+'</div></section>';}
function editorFocus(){
 const active=document.activeElement,d=active?.dataset;
 if(!d)return null;
 if(d.param!==undefined){
  const escape=value=>String(value).replace(/[\\"]/g,'\\$&');
  return `[data-param="${escape(d.param)}"]`+(d.paramOccurrence!==undefined?`[data-param-occurrence="${escape(d.paramOccurrence)}"]`:'');
 }
 if(d.patternBank!==undefined)return `[data-pattern-bank="${d.patternBank}"]`;
 if(d.patternMode!==undefined)return `[data-pattern-mode="${d.patternMode}"]`;
 if(d.launchPart!==undefined)return `[data-launch-part="${d.launchPart}"][data-pattern="${d.pattern}"]`;
 if(d.songEdit!==undefined)return `[data-song-edit="${d.songEdit}"]`;
 if(d.songPick!==undefined)return `[data-song-pick="${d.songPick}"]`;
 if(d.songMove!==undefined)return `[data-song-move="${d.songMove}"]`;
 if(d.mixPart!==undefined)return `[data-mix-part="${d.mixPart}"]`;
 if(d.mixEditSound!==undefined)return '[data-mix-edit-sound]';
 if(d.soundReturnMix!==undefined)return '[data-sound-return-mix]';
 if(d.voiceSteps!==undefined)return '[data-voice-steps]';
 if(d.drumParams!==undefined)return '[data-drum-params]';
 if(d.drumPage!==undefined)return `[data-drum-page="${d.drumPage}"]`;
 if(d.selectVoice!==undefined)return `[data-select-voice="${d.selectVoice}"]`;
 if(d.soundVoice!==undefined)return `[data-sound-voice="${d.soundVoice}"]`;
 if(d.drumVelocity!==undefined)return `[data-drum-velocity="${d.drumVelocity}"]`;
 if(d.firmwareStep!==undefined)return `[data-firmware-track="${d.firmwareTrack}"][data-firmware-step="${d.firmwareStep}"]`;
 if(d.drumStep!==undefined)return `[data-drum-track="${d.drumTrack}"][data-drum-note="${d.drumNote}"][data-drum-step="${d.drumStep}"]`;
 if(d.laneStep!==undefined)return `[data-lane-step="${d.laneStep}"]`;
 if(d.laneCycle!==undefined)return '[data-lane-cycle]';
 if(['sound-bank','sound-preset-bank','sound-preset','sound-voice','return-draft-roll','patterns-song','pattern-recheck','song-patterns','song-add','song-save','song-cancel','song-remove','song-undo'].includes(active.id))return '#'+active.id;
 return null;
}
// ---- DAW pages (approved map 2026-12-01): numbered firmware rows, one mixer, session clips. ----
let soundSection=0,soundJump=null,draftArpPart=null;
const kitOf=part=>part==='drum909'?'909':part==='drum808'?'808':null;
/* Some firmware rows read one fixed percentage at every raw step (e.g. Synth One OSC BALANCE 50 %): the glyph shows that value, not the raw step. */
function flatPct(id){if(!String(id).startsWith('fwd/'))return null;const vals=firmwareParam(String(id).slice(4))?.values;if(!vals?.length||new Set(vals).size!==1)return null;const m=/^(\d+(?:\.\d+)?)\s*%$/.exec(String(vals[0]).trim());return m?Math.min(1,Number(m[1])/100):null;}
function fwdCard(ref,{engine,glyphEngine='chicago',part,sel,title='',kick=false,drum=false,precision=false}={}){
 const id='fwd/'+ref,q=findSpec(id);if(!q)return '';
 const label=refLabel(ref,engine,{part,sel})??q.label;parameterIdentity.set(id,{label,context:title||'Draft'});
 const text=fwText(id,label,q.value);
 return fwCard({id,label,glyph:cardGlyph(label,{kick,ref,drum,engine:glyphEngine}),engine:glyphEngine,frac:flatPct(id)??q.value/(q.max||1),text,draftOnly:partSound.value(id)===undefined,title,scope:partSoundScope(id),attrs:partSoundAttr(id)+' data-mix-param-label="'+esc((title?title+' ':'')+label)+'"'+(precision?' aria-haspopup="dialog"':'')});
}
// Firmware ui_drum_voice.inc: KICK (voice 0, both kits) draws ATTACK as the beater (baseline + click bar), not the ramp.
// A drum 2..4-way switch (TYPE TOM/CONGA, RIM/CLAVE, CLAP/MARACAS) draws one pip per position (ui_drum_voice.inc).
function drumPips(ref){const p=firmwareParam(String(ref).split('@')[0]);const n=(p?.max??9)+1;return p&&n>=2&&n<=4&&new Set(p.values??[]).size===n&&(p.values??[]).some(v=>/[A-Z]/i.test(v))?'PIPS'+n:null;}
// Master FILTER (DJF pot) and PUMP draw the firmware perform-slot glyphs (ui.c filter_glyph / perform_glyph MST_PUMP).
const masterGlyph=ref=>{const r=String(ref).split('@')[0];if(r==='1:6:0:13'){setGlyphContext({masterReso:findSpec('fwd/1:6:0:10')?.value??0});return 'DJF';}return r==='1:6:0:6'?'MSTPUMP':null;};
const cardGlyph=(label,{kick=false,ref='',drum=false,engine=''}={})=>masterGlyph(ref)||(kick&&label==='ATTACK'?'BEATER':kick&&label==='DEPTH'?'PDEPTH':(drum&&drumPips(ref))||firmwareGlyph(label,{engine,ref:String(ref).split('@')[0]?ref:''})||roleGlyph(label));
function catalogCard(screen,ref,{label,glyphEngine,title='',kick=false,drum=false}){
 const occurrence=screen?.controls.findIndex(c=>c.identity===ref)??-1;if(occurrence<0)return null;
 const id=screen.path+'|'+ref,q=findSpec(id,String(occurrence));if(!q)return null;
 const name=label??q.label;
 return fwCard({id,occurrence,label:name,glyph:cardGlyph(name,{kick,ref,drum,engine:glyphEngine}),engine:glyphEngine,frac:(q.value-q.min)/(q.max-q.min||1),text:modeCase(name,mixerDisplay(id,q.value)??fwText(id,name,q.value)),title,scope:partSoundScope(id),attrs:partSoundAttr(id)+' data-mix-param-label="'+esc((title?title+' ':'')+name)+'"'});
}
function sourceCard(c,{label,glyphEngine,title=''}){
 const confirmed=view==='sound'?partSound.value(c.id):undefined;
 const value=confirmed??(parameterDraft.has(c.id)?parameterDraft.get(c.id):c.raw),name=label??c.label;
 if(!c.enabled)return stateCard(name,/INVALID|^—$|^$/.test(String(c.display))?'NOT AVAILABLE':unitText(c.display));
 const text=envelopeRows(c)?envelopeValue(c,value):qualifiedNativeFormat(c)?typedSourceDisplay(c,value):value===c.raw&&c.display?c.display:fwText(c.id,c.label,value);
 return fwCard({id:c.id,label:name,glyph:firmwareGlyph(name,{engine:glyphEngine,ref:fwIdentity(c.id)??''})||roleGlyph(name),engine:glyphEngine,frac:(value-c.min)/(c.max-c.min||1),text:unitText(text),title,scope:partSoundScope(c.id),attrs:partSoundAttr(c.id)+' data-mix-param-label="'+esc((title?title+' ':'')+name)+'"'});
}
// fw-ux ui.c loop_identity_glyph: one box per loop slot (the Draft's starting breaks), the chosen slot lit.
function loopGlyph(id){const ids=Object.keys(STARTING_BREAK_NAMES);return glyphSvg('LOOPID:'+ids.length+','+ids.indexOf(id??''),0,'breaks');}
// BREAK Sequence generator (fw-ux ui.c V_SEQ breaks: GROOVE, RETRIG, then MORE = PHRASE, A LENGTH, B LENGTH).
// SEQUENCE's RATE is the Rate row above. These are the Draft's own firmware controls (fwd/10:0:0:n), Draft only.
let breakGenSection=0;
const breakGeneratorParam=id=>id?.startsWith('fwd/10:0:0:');
function breakGeneratorHtml(){
 setGlyphContext({brkPhrase:Number(findSpec('fwd/10:0:0:8')?.value??0)});
 const rows=soundRows('SEQ',4).filter(r=>r.title!=='SEQUENCE').map((r,i)=>({...r,n:i+1,cards:r.refs.map(ref=>fwdCard(ref,{glyphEngine:'breaks',title:'BREAK',precision:true})).filter(Boolean)}));
 breakGenSection=Math.max(0,Math.min(rows.length-1,breakGenSection));
 return '<div class="daw-sound break-gen" role="group" aria-label="Draft generator" style="--part:'+(trackOf('breaks')?.color??'#c77dff')+'"><p class="break-generator-owner">Draft generator</p>'+sectionsHtml(rows,breakGenSection)+'</div>';
}
// FILL's pips light only while PHRASE is on: a PHRASE edit repaints FILL.
function syncBreakFill(id,value){if(id!=='fwd/10:0:0:8')return;setGlyphContext({brkPhrase:Number(value)});for(const b of document.querySelectorAll('[data-param="fwd/10:0:0:3"]'))for(const g of b.querySelectorAll('[data-glyph-fn]')){const a=g.glyphAnimator;if(a)a.draw?.(a.value);}}
function dawSoundHtml(part){
 if(soundSlot()<0){
  const kit=kitOf(part);
  const rows=soundRows('PART',trackOf(part).index,{sel:kit?drumVoice:0});
  partSound.sync(remoteLink?.drumClient(),part,rows.flatMap(row=>row.refs));
 }
 const t=trackOf(part),kit=kitOf(part),slot=soundSlot();let head='',sections=[];
 if(kit){
  const names=VOICE_NAMES[kit],screen=components.screens.find(x=>x.path.endsWith('/'+kit+'-voice-'+String(drumVoice).padStart(2,'0')+'.svg')),title=kit+' '+names[drumVoice];
  head='<div class="sound-head"><h2>'+esc(title)+'</h2><div class="voice-chips" role="group" aria-label="'+kit+' voices">'+names.map((n,i)=>'<button type="button" data-sound-voice="'+i+'" aria-pressed="'+(i===drumVoice)+'">'+esc(n)+'</button>').join('')+'</div></div>';
  sections=soundRows('PART',t.index,{sel:drumVoice}).map(r=>({...r,cards:r.refs.map(ref=>catalogCard(screen,ref,{label:refLabel(ref,null,{part:t.index,sel:drumVoice}),glyphEngine:'drum'+kit,title,kick:drumVoice===0,drum:true})??fwdCard(ref,{glyphEngine:'drum'+kit,part:t.index,sel:drumVoice,title,kick:drumVoice===0,drum:true}))}));
 }else if(slot>=0){
  const bank=soundBanks[slot],engine=publicName(bank),rows=firmwareOnlyBank(bank)?[]:sourceSounds.controls(bank,slot),glyphEngine=bank.toLowerCase(),title=t.label+' '+engine;
  const back=draftArpPart===part?'<button id="return-draft-roll" type="button" aria-controls="roll-view">Roll</button>':'';
  head='<div class="sound-head"><h2>'+esc(t.label)+' <small>'+esc(engine)+'</small></h2>'+back+'<label class="fw-sound-pick">'+esc(firmwareName('41:0:0:0')??'ENGINE')+' <select id="sound-bank" aria-label="Engine">'+engineOptions(bank)+'</select></label>'+presetSelect(slot,bank,bassPresets[slot],bassPick[slot])+'</div>';
  const pages=[...soundRows('PART',t.index,{engine}),...soundRows('SEQ',t.index,{engine}).filter(r=>/^ARP/.test(r.title))];
  sections=pages.map((r,i)=>({...r,n:i+1,cards:r.refs.map(ref=>{const id=ref.split('@')[0],c=rows.find(c=>fwIdentity(c.id)===id);return c?sourceCard(c,{label:refLabel(ref,engine),glyphEngine,title}):fwdCard(ref,{engine,glyphEngine,title});})}));
 }else{
  const rows=sourceSounds.controls('BREAK',-1);head='<div class="sound-head"><h2>BREAK</h2></div>';
  sections=soundRows('PART',4).map(r=>({...r,cards:r.refs.map(ref=>{
   const k=Number(ref.split(':')[0]);
   if(k===12){const which=Number(ref.split(':')[1]),id=breakSequence.loops?.[which];return stateCard(refLabel(ref)??('LOOP '+'AB'[which]),id?startingBreakName(id,'MISSING'):'NO LOOP',id?'loop-card':'loop-card empty',id?loopGlyph(id):'');}
   const c=rows.find(c=>fwIdentity(c.id)===ref);return c?sourceCard(c,{label:refLabel(ref),glyphEngine:'breaks',title:'BREAK'}):fwdCard(ref,{glyphEngine:'breaks',title:'BREAK'});})}));
 }
 if(soundJump){const j=sections.findIndex(x=>x.title.startsWith(soundJump));if(j>=0)soundSection=j;soundJump=null;}
 soundSection=Math.max(0,Math.min(sections.length-1,soundSection));
 const clean=sections.map(x=>({...x,cards:x.cards.filter(Boolean)}));
 const layout=kit?(clean.length===3&&clean[0].cards.length===1&&clean[1].cards.length===1&&clean[2].cards.length===2?'drum-rimshot':'drum'):slot<0?'break':'';
 return '<div class="daw-sound"'+(layout?' data-sound-layout="'+layout+'"':'')+' style="--part:'+(t?.color??'#82f05a')+'">'+head+sectionsHtml(clean,soundSection)+'</div>';
}
let mixReturnPart=null;
function dawMixHtml(){
 const rev=components.screens.find(x=>x.path.endsWith('/fx-reverb-direct.svg')),del=components.screens.find(x=>x.path.endsWith('/fx-delay-direct.svg')),master=components.screens.find(x=>x.path.endsWith('/mix-master.svg'));
 const strips=TRACKS.map(t=>{const i=t.index,title=t.label;
  const level=mixerSource('mix-parts-live.svg','1:5:'+i+':0','LEVEL'),pan=mixerSource('mix-parts-live.svg','1:5:'+i+':3','PAN')??(nativeMixMode?mixPan(i):null);
  const one=(c,label)=>c?fwCard({id:c.id,occurrence:c.occurrence,label,glyph:label,engine:'mixer',frac:(c.value-c.min)/(c.max-c.min||1),text:unitText(c.display??fwText(c.id,label,c.value)),title,cls:label==='LEVEL'?'fader':'',attrs:' data-mix-param-label="'+esc(title+' '+label)+'"'}):null;
  const cells=[one(level,'LEVEL')??fwdCard('1:5:'+i+':0',{glyphEngine:'mixer',title}),one(pan,'PAN')??fwdCard('1:5:'+i+':3',{glyphEngine:'mixer',title}),one(mixerSource('fx-reverb-direct.svg','1:5:'+i+':1','REV'),'REV')??fwdCard('1:5:'+i+':1',{glyphEngine:'mixer',title}),one(mixerSource('fx-reverb-direct.svg','1:5:'+i+':2','DLY'),'DLY')??fwdCard('1:5:'+i+':2',{glyphEngine:'mixer',title})];
  return '<section class="mix-strip" style="--part:'+t.color+'" aria-label="'+esc(title)+'"><button type="button" class="mix-name" data-mix-part="'+t.part+'" aria-pressed="'+($('part').value===t.part)+'">'+esc(title)+'</button>'+cells.join('')+'</section>';}).join('');
 const mx=soundRows('MIX',0,{sel:0}),fx=soundRows('FX',0);
 const masterRefs=mx.filter(r=>r.title==='MASTER'||r.title==='MORE').flatMap(r=>r.refs);
 const cardFor=(screen,ref,title)=>{if(ref==='27:0:0:0'&&wearControl){const v=findSpec(wearId).value;return fwCard({id:wearId,label:'TAPE',glyph:'TAPE',engine:'mixer',frac:wearGlyph(v),text:wearDisplay(v),title,attrs:' data-mix-param-label="Tape Wear"'});}return catalogCard(screen,ref,{label:refLabel(ref),glyphEngine:'mixer',title})??fwdCard(ref,{glyphEngine:'mixer',title});};
 const reverbRefs=fx.find(r=>r.title==='REVERB')?.refs??[],delayRefs=[...(fx.find(r=>r.title==='DELAY')?.refs??[]),...(fx.find(r=>r.title==='MORE')?.refs??[])];
 const sec=(n,title,cards,cls='')=>'<section class="fw-section mix-fx '+cls+'" data-fw-section="'+(n-1)+'"><h3><b>'+n+'</b>'+title+'</h3><div class="fw-cards">'+cards.join('')+'</div></section>';
 return '<div class="daw-mix">'+'<div class="mixer" role="group" aria-label="Mixer">'+strips+'<section class="mix-strip master" aria-label="Master"><span class="mix-name">MASTER</span>'+'<div class="master-cards">'+masterRefs.map(r=>cardFor(master,r,'MASTER')).join('')+'</div></section></div>'+
  '<div class="mix-side">'+sec(1,'REVERB',reverbRefs.map(r=>cardFor(rev,r,'REVERB')),'reverb')+sec(2,'DELAY',delayRefs.map(r=>cardFor(del,r,'DELAY')),'delay')+'</div></div>';
}
function songLength(){
 const rows=arrangement.rows,bars=rows.reduce((sum,row)=>sum+row.repeats,0);
 return `${rows.length} ${rows.length===1?'row':'rows'} · ${bars} ${bars===1?'bar':'bars'}`;
}
let songComposer=null;
function songComposerHtml(){
 if(!songComposer)return '';
 const {index,patterns,repeats}=songComposer;
 const options=(size,min,selected,prefix='')=>Array.from({length:size},(_,i)=>{
  const value=i+min;
  return `<option value="${value}"${value===selected?' selected':''}>${prefix}${i+1}</option>`;
 }).join('');
 return `<section class="song-composer" aria-labelledby="song-composer-title">
  <h3 id="song-composer-title">${index===null?'New row':`Edit row ${index+1}`}</h3>
  <div class="song-pickers">${TRACKS.map(t=>`<label style="--part:${t.color}">${esc(t.label)} <select data-song-pick="${t.index}">${options(32,0,patterns[t.index],'P')}</select></label>`).join('')}
   <label>Repeats <select data-song-pick="repeats">${options(8,1,repeats)}</select></label></div>
  <div class="song-actions">
   <button type="button" id="song-save">Save row</button><button type="button" id="song-cancel">Cancel</button>
   ${index===null?'':`<button type="button" data-song-move="-1" ${index===0?'disabled':''}>Move up</button>
    <button type="button" data-song-move="1" ${index===arrangement.rows.length-1?'disabled':''}>Move down</button>
    <button type="button" id="song-remove">Remove row</button>`}</div></section>`;
}
function dawSongHtml(){
 const rows=arrangement.rows;
 const tracks=TRACKS.map(t=>`<th scope="col" style="--part:${t.color}">${esc(t.label)}</th>`).join('');
 const body=rows.map((r,i)=>{
  const clips=TRACKS.map(t=>{
   const p=r.patterns[t.index];
   return `<td class="song-cell" style="--part:${t.color}">${Number.isInteger(p)?'P'+(p+1):'OFF'}</td>`;
  }).join('');
  const editing=songComposer?.index===i;
  return `<tr class="song-row${editing?' editing':''}"><th scope="row" class="song-n"><button type="button" data-song-edit="${i}" aria-label="Edit row ${i+1}" aria-expanded="${editing}">${i+1}<small>Edit</small></button></th>${clips}
   <td class="song-rep">${r.repeats}</td></tr>`;
 }).join('');
 return `<div class="daw-song"><div class="song-head"><h2>Song <small>Draft</small></h2><output class="song-len">${songLength()}</output>
  <button type="button" id="song-patterns">Patterns</button>
  <button type="button" id="song-undo"${timeline.past.at(-1)?.label==='Song'?'':' disabled'}>Undo Song</button>
  <button type="button" id="song-add"${rows.length>=ARRANGEMENT_ROW_LIMIT?' disabled aria-label="Song row limit reached"':''}>Add row</button></div>
  ${songComposerHtml()}
  <table class="song-grid" aria-label="Arrangement"><thead><tr class="song-cols"><th scope="col">Row</th>${tracks}<th scope="col">Repeats</th></tr></thead>
  <tbody>${body||'<tr><td class="song-empty" colspan="7">No song rows</td></tr>'}</tbody></table></div>`;
}
function focusSongRow(index){
 const root=$('other-view'),row=root.querySelector(`[data-song-edit="${index}"]`);
 (row??root.querySelector('#song-add'))?.focus();
}
function openSongComposer(index=null){
 const row=index===null?null:arrangement.rows[index];
 if(index===null?arrangement.rows.length>=ARRANGEMENT_ROW_LIMIT:!row)return;
 songComposer={index,patterns:row?[...row.patterns]:launch.targets.map(pattern=>pattern??0),repeats:row?.repeats??1};
 other();$('other-view').querySelector('[data-song-pick]')?.focus();
}
function closeSongComposer(index){songComposer=null;other();focusSongRow(index);}
function changeSongPicker(input){
 if(!songComposer)return;
 const key=input.dataset.songPick,value=Number(input.value);
 if(!Number.isInteger(value)||input.value==='')return;
 if(key==='repeats'){
  if(value>=1&&value<=8)songComposer.repeats=value;
  return;
 }
 const part=Number(key);
 if(Number.isInteger(part)&&part>=0&&part<TRACKS.length&&value>=0&&value<32)songComposer.patterns[part]=value;
}
function handleSongAction(button){
 const {songEdit,songMove}=button.dataset;
 if(button.id==='song-patterns'){
  navigateWorkspace('patterns');$('other-view').querySelector('[data-pattern-mode="draft"]')?.focus();
 }else if(button.id==='song-add'||songEdit!==undefined){
  openSongComposer(songEdit===undefined?null:Number(songEdit));
 }else if(button.id==='song-undo'&&timeline.past.at(-1)?.label==='Song'){
  const index=songComposer?.index??arrangement.rows.length-1;
  performHistory();
  const undo=$('song-undo');
  if(undo&&!undo.disabled)undo.focus({preventScroll:true});
  else focusSongRow(Math.min(index,arrangement.rows.length-1));
 }else if(songComposer){
  const {index,patterns,repeats}=songComposer;
  if(button.id==='song-save'){
   if(index===null)arrangement.add(patterns,repeats);
   else arrangement.update(index,{patterns,repeats});
   closeSongComposer(index??arrangement.rows.length-1);
  }else if(button.id==='song-cancel'){
   closeSongComposer(index);
  }else if(index!==null&&button.id==='song-remove'){
   arrangement.remove(index);closeSongComposer(Math.min(index,arrangement.rows.length-1));
  }else if(index!==null&&songMove!==undefined){
   const offset=Number(songMove),next=index+offset;
   if(Math.abs(offset)!==1||next<0||next>=arrangement.rows.length)return;
   arrangement.move(index,next);songComposer.index=next;
   other();
   const move=$('other-view').querySelector(`[data-song-move="${offset}"]:enabled`);
   (move??$('other-view').querySelector('#song-save'))?.focus({preventScroll:true});
  }
 }
}
function dawProjectsHtml(){
 let summary='Review unavailable';
 try{
  const count=captureDraftChanges().length;
  summary=model.notes.length+' notes · '+(count?count+(count===1?' change':' changes'):'No changes');
 }catch{/* Keep the file picker and review feedback available. */}
 return '<div class="daw-projects"><section class="project-summary"><h2>'+esc($('draft-project-label')?.textContent||'Project')+'</h2><p>Local draft · '+summary+'</p><div class="project-actions"><button type="button" data-project-action="save">Download draft</button><button type="button" data-project-action="open">Open draft</button><button type="button" data-project-action="review" aria-haspopup="dialog">Review changes</button></div></section><nav class="destinations" aria-label="Destinations">'+DESTINATIONS.map(([n,url])=>'<a href="'+esc(url)+'">'+esc(n==='Projects'?'Device Projects':n)+'</a>').join('')+'</nav></div>';
}
const touchPatterns=globalThis.matchMedia?.('(pointer: coarse), (max-width: 600px), (max-height: 500px)');
let patternBank=null;
touchPatterns?.addEventListener('change',()=>{if(view==='patterns')other();});
function renderPatternBanks(){
 if(!touchPatterns?.matches)return '';
 patternBank??=Math.floor((launch.targets[trackOf($('part').value)?.index]??0)/16);
 return '<div class="pattern-banks" role="group" aria-label="Pattern bank">'+
  ['P1–P16','P17–P32'].map((label,bank)=>
   `<button type="button" data-pattern-bank="${bank}" aria-pressed="${bank===patternBank}">${label}</button>`
  ).join('')+'</div>';
}
function dawPatternsHtml(){
 const {source,mode,firmware,message,busy,pending}=clipView,live=mode==='live'&&source==='firmware';
 const disabled=source!=='firmware'||(busy&&!live);
 const liveCaps=CAP.CUE|CAP.WATCH;
 const retry=source==='unavailable'||(source==='unsupported'&&((remoteLink?.hello()?.caps??0)&liveCaps)===liveCaps);
 return `<section class="daw-patterns" data-clip-source="${live?'firmware':source==='firmware'?'draft':source}">
  <h2 class="sr-only">Patterns</h2><div class="patterns-toolbar">
  <div class="pattern-modes" role="group" aria-label="Pattern action">
   <button type="button" data-pattern-mode="draft" aria-pressed="${!live}">Draft Targets</button>
   <button type="button" data-pattern-mode="live" aria-pressed="${live}" aria-disabled="${disabled}">Live Cue</button>
  </div>${renderPatternBanks()}<button type="button" id="patterns-song">Song</button></div>
  ${retry?'<button type="button" id="pattern-recheck">Retry Live Cue</button>':''}
  ${live||message||source==='loading'?`<p class="pattern-status" role="status">${esc(message??(source==='loading'?'Reading Live Cue…':''))}</p>`:''}
  ${renderFunkyBeatsLauncher({parts:PARTS,targets:launch.targets,firmware:live?firmware:null,busy:live&&busy,pending:live?pending:null,partColors:launchColors(),current:live?firmware.ppat:currentPatterns({targets:launch.targets}),bank:touchPatterns?.matches?patternBank:null,displayOrder:TRACKS.map(t=>t.index)})}</section>`;
}
function other(){if(view!=='sound'||soundSlot()>=0)partSound.sync(remoteLink?.drumClient());syncEngineNames();const root=$('other-view'),focus=editorFocus();const sequence=root.querySelector('.funkybeats-sequencer'),steps=root.querySelector('.sequencer-grid'),launcher=root.querySelector('.launch-scroll');const left=sequence?.scrollLeft,top=steps?.scrollTop;const launchLeft=launcher?.scrollLeft,launchTop=launcher?.scrollTop;const liveLaneFocus=document.activeElement?.dataset.drumVelocity;const laneFocus=document.activeElement?.closest?.('[data-lane-step]')?.dataset.laneStep;if(view!=='drums')liveDrums206?.close();const part=$('part').value;let html='';if(view==='drums'){const kit=part==='drum808'?'808':'909';html=drumPageHTML(kit);}
 if(view==='locks')html=remoteLink?.connected()?renderLiveMotion(part,remoteLink.hello()?.caps):renderDraftMotion(part);
 if(view==='sound'&&nativeSoundMode){html=soundSourceBar()+nativeSoundControls();}
 if(view==='sound'&&!nativeSoundMode){html=soundSourceBar()+dawSoundHtml(part);}
 if(view==='sound'&&remoteLink?.connected()&&soundSlot()>=0){
  const live=typedSynthSoundSection()??chicagoSoundSection();
  html=live??(nativeSoundMode?html:'<section data-sound-source="draft">'+html+'</section>');
 }
 if(view==='sound'&&mixReturnPart)html='<div class="sound-actions"><button type="button" data-sound-return-mix>Back to Mix</button></div>'+html;
 if(view==='mix'){
  const t=trackOf(part),phase=nativeMix.snapshot().phase;
  const actions='<div class="mix-actions"><button type="button" data-mix-edit-sound title="Edit Sound for '+esc(t?.label??'selected track')+'">Edit Sound</button></div>';
  const controls=nativeMixMode&&!['ready','busy'].includes(phase)?'<p role="status">'+(phase==='loading'?'Reading firmware Mix…':'Firmware Mix unavailable')+'</p>':dawMixHtml();
  html='<div class="mix-console">'+actions+mixSourceBar()+controls+'</div>';
 }
 if(view==='patterns')html=dawPatternsHtml();
 if(view==='song')html=dawSongHtml();
 if(view==='files')html=dawProjectsHtml();
 if(['sound','drums'].includes(view))html='<div id="native-envelopes" hidden></div>'+html;
 $('other-view').dataset.confirmedMixSource=view==='mix'?(nativeMixMode?'firmware':'draft'):'';
 $('other-view').innerHTML=html;
 if(['sound','mix','drums'].includes(view))
  for(const card of root.querySelectorAll?.('.fwc[data-param]')??[])card.setAttribute('aria-haspopup','dialog');
 paintVoiceSteps();
 if(view==='patterns'&&launcher){
  const next=root.querySelector('.launch-scroll');
  if(next){next.scrollLeft=launchLeft;next.scrollTop=launchTop;}
 }
 if(view==='drums'&&sequence&&steps){const next=root.querySelector('.funkybeats-sequencer'),grid=root.querySelector('.sequencer-grid');if(next)next.scrollLeft=left;if(grid)grid.scrollTop=top;}if(focus)root.querySelector(focus)?.focus({preventScroll:true});if(liveLaneFocus!==undefined)$('other-view').querySelector('[data-drum-velocity="'+liveLaneFocus+'"]')?.focus({preventScroll:true});if(laneFocus!==undefined)$('other-view').querySelector(`[data-lane-step="${laneFocus}"]`)?.focus({preventScroll:true});if(['sound','mix','drums'].includes(view)){mountParameterEditor(root);paintLivePan();}mountLiveGlyphs($('other-view'));if(view==='locks'){if(remoteLink?.connected()){const live=root.querySelector('#firmware-motion');if(live)bindLiveMotion(live,remoteLink,part);}else if(draftMotionAvailable(part))bindMotion();}paintSoundPanel();nativeEnvelopeBinding?.render();markRuntimeMixControls();syncParameterEditor();if(fwPositions)fwColumns(fwPositions);status();}
// This is display-only. Each guarded editor independently resolves its write address.
var activePatternByPart,patternReadGeneration;
const activePatternParts=['drum909','drum808','chicago','miami','breaks'];
function syncPatternLabel(){
 const el=$('pattern-no');if(!el)return 'P1';
 const index=activePatternParts.indexOf($('part')?.value);
 const p=activePatternByPart?.[index];
 const active=Number.isInteger(p)&&p>=0&&p<32?'P'+(p+1):'P?';
 const draft=index>=0?launch.targets?.[index]:null;
 const held=Number.isInteger(draft)&&draft>=0&&draft<32?'P'+(draft+1):'P1';
 const name=remoteLink?.connected()?active:held;
 el.textContent=name;
 el.setAttribute('aria-label',remoteLink?.connected()?active==='P?'?'Active pattern not yet confirmed':'Active pattern '+active:'Draft pattern '+held);
 return name;
}
// LIST 8: the same held/active rule as the header P# (syncPatternLabel), per launcher row (daw-ui.mjs LAUNCH_PART_IDS).
function headerPatterns(){return currentPatterns({connected:!!remoteLink?.connected(),active:activePatternByPart,targets:launch.targets});}
async function refreshPatternLabel(){
 const generation=patternReadGeneration=(patternReadGeneration??0)+1;
 activePatternByPart=null;
 syncPartTitle();
 if(!remoteLink?.connected())return;
 try{
  const state=await remoteLink.readClips();
  if(generation!==patternReadGeneration||!remoteLink.connected()||!state)return;
  activePatternByPart=state.ppat;syncPartTitle();
 }catch{/* Never show an unconfirmed pattern. */}
}
function partTitle(){const part=$('part')?.value,t=trackOf(part),slot=soundSlot();
 if(!t)return 'P1';
 const engine=slot>=0&&!remoteLink?.connected()?' · '+publicName(view==='sound'&&nativeSoundMode?'CHICAGO':soundBanks[slot]):'';
 return t.label+engine+' · '+(syncPatternLabel.last??'P1');
}
function syncPartTitle(){
 syncPatternLabel.last=syncPatternLabel();const el=$('part-title');if(el)el.textContent=partTitle();
 syncTransportPosition();
}
let motionPointer=null,motionOpener=null;
const draftMotionAvailable=part=>part==='miami'&&soundBanks[1]==='MIAMI';
function renderDraftMotion(part){
 const heading='<h2>Motion · MIAMI Wave · Draft</h2>';
 if(!draftMotionAvailable(part)){
  const ready=soundBanks[1]==='MIAMI';
  return `<section class="draft-motion">${heading}<p>${ready?'Target: Bass B':'Target: Bass B with MIAMI'}</p><button type="button" class="btn" data-motion-route="${ready?'track':'sound'}">${ready?'Bass B':'Bass B Sound'}</button></section>`;
 }
 const name=esc(firmwareParam('1:2:1:0@MIAMI')?.name??'WAVE');
 return `<section class="draft-motion">${heading}<div id="roll-motion" class="roll-motion"><div class="roll-motion-title"><button type="button" id="motion-selection" aria-haspopup="dialog"><b>${name}</b><span></span></button><button type="button" id="motion-clear" aria-label="Clear the selected ${name} step">CLR</button></div><div id="motion-grid" tabindex="0" role="group" aria-label="Bass B MIAMI ${name} automation lane, 16 steps"></div><output id="motion-readout" class="sr-only"></output></div></section>`;
}
$('other-view').addEventListener('click',event=>{
 const route=event.target.closest?.('[data-motion-route]')?.dataset.motionRoute;
 if(!route||view!=='locks'||remoteLink?.connected())return;
 selectTrack('miami');
 if(route==='sound'){
  navigateWorkspace('sound');
  $('sound-bank')?.focus({preventScroll:true});
 }else focusMotionStep();
});
// The strip keeps the slot (Bass A/B) and shows the engine that slot currently plays.
function syncEngineNames(){
 const live=Boolean(remoteLink?.connected());
 for(const label of document.querySelectorAll('[data-engine-name]')){
  label.hidden=live;
  label.textContent=live?'':publicName(soundBanks[Number(label.dataset.engineName)]);
 }
}
function syncEngines(){const part=$('part')?.value;document.querySelectorAll('[data-engine]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.engine===part)));syncEngineNames();document.body?.style?.setProperty?.('--part',trackOf(part)?.color??'#82f05a');if(document.body?.dataset)document.body.dataset.part=part??'';syncPartTitle();}
function paintSoundPanel(){const root=$('glyph-card');if(!root)return;syncPartTitle();const part=$('part').value,slot=part==='chicago'?0:part==='miami'?1:-1,bank=slot<0?'':view==='sound'&&nativeSoundMode?'CHICAGO':soundBanks[slot];if(view==='sound'&&nativeSoundMode&&!['ready','busy'].includes(nativeSound()?.snapshot().phase)){root.innerHTML='<strong>Sound · Emulator</strong><output>—</output>';return;}const n=current(),lane=STEP_LANES.find(l=>l.id===laneKind())||STEP_LANES[0],readout=n?String(laneFigure(n)||'—'):'—';const titles={OSCILLATOR:'OSC',ENVELOPE:'ENV'};let sections='';if(slot>=0&&!firmwareOnlyBank(bank)){const rows=sourceSounds.controls(bank,slot).filter(c=>c.enabled);const order=bank==='CHICAGO'?['OSCILLATOR','FILTER 1','FILTER 2','ENVELOPE']:[...new Set(rows.map(c=>c.sourceSection))].filter(Boolean).slice(0,4);for(const section of order){const group=rows.filter(c=>c.sourceSection===section);if(!group.length)continue;const curve=section==='ENVELOPE'?envelopeGraph(bank,slot,group):'';sections+=`<div class="panel-section"><h3>${esc(titles[section]||section)}</h3><div class="panel-cells">${group.map(c=>`<div class="panel-cell">${curve?'':`<span class="glyph">${glyphFor(c.label,bank.toLowerCase(),(valueOfSound(c)-c.min)/(c.max-c.min||1),{live:false})}</span>`}<output>${esc(soundNativeId(c.id)?nativeSoundDisplay(c.id):curve?envelopeValue(c,valueOfSound(c)):c.display)}</output><span>${esc(c.label)}</span></div>`).join('')}</div>${curve}</div>`;}}root.innerHTML=`<strong>${esc(slot<0?partTitle():bank+' '+(slot?'B':'A'))}</strong>${sections}<output class="panel-readout"><small>${esc(lane.label)}</small>${esc(readout)}</output>`;}
const voiceStepsDialog=$('voice-steps-dialog');
let voiceStepsOpener=null;
function voiceStepTargets(){
 const grid=$('other-view').querySelector('.sequencer-grid');
 const voice=Number($('voice-steps-voice').value);
 return [...(grid?.children[voice]?.querySelectorAll('button[data-col]')??[])];
}
function paintVoiceSteps(){
 if(!voiceStepsDialog?.open)return;
 const grid=$('voice-steps-grid'), targets=voiceStepTargets();
 for(const [index,button] of [...grid.children].entries()){
  const target=targets[index];
  button.disabled=!target||target.disabled;
  button.textContent=target?Number(target.dataset.col)+1:'—';
  button.setAttribute('aria-label',target?.getAttribute('aria-label')??'Step unavailable');
  button.setAttribute('aria-pressed',target?.getAttribute('aria-pressed')??'false');
 }
}
function openVoiceSteps(voice=drumVoice, opener='[data-voice-steps]'){
 if(!voiceStepsDialog||voiceStepsDialog.open)return;
 const kit=$('part').value==='drum808'?'808':'909';
 const names=[...VOICE_NAMES[kit]];
 if($('other-view').querySelector('.accent-row'))names.push('Accent');
 $('voice-steps-voice').innerHTML=names.map((name,index)=>
  `<option value="${index}">${esc(name)}</option>`).join('');
 $('voice-steps-voice').value=String(voice);
 $('voice-steps-grid').innerHTML=Array.from({length:16},(_,index)=>
  `<button type="button" data-voice-step="${index}"></button>`).join('');
 voiceStepsOpener=opener;
 voiceStepsDialog.showModal();
 paintVoiceSteps();
}
if(voiceStepsDialog){
 $('voice-steps-voice').onchange=paintVoiceSteps;
 $('voice-steps-grid').onclick=event=>{
  const button=event.target.closest('[data-voice-step]');
  if(button&&!button.disabled)voiceStepTargets()[Number(button.dataset.voiceStep)]?.click();
 };
 voiceStepsDialog.addEventListener('close',()=>{
  if(voiceStepsOpener)$('other-view').querySelector(voiceStepsOpener)?.focus();
  voiceStepsOpener=null;
 });
}
const isDrumPart=()=>['drum909','drum808'].includes($('part').value);
const sequenceView=()=>isDrumPart()?'drums':'roll';
const workspaceViews = {
 roll: {hash:'#sequence', group:'Edit', label:'Sequence'},
 sound: {hash:'#sound', group:'Edit', label:'Sound'},
 locks: {hash:'#motion', group:'Edit', label:'Motion'},
 song: {hash:'#song', group:'Edit', label:'Song'},
 patterns: {hash:'#patterns', group:'Perform', label:'Patterns'},
 mix: {hash:'#mix', group:'Perform', label:'Mix'},
 files: {hash:'#projects', group:'Projects', label:'Projects'},
};
const workspaceFor = v => v==='drums'?'roll':v;
const workspacePicker=$('workspace-picker');
let workspacePickerOpen=false;
const workspaceScroll=new Map();
const compactWorkspace=globalThis.matchMedia?.('(max-width:1000px), (pointer:coarse)');
function placeSequenceActions(){
 const actions=$('sequence-quick-actions');
 if(!compactWorkspace||!actions?.append)return;
 const compact=compactWorkspace.matches;
 const rollActions=$('roll-actions'), synthNav=$('synth-sequence-nav');
 const focus=document.activeElement;
 const destination=compact?actions:$('roll-actions-home');
 const synthDestination=compact?actions:$('synth-sequence-home');
 if(rollActions.parentElement===destination&&synthNav.parentElement===synthDestination)return;
 const restore=rollActions===focus||synthNav.contains(focus);
 destination.append(rollActions);
 synthDestination.append(synthNav);
 const label=compact?'Notes':'Edit';
 rollActions.textContent=label;
 rollActions.setAttribute('aria-label',label+' · Roll actions');
 if(restore)focus?.focus({preventScroll:true});
}
compactWorkspace?.addEventListener('change',placeSequenceActions);
placeSequenceActions();
function setWorkspacePicker(open, restoreFocus=false) {
 if(!workspacePicker || workspacePickerOpen===open)return;
 workspacePickerOpen=open;
 if(open) workspacePicker.closest('nav').style.setProperty('--workspace-bottom',
    workspacePicker.getBoundingClientRect().bottom+'px');
 workspacePicker.setAttribute('aria-expanded',String(open));
 if(open) document.querySelector('#workspace-options [aria-current="page"]')?.focus({preventScroll:true});
 else if(restoreFocus)workspacePicker.focus({preventScroll:true});
}
workspacePicker?.addEventListener('click',()=>setWorkspacePicker(!workspacePickerOpen,true));
document.addEventListener('keydown',event=>{
 if(event.key==='Escape'&&workspacePickerOpen){
  event.preventDefault();
  setWorkspacePicker(false,true);
 }
});
for(const type of ['pointerdown','focusin'])document.addEventListener(type,event=>{
 if(workspacePickerOpen&&!event.target.closest?.('.workspace-nav'))setWorkspacePicker(false);
});
window.addEventListener('resize',()=>setWorkspacePicker(false,true));
function focusWorkspaceNav() {
 if(workspacePicker?.getClientRects?.().length)return workspacePicker.focus({preventScroll:true});
 document.querySelector('[data-tab][aria-current="page"]')?.focus({preventScroll:true});
}
function recordWorkspaceURL(v) {
 const hash=workspaceViews[workspaceFor(v)]?.hash;
 if(hash&&window.location?.hash!==hash)window.history?.pushState(null,'',hash);
}
function navigateWorkspace(next) {
 const leaf=workspaceFor(next);
 if(!workspaceViews[leaf])return;
 recordWorkspaceURL(leaf);
 setView(leaf==='roll'?sequenceView():leaf);
}
function restoreWorkspaceFromURL() {
 setWorkspacePicker(false,true);
 const entry=Object.entries(workspaceViews).find(([, item])=>item.hash===window.location?.hash);
 const next=entry?.[0]??'roll';
 if(workspaceFor(view)===next)return;
 const modal=document.querySelector('dialog[open]');
 const main=$('workspace-main');
 const restore=modal?.open||main?.contains?.(document.activeElement);
 // Browser Back can leave a modal's editor even when the page controls are inert.
 if(modal?.open&&modal.dispatchEvent(new Event('cancel',{cancelable:true})))modal.close();
 setView(next==='roll'?sequenceView():next);
 if(restore)main.focus({preventScroll:true});
}
window.addEventListener('hashchange',restoreWorkspaceFromURL);
function workspaceScrollKey(v) {
 return v+(['roll','drums','sound','locks'].includes(v)?':'+$('part').value:'');
}
function workspaceScrollAreas(v) {
 if(v==='roll')return [scroll,$('break-sequence')];
 const root=$('other-view');
 return [root,root.querySelector('.launch-scroll'),root.querySelector('.sequencer-grid')];
}
function syncViewControls(){
 const tab=workspaceFor(view);
 const workspace=workspaceViews[tab];
 if(workspace&&workspacePicker){
  $('workflow-name').textContent=workspace.group;
  $('workflow-name').hidden=workspace.group===workspace.label;
  $('workspace-name').textContent=workspace.label;
  $('workspace-main')?.setAttribute('aria-label',workspace.label);
 }
 document.querySelectorAll('[data-view]').forEach(b=>{
  const on=b.dataset.tab?b.dataset.view===tab:b.dataset.view===view;
  if(on)b.setAttribute('aria-current','page');else b.removeAttribute('aria-current');
 });
 $('drum-views').hidden=true;
 $('pattern-views').hidden=true;
 if(document.body?.dataset)document.body.dataset.screen=view;
 for(const b of document.querySelectorAll('[data-drum-view],[data-pattern-view]')){
  b.setAttribute('aria-pressed',String((b.dataset.drumView??b.dataset.patternView)===view));
 }
}
function setView(v){
 if(v!=='drums')liveDrums206?.close();
 if(v!=='patterns')liveClips.close();
 if(v!=='song')songComposer=null;
 if(v!=='sound')mixReturnPart=null;
 closeMoreActions();rollBinding.cancel();cancelParameters();
 const changedWorkspace=workspaceFor(v)!==workspaceFor(view);
 if(changedWorkspace){
  workspaceScroll.set(workspaceScrollKey(view),workspaceScrollAreas(view).map(el=>el&&[el.scrollLeft,el.scrollTop]));
 }
 if(v!==view){retireNativeSound();$('other-view').scrollTop=0;}
 synthSequenceOpen=false;
 if(v!=='sound')draftArpPart=null;
 if(v!==view&&(v==='sound'||view==='sound'||breakGeneratorParam(activeParameter))){activeParameter=null;activePresentation=null;}
 view=v;
 $('roll-view').hidden=v!=='roll';$('other-view').hidden=v==='roll';
 const modes=$('mode-tools');if(modes)modes.hidden=true;
 syncViewControls();if($('context-title'))$('context-title').textContent='';
 syncBreakView();
 if(v==='roll'){paintNotes();centerPartNotes();}
 else if(v==='patterns')liveClips.activate();
 else other();
 paintSoundPanel();
 syncConnectionMix();syncChicagoView();
 if(changedWorkspace){
  const cached=workspaceScroll.get(workspaceScrollKey(v));
  workspaceScrollAreas(v).forEach((el,i)=>{
   if(el&&cached?.[i])[el.scrollLeft,el.scrollTop]=cached[i];
  });
 }
}
for(const b of document.querySelectorAll('[data-view]')){
 b.onclick=()=>{
  if(!b.dataset.tab){setView(b.dataset.view);return;}
  const fromPicker=workspacePickerOpen;
  setWorkspacePicker(false);
  navigateWorkspace(b.dataset.view);
  if(fromPicker)$('workspace-main').focus({preventScroll:true});
 };
}
// pass13 #4: every roll opening frames the same way (the part's note band centred, the selected note in view), and
// #1: the top row lands on a whole row so no pitch label is cut under the key-column header.
function centerPartNotes(){
 if($('roll-view').hidden||!scroll)return;
 const ns=notes(),n=current()??ns[0],view=scroll.clientHeight;
 if(ns.length&&view>=row){const top=(127-Math.max(...ns.map(x=>x.note)))*row,band=(127-Math.min(...ns.map(x=>x.note))+1)*row-top;scroll.scrollTop=Math.max(0,band<=view?top-(view-band)/2:top-row);}
 else scroll.scrollTop=(127-(n?.note??60))*row-view/2;
 revealSelectedNote(n);alignRows();
}
function alignRows(){if(scroll&&row>0)scroll.scrollTop=Math.round(scroll.scrollTop/row)*row;}
// Keep the selected note's row inside the roll viewport (the roll opens on the selected note, not only the pattern band).
function revealSelectedNote(n){if(!n||!scroll)return;const view=scroll.clientHeight;if(view<row)return;const y=(127-n.note)*row;if(y<scroll.scrollTop||y+row>scroll.scrollTop+view)scroll.scrollTop=Math.max(0,y-(view-row)/2);}
for(const b of document.querySelectorAll('[data-drum-view],[data-pattern-view]')){
 b.onclick=()=>{
  const next=b.dataset.drumView??b.dataset.patternView;
  const openingNotes=next==='roll'&&view!=='roll';
  setView(next);
  if(openingNotes)centerPartNotes();
 };
}
$('other-view').addEventListener('click',e=>{
 const b=e.target.closest('button');if(!b)return;
 const d=b.dataset,root=$('other-view');
 if(view==='song'){handleSongAction(b);return;}
 if(view==='patterns'){
  if(d.patternBank!==undefined){
   const bank=Number(d.patternBank);
   if(bank!==0&&bank!==1)return;
   patternBank=bank;other();
   root.querySelector('.launch-scroll')?.scrollTo(0,0);
   root.querySelector(`[data-pattern-bank="${bank}"]`)?.focus({preventScroll:true});
  }else if(d.patternMode!==undefined){
   liveClips.chooseMode(d.patternMode);
  }else if(b.id==='pattern-recheck'){
   liveClips.activate();root.querySelector('[data-pattern-mode="draft"]')?.focus();
  }else if(b.id==='patterns-song'){
   navigateWorkspace('song');
   const add=$('song-add');
   (add&&!add.disabled?add:$('song-patterns'))?.focus();
  }else if(d.pattern!==undefined){
   const part=Number(d.launchPart),pattern=Number(d.pattern);
   if(clipView.mode==='live'){void liveClips.cue(part,pattern);return;}
   const state=launch.choose(part,pattern);other();syncPartTitle();
   root.querySelector(`[data-launch-part="${part}"][data-pattern="${pattern}"]`)?.focus({preventScroll:true});
   status(`${state.part} · P${state.selected+1} Draft target`);
  }
  return;
 }
 if(d.soundSource){void chooseSoundSource(d.soundSource);return;}
 if(d.soundRetry!==undefined){if(nativeSoundRetry)runSoundAction(nativeSoundRetry);return;}
 if(d.mixSource){void chooseMixSource(d.mixSource);return;}
 if(d.mixMode){if(!['levels','pan','sends','fx'].includes(d.mixMode))return;cancelParameters();mixMode=d.mixMode;other();document.querySelector('[data-mix-mode="'+mixMode+'"]')?.focus();return;}
 if(d.mixPart&&trackOf(d.mixPart)){
  selectTrack(d.mixPart);
  if(view==='mix')root.querySelector(`[data-mix-part="${d.mixPart}"]`)?.focus({preventScroll:true});
  else navigateWorkspace('sound');
  return;
 }
 if(d.mixEditSound!==undefined&&view==='mix'){
  mixReturnPart=$('part').value;navigateWorkspace('sound');root.querySelector('[data-sound-return-mix]')?.focus();return;
 }
 if(d.soundReturnMix!==undefined&&view==='sound'&&mixReturnPart){
  const part=mixReturnPart;selectTrack(part);navigateWorkspace('mix');
  (root.querySelector(`[data-mix-part="${part}"]`)??root.querySelector('[data-mix-edit-sound]'))?.focus();return;
 }
 if(d.projectAction){if(d.projectAction==='save')$('draft-save').click();if(d.projectAction==='open')openDraft(b);if(d.projectAction==='review')openReview(b);return;}
 if(b.id==='drum-edit'){drumEdit=!drumEdit;other();return;}
 if(d.drumAccent!==undefined){toggleAccent(d.drumTrack,Number(d.drumAccent));other();status();return;}
 if(d.drumNote!==undefined){model.toggleHit(d.drumTrack,Number(d.drumNote),Number(d.drumStart));other();status();return;}
 if(d.step)$('step-detail').textContent='Step '+(Number(d.step)+1)+' · Not loaded';
 if(d.hit){const n=model.notes.find(n=>n.id===d.hit);$('part').value=n.track;selected=n.id;setView('roll');scroll.scrollTop=(127-n.note)*row-scroll.clientHeight/2;}
});
$('part').onchange=()=>{synthSequenceOpen=false;draftArpPart=null;soundSection=0;rollBinding.cancel();cancelParameters();activeParameter=null;activePresentation=null;retireNativeSound();model.selectIds([]);drumVoice=0;selected=null;syncEngines();syncViewControls();syncBreakView();if(view==='roll'){paintNotes();centerPartNotes();}else other();syncChicagoView();};function selectTrack(part){
 if(!trackOf(part)||$('part').value===part)return;
 const wasSequence=view==='roll'||view==='drums';
 $('part').value=part;
 if(wasSequence&&view!==sequenceView()){
  model.selectIds([]);
  drumVoice=0;
  selected=null;
  syncEngines();
  setView(sequenceView());
 }else{
  closeMoreActions();
  $('part').onchange();
 }
}
document.querySelectorAll('[data-engine]').forEach(b=>b.onclick=()=>selectTrack(b.dataset.engine));
syncEngines();
syncViewControls();$('undo').onclick=()=>performHistory();$('redo').onclick=()=>performHistory(true);if($('inspector-toggle'))$('inspector-toggle').onclick=()=>{const closed=document.querySelector('.editor').classList.toggle('closed');$('inspector-toggle').setAttribute('aria-expanded',String(!closed));};$('review').onclick=()=>{rollBinding.cancel();cancelParameters();$('changes').textContent=changeLines().join('\n')||'No changes.';$('review-dialog').showModal();};
function restoreDialogFocus(opener){
 if(!opener)return;
 const action=opener.dataset.projectAction;
 const menu=opener.closest?.('details');
 if((!action||view==='files')&&(!menu||menu.open)){
  opener.focus?.();
  if(document.activeElement===opener)return;
 }
 const target=action&&view==='files'
  ? $('other-view').querySelector(`[data-project-action="${action}"]`)
  : menu?.querySelector('summary');
 if(target)target.focus();else focusWorkspaceNav();
}
const reviewDialog=$('review-dialog');
let reviewOpener=null;
function openReview(opener){
 rollBinding.cancel();cancelParameters();
 reviewOpener=opener;
 const review=$('changes');
 try{review.textContent=changeLines().join('\n')||'No changes.';}
 catch(error){review.textContent='Could not review the local draft. '+error.message;}
 reviewDialog.showModal();
}
$('review').onclick=event=>openReview(event?.currentTarget??$('review'));
reviewDialog.onclose=()=>{const opener=reviewOpener;reviewOpener=null;restoreDialogFocus(opener);};

let chanceDrag=null,activeParameter=null,activePresentation=null;
function lanePoint(e){return{x:e.clientX,y:e.clientY,fine:e.shiftKey};}
const laneCaptures=new Map();
const laneGesture=new StepLaneGesture(model,{base:laneBase,changed:()=>{paintNotes();if(view==='drums')other();}});
function cancelStepLane(){laneGesture.cancel();for(const[id,root]of laneCaptures){laneCaptures.delete(id);if(root.hasPointerCapture?.(id))root.releasePointerCapture(id);}}
function bindStepLane(root,container,getNotes){
 // A per-note marker drag stays on its own note.
 const fixed=new Map();
 const apply=e=>{const host=container(),box=host?.getBoundingClientRect();if(!box)return;const span=root===$('velocity')?width:box.width,step=fixed.has(e.pointerId)?fixed.get(e.pointerId):Math.max(0,Math.min(15,Math.floor((e.clientX-box.left+(host.scrollLeft||0))/span*16)));laneGesture.preview(e.pointerId,laneP(e.clientY,box.top,box.height),step);};
 root.addEventListener('pointerdown',e=>{
  if(root===$('velocity')&&liveRoll())return;
  const target=e.target.closest?.('[data-lane-step]');if(e.button!==0||(!target&&!laneCaptures.size))return;
  if(!target&&!laneCaptures.has(e.pointerId)&&root!==$('velocity')&&view!=='drums')return;
  let groups=stepGroups(getNotes(),trace.endSample),group=target?groups[Number(target.dataset.laneStep)]:null;
  const markerId=root===$('velocity')&&!laneCaptures.size?target?.dataset.laneNote:undefined;
  if(markerId){const n=group?.notes.find(x=>x.id===markerId);if(n){group={step:group.step,notes:[n]};groups=[group];}}
  if(!group?.notes.length&&!laneCaptures.size)return;
  if(rollBinding.active()){rollBinding.cancel();cancelStepLane();e.preventDefault();return;}
  const ongoing=laneCaptures.size>0;
  if(group)for(const n of groups.flatMap(g=>g.notes))laneBases.set(n.id,laneBases.get(n.id)??n.note);
  const begun=laneGesture.begin(e.pointerId,group,laneKind(),{groups});
  if(!begun&&!ongoing)return;
  if(begun&&markerId)fixed.set(e.pointerId,group.step);else if(begun)fixed.delete(e.pointerId);
  laneCaptures.set(e.pointerId,root);root.setPointerCapture(e.pointerId);e.preventDefault();
  if(begun){selected=group.notes[0].id;apply(e);}
 });
 root.addEventListener('pointermove',e=>{if(laneCaptures.get(e.pointerId)===root){e.preventDefault();apply(e);}});
 root.addEventListener('pointerup',e=>{if(laneCaptures.get(e.pointerId)!==root)return;fixed.delete(e.pointerId);laneCaptures.delete(e.pointerId);laneGesture.end(e.pointerId);if(root.hasPointerCapture?.(e.pointerId))root.releasePointerCapture(e.pointerId);});
 for(const type of['pointercancel','lostpointercapture'])root.addEventListener(type,e=>{if(laneCaptures.get(e.pointerId)!==root)return;laneCaptures.delete(e.pointerId);laneGesture.cancelPointer(e.pointerId);});
 root.addEventListener('keydown',e=>{
  if(e.key==='Escape'){cancelStepLane();return;}
  if(root===$('velocity')&&liveRoll())return;
  const target=e.target.closest?.('[data-lane-step]');if(!target)return;
  let group=stepGroups(getNotes(),trace.endSample)[Number(target.dataset.laneStep)];if(!group?.notes.length)return;
  if(target.dataset.laneNote){const n=group.notes.find(x=>x.id===target.dataset.laneNote);if(n)group={step:group.step,notes:[n]};}
  if(['ArrowUp','ArrowRight','ArrowDown','ArrowLeft'].includes(e.key)){e.preventDefault();cancelStepLane();selected=group.notes[0].id;laneGesture.nudge(group,laneKind(),['ArrowUp','ArrowRight'].includes(e.key)?1:-1);}
 });
}

bindStepLane($('velocity'),()=>$('velocity'),notes);
// The marker of the note under the pointer is highlighted in the lane, so stacked (chord) notes can be told apart.
scroll.addEventListener('pointerover',e=>{const lane=$('velocity'),id=e.target.closest?.('[data-note]')?.dataset.note;for(const m of lane.querySelectorAll('.note-marker.hover'))m.classList.remove('hover');if(id)for(const m of lane.querySelectorAll('[data-lane-note]'))if(m.dataset.laneNote===id)m.classList.add('hover');});
bindStepLane($('other-view'),()=>$('drum-lane'),drumLaneNotes);
$('other-view').addEventListener('click',e=>{if(e.target.closest?.('[data-lane-cycle]')){$('lane-kind').value=nextLane(laneKind());cancelParameters();other();}});
let velocityEcho=null;scroll.addEventListener('scroll',()=>{const lane=$('velocity');lane.scrollLeft=scroll.scrollLeft;velocityEcho=lane.scrollLeft;const rt=document.querySelector('.ruler-track');if(rt)rt.style.transform=`translateX(${-scroll.scrollLeft}px)`;const rail=$('pitch-rail');if(rail)rail.scrollTop=scroll.scrollTop;});$('velocity').addEventListener('scroll',()=>{const left=$('velocity').scrollLeft;// Ignore the echo of our own sync, or a late echo undoes a newer roll scroll.
if(left===velocityEcho)return;if(Math.abs(scroll.scrollLeft-left)>1)scroll.scrollLeft=left;});
const draftParameterSpec=(id,occurrence)=>{if(typeof id!=='string')return null;if(id.startsWith('fwd/')){const ref=id.slice(4),q=firmwareParam(ref);return q&&q.max>0?{id,label:q.name,context:'Draft',value:fwDraft.has(id)?fwDraft.get(id):Math.min(q.max,Math.max(0,q.default??0)),min:0,max:q.max,step:1}:null;}if(id.startsWith('native-mix-pan|')&&nativeMixMode){const g=runtimeMixBindings.byId.get(id),value=nativeMix.snapshot().values.get(g?.key);return g&&Number.isInteger(value)?{id,label:'PAN',context:'Firmware Mix',value,min:g.min,max:g.max,step:1}:null;}if(id===wearId&&wearControl)return {id,label:'Wear',context:'Tape',value:runtimeMixValue(id,parameterDraft.get(id)??64),min:wearControl.min,max:wearControl.max,step:1};if(id.startsWith('source-sound/')){const c=sourceSounds.spec(id);if(soundNativeId(id)){const value=nativeSound()?.snapshot().values.get(soundKey(id));return c&&Number.isFinite(value)?{...c,value}:null;}return c?{...c,value:parameterDraft.has(id)?parameterDraft.get(id):c.value}:null;}const[path,identity]=id.split('|'),screen=components.screens.find(s=>s.path===path),ordinal=Number(occurrence);if(occurrence!==undefined&&(!Number.isInteger(ordinal)||ordinal<0))return null;const c=occurrence===undefined?screen?.controls.find(c=>c.identity===identity):screen?.controls[ordinal];if(!c||c.identity!==identity)return null;const[k,target,voice,param]=identity.split(':').map(Number),d=catalog.controls.find(d=>d.target===target&&d.voice===voice&&d.parameter===param&&d.kind!=='HELD');const group=mixAliasIndex.byId.get(id),value=runtimeMixValue(id,group?mixRead(group,parameterDraft):parameterDraft.has(id)?parameterDraft.get(id):Number(c.context.raw));if(k!==1||!d||!Number.isFinite(value)||value<d.min||value>d.max)return null;return{id,label:c.context.name,context:[d.targetLabel,d.voiceLabel,d.bankLabel].filter(Boolean).join(' / '),value,min:d.min,max:d.max,step:d.kind==='U32'?1:.001};};
const findSpec=(id,occurrence)=>{
 const spec=draftParameterSpec(id,occurrence);
 const confirmed=view==='sound'?partSound.value(id):undefined;
 return spec&&confirmed!==undefined?{...spec,value:confirmed,context:'Live · '+spec.context}:spec;
};
function partSoundScope(id){
 if(view!=='sound'||soundSlot()>=0||!remoteLink?.connected())return '';
 if(partSound.value(id)!==undefined)return 'Live';
 return partSound.loading(id)?'Reading firmware':'Draft';
}
function partSoundAttr(id){
 if(view!=='sound'||soundSlot()>=0)return '';
 const reading=partSound.loading(id)&&partSound.value(id)===undefined;
 return ' data-sound-control="'+(reading?'reading':partSound.value(id)!==undefined?'live':'draft')+'"'+(reading?' disabled':'');
}
function parameterDisplay(id,label,value){
 if(id===wearId)return wearDisplay(value);
 const row=id.startsWith('source-sound/')?sourceSounds.controlForId(id):null;
 return unitText(mixerDisplay(id,value)??(envelopeRows(row)?envelopeValue(row,value):fwText(id,label,value)));
}
function showParameter(id,value,presentation){activeParameter=id;const descriptor=findSpec(id);if(!descriptor)return;syncBreakFill(id,value);if(soundNativeId(id)||view==='mix'&&nativeMixMode&&runtimeMixKey(id))value=descriptor.value;if(presentation?.label&&presentation?.context)activePresentation={id,label:presentation.label,context:presentation.context};else if(activePresentation?.id!==id)activePresentation={id,label:descriptor.label,context:descriptor.context};const row=id.startsWith('source-sound/')?sourceSounds.controlForId(id):null;const shown=soundNativeId(id)?nativeSoundDisplay(id):parameterDisplay(id,activePresentation.label,value);refreshEnvelope(row);for(const out of document.querySelectorAll('[data-param-value]'))if(out.dataset.paramValue===id)out.textContent=shown;for(const btn of document.querySelectorAll('[data-param]'))if(btn.dataset.param===id){btn.style?.setProperty?.('--v',String(flatPct(id)??(value-descriptor.min)/(descriptor.max-descriptor.min||1)));if(btn.dataset.mixParamLabel)btn.setAttribute('aria-label',btn.dataset.mixParamLabel+' '+shown+(partSoundScope(id)?' · '+partSoundScope(id):''));for(const g of btn.querySelectorAll?.('[data-glyph-fn]')??[])setGlyphValue(g,id===wearId?wearGlyph(value):flatPct(id)??(value-descriptor.min)/(descriptor.max-descriptor.min||1));}const field=$('parameter-value');if(field&&!parameterEntry){const s=findSpec(id);field.disabled=nativeEditing()&&nativeEditState()?.phase!=='ready';field.min=s.min;field.max=s.max;field.step=s.step;field.value=value;$('parameter-inspector').querySelector('span').textContent=activePresentation.context+' · '+activePresentation.label;const readout=$('parameter-readout');if(readout)readout.textContent=shown;}syncHistory();paintLivePan();}
function paintLivePan(){for(const btn of document.querySelectorAll('[data-param]')){const s=findSpec(btn.dataset.param,btn.dataset.paramOccurrence);if(!s||!isPanLabel(s.label))continue;btn.dataset.live='pan';if(btn.classList?.contains('fwc')){const out=btn.querySelector('output');if(out)out.textContent=formatPan(s.value);continue;}btn.textContent=formatPan(s.value);}}
const parameterGesture=new ParameterGesture({onPreview:s=>{const owner=s.revision?.partSound?s.revision:null;
 if(owner&&owner.client!==remoteLink?.drumClient())return;
 if(view==='sound'&&(owner?owner.live:partSound.value(s.id)!==undefined)){
  if(partSound.preview(s.id,s.value)){
   showParameter(s.id,s.value);
   for(const node of $('other-view').querySelectorAll('[data-sound-control="live"]'))
    if(node.dataset.param===s.id){
     node.dataset.pending='true';
     node.setAttribute('aria-label',node.getAttribute('aria-label')+' · pending');
    }
  }
  return;
 }if(view==='mix'&&nativeMixMode&&previewMixDrag(s))return;if(soundNativeId(s.id)||view==='mix'&&nativeMixMode&&runtimeMixKey(s.id)){showParameter(s.id,s.value);return;}const group=mixAliasIndex.byId.get(s.id);if(group){const change=mixChange(group,parameterDraft,s.value);if(!mixGesturePreviews.has(s.id))mixGesturePreviews.set(s.id,change.undo);change.redo();}else draftSet(s.id,s.value);showParameter(s.id,s.value);status(`${s.label} · ${formatParameterValue(s.label,s.value)}`);},onCommit:c=>{if(mixDrag?.id===c.id){finishMixDrag(false);return;}recordParameter(c);showParameter(c.id,c.after);status();},onCancel:c=>{if(c.revision?.partSound&&c.revision.live){if(partSound.current(c.id))settlePartSound(true);return;}if(mixDrag?.id===c.id){finishMixDrag(true);return;}if(soundNativeId(c.id)||view==='mix'&&nativeMixMode&&runtimeMixKey(c.id)){showParameter(c.id,c.restore);return;}const alias=mixAliasIndex.byId.has(c.id);restoreMixPreview(c.id);if(c.restore!==null){if(!alias)draftSet(c.id,c.restore);showParameter(c.id,c.restore);}}});
function cancelNativeInputs(){for(const input of document.querySelectorAll('[data-native-param]'))soundInputIntent.delete(input);const entries=[...nativePreview];nativePreview.clear();for(const [input,value]of entries){input.value=String(value);previewNativeInput(input,false);}nativePreview.clear();}
function cancelParameters(){closeParameterEditor();cancelNativeInputs();motionPointer=null;motion.cancel();if($('motion-dialog')?.open)$('motion-dialog').close();cancelStepLane();if(chanceDrag){model.cancelAll();chanceDrag=null;}parameterGesture.cancel();if($('motion-grid'))motionPaint();status();}
let parameterEntry=null,parameterEditorMounted=false;
function partSoundOwner(node){
 if(!node?.dataset.soundControl)return undefined;
 return {partSound:true,live:node.dataset.soundControl==='live',client:remoteLink?.drumClient()};
}
const parameterEditorHtml=`<dialog id="parameter-inspector" aria-labelledby="parameter-title">
 <h2 id="parameter-title"><span></span></h2>
 <output id="parameter-readout" aria-live="polite"></output>
 <label for="parameter-value" class="sr-only">Value</label>
 <div class="scalar-input">
  <button type="button" id="parameter-decrease" aria-label="Decrease">−</button>
  <input id="parameter-value" type="number" autofocus disabled>
  <button type="button" id="parameter-increase" aria-label="Increase">+</button>
 </div>
 <div class="scalar-actions">
  <button type="button" id="parameter-reset" hidden>Reset</button>
  <button type="button" id="parameter-cancel">Cancel</button>
  <button type="button" id="parameter-apply" data-scalar-command="apply">Apply</button>
 </div>
</dialog>`;
function mountParameterEditor(root){
 if(parameterEditorMounted)return;
 root.insertAdjacentHTML?.('afterend',parameterEditorHtml);
 parameterEditorMounted=true;
 bindParameterFields();
}
function parameterCardInView(entry){
 const {opener,spec,root}=entry;
 if(entry.view!==view||entry.part!==$('part').value)return null;
 if(opener.isConnected!==false)return opener;
 return [...root.querySelectorAll('.fwc[data-param]')].find(node=>
  node.dataset.param===spec.id&&node.dataset.paramOccurrence===opener.dataset.paramOccurrence);
}
function currentParameterCard(entry){
 const {spec,revision}=entry;
 if(entry.mixGeneration!==nativeMixGeneration||entry.soundGeneration!==nativeSoundGeneration)return null;
 const card=parameterCardInView(entry);
 if(!card||card.disabled||findSpec(spec.id,card.dataset.paramOccurrence)?.value!==spec.value)return null;
 const owner=partSoundOwner(card);
 return owner?.client===revision?.client&&owner?.live===revision?.live?card:null;
}
function syncParameterEditor(){
 if(!parameterEntry)return;
 const card=currentParameterCard(parameterEntry);
 if(card)parameterEntry.opener=card;
 else closeParameterEditor();
}
function parameterDefault(spec,owner){
 if(owner?.live||soundNativeId(spec.id)||view==='mix'&&nativeMixMode&&runtimeMixKey(spec.id))return undefined;
 return spec.id.startsWith('fwd/')?firmwareParam(spec.id.slice(4))?.default:parameterBaseline.get(spec.id)?.value;
}
function closeParameterEditor(){
 if(!parameterEntry)return;
 const {dialog}=parameterEntry,opener=parameterCardInView(parameterEntry);
 parameterEntry=null;
 if(dialog.open)dialog.close?.();
 const target=opener&&!opener.disabled?opener:document.querySelector('nav.tabs [aria-current="page"]');
 target?.focus?.({preventScroll:true});
}
function openParameterEditor(opener,spec){
 mountParameterEditor($('other-view'));
 const dialog=$('parameter-inspector');
 if(!dialog?.showModal||dialog.open||opener.disabled)return;
 const revision=partSoundOwner(opener)??spec.revision;
 showParameter(spec.id,spec.value,spec);
 const title=opener.dataset.mixParamLabel??spec.context+' · '+spec.label;
 dialog.querySelector('span').textContent=title;
 const initialDisplay=opener.querySelector?.('output')?.textContent??parameterDisplay(spec.id,spec.label,spec.value);
 const defaultValue=parameterDefault(spec,revision);
 const reset=Number.isFinite(defaultValue)?Math.max(spec.min,Math.min(spec.max,defaultValue)):undefined;
 const root=opener.closest?.('#break-sequence')??$('other-view');
 parameterEntry={opener,root,dialog,spec,revision,initialDisplay,reset,view,part:$('part').value,mixGeneration:nativeMixGeneration,soundGeneration:nativeSoundGeneration};
 $('parameter-reset').hidden=reset===undefined;
 paintParameterEditor();
 dialog.showModal();
 $('parameter-value').focus?.({preventScroll:true});
}
function parameterEntryValue(){
 if(!parameterEntry)return NaN;
 const {min,max,step} = parameterEntry.spec,field=$('parameter-value');
 const value=field.value===''?NaN:Number(field.value);
 return Number.isFinite(value)&&value>=min&&value<=max&&Math.abs((value-min)/step-Math.round((value-min)/step))<1e-6?value:NaN;
}
function paintParameterEditor(){
 if(!parameterEntry)return;
 const {spec,initialDisplay}=parameterEntry,value=parameterEntryValue();
 const valid=Number.isFinite(value);
 $('parameter-readout').textContent=!valid?'':value===spec.value?initialDisplay:parameterDisplay(spec.id,spec.label,value);
 $('parameter-apply').disabled=!valid;
 $('parameter-decrease').disabled=valid&&value<=spec.min;
 $('parameter-increase').disabled=valid&&value>=spec.max;
}
function bindParameterFields(){
 const field=$('parameter-value'),dialog=$('parameter-inspector');
 if(!field||!dialog)return;
 const apply=()=>{
  if(!parameterEntry)return;
  const next=parameterEntryValue();
  if(!Number.isFinite(next))return;
  const {spec,revision}=parameterEntry,card=currentParameterCard(parameterEntry);
  if(card)parameterEntry.opener=card;
  closeParameterEditor();
  if(!card||next===spec.value)return;
  recordParameter({id:spec.id,label:spec.label,context:spec.context,before:spec.value,after:next,revision});
  showParameter(spec.id,next,spec);status();
 };
 const nudge=direction=>{
  if(!parameterEntry)return;
  const {spec}=parameterEntry,staged=parameterEntryValue();
  const value=Number.isFinite(staged)?staged:spec.value;
  field.value=String(Number(Math.max(spec.min,Math.min(spec.max,value+direction*spec.step)).toPrecision(12)));
  paintParameterEditor();
 };
 field.oninput=paintParameterEditor;
 field.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();apply();}};
 $('parameter-apply').onclick=apply;
 $('parameter-cancel').onclick=closeParameterEditor;
 $('parameter-decrease').onclick=()=>nudge(-1);
 $('parameter-increase').onclick=()=>nudge(1);
 $('parameter-reset').onclick=()=>{
  if(parameterEntry?.reset===undefined)return;
  field.value=String(parameterEntry.reset);paintParameterEditor();
 };
 dialog.oncancel=e=>{e.preventDefault();closeParameterEditor();};
}
// The card gestures run on Sound, Mix, Drums and the BREAK Sequence generator.
for(const type of ['pointerdown','focusin'])$('break-sequence')?.addEventListener(type,event=>{
 const card=event.target.closest?.('[data-break-gen] [data-param]');
 const id=card?.dataset.param;
 if(breakGeneratorParam(id))activeParameter=id;
 else if(breakGeneratorParam(activeParameter)){activeParameter=null;activePresentation=null;}
 if(breakSteps.mode()==='firmware')syncHistory();
});
for(const pr of [$('other-view'),$('break-sequence')].filter(Boolean)){
 const generator=pr===$('break-sequence');
 const supportsPrecision=()=>generator
  ? view==='roll'&&$('part').value==='breaks'&&!pr.hidden
  : ['sound','mix','drums'].includes(view);
 let pressed=null;
 pr.addEventListener('click',e=>{
  if(!supportsPrecision())return;
  const card=e.target.closest?.('.fwc[data-param]');
  if(!card||card.disabled)return;
  const spec=findSpec(card.dataset.param,card.dataset.paramOccurrence);
  if(spec)openParameterEditor(card,spec);
 });
 pr.addEventListener('pointerdown',e=>{
  const card=e.target.closest('[data-param]');
  if(!card||card.disabled||card.dataset.nativeParam||e.button!==0||mixDrag?.settled)return;
  const spec=findSpec(card.dataset.param,card.dataset.paramOccurrence);
  if(!spec)return;
  const dragRegion=e.target.closest?.('[data-scalar-drag]');
  if(['sound','mix'].includes(view)&&e.pointerType==='touch'&&!dragRegion)return;
  const revision=partSoundOwner(card)??spec.revision;
  const rail=card.querySelector?.('.fader-rail');
  const target=rail?{...spec,revision,dragAxis:'vertical',dragSpan:Math.max(24,rail.getBoundingClientRect().height-12)}:{...spec,revision};
  pr.setPointerCapture(e.pointerId);
  const started=parameterGesture.begin(e.pointerId,target,lanePoint(e));
  pressed=started&&supportsPrecision()?{owner:e.pointerId,card,spec}:null;
  showParameter(spec.id,spec.value,spec);
  e.preventDefault();
 });
 pr.addEventListener('pointermove',e=>parameterGesture.move(e.pointerId,lanePoint(e)));
 pr.addEventListener('pointerup',e=>{
  if(e.target.dataset.nativeParam&&(nativePreview.has(e.target)||soundInputIntent.has(e.target)))commitNativeInput(e.target);
  if(Number.isFinite(e.clientX)&&Number.isFinite(e.clientY))parameterGesture.move(e.pointerId,lanePoint(e));
  const tap=pressed?.owner===e.pointerId&&!parameterGesture.current?.axis?pressed:null;
  if(pressed?.owner===e.pointerId)pressed=null;
  const owner=parameterGesture.current?.target.revision;
  const ended=parameterGesture.end(e.pointerId);
  if(ended){finishMixDrag(false);if(owner?.partSound&&owner.live&&partSound.busy())settlePartSound();}
  if(!parameterGesture.current)for(const id of [...mixGesturePreviews.keys()])restoreMixPreview(id);
  if(ended&&tap)openParameterEditor(tap.card,tap.spec);
 });
 for(const event of ['pointercancel','lostpointercapture'])pr.addEventListener(event,()=>{
  pressed=null;cancelNativeInputs();parameterGesture.cancel();
 });
 pr.addEventListener('keydown',e=>{
  const input=e.target.closest('[data-native-param]');
  if(input&&soundNativeId(input.dataset.nativeParam)&&['ArrowUp','ArrowRight','ArrowDown','ArrowLeft','Home','End'].includes(e.key)){
   e.preventDefault();
   const spec=findSpec(input.dataset.nativeParam);
   if(spec&&nativeSound().snapshot().phase==='ready'){
    const value=e.key==='Home'?spec.min:e.key==='End'?spec.max:Math.max(spec.min,Math.min(spec.max,spec.value+(['ArrowUp','ArrowRight'].includes(e.key)?1:-1)));
    recordParameter({id:spec.id,after:value});
   }
   return;
  }
  const card=e.target.closest('[data-param]');
  if(e.key==='Escape'){cancelNativeInputs();parameterGesture.cancel();return;}
  if(!card||card.disabled||card.dataset.nativeParam)return;
  const spec=findSpec(card.dataset.param,card.dataset.paramOccurrence);
  if(!spec)return;
  if(e.key==='Enter'&&supportsPrecision()){e.preventDefault();openParameterEditor(card,spec);}
  if(['+','=','-','_'].includes(e.key)&&!e.metaKey&&!e.ctrlKey){
   e.preventDefault();
   const value=Math.max(spec.min,Math.min(spec.max,spec.value+(['+','='].includes(e.key)?spec.step:-spec.step)));
   recordParameter({id:spec.id,label:spec.label,before:spec.value,after:value,revision:partSoundOwner(card)});
   showParameter(spec.id,value,spec);status();
  }
 });
}
function motionText(value){return firmwareValue('1:2:1:0',value,'MIAMI')??String(value);}
function focusMotionStep(){
 $('motion-grid')?.querySelector(`[data-motion-step="${motionSelected}"]`)?.focus({preventScroll:true});
}
function motionPaint(){
 const grid=$('motion-grid');
 if(!grid)return;
 const restore=grid.contains?.(document.activeElement);
 grid.innerHTML=motion.values.map((value,i)=>`<button type="button" data-motion-step="${i}" style="--v:${value===null?0:value/127}" aria-label="Step ${i+1}, ${value===null?'unset':value+' '+esc(motionText(value))}" aria-pressed="${motionSelected===i}"><b>${i+1}</b><span>${value===null?'–':esc(motionText(value))}</span></button>`).join('');
 const value=motion.values[motionSelected],unset=value==null;
 const clear=$('motion-clear'),selection=$('motion-selection'),readout=$('motion-readout');
 if(clear)clear.disabled=unset;
 if(selection){
  const step=selection.querySelector('span');
  if(step)step.textContent='Step '+(motionSelected+1);
  selection.setAttribute('aria-label','Edit WAVE step '+(motionSelected+1));
 }
 if(readout)readout.textContent='Step '+(motionSelected+1)+' · '+(unset?'unset':motionText(value)+' ('+value+')');
 if(restore)focusMotionStep();
 status();
}
function setMotionStep(value){
 motion.begin(-1);
 motion.draw(-1,motionSelected,value);
 motion.end(-1);
 motionPaint();
}
function openMotionEditor(opener){
 if(!motionDialog||!motionEntry||!motionStep||motionDialog.open)return;
 motionOpener=opener;
 motionStep.value=String(motionSelected);
 motionStep.onchange();
 motionDialog.showModal();
}
const motionEntry=$('motion-entry'),motionDialog=$('motion-dialog'),motionWave=$('motion-wave'),motionStep=$('motion-entry-step');
if(motionEntry&&motionDialog&&motionStep){
 motionStep.innerHTML=Array.from({length:16},(_,step)=>`<option value="${step}">${step+1}</option>`).join('');
 motionStep.onchange=()=>{
  const step=Number(motionStep.value),value=motion.values[step];
  $('motion-title').textContent='MIAMI WAVE · Step '+(step+1);
  motionEntry.value=value===null?'':String(value);
  motionEntry.oninput();
 };
 if(motionWave){
  motionWave.innerHTML='<option value="">Choose waveform</option>'+motionWaveOptions(1);
  motionWave.onchange=()=>{
   if(motionWave.value==='')return;
   motionEntry.value=motionWave.value;
   motionEntry.oninput();
  };
 }
 motionEntry.oninput=()=>{
  const value=motionEntry.valueAsNumber;
  const name=motionEntry.validity.valid?motionText(value):'—';
  $('motion-entry-value').textContent=name;
  if(motionWave)motionWave.value=[...(motionWave.options??[])].find(option=>option.textContent===name)?.value??'';
 };
 $('motion-form').onsubmit=event=>{
  if(!motionEntry.validity.valid||view!=='locks'||remoteLink?.connected()||!draftMotionAvailable($('part').value)){event.preventDefault();return;}
  motionSelected=Number(motionStep.value);
  setMotionStep(motionEntry.valueAsNumber);
 };
 $('motion-cancel').onclick=()=>motionDialog.close();
 motionDialog.onclose=()=>{
  if(motionOpener==='selection')$('motion-selection')?.focus();
  else focusMotionStep();
  motionOpener=null;
 };
}
function bindMotion(){
 motionPaint();
 const grid=$('motion-grid');
 const point=({clientX,clientY})=>{
  const bounds=grid.getBoundingClientRect();
  return {
   step:Math.max(0,Math.min(15,Math.floor((clientX-bounds.left)/bounds.width*16))),
   value:Math.max(0,Math.min(127,Math.round((1-(clientY-bounds.top)/bounds.height)*127)))
  };
 };
 function draw(event){
  const pointer=motionPointer;
  if(pointer?.owner!==event.pointerId)return;
  if(!pointer.dragging){
   if(Math.hypot(event.clientX-pointer.x,event.clientY-pointer.y)<4)return;
   pointer.dragging=motion.begin(pointer.owner);
   motion.draw(pointer.owner,pointer.start.step,pointer.start.value);
  }
  const next=point(event);
  motionSelected=next.step;
  motion.draw(pointer.owner,next.step,next.value);
  motionPaint();
 }
 function cancel(){
  motionPointer=null;
  motion.cancel();
  motionPaint();
 }
 grid.onpointerdown=event=>{
  if(event.button!==0)return;
  if(motionPointer||event.isPrimary===false){cancel();return;}
  motionPointer={owner:event.pointerId,x:event.clientX,y:event.clientY,start:point(event),dragging:false};
  grid.setPointerCapture(event.pointerId);
  event.preventDefault();
 };
 grid.onpointermove=draw;
 grid.onpointerup=event=>{
  if(motionPointer?.owner!==event.pointerId)return;
  draw(event);
  const pointer=motionPointer;
  motionPointer=null;
  if(pointer.dragging){
   motion.end(pointer.owner);
   motionPaint();
  }else{
   motionSelected=pointer.start.step;
   motionPaint();
   openMotionEditor('step');
  }
 };
 grid.onpointercancel=grid.onlostpointercapture=event=>{
  if(motionPointer?.owner===event.pointerId)cancel();
 };
 grid.onclick=event=>{
  const step=event.target.closest('[data-motion-step]')?.dataset.motionStep;
  if(event.detail!==0||step===undefined)return;
  motionSelected=Number(step);
  motionPaint();
  focusMotionStep();
 };
 grid.onkeydown=event=>{
  const key=event.key;
  if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown','Delete','Backspace'].includes(key))return;
  const step=event.target.closest('[data-motion-step]')?.dataset.motionStep;
  if(step!==undefined)motionSelected=Number(step);
  const value=motion.values[motionSelected];
  if(key==='ArrowLeft'||key==='ArrowRight'){
   motionSelected=Math.max(0,Math.min(15,motionSelected+(key==='ArrowRight'?1:-1)));
   motionPaint();
  }else if(key==='ArrowUp'||key==='ArrowDown'){
   const delta=(key==='ArrowUp'?1:-1)*(event.shiftKey?16:1);
   setMotionStep(Math.max(0,Math.min(127,(value??0)+delta)));
  }else{
   motion.clear(motionSelected);
   motionPaint();
  }
  focusMotionStep();
  event.preventDefault();
  event.stopPropagation();
 };
 if($('motion-selection'))$('motion-selection').onclick=()=>openMotionEditor('selection');
 if($('motion-clear'))$('motion-clear').onclick=()=>{
  motion.clear(motionSelected);
  motionPaint();
  focusMotionStep();
 };
}
$('multi').onclick=()=>{if(liveRoll()){status('Live roll: copy, paste, delete and group edits are Draft only.');return;}multi=!multi;$('multi').setAttribute('aria-pressed',String(multi));if(!multi&&selected)model.selectIds([selected]);paintNotes();};$('copy').onclick=()=>{if(liveRoll()){status('Live roll: copy, paste, delete and group edits are Draft only.');return;}try{if(!model.selection.size&&selected)model.selectIds([selected]);status(model.copy()+' notes copied');}catch{status('Select notes first.');}};$('paste').onclick=()=>{if(liveRoll()){status('Live roll: copy, paste, delete and group edits are Draft only.');return;}try{const n=current();const at=gesture.insert,ids=model.paste({track:$('part').value,start:at?Math.round(gesture.stepOf(at.sample)*trace.endSample/16):n?.start??0,note:at?.note??n?.note??60});selected=ids[0];paintNotes();}catch{status('The whole pasted group must fit.');}};$('delete').onclick=()=>{if(liveRoll()){status('Live roll: copy, paste, delete and group edits are Draft only.');return;}rollBinding.cancel();if(!model.selection.size&&selected)model.selectIds([selected]);model.deleteSelected();selected=null;paintNotes();};$('lane-kind').onchange=()=>{cancelParameters();paintNotes();syncLaneLabel();};if($('lane-param'))$('lane-param').onclick=()=>{$('lane-kind').value=nextLane(laneKind());$('lane-kind').onchange();};if($('open-sound'))$('open-sound').onclick=()=>document.querySelector('[data-view="sound"]')?.click();if($('zoom-step'))$('zoom-step').onclick=()=>{const steps=[1,1.5,2,3,4],cur=Number($('zoom').value)||1,next=steps.find(s=>s>cur+0.01)||steps[0];$('zoom').value=String(next);$('zoom').oninput?.();if($('zoom-step'))$('zoom-step').textContent='Zoom '+Math.round(next*100)+'%';};if($('snap'))$('snap').onclick=()=>$('snap').setAttribute('aria-pressed',$('snap').getAttribute('aria-pressed')==='true'?'false':'true');
function clearSoundEdit(){
 cancelParameters();activeParameter=null;activePresentation=null;
}
$('other-view').addEventListener('input',e=>{if(e.target.dataset.nativeParam)previewNativeInput(e.target);});
$('other-view').addEventListener('change',e=>{
 const target=e.target;
 if(target.dataset.nativeParam){commitNativeInput(target);return;}
 const slot=soundSlot();
 if(target.id==='sound-bank'){
  if(slot>=0&&bankValues().includes(target.value)){
   clearSoundEdit();soundSection=0;
   soundBanks[slot]=target.value;bassPresets[slot]=0;bassPick[slot]=null;
   other();
  }
 }else if(target.id==='sound-preset-bank'){
  if(slot>=0)choosePreset(slot,{bank:Number(target.value),preset:0});
 }else if(target.id==='sound-preset'){
  const pair=target.value.split(':').map(Number);
  if(slot>=0&&pair.length===2)choosePreset(slot,{bank:pair[0],preset:pair[1]});
  else if(slot>=0&&Number.isInteger(pair[0])&&pair[0]>=0){clearSoundEdit();bassPresets[slot]=pair[0];other();}
 }else if(target.id==='sound-voice'){
  const value=Number(target.value);
  if(Number.isInteger(value)&&value>=0&&value<11){clearSoundEdit();soundSection=0;drumVoice=value;other();}
 }else if(view==='song'&&target.dataset.songPick!==undefined)changeSongPicker(target);
});
window.addEventListener('blur',()=>{rollBinding.cancel();cancelParameters();});document.addEventListener('visibilitychange',()=>{if(document.hidden){rollBinding.cancel();cancelParameters();}});window.addEventListener('pagehide',()=>{rollBinding.cancel();cancelParameters();breakSteps.stop();breakEditor?.stop();void localInstrument.stop();nativeEnvelopeBinding?.close();nativeEnvelopeBinding=null;disposed=true;retireTypedSynthView();});window.addEventListener('pageshow',e=>{if(e.persisted){disposed=false;syncBreakView();paintNotes();syncTypedSynthView();}});window.addEventListener('resize',()=>{if(view!=='roll'||disposed)return;const next=Math.round(rollBasis()*Number($('zoom').value||1));if(Math.abs(next-width)<2)return;width=next;paintNotes();});paintNotes();{const next=Math.round(rollBasis()*Number($('zoom').value||1));if(Math.abs(next-width)>=2){width=next;paintNotes();}}scroll.scrollTop=(127-((current()??notes()[0])?.note??60))*row-scroll.clientHeight/2;revealSelectedNote(current()??notes()[0]);

// Explicit local draft recovery. Every source hash and typed ref is validated before replacement.
let tempoControl;
const draftState={
 breakSequence,model,motion,arrangement,launch,parameterDraft,parameterIdentity,timeline,soundBanks,fwDraft,
 get bassPresets(){return bassPresets;},
 get bassPick(){return bassPick;},
 get bassValues(){return [bassValues(0),bassValues(1)];},
 get drums(){return Object.fromEntries(['909','808'].map(kit=>[kit,{...drumSeq(kit),accents:accentsFor(kit)}]));},
 get drumShared(){return seqShared();},
 get tempo(){return tempoControl?.draftValue()??FIRMWARE_ENGINES.defaultTempo;},
 set tempo(value){tempoControl?.restoreDraftValue(value);},
};
class MixWorkspaceDraftFile extends WorkspaceDraftFile{validate(document){const checked=super.validate(document);return super.validate({...checked,parameters:normalizeMixEdits(checked.parameters,mixAliasIndex)});}}
const draftCodec=new MixWorkspaceDraftFile({trace,identity:sourceIdentity,parameters:[...parameterBaseline.keys()].map(id=>findSpec(id)).filter(Boolean)});
function draftContext(){
 const noteIds=new Set(model.notes.map(note=>note.id));
 return {part:$('part').value,view,mode,lane:$('lane-kind').value,zoom:Number($('zoom').value),
  selected:noteIds.has(selected)?selected:null,selection:[...model.selection].filter(id=>noteIds.has(id)),drumVoice,motionSelected,multi,drumEdit};
}
function renderRestoredDraft(){
 songComposer=null;mixReturnPart=null;
 workspaceScroll.clear();
 syncEngines();
 recordWorkspaceURL(view);
 setView(view);
 if(view!=='roll'||!scroll.clientWidth)return;
 width=Math.round(rollBasis()*Number($('zoom').value));
 paintNotes();
 const note=current();
 if(!note)return;
 scroll.scrollTop=(127-note.note)*row-scroll.clientHeight/2;
 scroll.scrollLeft=note.start/trace.endSample*width-scroll.clientWidth/2;
}
function restoreDraftContext(context){
 laneBases.clear();
 $('part').value=context.part;
 selected=context.selected;mode='auto';multi=context.multi;drumVoice=context.drumVoice;drumEdit=context.drumEdit;motionSelected=context.motionSelected;
 $('lane-kind').value=context.lane;$('zoom').value=context.zoom;
 activeParameter=null;activePresentation=null;
 for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 $('multi').setAttribute('aria-pressed',String(multi));
 view=context.view==='drums'&&!isDrumPart()?'roll':context.view;
}
const openDraft=bindDraftFiles({document,window,codec:draftCodec,state:draftState,getContext:draftContext,cancel:()=>{rollBinding.cancel();cancelParameters();},restoreContext:restoreDraftContext,render:renderRestoredDraft,status,restoreFocus:restoreDialogFocus});
// Explicit simulator admission only. Native endpoint/catalog admission is not yet qualified.
const simulatorBundle=globalThis.__DNBOX_FIRMWARE_BUNDLE?.admission?.testOnly===true?globalThis.__DNBOX_FIRMWARE_BUNDLE:null;
if(simulatorBundle){for(const id of['firmware-safety','firmware-controls'])if($(id))$(id).hidden=false;}
let confirmedChicago={phase:'unsupported'}, chicagoSlot=null;
const chicagoView=createChicagoView({link:()=>remoteLink,bindings:runtimeSoundBindings.groups,onChange:state=>{
 confirmedChicago=state;if(view!=='sound')return;
 const focus=document.activeElement?.dataset.liveChicago, top=$('other-view').scrollTop;
 other();$('other-view').scrollTop=top;
 if(focus!==undefined)$('other-view').querySelector(`[data-live-chicago="${focus}"]`)?.focus({preventScroll:true});
}});
function syncChicagoView(){
 syncTypedSynthView();
 const slot=remoteLink?.connected()&&view==='sound'?soundSlot():-1;
 if(slot===chicagoSlot)return;
 chicagoSlot=slot;chicagoView.close();
 if(slot>=0)chicagoView.open(slot);
 else {confirmedChicago={phase:'unsupported'};if(view==='sound')other();}
}
function draftArpSpec(){
 const track=trackOf($('part').value),slot=soundSlot();
 if(!track||slot<0)return null;
 const bank=soundBanks[slot],engine=publicName(bank);
 const page=[...soundRows('PART',track.index,{engine}),...soundRows('SEQ',track.index,{engine})].find(row=>/^ARP/.test(row.title));
 const ref=page?.refs[0];
 if(!ref)return null;
 const control=firmwareOnlyBank(bank)?null:sourceSounds.controls(bank,slot).find(row=>fwIdentity(row.id)===ref.split('@')[0]);
 return draftParameterSpec(control?.id??'fwd/'+ref);
}
function confirmedArpIsOn(state){
 if(state?.phase!=='ready'||state.busy||!state.owner)return null;
 const enableId=state.owner.bank===2?62:state.owner.bank===3?63:null;
 const enable=state.rows.find(row=>row.id===enableId&&row.max===1&&row.presentation?.section==='sequence');
 return enable?enable.value===1:null;
}
let typedSlot=null, confirmedTyped={phase:'unsupported'}, sequenceFocus=null;
function renderSequenceSynth(){
 const root=$('live-synth-sequence');
 if(!root||!$('synth-sequence-nav'))return;
 const live=remoteLink?.connected(),roll=view==='roll';
 const state=live&&typedSlot===soundSlot()?{...confirmedTyped,slot:typedSlot}:null;
 const available=roll&&!!state?.typed&&!!state.owner&&!!state.rows?.some(row=>row.presentation?.section==='sequence');
 if(!available)synthSequenceOpen=false;
 const open=available&&synthSequenceOpen, wasOpen=!root.hidden;
 const draftArp=roll&&!live?draftArpSpec():null;
 $('synth-sequence-nav').hidden=!(available||draftArp);
 const button=$('open-synth-sequence');
 button.hidden=open;
 button.setAttribute?.('aria-controls',draftArp?'other-view':'live-synth-sequence');
 const on=draftArp?draftArp.value!==draftArp.min:confirmedArpIsOn(state);
 if(on===null)button.removeAttribute('data-on');else button.dataset.on=String(on);
 button.title=on===null?'ARP':'ARP '+(on?'on':'off')+' · open ARP';
 $('return-bass-roll').hidden=!open;
 root.hidden=!open;
 if(open){
   const focused=document.activeElement, inEditor=root.contains(focused);
   if(inEditor)sequenceFocus=focused.dataset?.liveTypedSynth??null;
   else if(focused&&focused!==document.body)sequenceFocus=null;
   const left=root.querySelector('.synth-step-scroll')?.scrollLeft??0, top=root.scrollTop;
   root.innerHTML=renderSynthEditor(state,'sequence')??'';
   const steps=root.querySelector('.synth-step-scroll');
   if(steps)steps.scrollLeft=left;
   root.scrollTop=top;
   if(sequenceFocus!==null&&!state.busy)
     root.querySelector(`[data-live-typed-synth="${sequenceFocus}"]:not([disabled])`)?.focus({preventScroll:true});
 }else{
   sequenceFocus=null;
   if(root.innerHTML)root.replaceChildren();
 }
 if(wasOpen!==open)syncBreakView();
}
function selectSynthSequence(open){
 if(view!=='roll'||$('synth-sequence-nav').hidden||synthSequenceOpen===open)return;
 rollBinding.cancel();cancelParameters();synthSequenceOpen=open;renderSequenceSynth();
 if(!open)paintNotes();
 $(open?'return-bass-roll':'open-synth-sequence').focus({preventScroll:true});
}
$('open-synth-sequence')?.addEventListener('click',()=>{
 if(view==='roll'&&soundSlot()>=0&&!remoteLink?.connected()){
  if(!draftArpSpec())return;
  draftArpPart=$('part').value;
  soundJump='ARP';navigateWorkspace('sound');
  // The initiating button disappears. Move focus to the selected firmware ARP section,
  // letting the browser reveal it in the portrait Sound scroller.
  $('other-view')?.querySelector?.('.daw-sound .fw-section.current .fwc[data-param]')?.focus?.();
  return;
 }
 selectSynthSequence(true);
});
$('other-view').addEventListener('click',event=>{
 if(event.target.id!=='return-draft-roll'||view!=='sound'||draftArpPart!==$('part').value)return;
 navigateWorkspace('roll');
 const arp=$('open-synth-sequence');
 (arp&&!$('synth-sequence-nav').hidden?arp:scroll).focus({preventScroll:true});
});
$('return-bass-roll')?.addEventListener('click',()=>selectSynthSequence(false));
const typedSynthView=createSynthView({link:()=>remoteLink,onChange:state=>{
 confirmedTyped=state;
 if(view==='roll'){renderSequenceSynth();return;}
 const root=view==='sound'?$('other-view'):null;
 if(!root)return;
 const focus=root.contains(document.activeElement)?document.activeElement?.dataset.liveTypedSynth:undefined,top=root.scrollTop;
 other();
 root.scrollTop=top;
 if(focus!==undefined)root.querySelector(`[data-live-typed-synth="${focus}"]`)?.focus({preventScroll:true});
}});
function retireTypedSynthView(){
 typedSlot=null;
 confirmedTyped={phase:'unsupported'};
 synthSequenceOpen=false;
 typedSynthView.close();
 renderSequenceSynth();
}
function syncTypedSynthView(){
 if(disposed)return;
 const wanted=view==='sound'||view==='roll'&&!!(remoteLink?.hello()?.caps&CAP.TYPED_SYNTH);
 const slot=remoteLink?.connected()&&wanted?soundSlot():-1;
 if(typedSlot===slot){renderSequenceSynth();return;}
 typedSlot=slot;
 confirmedTyped={phase:'unsupported'};
 typedSynthView.close();
 renderSequenceSynth();
 if(slot>=0)typedSynthView.open(slot);
}
function typedSynthSoundSection(){
 if(typedSlot!==soundSlot())return null;
 return renderSynthEditor({...confirmedTyped,slot:typedSlot});
}
let clipView={source:'draft',mode:'draft',firmware:null};
const liveClips=createLiveClips({link:()=>remoteLink,onChange:next=>{
 if(view!=='patterns'||disposed)return;
 clipView=next;other();
}});
window.addEventListener('pagehide',liveClips.close);
window.addEventListener('pageshow',event=>{if(event.persisted&&view==='patterns')liveClips.activate();});
remoteLink=mountDnr3Link({onChange:()=>{
 if(view==='locks'){cancelParameters();other();}
 if(remoteLink?.connected()&&draftArpPart!==null){draftArpPart=null;if(view==='sound')other();}
 syncEditScope();
}});
remoteLink.onState(syncConnectionMix);
remoteLink.onState(syncEngineNames);
remoteLink.onState(()=>{if(view==='sound'&&soundSlot()<0){parameterGesture.cancel();other();}});
remoteLink.onState(()=>void refreshPatternLabel());
remoteLink.onNotify(event=>{
 if(event.gap){void refreshPatternLabel();return;}
 if(event.kind===NOTIFY_KIND.CUE||event.kind===NOTIFY_KIND.PATTERN){
  patternReadGeneration=(patternReadGeneration??0)+1;
  activePatternByPart=event.fields.ppat;
  syncPartTitle();
 }
});
remoteLink.onState(()=>{if(view==='patterns'&&!disposed)liveClips.activate();});
remoteLink.onNotify(liveClips.notify);
remoteLink.onState(syncChicagoView);
syncTypedSynthView();
function handleLiveSynthControl(event){
 const control=event.target;
 if(control.dataset.liveTypedSynth!==undefined){
  const id=Number(control.dataset.liveTypedSynth),confirmed=confirmedTyped.rows?.find(r=>r.id===id);
  if(!confirmed)return;
  const action=control.dataset.liveTypedAction==='1',offset=control.tagName==='SELECT'?0:confirmed.presentation?.offset??0;
  const value=action?1:(control.tagName==='SELECT'?Number(control.value):control.valueAsNumber)-offset;
  if(!action)control.value=String(confirmed.value+offset);
  const sequence=view==='roll'&&synthSequenceOpen;
  const section=sequence?'sequence':'sound';
  const routeValid=(view==='sound'||sequence)&&(!confirmedTyped.typed||section===(confirmed.presentation?.section??'sound'));
  if(routeValid&&typedSlot===soundSlot()&&!confirmedTyped.busy&&Number.isInteger(value))void typedSynthView.write(id,value);
  return;
 }
}
$('live-synth-sequence')?.addEventListener('change',handleLiveSynthControl);
$('other-view').addEventListener('click',e=>{if(e.target.dataset.liveTypedAction==='1')handleLiveSynthControl(e);});
$('other-view').addEventListener('change',event=>{
 const control=event.target;
 if(control.dataset.liveTypedSynth!==undefined){handleLiveSynthControl(event);return;}
 if(control.dataset.liveChicago===undefined)return;
 const index=Number(control.dataset.liveChicago),value=Number(control.value);
 const confirmed=confirmedChicago.rows?.find(row=>row.parameter===index);
 if(!confirmed)return;
 control.value=String(confirmed.value);
 if(!confirmedChicago.busy)void chicagoView.write(index,value);
});
bindDevicePerformance(remoteLink);
var liveWasActive=false;
if(document.body)liveBassRoll=mountBassRoll(document.body,remoteLink,()=>$('part').value,()=>{syncHistory();const on=liveRoll();if(on||liveWasActive){if(!$('roll-view').hidden)paintNotes();if(on&&!liveWasActive)revealSelectedNote(current()??notes()[0]);}liveWasActive=on;});
// Fit the pattern once layout has settled, and again when the screen turns.
if(typeof requestAnimationFrame==='function')requestAnimationFrame(()=>{fitted=false;if(view==='roll'&&!synthSequenceOpen)paintNotes();});
if(typeof window!=='undefined'&&window.addEventListener)window.addEventListener('resize',()=>{fitted=false;if(view==='roll'&&!synthSequenceOpen)paintNotes();});

// The Web lane stages the qualified shared runtime under /emu/. No fallback
// simulator is substituted when that deployment is unavailable.
const localInstrument=createLocalInstrument({
 load:async options=>{const baseURL=new URL('../emu/',import.meta.url);const {loadNativeSession,createNativeControlProvider,createNativeSoundProvider}=await import(new URL('native-session.mjs',baseURL).href);nativeProviderFactory=createNativeControlProvider;nativeSoundFactory=createNativeSoundProvider;return loadNativeSession({...options,baseURL});},
 attach:attachEnvelopeObserver,status,onState:phase=>{localInstrumentPhase=phase;if(phase!=='running'){retireNativeSound();}if(['mix','sound'].includes(view))other();}
});


function bindDevicePerformance(link) {
 const rec=$('rec'), play=$('play'), stop=$('stop');
 if(!rec||!play||!stop)return;
 const liveVoices=new Map(), parts=['drum909','drum808','chicago','miami','breaks'];
 let generation=0, recordState=null, pending=false, intent=null, poll=null;
 function showRecord(value) {
  recordState=value;
  rec.disabled=value===null||pending;
  rec.title=value===null?'Record unavailable without compatible firmware':'Record';
  rec.setAttribute('aria-pressed',String(value===1));
 }
 async function updateRecord(command=2) {
  if(!(link.hello()?.caps&CAP.RECORD))return;
  if(pending){if(command!==2){intent=command;rec.disabled=true;}return;}
  const g=generation;
  pending=true;
  if(command!==2)rec.disabled=true;
  try {
   const live=await link.record(2);
   if(g===generation&&live!==null) {
    const value=command===2||live===command?live:await link.record(command);
    if(g===generation)recordState=value;
   }
  } catch {
   if(g===generation)recordState=null;
  } finally {
   if(g===generation){
    pending=false;
    const next=intent;intent=null;
    showRecord(recordState);
    if(next!==null&&recordState!==null&&next!==recordState)void updateRecord(next);
   }
  }
 }
 function showPlaying(value) {
  play.setAttribute('aria-pressed',String(value===1));
  if(value===1)playhead.start();else playhead.stop();
 }
 async function moveTransport(action) {
  if(!link.connected())return;
  if(!(link.hello()?.caps&CAP.TRANSPORT))return;
  try {
   const value=await link.transport(action);
   if(value===0||value===1)showPlaying(value);
  } catch { status('Firmware did not confirm transport'); }
 }
 function clearVoice(key) {
  const hit=liveVoices.get(key);
  if(!hit)return;
  clearTimeout(hit.timer);
  hit.element.classList.remove('device-voice');
  if(hit.element.dataset.deviceVoiceNote===String(hit.note))delete hit.element.dataset.deviceVoiceNote;
  liveVoices.delete(key);
 }
 function reflectVoice({part,note,velocity}) {
  const name=parts[part];
  if(!name||!link.connected())return;
  const key=part+':'+note;
  if(!velocity){clearVoice(key);return;}
  const selectedPart=$('part').value===name;
  let target=null;
  if(selectedPart&&part<2){
   const row=document.querySelector(`[data-drum-row-note="${note}"]`);
   target=row?.querySelector('.seq-channel-info')??row;
  } else if(selectedPart&&part===4&&note>=12&&note<44) {
   target=document.querySelector(`[data-break-slice="${note-11}"]`);
  } else if(selectedPart&&(part===2||part===3)) {
   target=document.querySelector(`#pitch-rail [data-key-note="${note}"]`);
  }
  target??=document.querySelector(`[data-engine="${name}"]`);
  if(!target)return;
  clearVoice(key);
  for(const [other,hit] of liveVoices)if(hit.element===target)clearVoice(other);
  target.dataset.deviceVoiceNote=String(note);
  target.classList.add('device-voice');
  const timer=part===2||part===3?null:setTimeout(()=>clearVoice(key),230);
  liveVoices.set(key,{timer,element:target,note});
 }
 function syncSession() {
  ++generation;
  pending=false;intent=null;
  showRecord(null);
  clearInterval(poll);
  for(const key of liveVoices.keys())clearVoice(key);
  // Transport is inactive until Live: Draft never pretends to play the instrument.
  play.disabled=stop.disabled=!link.connected()||!(link.hello()?.caps&CAP.TRANSPORT);
  play.title='Play';stop.title='Stop';
  play.closest?.('.transport')?.setAttribute('data-live',String(link.connected()));if(document.body?.dataset)document.body.dataset.live=String(link.connected());
  if(!link.connected()){showPlaying(0);if($('bar-beat'))$('bar-beat').textContent='1.1';}
  else {
   const g=generation;
   void link.readTransport().then(value=>{if(g===generation&&(value===0||value===1))showPlaying(value);}).catch(()=>{});
   if(link.hello()?.caps&CAP.RECORD){
    void updateRecord();
    poll=setInterval(()=>{if(!document.hidden)void updateRecord();},300);
   }
  }
  status();
 }
 rec.onclick=()=>{if(recordState!==null)void updateRecord(recordState===1?0:1);};
 play.onclick=()=>void moveTransport(1);
 stop.onclick=()=>void moveTransport(0);
 link.onState(syncSession);
 link.onNotify(event=>{
  if(event.gap)for(const key of liveVoices.keys())clearVoice(key);
  if(event.kind===NOTIFY_KIND.VOICE)reflectVoice(event.fields);
  else if(event.kind===NOTIFY_KIND.TRANSPORT)showPlaying(event.fields.playing);
 });
 $('part').addEventListener('change',()=>{for(const key of liveVoices.keys())clearVoice(key);});
 window.addEventListener('pagehide',()=>{clearInterval(poll);void link.disconnect();});
 syncSession();
}

// ---- DnBOX Remote: connection, drum steps, BREAK steps, tempo, keybed, double-tap reset ----
var remoteLink=remoteLink??null;
var liveDrums206=createLiveDrumPages({currentClient:()=>remoteLink?.drumClient(),changed:()=>{if(view==='drums')other();}});
remoteLink?.onState(()=>{if(view==='drums')other();else liveDrums206.close();});
function liveDrumLane(kit,page,rows,busy){
 const names=DRUM_VOICES[kit], labels=names.map(([voice],i)=>'<option value="'+i+'"'+(i===drumVoice?' selected':'')+'>'+esc(voice)+'</option>').join('');
 return '<div class="live-drum-velocity" aria-label="Firmware step velocity"><label>Velocity <select data-drum-lane-voice aria-label="Velocity voice">'+labels+'</select></label><div class="live-drum-values">'+
 Array.from({length:PAGE_STEPS},(_,i)=>{
  const group=rows?.[drumVoice]?.[i],step=page*PAGE_STEPS+i;
  if(!group?.on)return '<span class="live-drum-velocity-empty" aria-hidden="true"></span>';
  const raw=group.vel,shown=raw===0?'Default':raw;
  return '<label class="live-drum-velocity-point" style="--v:'+raw/126+'"><input type="range" aria-label="Step '+(step+1)+' velocity" aria-valuetext="'+shown+
   '" data-drum-velocity="'+step+'" data-drum-lane-value="'+raw+'" min="0" max="126" value="'+raw+'"'+(busy?' disabled':'')+'><output>'+shown+'</output></label>';
 }).join('')+'</div></div>';
}
function drumPageHTML(kit){
 const ui=drumSeq(kit),live=liveDrums206?.select(kit==='808'?1:0,ui.page);
 if(!live)return '<p class="drum-source sr-only" data-drum-source="draft">Draft</p>'+drumsWithLane(kit);
 const {page,busy,pat,rows,error,values}=live,length=values?values.R_DLEN+1:null;
 const header='<p class="drum-source'+(error||pat===null||busy?'':' sr-only')+'" role="status" data-drum-source="firmware">'+(error?'Not read: '+esc(error):pat===null?'Reading…':'P'+(pat+1)+(busy?' · reading…':''))+'</p>';
 const nav=renderDrumNav({page,params:ui.params,length});
 const accents=Array.from({length:PAGE_STEPS},(_,i)=>!!rows?.[11]?.[i]?.on);
 const grid=renderFunkyBeatsDrums({kit,notes:[],endSample:trace.endSample,offset:page*PAGE_STEPS,length,accents,live,selected:drumVoice}).replace(/<\/div>$/,liveDrumLane(kit,page,rows,busy)+'</div>');
 if(ui.params)return header+nav+(values?(busy?'<fieldset disabled>':'<fieldset>')+renderDrumParams({kit,values})+'</fieldset>':'')+grid;
 return header+nav+grid;
}
function drumPart(){const p=$('part')?.value;return p==='drum909'||p==='drum808';}
function accentsFor(kit){accentsFor.s??={'909':Array(64).fill(false),'808':Array(64).fill(false)};return accentsFor.s[kit];}
function drumSeq(kit){drumSeq.s??={};return drumSeq.s[kit]??={page:0,params:false,values:{},extra:DRUM_VOICES[kit].map(()=>Array(64).fill(false))};}
function seqShared(){return seqShared.s??={};}
function drumValues(kit){const d=optionDefaults(drumOptions());return {...d,...seqShared(),...drumSeq(kit).values};}
function editDrumOption(kit,pref,value){
 if(supportsDrumPages(remoteLink?.drumClient()))void liveDrums206.setOption(kit==='808'?1:0,pref,value);
 else setDrumOption(kit,pref,value);
}
function setDrumOption(kit,pref,v){const o=drumOptions().find(x=>x.pref===pref);if(!o||!Number.isInteger(v)||v<0||v>o.max)return;const store=o.scope==='part'?drumSeq(kit).values:seqShared(),before=store[pref];const apply=x=>{if(x===undefined)delete store[pref];else store[pref]=x;if(view==='drums')other();};if((before??o.default)===v)return;apply(v);timeline.record({label:o.label,undo:()=>apply(before),redo:()=>apply(v)});status(o.label+' · '+formatOption(o,v));}
function toggleExtraStep(kit,voice,step){const st=drumSeq(kit),row=st.extra[voice];if(!row||step<PAGE_STEPS||step>=64)return;const apply=on=>{row[step]=on;if(view==='drums')other();};const before=row[step];apply(!before);timeline.record({label:'Step',undo:()=>apply(before),redo:()=>apply(!before)});}
const sendEdit=edit=>{if(remoteLink?.connected())void remoteLink.send(edit);};
function toggleAccent(track,step){const kit=track==='drum808'?'808':'909',a=accentsFor(kit),apply=v=>{a[step]=v;if(view==='drums')other();};const before=a[step];apply(!before);timeline.record({label:'Accent',undo:()=>apply(before),redo:()=>apply(!before)});}
function sendParameter(c){if(view==='mix'||view==='sound'||!remoteLink?.connected()||!c||!Number.isInteger(Number(c.after)))return;const pref=prefFromId(c.id);if(pref)sendEdit(paramEdit(pref,Number(c.after)));}
var bassPresets=[0,0],bassPick=[null,null];
function choosePreset(slot,pick){
 const bank=soundBanks[slot], item=presetBanksFor(bank)?.[pick.bank]?.presets[pick.preset];if(!item)return;
 clearSoundEdit();
 bassPick[slot]=pick;const number=presetFirmwareIndex(bank,pick);
 if(number!==null)bassPresets[slot]=number;
 other();status(number===null?'Preset metadata only · not sent':'Draft preset selected · not sent');
}
function bassValues(slot){bassValues.s??=[new Map(),new Map()];return bassValues.s[slot];}
$('other-view').addEventListener('change',e=>{const t=e.target;const key=t.dataset.firmwarePref;if(key===undefined)return;const slot=soundSlot(),v=Number(t.value),pref=prefFromId(key);if(slot<0||!Number.isInteger(v)||!pref)return;const m=bassValues(slot),before=m.get(key);const apply=x=>{if(x===undefined)m.delete(key);else m.set(key,x);if(view==='sound')other();};apply(v);timeline.record({label:t.getAttribute('aria-label')||'Sound',undo:()=>apply(before),redo:()=>apply(v)});});
$('other-view').addEventListener('input',e=>{const t=e.target;if(t.dataset.firmwarePref===undefined)return;const shown=firmwareValue(t.dataset.firmwarePref,Number(t.value),t.dataset.firmwareEngine)??t.value;t.setAttribute('aria-valuetext',shown);const out=t.closest('.funkybeats-typed-unit')?.querySelector('[data-param-value]');if(out)out.textContent=shown;});
remoteLink?.onState(()=>{if(!$('break-sequence')?.hidden){breakEditor?.paint();void breakSteps.refresh();syncHistory();}});
{
 const root=document.querySelector('.tempo-ctl'),display=$('tempo');
 if(root?.querySelectorAll&&display){
  const fe=FIRMWARE_ENGINES, [min,max]=fe.tempoRange, dialog=$('tempo-dialog'), field=$('tempo-entry');
  const control=tempoControl=mountTempoControl({root,display,badge:$('tempo-state'),link:remoteLink,
   initial:fe.defaultTempo,defaultBpm:fe.defaultTempo,min,max,onOpen:value=>{
    if(!dialog?.showModal)return;
    field.min=min;field.max=max;field.value=value;
    dialog.showModal();
   }});
  if(dialog?.showModal){
   remoteLink.onState(()=>{if(dialog.open)dialog.close();});
   $('tempo-dialog-reset').onclick=()=>{if(!dialog.open)return;control.set(fe.defaultTempo);dialog.close();display.focus();};
   dialog.addEventListener('submit',event=>{
    if(dialog.open&&event.submitter?.value==='set')control.set(field.valueAsNumber);
   });
  }
 }
}

if($('pitch-rail')?.style&&scroll)mountKeybedScroll({rail:$('pitch-rail'),scroll,row:()=>row,onTap:note=>{const part=$('part').value;if(!remoteLink?.connected()||!['chicago','miami'].includes(part))return;const on=padOn(part,note,100);if(on.ok){remoteLink.sendMidi(on.bytes);setTimeout(()=>{const off=padOff(part,note);if(off.ok)remoteLink.sendMidi(off.bytes);},250);}}});
if(document.body)mountResetGesture({root:document.body,onReset:r=>{if(r.kind==='range'){applyRangeReset(r.el,r.value);return;}const inDrums=!!r.el.closest('#drum-lane'),list=inDrums?drumLaneNotes():notes(),groups=stepGroups(list,trace.endSample),group=groups[r.step];if(!group?.notes.length)return;cancelStepLane();for(const n of groups.flatMap(g=>g.notes))laneBases.set(n.id,laneBases.get(n.id)??n.note);const id=-77;if(laneGesture.begin(id,group,laneKind(),{groups})){selected=group.notes[0].id;laneGesture.preview(id,laneDefault(laneKind()),r.step);laneGesture.end(id);}}});


// Drum step pages, the parameter page and its options (before the generic other-view handlers).
{const kitOf=()=>$('part').value==='drum808'?'808':'909';
$('other-view').addEventListener('click',e=>{const b=e.target.closest?.('button');if(!b||view!=='drums')return;const kit=kitOf(),st=drumSeq(kit);
 if(b.dataset.voiceSteps!==undefined){e.stopPropagation();openVoiceSteps();return;}
 if(b.dataset.firmwareStep!==undefined){e.stopPropagation();void liveDrums206.toggle(kit==='808'?1:0,Number(b.dataset.firmwareTrack),Number(b.dataset.firmwareStep));return;}
 if(b.dataset.drumPage!==undefined){st.page=Number(b.dataset.drumPage);st.params=false;}
 else if(b.dataset.drumParams!==undefined){st.params=!st.params;}
 else if(b.dataset.seqOpt!==undefined){editDrumOption(kit,b.dataset.seqOpt,Number(b.dataset.seqValue));e.stopPropagation();return;}
 else if(b.dataset.drumStep!==undefined&&b.dataset.drumVoice!==undefined){toggleExtraStep(kit,Number(b.dataset.drumVoice),Number(b.dataset.drumStep));e.stopPropagation();status();return;}
 else return;
 e.stopPropagation();other();},true);
$('other-view').addEventListener('input',e=>{const t=e.target;if(t.dataset?.seqOpt===undefined||t.tagName!=='INPUT')return;e.stopPropagation();if(supportsDrumPages(remoteLink?.drumClient()))return;const o=drumOptions().find(x=>x.pref===t.dataset.seqOpt),cell=t.closest('.seq-opt'),out=cell?.querySelector('output');if(o&&out){const v=Number(t.value);out.textContent=formatOption(o,v,$('part').value==='drum808'?1:0);t.setAttribute('aria-valuetext',out.textContent);const g=cell.querySelector('[data-glyph-fn]');if(g)setGlyphValue(g,o.max?v/o.max:0);}},true);
$('other-view').addEventListener('change',e=>{
 const t=e.target;
 if(t.dataset?.drumLaneVoice!==undefined){if(view==='drums'){drumVoice=Number(t.value);other();$('other-view').querySelector('[data-drum-lane-voice]')?.focus();}return;}
 if(t.dataset?.drumVelocity!==undefined){const value=Number(t.value);t.value=t.dataset.drumLaneValue;void liveDrums206.setVelocity(kitOf()==='808'?1:0,drumVoice,Number(t.dataset.drumVelocity),value);return;}
 if(t.dataset?.seqOpt===undefined||t.tagName!=='INPUT')return;e.stopPropagation();editDrumOption(kitOf(),t.dataset.seqOpt,Number(t.value));},true);}

// Transport position and sounding voices are separate facts. VOICE has no step
// or trigger source, so a confirmed note flashes its voice row, not an inferred
// sequencer cell. Chance, mute, and an unrelated manual hit do not mark steps.
var fwPositions,fwLastStep,fwRows;
function syncTransportPosition(){
 const output=$('bar-beat');
 if(!output)return;
 const part=trackOf($('part')?.value), step=fwPositions?.[part?.index];
 const confirmed=Number.isInteger(step)&&step>=0&&step<64;
 output.textContent=remoteLink?.connected()
  ? (confirmed?(Math.floor(step/16)+1)+'.'+(Math.floor(step%16/4)+1):'—')
  : '1.1';
}
function fwClearColumns(){
 for(const c of document.querySelectorAll('.fw-drum-grid .ph,.break-on.ph'))c.classList.remove('ph');
}
function fwColumns(steps){
 fwClearColumns();
 if(!steps)return;
 const slot=$('part')?.value==='drum909'?0:$('part')?.value==='drum808'?1:-1;
 if(view==='drums'&&slot>=0&&steps[slot]<64){
  for(const c of $('other-view').querySelectorAll('.fw-drum-grid [data-col="'+steps[slot]+'"]'))c.classList.add('ph');
 }
 if($('part')?.value==='breaks'&&steps[4]<64)$('break-sequence')?.querySelector('[data-break-on="'+steps[4]+'"]')?.classList.add('ph');
}
function fwAnimate(state){
 if(typeof document.querySelectorAll!=='function')return;
 const play=$('play');
 if(remoteLink?.connected()){
  if(fwPositions)fwColumns(fwPositions);
  return;
 }
 const phase=state?state.position%4/4:0;
 if(play?.classList){play.classList.toggle('beat',!!state&&1+Math.floor(phase*32)<=4);play.dataset.fwPlayColour=playColour(!!state,phase);}
 if(!state){fwClearColumns();fwLastStep=null;return;}
 const abs=state.bar*16+state.step;if(abs===fwLastStep)return;fwLastStep=abs;
 fwColumns([abs%(drumValues('909').R_DLEN+1),abs%(drumValues('808').R_DLEN+1),127,127,abs%16]);
}
function fwProtocol(event){
 if(event.kind===NOTIFY_KIND.POSITION){
  fwPositions=event.fields.step_pos;
  fwColumns(fwPositions);
  const step=fwPositions[0];
  syncTransportPosition();
  const playing=$('play')?.getAttribute('aria-pressed')==='true';
  $('play')?.classList.toggle('beat',playing&&step<64&&step%4===0);
  if($('play'))$('play').dataset.fwPlayColour=playColour(playing,step<64?step%4/4:0);
 }
 if(event.kind!==NOTIFY_KIND.VOICE||event.fields.velocity<=0||view!=='drums')return;
 const {part,note}=event.fields;
 const kit=$('part')?.value==='drum909'?0:$('part')?.value==='drum808'?1:-1;
 if(part!==kit||!Number.isInteger(note)||note<0||note>127)return;
 const cell=$('other-view')?.querySelector('.fw-drum-grid [data-drum-row-note="'+note+'"]');
 if(!cell)return;
 fwRows??=new Map();
 cell.classList.add('fired');
 clearTimeout(fwRows.get(cell));
 fwRows.set(cell,setTimeout(()=>{cell.classList.remove('fired');fwRows.delete(cell);},firedWindowMs(tempoFrom($('tempo')?.textContent))));
}
if(document.documentElement?.style?.setProperty)for(const[k,v]of Object.entries(fwCssVars()))document.documentElement.style.setProperty(k,v);
for(const[id,svg]of[['play',playIconSvg()],['stop',stopIconSvg()],['rec',recIconSvg()]]){
 const b=$(id);if(b?.insertAdjacentHTML&&!b.querySelector?.('.fw-transport'))b.insertAdjacentHTML('afterbegin',svg);
}
remoteLink?.onNotify(fwProtocol);
remoteLink?.onState(()=>{
 fwPositions=null;fwLastStep=null;
 syncTransportPosition();
 $('play')?.classList.remove('beat');fwClearColumns();
 if(fwRows)for(const[row,timer]of fwRows){clearTimeout(timer);row.classList.remove('fired');}
 fwRows?.clear();
});
if(typeof document.addEventListener==='function'){
 const release=()=>{for(const c of document.querySelectorAll('.fw-drum-grid .held'))c.classList.remove('held');};
 document.addEventListener('pointerdown',e=>{const c=e.target?.closest?.('.fw-drum-grid .seq-step');if(c&&!c.disabled&&!c.classList.contains('beyond'))c.classList.add('held');},true);
 document.addEventListener('pointerup',release,true);document.addEventListener('pointercancel',release,true);
}

// ---- DAW input map (approved 2026-12-01). Keys, wheel and double-click on top of the existing
// Draft gestures and history; no new device I/O (edits reach the instrument only through the
// existing recordParameter → sendParameter path, and only when Live). ----
{
 const typing=t=>!!t?.closest?.('input:not([type=range]):not([type=checkbox]),select,textarea,[contenteditable="true"]');
 const baselineOf=(id,s)=>id.startsWith('fwd/')?Math.min(s.max,Math.max(0,firmwareParam(id.slice(4))?.default??0)):id===wearId?64:(parameterBaseline.get(id)?.value??s.value);
 const nudge=(t,dir,fine)=>{const s=findSpec(t.dataset.param,t.dataset.paramOccurrence);if(!s)return;const big=fine?s.step:Math.max(s.step,Math.round((s.max-s.min)/64/s.step)*s.step);const v=Math.max(s.min,Math.min(s.max,s.value+dir*big));if(v===s.value)return;recordParameter({id:s.id,label:s.label,before:s.value,after:v,revision:partSoundOwner(t)});showParameter(s.id,v,s);status();};
 const reset=t=>{const s=findSpec(t.dataset.param,t.dataset.paramOccurrence);if(!s)return;const v=baselineOf(s.id,s);if(v===s.value)return;recordParameter({id:s.id,label:s.label,before:s.value,after:v,revision:partSoundOwner(t)});showParameter(s.id,v,s);status();};
 const markSection=sec=>{const root=sec?.closest?.('#other-view,#break-sequence'),all=[...(root?.querySelectorAll?.('[data-fw-section]')??[])];if(!sec||!all.length)return;all.forEach(x=>x.classList.toggle('current',x===sec));if(root.id==='break-sequence')breakGenSection=all.indexOf(sec);else if(view==='sound')soundSection=all.indexOf(sec);};
 const stepSection=dir=>{const all=[...($('other-view')?.querySelectorAll?.('[data-fw-section]')??[])];if(!all.length)return false;let i=all.findIndex(x=>x.classList.contains('current'));i=Math.max(0,Math.min(all.length-1,(i<0?0:i)+dir));markSection(all[i]);all[i].scrollIntoView?.({block:'nearest'});all[i].querySelector('[data-param],button')?.focus({preventScroll:true});return true;};
 for(const pr of [$('other-view'),$('break-sequence')].filter(Boolean)){pr.addEventListener('pointerdown',e=>markSection(e.target.closest?.('[data-fw-section]')));
 pr.addEventListener('focusin',e=>markSection(e.target.closest?.('[data-fw-section]')));}
 // A press can re-render the card, so dblclick may land on a fresh node: remember the card that was pressed.
 let pressedCard=null;for(const pr of [$('other-view'),$('break-sequence')].filter(Boolean)){pr.addEventListener('pointerdown',e=>{const t=e.target.closest?.('[data-param]');pressedCard=t?{id:t.dataset.param,occ:t.dataset.paramOccurrence}:null;},true);
 pr.addEventListener('dblclick',e=>{let t=e.target.closest?.('[data-param]');if((!t||!t.isConnected)&&pressedCard)t=[...pr.querySelectorAll('[data-param]')].find(x=>x.dataset.param===pressedCard.id&&x.dataset.paramOccurrence===pressedCard.occ)??null;if(!t||t.dataset.nativeParam||pr===$('other-view')&&['sound','mix','drums'].includes(view))return;e.preventDefault();reset(t);});}
 $('other-view').addEventListener('click',e=>{
  const v=e.target.closest?.('[data-sound-voice]');if(v){const n=Number(v.dataset.soundVoice);if(Number.isInteger(n)&&n>=0&&n<11){clearSoundEdit();soundSection=0;drumVoice=n;other();$('other-view').querySelector('[data-sound-voice="'+n+'"]')?.focus({preventScroll:true});}return;}
  const r=e.target.closest?.('button[data-select-voice]');
  if(r){
   const voice=Number(r.dataset.selectVoice);
   if(voice<VOICE_NAMES['909'].length&&voice!==drumVoice){drumVoice=voice;other();}
   openVoiceSteps(voice,`[data-select-voice="${voice}"]`);
  }
 });
 document.addEventListener('wheel',e=>{
  if(e.ctrlKey){if(e.target.closest?.('#roll-scroll')&&$('zoom')){e.preventDefault();const z=$('zoom'),v=Math.max(1,Math.min(4,Number(z.value)+(e.deltaY<0?.25:-.25)));if(String(v)!==z.value){z.value=String(v);z.dispatchEvent(new Event('input',{bubbles:true}));z.dispatchEvent(new Event('change',{bubbles:true}));}}return;}
  const t=e.target.closest?.('#other-view [data-param],#break-sequence [data-param]');if(!t||t.dataset.nativeParam||!e.deltaY)return;e.preventDefault();nudge(t,e.deltaY<0?1:-1,e.shiftKey);
 },{passive:false});
 // DAW map: the overflow closes whenever a dialog opens (Review, Open, Connect...); focus then returns to its toggle.
 if(typeof MutationObserver==='function'&&moreActions)new MutationObserver(()=>{if(moreActions.open&&document.querySelector('dialog[open]'))closeMoreActions(false);}).observe(document.body,{subtree:true,attributes:true,attributeFilter:['open']});
 const connectionResult=$('connection-result');
 document.addEventListener('pointerdown',e=>{
  if(!connectionResult||connectionResult.hidden||connectionResult.contains(e.target)||e.target.closest?.('#connect'))return;
  // Let the clicked control take focus after returning it from Close.
  if(connectionResult.contains(document.activeElement))$('close-connection').click();
  else connectionResult.hidden=true;
 },true);
 const help=$('help-sheet');if(help&&$('help-body'))$('help-body').innerHTML=helpHtml();
 let helpHold=null,helpByHold=false;
 const openHelp=modal=>{if(!help||help.open)return;closeMoreActions(false);if(modal&&help.showModal)help.showModal();else help.setAttribute('open','');};
 const closeHelp=()=>{if(help?.open){help.close?.();help.removeAttribute('open');}};
 $('open-help')?.addEventListener('click',()=>openHelp(true));
 document.addEventListener('keyup',e=>{if(e.key==='h'||e.key==='H'){clearTimeout(helpHold);helpHold=null;if(helpByHold){helpByHold=false;closeHelp();}}});
 document.addEventListener('keydown',e=>{
  if(e.defaultPrevented)return;
  const mod=e.metaKey||e.ctrlKey,inDialog=e.target.closest?.('dialog[open]');
  if(e.key==='Escape'&&!inDialog&&connectionResult&&!connectionResult.hidden){
   e.preventDefault();
   $('close-connection').click();
   return;
  }
  if(inDialog)return;
  if(mod&&!e.altKey&&(e.key==='z'||e.key==='Z'||e.key==='y')){if(typing(e.target)&&e.target.type!=='range')return;e.preventDefault();performHistory(e.key==='y'||e.shiftKey);return;}
  if(mod&&(e.key==='c'||e.key==='v')&&e.target.closest?.('#roll-scroll')){e.preventDefault();$(e.key==='c'?'copy':'paste')?.click();return;}
  if(mod||e.altKey||typing(e.target))return;
  if(e.key===' '||e.code==='Space'){if(e.target.closest?.('button,a,summary,[role=slider]'))return;/* Space is transport only when Live; in Draft a focused button keeps its own Space. */if(e.shiftKey){if(!$('rec').disabled){e.preventDefault();$('rec').click();}return;}if(!remoteLink?.connected()||$('play').disabled)return;e.preventDefault();($('play').getAttribute('aria-pressed')==='true'?$('stop'):$('play')).click();return;}
  if(e.key==='r'||e.key==='R'){if(!$('rec').disabled){e.preventDefault();$('rec').click();}return;}
  if(e.key==='/'||e.key==='?'){e.preventDefault();openHelp(true);return;}
  if((e.key==='h'||e.key==='H')&&!e.repeat){helpHold=setTimeout(()=>{helpByHold=true;openHelp(false);},350);return;}
  if(/^[1-5]$/.test(e.key)){const t=TRACKS[Number(e.key)-1];if(t&&$('part').value!==t.part){e.preventDefault();cancelParameters();selectTrack(t.part);}return;}
  if(['[',']'].includes(e.key)||(['PageUp','PageDown'].includes(e.key)&&!e.target.closest?.('#roll-scroll'))){if(stepSection(e.key==='['||e.key==='PageUp'?-1:1))e.preventDefault();return;}
  if(['ArrowUp','ArrowDown','ArrowLeft','ArrowRight'].includes(e.key)&&!e.target.closest?.('#roll-scroll')&&e.target!==document.body){if(moveFocus(document.body,e.target,e.key))e.preventDefault();}
 });
}

restoreWorkspaceFromURL();
