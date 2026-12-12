// Original synthetic authority fixture; not a new product editor or canonical graph.
package main
import("encoding/json";"fmt";"os";"crypto/sha256";"bytes";"io")
type Source struct{Revision int `json:"revision"`;Labels []int `json:"labels"`}
type Command struct{Expected int `json:"expected"`;Index int `json:"index"`;Value int `json:"value"`}
type Input struct{Source Source `json:"source"`;Commands []Command `json:"commands"`}
type Event struct{Code string `json:"code"`;Revision int `json:"revision"`}
type Result struct{Source Source `json:"source"`;Events []Event `json:"events"`;SHA256 string `json:"sha256"`}
func digest(s Source)string{b,_:=json.Marshal(s);return fmt.Sprintf("%x",sha256.Sum256(b))}
func run(in Input)Result{
 s:=Source{Revision:in.Source.Revision,Labels:append([]int(nil),in.Source.Labels...)}
 events:=make([]Event,0,len(in.Commands))
 for _,c:=range in.Commands{code:="ACCEPTED";switch{case c.Expected!=s.Revision:code="STALE";case c.Index<0||c.Index>=len(s.Labels)||c.Value<0||c.Value>3:code="BOUNDS";default:s.Labels[c.Index]=c.Value;s.Revision++};events=append(events,Event{code,s.Revision})}
 return Result{s,events,digest(s)}
}
func main(){if len(os.Args)!=2{panic("one JSON argument")};var in Input;d:=json.NewDecoder(bytes.NewReader([]byte(os.Args[1])));d.DisallowUnknownFields();if e:=d.Decode(&in);e!=nil{panic(e)};if e:=d.Decode(new(any));e!=io.EOF{panic("trailing data")};if len(in.Source.Labels)<1||len(in.Source.Labels)>20000||in.Source.Revision<0||len(in.Commands)>4096{panic("budget")};for _,v:=range in.Source.Labels{if v<0||v>3{panic("label")}};b,e:=json.Marshal(run(in));if e!=nil{panic(e)};fmt.Println(string(b))}
