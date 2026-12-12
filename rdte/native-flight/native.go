package main
import("fmt";"os";"encoding/json";"math";"time";rl "github.com/gen2brain/raylib-go/raylib")
func main(){
 if len(os.Args)!=2{panic("evidence directory argument")};ev:=os.Args[1];f,e:=os.Create(ev+"/journal.jsonl");if e!=nil{panic(e)};defer f.Close()
 mode,class:="arcade","standard";s:=startShip(class);ticks:=0;paused:=false;frame:=0
 report:=func(event string){b,_:=json.Marshal(map[string]any{"event":event,"mode":mode,"ticks":ticks,"paused":paused,"state":s});fmt.Fprintln(f,string(b));f.Sync()}
 rl.InitWindow(640,420,"Native Flight Trainer");defer rl.CloseWindow();rl.SetTargetFPS(60);report("ready")
 deadline:=time.Now().Add(90*time.Second)
 for !rl.WindowShouldClose()&&time.Now().Before(deadline){
  if rl.IsKeyPressed(rl.KeyP){paused=!paused;report("pause")}
  if rl.IsKeyPressed(rl.KeyR){s=startShip(class);ticks=0;paused=false;report("restart")}
  if rl.IsKeyPressed(rl.KeyM){if mode=="arcade"{mode="inertial"}else{mode="arcade"};s=startShip(class);ticks=0;paused=false;report("mode")}
  in:=Controls{Thrust:rl.IsKeyDown(rl.KeyW),Left:rl.IsKeyDown(rl.KeyA),Right:rl.IsKeyDown(rl.KeyD),Shield:rl.IsKeyDown(rl.KeyLeftShift)}
  if !paused{s=flight(s,mode,class,in);ticks++};if frame%30==0||(frame%5==0&&(in.Thrust||in.Left||in.Right||in.Shield)){report("tick")}
  rl.BeginDrawing();rl.ClearBackground(rl.NewColor(4,8,12,255));rl.DrawText("Flight trainer | "+mode,12,10,20,rl.RayWhite);rl.DrawText(fmt.Sprintf("Tick %d | Energy %.2f | W A D Shift | P pause | M new mode | R restart",ticks,s.Energy),12,38,12,rl.RayWhite)
  x,y,a:=float32(s.X),float32(s.Y),s.Rotation;v:=func(d float64)rl.Vector2{return rl.NewVector2(x+float32(math.Cos(a+d))*18,y+float32(math.Sin(a+d))*18)};rl.DrawTriangle(v(0),v(2.5),v(-2.5),rl.SkyBlue);rl.DrawCircle(int32(x),int32(y),3,rl.Orange);if s.Shield{rl.DrawCircleLines(int32(x),int32(y),25,rl.Lime)};if paused{rl.DrawText("PAUSED",12,65,20,rl.Yellow)}
  rl.EndDrawing()
  if rl.IsKeyPressed(rl.KeyF12){rl.TakeScreenshot("trainer.png");report("capture")}
  frame++
 };report("exit")
}
