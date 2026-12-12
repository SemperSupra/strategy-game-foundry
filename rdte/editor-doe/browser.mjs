import {chromium} from 'playwright';
import {readFile,writeFile} from 'node:fs/promises';
import {createServer} from 'node:http';
import {join} from 'node:path';
import assert from 'node:assert/strict';
const dir=process.argv[2],cwd=process.cwd();
const html='<!doctype html><meta charset=utf-8><style>body{margin:0;background:#101820}canvas{display:block}</style><canvas id="canvas"></canvas><script type=importmap>{"imports":{"three":"/node_modules/three/build/three.module.js","three/addons/":"/node_modules/three/examples/jsm/"}}</script><script src="/node_modules/babylonjs/babylon.js"></script><script src="/node_modules/babylonjs-loaders/babylonjs.loaders.min.js"></script><script type=module>import * as THREE from "three";import {GLTFLoader} from "three/addons/loaders/GLTFLoader.js";window.libs={THREE,GLTFLoader};</script>';
const srv=createServer(async(req,res)=>{try{const p=new URL(req.url,'http://127.0.0.1').pathname;if(p==='/'){res.setHeader('content-type','text/html');return res.end(html);}if(p.includes('..'))throw Error();let f;if(p.startsWith('/node_modules/'))f=join(cwd,p);else if(['/instrument.glb','/volume.json'].includes(p))f=join(dir,p);else throw Error();res.setHeader('content-type',p.endsWith('.glb')?'model/gltf-binary':p.endsWith('.json')?'application/json':'text/javascript');res.end(await readFile(f));}catch{res.writeHead(404).end();}});
await new Promise(r=>srv.listen(0,'127.0.0.1',r));const url='http://127.0.0.1:'+srv.address().port;
const browser=await chromium.launch({headless:true,args:['--use-angle=swiftshader','--enable-unsafe-swiftshader']});
const rows=[],errors=[];
try{
 for(const candidate of ['three','babylon','slices']){
 const ctx=await browser.newContext({viewport:{width:640,height:480},deviceScaleFactor:1});
 try{
 const p=await ctx.newPage();await p.goto(url);await p.waitForFunction(()=>window.libs&&window.BABYLON);
 const receipt=await p.evaluate(async candidate=>{
 const {THREE:T,GLTFLoader}=window.libs, B=window.BABYLON,c=document.querySelector('canvas');c.width=640;c.height=480;
 const eq=(x,y)=>Math.abs(x-y)<1e-4;const require=(v,m)=>{if(!v)throw Error(m)};
 if(candidate==='slices'){
  const f=await (await fetch('/volume.json')).json();let labels=Uint8Array.from(f.labels),scalar=Uint8Array.from(f.scalars);
  const index=(i,j,k)=>i+f.dims[0]*(j+f.dims[1]*k);
  for(const s of f.samples){const k=index(...s.ijk);require(labels[k]===s.label&&scalar[k]===s.scalar,'sample data');require(s.world.every((v,i)=>eq(v,f.origin[i]+s.ijk[i]*f.spacing[i])),'world coordinates');}
  const colors=['#101820','#997044','#33aacc','#ef6644'];const ctx=c.getContext('2d',{alpha:false});ctx.fillStyle=colors[0];ctx.fillRect(0,0,640,480);
  const slices={};for(let axis=0;axis<3;axis++){const a=[0,1,2].filter(v=>v!==axis),counts=[0,0,0,0],mid=Math.floor(f.dims[axis]/2),cell=7;
   for(let y=0;y<f.dims[a[1]];y++)for(let x=0;x<f.dims[a[0]];x++){let q=[0,0,0];q[axis]=mid;q[a[0]]=x;q[a[1]]=y;let l=labels[index(...q)];counts[l]++;ctx.fillStyle=colors[l];ctx.fillRect(12+axis*210+x*cell,100+y*cell,cell,cell);}
   slices[axis]=counts;
  }
  // One revisioned copy edit; stale expected version and out-of-bounds refuse. This is only a fixture, not a second product authority.
  const source=labels.slice();let revision=0;
  const apply=(expected,i,v)=>{if(expected!==revision||!Number.isInteger(i)||i<0||i>=labels.length||v<0||v>3)return false;const copy=labels.slice();copy[i]=v;labels=copy;revision++;return true;};
  const idx=labels.indexOf(3);require(apply(0,idx,2),'edit');require(!apply(0,idx,1)&&!apply(1,-1,1),'negative controls');
  require(source[idx]===3&&labels[idx]===2&&labels.filter((v,i)=>v!==source[i]).length===1,'source delta');
  return {candidate,physicalSamples:f.samples.length,slices,editDelta:1,staleRefused:true,boundsRefused:true,scope:'orthogonal label slices and synthetic revisioned copy; not 3D volume raycasting or canonical editor'};
 }
 if(candidate==='three'){
  const renderer=new T.WebGLRenderer({canvas:c,antialias:false,preserveDrawingBuffer:true});renderer.setSize(640,480,false);renderer.setClearColor(0x101820);
  const scene=new T.Scene(),camera=new T.OrthographicCamera(-1.6,1.6,1.2,-1.2,.01,20);camera.position.set(0,1,5);camera.lookAt(0,1,0);
  scene.add(new T.AmbientLight(0xffffff,3));const gltf=await new GLTFLoader().loadAsync('/instrument.glb');scene.add(gltf.scene);
  let mesh;gltf.scene.traverse(x=>{if(x.isSkinnedMesh)mesh=x});require(mesh&&mesh.skeleton.bones.length===2,'skin');
  const mixer=new T.AnimationMixer(gltf.scene),action=mixer.clipAction(gltf.animations[0]);action.setLoop(T.LoopOnce,1);action.clampWhenFinished=true;action.play();mixer.setTime(.5);scene.updateMatrixWorld(true);
  require(eq(mesh.skeleton.bones[1].position.x,.25),'bone translation');require(eq(mesh.morphTargetInfluences[0],.5),'morph weight');
  const v=new T.Vector3();mesh.getVertexPosition(4,v);require(eq(v.x,-.1)&&eq(v.y,2.2)&&eq(v.z,.075),'deformed vertex '+v.toArray());
  renderer.render(scene,camera);renderer.getContext().finish();await new Promise(requestAnimationFrame);renderer.render(scene,camera);renderer.getContext().finish();
  const ray=new T.Raycaster();ray.setFromCamera(new T.Vector2(0,0),camera);const hits=ray.intersectObject(mesh);require(hits.length>0,'pick');
  return {candidate,joints:mesh.skeleton.bones.length,morph:mesh.morphTargetInfluences[0],tipTranslation:mesh.skeleton.bones[1].position.x,deformedVertex:v.toArray(),pick:hits.length>0,scope:'actual GLB skin/morph and raycast'};
 }
 const eng=new B.Engine(c,false,{preserveDrawingBuffer:true,stencil:false});const scene=new B.Scene(eng);scene.useRightHandedSystem=true;scene.clearColor=new B.Color4(.04,.06,.09,1);
 const camera=new B.FreeCamera('cam',new B.Vector3(0,1,5),scene);camera.setTarget(new B.Vector3(0,1,0));camera.mode=B.Camera.ORTHOGRAPHIC_CAMERA;camera.orthoLeft=-1.6;camera.orthoRight=1.6;camera.orthoTop=1.2;camera.orthoBottom=-1.2;scene.activeCamera=camera;
 new B.HemisphericLight('light',new B.Vector3(0,1,1),scene);
 const imp=await B.SceneLoader.ImportMeshAsync('','/','instrument.glb',scene);require(imp.skeletons.length===1&&imp.skeletons[0].bones.length===2,'skin');
 const mesh=imp.meshes.find(m=>m.morphTargetManager&&m.skeleton);require(mesh,'morph mesh');
 require(imp.animationGroups.length>0,'animation');const group=imp.animationGroups[0];group.start(false);group.pause();group.goToFrame((group.from+group.to)/2);
 await scene.whenReadyAsync();for(let i=0;i<5;i++){scene.render();await new Promise(requestAnimationFrame);}
 const morph=mesh.morphTargetManager.getTarget(0).influence;require(eq(morph,.5),'morph '+morph);
 const tip=imp.skeletons[0].bones.find(b=>b.name==='tip_joint');require(tip,'tip joint');const linked=tip.getTransformNode?.();const x=linked?linked.position.x:tip.position.x;require(eq(x,.25),'bone translation '+x);
 const picked=scene.pick(320,240,m=>m===mesh);require(picked.hit,'pick');
 return {candidate,joints:imp.skeletons[0].bones.length,morph,tipTranslation:x,pick:picked.hit,scope:'actual GLB import skin/morph channels and raycast; deformed vertex not independently measured'};
 },candidate);
 await p.screenshot({path:join(dir,candidate+'.png')});rows.push(receipt);console.log(JSON.stringify(receipt));
 }catch(e){errors.push({candidate,error:String(e)});console.error(JSON.stringify(errors.at(-1)));}finally{await ctx.close();}
 }
}finally{await browser.close();await new Promise(r=>srv.close(r));await writeFile(join(dir,'browser-receipt.json'),JSON.stringify({rows,errors},null,2));}
assert.equal(errors.length,0);
