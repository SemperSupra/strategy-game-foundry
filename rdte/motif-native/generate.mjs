// Build-time projection of canonical public procedural geometry; no raster pixels are embedded.
import {readFile,writeFile,mkdir} from 'node:fs/promises';import {join,resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const donor=resolve(process.argv[2]),out=resolve(process.argv[3]),build=resolve(process.argv[4]);await mkdir(out,{recursive:true});await mkdir(build,{recursive:true});
const {render,decode,roleMask,CATALOG}=await import(pathToFileURL(join(donor,'src/engines/mosaic/motif-lab.mjs')));
const {shapes,validateHeraldry}=await import(pathToFileURL(join(donor,'src/engines/mosaic/motif-shapes.mjs')));
const g=JSON.parse(await readFile(join(donor,'tests/fixtures/motif-r1-goldens.json'),'utf8'));assert.equal(g.fixtures.length,176);
const sha=b=>createHash('sha256').update(b).digest('hex');
const key=(id,variant,h)=>id+'|'+variant+'|'+(id==='heraldry'?JSON.stringify(validateHeraldry(h)):''), normalize=s=>({kind:s[0],role:s[1],...(s[0]==='e'?{x:s[2],y:s[3],a:s[4],b:s[5]}:s[0]==='p'?{points:s[2]}:s[0]==='l'?{width:s[2],points:s[3]}:{field:s[2],points:s[3]}),...(s.clip?{clip:s.clip}:{})});
const catalog={ids:CATALOG.map(x=>x[0]),index:{},lists:[]},seen=new Map();
function add(id,variant,h){const s=shapes(id,h??{},variant).map(normalize),raw=JSON.stringify(s),hash=sha(raw);if(!seen.has(hash)){seen.set(hash,catalog.lists.length);catalog.lists.push(s)}catalog.index[key(id,variant,h)]=seen.get(hash)}
for(const [id] of CATALOG)if(id!=='heraldry')for(let v=0;v<=24;v++)add(id,v);
const heraldry=g.fixtures.filter(x=>x.id==='heraldry')[0].config.heraldry;
const heraldry2={shield:'lozenge',field:'per-pale',charge:'rosette',crest:'helmet',supporters:'dragon',tincture:'vert',motto:'EXAMPLE'};
for(const h of [heraldry,heraldry2])for(let v=0;v<=24;v++)add('heraldry',v,h);
const cases=g.fixtures.map((f,i)=>({id:'golden-'+i,genome:f.genome,config:f.config,render:f.render}));
let seed=42;function rand(){seed^=seed<<13;seed^=seed>>>17;seed^=seed<<5;return seed>>>0}
for(const [id] of CATALOG)for(const lod of [0,1,2])cases.push({id:id+'-extra-'+lod,genome:Array.from({length:16},()=>rand()&65535),config:{motifId:id,techniqueId:lod,materialId:lod,paletteId:['ravenna','jade','marine'][lod],...(id==='heraldry'?{heraldry:heraldry2}:{})},render:{kind:'thumb',width:96+lod*32,height:80+lod*16,lod}});
const rows=cases.map((c,i)=>{const a=Uint16Array.from(c.genome),r=render(a,c.config,c.render),m=roleMask(a,c.config);const h=sha(r.rgba);if(i<176)assert.equal(h,g.fixtures[i].sha256,c.id);return {id:c.id,sha256:h,maskSha256:sha(m.mask),fineSha256:sha(m.fine)}});
await writeFile(join(build,'catalog.json'),JSON.stringify(catalog));await writeFile(join(out,'input.json'),JSON.stringify(cases));await writeFile(join(out,'expected.json'),JSON.stringify(rows));console.log(JSON.stringify({reference:'exact published motif renderer and roleMask',goldens:176,additional:cases.length-176,total:cases.length,catalogKeys:Object.keys(catalog.index).length,uniqueGeometryLists:catalog.lists.length,catalogSHA256:sha(JSON.stringify(catalog))}));
