// Experimental compiled port of the pinned public EvoForge MIT emblem 1.0.0 renderer.
// Preserve floor division, uint32 hash wrap, and 64-bit coordinate arithmetic on wasm.
package main
import("crypto/sha256";"encoding/json";"fmt";"strings";"math")
type I=int64
type Point [2]I
type Symbol struct{id,kind string;a,b I}
var symbols=[]Symbol{{"us","national",19,10},{"de","national",5,3},{"th","national",3,2},{"jp","national",3,2},{"fr","national",3,2},{"eagle","heraldic",4,3},{"crown","royal-inspired",4,3},{"anchor","naval-inspired",4,3},{"compass","military-inspired",4,3},{"chevrons","military-inspired",4,3},{"lily","royal-inspired",4,3}}
var colors=[10][3]I{{30,34,42},{185,36,47},{240,235,216},{28,55,103},{223,171,44},{25,23,26},{132,33,41},{25,38,74},{42,99,81},{196,183,150}}
func div(a,b I)I{q,r:=a/b,a%b;if r!=0&&((r<0)!=(b<0)){q--};return q}
func mod(a,b I)I{return a-div(a,b)*b}
func abs(a I)I{if a<0{return -a};return a}
func clamp(a,b,c I)I{return min(c,max(b,a))}
func hash(s uint32,x,y I)uint32{n:=s^(uint32(x)*0x9e3779b1)^(uint32(y)*0x85ebca6b);n=(n^(n>>16))*0x7feb352d;n=(n^(n>>15))*0x846ca68b;return n^(n>>16)}
func inside(x,y I,v []Point)bool{yes:=false;j:=len(v)-1;for i:=range v{a,b,c,d:=v[i][0],v[i][1],v[j][0],v[j][1];if (b>y)!=(d>y){z:=(c-a)*(y-b)-(x-a)*(d-b);if (d>b&&z>0)||(d<=b&&z<0){yes=!yes}};j=i};return yes}
func oval(x,y,a,b,rx,ry I)bool{u,v:=x-a,y-b;return u*u*ry*ry+v*v*rx*rx<=rx*rx*ry*ry}
var star=[]Point{{0,-100},{24,-32},{95,-31},{38,12},{59,81},{0,40},{-59,81},{-38,12},{-95,-31},{-24,-32}}
var shield=[]Point{{-340,-310},{340,-310},{320,95},{250,215},{0,390},{-250,215},{-320,95}}
var eagleWing=[]Point{{0,75},{64,-154},{105,-232},{161,-275},{333,-335},{293,-230},{350,-243},{309,-161},{365,-174},{311,-91},{342,-94},{273,-15},{291,2},{194,54},{122,140}}
var crown=[]Point{{-285,110},{-340,-170},{-200,-49},{-125,-225},{0,-76},{125,-225},{200,-49},{340,-170},{285,110}}
var fleurHalf=[]Point{{0,120},{39,78},{57,28},{75,0},{137,-29},{164,-4},{173,42},{221,-15},{219,-80},{187,-127},{130,-147},{79,-110},{43,-44},{44,-100},{27,-177},{0,-245}}
const gold I=4
func isStar(x,y,r I)bool{return inside(div(x*100,r),div(y*100,r),star)}
func fleur(x,y I)bool{return inside(abs(x),y,fleurHalf)||abs(x)<94&&y>=108&&y<148||abs(x)<42&&y>=148&&y<220}
func flag(id string,x,y,w I)I{switch id{
case "de":if y<334{return 5};if y<667{return 1};return gold
case "th":if y<167||y>=833{return 6};if y<334||y>=666{return 2};return 7
case "jp":if oval(x,y,div(w,2),500,300,300){return 1};return 2
case "fr":if x*3<w{return 3};if x*3<2*w{return 2};return 1
case "us":if x<760&&y*13<7000{near:=div(y+27,54)-1;for row:=max(0,near-1);row<=min(8,near+1);row++{cy,count,offset:=(row+1)*54,I(6),I(63);if row%2!=0{count,offset=5,126};col:=clamp(div(x-offset+63,126),0,count-1);cx:=offset+col*126;if abs(x-cx)<32&&abs(y-cy)<32&&isStar(x-cx,y-cy,31){return 2}};return 3};if div(y*13,1000)%2!=0{return 2};return 1
};return 0}
func motif(id string,x,y I)I{inShield,ax:=inside(x,y,shield),abs(x);switch id{
case "eagle":if inside(ax,y,eagleWing)||oval(x,y,0,-10,63,164)||oval(x,y,28,-199,60,54)||inside(x,y,[]Point{{57,-220},{135,-207},{75,-182}})||inside(x,y,[]Point{{-110,151},{110,151},{60,265},{0,222},{-60,265}}){return gold};if inShield{return 3}
case "crown":if inside(x,y,crown)||ax<=285&&y>=110&&y<190{if y>110&&y<144{return 2};if oval(mod(x+55,110)-55,y,0,158,19,15){return 1};return gold};if fleur(x*2,(y+330)*2){return gold};if inShield{return 7}
case "lily":if fleur(x,y-25){return gold};if inShield{return 3}
case "anchor":r:=x*x+(y+194)*(y+194);if r<58*58&&r>32*32||ax<25&&y>-162&&y<222||ax<112&&abs(y+108)<22{return gold};a:=x*x+(y-47)*(y-47);if y>45&&a>194*194&&a<242*242||inside(ax,y,[]Point{{155,95},{273,32},{251,179}}){return gold};for i:=I(0);i<5;i++{cy,cx:=220-i*85,I(310);if i==0||i==4{cx-=24};if oval(ax,y,cx,cy,24,47){return 8}};if inShield{return 7}
case "compass":if inside(ax,y,[]Point{{78,-40},{335,-200},{306,-111},{361,-120},{319,-47},{345,-52},{267,12},{104,64}}){return gold};if inside(x,y,[]Point{{0,-245},{33,-38},{160,0},{33,38},{0,245},{-33,38},{-160,0},{-33,-38}}){return 2};if oval(x,y,0,0,85,85){return 4};if inShield{return 3}
case "chevrons":if inShield{for k:=I(0);k<3;k++{if ax<250&&abs(y-(-166+k*132+div(ax,2)))<34{return gold}};if isStar(x,y-275,48){return 2};return 8}
};if inShield{return 3};return 0}
type Config struct{SymbolID string `json:"symbolId"`;TechniqueID *I `json:"techniqueId"`;MaterialID *I `json:"materialId"`}
type Intent struct{Kind string;Width,Height,LOD I}
type Case struct{ID string;Genome []uint16;Config Config;Render Intent}
type Params struct{sym Symbol;tech,material,cell,grout,variance,bevel,frame,light,detail,fragment I;seed uint32}
func decode(g []uint16,c Config)Params{if len(g)!=12{panic("genome length")};id:=c.SymbolID;if id==""{id="us"};var s Symbol;for _,x:=range symbols{if x.id==id{s=x}};if s.id==""{panic("unknown symbol")}
 q:=func(i int,a,b I)I{return a+div(I(g[i])*(b-a+1),65536)}
 lock:=func(v *I,n,f I)I{if v!=nil&&*v>=0&&*v<n{return *v};return f}
 return Params{s,lock(c.TechniqueID,4,q(0,0,3)),lock(c.MaterialID,3,q(1,0,2)),q(2,18,33),q(3,1,2),q(4,3,12),q(5,3,9),q(6,0,2),q(9,0,3),q(10,5,10),q(11,18,35),uint32(g[7])|uint32(g[8])<<16}}
