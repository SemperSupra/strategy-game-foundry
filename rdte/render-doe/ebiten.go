package main
import("encoding/json";"image";"image/color";"image/png";"os";"fmt";"time";"sort";"strconv";"github.com/hajimehoshi/ebiten/v2")
type Tile struct{X,Z,H int;RGB [3]uint8}
type Cell struct{N,Width,Height int;Tiles []Tile}
type Game struct{c Cell; mode string; frame int; samples []float64; white *ebiten.Image; last time.Time; done bool}
func(g *Game)Layout(w,h int)(int,int){return g.c.Width,g.c.Height}
func(g *Game)Update()error{if g.done{return ebiten.Termination};return nil}
func(g *Game)quad(s *ebiten.Image,x,y,w,h float64,c color.RGBA){o:=&ebiten.DrawImageOptions{};o.GeoM.Scale(w,h);o.GeoM.Translate(x,y);o.ColorScale.ScaleWithColor(c);s.DrawImage(g.white,o)}
func(g *Game)Draw(s *ebiten.Image){
 now:=time.Now();if g.frame>=10&&!g.last.IsZero(){g.samples=append(g.samples,float64(now.Sub(g.last).Microseconds())/1000)};g.last=now
 s.Fill(color.RGBA{16,24,32,255});n:=float64(g.c.N);w,h:=float64(g.c.Width),float64(g.c.Height);k:=min(w,h)/(n*2.7)
 for _,t:=range g.c.Tiles{co:=color.RGBA{t.RGB[0],t.RGB[1],t.RGB[2],255}
 if g.mode=="2d"{g.quad(s,w/2+(float64(t.X)-n/2)*k,h/2+(float64(t.Z)-n/2)*k,k-1,k-1,co)}else{x:=w/2+float64(t.X-t.Z)*k/2;y:=h/2-n*k/4+float64(t.X+t.Z)*k/4;hh:=float64(t.H)*k/3;g.quad(s,x-k/3,y-hh,k*0.66,hh,color.RGBA{co.R/2,co.G/2,co.B/2,255});g.quad(s,x-k/3,y-hh-k/4,k*0.66,k/4,co)}}
 g.frame++;if g.frame==40{buf:=make([]byte,g.c.Width*g.c.Height*4);s.ReadPixels(buf);img:=&image.RGBA{Pix:buf,Stride:g.c.Width*4,Rect:image.Rect(0,0,g.c.Width,g.c.Height)};f,e:=os.Create(os.Args[4]);if e!=nil{panic(e)};if e=png.Encode(f,img);e!=nil{panic(e)};f.Close();sort.Float64s(g.samples);fmt.Printf("{\"framework\":\"ebitengine\",\"mode\":%q,\"n\":%d,\"width\":%d,\"height\":%d,\"frame_interval_p50_ms\":%f,\"frame_interval_p95_ms\":%f,\"samples\":%d}\n",g.mode,g.c.N,g.c.Width,g.c.Height,g.samples[len(g.samples)/2],g.samples[len(g.samples)*95/100],len(g.samples));g.done=true}
}
func main(){b,e:=os.ReadFile(os.Args[1]);if e!=nil{panic(e)};var a []Cell;if e=json.Unmarshal(b,&a);e!=nil{panic(e)};i,_:=strconv.Atoi(os.Args[2]);g:=&Game{c:a[i],mode:os.Args[3]};g.white=ebiten.NewImage(1,1);g.white.Fill(color.White);ebiten.SetWindowSize(g.c.Width,g.c.Height);ebiten.SetWindowTitle("Synthetic render probe");ebiten.SetVsyncEnabled(false);if e=ebiten.RunGame(g);e!=nil{panic(e)}}
