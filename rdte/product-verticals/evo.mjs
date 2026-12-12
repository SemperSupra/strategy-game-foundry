import {readFile,writeFile,mkdir} from 'node:fs/promises';import {join} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const donor=process.argv[2],out=process.argv[3];await mkdir(out,{recursive:true});
const sha=b=>createHash('sha256').update(b).digest('hex'),read=async p=>JSON.parse(await readFile(join(donor,p),'utf8'));
const emblem=await import(pathToFileURL(join(donor,'src/engines/mosaic/emblems.mjs'))),motif=await import(pathToFileURL(join(donor,'src/engines/mosaic/motif-lab.mjs')));
const a=await read('tests/fixtures/emblem-goldens.json'),b=await read('tests/fixtures/motif-r1-goldens.json');
const rows=[],selected=[];
for(const [kind,fixtures,engine] of [['emblem',a.fixtures,emblem],['motif',b.fixtures,motif]]){
 for(const [i,f] of fixtures.entries()){
 const intent=kind==='emblem'?a.renderIntent:f.render,g=Uint16Array.from(kind==='emblem'?a.genome:f.genome);
 const r=engine.render(g,f.config,intent);const hash=sha(r.rgba);assert.equal(hash,f.sha256,kind+' '+i);assert.equal(r.rgba.length,intent.width*intent.height*4);assert.ok(r.rgba.every((v,i)=>i%4!==3||v===255));
 rows.push({kind,i,hash});
 if(i===0||i===fixtures.length-1){const id=kind+'-'+i;await writeFile(join(out,id+'.rgba'),r.rgba);selected.push({id,width:intent.width,height:intent.height,hash,title:r.meta.titleHint});}
 }
}
await writeFile(join(out,'gallery.json'),JSON.stringify(selected));
console.log(JSON.stringify({emblem:a.fixtures.length,motif:b.fixtures.length,exact:rows.length,selected:selected.length}));
await writeFile(join(out,'goldens.json'),JSON.stringify(rows,null,2));
