import {readFile} from 'node:fs/promises';import {join,resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const dir=process.argv[2],donor=resolve(process.argv[3]),engines={emblem:await import(pathToFileURL(join(donor,'src/engines/mosaic/emblems.mjs'))),motif:await import(pathToFileURL(join(donor,'src/engines/mosaic/motif-lab.mjs')))};
const rows=JSON.parse(await readFile(join(dir,'all-observations.json'),'utf8'));
for(const r of rows){const o=r.observation,g=o.state.population[o.state.selected].genomeQ16,c=o.engine==='emblem'?{symbolId:'eagle'}:{motifId:'rosette'};const b=engines[o.engine].render(Uint16Array.from(g),c,{kind:'thumb',width:384,height:216,lod:2}).rgba;assert.equal(createHash('sha256').update(b).digest('hex'),o.selectedHash);}
console.log(JSON.stringify({publishedRenderExact:rows.length,engines:2}));
