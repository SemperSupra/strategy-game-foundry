package main
import("fmt";"os";"encoding/json";"math";"time";"path/filepath";rl "github.com/gen2brain/raylib-go/raylib")
func must(e error){if e!=nil{panic(e)}}
func main(){args:=os.Args[1:];if len(args)==1&&args[0]=="--help"{fmt.Println("duel-desktop DATA_DIR | --verify RECORDING_FILE\nBounded two-player local arena, no asteroids or waves. P1 W/A/D, Shift shield, Space fire, Q secondary. P2 arrows, Right Shift shield, Enter fire, slash secondary. P pause, R restart, M switch mode (new match), F12 capture. Escape exit. No network.");return}
 if len(args)==2&&args[0]=="--verify"{if e:=verify(args[1]);e!=nil{fmt.Fprintln(os.Stderr,e);os.Exit(2)};return}
 if len(args)!=1{os.Exit(2)};dir:=args[0];must(os.MkdirAll(dir,0700));f,e:=os.Create(filepath.Join(dir,"journal.jsonl"));must(e);defer f.Close()
 mode:="arcade";w:=arena(mode);r:=fresh(mode);all:=[]Recording{};paused:=false;seq,frame,dropped:=0,0,0;acc:=0.0;last:=time.Now()
 report:=func(event string){b,e:=json.Marshal(map[string]any{"event":event,"mode":mode,"paused":paused,"state":w.observe(),"sequence":seq,"droppedFrames":dropped});must(e);fmt.Fprintln(f,string(b));must(f.Sync())}
 finish:=func(){if len(r.Inputs)>0{all=append(all,r)}}
 reset:=func(){finish();w=arena(mode);r=fresh(mode);paused=false;acc=0;last=time.Now()}
 rl.InitWindow(640,490,"Native Local Duel");defer rl.CloseWindow();rl.SetTargetFPS(60);last=time.Now();report("ready")
 for !rl.WindowShouldClose(){
  now:=time.Now();elapsed:=now.Sub(last).Seconds();last=now;if elapsed>.25{elapsed=.25;dropped++}
  if rl.IsKeyPressed(rl.KeyP){paused=!paused;acc=0;report("pause")}
  if rl.IsKeyPressed(rl.KeyR){reset();report("restart")}
  if rl.IsKeyPressed(rl.KeyM){if mode=="arcade"{mode="inertial"}else{mode="arcade"};reset();report("mode")}
  in:=Pair{P1:Input{Controls:Controls{Thrust:rl.IsKeyDown(rl.KeyW),Left:rl.IsKeyDown(rl.KeyA),Right:rl.IsKeyDown(rl.KeyD),Shield:rl.IsKeyDown(rl.KeyLeftShift)},Fire:rl.IsKeyDown(rl.KeySpace),FireSecondary:rl.IsKeyDown(rl.KeyQ)},P2:Input{Controls:Controls{Thrust:rl.IsKeyDown(rl.KeyUp),Left:rl.IsKeyDown(rl.KeyLeft),Right:rl.IsKeyDown(rl.KeyRight),Shield:rl.IsKeyDown(rl.KeyRightShift)},Fire:rl.IsKeyDown(rl.KeyEnter),FireSecondary:rl.IsKeyDown(rl.KeySlash)}}
  if !paused&&!w.GameOver&&len(r.Inputs)<720{acc+=elapsed;steps:=0;for acc>=dt&&steps<8&&!w.GameOver&&len(r.Inputs)<720{record(w,&r,in);acc-=dt;steps++};if acc>=dt&&!w.GameOver&&len(r.Inputs)<720{dropped++;acc=math.Mod(acc,dt)}}else{acc=0}
  if frame%15==0{report("tick")}
  rl.BeginDrawing();rl.ClearBackground(rl.NewColor(4,8,12,255));rl.DrawText("Local duel | "+mode,10,6,20,rl.RayWhite);rl.DrawText(fmt.Sprintf("P1 %d / %d lives  |  P2 %d / %d lives  |  Tick %d",w.Score["p1"],w.Lives["p1"],w.Score["p2"],w.Lives["p2"],w.Tick),10,30,14,rl.RayWhite)
  rl.DrawRectangleLines(0,50,640,420,rl.Gray)
  for _,e:=range w.Entities{if !e.Active{continue};x,y:=float32(e.X),float32(e.Y+50);if e.Kind=="ship"{col:=rl.SkyBlue;if e.Owner=="p2"{col=rl.Orange};v:=func(a float64)rl.Vector2{return rl.NewVector2(x+float32(math.Cos(e.Rotation+a))*16,y+float32(math.Sin(e.Rotation+a))*16)};rl.DrawTriangle(v(0),v(2.5),v(-2.5),col);if e.Shield{rl.DrawCircleLines(int32(x),int32(y),22,rl.Lime)}}else{rl.DrawCircle(int32(x),int32(y),float32(e.Radius),rl.Yellow)}}
  // Independent witness markers drawn last at the exact semantic centers.
  for _,e:=range w.Entities{if e.Active&&e.Kind=="ship"{col:=rl.SkyBlue;if e.Owner=="p2"{col=rl.Orange};rl.DrawRectangle(int32(e.X)-1,int32(e.Y)+49,3,3,col)}}
  label:="P pause | R restart | M new mode | F12 capture";if paused{label="PAUSED | "+label}else if w.GameOver{label="MATCH COMPLETE | R restart"}else if len(r.Inputs)>=720{label="Qualification tick budget reached | R restart"}
  rl.DrawText(label,8,473,12,rl.RayWhite);rl.EndDrawing()
  if rl.IsKeyPressed(rl.KeyF12){seq++;rl.TakeScreenshot(fmt.Sprintf("capture-%d.png",seq));report("capture")};frame++
 };finish();b,e:=json.Marshal(all);must(e);must(os.WriteFile(filepath.Join(dir,"recordings.json"),b,0600));report("exit")
}
