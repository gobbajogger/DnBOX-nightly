import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {publishedArtifactPath} from "./fixtures.mjs";
const html=readFileSync(new URL("../../web/product-site/install/index.html",import.meta.url),"utf8");
const section=(a,b)=>{const i=html.indexOf(a),j=html.indexOf(b,i+1);assert.ok(i>=0&&j>i,a);return html.slice(i,j);};
const pkgTools=new Function(section('const BLOCKS = 20','const HS_QUERY')+'return {logicalImage,pkEnc,pkCrc16,pkU16,pkU32,pkPut16,packageSplitBank,controllerOf};')();
const entry=JSON.parse(readFileSync(new URL("../../web/product-site/versions.json",import.meta.url),"utf8")).versions.find(v=>v.version==='nightly-f6ecccfc-complete-dev');
const rawFor=m=>new Uint8Array(readFileSync(publishedArtifactPath(new URL(entry.models[m].pkg).pathname.replace(/^\/DnBOX-nightly/,""))));
const actual=pkgTools.logicalImage(rawFor('elite'));
const {pkEnc:enc, pkU16, pkU32, pkPut16, pkCrc16:crc}=pkgTools;
const head=actual.slice(0,64);enc(head,0,64);
assert.equal(pkU16(head,8),7);
const entries=Array.from({length:7},(_,i)=>{
 const b=actual.slice(64+80*i,144+80*i);enc(b,0,80);return [pkU16(b,0),pkU32(b,8),pkU32(b,12)];
});
assert.deepEqual(entries.map(x=>x[0]),[0,100,101,104,105,106,107]);
const images=entries.slice(-2).map(([,at,len])=>actual.slice(at,at+len));
const old=actual.slice(0,entries[4][1]+entries[4][2]);
pkPut16(head,8,5);
new DataView(head.buffer).setUint32(4,old.length,true);
pkPut16(head,2,crc(old,64,64+80*5));
pkPut16(head,0,crc(head,2,64));enc(head,0,64);old.set(head);
function append(payloads) {
 const {pkEnc:enc, pkU16, pkPut16, pkCrc16:crc}=pkgTools;
 const hdr=old.slice(0,64);enc(hdr,0,64);const n=pkU16(hdr,8);
 let offset=old.length,parts=[];
 for (const [type,name,b] of payloads) {
   offset=(offset+255)&~255;parts.push([type,name,b,offset]);offset+=b.length;
 }
 const out=new Uint8Array(offset);out.set(old);
 for (const [i,[type,name,b,loc]] of parts.entries()) {
   const e=new Uint8Array(80), v=new DataView(e.buffer);
   v.setUint16(0,type,true);v.setUint16(2,n+i,true);v.setUint16(4,crc(b),true);
   v.setUint32(8,loc,true);v.setUint32(12,b.length,true);
   e.set(new TextEncoder().encode(name),64);enc(e,0,e.length);
   out.set(e,64+80*(n+i));out.set(b,loc);
 }
 pkPut16(hdr,8,n+parts.length);
 new DataView(hdr.buffer).setUint32(4,out.length,true);
 pkPut16(hdr,2,crc(out,64,64+80*(n+parts.length)));
 pkPut16(hdr,0,crc(hdr,2,64));enc(hdr,0,64);out.set(hdr);
 return out;
}
const read=new Function("findBytes","packageSplitBank","sha256Hex",section("function slotPackageFiles(","function hasFactoryData(")+"return packageDefaultBreaks;")(
 (b,s)=>Buffer.from(b).indexOf(s),pkgTools.packageSplitBank,async bytes=>Buffer.from(await crypto.subtle.digest("SHA-256",bytes)).toString("hex"));
