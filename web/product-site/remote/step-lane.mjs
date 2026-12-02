// SPDX-License-Identifier: GPL-3.0-only
import {chanceDomain} from './sequence.mjs';
import {LANE_KINDS,PITCH_RANGE,chanceFromLane,velocityFromLane,panFromLane,pitchOffsetFromLane,laneFraction,laneText} from './lane.mjs';
const clamp=(v,a,b)=>Math.max(a,Math.min(b,v));
export function stepGroups(notes,endSample,steps=16){
 if(!Array.isArray(notes)||!Number.isInteger(endSample)||endSample<=0||!Number.isInteger(steps)||steps<1||steps>64)throw Error('Invalid step lane');
 const groups=Array.from({length:steps},(_,step)=>({step,notes:[]})),span=endSample/steps;
 for(const note of notes){
  // Trace-end pulses are retained in Drafts but are outside the step window.
  if(note.start>=endSample)continue;
  const near=Math.round(note.start/span);
  const index=Math.abs(note.start-Math.round(near*span))<2?near:Math.floor(note.start/span);
  groups[clamp(index,0,steps-1)].notes.push(note);
 }
 return groups;
}
const supports=(notes,kind)=>kind!=='chance'||notes.every(n=>['chicago','miami','drum909','drum808'].includes(n.track));
const fractionValue={velocity:velocityFromLane,chance:chanceFromLane,pitch:pitchOffsetFromLane,pan:panFromLane};
function stepPatches(notes,kind,bases,value){
 if(kind!=='pitch')return notes.map(n=>({id:n.id,patch:{[kind]:value}}));
 const drums=notes.every(n=>['drum909','drum808'].includes(n.track));
 if(drums)return notes.map(n=>({id:n.id,patch:{pitchOffset:value}}));
 const pitches=notes.map(n=>bases.get(n.id));
 const offset=clamp(value,-Math.min(...pitches),127-Math.max(...pitches));
 return notes.map((n,index)=>({id:n.id,patch:{note:pitches[index]+offset}}));
}
export class StepLaneGesture{
 constructor(model,{changed=()=>{},base=n=>n.note}={}){this.model=model;this.changed=changed;this.base=base;this.active=null;this.owners=new Set();}
 begin(owner,group,kind,{groups=[group]}={}){
  this.owners.add(owner);
  if(this.owners.size!==1){this.cancel(false);return false;}
  if(!LANE_KINDS.includes(kind)||!group?.notes?.length||!supports(group.notes,kind)){this.owners.delete(owner);return false;}
  const notes=groups.flatMap(g=>g.notes).map(n=>structuredClone(n));
  if(!this.model.beginStepGesture(owner,notes.map(n=>n.id))){this.model.cancelGesture(owner);this.owners.delete(owner);this.changed();return false;}
  this.active={owner,kind,notes,step:group.step,groups:new Map(groups.map(g=>[g.step,g.notes.map(n=>structuredClone(n))])),bases:new Map(notes.map(n=>[n.id,this.base(n)])),patches:new Map(),last:null};return true;
 }
 preview(owner,p,step=this.active?.step){
  const g=this.active;if(!g||owner!==g.owner||this.owners.size!==1||!Number.isFinite(p)||!Number.isInteger(step)||!g.groups.has(step))return false;
  p=clamp(p,0,1);const from=g.last??{step,p},distance=Math.abs(step-from.step),direction=step>=from.step?1:-1;
  for(let i=0;i<=distance;i++){
   const at=from.step+i*direction,level=distance?from.p+(p-from.p)*i/distance:p,notes=g.groups.get(at)??[];if(!notes.length)continue;
   const value=fractionValue[g.kind](level);
   for(const {id,patch} of stepPatches(notes,g.kind,g.bases,value))g.patches.set(id,patch);
  }
  const result=this.model.previewStepGesture(owner,g.notes.map(n=>({id:n.id,patch:g.patches.get(n.id)??{}})));g.last={step,p};this.changed();return result;
 }
 nudge(group,kind,direction){
  if(![1,-1].includes(direction))return false;this.cancel();
  const ids=new Set(group?.notes?.map(n=>n.id)??[]),current={...group,notes:this.model.notes.filter(n=>ids.has(n.id))},owner=Symbol('keyboard-step');
  if(!this.begin(owner,current,kind))return false;
  const drums=current.notes.every(n=>['drum909','drum808'].includes(n.track)),delta=clamp(direction,-Math.min(...current.notes.map(n=>n.note)),127-Math.max(...current.notes.map(n=>n.note)));
  const patches=current.notes.map(n=>({id:n.id,patch:kind==='velocity'?{velocity:clamp(n.velocity+direction,1,127)}:kind==='pan'?{pan:clamp((n.pan??64)+direction,0,127)}:kind==='chance'?{chance:chanceDomain[clamp(chanceDomain.indexOf(n.chance??'100%')-direction,0,chanceDomain.length-1)]}:drums?{pitchOffset:clamp((n.pitchOffset??0)+direction,-24,24)}:{note:n.note+delta}}));
  this.model.previewStepGesture(owner,patches);return this.end(owner);
 }
 setValue(group,kind,value){
  if(!LANE_KINDS.includes(kind))return false;
  const min=kind==='pitch'?-PITCH_RANGE:kind==='velocity'?1:0,max=kind==='pitch'?PITCH_RANGE:127;
  const valid=kind==='chance'?chanceDomain.includes(value):Number.isInteger(value)&&value>=min&&value<=max;
  if(!valid)return false;
  const owner=Symbol('step-value');
  if(!this.begin(owner,group,kind)){this.owners.delete(owner);return false;}
  this.model.previewStepGesture(owner,stepPatches(this.active.notes,kind,this.active.bases,value));
  return this.end(owner);
 }
 end(owner){this.owners.delete(owner);if(this.active?.owner!==owner)return false;this.active=null;const result=this.model.commitGesture(owner);this.changed();return result;}
 cancel(clear=true){this.model.cancelAll();this.active=null;if(clear)this.owners.clear();this.changed();}
 cancelPointer(owner){this.owners.delete(owner);this.cancel(false);}
}
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// perNote (roll Velocity / Chance lane): every note has its own marker, so a chord step shows one marker per note,
// side by side in that step (lowest pitch first). Dragging a marker changes only its note.
function noteMarkers(step,notes,count,{kind,base,selected}){
 const ordered=[...notes].sort((a,b)=>a.note-b.note||a.start-b.start),w=100/count/ordered.length;
 return ordered.map((n,k)=>{const value=laneText(kind,n,base(n)),level=laneFraction(kind,n,base(n)),ok=supports([n],kind);
  const label=`Step ${step+1}, note ${k+1} of ${ordered.length}, ${kind} ${value||'empty'}`;
  return `<button class="step-slider note-marker" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(level*100)}" aria-valuetext="${escape(value||'empty')}" data-lane-step="${step}" data-lane-note="${escape(n.id)}"${ok?` data-select="${escape(n.id)}"`:' disabled'} style="left:${(step/count*100+k*w).toFixed(4)}%;width:${w.toFixed(4)}%;--v:${level.toFixed(4)}" aria-label="${escape(label)}" aria-pressed="${n.id===selected}"><i class="step-slider-fill"></i><output>${escape(value)}</output></button>`;}).join('');
}
export function renderStepSliders(groups,{kind='velocity',base=n=>n.note,selected=null,perNote=false}={}){
 return groups.map(({step,notes})=>{
  if(perNote&&notes.length)return noteMarkers(step,notes,groups.length,{kind,base,selected});
  const values=notes.map(n=>kind==='pitch'&&['drum909','drum808'].includes(n.track)?`${(n.pitchOffset??0)>0?'+':''}${n.pitchOffset??0}st`:laneText(kind,n,base(n)));
  const mixed=new Set(values).size>1,value=mixed?'Mixed':values[0]??'',active=notes.some(n=>n.id===selected),level=notes.length?notes.reduce((sum,n)=>sum+(kind==='pitch'&&['drum909','drum808'].includes(n.track)?clamp(.5+(n.pitchOffset??0)/48,0,1):laneFraction(kind,n,base(n))),0)/notes.length:0;
  const label=`Step ${step+1}, ${notes.length} notes, ${kind} ${value||'empty'}`;
  return `<button class="step-slider" role="slider" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.round(level*100)}" aria-valuetext="${escape(value||'empty')}" data-lane-step="${step}"${notes.length&&supports(notes,kind)?` data-select="${escape(notes[0].id)}"`:' disabled'} style="left:${step/groups.length*100}%;width:${100/groups.length}%;--v:${level.toFixed(4)}" aria-label="${escape(label)}" aria-pressed="${active}"${['pitch','pan'].includes(kind)?' data-bipolar':''}><i class="step-slider-fill"></i><output>${escape(value)}</output></button>`;
 }).join('');
}
