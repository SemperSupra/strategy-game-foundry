import {createInitialState,selectPreMatchFlightMode,ShipClass,EntityType} from './donor/src/game/engine/state';
import {createShip} from './donor/src/game/entities/ship';
import {createAsteroid} from './donor/src/game/entities/asteroid';
import {updatePhysics} from './donor/src/game/systems/physics';
import {checkCollisions} from './donor/src/game/systems/collision';
import {checksumTick} from './donor/src/sim/checksum';
import {CanvasRenderer} from './donor/src/game/render/canvas';
const idle=()=>({thrust:false,left:false,right:false,fire:false,fireSecondary:false,shield:false});
function make(seed:number,mode:'arcade'|'inertial'){
 const s=createInitialState(640,420,seed,1,mode);s.settings.hazardsEnabled=false;s.settings.boostersEnabled=false;s.settings.asteroidDensity=2;s.settings.screenShake=0;
 for(const [id,x,cls] of [['p1',150,ShipClass.Standard],['p2',490,ShipClass.Interceptor]] as const){s.score[id]=0;s.lives[id]=3;s.seriesWins[id]=0;s.playerShipClasses[id]=cls;s.playerCallSigns[id]=id;s.playerCustomizations[id]={statFocus:0};s.entities.push(createShip(x,210,id,cls));}
 s.entities.push(createAsteroid(320,130,0,45,24),createAsteroid(320,290,0,-45,24));
 return s;
}
function fixedStep(s:any,a:any,b:any){updatePhysics(s,{p1:a,p2:b},1/60);checkCollisions(s);}
function clean(s:any){return {tick:s.tick,checksum:checksumTick(s),mode:s.settings.flightMode,score:s.score,lives:s.lives,wave:s.wave,gameOver:s.isGameOver,entities:s.entities.filter((e:any)=>e.isActive).map((e:any)=>({type:e.type,x:e.position.x,y:e.position.y,vx:e.velocity.x,vy:e.velocity.y,rotation:e.rotation,radius:e.radius,energy:e.energy??null,angularVelocity:e.angularVelocity??null,owner:e.ownerId==='p1'||e.ownerId==='p2'?e.ownerId:null,color:e.color??null})),prng:s.prngState};}
export function run(seed:number,mode:'arcade'|'inertial'){
 const s=make(seed,mode);const states=[];let paused=0;
 for(let i=0;i<360;i++){
 if(i===60){const before=JSON.stringify(clean(s));s.isPaused=true;updatePhysics(s,{p1:idle(),p2:idle()},1/60);s.isPaused=false;if(before!==JSON.stringify(clean(s)))throw Error('pause changed state');paused++;}
 fixedStep(s,{...idle(),thrust:i%120<75,left:i%120<22,right:i%120>=80,fire:i%15===0,shield:i%90>=65},{...idle(),thrust:i%100<45,right:i%100<40,fire:i%23===0,fireSecondary:i%97===0});states.push(clean(s));
 }
 const before=JSON.stringify(clean(s));const late=selectPreMatchFlightMode(s,mode==='arcade'?'inertial':'arcade');if(late.ok||before!==JSON.stringify(clean(s)))throw Error('late flight change');
 return {seed,mode,paused,states,late:late.ok};
}
export function suite(){return [42,99].flatMap(seed=>['arcade','inertial'].map(mode=>run(seed,mode as any)));}
if(typeof document!=='undefined'){
 const canvas=document.querySelector('canvas')!,status=document.querySelector('#status')!,renderer=new CanvasRenderer(canvas as HTMLCanvasElement);
 let mode:'arcade'|'inertial'='arcade',state=make(42,mode),paused=false;const keys=new Set<string>();
 const draw=()=>{renderer.render(state,'p1');status.textContent=mode+' tick '+state.tick+(paused?' paused':'');};
 window.addEventListener('keydown',e=>keys.add(e.code));window.addEventListener('keyup',e=>keys.delete(e.code));
 const input=()=>({...idle(),thrust:keys.has('KeyW'),left:keys.has('KeyA'),right:keys.has('KeyD'),fire:keys.has('Space'),shield:keys.has('ShiftLeft')});
 document.querySelector('#mode')!.addEventListener('click',()=>{mode=mode==='arcade'?'inertial':'arcade';state=make(42,mode);paused=false;draw()});
 document.querySelector('#step')!.addEventListener('click',()=>{if(!paused)fixedStep(state,input(),idle());draw()});
 document.querySelector('#pause')!.addEventListener('click',()=>{paused=!paused;draw()});
 document.querySelector('#restart')!.addEventListener('click',()=>{state=make(42,mode);paused=false;draw()});
 Object.assign(window,{suite,observeProbe:()=>clean(state)});draw();
}
