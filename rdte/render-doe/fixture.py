"""Original synthetic fixture: no private or third-party game content."""
import json,sys,hashlib
from pathlib import Path
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
cells=[]
for n in (8,16,32):
 for width,height in ((640,480),(1280,720)):
  tiles=[dict(x=x,z=z,h=1+((x*13+z*7)%4),rgb=[40+((x+z)%4)*45,110+(x%3)*35,80+(z%3)*40]) for z in range(n) for x in range(n)]
  cells.append(dict(n=n,width=width,height=height,tiles=tiles))
raw=json.dumps(cells,separators=(',',':')).encode()
(out/'fixture.json').write_bytes(raw)
print('fixture sha256',hashlib.sha256(raw).hexdigest())
