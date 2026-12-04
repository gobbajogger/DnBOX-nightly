// SPDX-License-Identifier: GPL-3.0-only
// Live R22 readouts. One renderer per function. The shape is the current value
// through that engine's transfer curve. Idle and zero-depth stay on one frame.
// WAVE and WIDTH: Lead's ANIM-SPEC readout (102x26, peak-normalised, pad 2).
// Integer division follows the firmware C source, which truncates toward zero:
//   firmware/src/app/ui_original_wave.h:30,33 (z/4) and :93 (/2, /16384), #869 94197fc8.
// Lead's Python proof used floor division (//). That changes 24-27 of the 56
// raw Chicago samples by one unit, but none of the 102x26 rows, so the golden
// fixture glyph-fixtures-102x26.json still holds for every engine.
// Rounding for the readout uses Python's round-half-even, as the proof does.
//   firmware/src/dsp/juno6.c:10 blep, :35-41 oscillator, :79 pulse width
//   experiments/original_synth/chicago_program.c:17-21,54-57
//   experiments/original_synth/chicago_program_private.h:4-5 gain maps
// Other curves cited from firmware repository main:
//   firmware/src/dsp/drum909.c:24-26,274-283 kick pitch drop
//   firmware/src/app/ui.c:8047-8071 attack click and 808 tone lowpass
//   firmware/src/app/ui.c:8084-8108 snappy noise and level meter
// Animation is re-render after interpolating the parameter. No decorative motion.

const MERGED={
 G023:'WAVE',G024:'WAVE',G025:'WAVE',G026:'WIDTH',G029:'WIDTH',
 G037:'ADSR',G038:'ADSR',G049:'ADSR',
 G015:'ATTACK',G048:'ATTACK',
 G016:'DECAY',G071:'DECAY',
 G027:'LFO',G028:'LFO',
 G050:'TAPE',G051:'TAPE',
 G021:'TONE',G054:'TONE',
 G013:'TUNE',G014:'TUNE',G017:'TUNE',
 G032:'FILTER',G033:'FILTER',G031:'ENV'
};
// Every G001-G082 id has a value-driven family. Names come from glyph-registry FUNCTION_GLYPH.
export const ID_FAMILY=Object.freeze(Object.fromEntries([
 ...['G001','G002','G003','G004','G005','G006','G007','G008','G009','G010','G011','G012'].map(id=>[id,'VOICE']),
 ['G013','TUNE'],['G014','TUNE'],['G015','ATTACK'],['G016','DECAY'],['G017','PITCH'],['G018','PDEPTH'],['G019','LEVEL'],['G020','DECAY'],
 ['G021','TONE'],['G022','LEVEL'],['G023','WAVE'],['G024','WAVE'],['G025','WAVE'],['G026','WIDTH'],['G027','LFO'],['G028','LFO'],
 ['G029','WIDTH'],['G030','LFO'],['G031','ENV'],['G032','FILTER'],['G033','FILTER'],['G034','HPF'],['G035','LEVEL'],['G036','GLIDE'],
 ['G037','ADSR'],['G038','ADSR'],['G039','DRIVE'],['G040','DRIVE'],['G041','LFO'],['G042','LFO'],['G043','LFO'],['G044','DRIVE'],
 ['G045','LFO'],['G046','LFO'],['G047','PAN'],['G048','ATTACK'],['G049','ADSR'],['G050','TAPE'],['G051','TAPE'],['G052','ECHO'],
 ['G053','ECHO'],['G054','TONE'],['G055','ECHO'],['G056','ECHO'],['G057','DRIVE'],['G058','ECHO'],['G059','LEVEL'],['G060','DRIVE'],
 ['G061','GATE'],['G062','COMP'],['G063','COMP'],['G064','COMP'],['G065','COMP'],['G066','LEVEL'],['G067','COMP'],['G068','COMP'],
 ['G069','COMP'],['G070','HPF'],['G071','DECAY'],['G072','PAN'],['G073','GATE'],['G074','GATE'],['G075','LEVEL'],['G076','GATE'],
 ['G077','LFO'],['G078','GATE'],['G079','GATE'],['G080','GLIDE'],['G081','LFO'],['G082','LFO']
]));
const NAMES={
 WAVE:'WAVE',WIDTH:'WIDTH',PWM:'WIDTH',PULSE:'WIDTH',ENV:'ENV',ADSR:'ADSR',LFO:'LFO',
 FILTER:'FILTER',CUTOFF:'FILTER',RES:'FILTER',TUNE:'TUNE',STEADYTUNE:'STEADYTUNE',PITCH:'PITCH',
 DECAY:'DECAY',ATTACK:'ATTACK',BEATER:'BEATER',DJF:'DJF',MSTPUMP:'MSTPUMP',PIPS2:'PIPS2',PIPS3:'PIPS3',PIPS4:'PIPS4',TAPE:'TAPE',WEAR:'TAPE',TONE:'TONE',LEVEL:'LEVEL',
 GLIDE:'GLIDE',PAN:'PAN',HPF:'HPF',LOWCUT:'HPF',PEAK:'FILTER',BALANCE:'PAN',
 BITE:'DRIVE',GNAW:'DRIVE',CRUSH:'DRIVE',DRIVE:'DRIVE',DIST:'DRIVE',SNAPPY:'DECAY',PDEPTH:'PDEPTH',PDPTH:'PDEPTH',DDEPTH:'PDEPTH',
 CHORUS:'LFO',CARRIER:'LFO',XMOD:'LFO',WOBBLE:'LFO',FM:'LFO',MORPH:'LFO',AUTOPAN:'LFO',PHASER:'LFO',MOTION:'LFO',
 TIME:'ECHO',FEEDBACK:'ECHO',REV:'ECHO',DLY:'ECHO',PINGPONG:'ECHO',RETURN:'LEVEL',SUSTAIN:'ADSR',RELEASE:'DECAY',
 COMP:'COMP',THRESH:'COMP',RATIO:'COMP',MAKEUP:'COMP',LIMIT:'COMP',GLUE:'COMP',PUMP:'COMP',
 LINK:'GATE',TEMPO:'GATE',SWING:'GATE',LOCK:'GATE',NOTE:'GATE',GATE:'GATE',SLIDE:'GLIDE',SUB:'SUB',ACCENT:'ACCENT',MIX:'LEVEL',CHANCE:'LEVEL',VOICE:'VOICE',
 STEREO:'STEREO',FM:'FM',CRUSHWAVE:'CRUSHWAVE',RATEHOLD:'RATEHOLD',METER:'METER',ENVGATE:'ENVGATE',STAIRS:'STAIRS',FXTYPE:'FXTYPE',POWER:'POWER',ARROW:'ARROW',CLOCK:'CLOCK',
 RAIL:'RAIL',BAR:'BAR',SCALE:'SCALE',OFF:'OFF',SHAPE:'SHAPE',ENVKNEE:'ENVKNEE',JHPF:'JHPF',CHORUSMIX:'CHORUSMIX',STRIPPIPS:'STRIPPIPS',BRKCOMPLEX:'BRKCOMPLEX',BRKANCHOR:'BRKANCHOR',BRKFILL:'BRKFILL',LOOPID:'LOOPID',DLEN:'DLEN',SEQSWING:'SEQSWING',
 BD:'VOICE',SD:'VOICE',LT:'VOICE',MT:'VOICE',HT:'VOICE',RS:'VOICE',CP:'VOICE',CH:'VOICE',OH:'VOICE',CC:'VOICE',RC:'VOICE',CR:'VOICE',RD:'VOICE',CB:'VOICE',CY:'VOICE',COWBELL:'VOICE',DRUMBD:'VOICE'
};

