// SPDX-License-Identifier: GPL-3.0-only
import test from 'node:test';
import assert from 'node:assert/strict';
import {FIRMWARE_GLYPHS,pictogramPixels,pictogramSvg,cssVars} from '../../web/product-site/remote/fw-glyphs.mjs';
function oracle(rows,scale){
 const bits=rows.map(row=>parseInt(row.replaceAll('#','1').replaceAll('.','0'),2));
 let above=0,out=[];
 for(let y=0;y<9;y++){
  const row=bits[y],below=bits[y+1]??0;
  for(let bit=256,x=0;bit;bit>>=1,x+=scale){
   if(row&bit){for(let j=0;j<scale;j++)for(let i=0;i<scale;i++)out.push([x+i,y*scale+j,16]);continue;}
   for(let corner=0;corner<4;corner++){
    const right=corner&1,lower=corner>>1;
    if(!(row&(right?bit>>1:bit<<1))||!((lower?below:above)&bit))continue;
    let edgeY=y*scale+lower*(scale-1);
    for(let span=scale;span>0;span--,edgeY+=lower?-1:1){
     let px=x+right*(scale-1);
     for(let left=span;left>0;left--,px+=right?-1:1)out.push([px,edgeY,left===1?4:12]);
    }
    if(scale===1)break;
   }
  }
  above=row;
 }
 return out;
}
test('all native masks at sizes 1–3 preserve exact ordered corner coverage',()=>{
 assert.equal(FIRMWARE_GLYPHS.firmwareSha,'198c1b072ecd2f9dfedd8789d7e5427b8b59edb5');
 for(const [name,rows] of Object.entries(FIRMWARE_GLYPHS.pictograms))for(const scale of [1,2,3]){
  const expected=oracle(rows,scale);
  assert.deepEqual(pictogramPixels(name,scale),expected,name+' @ '+scale);
  const actual=[...pictogramSvg(name,{scale}).matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1"(?: fill-opacity="([^"]+)")?\/>/g)].map(m=>[+m[1],+m[2],m[3]?+m[3]*16:16]);
  assert.deepEqual(actual,expected,name+' SVG @ '+scale);
 }
 assert.throws(()=>pictogramPixels('PLAY',0));assert.throws(()=>pictogramPixels('PLAY',4));
 assert.throws(()=>pictogramPixels('NOT_A_GLYPH',2));
 assert.ok(pictogramSvg('PLAY',{label:'" < &'}).includes('&quot; &lt; &amp;'));
});
test('current native drum cell and accent geometry drives shared CSS variables',()=>{
 const d=FIRMWARE_GLYPHS.drumGrid,v=cssVars();
 assert.deepEqual(d.columnX,{left:36,pitch:12,beatGap:3,beatGapShift:2});
 assert.deepEqual([d.cell.w,d.cell.h,d.accentOn.w,d.accentOff.h,d.beyondLength.w,d.beyondLength.h],[11,9,7,1,3,1]);
 assert.equal(v['--fw-cell-aspect'],'11 / 9');assert.equal(v['--fw-fired-w'],'63.636%');
});

import {DRUM_VOICE_GEOMETRY} from '../../web/product-site/remote/drum-voice-icons.generated.mjs';
import {renderFunkyBeatsDrums} from '../../web/product-site/remote/funkybeats-view.mjs';
import {firmwareGlyph} from '../../web/product-site/remote/daw-ui.mjs';
import {render,renderSvg} from '../../web/product-site/remote/glyph-render.mjs';

// #1039 uses native dictionary-compressed voice paths and the UP pictogram for Accent.
test('both production drum grids contain the 22 decoded voice bodies and native Accent raster',()=>{
 const geometry=[];
 for(const kit of ['909','808']){
  assert.equal(DRUM_VOICE_GEOMETRY[kit].length,11);
  const html=renderFunkyBeatsDrums({kit,notes:[],endSample:16000,accents:Array(16).fill(false),length:16,selected:0});
  for(const [name,path] of DRUM_VOICE_GEOMETRY[kit]){
   assert.ok(html.includes('data-voice-glyph="'+name+'"'),kit+' '+name);
   assert.ok(html.includes('d="'+path+'"'),kit+' '+name+' path');
   const polys=path.split('M').slice(1).map(p=>p.split('L').map(x=>x.split(' ').map(Number)));
   geometry.push(polys);
  }
  const accent=html.match(/<svg[^>]*data-voice-glyph="ACCENT"[^>]*>[\s\S]*?<\/svg>/)?.[0];
  assert.ok(accent);
  const rects=[...accent.matchAll(/<rect x="(\d+)" y="(\d+)" width="1" height="1" fill="currentColor" stroke="none" opacity="([^"]+)">/g)].map(m=>[+m[1],+m[2],+m[3]*16]);
  assert.deepEqual(rects,pictogramPixels('UP',1));
 }
 assert.equal(geometry.flat().length,114);
 assert.equal(geometry.flat(2).length,825);
 let h=2166136261;for(const c of JSON.stringify(geometry))h=Math.imul(h^c.charCodeAt(0),16777619)>>>0;
 assert.equal(h.toString(16),'1dbc93db','native coordinate inventory at 198c1b072ecd2f9dfedd8789d7e5427b8b59edb5');
});
test('steady drum and MIAMI TUNE route by address without reusing the 909 kick sweep',()=>{
 assert.equal(firmwareGlyph('TUNE',{engine:'drum909',ref:'1:0:0:0'}),'TUNE');
 for(const [engine,ref] of [['drum909','1:0:1:0'],['drum808','1:1:0:3'],['miami','1:2:0:7@MIAMI'],['miami','1:2:1:7@MIAMI']]){
  assert.equal(firmwareGlyph('TUNE',{engine,ref}),'STEADYTUNE');
  let last=Infinity;
  for(let raw=0;raw<=127;raw++){
   const result=render('STEADYTUNE',raw,engine,{valueDomain:'raw127'});
   assert.equal(result.fn,'STEADYTUNE');
   const pts=[...result.d.matchAll(/[ML]([\d.]+) ([\d.]+)/g)].map(m=>[+m[1],+m[2]]);
   assert.equal(pts.length,2);assert.equal(pts[0][1],pts[1][1]);assert.ok(pts[0][1]<=last);last=pts[0][1];assert.ok(result.dim);
  }
  assert.ok(!renderSvg('STEADYTUNE',.5,engine).includes('fill="#fff"'));
 }
});
