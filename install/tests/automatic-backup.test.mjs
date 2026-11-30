import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
const page=readFileSync(new URL("../index.html",import.meta.url),"utf8");
const start=page.indexOf("async function saveVerifiedSlotBackup(");
const end=page.indexOf("async function run(img",start);
const make=new Function("$","navigator","crypto","readArchive","saveSlotBackup","log", page.slice(start,end)+
 "\nreturn {saveVerifiedSlotBackup, downloadLatestSampleBackup};");
function setup({corrupt=false, failClose=false, available=true}={}) {
  const store=new Map(), nodes=new Map(), events=[];
  function handle(name) {
    return {
      async createWritable() {
        let data;
        return {async write(bytes){data=bytes.slice();},async close(){
          if(failClose) throw new Error("Storage full");
          if(corrupt)data[7]^=1;
          store.set(name,data);
        },async abort(){}};
      },
      async getFile() {
        const bytes=store.get(name);
        return {size:bytes.length,arrayBuffer:async()=>bytes.slice().buffer};
      }
    };
  }
  const folder={getFileHandle:async(name)=>handle(name),removeEntry:async(name)=>store.delete(name),
    async *entries(){for(const k of store.keys())yield [k,{kind:"file",...handle(k)}];}};
  const nav=available?{storage:{getDirectory:async()=>({getDirectoryHandle:async()=>folder})}}:{};
  const $=n=>{if(!nodes.has(n))nodes.set(n,{});return nodes.get(n);};
  let sequence=0;
  const c={randomUUID:()=>`00000000-0000-4000-8000-${String(++sequence).padStart(12,"0")}`};
  const validate=b=>assert.equal(new TextDecoder().decode(b.subarray(0,8)),"X0XSLOTS");
  const build=()=>make($,nav,c,validate,async(b,n)=>events.push([b,n]),()=>{});
  return {api:build(),newPage:build,store,events};
}
const fixture=()=>new TextEncoder().encode("X0XSLOTS123456789012345");
test("saves and re-reads automatically, then exports after a page reload",async()=>{
 const {api,newPage,store,events}=setup();
 const b=fixture();
 assert.equal(await api.saveVerifiedSlotBackup(b,"samples.x0xslots"),true);
 assert.equal(store.size,1);assert.equal(events.length,0);
 const again=await newPage().downloadLatestSampleBackup();
 assert.ok(again);
 assert.deepEqual(events[0][0],b);
 assert.match(events[0][1],/\.x0xslots$/);
 assert.equal(await api.saveVerifiedSlotBackup(b,"samples.x0xslots"),true);
 assert.equal(store.size,2);
});
for (const [mode,opts] of [["bad readback",{corrupt:true}],["failed flush",{failClose:true}],["unavailable storage",{available:false}]]) {
 test(mode+" never reports verified",async()=>{
  const {api,store}=setup(opts);
  await assert.rejects(api.saveVerifiedSlotBackup(fixture(),"samples.x0xslots"));
  assert.equal(store.size,0);
 });
}