func geometry(x,y,c I,p Params)(uint32,I,I,I,I){s,t:=p.seed,p.tech
 if t==1{k,a,b:=c*2,x+y,x-y;i,j,u,v:=div(a,k),div(b,k),mod(a,k),mod(b,k);odd:=I(0);if u>v{odd=1};return hash(s,i,j*2+odd),div(min(u,k-1-u,v,k-1-v,abs(u-v)),2),u,v,k}
 if t==2{a,b:=I(math.MaxInt64),I(math.MaxInt64);var h uint32;var u,v I;i,j,jitter:=div(x,c),div(y,c),div(c,4);for dy:=I(-1);dy<=1;dy++{for dx:=I(-1);dx<=1;dx++{k:=hash(s,i+dx,j+dy);cx:=(i+dx)*c+div(c,2)+mod(I(k),jitter*2+1)-jitter;cy:=(j+dy)*c+div(c,2)+mod(I(k>>12),jitter*2+1)-jitter;X,Y:=x-cx,y-cy;d:=X*X+Y*Y;if d<a{b,a,h,u,v=a,d,k,X+div(c,2),Y+div(c,2)}else if d<b{b=d}}};return h,div(b-a,c*3),u,v,c}
 drift:=I(0);if t==3{drift=div(abs(mod(x,240)-120),8)};row,v:=div(y+drift,c),mod(y+drift,c);xx:=x+mod(row,2)*div(c,2);col,u:=div(xx,c),mod(xx,c);return hash(s,col,row),min(u,c-1-u,v,c-1-v),u,v,c}
