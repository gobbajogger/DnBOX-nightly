// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {projectSongWindow,renderSongGrid,renderSongTimeline} from '../../web/product-site/remote/arrangement-view.mjs';

// Same visible order and firmware indices as #216 daw-ui.mjs TRACKS.
const tracks=[
 {index:0,label:'909',color:'#ff9628'}, {index:1,label:'808',color:'#ff4840'},
 {index:4,label:'BREAK',color:'#d678ff'}, {index:2,label:'Bass A',color:'#82f05a'},
 {index:3,label:'Bass B',color:'#46cdff'}
];
const rows=[{patterns:[0,1,2,3,4],repeats:4},{patterns:[5,6,7,8,9],repeats:8},{patterns:[10,11,12,13,14],repeats:8}];

test('timeline uses the actual native part indices, zero-based pattern IDs and repetition spans',()=>{
 const p=projectSongWindow(rows,tracks);
 assert.equal(p.total,20);
 assert.deepEqual(p.lanes.map(t=>t.part),[0,1,4,2,3]);
 assert.deepEqual(p.lanes[2].clips,[{row:0,pattern:4,start:0,end:4,offset:0},{row:1,pattern:9,start:4,end:12,offset:0},{row:2,pattern:14,start:12,end:16,offset:0}]);
 assert.deepEqual(p.lanes[3].clips.map(x=>x.pattern),[2,7,12]);
});
test('page boundary clips a repetition span without changing or losing the source row',()=>{
 const before=structuredClone(rows);const p=projectSongWindow(rows,tracks,16);
 assert.equal(p.start,16);assert.equal(p.end,20);
 assert.deepEqual(p.lanes[4].clips,[{row:2,pattern:13,start:0,end:4,offset:4}]);
 assert.equal(p.previous,0);assert.equal(p.next,null);assert.deepEqual(rows,before);
});
test('repeat edits change the projected total and clamp a now out-of-range page',()=>{
 const revised=structuredClone(rows);revised[2].repeats=1;
 const p=projectSongWindow(revised,tracks,16);
 assert.equal(p.total,13);assert.equal(p.start,0);assert.equal(p.end,13);
 assert.equal(p.next,null);
});
test('empty Song has no invented pattern, transport or playback state',()=>{
 const p=projectSongWindow([],tracks,32);
 assert.equal(p.total,0);assert.equal(p.start,0);assert.equal(p.end,0);
 assert.ok(p.lanes.every(t=>t.clips.length===0));
 const html=renderSongTimeline([],tracks,32);
 assert.match(html,/Draft/);assert.match(html,/No song rows/);
 assert.doesNotMatch(html,/data-song-clip=|playhead|data-firmware-pattern/);
});
test('maximum local Song remains a bounded sixteen-pass render, not native capacity',()=>{
 const full=Array.from({length:1024},()=>({patterns:[0,31,2,3,4],repeats:8}));
 const p=projectSongWindow(full,tracks,8191);
 assert.equal(p.total,8192);assert.equal(p.start,8176);assert.equal(p.end,8192);
 assert.equal(p.lanes.flatMap(t=>t.clips).length,10);assert.equal(p.next,null);
});
test('invalid Song or track mapping cannot render an apparently valid arrangement',()=>{
 for(const row of [{patterns:[0,1,2,3,32],repeats:1},{patterns:[0,1,2,3,4],repeats:0},{patterns:[0,1,2,3],repeats:1},{patterns:[0,1,2,3,4],repeats:9}])assert.throws(()=>projectSongWindow([row],tracks));
 assert.throws(()=>projectSongWindow(rows,[...tracks.slice(0,4),tracks[0]]));
 assert.throws(()=>projectSongWindow(rows,tracks,NaN));
});
test('SVG shows real pattern IDs and bounded segments, never a fabricated playhead',()=>{
 const svg=renderSongGrid(projectSongWindow(rows,tracks));
 assert.match(svg,/data-song-clip="4:0"/);assert.match(svg,/>P5</);
 assert.match(svg,/data-song-clip="2:0"/);assert.match(svg,/>P3</);
 assert.equal((svg.match(/data-song-clip=/g)||[]).length,15);
 assert.doesNotMatch(svg,/playhead|data-firmware-pattern/);
});
test('timeline navigation preserves truthful local authority and escapes labels',()=>{
 const html=renderSongTimeline(rows,tracks,0);
 assert.match(html,/Draft/);assert.match(html,/1–16 \/ 20/);
 assert.match(html,/data-song-window="16"/);
 const later=renderSongTimeline(rows,tracks,16);
 assert.match(later,/17–20 \/ 20/);assert.match(later,/data-song-window="0"/);
 const hostile=tracks.map((t,i)=>i===0?{...t,label:'<script>bad</script>'}:t);
 assert.doesNotMatch(renderSongTimeline(rows,hostile),/<script>/);
 assert.throws(()=>renderSongTimeline(rows,tracks.map((t,i)=>i===0?{...t,color:'" onload="evil'}:t)));
});
