import {readFile,writeFile,mkdir} from 'node:fs/promises';import {join,resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const donor=resolve(process.argv[2]),out=resolve(process.argv[3]);await mkdir(out,{recursive:true});
const {render,SYMBOLS}=await import(pathToFileURL(join(donor,'src/engines/mosaic/emblems.mjs')));
const g=JSON.parse(await readFile(join(donor,'tests/fixtures/emblem-goldens.json'),'utf8'));
assert.equal(g.fixtures.length,44);
const cases=g.fixtures.map((f,i)=>({id:'golden-'+i,genome:g.genome,config:f.config,render:g.renderIntent}));
let seed=42;function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0}
for(const [id] of SYMBOLS)for(let t=0;t<4;t++)for(const lod of [0,1,2])cases.push({id:id+'-'+t+'-'+lod,genome:Array.from({length:12},()=>rand()&65535),config:{symbolId:id,techniqueId:t,materialId:(t+lod)%3},render:{kind:'thumb',width:96+lod*16,height:80+lod*8,lod}});
const rows=cases.map((c,i)=>{const b=render(Uint16Array.from(c.genome),c.config,c.render).rgba;const sha256=createHash('sha256').update(b).digest('hex');if(i<44)assert.equal(sha256,g.fixtures[i].sha256);return {id:c.id,sha256}});
await writeFile(join(out,'input.json'),JSON.stringify(cases));await writeFile(join(out,'expected.json'),JSON.stringify(rows));console.log(JSON.stringify({reference:'exact published renderer',goldens:44,additional:cases.length-44,total:cases.length}));
