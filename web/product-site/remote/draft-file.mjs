import {emptyBreakSequence,validateBreakSequence} from './break-sequence.mjs';
import{MAX_DRAFT_ID,V1_DRAFT_SOURCES,V2_DRAFT_SOURCES}from'./draft-identity.mjs';
// Explicit LOCAL example-draft file, not an instrument project, preset, engine or MIDI format.
import{notesFromTrace}from'./model.mjs';
import{chanceDomain,ARRANGEMENT_ROW_LIMIT}from'./sequence.mjs';
import{bankValues,engineFor,firmwareOnlyBank,presetBanksFor,presetFirmwareIndex,publicName}from'./bass-engines.mjs';
import{FIRMWARE_LABELS,firmwarePages,firmwareParam,identityOf}from'./firmware-labels.mjs';
import{DRUM_VOICES}from'./funkybeats-view.mjs';
import{drumOptions,PAGE_STEPS}from'./drum-options.mjs';
const clone=x=>structuredClone(x),same=(a,b)=>JSON.stringify(a)===JSON.stringify(b),int=(x,min,max)=>Number.isSafeInteger(x)&&x>=min&&x<=max;
const TRACKS=['chicago','miami','drum909','drum808','breaks'],VIEWS=['roll','drums','locks','sound','mix','patterns','song','files'];
const V1_BANKS=['CHICAGO','MIAMI','JUNO'],DEFAULT_BANKS=['CHICAGO','MIAMI'];
const V1_SCHEMA='dnbox-local-workspace-draft/1',SCHEMA='dnbox-local-workspace-draft/2',KIND='local-preview-only',MOTION='Bass B / MIAMI / CARRIER / WAVE',MAX_BYTES=4*1024*1024;
const KITS=['909','808'],DRUM_STEPS=64,DEFAULT_TEMPO=125;
const PART_OPTIONS=drumOptions().filter(option=>option.scope==='part'),SHARED_OPTIONS=drumOptions().filter(option=>option.scope!=='part');
// v1 stored no kit hits or accents, overrides, presets, slot values, or local BPM.
const defaultLocal=()=>({firmwareParameters:[],bassValues:[[],[]],bassPresets:[{index:0,pick:null},{index:0,pick:null}],drums:{'909':{accents:[],hits:[],options:{}},'808':{accents:[],hits:[],options:{}}},drumShared:{},tempo:DEFAULT_TEMPO});
function fail(message){throw Error(String(message));}
function keys(value,required,optional=[]){if(!value||typeof value!=='object'||Array.isArray(value)||required.some(k=>!Object.hasOwn(value,k))||Object.keys(value).some(k=>!required.includes(k)&&!optional.includes(k)))fail('unknown or missing fields');}
function array(value,max,min=0){if(!Array.isArray(value)||value.length<min||value.length>max)fail('array bound');}
function draftFirmwareSpec(id){
 if(typeof id!=='string'||!id.startsWith('fwd/'))return null;
 const ref=id.slice(4),kind=Number(ref.split(':')[0]);
 // The draft stores loops, engine and preset selections in their own fields.
 if([12,41,42,43].includes(kind)||!Object.hasOwn(FIRMWARE_LABELS.params,ref))return null;
 const control=firmwareParam(ref);
 if(!control||control.max<=0)return null;
 const engine=ref.split('@')[1]??bassSlotSpecs[0].get(ref)?.engine??bassSlotSpecs[1].get(ref)?.engine;
 return {id,label:control.name,context:engine??'Draft',value:Math.min(control.max,Math.max(0,control.default??0)),min:0,max:control.max,step:1};
}
const bassSlotSpecs=[0,1].map(slot=>{
 const specs=new Map();
 for(const bank of bankValues().filter(firmwareOnlyBank)){
  const engine=publicName(bank);
  for(const page of firmwarePages('PART',slot+2,{engine}))for(const ref of page.refs){
   const id=identityOf(ref),control=firmwareParam(ref,engine);
   if(id&&control&&![41,42,43].includes(Number(id.split(':')[0])))specs.set(id,{...control,engine});
  }
 }
 return specs;
});
function rawEntries(entries,max,specFor){
 array(entries,max);
 const ids=new Set();
 return entries.map(entry=>{
  keys(entry,['id','value']);
  const {id,value}=entry,spec=typeof id==='string'&&specFor(id);
  if(!spec||ids.has(id)||!int(value,0,spec.max))fail('invalid local control reference or value');
  ids.add(id);
  return {id,value};
 });
}
function drumOptionsFrom(values,specs){
 keys(values,[],specs.map(o=>o.pref));
 const entries=Object.entries(values);
 if(entries.some(([pref,value])=>!int(value,0,specs.find(o=>o.pref===pref).max)))fail('invalid local drum option');
 return Object.fromEntries(specs.filter(o=>Object.hasOwn(values,o.pref)).map(o=>[o.pref,values[o.pref]]));
}
function kitFrom(kit,document){
 const voices=DRUM_VOICES[kit].length;
 keys(document,['accents','hits','options']);
 array(document.accents,DRUM_STEPS);
 if(new Set(document.accents).size!==document.accents.length||document.accents.some(step=>!int(step,0,DRUM_STEPS-1)))fail('invalid drum accent');
 array(document.hits,voices*(DRUM_STEPS-PAGE_STEPS));
 const hitIds=new Set(),hits=document.hits.map(hit=>{
  keys(hit,['voice','step']);
  const {voice,step}=hit;
  if(!int(voice,0,voices-1)||!int(step,PAGE_STEPS,DRUM_STEPS-1))fail('invalid extra drum step');
  const id=voice*DRUM_STEPS+step;
  if(hitIds.has(id))fail('duplicate extra drum step');
  hitIds.add(id);return{voice,step};
 });
 return {accents:[...document.accents].sort((a,b)=>a-b),hits:hits.sort((a,b)=>a.voice-b.voice||a.step-b.step),options:drumOptionsFrom(document.options,PART_OPTIONS)};
}
function localFrom(local,banks){
 keys(local,['firmwareParameters','bassValues','bassPresets','drums','drumShared','tempo']);
 const firmwareParameters=rawEntries(local.firmwareParameters,10000,draftFirmwareSpec);
 array(local.bassValues,2,2);
 const bassValues=local.bassValues.map((entries,slot)=>rawEntries(entries,bassSlotSpecs[slot].size,id=>bassSlotSpecs[slot].get(id)));
 array(local.bassPresets,2,2);
 const bassPresets=local.bassPresets.map((preset,slot)=>{
  keys(preset,['index','pick']);
  const bank=banks[slot],available=presetBanksFor(bank),{index,pick}=preset;
  if(!int(index,0,engineFor(bank).presets.length-1))fail('invalid local bass preset number');
  if(pick===null)return {index,pick};
  keys(pick,['bank','preset']);
  if(!available||!int(pick.bank,0,available.length-1)||!int(pick.preset,0,available[pick.bank].presets.length-1))fail('invalid local bass preset choice');
  const known=presetFirmwareIndex(bank,pick);
  if(known!==null&&index!==known)fail('inconsistent local bass preset choice');
  return {index,pick:{bank:pick.bank,preset:pick.preset}};
 });
 keys(local.drums,KITS);
 const drums=Object.fromEntries(KITS.map(kit=>[kit,kitFrom(kit,local.drums[kit])]));
 if(typeof local.tempo!=='number'||!int(local.tempo*10,200,3000))fail('invalid local tempo');
 return {firmwareParameters,bassValues,bassPresets,drums,drumShared:drumOptionsFrom(local.drumShared,SHARED_OPTIONS),tempo:local.tempo};
}
const entries=map=>[...map].map(([id,value])=>({id,value}));
function requireExpandedState(state) {
 const {breakSequence,fwDraft,bassValues,bassPresets,bassPick,drums,drumShared,tempo}=state;
 const pair=value=>Array.isArray(value)&&value.length===2;
 const record=value=>!!value&&typeof value==='object'&&!Array.isArray(value);
 const kitState=kit=>{
  const {accents,extra,values}=drums?.[kit]??{};
  return Array.isArray(accents)&&accents.length===DRUM_STEPS&&
   Array.isArray(extra)&&extra.length===DRUM_VOICES[kit].length&&
   extra.every(row=>Array.isArray(row)&&row.length===DRUM_STEPS)&&record(values);
 };
 if(!record(breakSequence)||!(fwDraft instanceof Map)||!pair(bassValues)||
  !bassValues.every(values=>values instanceof Map)||!pair(bassPresets)||!pair(bassPick)||
  !KITS.every(kitState)||!record(drumShared)||!Number.isFinite(tempo))fail('complete v2 workspace state required');
 return {fwDraft,bassValues,bassPresets,bassPick,drums,drumShared,tempo};
}
function captureLocal(state){
 const {fwDraft,bassValues,bassPresets,bassPick,drums,drumShared,tempo}=requireExpandedState(state);
 const kits=Object.fromEntries(KITS.map(kit=>{
  const {accents,extra,values}=drums[kit];
  return [kit,{
   accents:accents.flatMap((on,step)=>on?[step]:[]),
   hits:extra.flatMap((row,voice)=>row.flatMap((on,step)=>on?[{voice,step}]:[])),
   options:values,
  }];
 }));
 return {firmwareParameters:entries(fwDraft),bassValues:bassValues.map(entries),
  bassPresets:bassPresets.map((index,slot)=>({index,pick:bassPick[slot]})),drums:kits,drumShared,tempo};
}
// JSON.parse alone silently accepts repeated object keys. Reject those and excessive nesting first.
function parse(text){
 if(typeof text!=='string'||new TextEncoder().encode(text).length>MAX_BYTES)fail('file exceeds 4 MiB');let p=0;
 const ws=()=>{while(/[ \t\r\n]/.test(text[p]??'!'))p++;};
 const string=()=>{const begin=p++;for(;p<text.length;p++){if(text[p]==='\\'){p++;continue;}if(text[p]==='"'){p++;return JSON.parse(text.slice(begin,p));}}fail('unterminated string');};
 const value=depth=>{if(depth>32)fail('nesting bound');ws();const c=text[p];if(c==='"'){string();return;}if(c==='{'){p++;ws();const seen=new Set();if(text[p]==='}'){p++;return;}for(;;){ws();if(text[p]!=='"')fail('object key');const k=string();if(seen.has(k))fail('duplicate object key');seen.add(k);ws();if(text[p++]!==':')fail('object separator');value(depth+1);ws();if(text[p]==='}'){p++;return;}if(text[p++]!==',')fail('object delimiter');}}
  else if(c==='['){p++;ws();if(text[p]===']'){p++;return;}for(;;){value(depth+1);ws();if(text[p]===']'){p++;return;}if(text[p++]!==',')fail('array delimiter');}}
  else{const match=/^(?:true|false|null|-?(?:0|[1-9]\d*)(?:\.\d+)?(?:[eE][+-]?\d+)?)/.exec(text.slice(p));if(!match)fail('JSON value');p+=match[0].length;}
 };value(0);ws();if(p!==text.length)fail('trailing JSON');try{return JSON.parse(text);}catch{fail('invalid JSON');}
}
export class WorkspaceDraftFile{
 constructor({trace,identity,parameters}){
  // A caller with only the original fingerprints retains the existing v1 behavior.
  this.version=V1_DRAFT_SOURCES.length===Object.keys(identity??{}).length?V1_SCHEMA:SCHEMA;
  keys(identity,this.version===V1_SCHEMA?V1_DRAFT_SOURCES:V2_DRAFT_SOURCES);
  if(Object.values(identity).some(v=>typeof v!=='string'||! /^[0-9a-f]{64}$/.test(v)))fail('exact source SHA256 identity required');
  this.identity=clone(identity);this.original=notesFromTrace(trace);this.endSample=trace.endSample;this.sources=new Map(this.original.map(n=>[n.id,n]));this.parameters=new Map();
  array(parameters,10000);for(const s of parameters){if(typeof s?.id!=='string'||!s.id||s.id.length>1024||this.parameters.has(s.id)||![s.value,s.min,s.max,s.step].every(Number.isFinite)||s.max<=s.min||s.step<=0||s.value<s.min||s.value>s.max)fail('finite unique parameter spec');this.parameters.set(s.id,clone(s));}
 }
 validate(document){
  const legacy=document?.schema===V1_SCHEMA;
  if((!legacy&&(document?.schema!==SCHEMA||this.version!==SCHEMA))||document?.kind!==KIND)fail('unsupported version or non-local format');
  const fields=['schema','kind','identity','notes','parameters','motion','launch','song','soundBanks','context'];
  keys(document,legacy?fields:[...fields,'local'],['breakSequence']);
  const sources=legacy?V1_DRAFT_SOURCES:V2_DRAFT_SOURCES;
  keys(document.identity,sources);if(sources.some(k=>document.identity[k]!==this.identity[k]))fail('source identity mismatch; no automatic migration');
  const ids=new Set();array(document.notes,20000);for(const n of document.notes){
   keys(n,['id','track','note','velocity','channel','start','end','sourceOrder','pulse'],['chance','pan','pitchOffset']);
   if(typeof n.id!=='string'||n.id.length>64||ids.has(n.id)||!TRACKS.includes(n.track)||!int(n.note,0,127)||!int(n.velocity,1,127)||!int(n.channel,0,15)||!int(n.start,0,this.endSample)||!int(n.end,n.start,this.endSample)||typeof n.pulse!=='boolean'||n.pulse!==(n.start===n.end))fail('invalid note');ids.add(n.id);
   const source=this.sources.get(n.id);if(source){if(n.sourceOrder!==source.sourceOrder||n.track!==source.track||n.channel!==source.channel||n.pulse!==source.pulse)fail('source note identity changed');}else if(!/^draft(?:0|[1-9]\d*)$/.test(n.id)||!int(Number(n.id.slice(5)),0,MAX_DRAFT_ID)||n.sourceOrder!==null)fail('unknown note identity');
   if(Object.hasOwn(n,'pan')&&!int(n.pan,0,127))fail('invalid per-step pan');
   if(Object.hasOwn(n,'pitchOffset')&&(!['drum909','drum808'].includes(n.track)||!int(n.pitchOffset,-24,24)))fail('invalid drum pitch offset');
   if(Object.hasOwn(n,'chance')&&(!['chicago','miami','drum909','drum808'].includes(n.track)||!chanceDomain.includes(n.chance)))fail('unsupported chance');
  }
  const refs=new Set();array(document.parameters,this.parameters.size);for(const p of document.parameters){keys(p,['id','value']);const spec=this.parameters.get(p.id);if(!spec||refs.has(p.id)||!Number.isFinite(p.value)||p.value<spec.min||p.value>spec.max||p.value!==spec.value&&Math.abs((p.value-spec.min)/spec.step-Math.round((p.value-spec.min)/spec.step))>1e-6)fail('unqualified parameter ref/raw value');refs.add(p.id);}
  keys(document.motion,['target','values']);if(document.motion.target!==MOTION)fail('unsupported Motion target');array(document.motion.values,16,16);if(document.motion.values.some(v=>v!==null&&!int(v,0,127)))fail('Motion point');
  array(document.launch,5,5);if(document.launch.some(v=>v!==null&&!int(v,0,31)))fail('Launch target');
  array(document.song,ARRANGEMENT_ROW_LIMIT);for(const row of document.song){keys(row,['patterns','repeats']);array(row.patterns,5,5);if(row.patterns.some(v=>!int(v,0,31))||!int(row.repeats,1,8))fail('Song row');}
  const banks=legacy?V1_BANKS:bankValues();
  array(document.soundBanks,2,2);if(document.soundBanks.some(b=>!banks.includes(b)))fail('unsupported local bank');
  const local=this.version===V1_SCHEMA?undefined:legacy?defaultLocal():localFrom(document.local,document.soundBanks);
  const c=document.context;keys(c,['part','view','mode','lane','zoom','selected','selection','drumVoice','motionSelected','multi','drumEdit']);array(c.selection,document.notes.length);if(new Set(c.selection).size!==c.selection.length||c.selection.some(id=>!ids.has(id))||c.selected!==null&&!ids.has(c.selected)||!TRACKS.includes(c.part)||!VIEWS.includes(c.view)||!['auto','select','move','draw','length','pan'].includes(c.mode)||!['velocity','chance','pitch','pan'].includes(c.lane)||!Number.isFinite(c.zoom)||c.zoom<1||c.zoom>4||c.zoom*4!==Math.round(c.zoom*4)||!int(c.drumVoice,0,10)||!int(c.motionSelected,0,15)||typeof c.multi!=='boolean'||typeof c.drumEdit!=='boolean')fail('unsupported editor context');
  // Normalize property order so an equivalent reordered file has the same snapshot semantics.
  return{schema:this.version,kind:KIND,identity:clone(this.identity),notes:document.notes.map(n=>{const a={};for(const k of['id','track','note','velocity','channel','start','end','sourceOrder','pulse','chance','pan','pitchOffset'])if(Object.hasOwn(n,k))a[k]=n[k];return a;}),parameters:this.version===V1_SCHEMA?clone(document.parameters):document.parameters.map(({id,value})=>({id,value})),...(Object.hasOwn(document,'breakSequence')?{breakSequence:validateBreakSequence(document.breakSequence)}:{}),motion:{target:MOTION,values:[...document.motion.values]},launch:[...document.launch],song:document.song.map(r=>({patterns:[...r.patterns],repeats:r.repeats})),soundBanks:[...document.soundBanks],...(local?{local}:{}),context:clone(c)};
 }
 captureContent(state){
  if(state.model.gesture||state.motion.gesture)fail('finish or cancel active gesture before saving');
  const breakSequence=state.breakSequence&&!same(state.breakSequence,emptyBreakSequence())?state.breakSequence:undefined;
  return {notes:state.model.notes,parameters:entries(state.parameterDraft),...(breakSequence?{breakSequence}:{}),motion:{target:MOTION,values:state.motion.values},launch:state.launch.targets,song:state.arrangement.rows,soundBanks:state.soundBanks,...(this.version===SCHEMA?{local:captureLocal(state)}:{})};
 }
 capture(state,context){return this.validate({schema:this.version,kind:KIND,identity:this.identity,...this.captureContent(state),context});}
 encode(document){const text=JSON.stringify(this.validate(document),null,2)+'\n';if(new TextEncoder().encode(text).length>MAX_BYTES)fail('file exceeds 4 MiB');return text;}
 decode(text){return this.validate(parse(text));}
}
export function installWorkspaceDraft(state,codec,document){
 // Complete validation/allocation precedes every write. Never infer a native transaction.
 const d=codec.validate(document),notes=d.notes,next=(1+Math.max(-1,...notes.filter(n=>n.id.startsWith('draft')).map(n=>Number(n.id.slice(5)))))%(MAX_DRAFT_ID+1),selection=new Set(d.context.selection);
 const expanded=d.local?requireExpandedState(state):null;
 const identities=[...d.parameters,...(d.local?.firmwareParameters??[])].map(({id})=>{
  const spec=codec.parameters.get(id)??draftFirmwareSpec(id);
  return [id,{label:spec.label,context:spec.context}];
 });
 // The tempo adapter may reject before any other workspace state changes.
 if(expanded)state.tempo=d.local.tempo;
 state.model.cancelAll();state.motion.cancel();
 if(state.breakSequence)Object.assign(state.breakSequence,d.breakSequence??emptyBreakSequence());
 state.model._notes=notes;state.model.next=next;state.model.selection=selection;state.model.clipboard=null;
 for(const m of[state.model,state.motion,state.arrangement]){m.history=[];m.future=[];}
 state.motion.values=d.motion.values;state.arrangement.rows=d.song;state.launch.targets=d.launch;state.soundBanks.splice(0,2,...d.soundBanks);
 replaceMap(state.parameterDraft,d.parameters.map(({id,value})=>[id,value]));
 replaceMap(state.parameterIdentity,identities);
 if(expanded){
  const {firmwareParameters,bassValues,bassPresets,drums,drumShared}=d.local;
  replaceMap(expanded.fwDraft,firmwareParameters.map(({id,value})=>[id,value]));
  expanded.bassValues.forEach((map,slot)=>replaceMap(map,bassValues[slot].map(({id,value})=>[id,value])));
  expanded.bassPresets.splice(0,2,...bassPresets.map(p=>p.index));
  expanded.bassPick.splice(0,2,...bassPresets.map(p=>p.pick));
  for(const kit of KITS){
   const {accents,extra,values}=expanded.drums[kit],saved=drums[kit];
   accents.fill(false);for(const step of saved.accents)accents[step]=true;
   extra.forEach(row=>row.fill(false));for(const {voice,step} of saved.hits)extra[voice][step]=true;
   replaceOptions(values,saved.options);
  }
  replaceOptions(expanded.drumShared,drumShared);
 }
 state.timeline.past=[];state.timeline.future=[];return d.context;
}
function replaceMap(map,entries){
 map.clear();for(const [key,value] of entries)map.set(key,value);
}
function replaceOptions(options,saved){
 for(const key of Object.keys(options))delete options[key];
 Object.assign(options,saved);
}
function changedControls(entries,specFor){
 return entries.flatMap(({id,value})=>{
  const spec=specFor(id);
  return value===(spec?.value??spec?.default)?[]:[{id,value,spec}];
 });
}
function changedOptions(values,specs){
 return specs.flatMap(option=>Object.hasOwn(values,option.pref)&&values[option.pref]!==option.default?[{option,value:values[option.pref]}]:[]);
}
export function workspaceDraftChanges(content,codec){
 const {local}=content,changes=[];
 if(!same(content.notes,codec.original)){
  const notes=new Map(content.notes.map(note=>[note.id,note]));
  for(const id of new Set([...codec.sources.keys(),...notes.keys()])){
   const before=codec.sources.get(id),after=notes.get(id);
   if(!same(before,after))changes.push({type:'note',before,after});
  }
  if(!changes.length)changes.push({type:'noteOrder'});
 }
 for(const change of changedControls(content.parameters,id=>codec.parameters.get(id)))changes.push({type:'parameter',...change});
 for(const change of changedControls(local.firmwareParameters,draftFirmwareSpec))changes.push({type:'firmwareParameter',...change});
 if(content.breakSequence&&!same(content.breakSequence,emptyBreakSequence()))changes.push({type:'break',value:content.breakSequence});
 content.motion.values.forEach((value,step)=>{if(value!==null)changes.push({type:'motion',value,step});});
 content.launch.forEach((value,part)=>{if(value!==null)changes.push({type:'launch',value,part});});
 content.soundBanks.forEach((bank,slot)=>{
  if(bank!==DEFAULT_BANKS[slot])changes.push({type:'bank',value:bank,before:DEFAULT_BANKS[slot],slot});
  const {index,pick}=local.bassPresets[slot];
  if(index!==0||pick!==null)changes.push({type:'preset',name:pick?presetBanksFor(bank)[pick.bank].presets[pick.preset].name:engineFor(bank).presets[index],slot});
  for(const change of changedControls(local.bassValues[slot],id=>bassSlotSpecs[slot].get(id)))changes.push({type:'bassValue',slot,...change});
 });
 for(const kit of KITS){
  const {accents,hits,options}=local.drums[kit];
  for(const step of accents)changes.push({type:'accent',kit,step});
  for(const {voice,step} of hits)changes.push({type:'hit',kit,voice,step});
  for(const change of changedOptions(options,PART_OPTIONS))changes.push({type:'drumOption',kit,...change});
 }
 for(const change of changedOptions(local.drumShared,SHARED_OPTIONS))changes.push({type:'drumOption',...change});
 if(local.tempo!==DEFAULT_TEMPO)changes.push({type:'tempo',before:DEFAULT_TEMPO,value:local.tempo});
 content.song.forEach((value,index)=>changes.push({type:'song',value,index}));
 return changes;
}
export function hasDraftChanges(state,codec,getContext){
 if(state.model.gesture||state.motion.gesture)return true;
 if(codec.version===SCHEMA){
  try{
   const content=getContext?codec.capture(state,getContext()):codec.captureContent(state);
   return workspaceDraftChanges(content,codec).length>0;
  }catch{
   // An incomplete capture can still contain an unsaved edit.
   return true;
  }
 }
 return !!state.breakSequence&&!same(state.breakSequence,emptyBreakSequence())||!same(state.model.notes,codec.original)||[...state.parameterDraft].some(([id,value])=>value!==codec.parameters.get(id)?.value)||state.motion.values.some(v=>v!==null)||state.arrangement.rows.length>0||state.launch.targets.some(v=>v!==null)||!same(state.soundBanks,['CHICAGO','MIAMI']);
}
