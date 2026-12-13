import {createInitialState,ShipClass,EntityType} from './donor/src/game/engine/state';
import {createShip} from './donor/src/game/entities/ship';
import {createAsteroid} from './donor/src/game/entities/asteroid';
import {updatePhysics} from './donor/src/game/systems/physics';
import {checkCollisions} from './donor/src/game/systems/collision';
import {checksumTick} from './donor/src/sim/checksum';
import {readFileSync,writeFileSync} from 'node:fs';import {join} from 'node:path';import assert from 'node:assert/strict';
const dir=process.argv[2],recordings=JSON.parse(readFileSync(join(dir,'recordings.json'),'utf8'));
const lower=q=>({thrust:q.Thrust,left:q.Left,right:q.Right,shield:q.Shield,fire:q.Fire,fireSecondary:q.FireSecondary,...(q.targetRotation==null?{}:{targetRotation:q.targetRotation})});
function obs(s,sentinel){const original=s.entities;s.entities=original.filter(e=>e!==sentinel);try{return {tick:s.tick,checksum:checksumTick(s),rng:s.prngState,Score:{...s.score},Lives:{...s.lives},particles:s.particles.length,gameOver:s.isGameOver,countdown:s.gameOverCountdown??null,entities:s.entities.filter(e=>e.isActive).map(e=>({kind:e.type,owner:e.ownerId??'',x:e.position.x,y:e.position.y,vx:e.velocity.x,vy:e.velocity.y,rotation:e.rotation,radius:e.radius,...(e.type===EntityType.Ship?{class:e.shipClass,energy:e.energy,angularVelocity:e.angularVelocity??0,shield:!!e.isShieldActive,thrusting:!!e.isThrusting,steeringDirection:e.steeringDirection??0,primary:e.primaryCooldown??0,secondary:e.secondaryCooldown??0,invul:e.invulnerabilityTimer??0}:e.type===EntityType.Projectile?{life:e.lifeTime,color:e.color}:{})}))}}finally{s.entities=original}}
const placements=[[5,5],[320,5],[5,415],[320,415],[160,20],[480,400],[320,80],[320,340],[80,100],[560,320],[80,320],[560,100]];
const trials=[],out=[];
for(const [i,r] of recordings.entries()){
 let admitted=false;
 for(const [x,y] of placements){
  const s=createInitialState(640,420,r.Seed,1,r.Mode);s.settings.hazardsEnabled=false;s.settings.boostersEnabled=false;s.settings.screenShake=0;
  for(const [id,X,angle] of [['p1',160,0],['p2',480,Math.PI]]){s.lives[id]=r.Lives;s.score[id]=0;s.playerShipClasses[id]=ShipClass.Standard;s.playerCustomizations[id]={statFocus:0};const ship=createShip(X,210,id,ShipClass.Standard);ship.rotation=angle;ship.invulnerabilityTimer=0;s.entities.push(ship)}
  const sentinel=createAsteroid(x,y,0,0,1);s.entities.push(sentinel);const states=[];let failure=null;
  for(const in_ of r.Inputs){updatePhysics(s,{p1:lower(in_.P1),p2:lower(in_.P2)},1/60);checkCollisions(s);if(!sentinel.isActive||s.wave!==1){failure=s.tick;break}states.push(obs(s,sentinel));}
  trials.push({recording:i,x,y,failure});if(failure!==null)continue;out.push({Mode:r.Mode,Class:r.Class,Seed:r.Seed,States:states});admitted=true;break;
 }
 assert.ok(admitted,'no contact-free independent donor fixture');
}
writeFileSync(join(dir,'placement-trials.json'),JSON.stringify(trials));writeFileSync(join(dir,'expected.json'),JSON.stringify(out));writeFileSync(join(dir,'native.json'),JSON.stringify(recordings.map(({Mode,Class,Seed,States})=>({Mode,Class,Seed,States}))));writeFileSync(join(dir,'input.json'),JSON.stringify(recordings));
console.log(JSON.stringify({reference:'actual published physics/collision; no-contact sentinel projected out of observations/checksum',recordings:out.length,ticks:out.reduce((n,r)=>n+r.States.length,0),placementTrials:trials.length,refused:trials.filter(t=>t.failure!==null).length}));
