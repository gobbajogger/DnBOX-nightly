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
