import {readFile} from 'node:fs/promises';import {join,resolve} from 'node:path';import {pathToFileURL} from 'node:url';import {createHash} from 'node:crypto';import assert from 'node:assert/strict';
const dir=process.argv[2],donor=resolve(process.argv[3]),{render,mutate}=await import(pathToFileURL(join(donor,'src/engines/mosaic/emblems.mjs')));
const rows=JSON.parse(await readFile(join(dir,'captures.json'),'utf8'));
let n=0;for(const x of rows){const c=x.session.cases[x.session.selected];const raw=render(Uint16Array.from(c.Genome),c.Config,{kind:c.Render.Kind,width:c.Render.Width,height:c.Render.Height,lod:c.Render.LOD}).rgba;const h=createHash('sha256').update(raw).digest('hex');assert.equal(h,x.sha256);n++}
const before=rows[2].session.cases[1],after=rows[3].session.cases[1];let state=42;const rng=()=>{state^=state<<13;state^=state>>>17;state^=state<<5;return (state>>>8)/16777216};
assert.deepEqual(Array.from(mutate(Uint16Array.from(before.Genome),rng,{mutationRate:.35})),after.Genome);
console.log(JSON.stringify({publishedRenderExact:n,publishedMutationExact:true}));
