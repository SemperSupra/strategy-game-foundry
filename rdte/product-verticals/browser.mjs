import {chromium} from 'playwright';import {readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';import {createServer} from 'node:http';import assert from 'node:assert/strict';
const dir=process.argv[2],workload=process.argv[3];
const common='<style>body{margin:0;background:#101820;color:white;font:16px system-ui}button{min-height:44px}canvas{display:block}</style>';
const html=workload==='evo'?'<!doctype html>'+common+'<button id="next">Next candidate</button><button id="prev">Previous</button><span id="status" role="status"></span><canvas width="384" height="216"></canvas><script type=module>const g=await(await fetch("/gallery.json")).json();let i=0;const c=document.querySelector("canvas"),ctx=c.getContext("2d");async function show(){const v=g[i],b=new Uint8ClampedArray(await(await fetch("/"+v.id+".rgba")).arrayBuffer());ctx.putImageData(new ImageData(b,v.width,v.height),0,0);document.querySelector("#status").textContent=v.id;window.current=v.id;}document.querySelector("#next").onclick=()=>{i=(i+1)%g.length;show()};document.querySelector("#prev").onclick=()=>{i=(i+g.length-1)%g.length;show()};await show();</script>':'<!doctype html>'+common+'<button id="mode">Switch flight model</button><button id="step">Step</button><button id="pause">Pause</button><button id="restart">Restart</button><span id="status" role="status"></span><canvas width="640" height="420"></canvas><script type=module src="/bundle.js"></script>';
const srv=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.setHeader('content-type','text/html');return res.end(html)}if(!/^\/(gallery\.json|[a-z]+-\d+\.rgba|bundle\.js)$/.test(p))throw Error();res.setHeader('content-type',p.endsWith('.js')?'text/javascript':p.endsWith('.json')?'application/json':'application/octet-stream');res.end(await readFile(join(dir,p)));}catch{res.writeHead(404).end()}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true});
const compare=(a,b,path='root')=>{if(typeof b==='number'){assert.equal(typeof a,'number',path);assert.ok(Number.isFinite(a)&&Math.abs(a-b)<=1e-8*Math.max(1,Math.abs(b)),path+' '+a+' != '+b);return}if(b===null||typeof b!=='object'){assert.equal(a,b,path);return}assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);for(const k of Object.keys(b))compare(a[k],b[k],path+'.'+k)};
try{const p=await browser.newPage({viewport:{width:640,height:480}});await p.goto('http://127.0.0.1:'+srv.address().port);
if(workload==='evo'){
 const g=JSON.parse(await readFile(join(dir,'gallery.json'),'utf8'));
 for(let i=0;i<g.length;i++){
 await p.waitForFunction(id=>window.current===id,g[i].id);const rgba=await p.evaluate(()=>Array.from(document.querySelector('canvas').getContext('2d').getImageData(0,0,384,216).data));assert.deepEqual(Buffer.from(rgba),await readFile(join(dir,g[i].id+'.rgba')));
 await p.locator('canvas').screenshot({path:join(dir,'browser-'+g[i].id+'.png')});await p.locator('#next').click();
 }
 await p.waitForFunction(id=>window.current===id,g[0].id);await p.locator('#prev').click();await p.waitForFunction(id=>window.current===id,g.at(-1).id);console.log(JSON.stringify({workload,exactCanvas:g.length,nextPrev:'PASS'}));
}else{
 await p.waitForFunction(()=>typeof window.suite==='function');const got=await p.evaluate(()=>window.suite());const expected=JSON.parse(await readFile(join(dir,'replay.json'),'utf8'));compare(got,expected);await writeFile(join(dir,'browser-replay.json'),JSON.stringify(got));
 for(const mode of ['arcade','inertial']){
 const start=await p.evaluate(()=>window.observeProbe());await p.keyboard.down('KeyW');await p.keyboard.down('KeyD');for(let i=0;i<12;i++)await p.locator('#step').click();await p.keyboard.up('KeyW');await p.keyboard.up('KeyD');
 const after=await p.evaluate(()=>window.observeProbe());assert.equal(after.mode,mode);assert.equal(after.tick,12);assert.notDeepEqual(after.entities[0].x,start.entities[0].x);await p.locator('#pause').click();await p.locator('#step').click();assert.equal((await p.evaluate(()=>window.observeProbe())).tick,12);
 await p.locator('canvas').screenshot({path:join(dir,'browser-'+mode+'.png')});await p.locator('#restart').click();assert.equal((await p.evaluate(()=>window.observeProbe())).tick,0);if(mode==='arcade')await p.locator('#mode').click();
 }
 console.log(JSON.stringify({workload,replays:got.length,ticks:got.reduce((a,x)=>a+x.states.length,0),checksums:'PASS',state:'PASS',keyboard:'PASS',pauseRestart:'PASS'}));
}
}finally{await browser.close();await new Promise(r=>srv.close(r));}
