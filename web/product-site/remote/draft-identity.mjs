// Shared bounded identity law for LOCAL draft files and every note allocation path.
export const MAX_DRAFT_ID=1_000_000_000;
export const V1_DRAFT_SOURCES=Object.freeze(['trace','catalog','components','source-sounds']);
export const V2_DRAFT_SOURCES=Object.freeze([...V1_DRAFT_SOURCES,'firmware-labels','firmware-engines','preset-banks']);

// Decode and hash one response so Draft describes the exact catalog the editor is using.
export async function readDraftSource(name){
 const path='./'+name+'.json';
 const inNode=typeof process!=='undefined'&&!!process.versions?.node&&typeof window==='undefined';
 if(inNode){
  const [{readFileSync},{createHash}]=await Promise.all([import('node:fs'),import('node:crypto')]);
  const bytes=readFileSync(new URL(path,import.meta.url));
  return {data:JSON.parse(bytes.toString('utf8')),sha256:createHash('sha256').update(bytes).digest('hex')};
 }
 const response=await fetch(path);
 if(!response.ok)throw Error('Example unavailable');
 const bytes=await response.arrayBuffer();
 const data=JSON.parse(new TextDecoder().decode(bytes));
 const digest=await crypto.subtle.digest('SHA-256',bytes);
 const sha256=Array.from(new Uint8Array(digest),byte=>byte.toString(16).padStart(2,'0')).join('');
 return {data,sha256};
}

export function allocateDraftIds(notes,count,next=0){
 if(!Array.isArray(notes)||!Number.isSafeInteger(count)||count<1||count>MAX_DRAFT_ID+1)throw Error('Invalid local identity allocation');
 const used=new Set(notes.map(n=>n.id)),occupied=[...used].filter(id=>typeof id==='string'&&/^draft(?:0|[1-9]\d*)$/.test(id)&&Number(id.slice(5))<=MAX_DRAFT_ID).length;if(count+occupied>MAX_DRAFT_ID+1)throw Error('No free local draft identities');
 let at=Number.isSafeInteger(next)&&next>=0&&next<=MAX_DRAFT_ID?next:0;const ids=[];
 for(let i=0;i<count;i++){
  while(used.has('draft'+at))at=at===MAX_DRAFT_ID?0:at+1;
  const id='draft'+at;ids.push(id);used.add(id);at=at===MAX_DRAFT_ID?0:at+1;
 }
 return{ids,next:at};
}
