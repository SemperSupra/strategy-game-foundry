import {mkdir,writeFile} from 'node:fs/promises';
import {join} from 'node:path';import {pathToFileURL} from 'node:url';import assert from 'node:assert/strict';import {createHash} from 'node:crypto';
const site=process.argv[2],out=process.argv[3];
const {createFixture,metadata}=await import(pathToFileURL(join(site,'fixture.js')));
const {entries,compiledMetadata}=await import(pathToFileURL(join(site,'compiled-contract.js')));
const bytes=v=>v instanceof ArrayBuffer?new Uint8Array(v):new Uint8Array(v.buffer,v.byteOffset,v.byteLength);
const cases=[];
for(const [seed,family,impact] of [[42,0,false],[99,0,true],[42,1,true],[99,1,false]]){
 const name='s'+seed+'-f'+family+'-i'+Number(impact),dir=join(out,name);await mkdir(dir,{recursive:true});
 const f=createFixture(seed,family),sizes={};
 for(const [id,v] of Object.entries(f.buffers)){const b=bytes(v);sizes[id]=b.length;await writeFile(join(dir,'initial-'+id+'.bin'),b);}
 const ticks=[];
 for(let tick=1;tick<=3;tick++){const u=bytes(f.params(tick,impact));assert.equal(u.length,608);await writeFile(join(dir,'params-'+tick+'.bin'),u);const passes=f.passes().map(([entry,groups])=>{const id=entries.findIndex(e=>e.entry===entry);assert.ok(id>=0&&groups>=1&&groups<=256);return {id,groups,entry}});ticks.push({tick,passes});}
 await writeFile(join(dir,'plan.txt'),ticks.map(x=>x.tick+' '+x.passes.length+'\n'+x.passes.map(p=>p.id+' '+p.groups).join('\n')).join('\n')+'\n');
 cases.push({name,seed,family,impact,sizes,activeNodes:f.eco.activeNodes,totalCreatures:f.eco.totalCreatures,ticks});
}
await writeFile(join(out,'plan.json'),JSON.stringify({metadata,compiledMetadata,cases},null,2));console.log(JSON.stringify({cases:cases.length,activeNodes:cases.map(x=>x.activeNodes),totalCreatures:cases.map(x=>x.totalCreatures),shader:compiledMetadata.sourceShaderSHA256,generatedCpp:compiledMetadata.generatedCppSHA256}));
