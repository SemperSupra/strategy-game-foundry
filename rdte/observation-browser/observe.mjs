// Port of the public 16-cell observation reference (job 156063974865).
// The display receives only the observer's projection. Audio is optional.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {writeFile,mkdir} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
const digest=items=>createHash('sha256').update(JSON.stringify(items)).digest('hex');
const expectedDigest='287b6bca777006b1364ea2163fabd5cbc3617251e6fc509877c0c08691ab72f5';
const rows=[];
for(const capability of [false,true])for(const channel of ['normal','extra'])
for(const research of [false,true])for(const audio of [false,true]){
 const visible=channel==='normal'||capability;
 const knowledge=visible?{cue:'signal',meaning:research?'decoded':null}:null;
 const presentation=visible?{caption:research?'decoded':'unidentified',sound:audio?'signal':null}:null;
 rows.push({capability,channel,research,audio,knowledge,presentation});
}
function check(values){
 const oracle=['signal','decoded','none','none','signal','decoded','signal','decoded'];
 const counts={none:0,signal:0,decoded:0};
 for(const [i,r] of values.entries()){
  const kind=oracle[i>>1];
  assert.equal(r.knowledge?.meaning??r.knowledge?.cue??'none',kind);
  assert.equal(r.presentation?.caption??null,kind==='none'?null:kind==='decoded'?kind:'unidentified');
  assert.equal(r.presentation?.sound??null,kind!=='none'&&r.audio?'signal':null);
  if(i%2)assert.deepEqual(r.knowledge,values[i-1].knowledge);
  counts[kind]++;
 }
 assert.equal(digest(values),expectedDigest);
 return counts;
}
const counts=check(rows);
for(const [id,prop,bad] of [[4,'knowledge',{cue:'signal',meaning:null}],[5,'presentation',{caption:'decoded',sound:'signal'}],[1,'knowledge',null]]){
 const changed=structuredClone(rows);changed[id][prop]=bad;
 assert.throws(()=>check(changed),{name:'AssertionError'});
}
if(process.argv.includes('--reference')){console.log(JSON.stringify({counts,sha256:digest(rows)}));process.exit(0);}
const engine=process.env.ENGINE;
const pw=await import(pathToFileURL(process.env.PLAYWRIGHT_MODULE));
const dir=process.env.EVIDENCE;
await mkdir(dir,{recursive:true});
const browser=await pw[engine].launch({headless:true});
const report={engine,version:browser.version(),counts,sha256:digest(rows),mutationsRejected:3,cases:[]};
async function paint({view,audioEnabled}){
 const canvas=document.querySelector('canvas'),ctx=canvas.getContext('2d');
 const text=document.querySelector('[role=status]');
 ctx.fillStyle='#132436';ctx.fillRect(0,0,96,96);
 const label=view?.caption==='decoded'?'Identified signal':view?'Unidentified signal':'No observation';
 text.textContent=label;
 if(view){
  ctx.strokeStyle='#ffcb66';ctx.lineWidth=5;ctx.beginPath();ctx.arc(48,48,30,0,2*Math.PI);ctx.stroke();
  if(view.caption==='decoded'){ctx.fillStyle='#8de8d0';ctx.fillRect(35,35,26,26);}
 }
 const center=[...ctx.getImageData(48,48,1,1).data];
 const edge=[...ctx.getImageData(78,48,1,1).data];
 let power=0;
 if(audioEnabled){
  const audio=new OfflineAudioContext(1,4096,44100);
  if(view?.sound){
   const tone=audio.createOscillator(),gain=audio.createGain();
   gain.gain.value=.1;tone.frequency.value=440;
   tone.connect(gain);gain.connect(audio.destination);tone.start();tone.stop(.08);
  }
  const samples=(await audio.startRendering()).getChannelData(0);
  power=samples.reduce((v,s)=>v+s*s,0)/samples.length;
 }
 return {label:text.textContent,center,edge,power};
}
try{
 const page=await browser.newPage({viewport:{width:360,height:640}});
 await page.setContent('<!doctype html><meta charset="utf-8"><title>Observation</title><style>body{background:#132436;color:white;font:18px sans-serif;text-align:center;margin:72px 10px}canvas{display:block;margin:auto}</style><main><canvas aria-hidden="true" width="96" height="96"></canvas><p role="status"></p></main>');
 const seen=new Set();
 const neutral=[19,36,54,255];
 for(const [i,r] of rows.entries()){
  const result=await page.evaluate(paint,{view:r.presentation,audioEnabled:r.audio});
  const kind=r.knowledge?.meaning??r.knowledge?.cue??'none';
  assert.equal(result.label,{decoded:'Identified signal',signal:'Unidentified signal',none:'No observation'}[kind]);
  assert.deepEqual(result.center,kind==='decoded'?[141,232,208,255]:neutral);
  assert.deepEqual(result.edge,kind!=='none'?[255,203,102,255]:neutral);
  if(r.audio&&kind!=='none')assert.ok(result.power>.001&&result.power<.01);
  else assert.equal(result.power,0);
  const png=await page.screenshot();
  const screenshot=digest(png.toString('base64'));
  if(i%2)assert.equal(screenshot,report.cases[i-1].screenshot);
  if(!seen.has(kind)){await writeFile(join(dir,kind+'.png'),png);seen.add(kind);}
  report.cases.push({i,kind,...result,screenshot});
 }
 assert.equal(new Set(report.cases.map(v=>v.screenshot)).size,3);
 console.log('OBSERVED',JSON.stringify({...report,cases:report.cases.length,sounding:report.cases.filter(c=>c.power>0).length}));
}finally{
 await writeFile(join(dir,'observation.json'),JSON.stringify(report,null,2));
 await browser.close();
}
