// Native replay/gallery viewer. It consumes verified derivatives, not a second simulation authority.
package main
import("encoding/json";"fmt";"os";"path/filepath";"math";"strconv";rl "github.com/gen2brain/raylib-go/raylib")
type Gallery struct{ID string;Width,Height int;Hash,Title string}
type Entity struct{Type string;X,Y,Rotation,Radius float32;Owner string}
type State struct{Tick int;Mode string;Entities []Entity}
type Replay struct{Seed int;Mode string;States []State}
func must(e error){if e!=nil{panic(e)}}
func read(path string,v any){b,e:=os.ReadFile(path);must(e);must(json.Unmarshal(b,v))}
func main(){if len(os.Args)!=4{panic("workload data-dir evidence-dir")};kind,dir,ev:=os.Args[1],os.Args[2],os.Args[3]
 if kind=="evo"{var g []Gallery;read(filepath.Join(dir,"gallery.json"),&g);rl.InitWindow(384,216,"Native exact artwork viewer");defer rl.CloseWindow();rl.SetTargetFPS(30)
 for _,x:=range g{image:=rl.LoadImage(filepath.Join(dir,x.ID+".png"));if image.Width!=int32(x.Width)||image.Height!=int32(x.Height){panic("image dimensions")};tex:=rl.LoadTextureFromImage(image);rl.UnloadImage(image);for i:=0;i<3;i++{rl.BeginDrawing();rl.ClearBackground(rl.Black);rl.DrawTexture(tex,0,0,rl.White);rl.EndDrawing()};rl.TakeScreenshot("native-"+x.ID+".png");must(os.Rename("native-"+x.ID+".png",filepath.Join(ev,"native-"+x.ID+".png")));rl.UnloadTexture(tex)};fmt.Println("NATIVE_GALLERY",len(g))
 }else{var replays []Replay;read(filepath.Join(dir,"replay.json"),&replays);rl.InitWindow(640,420,"Native canonical replay viewer");defer rl.CloseWindow();rl.SetTargetFPS(60)
 for _,r:=range replays{for _,i:=range []int{30,180,359}{s:=r.States[i];for j:=0;j<3;j++{rl.BeginDrawing();rl.ClearBackground(rl.NewColor(4,8,12,255));for _,e:=range s.Entities{co:=rl.NewColor(130,150,180,255);if e.Type=="ship"{co=rl.SkyBlue;if e.Owner=="p2"{co=rl.Orange};v:=func(a float64)rl.Vector2{return rl.NewVector2(e.X+float32(math.Cos(a))*e.Radius*1.6,e.Y+float32(math.Sin(a))*e.Radius*1.6)};a:=float64(e.Rotation);rl.DrawTriangle(v(a),v(a+2.5),v(a-2.5),co)}else{if e.Type=="projectile"{co=rl.Yellow};rl.DrawCircleLines(int32(e.X),int32(e.Y),max(2,e.Radius),co)}};for _,e:=range s.Entities{co:=rl.NewColor(130,150,180,255);if e.Type=="ship"{co=rl.SkyBlue;if e.Owner=="p2"{co=rl.Orange}}else if e.Type=="projectile"{co=rl.Yellow};rl.DrawRectangle(int32(e.X)-1,int32(e.Y)-1,3,3,co)};rl.DrawText(fmt.Sprintf("%s | Tick %d | Entities %d",r.Mode,s.Tick,len(s.Entities)),8,8,12,rl.White);rl.EndDrawing()};name:="native-"+r.Mode+"-"+strconv.Itoa(r.Seed)+"-"+strconv.Itoa(s.Tick)+".png";rl.TakeScreenshot(name);must(os.Rename(name,filepath.Join(ev,name)))}};fmt.Println("NATIVE_REPLAYS",len(replays),"FRAMES",len(replays)*3)}
}
