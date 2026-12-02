// SPDX-License-Identifier: GPL-3.0-only
import {CAP,NOTIFY_KIND} from './dnr3.mjs';

const activePattern=v=>Number.isInteger(v)&&v>=0&&v<32;
const requiredCapabilities=CAP.CUE|CAP.WATCH;
const supportsCue=transport=>((transport.hello()?.caps??0)&requiredCapabilities)===requiredCapabilities;
export function clipCueBlock(state){
 if(state.clip_mode)return 'clip';
 if(state.song_on&&state.playing)return 'song';
 return null;
}
function blockMessage(reason){
 return reason==='song'?'Hardware Song playing. Stop playback to use Live Cue.':'Turn off controller clip mode to launch patterns here. These are Draft selections.';
}
function cues(state){
 const valid=(array)=>Array.isArray(array)&&array.length===5&&array.every(v=>activePattern(v)||v===127);
 if(!valid(state?.ppat)||!valid(state?.pcue))throw Error('Invalid pattern state');
 return {ppat:state.ppat,pcue:state.pcue};
}
export function createLiveClips({link,onChange}){
 let session=0,visible=false,snapshot=null,source='draft',mode='draft',pending=null,revision=0,lastMessage;
 function show(next,fields,message){
  source=next;snapshot=fields;lastMessage=message;
  if(source!=='firmware')mode='draft';
  onChange({source,mode,firmware:snapshot,message,pending,busy:pending!==null});
 }
 function current(mine,transport){return visible&&mine===session&&transport===link()&&transport?.connected();}
 async function read(mine,transport,message){
  if(!current(mine,transport))return;
  const seen=revision;
  try{
   const state=await transport.readClips();
   if(!current(mine,transport))return;
   if(!state)throw Error('Connection changed');
   const blocked=clipCueBlock(state);
   if(blocked){show('unsupported',null,blockMessage(blocked));return;}
   if(seen===revision||!snapshot)show('firmware',cues(state),message);
  }catch{
   if(current(mine,transport))show('unavailable',null,'Firmware pattern state unavailable. These are Draft selections.');
  }
 }
 function activate(){
  visible=true;const mine=++session;revision=0;pending=null;mode='draft';
  const transport=link();
  if(!transport?.connected()){show('draft',null);return;}
  if(!supportsCue(transport)) {
   show('unsupported',null,'This firmware does not offer live pattern launch. These are Draft selections.');return;
  }
  show('loading',null);void read(mine,transport);
 }
 function chooseMode(next){
  if(!visible||!['draft','live'].includes(next))return false;
  if(next==='live'&&(source!=='firmware'||pending||!link()?.connected()))return false;
  if(next!==mode){mode=next;show(source,snapshot,next==='live'?undefined:lastMessage);}
  return true;
 }
 async function cue(part,pat){
  if(!visible||!Number.isInteger(part)||part<0||part>4||!activePattern(pat))return false;
  const mine=session,transport=link();
  if(mode!=='live'||source!=='firmware'||!current(mine,transport))return false;
  if(pending)return true;
  const request={part,pat};pending=request;
  const canSend=()=>current(mine,transport)&&mode==='live'&&source==='firmware'&&pending===request;
  show('firmware',snapshot,`Confirming pattern P${pat+1}…`);
  try{
   const state=await transport.confirmClip(part,pat,{canSend});
   if(!current(mine,transport))return true;
   pending=null;
   if(state?.blocked){show('unsupported',null,blockMessage(state.blocked));return true;}
   const confirmed=cues(state);
   const active=confirmed.ppat[part]===pat,queued=confirmed.pcue[part]===pat;
   if(!active&&!queued)throw Error('Device did not select the requested pattern');
   show('firmware',confirmed,`Pattern P${pat+1} ${queued?'queued':'active'}.`);
  }catch{
   if(!current(mine,transport))return true;
   const message=mode==='draft'?undefined:'Pattern was not confirmed.';
   pending=null;mode='draft';
   show('loading',null,message);
   await read(mine,transport,message);
  }
  return true;
 }
 function notify(event){
  const transport=link();
  if(!visible||!transport?.connected())return;
  if(event.kind===NOTIFY_KIND.TRANSPORT&&supportsCue(transport)){void read(session,transport);return;}
  if(!['firmware','loading'].includes(source))return;
  if(event.type==='resync'){void read(session,transport);return;}
  if([NOTIFY_KIND.CUE,NOTIFY_KIND.PATTERN].includes(event.kind)&&source==='firmware'){
   try{const state=cues(event.fields);++revision;show('firmware',state,pending||mode==='draft'?lastMessage:undefined);}catch{void read(session,transport);}
  }
 }
 return {activate,chooseMode,cue,notify,close(){visible=false;++session;pending=null;mode='draft';source='draft';snapshot=null;}};
}
