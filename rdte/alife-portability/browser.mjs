import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';import {createServer} from 'node:http';import {join} from 'node:path';import assert from 'node:assert/strict';
const root=process.argv[2],plan=JSON.parse(await readFile(join(root,'plan.json'),'utf8'));
const server=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.setHeader('content-type','text/html');return res.end('<!doctype html><title>Serial native/WASM comparator</title>');}
 if(p.includes('..')||!/^\/(compiled\.(js|wasm)|s\d+-f\d+-i[01]\/(initial-\d|params-\d|native-\d-\d)\.bin)$/.test(p))throw Error();
 res.setHeader('content-type',p.endsWith('.wasm')?'application/wasm':p.endsWith('.js')?'text/javascript':'application/octet-stream');res.end(await readFile(join(root,p)));
 }catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});const rows=[];
try{for(const scenario of plan.cases){const ctx=await browser.newContext();try{const page=await ctx.newPage();await page.goto('http://127.0.0.1:'+server.address().port);
 const result=await page.evaluate(async scenario=>{
 const {default:load}=await import('/compiled.js'),mod=await load();const req=(b,m)=>{if(!b)throw Error(m)};req(mod._arena_control()===1,'atomic control');
 const get=async path=>{const r=await fetch('/'+scenario.name+'/'+path);req(r.ok,path);return new Uint8Array(await r.arrayBuffer())};
 const put=async(id,path)=>{const b=await get(path);req(b.length===mod._arena_size(id),'binding length');mod.HEAPU8.set(b,mod._arena_buffer(id));};
 const copy=id=>mod.HEAPU8.slice(mod._arena_buffer(id),mod._arena_buffer(id)+mod._arena_size(id));
 for(let id=1;id<=8;id++)await put(id,'initial-'+id+'.bin');
 const out=[];
 for(const t of scenario.ticks){
  await put(0,'params-'+t.tick+'.bin');const start=performance.now();
  for(const p of t.passes)req(mod._arena_dispatch(p.id,p.groups)===1,'dispatch '+p.entry);
  const elapsed=performance.now()-start;
  const checks=[];let integerMismatch=0,floatMismatch=0,byteMismatch=0;
  for(let id=1;id<=8;id++){
   const a=copy(id),b=await get('native-'+t.tick+'-'+id+'.bin');req(a.length===b.length,'result size');
   const av=new DataView(a.buffer,a.byteOffset,a.byteLength),bv=new DataView(b.buffer,b.byteOffset,b.byteLength);
   let ints=0,floats=0,maxAbs=0,bytes=0,first=null;
   for(let i=0;i<a.length;i++)if(a[i]!==b[i])bytes++;
   for(let i=0;i<a.length;i+=4){
    const isFloat=(id===1&&(i%48)<32)||(id===4&&(i%128)<64);
    if(isFloat){const x=av.getFloat32(i,true),y=bv.getFloat32(i,true);const d=Math.abs(x-y);maxAbs=Math.max(maxAbs,Number.isFinite(d)?d:0);if(!Number.isFinite(x)||!Number.isFinite(y)||d>1e-5+1e-4*Math.max(Math.abs(x),Math.abs(y))){floats++;first??={offset:i,native:y,wasm:x}}}
    else{const x=av.getUint32(i,true),y=bv.getUint32(i,true);if(x!==y){ints++;first??={offset:i,native:y,wasm:x}}}
   }
   integerMismatch+=ints;floatMismatch+=floats;byteMismatch+=bytes;checks.push({binding:id,byteMismatch:bytes,integerMismatch:ints,floatMismatch:floats,maxAbs,first});
  }
  // Existing published worker invariants, evaluated separately from comparison.
  const nodes=new Float32Array(copy(1).buffer),creatures=new Uint32Array(copy(5).buffer),flora=new Uint32Array(copy(6).buffer),stats=new Uint32Array(copy(8).buffer);
  let total=0,food=0,soft=0;const counts=Array(6).fill(0);
  for(let i=0;i<scenario.activeNodes;i++){const k=i*12;req([nodes[k],nodes[k+1],nodes[k+2],nodes[k+3],nodes[k+7]].every(Number.isFinite),'nonfinite active node');if(nodes[k+7]===6)soft+=Math.trunc(Math.fround(Math.max(0,nodes[k+3])*650));}
  for(let i=0;i<scenario.totalCreatures;i++){const e=creatures[i*8],sp=creatures[i*8+1];req(e<=100000&&sp<6,'creature bounds');if(e>0){counts[sp]++;total+=e;}}
  for(const x of flora){req(x<=1000,'flora bound');food+=x;}req(counts.every((v,i)=>stats[i]===v),'population reduction');req(stats[12]===food&&stats[13]===total&&stats[14]===soft,'energy reduction');
  out.push({tick:t.tick,passes:t.passes.length,wasmDispatchMs:elapsed,integerMismatch,floatMismatch,byteMismatch,checks,workerInvariants:'PASS'});
 }return out;
 },scenario);
 rows.push({case:scenario.name,result});console.log(JSON.stringify({case:scenario.name,ticks:result.map(x=>({tick:x.tick,passes:x.passes,integerMismatch:x.integerMismatch,floatMismatch:x.floatMismatch,byteMismatch:x.byteMismatch,workerInvariants:x.workerInvariants}))}));
 }finally{await ctx.close()}}
}finally{await browser.close();await new Promise(r=>server.close(r));await writeFile(join(root,'differential.json'),JSON.stringify({scope:'same generated serial C++ native vs browser WASM; no parallel GPU or scientific acceptance',rows},null,2))}
assert.equal(rows.length,plan.cases.length);assert.ok(rows.every(r=>r.result.length===3&&r.result.every(t=>t.integerMismatch===0&&t.floatMismatch===0&&t.workerInvariants==='PASS')),'cross-target mismatch (retained; no tolerance relaxation)');
