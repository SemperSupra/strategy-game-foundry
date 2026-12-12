import {readFile,writeFile} from 'node:fs/promises';import {join} from 'node:path';import assert from 'node:assert/strict';
const dir=process.argv[2],a=JSON.parse(await readFile(join(dir,'native.json'),'utf8')),b=JSON.parse(await readFile(join(dir,'expected.json'),'utf8')),inputs=JSON.parse(await readFile(join(dir,'input.json'),'utf8'));
let maxAbs=0,scalars=0,checksums=0,matchedChecksums=0,mismatches=0;
const groups={},first=[],caseResults=[];
function fail(kind,path,x,y){mismatches++;groups[kind]=(groups[kind]??0)+1;
 if(first.length>=16)return;const d={kind,path,actual:x,expected:y};const m=path.match(/^root\.(\d+)\.States\.(\d+)\.entities\.(\d+)\./);
 if(m){const [ci,ti,ei]=m.slice(1).map(Number),x1=a[ci]?.States[ti]?.entities[ei],y1=b[ci]?.States[ti]?.entities[ei];d.case={mode:b[ci].Mode,class:b[ci].Class,seed:b[ci].Seed,tick:b[ci].States[ti].tick};d.entity={kind:y1?.kind,owner:y1?.owner,actual:x1,expected:y1};d.previous={actual:a[ci]?.States[ti-1]?.entities.find(e=>e.kind===x1?.kind&&e.owner===x1?.owner),expected:b[ci]?.States[ti-1]?.entities.find(e=>e.kind===y1?.kind&&e.owner===y1?.owner)};d.input=inputs[ci]?.Inputs[ti];}
 first.push(d);
}
function cmp(x,y,path='root'){
 if(typeof y==='number'){if(typeof x!=='number'){fail('number-type',path,x,y);return;}let err=Math.abs(x-y);maxAbs=Math.max(maxAbs,err);scalars++;
 if(/\.(rng|tick|particles|steeringDirection|Score\.p[12]|Lives\.p[12])$/.test(path)){if(x!==y)fail(path.split('.').at(-1),path,x,y);}
 else if(!Number.isFinite(x)||err>1e-8*Math.max(1,Math.abs(y)))fail('numeric-tolerance',path,x,y);return;}
 if(y===null||typeof y!=='object'){if(path.endsWith('.checksum')){checksums++;if(x===y)matchedChecksums++;}if(x!==y)fail(path.endsWith('.checksum')?'canonical-checksum':'categorical',path,x,y);return;}
 if(!x||typeof x!=='object'){fail('structure',path,x,y);return;}
 if(Array.isArray(y)){if(!Array.isArray(x)||x.length!==y.length)fail('array-length',path+'.length',x.length,y.length);for(let i=0;i<Math.min(x.length??0,y.length);i++)cmp(x[i],y[i],path+'.'+i);return;}
 const xk=Object.keys(x).sort(),yk=Object.keys(y).sort();if(JSON.stringify(xk)!==JSON.stringify(yk))fail('object-keys',path,xk,yk);for(const k of yk)if(Object.hasOwn(x,k))cmp(x[k],y[k],path+'.'+k);
}
assert.equal(a.length,b.length);
for(let i=0;i<b.length;i++){const start=mismatches,c0=checksums,m0=matchedChecksums;cmp(a[i],b[i],'root.'+i);caseResults.push({case:i,mode:b[i].Mode,class:b[i].Class,seed:b[i].Seed,ticks:b[i].States.length,mismatches:mismatches-start,checksums:checksums-c0,matchedChecksums:matchedChecksums-m0});}
const result={reference:mismatches?'FAIL':'PASS',cases:a.length,ticks:b.reduce((n,x)=>n+x.States.length,0),canonicalChecksums:checksums,matchedChecksums,scalars,maxAbs,mismatches,groups,caseResults,first,scope:'same original strict gates; diagnostic census only; no thresholds relaxed'};
await writeFile(join(dir,'diagnostic.json'),JSON.stringify(result,null,2));console.log(JSON.stringify({...result,first:first.slice(0,3)}));assert.equal(mismatches,0,'strict original replay gate');
