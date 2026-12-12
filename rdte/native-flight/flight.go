// Experimental bounded flight-control port of the published ISC OSD physics.
// R8 inertial step is extracted from the already-qualified exact source; no duplicate implementation.
// No weapons, collisions, NPCs, boosters, hazards, network, or match lifecycle.
package main
import("math";"encoding/json";"fmt";"os";"io")
const dt=1.0/60
type Ship struct{
 X float64 `json:"x"`;Y float64 `json:"y"`;VX float64 `json:"vx"`;VY float64 `json:"vy"`;Rotation float64 `json:"rotation"`;Angular float64 `json:"angularVelocity"`;Energy float64 `json:"energy"`;Shield bool `json:"shield"`;Thrusting bool `json:"thrusting"`;Steer int `json:"steeringDirection"`
}
type Stats struct{Accel,Speed,Max,Recharge,Thrust,Steer,Shield float64}
var configs=map[string]Stats{"standard":{200,math.Pi*1.5,100,30,20,40,60},"interceptor":{450,math.Pi*2.5,60,45,60,60,90},"dreadnought":{120,math.Pi,200,15,15,20,30}}
type Controls struct{Thrust,Left,Right,Shield bool;TargetRotation *float64 `json:"targetRotation,omitempty"`}
type Scenario struct{Mode,Class string;Seed int;Controls []Controls}
type Replay struct{Mode string `json:"mode"`;Class string `json:"class"`;Seed int `json:"seed"`;States []Ship `json:"states"`}
func startShip(class string)Ship{c,ok:=configs[class];if !ok{panic("class")};return Ship{X:320,Y:210,Rotation:-math.Pi/2,Energy:c.Max}}
func direction(in Controls)int{if in.Left==in.Right{return 0};if in.Left{return -1};return 1}
func signed(x float64)int{if x>0{return 1};if x<0{return -1};return 0}
func flight(s Ship,mode,class string,in Controls)Ship{
 c,ok:=configs[class];if !ok{panic("class")};s.Steer=0
 if !s.Shield{rate:=c.Recharge;if s.Thrusting{rate*=.5};s.Energy=math.Min(c.Max,s.Energy+rate*dt)}
 if mode=="inertial"{dir:=direction(in);if in.TargetRotation!=nil{dir=0;if finite(*in.TargetRotation){d:=*in.TargetRotation-s.Rotation;shortest:=math.Atan2(math.Sin(d),math.Cos(d));desired:=math.Max(-c.Speed,math.Min(c.Speed,shortest/dt));err:=desired-s.Angular;if err>1e-10{dir=1}else if err < -1e-10{dir=-1}}}
  out:=step(Turn{State:State{s.Rotation,s.Angular,s.Energy},Direction:dir,DT:dt,Config:Config{c.Speed*4,c.Speed,c.Steer}});if !out.OK{panic(out.Reason)};s.Rotation,s.Angular,s.Energy,s.Steer=out.State.Rotation,out.State.Velocity,out.State.Energy,*out.Steer
 }else if mode=="arcade"{budget:=c.Speed*dt;req:=float64(direction(in))*budget;if in.TargetRotation!=nil{req=0;if finite(*in.TargetRotation){d:=*in.TargetRotation-s.Rotation;req=math.Max(-budget,math.Min(budget,math.Atan2(math.Sin(d),math.Cos(d))))}}
  if req!=0{full:=math.Abs(req)/c.Speed*c.Steer;available:=math.Max(0,s.Energy);if full>0&&finite(full)&&available>0{spent:=math.Min(full,available);applied:=req*(spent/full);s.Rotation+=applied;s.Energy=available-spent;s.Steer=signed(applied)}}
 }else{panic("mode")}
 s.Shield=in.Shield&&s.Energy>5;if s.Shield{s.Energy=math.Max(0,s.Energy-c.Shield*dt)}
 cost:=c.Thrust*dt;energy:=math.Max(0,s.Energy);frac:=0.0;if in.Thrust&&!s.Shield&&finite(cost)&&cost>0{frac=math.Min(1,energy/cost)};s.Thrusting=frac>0
 if s.Thrusting{s.VX+=math.Cos(s.Rotation)*c.Accel*dt*frac;s.VY+=math.Sin(s.Rotation)*c.Accel*dt*frac;s.Energy=math.Max(0,energy-cost*frac)}
 s.VX*=.99;s.VY*=.99;s.X+=s.VX*dt;s.Y+=s.VY*dt
 if s.X<0{s.X+=640}else if s.X>640{s.X-=640};if s.Y<0{s.Y+=420}else if s.Y>420{s.Y-=420}
 return s
}
func runCLI(){raw,e:=io.ReadAll(io.LimitReader(os.Stdin,2000001));if e!=nil||len(raw)>2000000{panic("input budget")};var cases []Scenario;if e=json.Unmarshal(raw,&cases);e!=nil{panic(e)};if len(cases)>24{panic("case budget")}
 out:=make([]Replay,0,len(cases));for _,c:=range cases{if len(c.Controls)>720{panic("tick budget")};s:=startShip(c.Class);states:=make([]Ship,0,len(c.Controls));for _,in:=range c.Controls{s=flight(s,c.Mode,c.Class,in);states=append(states,s)};out=append(out,Replay{c.Mode,c.Class,c.Seed,states})};b,e:=json.Marshal(out);if e!=nil{panic(e)};fmt.Println(string(b))}