// Explicit input contract: renderer internals use normalized0..1. Raw MIDI
// callers must request raw127; numeric1 is never guessed to mean either end.
export function unit(value,domain='normalized'){
 if(!['normalized','raw127'].includes(domain))throw Error('Unknown glyph value domain');
 const n=Number(value);
 if(!Number.isFinite(n))return 0;
 return Math.min(1,Math.max(0,domain==='raw127'?n/127:n));
}
function fnOf(id){
 const key=String(id??'').toUpperCase().replace(/[^A-Z0-9]/g,'');
 return MERGED[key]||ID_FAMILY[key]||NAMES[key]||'LEVEL';
}
export function familyOf(id){return fnOf(id);
}
function num(p,d=1){return (Math.round(p*1000)/1000).toFixed(d);}
function path(points){
 return points.map((p,i)=>(i?'L':'M')+num(p[0])+' '+num(p[1])).join(' ');
}

// C integer division truncates toward zero (ui_original_wave.h).
export function cdiv(a,b){return Math.trunc(a/b);}
function trunc(x){return Math.trunc(x);}
// Python round(): half to even. Used by the proof's panel_plot.
export function pyRound(x){const f=Math.floor(x),d=x-f;if(d>0.5)return f+1;if(d<0.5)return f;return f%2===0?f:f+1;}
export const SWEEP_MIDI=Object.freeze([0,16,32,48,64,80,96,112,127]);
export const SWEEP_HOLD_MS=Object.freeze([160,80,80,80,80,80,80,80,300]);
export function junoBlep(t,dt){
 if(t<dt){t=t/dt;return t+t-t*t-1;}
 if(t>1-dt){t=(t-1)/dt;return t*t+t+t+1;}
 return 0;
}
export function junoOscCycle(n,mix,width,dt=1/128,useBlep=true,applyGain=true){
 width=Math.min(Math.max(width,0.05),0.95);
 const ys=[];
 for(let i=0;i<n;i++){
  const t=i/n;
  let saw=2*t-1, pulse=t<width?1:-1;
  if(useBlep){
   saw-=junoBlep(t,dt); pulse+=junoBlep(t,dt);
   let q=t-width; if(q<0) q+=1; pulse-=junoBlep(q,dt);
  }
  let y=saw*(1-mix)+pulse*mix;
  if(applyGain) y*=0.7;
  ys.push(y);
 }
 return ys;
}
export function junoPulseWidthFromPot(x){return 0.1+x*0.8;}
export function junoGeomWithWrap(n,mix,width){
 return [1*(1-mix)+(-1)*mix, ...junoOscCycle(n,mix,width,1/128,false,false)];
}
export function uiOriginalSaw(p){
 const edge=Math.max(-65536,Math.min(65536,p*64));
 return p-edge;
}
export function uiOriginalWave(shape,p,width){
 if(shape===0) return cdiv(65536-2*Math.abs(p),4);
 let z=uiOriginalSaw(p);
 if(shape>=2){
  let q=p+2*width;
  if(q>65536) q-=131072;
  z-=uiOriginalSaw(q);
 }
 return cdiv(z,4);
}
export function uiOriginalWidth(shape,nw){
 nw=Math.min(Math.max(nw,0.01),0.99);
 if(shape<2) return 0;
 if(shape===2) return 32768;
 return trunc((1-nw)*65536+0.5);
}
function quant(x,count){const q=trunc(x*(count-1)+0.5);return q<count?q:count-1;}
function canonical(x,n){const q=Math.min(Math.max(trunc(x*(n-1)+0.5),0),n-1);return q/(n-1);}
// C hex float 0x1.b2235cp-2 (chicago_program_private.h). JS has no hex float literal.
const GB_MAX=0x1b2235c/2**26;
const SHAPE_A=quant(0.25,5), SHAPE_B=quant(0.75,5), NW=0.5;
export function chicagoGains(x){return [canonical(1-x,1001), canonical(x*GB_MAX,1001)];}
export function chicagoWaveZ(n,x){
 const [ga,gb]=chicagoGains(x);
 const gain=trunc(ga*32768+0.5), other=trunc(gb*32768+0.5);
 const wa=uiOriginalWidth(SHAPE_A,NW), wb=uiOriginalWidth(SHAPE_B,NW);
 const zs=[];
 for(let i=0;i<n;i++){
  const phase=n===1?65536:65536-trunc(131072*i/(n-1));
  zs.push(cdiv(cdiv(uiOriginalWave(SHAPE_A,phase,wa),2)*gain+cdiv(uiOriginalWave(SHAPE_B,phase,wb),2)*other,16384));
 }
 return zs;
}
export function readoutRows(samples){
 const w=102,h=26,n=samples.length;
 let peak=0;
 for(const v of samples) peak=Math.max(peak,Math.abs(v));
 if(!(peak>0)) peak=1;
 const xs=[], ys=[];
 for(let i=0;i<n;i++){
  xs.push(2+pyRound(i*(w-1-4)/(n-1)));
  const clamped=Math.max(-1,Math.min(1,samples[i]/peak));
  ys.push(Math.floor(h/2)-pyRound(clamped*Math.floor((h-4)/2)));
 }
 return {xs,ys};
}
function stroke(rows){return rows.xs.map((x,i)=>(i?'L':'M')+x+' '+rows.ys[i]).join(' ');}
export function proofSamples(kind,midi){
 const x=midi/127;
 if(kind==='juno_wave') return junoGeomWithWrap(56,x,junoPulseWidthFromPot(64/127));
 if(kind==='juno_width') return junoGeomWithWrap(56,1,junoPulseWidthFromPot(x));
 return chicagoWaveZ(56,x).map(z=>z/16384);
}
// Chicago WAVE samples for a MIDI value, in firmware plot units / 16384.
export function chicagoWaveSamples(midi){return chicagoWaveZ(56,Math.max(0,Math.min(127,Number(midi)||0))/127).map(z=>z/16384);}
// Readout rows for a function at a MIDI value. Exactly the golden fixture for WAVE and WIDTH.
export function readoutYs(fn,engine,midi){
 const m=Math.max(0,Math.min(127,Math.round(Number(midi)||0)));
 if(fn==='WIDTH') return readoutRows(proofSamples('juno_width',m)).ys;
 return readoutRows(proofSamples(engine==='juno'?'juno_wave':'chicago_wave',m)).ys;
}
function waveSamples(engine,value){
 const x=unit(value);
 if(engine==='juno') return junoGeomWithWrap(56,x,junoPulseWidthFromPot(64/127));
 return chicagoWaveZ(56,x).map(z=>z/16384);
}
function wavePath(engine,value){
 if(engine==='miami'){
  const u=unit(value), duty=0.10+0.8*Math.min(.99,Math.max(.01,u)), pts=[];
  for(let i=0;i<29;i++) pts.push([i*40/28, i/28<duty?4:20]);
  return path(pts);
 }
 return stroke(readoutRows(waveSamples(engine,value)));
}
function widthPath(_engine,value){
 return stroke(readoutRows(junoGeomWithWrap(56,1,junoPulseWidthFromPot(unit(value)))));
}

