import {stepInertialTurn} from './donor/src/game/inertialTurn';
import {agreeFlightMode} from './donor/src/game/flightMode';
import {writeFileSync} from 'node:fs';
import {join} from 'node:path';
const out=process.argv[2];const turns:any[]=[];
for(const speed of [Math.PI,Math.PI*1.5,Math.PI*2.5])for(const direction of [-1,0,1,2])for(const dt of [-.01,0,1/60,.1,.25,.26])for(const energy of [0,.03,2,100])for(const v of [-speed,0,speed]){
 turns.push({state:{rotation:.3,angularVelocity:v,energy},direction,dt,config:{angularAcceleration:speed*4,maxAngularSpeed:speed,steeringCostPerSecond:40}});
}
const base=turns[100];turns.push({...base,dt:.1,direction:1,state:{rotation:0,angularVelocity:0,energy:-1}},{...base,dt:.1,direction:1,config:{...base.config,angularAcceleration:0}},{...base,dt:.1,direction:1,state:{rotation:0,angularVelocity:1000,energy:1}});
const agreements=['arcade','inertial','other'].flatMap(host=>['arcade','inertial','other'].map(guest=>({host,guest})));
const trace=Array.from({length:360},(_,i)=>({state:{rotation:0,angularVelocity:0,energy:100},direction:i<60?1:i<120?0:i<240?-1:i<300?0:1,dt:1/60,config:{angularAcceleration:Math.PI*6,maxAngularSpeed:Math.PI*1.5,steeringCostPerSecond:40}}));
let prev:any;const tr=trace.map(t=>{const q=stepInertialTurn(prev??t.state,t.direction as any,t.dt,t.config);if(!q.ok)throw Error(q.reason);prev=q.state;return q;});
const results=turns.map(t=>stepInertialTurn(t.state,t.direction,t.dt,t.config));
writeFileSync(join(out,'input.json'),JSON.stringify({workload:'osd',turns,agreements,trace}));
writeFileSync(join(out,'expected.json'),JSON.stringify({workload:'osd',turns:results,agreements:agreements.map(a=>agreeFlightMode(a.host,a.guest)),trace:tr}));
console.log(JSON.stringify({reference:'exact published inertial turn and flight agreement',turnCases:turns.length,rejected:results.filter(x=>!x.ok).length,traceTicks:tr.length,agreements:agreements.length}));
