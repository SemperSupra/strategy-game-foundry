import {advanceGeneration,randomGenome} from './donor/src/core/ga';
import {XorShift32} from './donor/src/core/prng';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2];const cases:any[]=[];
for(const seed of [0,1,42,99,4294967295])for(const n of [4,16,32])for(const treatment of [0,1,2,3,4,5]){
 const rng=new XorShift32(seed);const candidates=Array.from({length:n},(_,i)=>({id:'c'+String(i).padStart(3,'0'),genomeQ16:Array.from(treatment===5?new Uint16Array(64).fill(7):randomGenome(rng,64)),status:treatment===2?'retired':treatment===3?'skipped':i%4===0?'picked':i%5===0?'skipped':'normal',age:i%3,maxAge:3}));
 const settings={pickN:4,mutationRate:treatment===0||treatment===5?0:0.13,crossoverRate:treatment===0?0:0.7,newBloodRate:treatment===1?1:treatment===5?0:0.15,longevityMin:2,longevityMax:5};
 cases.push({sessionSeed:seed,generationIndex:treatment,candidates,settings,novelty:treatment===4||treatment===5});
}
const generations=cases.map(c=>advanceGeneration({...c,candidates:c.candidates.map((q:any)=>({...q,genomeQ16:Uint16Array.from(q.genomeQ16)})),noveltyKey:c.novelty?(g:Uint16Array)=>Array.from(g).join(','):undefined}).nextCandidates.map(q=>({...q,genomeQ16:Array.from(q.genomeQ16)})));
writeFileSync(join(out,'input.json'),JSON.stringify({workload:'evo',evo:cases}));
writeFileSync(join(out,'expected.json'),JSON.stringify({workload:'evo',generations}));
console.log(JSON.stringify({reference:'exact published GA without engine callbacks',cases:cases.length,candidates:generations.reduce((n,a)=>n+a.length,0),genes:generations.reduce((n,a)=>n+a.reduce((v,c)=>v+c.genomeQ16.length,0),0)}));
