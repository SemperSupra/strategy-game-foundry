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

# Candidate: inside the open principal interval, atan2(sin(d), cos(d))
# is mathematically d. Avoid the unnecessary transcendental round trip.
# Preserve original libm path outside the interval and at +/-pi.
# No epsilon, snap-to-zero, altered steering direction or new input rules.
if len(sys.argv)>2:
    assert sys.argv[2]=="principal"
    old="req=math.Max(-budget,math.Min(budget,math.Atan2(math.Sin(d),math.Cos(d))))"
    assert src.count(old)==1
    src=src.replace(old,"req=math.Max(-budget,math.Min(budget,arcadePrincipal(d)))")
    src+="\nfunc arcadePrincipal(d float64)float64{if d > -math.Pi && d < math.Pi{return d};return math.Atan2(math.Sin(d),math.Cos(d))}\n"
    Path("flight.go").write_text(src)
