// Experimental bounded local OSD duel. No hazards, boosters, asteroid collision/wave, network or NPCs.
// Uses the exact R10 actuator with a hook at the published post-thrust/pre-drag point.
package main
import("encoding/json";"fmt";"math";"os";"io";"sort")
type Weapon struct{Cost,Cooldown,Speed,Life,Radius float64;Kind,Color string}
var weapons=map[string][2]Weapon{
"standard":{{10,.2,400,1.5,2,"linear","#00ffcc"},{25,.5,350,1.2,2,"triple","#ff00ff"}},
"interceptor":{{8,.15,500,.75,1.5,"burst","#ffff00"},{30,.4,450,.8,2,"burst","#00ff00"}},
"dreadnought":{{20,.4,300,2,4,"heavy","#0066ff"},{50,.8,250,1.5,3,"triple","#9933ff"}}}
type GameRNG struct{raw uint64}
func(r *GameRNG)next()float64{r.raw+=0x6d2b79f5;t:=uint32(r.raw);t=(t^(t>>15))*(t|1);t^=t+(t^(t>>7))*(t|61);return float64(t^(t>>14))/4294967296}
type Input struct{Controls;Fire,FireSecondary bool}
type Pair struct{P1,P2 Input}
type DuelCase struct{Mode,Class string;Seed int;Lives int;SentinelX,SentinelY float64;Inputs []Pair}
type E struct{Ship;Kind,Owner,Class,Color string;Radius,Life,InitialLife,InitialRadius,Growth,Invul,Primary,Secondary float64;Active bool}
type World struct{Mode,Class string;Tick int;Rng GameRNG;Entities []*E;Particles []float64;Score,Lives map[string]int;Countdown *float64;GameOver bool}
func shipAt(x,y,angle float64,owner,class string,invul float64)*E{s:=startShip(class);s.X,s.Y,s.Rotation=x,y,angle;return &E{Ship:s,Kind:"ship",Owner:owner,Class:class,Radius:10,Invul:invul,Active:true}}
func create(c DuelCase)*World{return &World{Mode:c.Mode,Class:c.Class,Rng:GameRNG{uint64(c.Seed)},Entities:[]*E{shipAt(160,210,0,"p1",c.Class,0),shipAt(480,210,math.Pi,"p2","standard",0),&E{Ship:Ship{X:c.SentinelX,Y:c.SentinelY},Kind:"asteroid",Radius:1,Active:true}},Score:map[string]int{"p1":0,"p2":0},Lives:map[string]int{"p1":c.Lives,"p2":c.Lives}}}
func wrap(s *Ship){if s.X<0{s.X+=640}else if s.X>640{s.X-=640};if s.Y<0{s.Y+=420}else if s.Y>420{s.Y-=420}}
func (w *World)fire(e *E,s *Ship,input Input,newShots *[]*E){
 if e.Primary>0{e.Primary-=dt};if e.Secondary>0{e.Secondary-=dt}
 for i,yes:=range []bool{input.Fire,input.FireSecondary}{if !yes{continue};cfg:=weapons[e.Class][i];cool:=&e.Primary;if i==1{cool=&e.Secondary};if s.Energy<cfg.Cost||*cool>0{continue};s.Energy-=cfg.Cost;*cool=cfg.Cooldown
 growth:=0.0;if e.Class=="dreadnought"{growth=.3;if i==1{growth=.25}}
 angles:=[]float64{0};if cfg.Kind=="triple"{angles=[]float64{-.2,0,.2}}else if cfg.Kind=="burst"{angles=[]float64{0,(w.Rng.next()-.5)*.1}}
 for _,off:=range angles{a:=s.Rotation+off;proj:=Ship{X:s.X+math.Cos(a)*(e.Radius+2),Y:s.Y+math.Sin(a)*(e.Radius+2),VX:math.Cos(a)*cfg.Speed,VY:math.Sin(a)*cfg.Speed,Rotation:a};*newShots=append(*newShots,&E{Ship:proj,Kind:"projectile",Owner:e.Owner,Color:cfg.Color,Radius:cfg.Radius,Life:cfg.Life,InitialRadius:cfg.Radius,InitialLife:cfg.Life,Growth:growth,Active:true})}
 }
}
func (w *World)physics(input Pair){if w.GameOver{return};w.Tick++
 for i:=len(w.Particles)-1;i>=0;i--{w.Particles[i]-=dt*2.5;if w.Particles[i]<=0{w.Particles=append(w.Particles[:i],w.Particles[i+1:]...)}}
 if len(w.Particles)>200{w.Particles=w.Particles[len(w.Particles)-200:]}
 if len(w.Entities)>400{panic("entity cap out of scope")}
 shots:=[]*E{};for _,e:=range w.Entities{if !e.Active{continue};switch e.Kind{
 case "ship":in:=input.P1;if e.Owner=="p2"{in=input.P2};e.Ship=flightWith(e.Ship,w.Mode,e.Class,in.Controls,func(s *Ship){if s.Thrusting&&w.Tick%2==0{w.Rng.next();w.Rng.next();w.Particles=append(w.Particles,1)};w.fire(e,s,in,&shots)});if e.Invul>0{e.Invul-=dt}
 case "projectile","asteroid":e.X+=e.VX*dt;e.Y+=e.VY*dt;wrap(&e.Ship);if e.Kind=="projectile"{e.Life-=dt;growth:=math.Max(0,e.Growth*(e.InitialLife-e.Life));e.Radius=e.InitialRadius*(1+growth);if e.Life<=0{e.Active=false}}
 default:panic("entity outside admitted subset")
 }}
 w.Entities=append(w.Entities,shots...)
 alive:=0;for i,id:=range []string{"p1","p2"}{if w.Lives[id]>0{alive++;found:=false;for _,e:=range w.Entities{if e.Active&&e.Kind=="ship"&&e.Owner==id{found=true}};if !found{x:=100.0;class:=w.Class;if i==1{x=540;class="standard"};w.Entities=append(w.Entities,shipAt(x,210,-math.Pi/2,id,class,3))}}}
 if alive<=1{if w.Countdown==nil{t:=3.0;w.Countdown=&t};*w.Countdown-=dt;if *w.Countdown<=0{w.GameOver=true}}else{w.Countdown=nil}
 out:=w.Entities[:0];for _,e:=range w.Entities{if e.Active{out=append(out,e)}};w.Entities=out
}
func (w *World)collisions(){active:=[]*E{};for _,e:=range w.Entities{if e.Active{active=append(active,e)}}
 for i,a:=range active{if !a.Active{continue};for _,b:=range active[i+1:]{if !a.Active{break};if !b.Active{continue}
 if a.Kind=="projectile"&&b.Kind=="projectile"||a.Kind=="projectile"&&b.Kind=="ship"&&a.Owner==b.Owner||b.Kind=="projectile"&&a.Kind=="ship"&&b.Owner==a.Owner{continue}
 dx,dy:=a.X-b.X,a.Y-b.Y;r:=a.Radius+b.Radius;if dx*dx+dy*dy>=r*r{continue}
 if a.Kind=="asteroid"||b.Kind=="asteroid"{panic("sentinel contact outside admitted subset")}
 if a.Kind=="ship"&&(a.Invul>0||a.Shield)||b.Kind=="ship"&&(b.Invul>0||b.Shield){continue}
 destroyed:=a.Kind=="ship"||b.Kind=="ship";dramatic:=a.Kind=="ship"&&w.Lives[a.Owner]<=1||b.Kind=="ship"&&w.Lives[b.Owner]<=1
 count:=15;if destroyed{count=40};if dramatic{count=100}
 for i:=0;i<count;i++{w.Rng.next();w.Rng.next();w.Rng.next();v:=w.Rng.next();life:=.5+v;if dramatic{life=1+v*2};w.Rng.next();w.Particles=append(w.Particles,life)}
 a.Active,b.Active=false,false
 for _,e:=range []*E{a,b}{if e.Kind=="ship"{w.Lives[e.Owner]=max(0,w.Lives[e.Owner]-1)}}
 killer:="";if a.Kind=="projectile"{killer=a.Owner};if b.Kind=="projectile"{killer=b.Owner};if killer!=""&&destroyed{w.Score[killer]+=500}
 }}
}
func fnv(h uint32,v int64)uint32{signed:=int32(h^uint32(v));n:=math.Mod(float64(signed)*16777619,4294967296);if n<0{n+=4294967296};return uint32(n)}
func quant(v float64)int64{if math.Abs(v)<=1e-6{v=0};return int64(math.Floor(v*1000+.5))}
func (w *World)checksum()string{h:=uint32(0x811c9dc5);h=fnv(h,int64(w.Tick));count:=0;for _,e:=range w.Entities{if e.Active{count++}};h=fnv(h,int64(count));for _,e:=range w.Entities{if !e.Active{continue};for _,v:=range []int64{int64(e.Kind[0]),quant(e.X),quant(e.Y),quant(e.VX),quant(e.VY),quant(e.Rotation),int64(math.Floor(e.Radius+.5))}{h=fnv(h,v)}};ids:=[]string{};for id:=range w.Score{ids=append(ids,id)};sort.Strings(ids);for _,id:=range ids{h=fnv(h,int64(w.Score[id]));h=fnv(h,int64(w.Lives[id]))};h=fnv(h,1);h=fnv(h,int64(w.Rng.raw));return fmt.Sprintf("tick=%d hash=%08x",w.Tick,h)}
type Obs struct{Tick int `json:"tick"`;Checksum string `json:"checksum"`;RNG uint64 `json:"rng"`;Score,Lives map[string]int;Particles int `json:"particles"`;GameOver bool `json:"gameOver"`;Countdown *float64 `json:"countdown"`;Entities []map[string]any `json:"entities"`}
func cloneMap(m map[string]int)map[string]int{n:=map[string]int{};for k,v:=range m{n[k]=v};return n}
func (w *World)observe()Obs{es:=[]map[string]any{};for _,e:=range w.Entities{if !e.Active{continue};x:=map[string]any{"kind":e.Kind,"owner":e.Owner,"x":e.X,"y":e.Y,"vx":e.VX,"vy":e.VY,"rotation":e.Rotation,"radius":e.Radius};if e.Kind=="ship"{x["class"]=e.Class;x["energy"]=e.Energy;x["angularVelocity"]=e.Angular;x["shield"]=e.Shield;x["thrusting"]=e.Thrusting;x["steeringDirection"]=e.Steer;x["primary"]=e.Primary;x["secondary"]=e.Secondary;x["invul"]=e.Invul}else if e.Kind=="projectile"{x["life"]=e.Life;x["color"]=e.Color};es=append(es,x)}
 var cd *float64;if w.Countdown!=nil{v:=*w.Countdown;cd=&v};return Obs{w.Tick,w.checksum(),w.Rng.raw,cloneMap(w.Score),cloneMap(w.Lives),len(w.Particles),w.GameOver,cd,es}}
type Trace struct{Mode,Class string;Seed int;States []Obs}
func main(){raw,e:=io.ReadAll(io.LimitReader(os.Stdin,5000001));if e!=nil||len(raw)>5000000{panic("input budget")};var cases []DuelCase;if e=json.Unmarshal(raw,&cases);e!=nil{panic(e)};if len(cases)<1||len(cases)>24{panic("case budget")};out:=[]Trace{};for _,c:=range cases{w:=create(c);tr:=Trace{Mode:c.Mode,Class:c.Class,Seed:c.Seed,States:[]Obs{}};if len(c.Inputs)>720{panic("tick budget")};for _,in:=range c.Inputs{w.physics(in);w.collisions();tr.States=append(tr.States,w.observe());if w.GameOver{break}};out=append(out,tr)};b,e:=json.Marshal(out);if e!=nil{panic(e)};fmt.Println(string(b))}
