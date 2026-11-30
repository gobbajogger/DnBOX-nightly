// Browser file picker, preview and confirmation.
import{installWorkspaceDraft,hasDraftChanges}from'./draft-file.mjs';
export function bindDraftFiles({document,window,codec,state,getContext,restoreContext,cancel,render,status,download,restoreFocus}){
 const $=id=>document.getElementById(id),dialog=$('draft-dialog'),fileInput=$('draft-file');
 let pending=null,serial=0,active=true,opener=null;
 const clear=()=>{pending=null;$('draft-replace').disabled=true;};
 // Invalidate synchronously so a queued close event cannot discard a newly chosen file.
 const dismiss=()=>{serial++;clear();const trigger=opener;opener=null;dialog.close();return trigger;};
 const closeAndFocus=()=>{const trigger=dismiss();restoreFocus?.(trigger);};
 clear();
 dialog.oncancel=event=>{event.preventDefault();closeAndFocus();};
 const open=trigger=>{if(!active)return;opener=trigger;fileInput.click();};
 $('draft-open').onclick=event=>open(event.currentTarget);
 fileInput.oncancel=()=>{opener=null;};
 $('draft-save').onclick=()=>{if(!active)return;try{cancel();const text=codec.encode(codec.capture(state,getContext()));if(download)download(text);else{const url=URL.createObjectURL(new Blob([text],{type:'application/json'})),a=document.createElement('a');a.href=url;a.download='DnBOX-local-draft-v1.json';a.click();setTimeout(()=>URL.revokeObjectURL(url),30000);}status('Download requested. Keep the local draft file and reopen it to verify. Not a native project; not applied.');}catch(e){status(e.message);}};
 $('draft-file').onchange=async e=>{const own=++serial;clear();const f=e.target.files?.[0];e.target.value='';if(!f||!active)return;try{if(f.size>4*1024*1024)throw Error('Local draft exceeds 4 MiB.');const text=await f.text();if(own!==serial||!active)return;const doc=codec.decode(text);pending=doc;$('draft-preview').textContent=`${doc.notes.length} notes · ${doc.parameters.length} parameter entries · ${doc.motion.values.filter(v=>v!==null).length} Motion points · ${doc.song.length} song rows. Exact source identity matches. Replace current local draft? Undo/Redo and clipboard will reset; original source stays separate. Save current work first. No native apply, playback or connected state.`;$('draft-replace').disabled=false;if(!$('draft-dialog').open)$('draft-dialog').showModal();}catch(error){if(own!==serial||!active)return;clear();$('draft-preview').textContent=error.message;if(!$('draft-dialog').open)$('draft-dialog').showModal();status(error.message);}};
 $('draft-cancel').onclick=closeAndFocus;
 $('draft-replace').onclick=()=>{if(!pending||!active)return;try{cancel();const context=installWorkspaceDraft(state,codec,pending);restoreContext(context);const trigger=dismiss();render();restoreFocus?.(trigger);status('Opened local draft. Undo/Redo and clipboard reset. Not connected or applied; keep your draft file.');}catch(e){status(e.message);}};
 window.addEventListener('pagehide',()=>{active=false;serial++;clear();opener=null;fileInput.value='';if(dialog.open)dismiss();});
 window.addEventListener('pageshow',()=>{active=true;});
 window.addEventListener('beforeunload',event=>{if(hasDraftChanges(state,codec)){event.preventDefault();event.returnValue='';}});
 return open;
}