const records=[[106,"break1.bin",images[0]],[107,"break2.bin",images[1]]];
test("five exact BREAKs share the checked split-bank envelope",async()=>{
 assert.equal(await read(old),null);
 const pkg=append(records);
 assert.deepEqual(await read(pkg), images);
 assert.equal((await pkgTools.packageSplitBank(pkg)).length,85380);
 assert.equal(pkgTools.controllerOf(pkg).length,61552);
});
test("missing record, wrong name, and self-consistent corruption are rejected",async()=>{
 for(const recs of [[records[0]], [records[0],[107,"bad.bin",images[1]]], [records[0],[107,"break2.bin",images[1].map((b,i)=>i===500?b^1:b)]]]){
  await assert.rejects(()=>read(append(recs)));
 }
});
function setup({preoccupied=false,nonerased=false,alterReadback=false,already=false,custom=false}={}) {
 const writes=[];
 const preservation={reads:0,messages:[]};
 const slotmap=[[0xc2000,65536],[0xd6000,53248],[0xb3000,32768]];
 const lay={ext:true,count:3,slots:slotmap.map(([off,size],k)=>({off,size,nz:already?(k===0?3:k===1?2:0):preoccupied&&k===0?1:0,used:already&&k<2||preoccupied&&k===0?1:0}))};
 const link={};
 let bytes=already?[images[0],custom?images[1].map((v,i)=>i===512?v^1:v):images[1],null]:[null,null,null];
 const readLayout=async()=>lay;
 const readBytes=async(_link,k,off,n)=>off===0&&bytes[k]?
  (alterReadback&&n>512?bytes[k].map((b,i)=>i===512?b^1:b).slice(0,n):bytes[k].slice(0,n)):
  new Uint8Array(n).fill(nonerased&&k===2?42:255);
 const write=async(_link,k,img)=>{writes.push(k);bytes[k]=img;lay.slots[k].nz=k===0?3:2;lay.slots[k].used=1;};
 const saved={layout:structuredClone(lay),images:bytes.map(img=>img?.slice()??null),rawSlots:[null,null,null]};
 const readCurrent=async(currentLink,_progress,strict)=>{
  assert.equal(currentLink,link);assert.equal(strict,true);preservation.reads++;
  return {layout:structuredClone(lay),rawSlots:[null,null,null],images:await Promise.all(bytes.map((img,k)=>img===null?null:readBytes(link,k,0,img.length)))};
 };
 const api=new Function("readSlotLayout","readSlotBytes","writeSlotImage","backupSlots","SPLIT_SAMPLE_MAP","SLOT_HDR_AREA","fail",section("async function requireFreshBreakSlots(","async function installKeepingSlots(")+"return {requireFreshBreakSlots,installDefaultBreaks,installBundledBreaksSafely};")(
  readLayout,readBytes,write,readCurrent,slotmap,512,(k,e,d)=>Object.assign(new Error(e),{code:k,detail:d}));
 return {writes,preservation,...api,go:(admitted=()=>true)=>api.installDefaultBreaks(link,images,admitted),
  preserve:(backup=saved)=>api.installBundledBreaksSafely(link,images,backup,()=>true,()=>{},message=>preservation.messages.push(message))};
}
test("post-boot delivery writes slots 1 and 2, never slot 3, and verifies bytes",async()=>{
 const t=setup();await t.go();assert.deepEqual(t.writes,[0,1]);
});
test("occupied, uncleared or unapproved devices are untouched",async()=>{
 for(const [c,ok] of [[{preoccupied:true},()=>true],[{nonerased:true},()=>true],[{},()=>false]]){
  const t=setup(c);await assert.rejects(t.go(ok));assert.deepEqual(t.writes,[]);
 }
});
test("failed first readback never reports success or moves to second slot",async()=>{
 const t=setup({alterReadback:true});await assert.rejects(t.go());assert.deepEqual(t.writes,[0]);
});