// ui.c:7248-7256 and :7304-7308. x^4 into the RC constants, then the exponential segments.
export function chicagoTimes(a,d,r){
 const q=v=>{const x=v*v;return x*x;};
 return {A:13*q(a)+0.001,D:25*q(d)+0.001,R:25*q(r)+0.002};
}
export function chicagoLevel(stage,t,e){
 if(stage===0) return Math.min(1,1.3-1.3*Math.exp(-t/e.A));
 if(stage===1) return e.S+(1-e.S)*Math.exp(-t/e.D);
 return e.S*Math.exp(-t/Math.max(e.R,1e-6));
}
// ui.c:7313-7319. Stage widths follow those durations. Hold is illustrative.
export function adsrWidths(e){
 const dur=[e.A*Math.log(1.3/0.3), e.D*Math.log(100), e.S>0.04?e.R*Math.log(e.S/0.04):0];
 const sum=dur[0]+dur[1]+dur[2]||1;
 return dur.map(d=>d/sum);
}
// Chicago macro slots 7..10 feed native VCA controls 32..35 via the firmware's 1001-step mapping.
const chicagoVcaRanges=[[0,0.5585317611694336],[0.1190476194024086,0.5515872836112976],[0,1],[0.11866399645805359,0.5506910085678101]];
export function chicagoVcaStage(stage, macro){
 const [low,high]=chicagoVcaRanges[stage];
 return Math.round(1000*(low+(high-low)*macro))/1000;
}
function adsrPath(engine, value, state){
 const u=unit(value);
 const macros=[state.attack??u,state.decay??0.5,state.sustain??0.6,state.release??0.4];
 const [a,d,s,r]=engine.toLowerCase()==='chicago'?macros.map((v,i)=>chicagoVcaStage(i,v)):macros;
 const juno=engine.toLowerCase()==='juno';
 const times=juno?{A:.002+3*a*a,D:.01+3*d*d,R:.01+4*r*r}:chicagoTimes(a,d,r);
 const sampleRate=44100, releaseStep=1-1/Math.max(1,times.R*sampleRate);
 // Compact juno6.c's linear A/D and per-sample exponential release, including silence threshold.
 const releaseDuration=juno
  ? (s>.00001?Math.log(.00001/s)/Math.log(releaseStep)/sampleRate:0)
  : (s>.04?times.R*Math.log(s/.04):0);
 const durations=juno?[times.A,times.D,releaseDuration]:[times.A*Math.log(1.3/.3),times.D*Math.log(100),releaseDuration];
 // DnBOX ui.c adsr_layout: reserve 42 of 214 pixels for hold and at least three for each timed stage.
 const span=172,total=durations.reduce((sum,n)=>sum+n,0);
 const widths=durations.map(n=>3+Math.round((span-9)*n/total));
 widths[1]+=span-widths.reduce((sum,n)=>sum+n,0);
 if(widths[1]<3){widths[2]-=3-widths[1];widths[1]=3;}
 const xs=[0,widths[0],widths[0]+widths[1],widths[0]+widths[1]+42,214];
 const envelope={...times,S:s},pts=[];
 function point(x,level){pts.push([40*x/214,22-18*Math.max(0,Math.min(1,level))]);}
 function segment(start,end,level){for(let i=0;i<=24;i++)point(start+(end-start)*i/24,level(i/24));}
 segment(xs[0],xs[1],u=>juno?u:chicagoLevel(0,u*durations[0],envelope));
 segment(xs[1],xs[2],u=>juno?1-(1-s)*u:chicagoLevel(1,u*durations[1],envelope));
 point(xs[3],s);
 segment(xs[3],xs[4],u=>u===1?0:juno?s*Math.pow(releaseStep,u*durations[2]*sampleRate):chicagoLevel(2,u*durations[2],envelope));
 return path(pts);
}

// drum909.c:276-283. tau is the Tune time constant, 6..32 ms.
export function bd909Hz(tau,m,pm,tMs){
 tau=tau<6?6:tau>32?32:tau;
 m=m<0?0:m>1?1:m;
 if(!(pm>0)) pm=1;
 const base=49*(1+m*(pm-1));
 const df=4.6*tau*(1+1.2*m);
 const t=tMs-16;
 return base+(t>0?df*Math.exp(-t/tau):df);
}
// TUNE is the legacy 909 KICK sweep role, distinct from steady tuning. The 909 KICK
// pitch contour from fw-ux LOOK.md (hold, then drop; antialiased contour over a dim
// baseline, dim tick at the hold end + time constant, white hit cursor riding it).
// The curve is bd909Hz (drum909.c). Never a tuning fork, a slash or a sine.
const TUNE_MS=100,TUNE_X=t=>t*40/TUNE_MS,TUNE_Y=hz=>22-Math.max(0,Math.min(1,Math.log2(hz/40)/3.32))*18;
// #1039 dv_tune_shape: x 1..31, y 2+9*(1-q), baseline y 13 in logical slot 32x17.
function steadyTunePath(_engine,value){
 const x=n=>n*40/32,y=n=>n*24/17,p=2+9*(1-unit(value));
 return {d:path([[x(1),y(p)],[x(31),y(p)]]),dim:path([[x(1),y(13)],[x(31),y(13)]])};
}
function tuneTau(value){return 6+unit(value)*26;}  // drum909.c: TUNE time constant 6..32 ms; 0% drops fastest (firmware frames)
function tunePath(_engine, value){
 const u=unit(value),tau=tuneTau(value);
 const pts=[];
 for(let i=0;i<48;i++){const t=i*TUNE_MS/47;pts.push([TUNE_X(t), TUNE_Y(bd909Hz(tau,u,1,t))]);}
 return path(pts);
}
// Chrome for the polished TUNE contour (LOOK.md): dim baseline, a sparse dim hatch
// under the contour (every other sample, never a solid box), a brighter tick at the
// hold end + time constant, and the white hit cursor riding the contour.
export function tuneChrome(value){
 const u=unit(value),tau=tuneTau(value),hatch=[];
 for(let i=0;i<48;i+=2){const t=i*TUNE_MS/47,x=TUNE_X(t),y=TUNE_Y(bd909Hz(tau,u,1,t));if(22.5-y>1.2)hatch.push(path([[x,y+0.9],[x,22.5]]));}
 const tt=Math.min(TUNE_MS,16+tau),x=TUNE_X(tt);
 return {base:path([[0,22.5],[40,22.5]]),hatch:hatch.join(' '),tick:path([[x,20],[x,23.5]]),cursor:[TUNE_X(16),TUNE_Y(bd909Hz(tau,u,1,16))]};
}
// PITCH (Miami CARRIER) is a carrier wave, visually distinct from TUNE (LOOK.md).
function pitchPath(value){const cycles=1+unit(value)*3,pts=[];for(let i=0;i<40;i++)pts.push([i*40/39,12-7*Math.sin(6.2831853*i*cycles/39)]);return path(pts);}
// P.DEPTH keeps the R22 G018 drop; the drop deepens with the value.
function pdepthPath(value){const d=unit(value)*12,pts=[[4,6],[11,6]];for(let i=1;i<=8;i++){const t=i/8;pts.push([11+t*12,6+d*(1-(1-t)*(1-t))]);}pts.push([35,6+d]);return path(pts);}

