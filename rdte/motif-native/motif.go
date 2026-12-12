// Experimental compiled motif rasterizer. Canonical shape commands are projected at build time from published MIT source.
package main
import("crypto/sha256";"encoding/json";"fmt";"strings";"math";"regexp";_ "embed")
type I=int64
type Point [2]I
//go:embed catalog.json
var catalogBytes []byte
type Shape struct{Kind string;Role,X,Y,A,B,Width I;Points,Clip []Point;Field string}
type Catalog struct{IDs []string;Index map[string]int;Lists [][]Shape}
var catalog Catalog
var palettes=[]string{"ravenna","pompeii","jade","marine","ruby","celadon"}
var colors=[6][7][3]I{{{210,194,153},{30,44,54},{194,141,49},{31,108,112},{158,51,38},{242,226,181},{89,126,82}},{{218,199,160},{49,41,35},{170,119,62},{77,105,83},{163,60,44},{245,223,183},{121,146,123}},{{201,213,178},{24,57,55},{210,166,63},{33,105,84},{173,54,56},{241,230,184},{111,153,120}},{{197,211,205},{24,51,79},{187,139,64},{40,111,145},{179,65,52},{237,231,209},{98,161,166}},{{214,191,156},{40,35,58},{209,158,55},{36,101,117},{148,38,68},{244,228,177},{104,141,99}},{{218,223,202},{41,64,57},{181,139,72},{65,118,90},{164,81,88},{243,234,216},{131,160,131}}}
var heraldColors=[7][3]I{{213,198,160},{31,32,40},{208,158,44},{27,67,130},{161,31,45},{239,237,221},{37,108,59}}
func div(a,b I)I{q,r:=a/b,a%b;if r!=0&&((r<0)!=(b<0)){q--};return q}
func mod(a,b I)I{return a-div(a,b)*b}
func abs(a I)I{if a<0{return -a};return a}
func clamp(a,b,c I)I{return min(c,max(b,a))}
func hash(s uint32,x,y I)uint32{n:=s^(uint32(x)*0x9e3779b1)^(uint32(y)*0x85ebca6b);n=(n^(n>>16))*0x7feb352d;n=(n^(n>>15))*0x846ca68b;return n^(n>>16)}
func inside(x,y I,v []Point)bool{yes:=false;j:=len(v)-1;for i:=range v{a,b,c,d:=v[i][0],v[i][1],v[j][0],v[j][1];if (b>y)!=(d>y){z:=(c-a)*(y-b)-(x-a)*(d-b);if (d>b&&z>0)||(d<=b&&z<0){yes=!yes}};j=i};return yes}
type Heraldry struct{Shield string `json:"shield"`;Field string `json:"field"`;Charge string `json:"charge"`;Crest string `json:"crest"`;Supporters string `json:"supporters"`;Tincture string `json:"tincture"`;Motto string `json:"motto"`}
type Config struct{MotifID string `json:"motifId"`;TechniqueID *I `json:"techniqueId"`;MaterialID *I `json:"materialId"`;PaletteID string `json:"paletteId"`;Heraldry Heraldry}
type Intent struct{Kind string;Width,Height,LOD I}
type Case struct{ID string;Genome []uint16;Config Config;Render Intent}
type Params struct{id string;tech,material,palette,cell,detail,grout,variance,border,scale,offset,light,background,accent,variant I;seed uint32;heraldry Heraldry}
func oneOf(s string,a []string)bool{for _,v:=range a{if s==v{return true}};return false}
func normalize(h Heraldry)Heraldry{if h.Shield==""{h.Shield="heater"};if h.Field==""{h.Field="quarterly"};if h.Charge==""{h.Charge="dragon-west"};if h.Crest==""{h.Crest="crown"};if h.Supporters==""{h.Supporters="none"};if h.Tincture==""{h.Tincture="azure"};if !oneOf(h.Shield,[]string{"heater","round","lozenge"})||!oneOf(h.Field,[]string{"plain","per-pale","per-fess","quarterly","chevron"})||!oneOf(h.Charge,[]string{"dragon-west","horse","phoenix","cross","lotus","oak","fish","rosette"})||!oneOf(h.Crest,[]string{"none","crown","helmet"})||!oneOf(h.Supporters,[]string{"none","horse","dragon"})||!oneOf(h.Tincture,[]string{"azure","gules","vert","sable","or","argent"})||!regexp.MustCompile("^[A-Z ]{0,14}$").MatchString(h.Motto){panic("invalid heraldry")};return h}
func decode(g []uint16,c Config)Params{if len(g)!=16{panic("genome length")};id:=c.MotifID;if id==""{id="dragon-west"};if !oneOf(id,catalog.IDs){panic("unknown motif")}
 q:=func(i int,a,b I)I{return a+div(I(g[i])*(b-a+1),65536)};lock:=func(v *I,n,f I)I{if v!=nil&&*v>=0&&*v<n{return *v};return f}
 pal:=q(2,0,5);for i,v:=range palettes{if c.PaletteID==v{pal=I(i)}};herald:=c.Heraldry;if id=="heraldry"{herald=normalize(herald)}
 return Params{id,lock(c.TechniqueID,4,q(0,0,3)),lock(c.MaterialID,3,q(1,0,2)),pal,q(3,9,19),q(4,4,8),q(5,1,2),q(6,2,13),q(7,0,3),q(8,76,100),q(9,-24,24),q(12,0,3),q(13,0,3),q(14,0,2),q(15,0,24),uint32(g[10])|uint32(g[11])<<16,herald}}
