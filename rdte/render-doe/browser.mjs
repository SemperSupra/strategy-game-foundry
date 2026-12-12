import {chromium} from 'playwright';
import {readFile,writeFile,mkdir} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join,resolve} from 'node:path';
import assert from 'node:assert/strict';
const fixture=JSON.parse(await readFile(process.argv[2],'utf8')),out=process.argv[3];
await mkdir(out,{recursive:true});
const root=process.cwd();
const html='<!doctype html><meta charset=utf-8><style>body{margin:0}canvas{display:block}</style><canvas id=c></canvas><script src="/node_modules/babylonjs/babylon.js"></script><script type=module>import * as THREE from "/node_modules/three/build/three.module.js";window.THREE=THREE;</script>';
const server=createServer(async(req,res)=>{try{const u=new URL(req.url,'http://127.0.0.1');if(u.pathname==='/'){res.setHeader('content-type','text/html');return res.end(html);}if(!u.pathname.startsWith('/node_modules/')||u.pathname.includes('..')){res.writeHead(404).end();return;}const f=await readFile(join(root,u.pathname));res.setHeader('content-type','text/javascript');res.end(f);}catch{res.writeHead(404).end();}});
await new Promise(r=>server.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+server.address().port;
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const rows=[],errors=[];
try{
 for(const candidate of ['canvas2d','canvas25d','three','babylon']){
  for(let i=0;i<fixture.length;i++){
   const cell=fixture[i];
   // Three independent contexts per candidate/cell; initial screen uses fixed candidate order.
   for(let repeat=0;repeat<3;repeat++){
    const ctx=await browser.newContext({viewport:{width:cell.width,height:cell.height},deviceScaleFactor:1});
    try{
      const p=await ctx.newPage();await p.goto(url);await p.waitForFunction(()=>window.THREE&&window.BABYLON);
      const data=await p.evaluate(async ({cell,candidate})=>{
        const {n,width:w,height:h,tiles}=cell; const c=document.querySelector('canvas');c.width=w;c.height=h;
        let render,sync,ready=async()=>{},backend='Canvas2D',dispose=()=>{};
        if(candidate.startsWith('canvas')){
         const ctx=c.getContext('2d',{alpha:false,willReadFrequently:true});const k=Math.min(w,h)/(n*2.7);
         render=()=>{ctx.fillStyle='#101820';ctx.fillRect(0,0,w,h);for(const t of tiles){const color='rgb('+t.rgb.join(',')+')';if(candidate==='canvas2d'){ctx.fillStyle=color;ctx.fillRect(w/2+(t.x-n/2)*k,h/2+(t.z-n/2)*k,k-1,k-1);}else{let x=w/2+(t.x-t.z)*k/2,y=h/2-n*k/4+(t.x+t.z)*k/4,hh=t.h*k/3;ctx.fillStyle='rgb('+t.rgb.map(x=>Math.floor(x/2)).join(',')+')';ctx.fillRect(x-k/3,y-hh,k*.66,hh);ctx.fillStyle=color;ctx.fillRect(x-k/3,y-hh-k/4,k*.66,k/4);}}};sync=()=>ctx.getImageData(0,0,1,1);
        }else if(candidate==='three'){
         const T=window.THREE,r=new T.WebGLRenderer({canvas:c,antialias:false,preserveDrawingBuffer:true});r.setSize(w,h,false);r.setClearColor(0x101820);const sc=new T.Scene(),cam=new T.OrthographicCamera(-n*.85*w/h,n*.85*w/h,n*.85,-n*.85,.01,n*10);cam.position.set(n*1.6,n*1.5,n*1.6);cam.lookAt(n/2,0,n/2);const geo=new T.BoxGeometry(.85,1,.85);
         for(const t of tiles){let m=new T.Mesh(geo,new T.MeshBasicMaterial({color:new T.Color().setRGB(...t.rgb.map(x=>x/255),T.SRGBColorSpace)}));m.position.set(t.x,t.h*.15,t.z);m.scale.y=t.h*.3;sc.add(m)}
         const gl=r.getContext(),ext=gl.getExtension('WEBGL_debug_renderer_info');backend=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);render=()=>r.render(sc,cam);sync=()=>gl.finish();ready=async()=>{if(r.compileAsync)await r.compileAsync(sc,cam);};dispose=()=>r.dispose();
        }else{
         const B=window.BABYLON,r=new B.Engine(c,false,{preserveDrawingBuffer:true,stencil:false});r.setSize(w,h);const sc=new B.Scene(r);sc.useRightHandedSystem=true;sc.clearColor=new B.Color4(16/255,24/255,32/255,1);const cam=new B.FreeCamera('cam',new B.Vector3(n*1.6,n*1.5,n*1.6),sc);cam.setTarget(new B.Vector3(n/2,0,n/2));cam.mode=B.Camera.ORTHOGRAPHIC_CAMERA;cam.orthoLeft=-n*.85*w/h;cam.orthoRight=n*.85*w/h;cam.orthoTop=n*.85;cam.orthoBottom=-n*.85;cam.minZ=.01;cam.maxZ=n*10;sc.activeCamera=cam;
         for(const t of tiles){let m=B.MeshBuilder.CreateBox('tile',{width:.85,height:t.h*.3,depth:.85},sc);m.position.set(t.x,t.h*.15,t.z);let mat=new B.StandardMaterial('flat',sc);mat.disableLighting=true;mat.emissiveColor=new B.Color3(...t.rgb.map(x=>x/255));m.material=mat}
         const gl=c.getContext('webgl2')||c.getContext('webgl'),ext=gl.getExtension('WEBGL_debug_renderer_info');backend=ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER);render=()=>sc.render();sync=()=>gl.finish();ready=async()=>{await sc.whenReadyAsync();};dispose=()=>r.dispose();
        }
        await ready();for(let i=0;i<10;i++){render();sync();await new Promise(requestAnimationFrame);}const samples=[];for(let i=0;i<20;i++){await new Promise(requestAnimationFrame);const t=performance.now();render();sync();samples.push(performance.now()-t);}render();sync();
        samples.sort((a,b)=>a-b);return {backend,p50_ms:samples[Math.floor(samples.length/2)],p95_ms:samples[Math.floor(samples.length*.95)],samples:samples.length,metric:candidate.startsWith('canvas')?'canvas_draw_plus_pixel_read':'webgl_draw_plus_finish'};
      },{cell,candidate});
      const name=candidate+'-'+i+'-'+repeat+'.png';await p.screenshot({path:join(out,name)});
      rows.push({candidate,n:cell.n,width:cell.width,height:cell.height,repeat,...data});console.log(JSON.stringify(rows.at(-1)));
    }catch(e){errors.push({candidate,i,repeat,error:String(e)});console.error(JSON.stringify(errors.at(-1)));}finally{await ctx.close();}
   }
  }
 }
}finally{await browser.close();await new Promise(r=>server.close(r));await writeFile(join(out,'browser.json'),JSON.stringify({rows,errors},null,2));}
assert.equal(errors.length,0);
