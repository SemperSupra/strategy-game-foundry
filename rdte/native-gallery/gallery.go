// Candidate native gallery; the exact qualified renderer is extracted at build time.
package main
import("encoding/json";"fmt";"os";"path/filepath";"image";"image/png";"crypto/sha256";rl "github.com/gen2brain/raylib-go/raylib")
type Session struct{Version int `json:"version"`;Selected int `json:"selected"`;Revision int `json:"revision"`;Cases []Case `json:"cases"`}
func clone(s Session)Session{b,_:=json.Marshal(s);var out Session;if e:=json.Unmarshal(b,&out);e!=nil{panic(e)};return out}
func initial()Session{g:=[]uint16{5000,5000,18000,5000,40000,36000,14000,12345,54321,24000,30000,38000};t,m:=I(0),I(0);cs:=[]Case{};for i,id:=range []string{"eagle","crown","anchor","compass"}{cs=append(cs,Case{ID:fmt.Sprintf("candidate-%d",i),Genome:append([]uint16(nil),g...),Config:Config{SymbolID:id,TechniqueID:&t,MaterialID:&m},Render:Intent{Kind:"thumb",Width:384,Height:216,LOD:2}})};return Session{1,0,0,cs}}
func validate(s Session)bool{if s.Version!=1||s.Selected<0||s.Selected>=len(s.Cases)||len(s.Cases)<1||len(s.Cases)>12||s.Revision<0||s.Revision>10000{return false};ids:=map[string]bool{};for _,c:=range s.Cases{if c.ID==""||ids[c.ID]||len(c.Genome)!=12||c.Render.Width!=384||c.Render.Height!=216||c.Render.LOD!=2{return false};ids[c.ID]=true;found:=false;for _,sym:=range symbols{if c.Config.SymbolID==sym.id{found=true}};if !found{return false}};return true}
func save(path string,s Session)error{b,e:=json.Marshal(s);if e!=nil{return e};tmp,e:=os.CreateTemp(filepath.Dir(path),".gallery-*");if e!=nil{return e};defer os.Remove(tmp.Name());if _,e=tmp.Write(b);e!=nil{tmp.Close();return e};if e=tmp.Sync();e!=nil{tmp.Close();return e};if e=tmp.Close();e!=nil{return e};return os.Rename(tmp.Name(),path)}
func load(path string)(Session,error){var s Session;st,e:=os.Stat(path);if e!=nil{return s,e};if st.Size()>65536{return s,fmt.Errorf("save budget")};b,e:=os.ReadFile(path);if e!=nil{return s,e};if e=json.Unmarshal(b,&s);e!=nil||!validate(s){return Session{},fmt.Errorf("invalid session")};return s,nil}
// Exact emblem engine mutation treatment: its RNG is the qualified published xorshift implementation.
func mutateSelected(c Case,r *RNG)Case{g:=append([]uint16(nil),c.Genome...);for i,v:=range g{if r.f()<.35{if i==0||i==1||i==6||i==7||i==8{g[i]=uint16(r.f()*65536)}else{delta:=I(r.f()*24577)-12288;g[i]=uint16(clamp(I(v)+delta,0,65535))}}};c.Genome=g;return c}
func main(){if len(os.Args)==2&&os.Args[1]=="--help"{fmt.Println("gallery DATA_DIRECTORY: N/P select, E edit gene, M mutate selected, U undo, S save, L load, F12 capture, Escape exit. No network.");return};if len(os.Args)!=2{panic("data directory required")};dir:=os.Args[1];if e:=os.MkdirAll(dir,0700);e!=nil{panic(e)};journal,e:=os.Create(filepath.Join(dir,"journal.jsonl"));if e!=nil{panic(e)};defer journal.Close()
 s:=initial();if v,e:=load(filepath.Join(dir,"session.json"));e==nil{s=v};undo:=[]Session{};rng:=newRng(42);var texture rl.Texture2D;var digest string;seq:=0
 report:=func(event string){b,_:=json.Marshal(map[string]any{"event":event,"session":s,"sha256":digest,"sequence":seq});fmt.Fprintln(journal,string(b));journal.Sync()}
 rebuild:=func(){if texture.ID!=0{rl.UnloadTexture(texture)};b:=render(s.Cases[s.Selected]);digest=fmt.Sprintf("%x",sha256.Sum256(b));im:=&image.RGBA{Pix:b,Stride:384*4,Rect:image.Rect(0,0,384,216)};f,e:=os.Create(filepath.Join(dir,"render.png"));if e!=nil{panic(e)};if e=png.Encode(f,im);e!=nil{panic(e)};f.Close();texture=rl.LoadTexture(filepath.Join(dir,"render.png"));if texture.ID==0{panic("texture")}}
 change:=func(event string,fn func()){undo=append(undo,clone(s));fn();s.Revision++;rebuild();report(event)}
 rl.InitWindow(640,420,"Native Emblem Gallery");defer rl.CloseWindow();rl.SetTargetFPS(60);rebuild();report("ready")
 for !rl.WindowShouldClose(){
 if rl.IsKeyPressed(rl.KeyN){change("next",func(){s.Selected=(s.Selected+1)%len(s.Cases)})}
 if rl.IsKeyPressed(rl.KeyP){change("prev",func(){s.Selected=(s.Selected+len(s.Cases)-1)%len(s.Cases)})}
 if rl.IsKeyPressed(rl.KeyE){change("edit",func(){s.Cases[s.Selected].Genome[4]+=1024})}
 if rl.IsKeyPressed(rl.KeyM){change("mutate",func(){s.Cases[s.Selected]=mutateSelected(s.Cases[s.Selected],rng)})}
 if rl.IsKeyPressed(rl.KeyU)&&len(undo)>0{s=undo[len(undo)-1];undo=undo[:len(undo)-1];rebuild();report("undo")}
 if rl.IsKeyPressed(rl.KeyS){if e:=save(filepath.Join(dir,"session.json"),s);e!=nil{report("save-refused")}else{report("saved")}}
 if rl.IsKeyPressed(rl.KeyL){if n,e:=load(filepath.Join(dir,"session.json"));e==nil{s=n;undo=nil;rebuild();report("restored")}else{report("load-refused")}}
 rl.BeginDrawing();rl.ClearBackground(rl.NewColor(16,24,32,255));rl.DrawText("Native emblem gallery",16,12,24,rl.RayWhite);rl.DrawText(fmt.Sprintf("Candidate %d / %d | Revision %d",s.Selected+1,len(s.Cases),s.Revision),16,44,16,rl.RayWhite);rl.DrawTexture(texture,16,80,rl.White);rl.DrawText("N/P select | E edit | M mutate | U undo | S save | L restore",16,320,14,rl.RayWhite);rl.DrawText("F12 capture | Esc exit",16,350,14,rl.RayWhite);rl.EndDrawing()
 if rl.IsKeyPressed(rl.KeyF12){seq++;name:=fmt.Sprintf("capture-%d.png",seq);rl.TakeScreenshot(name);if e:=os.Rename(name,filepath.Join(dir,name));e!=nil{panic(e)};report("capture")}
 };rl.UnloadTexture(texture);report("exit")
}
