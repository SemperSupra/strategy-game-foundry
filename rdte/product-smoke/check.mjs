import {readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const dir=process.argv[2],actual=JSON.parse(await readFile(join(dir,'native.json'),'utf8')),expected=JSON.parse(await readFile(join(dir,'expected.json'),'utf8'));
export function compare(a,b,path='root'){
 if(typeof b==='number'){assert.equal(typeof a,'number',path);assert.ok(Math.abs(a-b)<=1e-10*Math.max(1,Math.abs(b)),path+': '+a+' != '+b);return}
 if(b===null||typeof b!=='object'){assert.equal(a,b,path);return}
 assert.ok(a&&typeof a==='object',path);assert.deepEqual(Object.keys(a).sort(),Object.keys(b).sort(),path);
 for(const k of Object.keys(b))compare(a[k],b[k],path+'.'+k);
}
compare(actual,expected);
// For integer GA, enforce exact deep equality; numeric OSD uses preregistered relative/absolute tolerance.
if(actual.workload==='evo')assert.deepEqual(actual,expected);
const points=[];
if(actual.workload==='evo'){const g=actual.generations.find(x=>x.length===16);for(let z=0;z<8;z++)for(let x=0;x<8;x++){const q=g[z%g.length].genomeQ16[z*8+x];points.push({x,z,h:1+(q%4),rgb:[40+q%180,70+(q>>4)%150,90+(q>>8)%150]});}}
else{for(let i=0;i<64;i++){const t=actual.trace[i*5].state;points.push({x:i%8,z:Math.floor(i/8),h:1+Math.round(Math.min(4,Math.abs(t.angularVelocity))),rgb:[70+Math.round(t.energy*1.3),80+Math.round((Math.sin(t.rotation)+1)*65),100+Math.round((Math.cos(t.rotation)+1)*60)]});}}
assert.ok(points.every(t=>Number.isInteger(t.h)&&t.h>=1&&t.h<=5&&t.rgb.every(x=>Number.isInteger(x)&&x>=0&&x<=255)),'derived scene ABI');
await writeFile(join(dir,'scene.json'),JSON.stringify([{n:8,width:640,height:480,tiles:points}]));
const summary={workload:actual.workload,referenceParity:'PASS',source:'exact pinned published TS reference',nativeSha256:createHash('sha256').update(await readFile(join(dir,'native.json'))).digest('hex'),scope:'semantic subset and derived visualization, not full product'};
await writeFile(join(dir,'native-receipt.json'),JSON.stringify(summary));console.log(JSON.stringify(summary));
