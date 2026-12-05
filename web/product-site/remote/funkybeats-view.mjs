import{renderSvg}from'./glyph-render.mjs';
import{DRUM_VOICE_GEOMETRY}from'./drum-voice-icons.generated.mjs';
import{pictogramPixels}from'./fw-glyphs.mjs';
// SPDX-License-Identifier: GPL-3.0-only
// DnBOX adapter for the actual MIT FunkyBeats DOM builder. The upstream methods,
// not a screenshot recreation, construct the tree. Typed captured DnBOX events
// remain authoritative; this viewport is local/offline, never a native bar schema.
import{createSequencerState,createFunkyBeatsUI}from'./vendor/funkybeats-core.mjs';
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
class Element{
 constructor(tag){this.tag=tag;this.attrs={};this.style={};this.dataset={};this.children=[];this.textContent='';}
 set className(v){this.attrs.class=v;}get className(){return this.attrs.class??'';}
 get classList(){return{add:(...names)=>{this.className=[...new Set([...this.className.split(/\s+/),...names])].filter(Boolean).join(' ');},remove:(...names)=>{this.className=this.className.split(/\s+/).filter(n=>!names.includes(n)).join(' ');}};}
 addEventListener(){} // Typed app-level delegation owns the serialized tree.
 get firstChild(){return this.children[0]??null;}
 appendChild(n){this.children.push(n);return n;}
 removeChild(n){this.children.splice(this.children.indexOf(n),1);}
 setAttribute(k,v){this.attrs[k]=String(v);}
}
const css=k=>k.replace(/[A-Z]/g,c=>'-'+c.toLowerCase());
function serialize(n){if(typeof n==='string')return esc(n);const attrs={...n.attrs,...Object.fromEntries(Object.entries(n.dataset).map(([k,v])=>['data-'+css(k),v]))};const style=Object.entries(n.style).map(([k,v])=>css(k)+':'+v).join(';');if(style)attrs.style=style;return'<'+n.tag+Object.entries(attrs).map(([k,v])=>' '+k+'="'+esc(v)+'"').join('')+'>'+esc(n.textContent)+n.children.map(serialize).join('')+'</'+n.tag+'>';}
export const DRUM_VOICES=Object.freeze({
 '909':Object.freeze([['BD',36],['SD',38],['LT',41],['MT',45],['HT',50],['RS',37],['CP',39],['CH',42],['OH',46],['CR',49],['RD',51]]),
 '808':Object.freeze([['BD',36],['SD',38],['LT',41],['MT',45],['HT',50],['RS',37],['CP',39],['CB',56],['CY',49],['OH',46],['CH',42]])
});
function addDrumVoiceIcon(info,kit,voice,selected=false){
 const accent=voice===11;
 const [label,d]=accent?['ACCENT','']:DRUM_VOICE_GEOMETRY[kit][voice];
 const name=info.children.find(n=>n.className==='seq-channel-name');
 name.textContent='';
 if(selected)name.style.color='var(--bg)';
 info.children=[name];
 info.setAttribute('aria-label',label);info.setAttribute('title',label);
 const svg=new Element('svg'),path=new Element('path');
 for(const [key,value] of Object.entries({class:'fw-drum-voice-icon','data-voice-glyph':label,
   viewBox:accent?'0 0 9 9':'0 0 23000 12500',focusable:'false','aria-hidden':'true'}))svg.setAttribute(key,value);
 if(accent){for(const [x,y,a] of pictogramPixels('UP',1)){const rect=new Element('rect');for(const [k,v] of Object.entries({x,y,width:1,height:1,fill:'currentColor',stroke:'none',opacity:a/16}))rect.setAttribute(k,String(v));svg.appendChild(rect);}}else{path.setAttribute('d',d);svg.appendChild(path);}name.appendChild(svg);
 // Keep the firmware voice name and a direct entry to its enlarged steps.
 const word=new Element('span');word.className='voice-word';word.children=[label];name.appendChild(word);
 info.tag='button';
 info.setAttribute('type','button');
 info.setAttribute('aria-haspopup','dialog');
 if(selected)info.setAttribute('aria-current','true');
 info.dataset.selectVoice=String(voice);
}
export function renderFunkyBeatsDrums({kit='909',notes,endSample,steps=16,accents=null,offset=0,hits=null,length=null,live=null,selected=null}){
 if(!DRUM_VOICES[kit]||!Array.isArray(notes)||!Number.isInteger(endSample)||endSample<=0||!Number.isInteger(steps)||steps<1||steps>64)throw Error('Invalid local drum viewport');
 const track=kit==='808'?'drum808':'drum909',color=kit==='808'?'#ff4840':'#ff9628',voices=DRUM_VOICES[kit],channels=[...voices.map(([name])=>({name,type:'drum',color})),...(accents?[{name:'AC',type:'drum',color}]:[])];
 if(accents!==null&&(!Array.isArray(accents)||accents.length!==steps))throw Error('Invalid local drum viewport');
 if(!Number.isInteger(offset)||offset<0||offset+steps>64||(hits!==null&&(!Array.isArray(hits)||hits.length!==DRUM_VOICES[kit].length)))throw Error('Invalid local drum viewport');
 const beyond=s=>Number.isInteger(length)&&offset+s>=length;
 const state=createSequencerState({channels,patternCount:1,defaultSteps:steps});
 const grid=new Element('div');grid.className='sequencer-grid';
 const document={createElement:tag=>new Element(tag),createTextNode:s=>String(s),querySelector:s=>s==='.sequencer-grid'?grid:null};
 const ui=createFunkyBeatsUI({document,channels,state});ui.buildSequencerGrid();
 for(let ch=0;ch<voices.length;ch++){
  const row=grid.children[ch],info=row.children[0]; row.dataset.drumRowNote=voices[ch][1];info.children=info.children.filter(n=>!n.className?.includes('seq-channel-btns'));info.setAttribute('aria-label',voices[ch][0]);
  for(let s=0;s<steps;s++){
   const start=Math.round(s*endSample/steps),record=live?.rows?.[ch]?.[s],event=live?(record?.on?{velocity:record.vel||100,note:voices[ch][1],start}:null):hits?(hits[ch][s]?{velocity:100,note:voices[ch][1],start}:null):notes.find(n=>n.track===track&&n.note===voices[ch][1]&&Math.abs(n.start-start)<2),step=ui.stepElements[ch][s];
   const modelStep=state.getStep(ch,s);if(event)Object.assign(modelStep,{on:true,velocity:event.velocity/127,note:event.note});
   if(live){Object.assign(step.dataset,{firmwareStep:offset+s,firmwareTrack:ch});if(!record||live.busy)step.setAttribute("disabled","");}
   else if(hits)Object.assign(step.dataset,{drumStep:offset+s,drumVoice:ch,drumTrack:track});else Object.assign(step.dataset,{drumStep:offset+s,drumNote:voices[ch][1],drumStart:event?.start??start,drumTrack:track});
   step.dataset.col=offset+s;if(beyond(s))step.className+=' beyond';
   step.setAttribute('aria-label',`${DRUM_VOICE_GEOMETRY[kit][ch][0]} step ${offset+s+1} ${event?'velocity '+event.velocity:'empty'}`);
   step.setAttribute('aria-pressed',String(!!event));
   if(event){step.className+=' hit';if(event.id)step.dataset.hit=event.id;step.children[0].style.opacity=String(.3+modelStep.velocity*.7);step.children[1].style.height=(modelStep.velocity*100)+'%';}
  }
  if(ch===selected)row.className+=' sel';
  addDrumVoiceIcon(info,kit,ch,ch===selected);
 }
 // Firmware total-accent row (pattern.h dpart_t.accent, DNR3 track 11).
 if(accents){const ch=voices.length,info=grid.children[ch].children[0];info.children=info.children.filter(n=>!n.className?.includes('seq-channel-btns'));addDrumVoiceIcon(info,kit,ch);grid.children[ch].className+=' accent-row';
  for(let s=0;s<steps;s++){const step=ui.stepElements[ch][s];if(live){Object.assign(step.dataset,{firmwareStep:offset+s,firmwareTrack:ch});if(!live.rows?.[ch]?.[s]||live.busy)step.setAttribute("disabled","");}else{step.dataset.drumAccent=offset+s;step.dataset.drumTrack=track;}step.dataset.col=offset+s;if(beyond(s))step.className+=' beyond';step.setAttribute('aria-label',`Accent step ${offset+s+1} ${accents[s]?'on':'off'}`);step.setAttribute('aria-pressed',String(!!accents[s]));if(accents[s]){step.className+=' hit accent';step.children[0].style.opacity='1';step.children[1].style.height='100%';}}}
 const header='<div class="seq-row seq-numbers"><span>VOICE</span>'+Array.from({length:Math.ceil(steps/4)},(_,g)=>'<div class="seq-step-group">'+Array.from({length:Math.min(4,steps-g*4)},(_,i)=>'<span>'+String(offset+g*4+i+1)+'</span>').join('')+'</div>').join('')+'</div>';
 return'<div class="drum-scroll funkybeats-sequencer fw-drum-grid" data-upstream="809e1e78" style="--track:'+color+'">'+header+serialize(grid)+'</div>';
}

