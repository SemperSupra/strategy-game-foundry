package main
import("encoding/json";"fmt";"bytes")
type Op struct{Command;Reopen bool `json:"reopen,omitempty"`}
type Trial struct{Engine string `json:"engine"`;Seed uint32 `json:"seed"`;Ops []Op `json:"ops"`}
type Event struct{Code string `json:"code"`;Observation Observation `json:"observation"`}
type Result struct{Events []Event `json:"events"`;Save Save `json:"save"`;NegativeImports int `json:"negativeImports"`}
func run(c Trial)Result{m:=newMachine(c.Engine,c.Seed);events:=[]Event{};for _,o:=range c.Ops{code:="REOPENED";if o.Reopen{raw,_:=json.Marshal(m.save());old:=m.observe();next,e:=restore(raw,m.Engine);if e!=nil{panic(e)};a,_:=json.Marshal(old);b,_:=json.Marshal(next.observe());if !bytes.Equal(a,b){panic("reopen drift")};m=next}else{code=m.apply(o.Command)};events=append(events,Event{code,m.observe()})}
 raw,_:=json.Marshal(m.save());other:="motif";if c.Engine=="motif"{other="emblem"};if _,e:=restore(raw,other);e==nil{panic("cross engine restore")}
 var bad Save;json.Unmarshal(raw,&bad);bad.Commands=append(bad.Commands,Command{Expected:999,Op:"mutate"});broken,_:=json.Marshal(bad);if _,e:=restore(broken,c.Engine);e==nil{panic("invalid replay accepted")}
 return Result{events,m.save(),2}}
func main(){raw:=readInput();if len(raw)>500000{panic("input budget")};var cs []Trial;if e:=json.Unmarshal([]byte(raw),&cs);e!=nil{panic(e)};if len(cs)<1||len(cs)>16{panic("case budget")};out:=[]Result{};for _,c:=range cs{if len(c.Ops)>128{panic("operation budget")};out=append(out,run(c))};b,e:=json.Marshal(out);if e!=nil{panic(e)};fmt.Println(string(b))}
