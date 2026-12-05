// SPDX-License-Identifier: GPL-3.0-only
import {CAP,NOTIFY_KIND} from './dnr3.mjs';

const activePattern=v=>Number.isInteger(v)&&v>=0&&v<32;
const clipMode='Turn off controller clip mode to launch patterns here. These are Draft selections.';
function cues(state){
 const valid=array=>Array.isArray(array)&&array.length===5&&Array.from(array).every(v=>activePattern(v)||v===127);
 if(!valid(state?.ppat)||!valid(state?.pcue))throw Error('Invalid pattern state');
 return {ppat:[...state.ppat],pcue:[...state.pcue]};
}
export function createLiveClips({link,onChange}){
 let session=0,visible=false,snapshot=null,source='draft',active=null,recovering=false,revision=0,readId=0,lastMessage;
 const waiting=new Map();let owner=null,peer=null;
 const peerOf=t=>t?.drumClient?.()??t;
 function current(mine,transport){return visible&&mine===session&&transport===link()&&transport===owner&&transport?.connected()&&peerOf(transport)===peer;}
 function accepting(){return source==='firmware'&&!recovering&&current(session,link());}
 function show(next=source,fields=snapshot,message=lastMessage){
  source=next;snapshot=fields;lastMessage=message;
  const requests=Array(5).fill(null);
  if(active&&!active.cancelled)requests[active.part]={pattern:active.pat,phase:'submitting'};
  for(const [part,pat] of waiting)requests[part]={pattern:pat,phase:'waiting'};
  onChange({source,firmware:snapshot,message,busy:!!active||recovering||waiting.size>0,requests,accepting:!!accepting()});
 }
 function retire(){++session;waiting.clear();if(active)active.cancelled=true;active=null;recovering=false;revision=0;++readId;lastMessage=undefined;}
 async function read(mine,transport,message){
  if(!current(mine,transport))return;
  const seen=revision,ticket=++readId;
  try{
   const state=await transport.readClips();
   if(!current(mine,transport)||ticket!==readId)return;
   if(!state)throw Error('Connection changed');
   if(state.clip_mode){waiting.clear();if(active)active.cancelled=true;show('unsupported',null,clipMode);return;}
   if(seen===revision||!snapshot)show('firmware',cues(state),message??'');
  }catch{
   if(current(mine,transport)&&ticket===readId){waiting.clear();if(active)active.cancelled=true;show('unavailable',null,'Firmware pattern state unavailable. These are Draft selections.');}
  }
 }
 function activate(){
  const transport=link(),nextPeer=peerOf(transport);
  if(visible&&transport===owner&&nextPeer===peer&&transport?.connected()&&['loading','firmware'].includes(source))return;
  retire();visible=true;owner=transport;peer=nextPeer;const mine=session;
  if(!transport?.connected()){show('draft',null,'');return;}
  const caps=transport.hello()?.caps??0;
  if((caps&(CAP.CUE|CAP.WATCH))!==(CAP.CUE|CAP.WATCH)){show('unsupported',null,'This firmware does not offer live pattern launch. These are Draft selections.');return;}
  show('loading',null,'');void read(mine,transport);
 }
 async function drain(){
  if(active||!accepting()||!waiting.size)return;
  const [part,pat]=waiting.entries().next().value;waiting.delete(part);
  const mine=session,transport=link(),seen=revision;
  const request=active={part,pat,cancelled:false};
  const canSend=()=>current(mine,transport)&&active===request&&!request.cancelled;
  show('firmware',snapshot,'Confirming pattern…');
  let message='';
  try{
   const state=await transport.confirmClip(part,pat,{canSend});
   if(!current(mine,transport)||active!==request)return;
   if(request.cancelled)throw Error('Launch retired');
   if(state?.blocked){waiting.clear();show('unsupported',null,clipMode);return;}
   const confirmed=cues(state);
   if(confirmed.ppat[part]!==pat&&confirmed.pcue[part]!==pat)throw Error('Device did not select the requested pattern');
   // An independent notification may have arrived after the command started.
   // Never replace that newer observation with the command's unversioned reply.
   if(seen===revision){++readId;snapshot=confirmed;}else await read(mine,transport);
   if(!current(mine,transport)||active!==request)return;
   if(request.cancelled)throw Error('Launch retired');
   if(source==='firmware')message=snapshot.pcue[part]===pat?'Pattern '+(pat+1)+' queued.':snapshot.ppat[part]===pat?'Pattern '+(pat+1)+' active.':'Pattern selection changed.';
  }catch{
   if(current(mine,transport)&&active===request){waiting.clear();recovering=true;show(source,snapshot,'Reading pattern state…');await read(mine,transport);message=request.cancelled?'Pending launches cancelled.':'Pattern was not confirmed.';}
  }finally{
   if(current(mine,transport)&&active===request){active=null;recovering=false;show(source,snapshot,source==='firmware'?message:lastMessage);void drain();}
  }
 }
 async function cue(part,pat){
  if(!Number.isInteger(part)||part<0||part>4||!activePattern(pat)||!accepting())return false;
  if(active?.part===part&&active.pat===pat){waiting.delete(part);show();return true;}
  waiting.set(part,pat);
  if(active){show();return true;}
  await drain();return true;
 }
 function cancelPending(){
  waiting.clear();if(active){active.cancelled=true;recovering=true;}
  if(visible)show();
 }
 function notify(event){
  const transport=link();
  if(!visible||!transport?.connected()||!['firmware','loading'].includes(source))return;
  if(event.type==='resync'){if(!recovering)void read(session,transport);return;}
  if([NOTIFY_KIND.CUE,NOTIFY_KIND.PATTERN].includes(event.kind)&&source==='firmware'){
   try{const state=cues(event.fields);++revision;show('firmware',state);}catch{if(!recovering)void read(session,transport);}
  }
 }
 return {activate,cue,notify,cancelPending,close(){visible=false;retire();owner=peer=null;source='draft';snapshot=null;}};
}