// Actual upstream performance grid, using firmware cue state when attached.
export function renderFunkyBeatsLauncher({parts,targets,firmware=null,busy=false,requests=null,accepting=true,patternCount=32,partColors=[],current=null,bank=null,displayOrder=[0,1,2,3,4]}){
 if(!Array.isArray(parts)||parts.length!==5||!Array.isArray(targets)||targets.length!==5||patternCount!==32||targets.some(v=>v!==null&&(!Number.isInteger(v)||v<0||v>=patternCount)))throw Error('Invalid local launch selection');
 const colors=['#ff9628','#ff4840','#82f05a','#46cdff','#d678ff'];
 const channels=parts.map((name,i)=>({name:String(name),type:i<2?'drum':'synth',color:colors[i]}));
 const container=new Element('div');
 const document={createElement:tag=>new Element(tag),createTextNode:s=>String(s),getElementById:id=>id==='perform-content'?container:null};
 const ui=createFunkyBeatsUI({document,channels,state:null,patternCount,patternColors:Array(patternCount).fill('var(--line)')});
 Object.assign(ui,{performMode:false,playing:false,performChannelPatterns:[...(firmware?.ppat??targets)],performQueuedChanges:{},autoSave(){}});
 ui.buildPerformGrid();
 const grid=container.children.find(n=>n.className==='perform-grid');
 const labels=grid.children.filter(n=>n.className==='perform-row-label');
 const start=bank===null?0:bank*16, end=bank===null?patternCount:start+16;
 // These are native pattern slots, not a fictional scene scheduler.
 if(!Array.isArray(displayOrder)||displayOrder.length!==5||new Set(displayOrder).size!==5||displayOrder.some(ch=>!Number.isInteger(ch)||ch<0||ch>4))throw Error('Invalid Session track order');
 if(bank!==null&&bank!==0&&bank!==1)throw Error('Invalid Session bank');
 grid.dataset.sessionLayout='columns';
 const rowHeader=(label,kind)=>{const n=new Element('div');n.className='session-row-heading';n.textContent=label;n.setAttribute('aria-hidden','true');if(kind!==undefined)n.dataset.patternRow=kind;return n;};
 grid.children=[...displayOrder.map(ch=>labels[ch]),rowHeader('PAT'),...Array.from({length:end-start},(_,i)=>{
  const p=start+i;return [...displayOrder.map(ch=>ui.performCells[ch][p]),rowHeader(String(p+1),p)];
 }).flat()];
 for(const ch of displayOrder){
  labels[ch].dataset.launchLabel=ch;
  labels[ch].tag='button';labels[ch].setAttribute('type','button');
  labels[ch].dataset.workspaceTrack=ch;
  labels[ch].setAttribute('aria-label','Open '+parts[ch]+' track editor');
  if(partColors[ch])labels[ch].children[0].style.backgroundColor=partColors[ch];
  for(let p=start;p<end;p++){
  const cell=ui.performCells[ch][p];cell.dataset.launchPart=ch;cell.textContent='P'+(p+1);cell.setAttribute('type','button');if(partColors[ch])cell.style['--cell-part']=partColors[ch];if(Number.isInteger(current?.[ch])&&current[ch]===p)cell.dataset.current='true';
  const playing=firmware?.ppat?.[ch]===p, pending=firmware?.pcue?.[ch]===p;
  const request=firmware&&requests?.[ch]?.pattern===p?requests[ch]:null;
  if((requests===null&&busy)||(firmware&&!accepting))cell.setAttribute('aria-disabled','true');
  if(request)cell.dataset.launchRequest=request.phase;
  if(firmware){cell.dataset.firmwarePattern=pending?'queued':playing?'active':'inactive';cell.setAttribute('aria-pressed',String(playing||pending));}
  else{
   const selected=targets[ch]===p;
   cell.setAttribute('aria-pressed',String(selected));
   if(selected)cell.dataset.clipState='selected';
  }
  if(pending||playing||request){const state=new Element('span');state.className='cue-state';state.setAttribute('aria-hidden','true');state.textContent=pending?'QUEUED':playing?'ACTIVE':request.phase==='waiting'?'WAIT':'SEND';cell.appendChild(state);}
  const confirmed=pending?'queued':playing?'active':firmware?'not active':targets[ch]===p?'selected in Draft, not loaded':'not loaded';
  cell.setAttribute('aria-label',parts[ch]+' P'+(p+1)+', '+confirmed+(request?', launch '+(request.phase==='waiting'?'waiting':'confirming'):''));
 }
 }
 return '<div class="launch-scroll funkybeats-launcher" data-upstream="809e1e78">'+serialize(grid)+'</div>';
}
// Native source domains are supplied explicitly; no upstream percent defaults.
export function renderTypedFunkyBeatsParameter({id,label,value,min,max,step=1,display,enabled=true,engine='chicago',occurrence}){
 if(typeof id!=='string'||typeof label!=='string'||typeof display!=='string'||![value,min,max,step].every(Number.isFinite)||min>max||step<=0||value<min||value>max)throw Error('Typed source parameter required');
 const document={createElement:tag=>new Element(tag),createTextNode:s=>String(s)};
 const ui=createFunkyBeatsUI({document,channels:[],state:null});
 const group=ui.createParamSlider(label,id,value,min,max,step,()=>display);
 group.className+=' funkybeats-typed-param';
 const labelSpan=new Element('span');labelSpan.textContent=group.children[0].textContent;group.children[0].textContent='';group.children[0].appendChild(labelSpan);
 const input=group.children[1];input.dataset.nativeParam=id;if(occurrence!==undefined)input.dataset.paramOccurrence=occurrence;input.setAttribute('aria-label',label);input.setAttribute('aria-valuetext',display);
 if(!enabled)input.setAttribute('disabled','disabled');
 group.children[2].dataset.paramValue=id;
 const glyphValue=(value-min)/(max-min||1);
 const glyph='<span class="glyph" data-glyph-fn="'+esc(label)+'" data-glyph-engine="'+esc(engine)+'" data-glyph-domain="normalized" data-glyph-value="'+glyphValue+'">'+renderSvg(label,glyphValue,engine,{live:false,valueDomain:'normalized'})+'</span>';
 return '<div class="funkybeats-typed-unit encoder">'+glyph+serialize(group)+'</div>';
}

