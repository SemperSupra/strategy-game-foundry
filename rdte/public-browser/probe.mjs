import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const files=new Map([['base.txt',Buffer.from('generic minimum view')],['rich.txt',Buffer.from('generic optional view')],['core.mjs',await readFile(process.env.CEDAR_CORE)]]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const artifacts=['base','rich'].map(id=>({id,url:id+'.txt',size:files.get(id+'.txt').length,sha256:sha(files.get(id+'.txt'))}));
const manifest={schema:1,release:'synthetic-browser-r2',artifacts,components:[{id:'base',requires:[],artifacts:['base']},{id:'rich',requires:['base'],artifacts:['rich']}],profiles:[{id:'enhanced',job:'preview',requires:['dom','canvas'],roots:['rich']},{id:'minimum',job:'preview',requires:['dom'],roots:['base']}]};
files.set('index.html',Buffer.from('<!doctype html><meta name="viewport" content="width=device-width,initial-scale=1"><title>Generic delivery probe</title><style>body{font:16px system-ui;margin:16px}button{min-height:44px;font:inherit}main{max-width:640px;overflow-wrap:anywhere}</style><main><h1>Generic delivery probe</h1><p id="result">Starting</p><button id="ready">Ready</button><button id="recover">Recover admitted artifacts</button><p id="recovery" role="status"></p></main><script type="module" src="app.mjs"></script>'));
files.set('app.mjs',Buffer.from(
'import {resolve} from "./core.mjs";\n'+
'const manifest='+JSON.stringify(manifest)+';\n'+
'const policy={admittedRelease:"synthetic-browser-r2",admittedProfiles:new URLSearchParams(location.search).has("minimum")?["minimum"]:["minimum","enhanced"]};\n'+
'const verify=async(a,response)=>{if(!response.ok)throw Error("missing "+a.id);const bytes=await response.arrayBuffer();const actual=Array.from(new Uint8Array(await crypto.subtle.digest("SHA-256",bytes)),x=>x.toString(16).padStart(2,"0")).join("");if(actual!==a.sha256||bytes.byteLength!==a.size)throw Error("identity "+a.id);return bytes;};\n'+
'const observedCaps=()=>{const caps=["dom"];if(document.createElement("canvas").getContext("2d"))caps.push("canvas");return caps;};\n'+
'const admittedPlan=()=>resolve(manifest,{job:"preview",host:observedCaps(),...policy});\n'+
'document.querySelector("#recover").addEventListener("click",async()=>{const button=document.querySelector("#recover");if(button.disabled)return;button.disabled=true;window.recovery={status:"pending"};try{if(!navigator.serviceWorker.controller)throw Error("not controlled");const plan=admittedPlan();const verified=[];for(const a of plan.artifacts){const response=await fetch("./repair/"+a.url,{cache:"no-store",redirect:"error"});verified.push([a,await verify(a,response)]);}const cache=await caches.open("synthetic-r2-"+plan.profile);for(const [a,bytes] of verified)await cache.put(new URL(a.url,location.href),new Response(bytes,{headers:{"Content-Type":"text/plain"}}));window.recovery={status:"recovered",profile:plan.profile};}catch(e){window.recovery={status:"refused",reason:e.message};}finally{document.querySelector("#recovery").textContent=window.recovery.status;button.disabled=false;}});\n'+
' try {const caps=["dom"];if(document.createElement("canvas").getContext("2d"))caps.push("canvas");const plan=resolve(manifest,{job:"preview",host:caps,...policy});for(const a of plan.artifacts){const response=await fetch(a.url);await verify(a,response);}document.querySelector("#result").textContent=plan.profile;window.probe={status:"verified",profile:plan.profile,capabilities:caps,artifacts:plan.artifacts.map(x=>x.id)};if("serviceWorker" in navigator){await navigator.serviceWorker.register("./sw.js?profile="+plan.profile);await navigator.serviceWorker.ready;}}catch(e){window.probe={status:"refused",reason:e.message};document.querySelector("#result").textContent="Refused";}\n'));
files.set('sw.js',Buffer.from('const profile=new URL(self.location.href).searchParams.get("profile");if(!["minimum","enhanced"].includes(profile))throw Error("unknown profile");const cache="synthetic-r2-"+profile;const paths=[profile==="minimum"?"./?minimum=1":"./","core.mjs","app.mjs","base.txt"];if(profile==="enhanced")paths.push("rich.txt");const urls=paths.map(x=>new URL(x,self.registration.scope).href);self.addEventListener("install",e=>e.waitUntil(caches.open(cache).then(c=>c.addAll(urls))));self.addEventListener("activate",e=>e.waitUntil(self.clients.claim()));self.addEventListener("fetch",e=>{if(e.request.method==="GET"&&urls.includes(e.request.url))e.respondWith(caches.open(cache).then(c=>c.match(e.request)).then(r=>r||new Response("admitted cache entry missing",{status:503,headers:{"Cache-Control":"no-store"}})));});'));
let tamper=false;const requests=[];
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1');const requestPath=u.pathname.slice(1)||'index.html';requests.push(requestPath);const name=requestPath.startsWith('repair/')?requestPath.slice(7):requestPath;if(!files.has(name)){res.writeHead(404).end();return;}const body=tamper&&name==='base.txt'?Buffer.from('bad'):files.get(name);res.setHeader('cache-control','no-store');res.setHeader('content-type',name.endsWith('.mjs')||name.endsWith('.js')?'text/javascript':name.endsWith('.html')?'text/html':'text/plain');res.end(body);});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true});const results=[];
try{
  for(const [width,height,dpr,minimum] of [[1440,900,2,false],[390,844,2,true]]){
    const c=await browser.newContext({viewport:{width,height},deviceScaleFactor:dpr,hasTouch:minimum,isMobile:minimum});
    requests.length=0;const p=await c.newPage();await p.goto(url+(minimum?'?minimum=1':''));
    await p.waitForFunction(()=>window.probe?.status==='verified');
    const before=await p.evaluate(()=>window.probe);assert.equal(before.profile,minimum?'minimum':'enhanced');
    assert.deepEqual(before.artifacts,minimum?['base']:['base','rich']);
    const layout=await p.evaluate(()=>({width:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth,height:document.querySelector('button').getBoundingClientRect().height,dpr:devicePixelRatio}));
    assert.ok(layout.scroll<=layout.width&&layout.height>=44);
    await p.waitForFunction(()=>!!navigator.serviceWorker.controller);
    await p.screenshot({path:join(process.env.EVIDENCE,before.profile+'.png')});
    const cached=await p.evaluate(async()=>{const out=[];for(const k of await caches.keys())for(const r of await (await caches.open(k)).keys())out.push(new URL(r.url).pathname);return out.sort();});
    assert.equal(cached.includes('/rich.txt'),!minimum);
    assert.equal(requests.includes('rich.txt'),!minimum);
    const requested=[...requests];
    console.log(JSON.stringify({profile:before.profile,stage:'clean-offline'}));
    await c.setOffline(true);await p.reload();await p.waitForFunction(()=>window.probe?.status==='verified');assert.deepEqual(await p.evaluate(()=>window.probe),before);
    // Negative controls against the actual admitted cache, not a network mock.
    console.log(JSON.stringify({profile:before.profile,stage:'offline-corrupt'}));
    await p.evaluate(async(profile)=>{const cache=await caches.open('synthetic-r2-'+profile);await cache.put(new URL('base.txt',location.href),new Response('corrupt'));},before.profile);
    await p.reload();await p.waitForFunction(()=>window.probe?.status==='refused');
    assert.match((await p.evaluate(()=>window.probe)).reason,/identity base/);
    const corrupt='REFUSED';
    console.log(JSON.stringify({profile:before.profile,stage:'offline-missing'}));
    const removed=await p.evaluate(async(profile)=>{const cache=await caches.open('synthetic-r2-'+profile);return cache.delete(new URL('base.txt',location.href));},before.profile);
    assert.equal(removed,true);
    const absent=await p.evaluate(async profile=>!(await (await caches.open('synthetic-r2-'+profile)).match(new URL('base.txt',location.href))),before.profile);
    assert.equal(absent,true);
    const requestCount=requests.length;
    await p.reload();await p.waitForFunction(()=>['verified','refused'].includes(window.probe?.status));
    assert.equal(requests.length,requestCount,'admitted cache miss must not fetch from origin');
    const missing=await p.evaluate(()=>window.probe);
    assert.equal(missing.status,'refused',JSON.stringify(missing));
    assert.match(missing.reason,/missing base/);
    console.log(JSON.stringify({profile:before.profile,stage:'offline-missing',...missing}));
    // Recovery must be explicit, preserve the admitted profile, and never cache unverified bytes.
    const recover=async()=>{await p.evaluate(()=>{window.recovery=null});await p.locator('#recover').click();await p.waitForFunction(()=>['recovered','refused'].includes(window.recovery?.status));return p.evaluate(()=>window.recovery);};
    const cacheState=async()=>p.evaluate(async(profile)=>{const cache=await caches.open('synthetic-r2-'+profile);const out={};for(const r of await cache.keys())out[new URL(r.url).pathname]=await (await cache.match(r)).text();return out;},before.profile);
    const broken=await cacheState();
    assert.equal((await recover()).status,'refused','offline recovery must refuse');
    assert.deepEqual(await cacheState(),broken,'offline refusal altered cache');
    await c.setOffline(false);
    const noImplicit=requests.length;await p.reload();await p.waitForFunction(()=>['verified','refused'].includes(window.probe?.status));
    assert.equal((await p.evaluate(()=>window.probe)).status,'refused','reconnect must not implicitly recover');
    assert.equal(requests.slice(noImplicit).filter(x=>x.startsWith('repair/')||x==='base.txt'||x==='rich.txt').length,0);
    tamper=true;const badRepair=await recover();assert.equal(badRepair.status,'refused');assert.match(badRepair.reason,/identity base/);
    assert.deepEqual(await cacheState(),broken,'bad recovery changed cache');
    tamper=false;const recovered=await recover();assert.equal(recovered.status,'recovered');assert.equal(recovered.profile,before.profile);
    assert.equal(requests.includes('repair/rich.txt'),!minimum);
    await c.setOffline(true);await p.reload();await p.waitForFunction(()=>window.probe?.status==='verified');
    assert.deepEqual(await p.evaluate(()=>window.probe),before);
    const repaired=await cacheState();assert.equal('/rich.txt' in repaired,!minimum);
    console.log(JSON.stringify({profile:before.profile,recovery:'PASS',offlineRefusal:true,tamperRefusal:true,noImplicitRecovery:true}));
    results.push({recovery:'PASS',viewport:[width,height],dpr,observed:before,layout,offlineRoot:'PASS',cached,requested,optionalExcluded:minimum&&!requested.includes('rich.txt'),offlineCorrupt:corrupt,offlineMissing:'REFUSED',missingReason:missing.reason});await c.close();
  }
  tamper=true;const c=await browser.newContext({serviceWorkers:'block'});const p=await c.newPage();await p.goto(url);await p.waitForFunction(()=>window.probe?.status==='refused');assert.match((await p.evaluate(()=>window.probe)).reason,/identity base/);await c.close();results.push({tamper:'REFUSED'});
  await mkdir(process.env.EVIDENCE,{recursive:true});await writeFile(join(process.env.EVIDENCE,'receipt.json'),JSON.stringify({browser:browser.version(),results,scope:'public synthetic browser delivery only; no product qualification'},null,2));console.log(JSON.stringify(results));
}finally{await browser.close();await new Promise(r=>server.close(r));}