const W I=640
const H I=440
func raster(p Params)([]byte,[]byte){mask:=make([]byte,W*H)
 get:=func(x,y I)byte{return mask[clamp(y,0,H-1)*W+clamp(x,0,W-1)]}
 for y:=I(0);y<H;y++{for x:=I(0);x<W;x++{X,Y,d:=x-320,y-220,min(x,y,W-1-x,H-1-y);r:=I(0)
 switch p.background{case 1:z:=X*X*4+Y*Y*9;if z<275000{r=0}else if z<299000{r=2}else if z<332000{r=1}else if z<363000{r=2}else{r=5}
 case 2:hill:=div(abs(mod(X+120,220)-110),3);if Y>70+hill{r=6}else if Y>110-div(abs(mod(X,190)-95),2){r=3}else if (X+190)*(X+190)+(Y+110)*(Y+110)<2500{r=2}
 case 3:z:=abs(mod(X,64)-32)+abs(mod(Y,64)-32);if z<9{r=2}else if z<14{r=6}}
 if d<24{if d<4||d>20{r=1}else if d<8||d>17{r=2}else if mod(div(x+y,12)+p.border,4)<2{r=3}else{r=5}};mask[y*W+x]=byte(r)
 }}
 bg:=append([]byte(nil),mask...);key:=fmt.Sprintf("%s|%d|",p.id,p.variant);if p.id=="heraldry"{b,_:=json.Marshal(p.heraldry);key+=string(b)};index,ok:=catalog.Index[key];if !ok{panic("uncompiled shape configuration")};ss:=catalog.Lists[index]
 minX,maxX,minY,maxY:=I(0),I(0),I(0),I(0)
 for _,s:=range ss{pts:=s.Points;a:=I(0);if s.Kind=="e"{pts=[]Point{{s.X-s.A,s.Y-s.B},{s.X+s.A,s.Y+s.B}}}else if s.Kind=="l"{a=div(s.Width,2)};for _,v:=range pts{minX,maxX,minY,maxY=min(minX,v[0]-a),max(maxX,v[0]+a),min(minY,v[1]-a),max(maxY,v[1]+a)}}
 aw,ah:=I(510),I(354);if p.background==1{aw,ah=420,283};fit:=min(div(aw*100,max(1,maxX-minX)),div(ah*100,max(1,maxY-minY)),170);sc,cx,cy:=div(fit*p.scale,100),div(minX+maxX,2),div(minY+maxY,2)
 tx:=func(x I)I{return 320+p.offset+div((x-cx)*sc,100)};ty:=func(y I)I{return 220+div((y-cy)*sc,100)}
 project:=func(pts []Point)[]Point{v:=make([]Point,len(pts));for i,q:=range pts{v[i]=Point{tx(q[0]),ty(q[1])}};return v}
 fill:=func(r,x0,y0,x1,y1 I,contains func(I,I)bool,clip []Point){for y:=clamp(y0,24,H-25);y<=clamp(y1,24,H-25);y++{for x:=clamp(x0,24,W-25);x<=clamp(x1,24,W-25);x++{if (len(clip)==0||inside(x,y,clip))&&contains(x,y){if r==7{mask[y*W+x]=bg[y*W+x]}else{mask[y*W+x]=byte(r)}}}}}
 for _,s:=range ss{clip:=project(s.Clip);r:=s.Role;if p.id!="heraldry"&&r==6{if p.accent==1{r=2}else if p.accent==2{r=4}}
 switch s.Kind{case "e":x,y,a,b:=tx(s.X),ty(s.Y),max(1,div(s.A*sc,100)),max(1,div(s.B*sc,100));fill(r,x-a,y-b,x+a,y+b,func(X,Y I)bool{return (X-x)*(X-x)*b*b+(Y-y)*(Y-y)*a*a<=a*a*b*b},clip)
 case "p","field":pts:=project(s.Points);x0,y0,x1,y1:=pts[0][0],pts[0][1],pts[0][0],pts[0][1];for _,q:=range pts{x0,y0,x1,y1=min(x0,q[0]),min(y0,q[1]),max(x1,q[0]),max(y1,q[1])};fill(r,x0,y0,x1,y1,func(x,y I)bool{if !inside(x,y,pts){return false};if s.Kind=="p"{return true};X,Y:=x-tx(0),y-ty(0);switch s.Field{case "per-pale":return X>=0;case "per-fess":return Y>=0;case "quarterly":return (X>=0)==(Y>=0);case "chevron":return abs(Y-abs(X)+18)<16};return false},clip)
 case "l":pts:=project(s.Points);a:=max(1,div(s.Width*sc,200));for i:=1;i<len(pts);i++{x,y,X,Y:=pts[i-1][0],pts[i-1][1],pts[i][0],pts[i][1];dx,dy:=X-x,Y-y;ll:=dx*dx+dy*dy;fill(r,min(x,X)-a,min(y,Y)-a,max(x,X)+a,max(y,Y)+a,func(u,v I)bool{U,V:=u-x,v-y;t:=U*dx+V*dy;if ll==0||t<=0{return U*U+V*V<=a*a};if t>=ll{return (u-X)*(u-X)+(v-Y)*(v-Y)<=a*a};cross:=U*dy-V*dx;return cross*cross<=a*a*ll},clip)}
 default:panic("shape kind")
 }}
 fine:=make([]byte,W*H);for y:=I(0);y<H;y++{for x:=I(0);x<W;x++{r:=get(x,y);if r!=get(x+p.cell,y)||r!=get(x-p.cell,y)||r!=get(x,y+p.cell)||r!=get(x,y-p.cell){fine[y*W+x]=1}}};return mask,fine
}
func tile(x,y,c I,p Params)(uint32,I,I,I,I){s,t:=p.seed,p.tech
 if t==1{k,a,b:=c*3,x+y,x-y;i,j,u,v:=div(a,k),div(b,k),mod(a,k),mod(b,k);odd:=I(0);if u>v{odd=1};return hash(s,i,j*2+odd),div(min(u,k-1-u,v,k-1-v,abs(u-v)),2),u,v,k}
 if t==2{a,b:=I(math.MaxInt64),I(math.MaxInt64);var h uint32;var u,v I;i,j,jitter:=div(x,c),div(y,c),div(c,4);for dy:=I(-1);dy<=1;dy++{for dx:=I(-1);dx<=1;dx++{k:=hash(s,i+dx,j+dy);cx:=(i+dx)*c+div(c,2)+mod(I(k),jitter*2+1)-jitter;cy:=(j+dy)*c+div(c,2)+mod(I(k>>12),jitter*2+1)-jitter;X,Y:=x-cx,y-cy;d:=X*X+Y*Y;if d<a{b,a,h,u,v=a,d,k,X+div(c,2),Y+div(c,2)}else if d<b{b=d}}};return h,div(b-a,c*2),u,v,c}
 drift:=I(0);if t==0{drift=div(abs(mod(x+80,180)-90),5)};row,v:=div(y+drift,c),mod(y+drift,c);xx:=x+mod(row,2)*div(c,2);col,u:=div(xx,c),mod(xx,c);return hash(s,col,row),min(u,c-1-u,v,c-1-v),u,v,c
}
func render(cs Case)([]byte,[]byte,[]byte){p:=decode(cs.Genome,cs.Config);w,h,lod:=cs.Render.Width,cs.Render.Height,clamp(cs.Render.LOD,0,2);if w<32||h<32||w>8192||h>8192||w*h>1000000{panic("pixel budget")};mask,fine:=raster(p);fw,fh:=min(w,div(h*W,H)),min(h,div(w*H,W));if fw==0||fh==0{panic("aspect")};left,top:=div(w-fw,2),div(h-fh,2);rgba:=make([]byte,w*h*4);cols:=colors[p.palette];if p.id=="heraldry"{cols=heraldColors}
 for y:=I(0);y<h;y++{for x:=I(0);x<w;x++{X,Y:=div((x-left)*W,fw),div((y-top)*H,fh);inside:=X>=0&&Y>=0&&X<W&&Y<H;r,c:=I(1),p.cell;if inside{at:=Y*W+X;r=I(mask[at]);if fine[at]!=0{c=p.detail}};base:=cols[r];n,edge,u,v,k:=tile(X,Y,c,p);d:=mod(I(n),p.variance*2+1)-p.variance
 if lod>0{light:=v;if p.light%2!=0{light=u};d+=div((k-light)*8,k)-4;if p.material==2&&r==2{d+=mod(I(n>>16),31)-7;if 2*(u+2*v)<k{d+=15}};if p.material==1&&2*(u+2*v)<k{d+=12}}
 if lod>1{d+=mod(I(hash(n,X>>1,Y>>1)),5)-2};gap:=p.grout;if c<=6{gap=1};idx:=(y*w+x)*4;for z:=I(0);z<3;z++{value:=base[z]+d;if edge<gap{value=div(base[z]*3+74,4)};rgba[idx+z]=byte(clamp(value,0,255))};rgba[idx+3]=255
 }};return rgba,mask,fine
}
type Row struct{ID string `json:"id"`;SHA256 string `json:"sha256"`;Mask string `json:"maskSha256"`;Fine string `json:"fineSha256"`}
func digest(b []byte)string{return fmt.Sprintf("%x",sha256.Sum256(b))}
func main(){if e:=json.Unmarshal(catalogBytes,&catalog);e!=nil{panic(e)};raw:=readInput();if len(raw)>2000000{panic("input budget")};var cases []Case;d:=json.NewDecoder(strings.NewReader(raw));if e:=d.Decode(&cases);e!=nil{panic(e)};if len(cases)<1||len(cases)>400{panic("case budget")};rows:=make([]Row,0,len(cases));for _,c:=range cases{r,m,f:=render(c);rows=append(rows,Row{c.ID,digest(r),digest(m),digest(f)})};b,e:=json.Marshal(rows);if e!=nil{panic(e)};fmt.Println(string(b))}