test("paired package does not complete before verified startup and sample roundtrip",async()=>{
 const wire=append(records), log=[];
 const slotmap=[[0xc2000,65536],[0xd6000,53248],[0xb3000,32768]];
 const map=slotmap.map(([off,size])=>({off,size}));
 const layout={ext:true,count:3,slots:map.map(m=>({...m,nz:0,used:0}))};
 const link={lost:false,close(){}};
 const basis={
  packageSplitBank:pkgTools.packageSplitBank,SPLIT_SAMPLE_MAP:slotmap,flashMap:()=>map,
  splitBackupFits:new Function("flashMap","SPLIT_SAMPLE_MAP",section("function splitBackupFits(","// erase slot")+"return splitBackupFits;")(()=>map,slotmap),
  packageSlotMap:()=>map,findBytes:(b,s)=>Buffer.from(b).indexOf(s),
  hasInstallSnapshot:async()=>true,beginInstallSnapshot:async()=>({consumed:false}),
  readSlotLayout:async()=>layout,
  atRisk:()=>[],backupSlots:async()=>{log.push("backup-read");return {layout,images:[null,null,null],rawSlots:[null,null,null]};},
  archiveStamp:()=>({created:"test",name:"test.x0xslots"}),makeArchive:()=>new Uint8Array([1]),
  readArchive:()=>true,cancelInstallSnapshot:async()=>{log.push("cancel");},
  commitInstallSnapshot:async()=>{log.push("atomic");},
  verifyFactoryData:async()=>{log.push("verified-startup");},
  fail:(k,e,d)=>Object.assign(new Error(e),{code:k,detail:d}),
  installDefaultBreaks:async(_link,b,admitted)=>{
    assert.equal(admitted(),true);assert.deepEqual(b,images);log.push("sample-readback");
  }
 };
 const run=(deps, saveStrict) => {
  const fn=new Function(...Object.keys(deps),section("async function installBundledBreaksSafely(","const $ =")+"return installKeepingSlots;")(...Object.values(deps));
  const up={find:async()=>({link,id:{model:"SMK-37 Elite",text:"SMK-37 Elite_900"}}),bind(){},singlePort(){log.push("one-target");},
   install:async(_,product,step,start,admitted,readback)=>{
    await start({link,id:{text:product}});assert.ok(admitted());log.push("ota");await readback(link);log.push("done");return product;
   }};
  return fn(up,wire,"SMK-37 Elite_900","smk",{factoryData:true,defaultBreaks:images,saveStrict});
 };
 await run(basis,async()=>{log.push("backup-saved");return true;});
 assert.deepEqual(log,["backup-read","backup-saved","atomic","ota","verified-startup","one-target","sample-readback","done"]);
 log.length=0;
 await assert.rejects(()=>run({...basis,backupSlots:async()=>{throw Error("backup unreadable");}},async()=>true),/backup unreadable/);
 assert.deepEqual(log,["cancel"]);
 log.length=0;
 await assert.rejects(()=>run({...basis,installDefaultBreaks:async()=>{throw Error("bad sample readback");}},async()=>true),/bad sample readback/);
 assert.equal(log.includes("done"),false);
});


test("verified existing bundled or custom samples are read back without writes",async()=>{
 for(const custom of [false,true]) {
  const t=setup({already:true,custom});await t.preserve();assert.deepEqual(t.writes,[]);
  assert.equal(t.preservation.reads,1);assert.deepEqual(t.preservation.messages,["keepingbreaks"]);
 }
 const changed=setup({already:true,alterReadback:true});
 await assert.rejects(changed.preserve(),error=>error.code==="slots"&&/Slot 1 changed/.test(error.detail));
 assert.equal(changed.preservation.reads,1);assert.deepEqual(changed.writes,[]);
 const missing=setup({already:true});
 await assert.rejects(missing.preserve(null),error=>error.code==="slotbackup");
 assert.equal(missing.preservation.reads,0);assert.deepEqual(missing.writes,[]);
});

for (const model of ["Elite","Pro"]) {
 test("actual complete firmware parses and matches all content — "+model,async()=>{
   const pkg=pkgTools.logicalImage(rawFor(model.toLowerCase()));
   assert.equal(pkgTools.controllerOf(pkg).length,61552);
   assert.equal((await pkgTools.packageSplitBank(pkg)).length,85380);
   assert.deepEqual(await read(pkg),images);
 });
}