function filterPath(value, state){
 const cut=unit(state.cutoff??value);
 const res=unit(state.res??0);
 const knee=4+cut*28;
 const peak=4+res*10;
 const pts=[[0,8],[knee,8],[knee,8-peak],[knee+6,18],[40,20]];
 return path(pts);
}
function decayPath(value){
 const u=Math.max(0.05,unit(value));
 const pts=[];
 for(let i=0;i<20;i++){
  const env=Math.exp(-i/(3+u*12));
  pts.push([i*40/19, 20-env*16]);
 }
 return path(pts);
}
// KICK ATTACK beater (firmware ui_drum_voice.inc DG_ATTACK, focused slot sx 1.375 sy 1.5): click bar at x+2 rising
// h = int(18*q+.5) px from the baseline y+19, baseline x+7..x+41. Drawn in the SAME 40x24 box and scale as TUNE
// (no fitted viewBox, no Y stretch): the firmware slot maps x 1.375..42.6 -> 0..40 and the TUNE baseline y 19.5 -> 22.5,
// one firmware px = 18/16.5 box units (the TUNE contour's own 16.5 px -> 18 units). One connected path: the click
// stands on the baseline (Remote joins the firmware's 3 px gap so the click reads as sitting on the line), stroke
// weight the same 1 device px as TUNE. h=0 draws the bare firmware baseline x+7..x+41.
const BEAT_X=fx=>(fx-1.375)*40/41.25,BEAT_U=18/16.5,BEAT_BASE=22;
export function beaterH(value){return Math.floor(18*unit(value)+.5);}
export function beaterPath(value){
 const h=beaterH(value),x0=num(BEAT_X(2.5),2),x1=num(BEAT_X(41),2);
 return h?`M${x0} ${num(BEAT_BASE-h*BEAT_U,2)}L${x0} ${BEAT_BASE}L${x1} ${BEAT_BASE}`:`M${num(BEAT_X(7),2)} ${BEAT_BASE}L${x1} ${BEAT_BASE}`;
}
// Master FILTER (firmware ui.c filter_glyph on the Master perform slot, floor_depth 18), from the DJF pot
// through dsp/master.c master_djf_pots: <60 LP (mode 1), >68 HP (mode 3), else OFF (mode 0, cutoff 127).
// Firmware x = cx-20+X, y = 26+Y. OFF: C_LINE floor plus a dim signal line at y+10, no curve.
const glyphContext={masterReso:0};
export function setGlyphContext(next={}){Object.assign(glyphContext,next);}
export function masterFilterGlyph(value,res=glyphContext.masterReso){
 const v=Math.round(unit(value)*127),mode=v<60?1:v>68?3:0,cutoff=v<60?8+Math.trunc(v*119/59):v>68?Math.trunc((v-69)*120/58):127;
 const left=1,right=39,pivot=left+7+Math.trunc(cutoff*24/127),pass=10,floor=20,peak=pass-Math.trunc((res|0)*7/127);
 const base=`M${left} ${floor}L${right} ${floor}`;
 if(!mode)return {d:'',dim:base+`M${left} 12L${right} 12`};
 const seg=pts=>'M'+pts.map(([x,y])=>x+' '+y).join('L');
 if(mode===1)return {d:seg([[left,pass],[pivot-4,pass],[pivot,peak],[pivot+6,floor],[right,floor]]),dim:base};
 if(mode===3)return {d:seg([[left,floor],[pivot-6,floor],[pivot,peak],[pivot+4,pass],[right,pass]]),dim:base};
 return {d:seg([[left,floor],[pivot-6,floor],[pivot,peak],[pivot+6,floor],[right,floor]]),dim:base};
}
// Master PUMP (firmware ui.c perform_glyph MST_PUMP): depth = val*14/127; hold, dip, return, tick; C_LINE baseline.
export function masterPumpGlyph(value){
 const depth=Math.trunc(Math.round(unit(value)*127)*14/127);
 return {d:`M2 5L11 5L14 ${5+depth}L35 5M35 5L38 5`,dim:'M2 22L38 22'};
}
// Drum 2..4-way switch (ui_drum_voice.inc): one pip per position, w = 30*sx/m, y = oy+4*sy, h = 6*sy;
// the chosen pip is filled, the others are the dim outline (rbox C_DIM).
export function pipsGlyph(count,value){
 const m=Math.max(2,Math.min(4,count|0)),sel=Math.round(unit(value)*(m-1)),k=36/32,w=30*k/m,y0=8,y1=16;
 const fill=[],fillDim=[];
 for(let i=0;i<m;i++){
  const x0=2+k+i*w,x1=x0+w-3*k;
  (i===sel?fill:fillDim).push([x0,y0,x1,y1]);
 }
 return {d:'',dim:'',fill,fillDim,pipBox:true,boxW:40};
}
// Non-kick ATTACK (firmware ui_drum_voice.inc DG_ATTACK): normalized rising edge, x encodes the AMOUNT.
// Unit box (1,12) -> (1+30q, 0) -> (31, 0); zero is vertical, larger amounts lengthen the ramp.
// Mapped into the 40x24 box like the other R22 roles (x 1..31 -> 0..40, y 0..12 -> 4..22).
function attackPath(value){
 const q=unit(value),X=x=>(x-1)*40/30,Y=y=>4+y*1.5;
 return path([[X(1),Y(12)],[X(1+30*q),Y(0)],[X(31),Y(0)]]);
}
// Bass envelope ATTACK: the attack stage of that engine's envelope picture (ui.c adsr preview): Chicago's RC
// charge toward 1.3 (chicagoLevel stage 0, reaches full at A*ln(1.3/.3)); Super J-6 (juno6.c) and Synth One rise
// linearly. As on the drum ramp, x encodes the control position; then the level holds at full.
function envAttackPath(engine,value){
 const q=unit(value),chi=String(engine).toLowerCase()==='chicago',x1=1+q*37,pts=[];
 for(let i=0;i<=16;i++){const u=i/16,l=chi?Math.min(1,1.3-1.3*Math.exp(-u*Math.log(1.3/.3))):u;pts.push([1+(x1-1)*u,22-18*l]);}
 pts.push([39,4]);return path(pts);
}
function lfoPath(value, state){
 const depth=state.depth==null?1:Number(state.depth);
 if(!depth) return path([[0,12],[40,12]]);
 const rate=0.5+unit(value)*3;
 const pts=[];
 for(let i=0;i<24;i++) pts.push([i*40/23, 12-depth*8*Math.sin(6.2831853*i*rate/23)]);
 return path(pts);
}
// Match the firmware R_TAPE readout. Values 0–15 select digital delay.
function tapePath(value, state){
 const raw=Math.round(unit(value)*127);
 if(raw<16) return path([[2,15],[10,15],[10,5],[20,5],[20,15],[30,15],[30,5],[38,5]]);
 const phase=(state.phase??0)*Math.PI/8;
 const parts=[];
 for(const cx of [10,30]){
  const reel=[];
  for(let i=0;i<=32;i++){
   const angle=i*Math.PI/16;
   reel.push([cx+7*Math.cos(angle),10+7*Math.sin(angle)]);
  }
  parts.push(path(reel),path([[cx,10],[cx+4*Math.sin(phase),10-4*Math.cos(phase)]]));
 }
 const wear=1+Math.floor((raw-16)*32/111);
 parts.push(path([[4,21],[36,21]]),path([[4,20],[4+wear,20]]));
 return parts.join(' ');
}
function tonePath(value){
 const u=unit(value);
 const knee=6+u*24;
 return path([[0,8],[knee,8],[Math.min(40,knee+10),20],[40,20]]);
}
function levelPath(value){
  const n=Math.round(unit(value)*6);
  const pts=[];
  for(let i=0;i<6;i++) pts.push([2+i*6, i<n?18-i*2:20]);
  return path(pts);
}
function glidePath(value){
 const u=unit(value);
 return path([[0,16],[8+u*10,16],[20,8],[40,8]]);
}
// Pan: track with a centre tick and a marker that follows the clipped value
// (value is the L50..R50 fraction from pan.mjs, 0 = L50, 1 = R50).
function panPath(value){
 const x=(2+unit(value)*36).toFixed(1);
 return 'M2 12 L38 12 M20 10 L20 14 M'+x+' 5 L'+x+' 19';
}

