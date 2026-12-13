// Native view over the exact accepted R12 session core. No separate application state.
package main
import("encoding/json";"fmt";"os";"path/filepath";"image";"image/png";"crypto/sha256";"io";rl "github.com/gen2brain/raylib-go/raylib")
func must(e error){if e!=nil{panic(e)}}
func readSave(path,engine string)(*Machine,error){f,e:=os.Open(path);if e!=nil{return nil,e};defer f.Close();b,e:=io.ReadAll(io.LimitReader(f,65537));if e!=nil{return nil,e};return restore(b,engine)}
func store(path string,m *Machine)error{b,e:=json.Marshal(m.save());if e!=nil{return e};f,e:=os.CreateTemp(filepath.Dir(path),".gallery-*");if e!=nil{return e};defer os.Remove(f.Name());if _,e=f.Write(b);e!=nil{f.Close();return e};if e=f.Sync();e!=nil{f.Close();return e};if e=f.Close();e!=nil{return e};return os.Rename(f.Name(),path)}
func number(x int)*int{return &x}
func cli(args []string)int{if len(args)!=3{return 2};engine,path:=args[1],args[2];if engine!="emblem"&&engine!="motif"{return 2};m,e:=readSave(path,engine);if e!=nil{fmt.Fprintln(os.Stderr,e);return 2};b,e:=json.Marshal(m.observe());must(e);fmt.Println(string(b));return 0}
func main(){args:=os.Args[1:];if len(args)==1&&args[0]=="--help"{fmt.Println("gallery-desktop ENGINE DATA_DIR | --inspect ENGINE SAVE_FILE\nENGINE emblem or motif. N/P select, K pick, X skip, E edit gene, M mutate, G advance, U undo, S save, L load, F12 capture. Escape exit. Saves replay-only; no network.");return}
 if len(args)>0&&args[0]=="--inspect"{os.Exit(cli(args))}
 if len(args)!=2||(args[0]!="emblem"&&args[0]!="motif"){fmt.Fprintln(os.Stderr,"invalid arguments; see --help");os.Exit(2)}
 engine,dir:=args[0],args[1];must(os.MkdirAll(dir,0700));path:=filepath.Join(dir,"session.json");m:=newMachine(engine,42)
 if restored,e:=readSave(path,engine);e==nil{m=restored}else if !os.IsNotExist(e){fmt.Fprintln(os.Stderr,"startup save refused:",e);os.Exit(2)}
 journal,e:=os.Create(filepath.Join(dir,"journal.jsonl"));must(e);defer journal.Close()
 rl.InitWindow(640,450,"Native Evolution Gallery");defer rl.CloseWindow();rl.SetTargetFPS(60)
 var tex rl.Texture2D;var digest string;var seq int;status:="Ready"
 refresh:=func(){if tex.ID!=0{rl.UnloadTexture(tex)};b:=m.pixels();digest=fmt.Sprintf("%x",sha256.Sum256(b));im:=&image.RGBA{Pix:b,Stride:384*4,Rect:image.Rect(0,0,384,216)};f,e:=os.Create(filepath.Join(dir,"render.png"));must(e);must(png.Encode(f,im));must(f.Close());tex=rl.LoadTexture(filepath.Join(dir,"render.png"));if tex.ID==0{panic("texture")}}
 report:=func(event,code string,c *Command){o:=m.observe();if o.SelectedHash!=digest{panic("texture/session drift")};b,e:=json.Marshal(map[string]any{"event":event,"code":code,"command":c,"observation":o,"save":m.save(),"sequence":seq});must(e);fmt.Fprintln(journal,string(b));must(journal.Sync())}
 dispatch:=func(op string,i,v *int){c:=Command{Expected:m.Revision,Op:op,Index:i,Value:v};code:=m.apply(c);if code=="ACCEPTED"{refresh()};status=op+" "+code;report(op,code,&c)}
 refresh();report("ready","READY",nil)
 for !rl.WindowShouldClose(){
  if rl.IsKeyPressed(rl.KeyN){dispatch("select",number((m.State.Selected+1)%len(m.State.Population)),nil)}
  if rl.IsKeyPressed(rl.KeyP){dispatch("select",number((m.State.Selected+len(m.State.Population)-1)%len(m.State.Population)),nil)}
  if rl.IsKeyPressed(rl.KeyK){dispatch("pick",nil,nil)}
  if rl.IsKeyPressed(rl.KeyX){dispatch("skip",nil,nil)}
  if rl.IsKeyPressed(rl.KeyE){v:=(int(m.State.Population[m.State.Selected].Genome[4])+1024)%65536;dispatch("edit",number(4),number(v))}
  if rl.IsKeyPressed(rl.KeyM){dispatch("mutate",nil,nil)}
  if rl.IsKeyPressed(rl.KeyG){dispatch("advance",nil,nil)}
  if rl.IsKeyPressed(rl.KeyU){dispatch("undo",nil,nil)}
  if rl.IsKeyPressed(rl.KeyS){if e:=store(path,m);e!=nil{status="Save refused";report("save","REFUSED",nil)}else{status="Saved";report("save","ACCEPTED",nil)}}
  if rl.IsKeyPressed(rl.KeyL){if q,e:=readSave(path,engine);e==nil{m=q;refresh();status="Restored";report("load","ACCEPTED",nil)}else{status="Load refused";report("load","REFUSED",nil)}}
  rl.BeginDrawing();rl.ClearBackground(rl.NewColor(16,24,32,255));rl.DrawText("Evolution gallery | "+engine,16,12,24,rl.RayWhite);rl.DrawText(fmt.Sprintf("Generation %d | Candidate %d / %d | Revision %d",m.State.Generation,m.State.Selected+1,len(m.State.Population),m.Revision),16,44,16,rl.RayWhite)
  rl.DrawTexture(tex,16,80,rl.White)
  for i,q:=range m.State.Population{col:=rl.Gray;if i==m.State.Selected{col=rl.SkyBlue};rl.DrawText(fmt.Sprintf("%d: %s",i+1,q.Status),420,int32(80+i*28),14,col)}
  rl.DrawText("N/P select | K pick | X skip | E edit | M mutate | G evolve",16,320,14,rl.RayWhite)
  rl.DrawText("U undo | S save | L restore | F12 capture | Esc exit",16,348,14,rl.RayWhite);rl.DrawText(status,16,385,18,rl.RayWhite);rl.EndDrawing()
  if rl.IsKeyPressed(rl.KeyF12){seq++;name:=fmt.Sprintf("capture-%d.png",seq);rl.TakeScreenshot(name);report("capture","ACCEPTED",nil)}
 }
 rl.UnloadTexture(tex);report("exit","EXIT",nil)
}
