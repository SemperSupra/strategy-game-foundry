"""Independent image witnesses: half-space direction, nonblank, empty and recovery. No pixel equivalence across backends."""
import sys,json,hashlib
from pathlib import Path
from PIL import Image
p=Path(sys.argv[1]);backend=sys.argv[2];f=json.loads((p/'oriented.json').read_text())
rec=json.loads((p/(backend+'-receipt.json')).read_text());rows=rec['stages'] if backend=='browser' else [rec]
for r in rows:
 assert r['points']==r['forwardInverse']==7680
 assert r['halfCounts']==f['halfCounts'] and r['sourceUnchanged']
 assert r['labelSha256']==hashlib.sha256(bytes(f['labels'])).hexdigest()
 assert r['scalarSha256']==hashlib.sha256(bytes(f['scalars'])).hexdigest()
def get(name):
 im=Image.open(p/(backend+'-'+name+'.png')).convert('RGB');assert im.size==(640,480)
 return {(i%640,i//640) for i,col in enumerate(im.getdata()) if max(col)>12}
full,pos,neg,empty,restored=[get(x) for x in ('full','positive','negative','empty','restored')]
assert len(full)>1000 and not empty,(len(full),len(empty))
for half in (pos,neg):assert .15<len(half)/len(full)<.85,(len(half),len(full))
# Parallel camera centered on clipping plane: positive world X must appear to the right.
assert sum(x<316 for x,y in pos)<len(pos)*.01
assert sum(x>324 for x,y in neg)<len(neg)*.01
assert len(full^restored)<max(16,len(full)*.02)
print(json.dumps({'backend':backend,'fullPixels':len(full),'positivePixels':len(pos),'negativePixels':len(neg),'emptyPixels':len(empty),'restoredDifference':len(full^restored),'halfSpaceDirection':'PASS','physicalFrame':'PASS','scope':'direct volume raycast, not surface extraction or anatomical validity'}))
