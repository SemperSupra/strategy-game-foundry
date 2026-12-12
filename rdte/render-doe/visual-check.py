"""Independent minimal nonblank image witness, NOT visual equivalence."""
from PIL import Image
from pathlib import Path
import json,sys
p=Path(sys.argv[1]); im=Image.open(p).convert("RGB")
colors=im.getcolors(im.width*im.height); bg=max(colors)[0]
assert len(colors)>=8 and 0.02<1-bg/(im.width*im.height)<0.95,(str(p),len(colors),bg)
print(json.dumps(dict(image=p.name,width=im.width,height=im.height,colors=len(colors),non_dominant_fraction=1-bg/(im.width*im.height))))
