import {advanceGeneration,randomGenome} from './donor/src/core/ga';
import {XorShift32} from './donor/src/core/prng';
import * as emblem from './donor/src/engines/mosaic/emblems.mjs';
import * as motif from './donor/src/engines/mosaic/motif-lab.mjs';
import {createHash} from 'node:crypto';import {writeFileSync} from 'node:fs';import {join} from 'node:path';import assert from 'node:assert/strict';
const schema='sgf.gallery.v2',settings={pickN:2,mutationRate:.35,crossoverRate:.7,newBloodRate:.15,longevityMin:2,longevityMax:5};
const sha=b=>createHash('sha256').update(b).digest('hex'),clone=x=>JSON.parse(JSON.stringify(x));
const engineFor=id=>id==='emblem'?emblem:motif;
const cfg=id=>id==='emblem'?{symbolId:'eagle'}:{motifId:'rosette'};
function newMachine(engine,seed){const r=new XorShift32(seed);const population=Array.from({length:6},(_,i)=>({id:'g0-c'+i,genomeQ16:Array.from(randomGenome(r,engine==='emblem'?12:16)),status:'normal',age:0,maxAge:3}));return {engine,seed,revision:0,state:{generation:0,selected:0,rng:r.state,population},undo:[],history:[]}}
function apply(m,c){if(c.expected!==m.revision)return 'STALE';if(m.history.length>=256)return 'BUDGET';if(c.op==='undo'){if(c.index!==undefined||c.value!==undefined||!m.undo.length)return 'REFUSED';m.state=m.undo.pop();m.revision++;m.history.push(c);return 'ACCEPTED'}
 const s=clone(m.state),q=s.population[s.selected],eng=engineFor(m.engine);if(c.op!=='edit'&&c.op!=='select'&&(c.index!==undefined||c.value!==undefined))return 'REFUSED';
 switch(c.op){
 case 'select':if(!Number.isInteger(c.index)||c.value!==undefined||c.index<0||c.index>=s.population.length)return 'REFUSED';s.selected=c.index;break;
 case 'pick':case 'skip':if(q.status==='retired')return 'REFUSED';q.status=c.op==='pick'?'picked':'skipped';break;
 case 'edit':if(q.status==='retired'||!Number.isInteger(c.index)||!Number.isInteger(c.value)||c.index<0||c.index>=q.genomeQ16.length||c.value<0||c.value>65535)return 'REFUSED';q.genomeQ16[c.index]=c.value;break;
 case 'mutate':{if(q.status==='retired')return 'REFUSED';const r=new XorShift32(s.rng);q.genomeQ16=Array.from(eng.mutate(Uint16Array.from(q.genomeQ16),()=>r.nextFloat01(),settings));s.rng=r.state;break}
 case 'advance':s.population=advanceGeneration({sessionSeed:m.seed,generationIndex:s.generation,candidates:s.population.map(c=>({...c,genomeQ16:Uint16Array.from(c.genomeQ16)})),settings,engine:eng,noveltyKey:g=>Array.from(g).join(',')}).nextCandidates.map(c=>({...c,genomeQ16:Array.from(c.genomeQ16)}));s.generation++;s.selected=0;break;
 default:return 'REFUSED';
 }
 m.undo.push(clone(m.state));m.state=s;m.revision++;m.history.push(c);return 'ACCEPTED'
}
const save=m=>({schema,engine:m.engine,seed:m.seed,commands:clone(m.history)});
function restore(s,engine){if(s.schema!==schema||s.engine!==engine)throw Error('incompatible');const m=newMachine(s.engine,s.seed);for(const c of s.commands)if(apply(m,c)!=='ACCEPTED')throw Error('invalid replay');return m}
function observe(m){const q=m.state.population[m.state.selected],r=engineFor(m.engine).render(Uint16Array.from(q.genomeQ16),cfg(m.engine),{kind:'thumb',width:384,height:216,lod:2});return {engine:m.engine,seed:m.seed,revision:m.revision,state:clone(m.state),selectedHash:sha(r.rgba),undoDepth:m.undo.length}}
const cases=[],results=[];
for(const engine of ['emblem','motif'])for(const seed of [1,42,99,4294967295]){
 let m=newMachine(engine,seed);const ops=[],events=[];
 const doIt=(op,index?,value?,stale=false)=>{const c={expected:m.revision+(stale?1:0),op,...(index!==undefined?{index}:{}),...(value!==undefined?{value}:{})};ops.push(c);const code=apply(m,c);events.push({code,observation:observe(m)});return code};
 const reopen=()=>{ops.push({expected:m.revision,op:'',reopen:true});const old=observe(m);m=restore(save(m),engine);assert.deepEqual(observe(m),old);events.push({code:'REOPENED',observation:old})};
 assert.equal(doIt('select',2),'ACCEPTED');assert.equal(doIt('edit',4,60000),'ACCEPTED');assert.equal(doIt('pick'),'ACCEPTED');
 assert.equal(doIt('mutate'),'ACCEPTED');const mutation=clone(m.state);assert.equal(doIt('undo'),'ACCEPTED');reopen();assert.equal(doIt('mutate'),'ACCEPTED');assert.deepEqual(m.state,mutation);
 doIt('select',4);doIt('pick');doIt('select',5);doIt('skip');doIt('advance');reopen();doIt('select',3);doIt('pick');doIt('advance');doIt('undo');reopen();doIt('advance');
 assert.equal(doIt('edit',999,0),'REFUSED');assert.equal(doIt('select',-1),'REFUSED');assert.equal(doIt('mutate',undefined,undefined,true),'STALE');assert.equal(doIt('unknown'),'REFUSED');
 cases.push({engine,seed,ops});results.push({events,save:save(m),negativeImports:2});
}
const out=process.argv[2];writeFileSync(join(out,'input.json'),JSON.stringify(cases));writeFileSync(join(out,'expected.json'),JSON.stringify(results));console.log(JSON.stringify({reference:'exact published engine callbacks, GA, artwork; experimental session oracle',cases:cases.length,events:results.reduce((a,x)=>a+x.events.length,0),reopens:results.reduce((a,x)=>a+x.events.filter(e=>e.code==='REOPENED').length,0),refusals:results.reduce((a,x)=>a+x.events.filter(e=>['REFUSED','STALE'].includes(e.code)).length,0)}));
