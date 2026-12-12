"""Reuse exact qualified R10 actuator source, with one explicit after-actuator hook."""
from pathlib import Path
import sys
src=Path(sys.argv[1]).read_text()
a="func flight(s Ship,mode,class string,in Controls)Ship{"
b=" s.VX*=.99;s.VY*=.99;"
assert src.count(a)==src.count(b)==1
src=src.replace(a,"func flight(s Ship,mode,class string,in Controls)Ship{return flightWith(s,mode,class,in,nil)}\nfunc flightWith(s Ship,mode,class string,in Controls,after func(*Ship))Ship{")
src=src.replace(b," if after!=nil{after(&s)}\n"+b)
Path("flight.go").write_text(src)