// Approximations (no single firmware transfer curve): drive = tanh soft clip,
// echo = taps decaying by feedback, comp = static knee curve, gate = duty, voice = level/decay/hit.
function drivePath(_e,value){const k=0.5+unit(value)*7,pts=[];for(let i=0;i<=24;i++){const x=i/24*2-1;pts.push([i*40/24,12-10*Math.tanh(k*x)/Math.tanh(k)]);}return path(pts);}
function hpfPath(_e,value,state){const cut=unit(state.cutoff??value),knee=6+cut*28;return path([[0,20],[Math.max(0,knee-8),20],[knee,8],[40,8]]);}
function echoPath(_e,value,state){const fb=unit(state.feedback??value),pts=[];let a=16;for(let t=0;t<6;t++){const x=2+t*7;pts.push([x,20],[x,20-a],[x+1,20-a],[x+1,20]);a*=0.25+fb*0.7;}pts.push([40,20]);return path(pts);}
function compPath(_e,value){const th=0.25+0.6*(1-unit(value)),r=1+unit(value)*7,pts=[];for(let i=0;i<=20;i++){const x=i/20,y=x<th?x:th+(x-th)/r;pts.push([x*40,22-y*20]);}return path(pts);}
function gatePath(_e,value){const d=0.08+unit(value)*0.84;return path([[0,20],[2,20],[2,6],[2+d*36,6],[2+d*36,20],[40,20]]);}
function voicePath(_e,value,state){const lvl=unit(state.level??value),dec=unit(state.decay??0.5),hit=Math.max(0,Math.min(1,state.hit??0)),h=4+lvl*14+hit*4,pts=[[2,20],[4,20-h]];for(let i=1;i<=16;i++){const t=i/16;pts.push([4+t*(8+dec*28),20-h*Math.exp(-t*4)]);}pts.push([40,20]);return path(pts);}
// ---- Firmware control pictures (fw-ux ui.c orig_strip_glyph / juno_strip_glyph / draw_s1_control /
// control_glyph / matrix_glyph / orig_fx_glyph / knob-strip pips). Each one returns {d, dim, fill}: d the ink
// polyline, dim the C_LINE parts, fill solid ink rects [x0,y0,x1,y1] (and fillDim C_LINE rects), all in the same
// 40x24 box as every other R22 role. OG cell 26x18 (+ baseline at 18) maps x*40/26, 3+y*19/18.
const OGX=x=>x*40/26,OGY=y=>3+y*19/18,og=pts=>path(pts.map(([x,y])=>[OGX(x),OGY(y)]));
const ogRect=(x,y,w,h)=>[OGX(x),OGY(y),OGX(x+w),OGY(y+h)];
const ogBase='M0 '+num(OGY(18))+'L40 '+num(OGY(18));
function ogWave(f,q,n=40){const pts=[];for(let i=0;i<n;i++){let v=f(i/(n-1),q);v=Math.max(-1,Math.min(1,v));pts.push([i*25/(n-1),9-v*6]);}return og(pts);}
const ogSin=(t,k)=>Math.sin(6.2831853*t*k);
// SUB (orig og_sub): the oscillator square dim on top, the sub-octave square in ink; amplitude follows the value.
function subGlyph(engine,value){
 const q=unit(value),a=String(engine).toLowerCase()==='juno'?Math.round(q*7):1+Math.round(q*6),hi=18-a;let dim='',d='';
 for(let i=0;i<4;i++){const x=i*6;dim+=og([[x,3],[x+3,3],[x+3,7],[x+6,7],[x+6,3]]);}
 for(let i=0;i<2;i++){const x=i*12,pts=[[x,hi],[x+6,hi],[x+6,18],[x+12,18]];if(x+12<25)pts.push([x+12,hi]);d+=og(pts);}
 return {d,dim};
}
// STEREO (Miami): L/R spread around a dim centre.
function stereoGlyph(_e,value){const s=1+Math.round(unit(value)*10),cx=12;return {d:'',dim:og([[cx,3],[cx,18]]),fill:[ogRect(cx-s-1,5,2,9),ogRect(cx+s,5,2,9)]};}
// XMOD DEPTH (Miami og_fm): one FM wave, modulation index follows DEPTH.
function fmGlyph(_e,value){const q=unit(value);return {d:ogWave(t=>Math.sin(6.2831853*1.5*t+q*1.6*Math.sin(6.2831853*1.5*t)),q,52),dim:ogBase};}
// CRUSH (Miami og_crush): sample-rate + bit reduction of a 1.5-cycle sine.
function crushGlyph(_e,value){const q=unit(value),n=12-Math.round(q*10),k=26-q*20,pts=[];
 for(let i=0;i<26;i++){const t=i/25;let v=ogSin(Math.trunc(t*k)/k,1.5);v=Math.trunc(v*n+(v<0?-.5:.5))/n;pts.push([i,9-v*6]);}
 return {d:og(pts),dim:ogBase};}
// CRUSH RATE (Synth One s1_rate_glyph): the reference sine held between ticks of the applied rate (Hz * 2 ms).
function rateHoldGlyph(_e,value,state){const hz=Number(state.hz)||48000*(1-unit(value)),ticks=Math.max(1,hz*.002),pts=[];
 for(let i=0;i<=52;i++){const t=i/52;pts.push([t*25,9-6*ogSin(Math.trunc(t*ticks)/ticks,1.5)]);}
 return {d:og(pts),dim:ogBase};}
// LEVEL / OUTPUT on the bass parts (orig og_level): six stepped segments up to the value's ceiling.
function meterGlyph(_e,value){const c=Math.round(unit(value)*6),fill=[],fillDim=[];
 for(let i=0;i<6;i++)(i<c?fill:fillDim).push(ogRect(i*4,18-3-i*2,3,2));
 return {d:'',dim:ogBase,fill,fillDim};}
// ENV/GATE (Chicago toggle): GATE a rectangle, ENV an envelope.
function envGateGlyph(_e,value){const gate=unit(value)>=.5;return {d:gate?og([[2,18],[2,3],[22,3],[22,18]]):og([[1,18],[5,3],[10,9],[18,9],[24,18]]),dim:ogBase};}
// RANGE (Chicago octave stairs): one stair per state, lit up to the selection.
function stairsGlyph(_e,value,state){const n=Math.max(1,state.count||3),idx=state.idx??Math.round(unit(value)*(n-1)),sw=Math.trunc(26/n),fill=[],fillDim=[];
 for(let k=0;k<n;k++){const h=3+k*(18-3)/(n>1?n-1:1);(k<=idx?fill:fillDim).push(ogRect(k*sw,18-h+1,sw-2,h));}
 return {d:'',fill,fillDim};}
