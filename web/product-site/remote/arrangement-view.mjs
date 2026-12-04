// SPDX-License-Identifier: GPL-3.0-only
// Read-only Song projection. The existing Arrangement remains the sole Draft
// model. No native Song writes, inferred transport, or synthesized note data.
const WINDOW=16, ROW_LIMIT=1024, PARTS=5, PATTERNS=32;
const BAR=56, ROW=40, HEADER=28;
const esc=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const integer=(n,min,max)=>Number.isInteger(n)&&n>=min&&n<=max;

export function projectSongWindow(rows,tracks,requestedStart=0){
 if(!Array.isArray(rows)||rows.length>ROW_LIMIT||!Array.isArray(tracks)||tracks.length!==PARTS||!Number.isSafeInteger(requestedStart)||requestedStart<0)throw Error('Invalid Song projection');
 const lanes=tracks.map(t=>{
  if(!t||!integer(t.index,0,PARTS-1)||typeof t.label!=='string'||!/^#[0-9a-f]{6}$/i.test(t.color))throw Error('Invalid track identity');
  return {part:t.index,label:t.label,color:t.color,clips:[]};
 });
 if(new Set(lanes.map(t=>t.part)).size!==PARTS)throw Error('Duplicate track identity');
 let total=0;
 const spans=Array.from(rows,(r,row)=>{
  if(!r||!Array.isArray(r.patterns)||r.patterns.length!==PARTS||Array.from(r.patterns).some(n=>!integer(n,0,PATTERNS-1))||!integer(r.repeats,1,8))throw Error('Invalid Song row');
  const start=total;total+=r.repeats;return {row,start,end:total,patterns:r.patterns};
 });
 const start=Math.min(Math.floor(requestedStart/WINDOW)*WINDOW,Math.floor(Math.max(0,total-1)/WINDOW)*WINDOW),end=Math.min(start+WINDOW,total);
 for(const r of spans){
  const left=Math.max(start,r.start),right=Math.min(end,r.end);
  if(left>=right)continue;
  for(const t of lanes)t.clips.push({row:r.row,pattern:r.patterns[t.part],start:left-start,end:right-start,offset:left-r.start});
 }
 return {start,end,total,window:WINDOW,previous:start===0?null:start-WINDOW,next:end<total?start+WINDOW:null,lanes};
}

// A bar in this view is one Song repetition, not an assumed 4/4 duration.
// Track header and accessible row editing remain outside the SVG.
export function renderSongGrid(p){
 const width=BAR*p.window,height=HEADER+ROW*PARTS;
 const bars=Array.from({length:p.window},(_,i)=>{
  const x=i*BAR,major=(p.start+i)%4===0;
  return `<path class="song-time-grid${major?' major':''}" d="M${x} 0V${height}" stroke="${major?'#415052':'#28383d'}" stroke-width="1"/><text class="song-time-tick" x="${x+5}" y="18" fill="#9caaa8" font-size="12">${p.start+i+1}</text>`;
 }).join('');
 const lanes=p.lanes.map((t,i)=>{
  const y=HEADER+i*ROW;
  return `<path class="song-track-divider" d="M0 ${y}H${width}" stroke="#28383d" stroke-width="1"/>`+t.clips.map(c=>{
   const x=c.start*BAR+2,w=(c.end-c.start)*BAR-4;
   const ticks=Array.from({length:c.end-c.start-1},(_,k)=>`<path d="M${x+(k+1)*BAR-2} ${y+7}v${ROW-14}" stroke="${t.color}" opacity=".26"/>`).join('');
   return `<g data-song-clip="${t.part}:${c.row}"><rect x="${x}" y="${y+4}" width="${w}" height="${ROW-8}" rx="4" fill="${t.color}" fill-opacity=".15" stroke="${t.color}" stroke-opacity=".65"/><rect x="${x}" y="${y+4}" width="3" height="${ROW-8}" rx="1" fill="${t.color}"/>${ticks}<text x="${x+8}" y="${y+19}" fill="${t.color}" font-size="13" font-weight="700">P${c.pattern+1}</text><text x="${x+8}" y="${y+30}" fill="#9caaa8" font-size="9">ROW ${c.row+1}${c.offset?' ↪':''}</text></g>`;
  }).join('');
 }).join('');
 return `<svg xmlns="http://www.w3.org/2000/svg" class="song-timeline-svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" aria-hidden="true"><rect class="song-time-bg" width="${width}" height="${height}" fill="#050a0d"/>${bars}${lanes}${p.total?'':`<text class="song-time-tick" x="12" y="${HEADER+ROW*2+18}" font-size="15" fill="#9caaa8">No song rows</text>`}</svg>`;
}

export function renderSongTimeline(rows,tracks,start=0){
 const p=projectSongWindow(rows,tracks,start);
 const button=(label,target)=>`<button type="button" data-song-window="${target??''}" aria-label="${label}"${target===null?' disabled':''}>${label}</button>`;
 const heads=p.lanes.map(t=>`<div class="song-track-head" style="--part:${t.color}">${esc(t.label)}</div>`).join('');
 return `<section class="song-timeline" aria-label="Draft arrangement timeline" data-song-start="${p.start}"><div class="song-timeline-toolbar"><strong>Arrangement</strong><span>Draft · ${p.total?`${p.start+1}–${p.end} / ${p.total}`:'No song rows'}</span><div class="song-timeline-pages">${button('Previous',p.previous)}${button('Next',p.next)}</div></div><div class="song-timeline-layout"><div class="song-timeline-scroll" tabindex="0" aria-label="Song repetitions; use row editor below to change repeats">${renderSongGrid(p)}</div><div class="song-timeline-heads" aria-hidden="true"><div class="song-track-header">TRACK</div>${heads}</div></div></section>`;
}
