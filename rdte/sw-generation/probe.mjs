import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile,mkdir,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {pathToFileURL} from 'node:url';
import {join} from 'node:path';
const {chromium}=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const files=new Map([['core.mjs',await readFile(process.env.CEDAR_CORE)]]);
const sha=b=>createHash('sha256').update(b).digest('hex');
const routes={index:'index.html',module:'app.mjs',base:'base.txt',rich:'rich.txt'};
const types={index:'text/html',module:'text/javascript',base:'text/plain',rich:'text/plain'};
const manifests={};
for(const release of ['a','b']){
 const content={index:'<!doctype html><meta charset="utf-8"><title>Release '+release+'</title><h1 id="title">Release '+release+'</h1><p id="status">Starting</p><script type="module" src="./app.mjs"></script>',module:'window.read=async name=>{const r=await fetch("./"+name+".txt",{cache:"no-store"});return {status:r.status,text:await r.text()}};window.boot=await window.read("base");document.querySelector("#status").textContent=window.boot.text;',base:release+':base',rich:release+':rich'};
 const artifacts=Object.entries(content).map(([id,s])=>{const url='releases/'+release+'/'+routes[id],bytes=Buffer.from(s);files.set(url,bytes);return {id,url,size:bytes.length,sha256:sha(bytes)};});
 manifests[release]={schema:1,release,artifacts,components:[{id:'base',requires:[],artifacts:['index','module','base']},{id:'rich',requires:['base'],artifacts:['rich']}],profiles:[{id:'enhanced',job:'preview',requires:['dom','canvas'],roots:['rich']},{id:'minimum',job:'preview',requires:['dom'],roots:['base']}]};
}
files.set('bootstrap.html',Buffer.from('<!doctype html><title>Generic bootstrap</title><p>Generic deployment experiment</p>'));
const worker=`
import {resolve} from './core.mjs';
const WORKER_REVISION='r10', STORAGE_SCHEMA=1;
const manifests=${JSON.stringify(manifests)},routes=${JSON.stringify(routes)},types=${JSON.stringify(types)};
const admitted=['a','b'];
const db=()=>new Promise((ok,no)=>{const r=indexedDB.open('sw-generation-r10',1);r.onupgradeneeded=()=>{r.result.createObjectStore('active');r.result.createObjectStore('pins')};r.onsuccess=()=>ok(r.result);r.onerror=()=>no(r.error)});
const get=async(store,key)=>{const d=await db();try{return await new Promise((ok,no)=>{const tx=d.transaction(store,'readonly'),r=tx.objectStore(store).get(key);r.onsuccess=()=>ok(r.result??null);r.onerror=()=>no(r.error)})}finally{d.close()}};
const active=()=>get('active','current');
const put=async(store,key,value)=>{const d=await db();try{return await new Promise((ok,no)=>{const tx=d.transaction(store,'readwrite');tx.objectStore(store).put(value,key);tx.oncomplete=()=>ok();tx.onabort=()=>no(tx.error??Error('aborted'));tx.onerror=()=>no(tx.error)})}finally{d.close()}};
const release=async client=>{if(!client)throw Error('missing client identity');const d=await db();try{return await new Promise((ok,no)=>{const tx=d.transaction('pins','readwrite'),st=tx.objectStore('pins'),r=st.get(client);let had=false;r.onsuccess=()=>{had=!!r.result;if(had)st.delete(client)};tx.oncomplete=()=>ok(had);tx.onabort=()=>no(tx.error??Error('aborted'));tx.onerror=()=>no(tx.error)})}finally{d.close()}};
// Explicit completed-stage retirement only. Never infer that a missing client is quiescent.
const retire=async (g,qualificationInterrupt=false)=>{if(!g||typeof g.cache!=='string')throw Error('invalid generation');const d=await db();let decision;try{
 decision=await new Promise((ok,no)=>{const tx=d.transaction(['active','pins'],'readwrite'),st=tx.objectStore('active'),pins=tx.objectStore('pins');let why=null,already=false;
 const reqs=[st.get('staged:'+g.cache),st.get('retired:'+g.cache),st.get('current'),pins.getAll()];let remain=reqs.length;
 for(const r of reqs)r.onsuccess=()=>{if(--remain)return;const [known,tomb,current,all]=reqs.map(q=>q.result);if(JSON.stringify(known)!==JSON.stringify(g)){why='unknown completed generation';return}if(tomb){already=true;return}if(current?.cache===g.cache){why='active generation';return}if(all.some(p=>p.cache===g.cache)){why='pinned generation';return}st.put(g,'retired:'+g.cache)};
 tx.oncomplete=()=>why?no(Error(why)):ok({already});tx.onabort=()=>no(tx.error??Error('aborted'));tx.onerror=()=>no(tx.error);
 });
 }finally{d.close()}
 // Tombstone is committed before the external cache deletion. Retry is idempotent.
 // Deliberate test-only failure at the durable boundary; does not simulate power loss.
 if(qualificationInterrupt===true)throw Error('qualification interruption after tombstone');
 const deleted=await caches.delete(g.cache);return {retired:true,already:decision.already,deleted};
};
// One stable worker serializes admitted operations, including virtual reads, before retirement.
// Cross-worker concurrent operations and browser crash recovery are separate gates.
let tail=Promise.resolve();const serial=fn=>{const work=tail.then(fn,fn);tail=work.catch(()=>{});return work};
const cas=async(expected,next)=>{const d=await db();try{return await new Promise((ok,no)=>{const tx=d.transaction('active','readwrite'),st=tx.objectStore('active'),rs=[st.get('current'),st.get('retired:'+next.cache),st.get('staged:'+next.cache)];let changed=false,why=null,remain=rs.length;for(const r of rs)r.onsuccess=()=>{if(--remain)return;const [current,tomb,known]=rs.map(x=>x.result);if(tomb){why='retired generation';return}if(JSON.stringify(known)!==JSON.stringify(next)){why='unknown completed generation';return}if(JSON.stringify(current??null)===JSON.stringify(expected)){st.put(next,'current');changed=true}};tx.oncomplete=()=>why?no(Error(why)):ok(changed);tx.onabort=()=>no(tx.error??Error('aborted'));tx.onerror=()=>no(tx.error)})}finally{d.close()}};
const pin=async(client)=>{if(!client)throw Error('missing navigation client');const d=await db();try{return await new Promise((ok,no)=>{const tx=d.transaction(['active','pins'],'readwrite'),r=tx.objectStore('active').get('current');let current;r.onsuccess=()=>{current=r.result??null;if(current)tx.objectStore('pins').put(current,client)};tx.oncomplete=()=>ok(current);tx.onabort=()=>no(tx.error??Error('aborted'));tx.onerror=()=>no(tx.error)})}finally{d.close()}};
const plan=(release,profile,host)=>{if(!admitted.includes(release))throw Error('unadmitted release');return resolve(manifests[release],{job:'preview',profile,host,admittedRelease:release,admittedProfiles:['enhanced','minimum']})};
const forGen=g=>{if(!g||typeof g.cache!=='string'||!g.cache.startsWith('r10-stage-'))throw Error('missing generation');return plan(g.release,g.profile,g.host)};
const verified=async(a,r)=>{if(!r?.ok)throw Error('missing '+a.id);const b=await r.arrayBuffer(),digest=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',b)),x=>x.toString(16).padStart(2,'0')).join('');if(b.byteLength!==a.size||digest!==a.sha256)throw Error('identity '+a.id);return b};
const key=a=>new URL(a.url,self.registration.scope);
const read=async(g,id)=>{if(g&&await get('active','retired:'+g.cache))throw Error('retired generation');const a=forGen(g).artifacts.find(x=>x.id===id);if(!a)throw Error('not admitted '+id);if(!(await caches.has(g.cache)))throw Error('missing generation');return verified(a,await (await caches.open(g.cache)).match(key(a)))};
const validate=async g=>{for(const a of forGen(g).artifacts)await read(g,a.id)};
const stage=async(release,profile,host)=>{const selected=plan(release,profile,host),g={release,profile,host,cache:'r10-stage-'+crypto.randomUUID()},c=await caches.open(g.cache);try{for(const a of selected.artifacts){const b=await verified(a,await fetch(key(a),{cache:'no-store',redirect:'error'}));await c.put(key(a),new Response(b))}await validate(g);await put('active','staged:'+g.cache,g);return g}catch(e){await caches.delete(g.cache);throw e}};
self.addEventListener('install',e=>e.waitUntil(STORAGE_SCHEMA===1?self.skipWaiting():Promise.reject(Error('incompatible storage schema'))));
self.addEventListener('activate',e=>e.waitUntil(self.clients.claim()));
self.addEventListener('message',e=>{e.waitUntil(serial(async()=>{try{const m=e.data;let value;if(m.op==='version')value={revision:WORKER_REVISION,schema:STORAGE_SCHEMA};else if(m.op==='stage')value=await stage(m.release,m.profile,m.host);else if(m.op==='activate'){await validate(m.next);value=await cas(m.expected,m.next)}else if(m.op==='active')value=await active();else if(m.op==='retire')value=await retire(m.generation);else if(m.op==='qualification-interrupt-retire')value=await retire(m.generation,true);else if(m.op==='release-pin')value=await release(e.source?.id);else throw Error('unknown op');e.ports[0].postMessage({ok:true,value})}catch(x){e.ports[0].postMessage({ok:false,reason:x.message})}}))});
self.addEventListener('fetch',e=>{const u=new URL(e.request.url);if(u.origin!==self.location.origin||!u.pathname.startsWith('/view/'))return;
 e.respondWith(serial(async()=>{try{if(e.request.method!=='GET'||u.search)throw Error('unsupported request');const id=Object.keys(routes).find(k=>routes[k]===u.pathname.slice(6));if(!id)throw Error('not admitted path');const g=e.request.mode==='navigate'&&id==='index'?await pin(e.resultingClientId):await get('pins',e.clientId);const b=await read(g,id);return new Response(b,{headers:{'Content-Type':types[id],'Cache-Control':'no-store'}})}catch(x){return new Response('refused: '+x.message,{status:503,headers:{'Cache-Control':'no-store','Content-Type':'text/plain'}})}}))});
`;
files.set('sw.mjs',Buffer.from(worker));
let tamper=false;const requests=[];
const server=createServer((req,res)=>{const u=new URL(req.url,'http://127.0.0.1'),path=u.pathname.slice(1);requests.push(path);if(!files.has(path)){res.writeHead(404).end();return}const b=tamper&&path==='releases/b/rich.txt'?Buffer.from('bad'):files.get(path);res.setHeader('Cache-Control','no-store');res.setHeader('Content-Type',path.endsWith('.mjs')?'text/javascript':path.endsWith('.html')?'text/html':'text/plain');res.end(b)});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port+'/';
const browser=await chromium.launch({headless:true});const context=await browser.newContext({serviceWorkers:'allow'});const results={};
try{
 const ctl=await context.newPage();await ctl.goto(url+'bootstrap.html');await ctl.evaluate(async()=>{await navigator.serviceWorker.register('./sw.mjs',{type:'module',updateViaCache:'none'});await navigator.serviceWorker.ready});await ctl.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const rpc=async(page,m)=>page.evaluate(async m=>{const host=['dom'];if(document.createElement('canvas').getContext('2d'))host.push('canvas');const channel=new MessageChannel();return new Promise(ok=>{channel.port1.onmessage=e=>{channel.port1.close();ok(e.data)};navigator.serviceWorker.controller.postMessage({...m,host},[channel.port2])})},m);
 const ok=async m=>{const r=await rpc(ctl,m);assert.equal(r.ok,true,JSON.stringify(r));return r.value};
 const refused=async(m,reason)=>{const r=await rpc(ctl,m);assert.equal(r.ok,false);assert.match(r.reason,reason)};
 const open=async expected=>{const p=await context.newPage();const response=await p.goto(url+'view/index.html');assert.equal(response.status(),200);await p.waitForFunction(()=>window.boot);assert.deepEqual(await p.evaluate(()=>window.boot),{status:200,text:expected+':base'});return p};
 const read=(p,name)=>p.evaluate(name=>window.read(name),name);
 const a=await ok({op:'stage',release:'a',profile:'enhanced'});assert.equal(await ok({op:'activate',expected:null,next:a}),true);
 const old=await open('a');assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});results.initialActualNavigation=true;
 const cacheBefore=await ctl.evaluate(()=>caches.keys());tamper=true;await refused({op:'stage',release:'b',profile:'enhanced'},/identity rich/);assert.deepEqual(await ctl.evaluate(()=>caches.keys()),cacheBefore);assert.deepEqual(await ok({op:'active'}),a);tamper=false;results.lateTamperPreservesActive=true;
 await refused({op:'stage',release:'unknown',profile:'minimum'},/unadmitted release/);results.releaseRefusal=true;
 const from=requests.length;const b=await ok({op:'stage',release:'b',profile:'minimum'});assert.equal(requests.slice(from).includes('releases/b/rich.txt'),false);
 const bcache=await ctl.evaluate(async b=>(await (await caches.open(b.cache)).keys()).map(x=>new URL(x.url).pathname),b);assert.ok(!bcache.some(x=>x.endsWith('/rich.txt')));results.minimumExclusion=true;
 const c=await ok({op:'stage',release:'b',profile:'minimum'});
 const other=await context.newPage();await other.goto(url+'bootstrap.html');await other.waitForFunction(()=>!!navigator.serviceWorker.controller);
 const race=await Promise.all([rpc(ctl,{op:'activate',expected:a,next:b}),rpc(other,{op:'activate',expected:a,next:c})]);assert.equal(race.filter(x=>x.ok&&x.value===true).length,1);const winner=await ok({op:'active'});assert.deepEqual(winner,race[0].value?b:c);results.concurrentActivation=true;
 assert.deepEqual(await read(old,'base'),{status:200,text:'a:base'});const fresh=await open('b');assert.equal((await read(fresh,'rich')).status,503);results.oldPinnedNewActive=true;
 await context.setOffline(true);const offline=await open('b');assert.deepEqual(await read(offline,'base'),{status:200,text:'b:base'});assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});results.actualOfflineNavigation=true;
 await context.setOffline(false);
 const before=requests.length;assert.equal(await ctl.evaluate(async g=>(await caches.open(g.cache)).delete(new URL('releases/b/base.txt',location.href)),winner),true);
 assert.equal((await read(fresh,'base')).status,503);assert.equal(requests.length,before);results.evictionFailClosed=true;
 // Re-activation of incomplete generation must refuse; active pointer remains unchanged.
 await refused({op:'activate',expected:winner,next:winner},/missing base/);assert.deepEqual(await ok({op:'active'}),winner);
 assert.equal(await ok({op:'activate',expected:winner,next:a}),true);
 await context.setOffline(true);const rollback=await open('a');assert.deepEqual(await read(rollback,'rich'),{status:200,text:'a:rich'});assert.equal((await read(fresh,'base')).status,503);
 results.explicitRollback=true;results.noViewOriginRequests=requests.filter(x=>x.startsWith('view/')).length===0;assert.equal(results.noViewOriginRequests,true);
 // Actual browser-managed SW script updates: existing same-schema pins and active pointer must survive.
 await context.setOffline(false);
 const version=async(page)=>{const r=await rpc(page,{op:'version'});assert.equal(r.ok,true);return r.value};
 const waitRevision=async(page,want)=>{for(let i=0;i<80;i++){try{const v=await version(page);if(v.revision===want)return v}catch{}await new Promise(r=>setTimeout(r,100))}throw Error('worker revision deadline '+want)};
 const updateWorker=async(revision,schema,expectedState)=>{
  files.set('sw.mjs',Buffer.from(worker.replace("WORKER_REVISION='r10'","WORKER_REVISION='"+revision+"'").replace('STORAGE_SCHEMA=1','STORAGE_SCHEMA='+schema)));
  const before=requests.filter(x=>x==='sw.mjs').length;
  const receipt=await ctl.evaluate(async expectedState=>{
   const reg=await navigator.serviceWorker.getRegistration();const states=[];
   const observed=new Promise((resolve,reject)=>{
    const timer=setTimeout(()=>reject(Error('worker update state deadline '+states.join(','))),15000);
    reg.addEventListener('updatefound',()=>{const w=reg.installing;if(!w)return;const note=()=>{states.push(w.state);if(w.state===expectedState){clearTimeout(timer);resolve(states)}};w.addEventListener('statechange',note);note()},{once:true});
   });
   await reg.update().catch(()=>{});
   return observed;
  },expectedState);
  assert.ok(requests.filter(x=>x==='sw.mjs').length>before,'script update not fetched');return receipt;
 };
 assert.deepEqual(await version(ctl),{revision:'r10',schema:1});
 const failed=await updateWorker('incompatible',2,'redundant');assert.deepEqual(await version(ctl),{revision:'r10',schema:1});assert.deepEqual(await ok({op:'active'}),a);
 assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});results.incompatibleWorkerRefused=true;
 const upgraded=await updateWorker('r11',1,'activated');assert.deepEqual(await waitRevision(ctl,'r11'),{revision:'r11',schema:1});await waitRevision(old,'r11');
 assert.deepEqual(await ok({op:'active'}),a);assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});assert.equal((await read(fresh,'base')).status,503);results.compatibleWorkerUpgradePreservesPins=true;
 await context.setOffline(true);const afterUpgrade=await open('a');assert.deepEqual(await read(afterUpgrade,'rich'),{status:200,text:'a:rich'});results.offlineAfterWorkerUpgrade=true;
 await context.setOffline(false);
 const downgraded=await updateWorker('r10',1,'activated');await waitRevision(ctl,'r10');await waitRevision(afterUpgrade,'r10');assert.deepEqual(await ok({op:'active'}),a);assert.deepEqual(await read(afterUpgrade,'rich'),{status:200,text:'a:rich'});results.explicitWorkerScriptRollback=true;
 // Explicit retirement and release are qualified in the stable downgraded worker, not during worker replacement.
 await refused({op:'retire',generation:a},/active generation/);results.retireActiveRefused=true;
 await refused({op:'retire',generation:winner},/pinned generation/);results.retirePinnedRefused=true;
 const unrelated=await ctl.evaluate(async()=>{const c=await caches.open('unrelated-owner-cache');await c.put(new URL('/other.txt',location.href),new Response('unrelated'));return caches.has('unrelated-owner-cache')});assert.equal(unrelated,true);
 const disposable=await ok({op:'stage',release:'b',profile:'minimum'});const discarded=await ok({op:'retire',generation:disposable});assert.deepEqual(discarded,{retired:true,already:false,deleted:true});
 assert.equal(await ctl.evaluate(g=>caches.has(g.cache),disposable),false);
 const again=await ok({op:'retire',generation:disposable});assert.deepEqual(again,{retired:true,already:true,deleted:false});
 await refused({op:'activate',expected:a,next:disposable},/retired generation/);results.tombstoneAndRetry=true;
 // Voluntary release is tied to the sending client, never a caller-provided arbitrary client id.
 for(const tab of [fresh,offline]){const r=await rpc(tab,{op:'release-pin'});assert.deepEqual(r,{ok:true,value:true});assert.equal((await read(tab,'base')).status,503)}
 const released=await ok({op:'retire',generation:winner});assert.deepEqual(released,{retired:true,already:false,deleted:true});assert.equal(await ctl.evaluate(g=>caches.has(g.cache),winner),false);results.explicitPinReleaseReclaims=true;
 const raceGen=await ok({op:'stage',release:'b',profile:'minimum'});
 const retiredRace=await Promise.all([rpc(ctl,{op:'activate',expected:a,next:raceGen}),rpc(other,{op:'retire',generation:raceGen})]);
 const [act,ret]=retiredRace;assert.equal(Number(act.ok&&act.value===true)+Number(ret.ok&&ret.value.retired===true),1);
 if(act.ok&&act.value===true){assert.match(ret.reason,/active generation/);assert.equal(await ok({op:'activate',expected:raceGen,next:a}),true);assert.equal((await ok({op:'retire',generation:raceGen})).retired,true)}
 else{assert.match(act.reason,/retired generation/);assert.equal(ret.value.retired,true)}
 results.activationRetirementRace=true;
 // Both deterministic queue orderings with two in-flight messages from the same controlled page.
 // This is a stable-worker serial ordering test, not simultaneous cross-worker execution.
 const pair=async(page,messages)=>page.evaluate(async messages=>{
  const host=['dom'];if(document.createElement('canvas').getContext('2d'))host.push('canvas');
  const controller=navigator.serviceWorker.controller;
  return Promise.all(messages.map(m=>new Promise((resolve,reject)=>{
   const channel=new MessageChannel(),timer=setTimeout(()=>reject(Error('qualification RPC deadline')),10000);
   channel.port1.onmessage=e=>{clearTimeout(timer);channel.port1.close();resolve(e.data)};
   controller.postMessage({...m,host},[channel.port2]);
  })));
 },messages);
 const firstRetire=await ok({op:'stage',release:'b',profile:'minimum'});
 const retiredFirst=await pair(ctl,[{op:'retire',generation:firstRetire},{op:'activate',expected:a,next:firstRetire}]);
 assert.deepEqual(retiredFirst[0],{ok:true,value:{retired:true,already:false,deleted:true}});
 assert.equal(retiredFirst[1].ok,false);assert.match(retiredFirst[1].reason,/retired generation/);assert.deepEqual(await ok({op:'active'}),a);
 results.orderedRetirementFirst=true;
 const firstActivate=await ok({op:'stage',release:'b',profile:'minimum'});
 const activatedFirst=await pair(ctl,[{op:'activate',expected:a,next:firstActivate},{op:'retire',generation:firstActivate}]);
 assert.deepEqual(activatedFirst[0],{ok:true,value:true});assert.equal(activatedFirst[1].ok,false);assert.match(activatedFirst[1].reason,/active generation/);
 assert.equal(await ok({op:'activate',expected:firstActivate,next:a}),true);assert.equal((await ok({op:'retire',generation:firstActivate})).deleted,true);results.orderedActivationFirst=true;
 // Exact stage identity is required; matching cache prefix is not authorization to delete.
 const forged={...firstActivate,cache:'unrelated-owner-cache'};
 await refused({op:'retire',generation:forged},/unknown completed generation/);
 const forgedKnown=await ok({op:'stage',release:'b',profile:'minimum'});
 await refused({op:'retire',generation:{...forgedKnown,profile:'enhanced'}},/unknown completed generation/);
 assert.equal(await ctl.evaluate(g=>caches.has(g.cache),forgedKnown),true);
 assert.equal((await ok({op:'retire',generation:forgedKnown})).deleted,true);results.forgedStageRefused=true;
 // Deliberately interrupt between durable tombstone and separate cache deletion.
 const interrupted=await ok({op:'stage',release:'b',profile:'minimum'});
 await refused({op:'qualification-interrupt-retire',generation:interrupted},/qualification interruption after tombstone/);
 assert.equal(await ctl.evaluate(g=>caches.has(g.cache),interrupted),true);
 await refused({op:'activate',expected:a,next:interrupted},/retired generation/);assert.deepEqual(await ok({op:'active'}),a);results.interruptedDeletionFailClosed=true;
 // Real compatible worker replacement; retry consumes the committed tombstone.
 const recoveryWorker=await updateWorker('r14',1,'activated');await waitRevision(ctl,'r14');await waitRevision(old,'r14');
 assert.equal(await ctl.evaluate(g=>caches.has(g.cache),interrupted),true);
 await refused({op:'activate',expected:a,next:interrupted},/retired generation/);
 const recovered=await ok({op:'retire',generation:interrupted});assert.deepEqual(recovered,{retired:true,already:true,deleted:true});
 assert.equal(await ctl.evaluate(g=>caches.has(g.cache),interrupted),false);
 assert.deepEqual(await ok({op:'active'}),a);assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});results.retirementRetryAfterWorkerReplacement=true;
 assert.equal(await ctl.evaluate(()=>caches.has('unrelated-owner-cache')),true);results.unrelatedCachePreserved=true;
 await context.setOffline(true);const afterRetire=await open('a');assert.deepEqual(await read(afterRetire,'rich'),{status:200,text:'a:rich'});assert.deepEqual(await read(old,'rich'),{status:200,text:'a:rich'});results.offlineRetainedGeneration=true;
 results.noViewOriginRequests=requests.filter(x=>x.startsWith('view/')).length===0;assert.equal(results.noViewOriginRequests,true);
 console.log(JSON.stringify({scope:'actual worker lifecycle, both serial operation orders and explicit interrupted-retirement recovery; not automatic GC or CAPE trust',...results,workerStates:{failed,upgraded,downgraded,recoveryWorker},retirementRace:retiredRace,ordered:{retiredFirst,activatedFirst}}));
 await mkdir(process.env.EVIDENCE,{recursive:true});await writeFile(join(process.env.EVIDENCE,'receipt.json'),JSON.stringify({results,requests,browser:browser.version(),scope:'public synthetic fixture only; explicit fault-injected retirement interruption/retry after compatible worker replacement, automatic orphan/pin GC, migration/trust/power-loss gates separate'},null,2));
}finally{await context.close();await browser.close();await new Promise(r=>server.close(r))}
