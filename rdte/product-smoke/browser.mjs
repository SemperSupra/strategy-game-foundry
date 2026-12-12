import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';import {createServer} from 'node:http';import {join} from 'node:path';import assert from 'node:assert/strict';
const dir=process.argv[2],cwd=process.cwd();
const html='<!doctype html><meta charset=utf-8><style>body{margin:0;background:#101820;color:white;font:16px system-ui}button{min-height:44px}canvas{display:block}</style><button id="mode">Switch view</button><button id="inspect">Inspect</button><span id="status" role="status"></span><canvas id="canvas" width="640" height="420"></canvas><script src="/wasm_exec.js"></script><script type=module>import * as T from "/node_modules/three/build/three.module.js";window.T=T;</script>';
const srv=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.setHeader('content-type','text/html');return res.end(html);}if(p.includes('..'))throw Error();let f;if(p.startsWith('/node_modules/'))f=join(cwd,p);else if(['/wasm_exec.js','/core.wasm'].includes(p))f=join(dir,p);else throw Error();res.setHeader('content-type',p.endsWith('.wasm')?'application/wasm':'text/javascript');res.end(await readFile(f));}catch{res.writeHead(404).end();}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
function compare(a,b,path='root'){if(typeof b==='number'){assert.equal(typeof a,'number');assert.ok(Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b)),path);return}if(b===null||typeof b!=='object'){assert.equal(a,b,path);return}assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);for(const k of Object.keys(b))compare(a[k],b[k],path+'.'+k)}
try{
 const page=await browser.newPage({viewport:{width:640,height:480}});const msgs=[];page.on('console',m=>{try{const q=JSON.parse(m.text());if(q.workload)msgs.push(q)}catch{}});
 await page.goto('http://127.0.0.1:'+srv.address().port);await page.waitForFunction(()=>window.T&&window.Go);
 await page.evaluate(async raw=>{globalThis.probeInput=raw;const go=new Go();go.argv=['core'];const result=await WebAssembly.instantiateStreaming(fetch('/core.wasm'),go.importObject);await go.run(result.instance);},await readFile(join(dir,'input.json'),'utf8'));
 assert.equal(msgs.length,1);const expected=JSON.parse(await readFile(join(dir,'expected.json'),'utf8')),native=JSON.parse(await readFile(join(dir,'native.json'),'utf8'));compare(msgs[0],expected);compare(msgs[0],native);if(expected.workload==='evo'){assert.deepEqual(msgs[0],expected);assert.deepEqual(msgs[0],native)}
 await writeFile(join(dir,'wasm.json'),JSON.stringify(msgs[0]));
 // Separate renderer from semantics. Use derived native scene; both ports already compared to exact reference.
 const cell=JSON.parse(await readFile(join(dir,'scene.json'),'utf8'))[0];
 await page.evaluate(cell=>{
   const c=document.querySelector('canvas'),status=document.querySelector('#status'),T=window.T;let mode=0,index=0,renderer=null;
   const modes=['2d','25d','3d'];let canvas=c;
   const newCanvas=()=>{const q=document.createElement('canvas');q.id='canvas';q.width=640;q.height=420;canvas.replaceWith(q);canvas=q;return q};
   const draw=()=>{if(renderer){renderer.dispose();renderer=null}const c=newCanvas(),n=cell.n,w=c.width,h=c.height,k=Math.min(w,h)/(n*2.7);status.textContent=modes[mode]+' · selected '+index;
    if(mode<2){const ctx=c.getContext('2d');ctx.fillStyle='#101820';ctx.fillRect(0,0,w,h);for(const [i,t] of cell.tiles.entries()){let x=w/2+(t.x-n/2)*k,y=h/2+(t.z-n/2)*k;const col='rgb('+t.rgb.join(',')+')';if(mode===1){x=w/2+(t.x-t.z)*k/2;y=h/2-n*k/4+(t.x+t.z)*k/4;const hh=t.h*k/3;ctx.fillStyle='#496679';ctx.fillRect(x-k/3,y-hh,k*.66,hh);ctx.fillStyle=col;ctx.fillRect(x-k/3,y-hh-k/4,k*.66,k/4);}else{ctx.fillStyle=col;ctx.fillRect(x,y,k-1,k-1);if(i===index){ctx.strokeStyle='white';ctx.lineWidth=2;ctx.strokeRect(x,y,k-1,k-1)}}}}
    else{renderer=new T.WebGLRenderer({canvas:c,antialias:false,preserveDrawingBuffer:true});renderer.setSize(w,h,false);renderer.setClearColor(0x101820);const scene=new T.Scene(),camera=new T.OrthographicCamera(-n*.85*w/h,n*.85*w/h,n*.85,-n*.85,.01,100);camera.position.set(n*1.6,n*1.5,n*1.6);camera.lookAt(n/2,0,n/2);for(const [i,t] of cell.tiles.entries()){const m=new T.Mesh(new T.BoxGeometry(.85,t.h*.3,.85),new T.MeshBasicMaterial({color:new T.Color().setRGB(...t.rgb.map(x=>x/255),T.SRGBColorSpace)}));m.position.set(t.x,t.h*.15,t.z);scene.add(m)}renderer.render(scene,camera);renderer.getContext().finish();}
   };
   document.querySelector('#mode').onclick=()=>{mode=(mode+1)%3;draw()};document.querySelector('#inspect').onclick=()=>{index=(index+1)%cell.tiles.length;draw()};draw();
 },cell);
 await page.locator('#inspect').click();assert.match(await page.locator('#status').innerText(),/selected 1/);
 for(const mode of ['2d','25d','3d']){assert.match(await page.locator('#status').innerText(),new RegExp('^'+mode));await page.locator('#canvas').screenshot({path:join(dir,'browser-'+mode+'.png')});if(mode!=='3d')await page.locator('#mode').click()}
 console.log(JSON.stringify({workload:expected.workload,native:'PASS',wasm:'PASS',reference:'PASS',views:3,inspect:'PASS',scope:'actual browser compiled core and derived smoke visualization only'}));
}finally{await browser.close();await new Promise(r=>srv.close(r));}