// FX TYPE (orig_fx_glyph): a recognisable picture per effect type. OFF keeps the Remote's flat line.
function fxTypeGlyph(_e,value,state){
 const t=state.idx??Math.round(unit(value)*((state.count||12)-1)),R=25,B=18,M=9;let d='',fill=[];
 const L=(...pts)=>{d+=og(pts);};
 switch(t){
 case 0:return {d:path([[2,20],[32,20]])};
 case 1:case 7:{const n=t===7?3:2;for(let row=0;row<n;row++){const y=n===3?3+row*5:5+row*7,pts=[[0,y]];for(let k=1;k<=4;k++)pts.push([k*6,y+(k&1?2:-2)]);L(...pts);}break;}
 case 2:L([0,5],[3,5]);for(let i=0;i<2;i++){const x=3+i*10;L([x,5],[x+4,B-2],[x+8,5],[i?R:x+10,5]);}break;
 case 3:{const pts=[[0,M]];for(let i=0;i<6;i++){const x=i*4,h=i<3?2+i*2:12-i*2;pts.push([x+2,M+(i&1?h:-h)],[x+4,M]);}L(...pts);break;}
 case 4:L([0,B],[11,7],[R,3]);break;
 case 5:{const pts=[];for(let i=0;i<4;i++){const x=i*6,y=15-i*4;pts.push([x,y],[x+6,y]);if(i<3)pts.push([x+6,y-4]);}L(...pts);break;}
 case 6:L([0,M],[6,M],[12,2],[18,M],[R,M]);break;
 case 8:for(let i=0;i<3;i++)fill.push(ogRect(i*9,B-12+i*4,2,12-i*4));L([0,B],[R,B]);break;
 case 9:L([0,3],[8,3],[8,11],[0,11],[0,3]);L([4,5],[4,7],[6,7]);for(let i=0;i<3;i++)fill.push(ogRect(12+i*6,B-12+i*4,1,12-i*4));L([0,B],[R,B]);break;
 case 10:L([0,B],[0,2],[R,2],[R,B]);for(let i=0;i<5;i++)fill.push(ogRect(3+i*4,5+i,1,10-i*2));break;
 case 11:for(let i=0;i<4;i++)fill.push(ogRect(i*5,3+i*2,2,12-i*2));fill.push(ogRect(20,1,2,17));L([22,B],[R,B]);break;
 }
 return {d,fill};
}
// ARP ON (matrix_glyph GL_POWER, draw_s1_control): the power symbol; ON adds the S1 underline bar.
const MG=(x0,y0,k)=>pts=>path(pts.map(([x,y])=>[x0+x*k,y0+y*k]));
function powerGlyph(_e,value){const on=unit(value)>=.5,m=MG(13.4,2,1.2);
 const d=m([[0,2],[0,8],[3,10],[7,10],[10,8],[10,2]])+m([[5,0],[5,5]]);
 return on?{d,fill:[[9,17,31,18.6]]}:{d:'',dim:d};}  // OFF: the symbol in C_LINE, no ON bar (off looks off)
// ARP MODE (GL_UP / GL_DOWN / GL_BOTH).
function arrowGlyph(_e,_v,state){const mode=/^DOWN$/i.test(state.mode)?'DOWN':/^UP$/i.test(state.mode)?'UP':'BOTH',n=mode==='BOTH'?2:1,m=MG(14,2,1.6);let d='';
 for(let i=0;i<n;i++){const xx=n===2?i*6:3,up=mode==='UP'||(n===2&&!i),tip=up?1:9;d+=m([[xx+2,1],[xx+2,9]])+m([[xx,tip+(up?2:-2)],[xx+2,tip],[xx+4,tip+(up?2:-2)]]);}
 return {d};}
// ARP SPEED (GL_CLOCK).
function clockGlyph(){const pts=[];for(let i=0;i<=32;i++){const a=i/32*6.2831853;pts.push([20+8*Math.cos(a),12+8*Math.sin(a)]);}return {d:path(pts)+path([[20,6],[20,12],[25,12]])};}
// Synth One rows without a schematic (draw_s1_control): one physical-position rail with a visible thumb.
function railGlyph(_e,value){const q=unit(value),l=2,r=38,cy=12,t=l+36*q;
 return {d:path([[l,cy-2.5],[l,cy+2.5]])+path([[r,cy-2.5],[r,cy+2.5]])+(t>l?path([[l,cy],[t,cy]]):''),dim:path([[l,cy],[r,cy]]),fill:[[t-1.5,cy-4.5,t+1.5,cy+4.5]]};}
// Generic firmware value row (draw_param_widget, no glyph): the value bar under the readout.
function barGlyph(_e,value){const q=unit(value),l=2,r=38,y=20;return {d:q>0?path([[l,y],[l+Math.max(1,36*q),y]]):'',dim:path([[l,y],[r,y]])};}
// Neutral value scale (control_glyph fallback): seven rising bars lit up to the value, marker on a dim rail.
function scaleGlyph(_e,value){const q=unit(value),fill=[],fillDim=[],X=x=>2+x*36/37,Y=y=>(y-26)*24/25;
 for(let j=0;j<7;j++){const h=3+j*2;(q>0&&j/6<=q+1e-9?fill:fillDim).push([X(j*6),Y(47-h),X(j*6+3),Y(47)]);}
 const at=X(q*36);return {d:path([[at,Y(48)],[at,Y(51)]]),dim:path([[X(0),Y(49)],[X(37),Y(49)]]),fill,fillDim};}
// BREAK GROOVE pips (fw-ux ui_break_layout_controls.h break_groove_pips), in the same 37x25 firmware cell
// scaleGlyph maps: 3x3 step pips; ink = (value*16+50)/100 blends C_LINE toward the part colour.
const BX=x=>2+x*36/37,BY=y=>(y-26)*24/25,bpip=(x,y,w,h,op)=>[BX(x),BY(y),BX(x+w),BY(y+h),op];
const bInk=v=>.3+.7*Math.floor((Math.round(unit(v)*100)*16+50)/100)/16;
function brkComplexGlyph(_e,value){const fill=[],fillDim=[],o=bInk(value);
 for(let i=0;i<8;i++){const x=i*5;fill.push(bpip(x,43,3,3));fill.push(bpip(x,31+(i&1)*4,3,3,o));}return {d:'',fill,fillDim};}
function brkAnchorGlyph(_e,value){const fill=[],fillDim=[],o=bInk(value);
 for(let i=0;i<8;i++){const x=i*5;fillDim.push(bpip(x,38,3,3));if((i&3)===0)fill.push(bpip(x,32,3,12,o));}return {d:'',fill,fillDim};}
// FILL lights only while PHRASE is on (pref BRK_PHRASE != 0); the bar line sits between the two halves.
function brkFillGlyph(_e,value){const fill=[],fillDim=[],o=bInk(value),on=!!glyphContext.brkPhrase;
 for(let i=0;i<8;i++){const x=i*4+(i>=4?4:0);(on?fill:fillDim).push(bpip(x,43,3,3));if(i>=4)(on?fill:fillDim).push(bpip(x,32,3,4,on?o:undefined));}
 fillDim.push(bpip(17,32,1,14));return {d:'',fill,fillDim};}
// LOOP A / LOOP B (fw-ux ui.c loop_identity_glyph): one 7x7 box per loop slot, rows of four (at most
// eight), the chosen slot in the part colour. sel < 0: no slot chosen, every box stays C_LINE.
// Drum SEQUENCE LENGTH (ui.c control_glyph R_DLEN / R_BLEN): eight 7x7 rboxes, two rows of four,
// filled j <= q*7/127, q = (val*127 + max/2)/max, max 63. Not LOOPID (one chosen slot).
function dlenGlyph(_e,value){const v=Math.round(unit(value)*63),q=Math.trunc((v*127+31)/63),lim=Math.trunc(q*7/127),fill=[],fillDim=[];
 for(let j=0;j<8;j++)(j<=lim?fill:fillDim).push(bpip(j%4*10,30+Math.trunc(j/4)*10,7,7));
 return {d:'',fill,fillDim,pipBox:true};}
// HOME / PERFORM SWING (ui.c perform_glyph R_SWING): floor, left and right ticks, middle tick at cx+val*7/127.
// G073/G074 map to GATE, a duty picture. This is the three-tick groove. val is 0..100.
function seqSwingGlyph(_e,value){const v=Math.round(unit(value)*100),mid=18+Math.trunc(v*7/127);
 return {d:'',dim:path([[BX(0),BY(43.5)],[BX(37),BY(43.5)]]),fill:[bpip(0,30,3,14),bpip(mid,34,3,10),bpip(34,30,3,14)]};}