// The upstream mixer constructs channel/fader nodes. Only source-admitted
// volume strips survive projection: fake meters, EQ, sends and buses do not.
export function renderTypedFunkyBeatsMixer({channels}){
 if(!Array.isArray(channels)||channels.length!==5||channels.some(c=>!c||typeof c.id!=='string'||typeof c.label!=='string'||typeof c.display!=='string'||![c.value,c.min,c.max,c.step].every(Number.isFinite)||c.min>c.max||c.step<=0||c.value<c.min||c.value>c.max))throw Error('Five typed source mixer channels required');
 if(channels.some((c,i)=>c.id.split('|').length!==2||c.id.split('|')[1]!=='1:5:'+i+':0'||c.id.split('|')[0]!==channels[0].id.split('|')[0]||c.min!==0||c.max!==127||c.step!==1||!Number.isInteger(c.value)))throw Error('Mixer source identity or domain mismatch');
 const container=new Element('div');const document={createElement:tag=>new Element(tag),createTextNode:s=>String(s),getElementById:id=>id==='mixer-channels'?container:null};
 const colors=['#ff9628','#ff4840','#82f05a','#46cdff','#d678ff'];
 const ui=createFunkyBeatsUI({document,channels:channels.map((c,i)=>({name:c.label,color:colors[i],type:i<2?'drum':'synth'})),state:null});ui.buildMixer();
 const projected=container.children.slice(0,5).map((strip,i)=>{
  const c=channels[i],name=strip.children.find(n=>n.className==='mixer-channel-name'),box=strip.children.find(n=>n.className==='mixer-fader-container'),readout=strip.children.find(n=>n.className==='mixer-db'),input=box.children[0];
  name.style.color=colors[i];name.tag='button';name.setAttribute('type','button');name.dataset.mixPart=['drum909','drum808','chicago','miami','breaks'][i];name.setAttribute('aria-label','Open '+c.label+' sound controls');const hint=new Element('small');hint.textContent='Sound';name.appendChild(hint);strip.children=[name,box,readout];strip.className+=' funkybeats-typed-unit';
  for(const[k,v]of Object.entries({min:c.min,max:c.max,step:c.step,value:c.value}))input.setAttribute(k,v);
  input.dataset.param=c.id;input.dataset.nativeParam=c.id;input.dataset.paramOccurrence=c.occurrence??i;input.setAttribute('aria-label',c.label);input.setAttribute('aria-valuetext',c.display);
  readout.textContent=c.display;readout.dataset.paramValue=c.id;
  return serialize(strip);
 });
 return '<div class="funkybeats-mixer" data-upstream="809e1e78">'+projected.join('')+'</div>';
}
