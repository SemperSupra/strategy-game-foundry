import {createInitialState,ShipClass} from './donor/src/game/engine/state';
import {createShip} from './donor/src/game/entities/ship';
import {createAsteroid} from './donor/src/game/entities/asteroid';
import {updatePhysics} from './donor/src/game/systems/physics';
import {writeFileSync} from 'node:fs';import {join} from 'node:path';
const out=process.argv[2];const cases:any[]=[],expected:any[]=[];
for(const mode of ['arcade','inertial'] as const)for(const cls of [ShipClass.Standard,ShipClass.Interceptor,ShipClass.Dreadnought])for(const seed of [42,99]){
 const s=createInitialState(640,420,seed,1,mode);s.settings.hazardsEnabled=false;s.settings.boostersEnabled=false;s.settings.screenShake=0;
 s.lives.p1=3;s.score.p1=0;s.playerShipClasses.p1=cls;
 const ship=createShip(320,210,'p1',cls);s.entities.push(ship,createAsteroid(20,20,0,0,10));
 const controls=Array.from({length:360},(_,i)=>({thrust:i%97<70,left:i%120<22,right:i%120>=80,shield:i%80>=65,...(i%47===0?{targetRotation:(i-180)*.05}:{})}));
 const states=controls.map(c=>{updatePhysics(s,{p1:{...c,fire:false,fireSecondary:false}},1/60);
 return {x:ship.position.x,y:ship.position.y,vx:ship.velocity.x,vy:ship.velocity.y,rotation:ship.rotation,angularVelocity:ship.angularVelocity??0,energy:ship.energy,shield:!!ship.isShieldActive,thrusting:!!ship.isThrusting,steeringDirection:ship.steeringDirection??0};});
 cases.push({mode,class:cls,seed,controls});expected.push({mode,class:cls,seed,states});
}
writeFileSync(join(out,'input.json'),JSON.stringify(cases));writeFileSync(join(out,'expected.json'),JSON.stringify(expected));console.log(JSON.stringify({reference:'exact published updatePhysics; isolated actuator/translation, no collision or weapons',cases:cases.length,ticks:cases.reduce((n,x)=>n+x.controls.length,0)}));