function loopIdGlyph(count,sel){const n=Math.min(8,Math.max(0,count|0)),fill=[],fillDim=[];
 if(!n)return {d:'',dim:path([[BX(12),BY(38.5)],[BX(25),BY(38.5)]])};
 // LIST 5: five loops sit in one row (scaled to the 36-wide pip band), not 4+1. 1-4 and 6-8 unchanged.
 if(n===5){for(let k=0;k<5;k++)(k===sel?fill:fillDim).push(bpip(2+k*7.5,35.5,6,6));return {d:'',fill,fillDim};}
 const rows=Math.ceil(n/4);
 for(let row=0;row<rows;row++){const nr=Math.min(4,n-row*4),left=18-(nr*10-3)/2,y=rows===1?35:30+10*row;
  for(let k=0;k<nr;k++)(row*4+k===sel?fill:fillDim).push(bpip(left+k*10,y,7,7));}
 return {d:'',fill,fillDim};}
// Knob-strip switch (ui.c draw_knobs: a named switch with < 12 positions): one pip per position, chosen filled.
function stripPips(count,value,snap=false){const n=Math.max(2,count|0),sel=Math.round(unit(value)*(n-1));let pw=n>6?3:6,gap=2,w0=n*(pw+gap)-gap,k=Math.min(1.1,36/w0),x0=20-w0*k/2,fill=[],fillDim=[];let dim='';
 // KNOBPIPS: whole-pixel boxes, keep the 6-wide pip (shrink gap before width) so a 1px stroke still leaves a hollow at 844.
 if(snap){if(w0>40&&gap>1){gap=1;w0=n*(pw+gap)-gap;}k=1;x0=Math.max(0,Math.round((40-w0)/2));}
 for(let i=0;i<n;i++){let a=x0+i*(pw+gap)*k,b=a+pw*k,y0=7,y1=17;if(snap){a=x0+i*(pw+gap);b=a+pw;}if(i===sel)fill.push([a,y0,b,y1]);else if(snap)fillDim.push([a,y0,b,y1]);else dim+=path([[a,y0],[b,y0],[b,y1],[a,y1],[a,y0]]);}
 return {d:'',dim,fill,fillDim:snap?fillDim:undefined,pipBox:snap,boxW:snap?Math.max(40,x0+n*(pw+gap)-gap):40};}
// A mode set to Off (Mix DIST Off): the same picture as FILTER OFF beside it, floor and a dim signal line.
function offGlyph(){return {d:'',dim:'M1 20L39 20M1 12L39 12'};}
// Miami wobble SHAPE (wave_shape slot 11: TRI, DOWN falls, UP rises, SQR).
function shapeGlyph(_e,_v,state){const s=state.shape||'TRI';
 return {d:s==='SQR'?path([[0,4],[20,4],[20,20],[40,20]]):s==='UP'?path([[0,20],[39,4],[39,20]]):s==='DOWN'?path([[1,20],[1,4],[40,20]]):path([[0,20],[20,4],[40,20]])};}
// 909/808 KIT ACCENT (dv_glyph DG_ACCENT): four ticks, height follows accent.
function accentGlyph(_e,value){const q=unit(value),hmax=4+8*q,X=x=>(x-1)*40/30,Y=y=>4+y*1.5;let d='';
 for(let i=0;i<4;i++){const hx=2+i*8,hh=hmax*(.25+.25*i);d+=path([[X(hx),Y(12)],[X(hx),Y(12-hh)]]);}return {d};}
// Filter ENV amount (Chicago ENV, Super J-6 ENV DEPTH): the lowpass knee the EG sweeps at rest (the live
// knee needs the sounding EG), a dim tick where a full EG takes the knee. Zero amount: no tick, the knee
// does not move. Chicago is bipolar (-100..+100 %).
function envKneeGlyph(engine,value){
 const q=unit(value),chi=String(engine).toLowerCase()==='chicago',depth=chi?2*q-1:q,cq=.5;
 const kx=z=>{z=chi?(z+.5)*.5:z;z=Math.max(0,Math.min(1,z));return 2+z*(26-3-4);};
 const pivot=kx(cq),tgt=kx(cq+depth),pass=6,peak=pass-1,bot=18;
 const d=og([[0,pass],[pivot-2,pass],[pivot,peak],[pivot+4,bot],[25,bot]]);
 return {d,dim:ogBase+(Math.abs(tgt-pivot)>.5?og([[tgt,bot-3],[tgt,bot]]):'')};}
// Super J-6 HIGH PASS (juno_strip_glyph c 9): OFF is a flat midline; else the HP knee moves right with q^2.
function junoHpfGlyph(_e,value){const q=unit(value);if(q===0)return {d:og([[0,9],[25,9]])};const k=5+q*q*15;return {d:og([[0,18],[k-4,18],[k,4],[25,4]])};}
// Super J-6 CHORUS MIX: complementary dry (top) and wet (bottom) bars.
function chorusMixGlyph(_e,value){const wet=Math.round(unit(value)*.5*26),fill=[ogRect(0,4,26-wet,3)];if(wet)fill.push(ogRect(0,14,wet,3));return {d:'',fill};}
const DRAW={
 DRIVE:drivePath, HPF:hpfPath, ECHO:echoPath, COMP:compPath, GATE:gatePath, VOICE:voicePath,
 WAVE:wavePath, WIDTH:widthPath, ADSR:adsrPath, ENV:adsrPath,
 // These take (value,state); the engine argument is dropped. Before this fix they
 // received the engine name as the value, so they never moved with the control.
 FILTER:(e,v,s)=>filterPath(v,s), TUNE:tunePath, STEADYTUNE:steadyTunePath, PITCH:(e,v)=>pitchPath(v), PDEPTH:(e,v)=>pdepthPath(v), DECAY:(e,v)=>decayPath(v), ATTACK:(e,v)=>/^(chicago|juno|superj6|synth ?one)$/i.test(String(e))?envAttackPath(e,v):attackPath(v), BEATER:(e,v)=>beaterPath(v),
 SUB:subGlyph, STEREO:stereoGlyph, FM:fmGlyph, CRUSHWAVE:crushGlyph, RATEHOLD:rateHoldGlyph, METER:meterGlyph, ENVGATE:envGateGlyph, STAIRS:stairsGlyph, FXTYPE:fxTypeGlyph,
 POWER:powerGlyph, ARROW:arrowGlyph, CLOCK:clockGlyph, RAIL:railGlyph,BRKCOMPLEX:brkComplexGlyph,BRKANCHOR:brkAnchorGlyph,BRKFILL:brkFillGlyph, BAR:barGlyph, SCALE:scaleGlyph, DLEN:dlenGlyph, SEQSWING:seqSwingGlyph, OFF:offGlyph, SHAPE:shapeGlyph, ACCENT:accentGlyph, ENVKNEE:envKneeGlyph, JHPF:junoHpfGlyph, CHORUSMIX:chorusMixGlyph,
 LFO:(e,v,s)=>lfoPath(v,s), TAPE:(e,v,s)=>tapePath(v,s), TONE:(e,v)=>tonePath(v), LEVEL:(e,v)=>levelPath(v),
 GLIDE:(e,v)=>glidePath(v), PAN:(e,v)=>panPath(v)
};

