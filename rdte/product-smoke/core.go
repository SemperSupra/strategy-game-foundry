// Experimental native/browser compiled ports of bounded public reference functions.
// EvoForge MIT and Open Space Duel ISC notices retained in THIRD_PARTY.md.
// Not a replacement product authority, full simulation or new ruleset.
package main
import("encoding/json";"fmt";"math";"sort";"strings")
type RNG struct{s uint32}
func newRng(s uint32)*RNG{if s==0{s=0x9e3779b9};return &RNG{s}}
func(r *RNG)u()uint32{x:=r.s;x^=x<<13;x^=x>>17;x^=x<<5;r.s=x;return x}
func(r *RNG)f()float64{return float64(r.u()>>8)/16777216}
func mix(a,b uint32)uint32{x:=a^(b+0x9e3779b9+(a<<6)+(a>>2));x=(x^(x>>16))*0x7feb352d;x=(x^(x>>15))*0x846ca68b;return x^(x>>16)}
func(r *RNG)fork(i int)*RNG{return newRng(mix(r.s,uint32(i)))}
type Candidate struct{ID string `json:"id"`;Genome []uint16 `json:"genomeQ16"`;Status string `json:"status"`;Age int `json:"age"`;MaxAge int `json:"maxAge"`}
type Settings struct{PickN int `json:"pickN"`;Mutation float64 `json:"mutationRate"`;Cross float64 `json:"crossoverRate"`;Blood float64 `json:"newBloodRate"`;Min int `json:"longevityMin"`;Max int `json:"longevityMax"`}
type Evo struct{Seed uint32 `json:"sessionSeed"`;Gen uint32 `json:"generationIndex"`;Candidates []Candidate `json:"candidates"`;Settings Settings `json:"settings"`;Novelty bool `json:"novelty"`}
func clamp(x float64)float64{return math.Max(0,math.Min(1,x))}
func randomGenome(r *RNG,n int)[]uint16{g:=make([]uint16,n);for i:=range g{g[i]=uint16(r.u())};return g}
func mutate(r *RNG,g []uint16,rate float64)[]uint16{a:=append([]uint16(nil),g...);for i,x:=range a{if r.f()<rate{a[i]=uint16(int(x)+int(r.u()&0x3ff)-0x200)}};return a}
func cross(r *RNG,a,b []uint16)[]uint16{n:=min(len(a),len(b));g:=make([]uint16,n);cut:=int(r.f()*float64(n));for i:=range g{if i<cut{g[i]=a[i]}else{g[i]=b[i]}};return g}
func key(g []uint16)string{b,_:=json.Marshal(g);return string(b)}
func evo(in Evo)[]Candidate{
 r:=newRng(mix(in.Seed,in.Gen));n:=len(in.Candidates);length:=64;if n>0{length=len(in.Candidates[0].Genome)}
 alive,picked,normals:=[]Candidate{},[]Candidate{},[]Candidate{};for _,c:=range in.Candidates{if c.Status!="retired"{alive=append(alive,c);if c.Status=="picked"{picked=append(picked,c)};if c.Status=="normal"{normals=append(normals,c)}}}
 cmp:=func(a []Candidate){sort.SliceStable(a,func(i,j int)bool{return a[i].ID<a[j].ID})};cmp(picked)
 pool:=alive;if len(normals)>0{pool=normals};if len(picked)>0{pool=picked};filtered:=[]Candidate{};for _,c:=range pool{if c.Status!="skipped"{filtered=append(filtered,c)}};pool=filtered;cmp(pool)
 next:=make([]Candidate,0,n);for _,c:=range picked{c.Age++;c.Status="normal";if c.Age>=c.MaxAge{c.Status="retired"};next=append(next,c);if len(next)>=n{break}}
 seen:=map[string]bool{};if in.Novelty{for _,c:=range next{seen[key(c.Genome)]=true}}
 s:=in.Settings
 for i:=len(next);i<n;i++{rr:=r.fork(i);immigrant:=rr.f()<clamp(s.Blood);var g []uint16
 if immigrant||len(pool)==0{g=randomGenome(rr,length)}else{a:=pool[int(rr.u()%uint32(len(pool)))];b:=pool[int(rr.u()%uint32(len(pool)))];if rr.f()<clamp(s.Cross){g=cross(rr,a.Genome,b.Genome)}else{g=append([]uint16(nil),a.Genome...)};g=mutate(rr,g,clamp(s.Mutation))}
 if in.Novelty{k:=key(g);for attempt:=0;attempt<8&&seen[k];attempt++{if attempt==7{g=randomGenome(rr,length)}else{g=mutate(rr,g,clamp(s.Mutation))};k=key(g)};seen[k]=true}
 lo:=max(1,s.Min);hi:=max(lo,s.Max);longevity:=lo+int(rr.f()*float64(hi-lo+1))
 next=append(next,Candidate{fmt.Sprintf("g%d-c%d",in.Gen+1,i),g,"normal",0,longevity})
 };return next
}
type State struct{Rotation float64 `json:"rotation"`;Velocity float64 `json:"angularVelocity"`;Energy float64 `json:"energy"`}
type Config struct{Accel float64 `json:"angularAcceleration"`;Speed float64 `json:"maxAngularSpeed"`;Cost float64 `json:"steeringCostPerSecond"`}
type Turn struct{State State `json:"state"`;Direction int `json:"direction"`;DT float64 `json:"dt"`;Config Config `json:"config"`}
type Result struct{OK bool `json:"ok"`;Reason string `json:"reason,omitempty"`;State *State `json:"state,omitempty"`;Steer *int `json:"steeringDirection,omitempty"`;Spent *float64 `json:"energySpent,omitempty"`}
func finite(x float64)bool{return !math.IsNaN(x)&&!math.IsInf(x,0)}
func bad(s string)Result{return Result{OK:false,Reason:s}}
func step(t Turn)Result{s,c:=t.State,t.Config;dir,dt:=t.Direction,t.DT
 if dir < -1||dir>1{return bad("invalid-direction")};if !finite(dt)||dt<0||dt>0.25{return bad("invalid-dt")}
 if !finite(s.Rotation)||!finite(s.Velocity)||!finite(s.Energy)||s.Energy<0{return bad("invalid-state")}
 if !finite(c.Accel)||c.Accel<=0||!finite(c.Speed)||c.Speed<=0||!finite(c.Cost)||c.Cost<=0{return bad("invalid-config")}
 if math.Abs(s.Velocity)>c.Speed{return bad("invalid-state")}
 v,spent,steer:=s.Velocity,0.0,0
 if dt>0&&dir!=0&&s.Energy>0{cost:=c.Cost*dt;fund:=math.Min(1,s.Energy/cost);delta:=float64(dir)*c.Accel*dt*fund;v=math.Max(-c.Speed,math.Min(c.Speed,s.Velocity+delta));applied:=v-s.Velocity;if applied!=0{spent=math.Min(s.Energy,math.Abs(applied)*c.Cost/c.Accel);steer=dir}}
 out:=State{s.Rotation+v*dt,v,math.Max(0,s.Energy-spent)};if !finite(out.Rotation)||!finite(out.Energy)||!finite(v){return bad("non-finite-result")};return Result{OK:true,State:&out,Steer:&steer,Spent:&spent}
}
type Agreement struct{Host string `json:"host"`;Guest string `json:"guest"`}
func agree(a Agreement)map[string]any{valid:=func(s string)bool{return s=="arcade"||s=="inertial"};if !valid(a.Host){return map[string]any{"ok":false,"reason":"invalid-host-mode"}};if !valid(a.Guest){return map[string]any{"ok":false,"reason":"invalid-guest-ack"}};if a.Host!=a.Guest{return map[string]any{"ok":false,"reason":"mode-mismatch"}};return map[string]any{"ok":true,"mode":a.Host}}
type Input struct{Workload string `json:"workload"`;Evo []Evo `json:"evo"`;Turns []Turn `json:"turns"`;Agreements []Agreement `json:"agreements"`;Trace []Turn `json:"trace"`}
func main(){raw:=readInput();if len(raw)>2_000_000{panic("input budget")};var in Input;d:=json.NewDecoder(strings.NewReader(raw));d.DisallowUnknownFields();if err:=d.Decode(&in);err!=nil{panic(err)}
 var result any
 switch in.Workload{case "evo":a:=make([][]Candidate,0,len(in.Evo));for _,c:=range in.Evo{a=append(a,evo(c))};result=map[string]any{"workload":"evo","generations":a}
 case "osd":a:=make([]Result,0,len(in.Turns));for _,t:=range in.Turns{a=append(a,step(t))};b:=make([]map[string]any,0,len(in.Agreements));for _,t:=range in.Agreements{b=append(b,agree(t))};tr:=make([]Result,0,len(in.Trace));var prev *State;for _,t:=range in.Trace{if prev!=nil{t.State=*prev};q:=step(t);if !q.OK{panic("trace refused")};prev=q.State;tr=append(tr,q)};result=map[string]any{"workload":"osd","turns":a,"agreements":b,"trace":tr}
 default:panic("unknown workload")};out,err:=json.Marshal(result);if err!=nil{panic(err)};fmt.Println(string(out))}
