// SPDX-License-Identifier: GPL-3.0-only
// THE shared live-glyph renderer for the Remote and website. Strokes and easing
// come from aa-ease.mjs, vendored 1:1 from Lead's renderer-aa-ease.js (Xiaolin Wu
// AA at 0..16 coverage with firmware px_blend, critically damped ease settling in
// 160 ms). Shapes come from the engine curves: the four reference kinds
// (chicago-wave, juno-wave, juno-width, 909-bd-decay) are painted by Lead's own
// paintGlyph; every other glyph family's polyline comes from glyph-render.mjs
// and is stroked by the same Wu/px_blend code. Pixels are written into an
// ImageData at device resolution (devicePixelRatio), so there is no upscaling.
// A frame is requested only while a value is moving; idle glyphs schedule
// nothing. prefers-reduced-motion jumps straight to the target.
import{render,unit,familyOf as fnOf,tuneChrome}from'./glyph-render.mjs';
import{INK,FACE_THEME,OMEGA,easeCreate,easeSetTarget,easeStep,paintGlyph,strokePoly}from'./aa-ease.mjs';
export const SETTLE_MS=160;
export const SETTLE_EPS=0.005;
export const FACE=FACE_THEME; // #101a1f panel (page-01 / R22 night face)
// Which glyphs Lead's reference paints directly.
export function referenceKind(fn,engine){
 const f=fnOf(fn),e=String(engine||'').toLowerCase();
 if(f==='WAVE')return e==='miami'||e==='juno'?'juno-wave':e==='chicago'?'chicago-wave':null;
 if(f==='WIDTH')return 'juno-width';
 // One DECAY role glyph on every part and engine (the R22 909 decay reference).
 if(f==='DECAY')return '909-bd-decay';
 return null;
}
// SVG path "M x y L x y ... M ..." into polylines.
export function polylines(d){
 const out=[];let cur=null;
 for(const m of String(d).matchAll(/([ML])\s*(-?[\d.]+)[ ,]+(-?[\d.]+)/g)){
  if(m[1]==='M'||!cur){cur=[];out.push(cur);}cur.push([+m[2],+m[3]]);
 }
 return out;
}
// Paint one glyph into RGBA pixels (w x h device px). value01 is 0..1.
export function paintPixels(data,w,h,fn,value01,engine,state={}){
 for(let i=0;i<data.length;i+=4){data[i]=FACE[0];data[i+1]=FACE[1];data[i+2]=FACE[2];data[i+3]=255;}
 const pad=Math.max(1,Math.round(h*0.08)),gx=pad,gy=pad,gw=w-2*pad,gh=h-2*pad;
 const kind=referenceKind(fn,engine);
 if(kind){paintGlyph({data,width:w,height:h},kind,unit(value01)*127,gx,gy,gw,gh,INK);return kind;}
 const r=render(fn,value01,engine,{...state,valueDomain:'normalized'}),vw=r.cell?102:(r.boxW||40),vh=r.cell?26:24,scale=Math.min(gw/vw,gh/vh);
 // The reel diameter is physical geometry. Preserve it in wide or tall cards.
 const sx=/^(TAPE|PIPS[234])$/.test(r.fn)?scale:gw/vw,sy=/^(TAPE|PIPS[234])$/.test(r.fn)?scale:gh/vh;
 const left=gx+(gw-sx*vw)/2,top=gy+(gh-sy*vh)/2;
 const at=([x,y])=>[left+x*sx,top+y*sy],tc=r.fn==='TUNE'?tuneChrome(value01):null;
 // TUNE: dim baseline + tick first, then the contour, then (only while live) the white hit cursor.
 const dim=k=>INK.map((c,i)=>Math.round(FACE[i]+(c-FACE[i])*k));
 const fillRect=([x0,y0,x1,y1],col)=>{const[a,b]=at([x0,y0]),[c,d]=at([x1,y1]);for(let y=Math.round(b);y<Math.max(Math.round(b)+1,Math.round(d));y++)for(let x=Math.round(a);x<Math.max(Math.round(a)+1,Math.round(c));x++){if(x<0||y<0||x>=w||y>=h)continue;const k=(y*w+x)*4;data[k]=col[0];data[k+1]=col[1];data[k+2]=col[2];}};
 if(tc){for(const line of polylines(tc.base))strokePoly(data,w,h,line.map(at),dim(0.3));for(const line of polylines(tc.hatch))strokePoly(data,w,h,line.map(at),dim(0.18));for(const line of polylines(tc.tick))strokePoly(data,w,h,line.map(at),dim(0.7));}
 if(r.dim)for(const line of polylines(r.dim))strokePoly(data,w,h,line.map(at),dim(0.4));
 const plot=(x,y,col)=>{if(x<0||y<0||x>=w||y>=h)return;const k=(y*w+x)*4;data[k]=col[0];data[k+1]=col[1];data[k+2]=col[2];};
 // KNOBPIPS: 1 device-px outlined boxes, hollow inside. Do not fill them as C_LINE (that is SLICES).
 const strokeRect=([x0,y0,x1,y1],col)=>{let[a,b]=at([x0,y0]),[c,d]=at([x1,y1]);a=Math.round(a);b=Math.round(b);c=Math.round(c);d=Math.round(d);if(c<a)[a,c]=[c,a];if(d<b)[b,d]=[d,b];c=Math.max(a+2,c);d=Math.max(b+2,d);for(let x=a;x<c;x++){plot(x,b,col);plot(x,d-1,col);}for(let y=b;y<d;y++){plot(a,y,col);plot(c-1,y,col);}};
 if(r.pipBox)for(const rc of r.fillDim??[])strokeRect(rc,dim(0.4));
 else for(const rc of r.fillDim??[])fillRect(rc,dim(0.3));
 for(const rc of r.fill??[])fillRect(rc,rc[4]!=null?dim(rc[4]):INK); // a 5th entry blends C_LINE toward the ink (BREAK GROOVE pips)
 // ATTACK ink is white for the first 30 ms of a live hit (ui_drum_voice.inc DG_ATTACK); otherwise part ink.
 const ink=state.live&&(r.fn==='BEATER'||r.fn==='ATTACK')&&(state.age??99)<30?[255,255,255]:INK;
 for(const line of polylines(r.d))strokePoly(data,w,h,line.map(at),ink);
 // White hit cursor (ui_curve_cursor, cv_rect 3x3 against 1 px strokes), only while the voice is live.
 if(tc&&state.live){const[cx,cy]=at(tc.cursor);for(let y=Math.round(cy)-1;y<=Math.round(cy)+1;y++)for(let x=Math.round(cx)-1;x<=Math.round(cx)+1;x++){if(x<0||y<0||x>=w||y>=h)continue;const k=(y*w+x)*4;data[k]=data[k+1]=data[k+2]=255;}}
 return r.fn;
}
export class GlyphAnimator{
 constructor({value=0,draw,raf=globalThis.requestAnimationFrame?.bind(globalThis),reduced=()=>!!globalThis.matchMedia?.('(prefers-reduced-motion: reduce)').matches}={}){
  this.e=easeCreate(value);this.draw=draw;this.raf=raf;this.reduced=reduced;this.pending=0;this.last=null;this.frames=0;draw?.(value);
 }
 get value(){return this.e.y;} get target(){return this.e.target;} get idle(){return !this.pending;}
 set(target){target=Number(target);if(!Number.isFinite(target))return;if(target===this.e.target&&this.e.y===target)return;easeSetTarget(this.e,target);
  if(this.reduced()||!this.raf){this.e.y=target;this.e.v=0;this.draw?.(target);return;}
  if(!this.pending){this.last=null;this.pending=this.raf(t=>this.tick(t));}}
 tick(t){this.pending=0;const dt=this.last==null?1/60:Math.min(0.05,Math.max(0,(t-this.last)/1000));this.last=t;
  easeStep(this.e,dt,OMEGA);this.frames++;
  if(Math.abs(this.e.y-this.e.target)<=SETTLE_EPS*0.1&&Math.abs(this.e.v)<0.05){this.e.y=this.e.target;this.e.v=0;}
  this.draw?.(this.e.y);
  if(this.e.y!==this.e.target)this.pending=this.raf(n=>this.tick(n));}
}
export function drawGlyph(canvas,fn,value01,engine,state={}){
 const dpr=Math.max(1,globalThis.devicePixelRatio||1),w=Math.max(8,Math.round((canvas.clientWidth||40)*dpr)),h=Math.max(8,Math.round((canvas.clientHeight||24)*dpr));
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h;}
 const ctx=canvas.getContext?.('2d');if(!ctx)return;const img=ctx.createImageData(w,h);paintPixels(img.data,w,h,fn,value01,engine,state);ctx.putImageData(img,0,0);
}
const live=new WeakMap();
const sizeOf=c=>{const dpr=Math.max(1,globalThis.devicePixelRatio||1);return [Math.max(8,Math.round((c.clientWidth||40)*dpr)),Math.max(8,Math.round((c.clientHeight||24)*dpr))];};
// Container queries size the BREAK generator glyph after the first paint. Repaint when the
// laid-out CSS size no longer matches the bitmap, or the pips are upscaled into ovals.
const glyphRo=typeof ResizeObserver==='undefined'?null:new ResizeObserver(entries=>{
 for(const en of entries){const el=en.target,a=live.get(el),c=el.querySelector?.('canvas');if(!a||!c||!c.clientWidth||!c.clientHeight)continue;const[w,h]=sizeOf(c);if(c.width!==w||c.height!==h)a.draw?.(a.value);}
});
export function mountLiveGlyphs(root){
 if(!root?.querySelectorAll||typeof document==='undefined')return 0;let n=0;
 for(const el of root.querySelectorAll('[data-glyph-fn]')){
  if(live.has(el))continue;const fn=el.dataset.glyphFn,engine=el.dataset.glyphEngine||'chicago';
  const c=document.createElement('canvas');c.className='glyph-canvas';c.setAttribute('aria-hidden','true');el.replaceChildren(c);
  const a=new GlyphAnimator({value:unit(el.dataset.glyphValue,el.dataset.glyphDomain??'normalized'),draw:v=>drawGlyph(c,fn,v,engine)});live.set(el,a);el.glyphAnimator=a;n++;
  glyphRo?.observe(el);
 }
 return n;
}
export function setGlyphValue(el,value,domain='normalized'){const normalized=unit(value,domain);el.dataset.glyphValue=String(normalized);el.dataset.glyphDomain='normalized';live.get(el)?.set(normalized);}