func render(cs Case)[]byte{p:=decode(cs.Genome,cs.Config);w,h,lod:=cs.Render.Width,cs.Render.Height,clamp(cs.Render.LOD,0,2);if min(w,h)<32||w>8192||h>8192||w*h>16777216||max(w,h)>min(w,h)*8{panic("dimensions")}
 inset:=div(min(w,h)*(7+p.frame*2),100);aw,ah:=w-2*inset,h-2*inset;fw,fh:=min(aw,div(ah*p.sym.a,p.sym.b)),min(ah,div(aw*p.sym.b,p.sym.a));left,top:=div(w-fw,2),div(h-fh,2);ww:=div(1000*p.sym.a,p.sym.b)
 role:=func(x,y I)I{if p.sym.kind=="national"{return flag(p.sym.id,x,y,ww)};return motif(p.sym.id,div((x*2-ww)*500,ww),y-500)}
 rgba:=make([]byte,w*h*4)
 for y:=I(0);y<h;y++{for x:=I(0);x<w;x++{X,Y:=div((x-left)*ww,fw),div((y-top)*1000,fh);var r,c I
 if X>=0&&X<ww&&Y>=0&&Y<1000{r=role(X,Y);near:=role(X+p.cell,Y)!=r||role(X-p.cell,Y)!=r||role(X,Y+p.cell)!=r||role(X,Y-p.cell)!=r;c=p.cell;if p.tech==2{c=p.fragment};if near||p.sym.id=="us"&&X<760&&Y<539{c=p.detail}
 }else{d:=min(abs(x-left),abs(x-left-fw+1),abs(y-top),abs(y-top-fh+1));thick:=max(2,div(min(w,h),85));if d<thick&&x>=left-thick&&x<left+fw+thick&&y>=top-thick&&y<top+fh+thick{r=4};c=p.cell}
 n,edge,u,v,size:=geometry(X,Y,c,p);base:=colors[r];gap:=p.grout;if c<12{gap=1};delta:=mod(I(n),p.variance*2+1)-p.variance
 if lod>0{light:=v;if p.light%2!=0{light=u};delta+=div((size-light)*p.bevel,size)-div(p.bevel,2);if edge<gap+1{if u+v<size{delta+=p.bevel}else{delta-=p.bevel}};if p.material==2&&r==gold{delta+=mod(I(n>>16),30)-8};if p.material==1&&2*(u+2*v)<size{delta+=12}}
 if lod>1{delta+=mod(I(hash(n,X>>1,Y>>1)),5)-2};idx:=(y*w+x)*4;for k:=I(0);k<3;k++{value:=base[k]+delta;if edge<gap{value=div(base[k]*3+42,4)};rgba[idx+k]=byte(clamp(value,0,255))};rgba[idx+3]=255
 }};return rgba}
type Row struct{ID string `json:"id"`;SHA256 string `json:"sha256"`}
func main(){var cases []Case;raw:=readInput();if len(raw)>1000000{panic("input budget")};d:=json.NewDecoder(strings.NewReader(raw));if e:=d.Decode(&cases);e!=nil{panic(e)};if len(cases)<1||len(cases)>200{panic("case budget")};rows:=make([]Row,0,len(cases));for _,c:=range cases{if c.Render.Width*c.Render.Height>1000000{panic("pixel budget")};b:=render(c);rows=append(rows,Row{c.ID,fmt.Sprintf("%x",sha256.Sum256(b))})};out,e:=json.Marshal(rows);if e!=nil{panic(e)};fmt.Println(string(out))}
