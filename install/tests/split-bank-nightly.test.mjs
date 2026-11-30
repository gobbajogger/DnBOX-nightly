import {test} from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import {readFileSync} from "node:fs";
const html=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const section=(a,b) => {const x=html.indexOf(a);assert.ok(x>=0,a);const y=html.indexOf(b,x+a.length);assert.ok(y>x,b);return html.slice(x,y);};
const parser=new Function(section('const BLOCKS = 20','const HS_QUERY')+
   'return {logicalImage,productOf,controllerOf,packageSplitBank,SPLIT_SAMPLE_MAP};')();
const catalog=JSON.parse(readFileSync(new URL("../../versions.json",import.meta.url),"utf8"));
const entry=catalog.versions.find(v=>v.version==="nightly-d42b9337-906-presets-dev");
assert.equal(catalog.latest,"nightly-94197fc8-dev");
assert.equal(entry.test_build,true);
assert.equal(entry.hardware_tested,false);
const configured=[entry.models.elite,entry.models.pro];
const files=process.argv.length===4 ? process.argv.slice(2) : configured.map(m=>
 new URL("../.."+new URL(m.pkg).pathname.replace(/^\/DnBOX-nightly/,""),import.meta.url));
for (const [i,model] of ["Elite","Pro"].entries()) {
 const raw=new Uint8Array(readFileSync(files[i])), pkg=parser.logicalImage(raw);
 assert.equal(raw.length,configured[i].size);
 assert.equal(createHash("sha256").update(raw).digest("hex"),configured[i].sha256);
 const pack=await parser.packageSplitBank(pkg);
 assert.equal(pack.length,85380);
 assert.equal(parser.controllerOf(pkg).length,61552);
 assert.equal(parser.productOf(raw),"SMK-37 "+model+"_900");
 const broken=pkg.slice();
 const pos=Buffer.from(broken).indexOf(Buffer.from(pack.subarray(0,32)));
 assert.ok(pos>0);
 broken[pos+33]^=1;
 await assert.rejects(parser.packageSplitBank(broken),/Damaged/);
 for(const mode of ["valid","big","missing backup","no snapshot","not admitted"]) {
   const telemetry={writes:0,saves:0,moves:0};
   const map=parser.SPLIT_SAMPLE_MAP.map(([off,size])=>({off,size}));
   const layout={count:3,size:32768,ext:true,slots:map.map(v=>({...v,nz:0}))};
   const link={close(){}};
   const dependencies={
    packageSplitBank:parser.packageSplitBank,SPLIT_SAMPLE_MAP:parser.SPLIT_SAMPLE_MAP,flashMap:()=>map,
    packageSlotMap:()=>map,slotPackageFiles:()=>null,findBytes:(b,s)=>Buffer.from(b).indexOf(s),
    hasInstallSnapshot:async()=>mode!=="no snapshot",beginInstallSnapshot:async()=>({consumed:false}),
    readSlotLayout:async()=>layout,atRisk:()=>[],
    backupSlots:async()=>({layout,images:[mode==="big"?new Uint8Array(65537):null,null,null]}),
    archiveStamp:()=>({created:"test",name:"test.x0xslots"}),makeArchive:()=>new Uint8Array([1]),
    readArchive:()=>true,cancelInstallSnapshot:async()=>{},
    commitInstallSnapshot:async()=>{},verifyFactoryData:async(_link,b)=>assert.deepEqual(b,pack),
    restoreMapped:async()=>{telemetry.moves++;}
   };
   const install=new Function(...Object.keys(dependencies),section("async function installKeepingSlots(","const $ =")+"\nreturn installKeepingSlots;")(...Object.values(dependencies));
   const up={find:async()=>({link,id:{model:"SMK-37 "+model}}),bind(){},
    async install(_,product,step,start,admitted,readback){ await start({link});telemetry.writes++;await readback(link);return product;}};
   const go=install(up,pkg,"SMK-37 "+model+"_900","smk",{
     factoryData:true,admitted:()=>mode!=="not admitted",saveStrict:async()=>{telemetry.saves++;return mode!=="missing backup";}
   });
   if(mode==="valid") {const r=await go;assert.equal(r.move,null);assert.deepEqual(telemetry,{writes:1,saves:1,moves:0});}
   else {await assert.rejects(go);assert.equal(telemetry.writes,0);}
 }
 test(model+" exact package and fail-closed split sample path",()=>{});
}
