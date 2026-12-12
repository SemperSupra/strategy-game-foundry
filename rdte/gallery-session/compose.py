"""Compose accepted sources, separating packages rather than forking renderer implementations."""
from pathlib import Path
import sys
root=Path(sys.argv[1]); build=Path(sys.argv[2])
def once(s,a,b):
 assert s.count(a)==1,a
 return s.replace(a,b)
for name in ('emblem','motif'):
 s=(root/f'rdte/{name}-native/{name}.go').read_text()
 assert s.count('type Row struct')==1
 s=s[:s.index('type Row struct')]
 s=once(s,'package main','package '+name)
 if name=='emblem':
  s=once(s,'import("crypto/sha256";"encoding/json";"fmt";"strings";"math")','import("encoding/json";"math")')
 else:
  s=once(s,'import("crypto/sha256";"encoding/json";"fmt";"strings";"math";"regexp";_ "embed")','import("encoding/json";"fmt";"math";"regexp";_ "embed")')
  s+='\nfunc init(){if e:=json.Unmarshal(catalogBytes,&catalog);e!=nil{panic(e)}}\n'
 s+='\nfunc Pixels(g []uint16,raw json.RawMessage,w,h,lod int64)[]byte{var cfg Config;if e:=json.Unmarshal(raw,&cfg);e!=nil{panic(e)};c:=Case{Genome:g,Config:cfg,Render:Intent{Kind:"thumb",Width:w,Height:h,LOD:lod}};'
 s+=('return render(c)}\n' if name=='emblem' else 'r,_,_:=render(c);return r}\n')
 (build/name).mkdir(exist_ok=True,parents=True);(build/name/'renderer.go').write_text(s)
s=(root/'rdte/product-smoke/core.go').read_text();assert s.count('type RNG struct')==s.count('type State struct')==1
s='package main\nimport("encoding/json";"fmt";"math";"sort")\n'+s[s.index('type RNG struct'):s.index('type State struct')]
s=once(s,'func evo(in Evo)[]Candidate','func evo(in Evo,engine string)[]Candidate')
s=once(s,'g=cross(rr,a.Genome,b.Genome)','g=engineCross(engine,rr,a.Genome,b.Genome)')
s=once(s,'g=mutate(rr,g,clamp(s.Mutation))','g=engineMutate(engine,rr,g,clamp(s.Mutation))')
s=once(s,'g=mutate(rr,g,clamp(s.Mutation))','g=engineMutate(engine,rr,g,clamp(s.Mutation))')
(build/'ga.go').write_text(s)
