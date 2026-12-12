import {createInitialState,ShipClass,EntityType} from './donor/src/game/engine/state';
import {createShip} from './donor/src/game/entities/ship';
import {createAsteroid} from './donor/src/game/entities/asteroid';
import {updatePhysics} from './donor/src/game/systems/physics';
import {checkCollisions} from './donor/src/game/systems/collision';
import {checksumTick} from './donor/src/sim/checksum';
import {writeFileSync} from 'node:fs';import {join} from 'node:path';
const out=process.argv[2];const cases:any[]=[],traces:any[]=[];
const idle=()=>({thrust:false,left:false,right:false,shield:false,fire:false,fireSecondary:false});
function obs(s:any){return {tick:s.tick,checksum:checksumTick(s),rng:s.prngState,Score:{...s.score},Lives:{...s.lives},particles:s.particles.length,gameOver:s.isGameOver,countdown:s.gameOverCountdown??null,entities:s.entities.filter((e:any)=>e.isActive).map((e:any)=>({kind:e.type,owner:e.ownerId??'',x:e.position.x,y:e.position.y,vx:e.velocity.x,vy:e.velocity.y,rotation:e.rotation,radius:e.radius,...(e.type===EntityType.Ship?{class:e.shipClass,energy:e.energy,angularVelocity:e.angularVelocity??0,shield:!!e.isShieldActive,thrusting:!!e.isThrusting,steeringDirection:e.steeringDirection??0,primary:e.primaryCooldown??0,secondary:e.secondaryCooldown??0,invul:e.invulnerabilityTimer??0}:e.type===EntityType.Projectile?{life:e.lifeTime,color:e.color}:{})}))}}
const placementTrials:any[]=[];
const placements=[[5,5],[320,5],[5,415],[320,415],[160,20],[480,400],[320,80],[320,340],[80,100],[560,320],[80,320],[560,100]];
for(const mode of ['arcade','inertial'] as const)for(const cls of [ShipClass.Standard,ShipClass.Interceptor,ShipClass.Dreadnought])for(const seed of [42,99]){
 const lives=seed===42?3:1;
 const inputs=Array.from({length:720},(_,i)=>({P1:{...idle(),targetRotation:0,thrust:seed===42&&i<12,fire:true,fireSecondary:seed===42&&i%60<20},P2:{...idle(),targetRotation:Math.PI,fire:seed===42&&i%90<30,shield:seed===42&&i%120>=80}}));
 let accepted=false;
 // The sentinel is only a wave-prevention fixture. Retain every refused placement;
 // no trajectory/control changes or selection of matching native outputs.
 for(const [sentinelX,sentinelY] of placements){
  const s=createInitialState(640,420,seed,1,mode);s.settings.hazardsEnabled=false;s.settings.boostersEnabled=false;s.settings.screenShake=0;
  for(const [id,x,angle,shipClass] of [['p1',160,0,cls],['p2',480,Math.PI,ShipClass.Standard]] as const){s.lives[id]=lives;s.score[id]=0;s.playerShipClasses[id]=shipClass;s.playerCustomizations[id]={statFocus:0};const ship=createShip(x,210,id,shipClass);ship.rotation=angle;ship.invulnerabilityTimer=0;s.entities.push(ship)}
  const sentinel=createAsteroid(sentinelX,sentinelY,0,0,1);s.entities.push(sentinel);
  const states=[];let failure=null;for(const x of inputs){updatePhysics(s,{p1:x.P1,p2:x.P2},1/60);checkCollisions(s);if(!sentinel.isActive||s.wave!==1){failure=s.tick;break}states.push(obs(s));if(s.isGameOver)break}
  placementTrials.push({mode,cls,seed,sentinelX,sentinelY,failure});
  if(failure!==null)continue;
  cases.push({Mode:mode,Class:cls,Seed:seed,Lives:lives,SentinelX:sentinelX,SentinelY:sentinelY,Inputs:inputs});traces.push({Mode:mode,Class:cls,Seed:seed,States:states});accepted=true;break;
 }
 if(!accepted){writeFileSync(join(out,'placement-trials.json'),JSON.stringify(placementTrials));throw Error('no admitted contact-free fixture for '+mode+' '+cls+' '+seed)}
}
writeFileSync(join(out,'placement-trials.json'),JSON.stringify(placementTrials,null,2));
console.log(JSON.stringify({fixturePlacementTrials:placementTrials.length,refusedPlacements:placementTrials.filter(x=>x.failure!==null).length,admittedCases:cases.length}));

let hits=0,ended=0,respawns=0,shield=0,projectiles=0;for(const t of traces){const last=t.States.at(-1);hits+=(last.Score.p1+last.Score.p2)/500;if(last.gameOver)ended++;for(let i=1;i<t.States.length;i++){const a=t.States[i-1],b=t.States[i];for(const owner of ['p1','p2'])if(!a.entities.some((e:any)=>e.kind==='ship'&&e.owner===owner)&&b.entities.some((e:any)=>e.kind==='ship'&&e.owner===owner))respawns++;if(b.entities.some((e:any)=>e.shield))shield++;if(b.entities.some((e:any)=>e.kind==='projectile'))projectiles++}}
if(!hits||!ended||!respawns||!shield||!projectiles)throw Error('missing combat coverage');
writeFileSync(join(out,'input.json'),JSON.stringify(cases));writeFileSync(join(out,'expected.json'),JSON.stringify(traces));
console.log(JSON.stringify({reference:'exact published full local physics/collision functions, admitted ship/projectile subset',cases:traces.length,ticks:traces.reduce((n,x)=>n+x.States.length,0),hits,ended,respawns,shieldTicks:shield,projectileTicks:projectiles}));
