"""Add explicit scripted GUI qualification to exact R13 adapter; no new renderer or session rules."""
from pathlib import Path
import sys
src=Path(sys.argv[1]).read_text()
def once(a,b):
 global src
 assert src.count(a)==1,a
 src=src.replace(a,b)
once('func main(){args:=os.Args[1:];','func main(){args:=os.Args[1:];qualification:=false;resume:=false;if len(args)>0&&(args[0]=="--qualification-smoke"||args[0]=="--qualification-reopen"){qualification=true;resume=args[0]=="--qualification-reopen";args=args[1:]};')
once(' refresh();report("ready","READY",nil)\n for !rl.WindowShouldClose(){',''' refresh();report("ready","READY",nil)
 frames:=0
 for !rl.WindowShouldClose(){
  if qualification&&frames==0{
   if !resume{dispatch("select",number(2),nil);dispatch("edit",number(4),number(60000));dispatch("pick",nil,nil);dispatch("mutate",nil,nil);dispatch("undo",nil,nil);dispatch("mutate",nil,nil);dispatch("advance",nil,nil)}
   else{dispatch("mutate",nil,nil)}
   must(store(path,m));report("save","ACCEPTED",nil)
  }''')
once('  if rl.IsKeyPressed(rl.KeyF12){seq++;name:=fmt.Sprintf("capture-%d.png",seq);rl.TakeScreenshot(name);report("capture","ACCEPTED",nil)}','''  if rl.IsKeyPressed(rl.KeyF12)||(qualification&&frames==4){seq++;name:=fmt.Sprintf("capture-%d.png",seq);rl.TakeScreenshot(name);report("capture","ACCEPTED",nil)}
  frames++;if qualification&&frames>=6{break}''')
Path(sys.argv[2]).write_text(src)
