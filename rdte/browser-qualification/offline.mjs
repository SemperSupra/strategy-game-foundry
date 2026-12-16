// Public browser experiment: unchanged URLs, changing content, two live readers.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const hash=data=>createHash('sha256').update(data).digest('hex');
const results={};
const root=process.env.EVIDENCE;
await mkdir(root,{recursive:true});
const requestLog=[];
function build(label) {
  const page='<!doctype html><meta charset="utf-8"><title>Sampler</title><link rel="stylesheet" href="colors.css"><output>loading</output><script type="module" src="read.mjs"></script>';
  const items={
    'index.html':page,
    'read.mjs':'document.querySelector("output").textContent=await (await fetch("./sample.txt")).text()',
    'sample.txt':'cloud '+label,
    'colors.css':'output{color:rgb('+(label==='A'?'120,130,140':'110,160,130')+')}'
  };
  const manifest=Object.entries(items).map(([name,value])=>[name,hash(value)]);
  const version=hash(JSON.stringify(manifest));
  const script=`
    const files=new Map(${JSON.stringify(manifest)});
    const revision=${JSON.stringify(version)};
    const scope=self.registration.scope;
    const bucket=scope+'@'+revision;
    const address=name=>new URL(name,scope).href;
    async function checked(name,response) {
      if (!response||response.status!==200) throw Error('missing '+name);
      const data=await response.clone().arrayBuffer();
      const sum=await crypto.subtle.digest('SHA-256',data);
      const hex=[...new Uint8Array(sum)].map(x=>x.toString(16).padStart(2,'0')).join('');
      if(hex!==files.get(name))throw Error('revision mismatch '+name);
      return response;
    }
    async function prepare(){
      const records=[];
      for (const name of files.keys()){
        const absolute=address(name);
        records.push([absolute,await checked(name,await fetch(absolute,{cache:'no-store'}))]);
      }
      const c=await caches.open(bucket);
      for(const row of records)await c.put(...row);
    }
    self.oninstall=e=>e.waitUntil(prepare());
    self.onactivate=e=>e.waitUntil(self.clients.claim());
    self.onmessage=e=>e.ports[0].postMessage(revision);
    self.onfetch=e=>{
      if(!e.request.url.startsWith(scope)||e.request.method!=='GET')return;
      const name=e.request.url.slice(scope.length)||'index.html';
      if(!files.has(name))return;
      e.respondWith(caches.open(bucket).then(c=>c.match(address(name)))
        .then(r=>checked(name,r)).catch(()=>new Response('unavailable',{status:503})));
    };
  `;
  return {version,items,script};
}
const a=build('A'),b=build('B');
const panels={left:a,right:a};
let fault=null;
const server=createServer((req,res)=>{
  requestLog.push(req.url);
  res.setHeader('Cache-Control','no-store');
  if(req.url==='/observer')return res.end('<!doctype html><title>Observer</title>');
  const [,panel,file]=req.url.split('/');
  const build=panels[panel];
  const name=file||'index.html';
  if(!build||!Object.hasOwn(panels,panel))return res.writeHead(404).end();
  if(name==='run.js')return res.writeHead(200,{'Content-Type':'text/javascript'}).end(build.script);
  if(!Object.hasOwn(build.items,name))return res.writeHead(404).end();
  const data=panel==='left'&&fault===name?a.items[name]:build.items[name];
  const mime={'html':'text/html','css':'text/css','mjs':'text/javascript','txt':'text/plain'};
  res.setHeader('Content-Type',mime[name.split('.').at(-1)]);
  res.end(data);
});
await new Promise(r=>server.listen(0,'127.0.0.1',r));
const origin='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch();
const context=await browser.newContext({serviceWorkers:'allow'});
const watcher=await context.newPage();
const output=async p=>p.locator('output').innerText();
async function open(panel,label){
  const p=await context.newPage();
  await p.goto(origin+'/'+panel+'/');
  await p.waitForFunction(value=>document.querySelector('output')?.textContent===value,'cloud '+label,{timeout:8000});
  assert.equal(await p.locator('output').evaluate(x=>getComputedStyle(x).color),
    label==='A'?'rgb(120, 130, 140)':'rgb(110, 160, 130)');
  assert.equal(await p.evaluate(()=>!!navigator.serviceWorker.controller),true);
  return p;
}
async function waitActive(panel,revision){
  await watcher.waitForFunction(async ([id,expected])=>{
    const reg=await navigator.serviceWorker.getRegistration('/'+id+'/');
    if(!reg?.active||reg.active.state!=='activated'||reg.waiting||reg.installing)return false;
    const ch=new MessageChannel();
    return new Promise(resolve=>{
      ch.port1.onmessage=e=>resolve(e.data===expected);
      reg.active.postMessage('version',[ch.port2]);
    });
  },[panel,revision],{timeout:15000});
}
const refresh=()=>watcher.evaluate(async()=>{
  const reg=await navigator.serviceWorker.getRegistration('/left/');
  return new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('update timeout')),15000);
    reg.addEventListener('updatefound',()=>{
      const worker=reg.installing;
      const inspect=()=>{
        if(['installed','redundant'].includes(worker.state)){
          clearTimeout(timer);
          resolve(worker.state);
        }
      };
      worker.addEventListener('statechange',inspect);
      inspect();
    },{once:true});
    reg.update().catch(reject);
  });
});
const keys=()=>watcher.evaluate(async()=> (await caches.keys()).sort());
const get=async p=>p.evaluate(async()=>{
  const r=await fetch('sample.txt');
  return [r.status,await r.text()];
});
try{
  await watcher.goto(origin+'/observer');
  for(const panel of Object.keys(panels)){
    await watcher.evaluate(id=>navigator.serviceWorker.register('/'+id+'/run.js').then(()=>true),panel);
    await waitActive(panel,a.version);
  }
  const first=await open('left','A'),second=await open('left','A'),other=await open('right','A');
  const initial=await keys();
  assert.equal(initial.length,2);
  results.independentScopes=true;
  panels.left=b;
  fault='colors.css';
  assert.equal(a.items[fault].length,b.items[fault].length);
  assert.notEqual(a.items[fault],b.items[fault]);
  assert.equal(await refresh(),'redundant');
  assert.deepEqual(await keys(),initial);
  await waitActive('left',a.version);
  assert.deepEqual(await get(first),[200,'cloud A']);
  results.equalSizeStaleStyleRefused=true;
  fault=null;
  assert.equal(await refresh(),'installed');
  assert.equal((await keys()).length,3);
  assert.deepEqual(await get(first),[200,'cloud A']);
  await first.close();
  assert.deepEqual(await get(second),[200,'cloud A']);
  assert.ok(await watcher.evaluate(async()=>!!(await navigator.serviceWorker.getRegistration('/left/')).waiting));
  results.waitsForBothReaders=true;
  await second.close();
  await waitActive('left',b.version);
  await context.setOffline(true);
  const mark=requestLog.length;
  const fresh=await open('left','B');
  await other.reload();
  await other.waitForFunction(()=>document.querySelector('output')?.textContent==='cloud A');
  assert.equal(await output(fresh),'cloud B');
  assert.deepEqual(await get(other),[200,'cloud A']);
  results.offlineHandoffAndIsolation=true;
  await watcher.evaluate(async key=>{
    const c=await caches.open(key);
    await c.put('/left/sample.txt',new Response('cloud A'));
    if(!await c.delete('/left/index.html'))throw Error('missing expected page');
  },origin+'/left/@'+b.version);
  assert.deepEqual(await get(fresh),[503,'unavailable']);
  assert.equal(await fresh.evaluate(async()=> (await fetch('./')).status),503);
  assert.equal(await fresh.evaluate(async()=> (await fetch('index.html')).status),503);
  assert.deepEqual(await get(other),[200,'cloud A']);
  assert.deepEqual(requestLog.slice(mark),[]);
  results.changedBytesAndBothPageAliasesRefused=true;
}finally{
  const receipt={browser:browser.version(),results,versions:[a.version,b.version],requests:requestLog};
  console.log('OFFLINE',JSON.stringify(receipt));
  await writeFile(join(root,'offline.json'),JSON.stringify(receipt,null,2));
  await browser.close();
  server.close();
}
