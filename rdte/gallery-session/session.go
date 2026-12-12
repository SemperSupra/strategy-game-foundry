// Versioned experimental gallery authority, shared by native and web projections.
package main
import("encoding/json";"fmt";"bytes";"io";"crypto/sha256";"example.invalid/gallery/emblem";"example.invalid/gallery/motif")
const schema="sgf.gallery.v2"
var settings=Settings{PickN:2,Mutation:.35,Cross:.7,Blood:.15,Min:2,Max:5}
func engineMutate(engine string,r *RNG,g []uint16,rate float64)[]uint16{out:=append([]uint16(nil),g...);changed:=false
 for i,v:=range g{if r.f()<rate{reset:=i==0||i==1||i==6||i==7||i==8;if engine=="motif"{reset=i<3||i==7||i==13||i==14};if reset{out[i]=uint16(r.f()*65536)}else{out[i]=uint16(min(65535,max(0,int(v)+int(r.f()*24577)-12288)))};if out[i]!=v{changed=true}}}
 if engine=="motif"&&rate>0&&!changed{if g[3]<32768{out[3]=g[3]+8192}else{out[3]=g[3]-8192}};return out
}
func engineCross(engine string,r *RNG,a,b []uint16)[]uint16{out:=append([]uint16(nil),a...);if engine=="emblem"{for i:=0;i<12;i+=2{if r.f()<.5{copy(out[i:i+2],b[i:i+2])}}}else{for _,q:=range [][2]int{{0,3},{3,8},{8,10},{10,13},{13,16}}{if r.f()<.5{copy(out[q[0]:q[1]],b[q[0]:q[1]])}}};return out}
type Command struct{Expected int `json:"expected"`;Op string `json:"op"`;Index *int `json:"index,omitempty"`;Value *int `json:"value,omitempty"`}
type Snapshot struct{Generation uint32 `json:"generation"`;Selected int `json:"selected"`;Rng uint32 `json:"rng"`;Population []Candidate `json:"population"`}
type Save struct{Schema string `json:"schema"`;Engine string `json:"engine"`;Seed uint32 `json:"seed"`;Commands []Command `json:"commands"`}
type Machine struct{Engine string;Seed uint32;Revision int;State Snapshot;undo []Snapshot;history []Command}
func clone(s Snapshot)Snapshot{p:=make([]Candidate,len(s.Population));for i,c:=range s.Population{p[i]=c;p[i].Genome=append([]uint16(nil),c.Genome...)};s.Population=p;return s}
func newMachine(engine string,seed uint32)*Machine{n:=12;if engine=="motif"{n=16}else if engine!="emblem"{panic("unknown engine")};r:=newRng(seed);p:=[]Candidate{};for i:=0;i<6;i++{p=append(p,Candidate{ID:fmt.Sprintf("g0-c%d",i),Genome:randomGenome(r,n),Status:"normal",Age:0,MaxAge:3})};return &Machine{Engine:engine,Seed:seed,State:Snapshot{0,0,r.s,p},history:[]Command{}}}
func (m *Machine)apply(c Command)string{if c.Expected!=m.Revision{return "STALE"};if len(m.history)>=256{return "BUDGET"}
 if c.Op=="undo"{if c.Index!=nil||c.Value!=nil||len(m.undo)==0{return "REFUSED"};m.State=m.undo[len(m.undo)-1];m.undo=m.undo[:len(m.undo)-1];m.Revision++;m.history=append(m.history,c);return "ACCEPTED"}
 s:=clone(m.State);selected:=&s.Population[s.Selected];if c.Op!="edit"&&c.Op!="select"&&(c.Index!=nil||c.Value!=nil){return "REFUSED"}
 switch c.Op{
 case "select":if c.Index==nil||c.Value!=nil||*c.Index<0||*c.Index>=len(s.Population){return "REFUSED"};s.Selected=*c.Index
 case "pick","skip":if selected.Status=="retired"{return "REFUSED"};if c.Op=="pick"{selected.Status="picked"}else{selected.Status="skipped"}
 case "edit":if selected.Status=="retired"||c.Index==nil||c.Value==nil||*c.Index<0||*c.Index>=len(selected.Genome)||*c.Value<0||*c.Value>65535{return "REFUSED"};selected.Genome[*c.Index]=uint16(*c.Value)
 case "mutate":if selected.Status=="retired"{return "REFUSED"};r:=newRng(s.Rng);selected.Genome=engineMutate(m.Engine,r,selected.Genome,settings.Mutation);s.Rng=r.s
 case "advance":s.Population=evo(Evo{Seed:m.Seed,Gen:s.Generation,Candidates:s.Population,Settings:settings,Novelty:true},m.Engine);s.Generation++;s.Selected=0
 default:return "REFUSED"
 }
 m.undo=append(m.undo,clone(m.State));m.State=s;m.Revision++;m.history=append(m.history,c);return "ACCEPTED"
}
func (m *Machine)save()Save{return Save{schema,m.Engine,m.Seed,append([]Command{},m.history...)}}
func restore(raw []byte,expected string)(m *Machine,err error){
 defer func(){if r:=recover();r!=nil{m=nil;err=fmt.Errorf("invalid replay")}}()
 if len(raw)>65536{return nil,fmt.Errorf("save budget")};var s Save;d:=json.NewDecoder(bytes.NewReader(raw));d.DisallowUnknownFields();if e:=d.Decode(&s);e!=nil{return nil,e};if d.Decode(new(any))!=io.EOF||s.Schema!=schema||s.Engine!=expected||len(s.Commands)>256||s.Commands==nil{return nil,fmt.Errorf("incompatible save")}
 m=newMachine(s.Engine,s.Seed);for _,c:=range s.Commands{if m.apply(c)!="ACCEPTED"{return nil,fmt.Errorf("refused replay")}};return m,nil
}
func (m *Machine)pixels()[]byte{g:=m.State.Population[m.State.Selected].Genome;if m.Engine=="emblem"{return emblem.Pixels(g,json.RawMessage(`{"symbolId":"eagle"}`),384,216,2)};return motif.Pixels(g,json.RawMessage(`{"motifId":"rosette"}`),384,216,2)}
type Observation struct{Engine string `json:"engine"`;Seed uint32 `json:"seed"`;Revision int `json:"revision"`;State Snapshot `json:"state"`;SelectedHash string `json:"selectedHash"`;UndoDepth int `json:"undoDepth"`}
func (m *Machine)observe()Observation{return Observation{m.Engine,m.Seed,m.Revision,clone(m.State),fmt.Sprintf("%x",sha256.Sum256(m.pixels())),len(m.undo)}}