// A glyph id may carry its firmware argument after a colon (ARROW:UP, SHAPE:SQR, STAIRS:3, FXTYPE:12,
// RATEHOLD:48000, STRIPPIPS:7): the mode or count the picture needs, taken from the control's own value table.
const ARG_KEY={RATEHOLD:'hz'};
// Value-table argument "NAME@start|NAME@start…" (start = first raw step / max): the firmware readout runs.
export function tableArg(values,max){
 if(!Array.isArray(values)||!values.length)return '';const m=Number(max)||values.length-1,out=[];
 values.forEach((v,i)=>{if(!i||v!==values[i-1])out.push(String(v).replace(/[@|]/g,' ')+'@'+num(i/(m||1),4));});return out.join('|');
}
function pickTable(arg,value){
 const runs=String(arg).split('|').map(r=>{const k=r.lastIndexOf('@');return {name:r.slice(0,k),at:Number(r.slice(k+1))};});
 let idx=0;runs.forEach((r,i)=>{if(r.at<=value+1e-6)idx=i;});return {idx,count:runs.length,name:runs[idx]?.name??''};
}
export function render(fnId, value, engineId='chicago', state={}){
 // State scalars (attack/cutoff/feedback etc.) are already normalized.
 value=unit(value,state.valueDomain??'normalized');
 const raw=String(fnId??''),colon=raw.indexOf(':'),base=colon<0?raw:raw.slice(0,colon),arg=colon<0?null:raw.slice(colon+1);
 const fn=/^(STRIPPIPS|KNOBPIPS)$/i.test(base)?base.toUpperCase():fnOf(base);
 if(arg!=null&&ARG_KEY[fn]){const[a,b]=arg.split('>').map(Number);state={...state,hz:b==null?a:a+(b-a)*value};}
 else if(arg!=null&&arg.includes('@')){const t=pickTable(arg,value);state={...state,idx:t.idx,count:t.count,mode:t.name,shape:t.name};}
 const draw=DRAW[fn]||DRAW.LEVEL;
 const live=!!state.live;
 const depth=state.depth;
 if(fn==='LFO' && depth===0) return {fn,d:lfoPath(value,{depth:0}),live:false};
 if(!live && state.age!=null) state={...state, age:0};
 if(fn==='DJF'||fn==='MSTPUMP'){const p=fn==='DJF'?masterFilterGlyph(value,state.res??glyphContext.masterReso):masterPumpGlyph(value);return {fn,engine:engineId,d:p.d,dim:p.dim,live,cell:null};}
 if(/^PIPS[234]$/.test(fn)){const p=pipsGlyph(Number(fn[4]),value);return {fn,engine:engineId,d:p.d,dim:p.dim,fill:p.fill,fillDim:p.fillDim,pipBox:true,boxW:40,live,cell:null};}
 if(fn==='LOOPID'){const[n,sel]=String(arg??'0,-1').split(',').map(Number);const p=loopIdGlyph(n,Number.isInteger(sel)?sel:-1);return {fn,engine:engineId,d:p.d,dim:p.dim||null,fill:p.fill||null,fillDim:p.fillDim||null,live,cell:null};}
 // KNOBPIPS: the same knob-strip pips with no Off picture (BREAK PHRASE: draw_knobs lights its Off pip like any other).
 if(fn==='STRIPPIPS'||fn==='KNOBPIPS'){if(fn==='STRIPPIPS'&&/^off$/i.test(state.mode??''))return {fn,engine:engineId,...offGlyph(),live,cell:null};const p=stripPips(state.count,state.idx!=null?state.idx/Math.max(1,state.count-1):value,fn==='KNOBPIPS');return {fn,engine:engineId,d:p.d,dim:p.dim,fill:p.fill,fillDim:p.fillDim||null,pipBox:!!p.pipBox,boxW:p.boxW||40,live,cell:null};}
 const out=draw(engineId, value, state);
 const proof=(fn==='WIDTH'||(fn==='WAVE'&&engineId!=='miami'));
 if(out&&typeof out==='object')return {fn,engine:engineId,d:out.d??'',dim:out.dim||null,fill:out.fill||null,fillDim:out.fillDim||null,pipBox:!!out.pipBox,live,cell:null};
 return {fn, engine:engineId, d:out, live, cell:proof?'102x26':null};
}
export function renderSvg(fnId, value, engineId, state={}){
 const drawn=render(fnId,value,engineId,state);
 if(drawn.cell) return `<svg class="glyph readout readout-wave" data-fn="${drawn.fn}" viewBox="0 0 102 26" width="102" height="26" aria-hidden="true"><rect width="102" height="26" fill="#101a1f"/><path d="${drawn.d}" fill="none" stroke="#dde7de" stroke-width="1"/></svg>`;
 const tc=drawn.fn==='TUNE'?tuneChrome(value):null;
 const under=tc?`<path d="${tc.base}" fill="none" stroke="currentColor" stroke-opacity=".3" stroke-width="1"/>${tc.hatch?`<path d="${tc.hatch}" fill="none" stroke="currentColor" stroke-opacity=".18" stroke-width=".6"/>`:''}<path d="${tc.tick}" fill="none" stroke="currentColor" stroke-opacity=".7" stroke-width="1"/>`:'';
 const pip=drawn.fn==='KNOBPIPS'||/^PIPS[234]$/.test(drawn.fn)||/^BRK(COMPLEX|ANCHOR|FILL)$/.test(drawn.fn);
 const dimmed=drawn.dim?`<path d="${drawn.dim}" fill="none" stroke="currentColor" stroke-opacity=".4" stroke-width="1"/>`:'';
 const rects=(list,op)=>(list??[]).map(([x0,y0,x1,y1,own])=>`<rect x="${num(x0)}" y="${num(y0)}" width="${num(x1-x0)}" height="${num(y1-y0)}" fill="currentColor"${(own??op)?` fill-opacity="${own!=null?num(own,3):op}"`:''}/>`).join('');
 const pipBoxes=drawn.pipBox?(drawn.fillDim??[]).map(([x0,y0,x1,y1])=>`<rect x="${x0}" y="${y0}" width="${x1-x0}" height="${y1-y0}" fill="none" stroke="currentColor" stroke-opacity=".4" stroke-width="1"/>`).join(''):'';
 // Firmware ui_curve_cursor: a 3x3 white mark against 1 px strokes, drawn only while the voice is live.
 const over=tc&&drawn.live?`<rect x="${num(tc.cursor[0]-1.5)}" y="${num(tc.cursor[1]-1.5)}" width="3" height="3" fill="#fff"/>`:'';
 const ink=drawn.live&&(drawn.fn==='BEATER'||drawn.fn==='ATTACK')&&(state.age??99)<30?'#fff':'currentColor';
 const boxW=drawn.pipBox?Math.max(40,...(drawn.fill??[]).concat(drawn.fillDim??[]).map(r=>r[2])):40;
 return `<svg class="glyph readout" data-fn="${drawn.fn}" viewBox="0 0 ${boxW} 24" width="${boxW}" height="24"${pip?' shape-rendering="crispEdges"':''} aria-hidden="true">${under}${dimmed}${drawn.pipBox?pipBoxes:rects(drawn.fillDim,'.3')}${rects(drawn.fill)}${drawn.d?`<path d="${drawn.d}" fill="none" stroke="${ink}" stroke-width="1.3" stroke-linecap="round" stroke-linejoin="round"/>`:''}${over}</svg>`;
}
// Proven WAVE and WIDTH re-render the nine MIDI steps. Other families still
// interpolate until their proofs arrive. Idle and zero depth stay on one frame.
export function morphFrames(fnId, from, to, engineId, state={}){
 const fn=fnOf(fnId);
 if(!state.live || state.depth===0) return [render(fnId, from, engineId, {...state, live:false})];
 if(fn==='WAVE'||fn==='WIDTH') return SWEEP_MIDI.map((midi,i)=>Object.assign(render(fn, midi, engineId, {...state,valueDomain:'raw127'}),{midi, holdMs:SWEEP_HOLD_MS[i]}));
 const samples=[0,8,16,24,40,60,90,120,160,220,300,420,580,800,1100,1500,2000,2600];
 const span=samples[samples.length-1];
 return samples.map(ms=>render(fnId, from+(to-from)*(ms/span), engineId, state));
}
