import {readFile} from 'node:fs/promises';import {join} from 'node:path';import assert from 'node:assert/strict';
const dir=process.argv[2],target=process.argv[3];const expected=JSON.parse(await readFile(join(dir,'expected.json'),'utf8')),got=JSON.parse(await readFile(join(dir,target+'.json'),'utf8'));assert.equal(got.length,expected.length);
for(let i=0;i<got.length;i++)assert.deepEqual(got[i],expected[i],expected[i].id);
console.log(JSON.stringify({target,result:'PASS',exactRGBA:got.length,exactMask:got.length,exactFine:got.length,goldens:176,additional:got.length-176}));
