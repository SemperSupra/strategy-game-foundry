// Explicit no-asteroid/wave local arena projection of the accepted R12 core.
package main
import("encoding/json";"fmt";"os";"io";"bytes")
type Recording struct{Mode,Class string;Seed,Lives int;Inputs []Pair;States []Obs}
func arena(mode string)*World{w:=create(DuelCase{Mode:mode,Class:"standard",Seed:99,Lives:1});w.Entities=w.Entities[:2];return w}
func advanceArena(w *World,in Pair){if w.GameOver{return};w.physics(in);w.collisions()}
func fresh(mode string)Recording{return Recording{Mode:mode,Class:"standard",Seed:99,Lives:1,Inputs:[]Pair{},States:[]Obs{}}}
func record(w *World,r *Recording,in Pair){advanceArena(w,in);r.Inputs=append(r.Inputs,in);r.States=append(r.States,w.observe())}
func verify(path string)error{f,e:=os.Open(path);if e!=nil{return e};defer f.Close();b,e:=io.ReadAll(io.LimitReader(f,10000001));if e!=nil{return e};if len(b)>10000000{return fmt.Errorf("record budget")};var rs []Recording;if e=json.Unmarshal(b,&rs);e!=nil{return e};if len(rs)<1||len(rs)>12{return fmt.Errorf("match budget")};ticks:=0
for _,r:=range rs{if (r.Mode!="arcade"&&r.Mode!="inertial")||r.Class!="standard"||r.Seed!=99||r.Lives!=1||len(r.Inputs)!=len(r.States)||len(r.Inputs)>720{return fmt.Errorf("invalid match envelope")};w:=arena(r.Mode);for i,in:=range r.Inputs{if w.GameOver{return fmt.Errorf("input after end")};advanceArena(w,in);x,_:=json.Marshal(w.observe());y,_:=json.Marshal(r.States[i]);if !bytes.Equal(x,y){return fmt.Errorf("replay mismatch %s tick %d",r.Mode,i+1)};ticks++}}
fmt.Printf("{\"replay\":\"PASS\",\"recordings\":%d,\"ticks\":%d}\n",len(rs),ticks);return nil}
