// Independent screenshot projection witness. No application or renderer imports.
package main
import("fmt";"os";"image";_ "image/png";"image/color";"crypto/sha256";"encoding/json")
func read(p string)image.Image{f,e:=os.Open(p);if e!=nil{panic(e)};defer f.Close();im,_,e:=image.Decode(f);if e!=nil{panic(e)};return im}
func main(){if len(os.Args)!=4{panic("screenshot render expected hash")};a,b:=read(os.Args[1]),read(os.Args[2]);w,h:=a.Bounds().Dx(),a.Bounds().Dy();if b.Bounds().Dx()!=384||b.Bounds().Dy()!=216||w%640!=0||h%450!=0||w/640!=h/450||w/640<1||w/640>3{panic(fmt.Sprintf("unexpected frame %dx%d",w,h))};scale:=w/640;raw:=make([]byte,0,384*216*4);diff:=0
 for y:=0;y<216;y++{for x:=0;x<384;x++{p:=color.NRGBAModel.Convert(a.At((x+16)*scale+scale/2,(y+80)*scale+scale/2)).(color.NRGBA);q:=color.NRGBAModel.Convert(b.At(x,y)).(color.NRGBA);if p!=q{diff++};raw=append(raw,p.R,p.G,p.B,p.A)}}
 hash:=fmt.Sprintf("%x",sha256.Sum256(raw));if diff!=0||hash!=os.Args[3]{panic(fmt.Sprintf("crop diff %d hash %s expected %s scale %d",diff,hash,os.Args[3],scale))}
 out,_:=json.Marshal(map[string]any{"cropExact":true,"scale":scale,"width":w,"height":h,"hash":hash});fmt.Println(string(out))}
