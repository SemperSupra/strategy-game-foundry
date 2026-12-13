"""Reuse the R7 original phantom. Add a nonidentity physical frame, not new anatomy."""
import json,sys,hashlib
from pathlib import Path
p=Path(sys.argv[1]);f=json.loads((p/'volume.json').read_text())
d=f['dims'];s=f['spacing'];o=f['origin']
# I maps to +Y, J to -X, K to +Z. Matrix columns are the three image axes.
def world(i,j,k):return [o[0]-j*s[1],o[1]+i*s[0],o[2]+k*s[2]]
center=world(11,9,7);counts=[[0]*4,[0]*4]
for k in range(d[2]):
 for j in range(d[1]):
  for i in range(d[0]):
   label=f['labels'][i+d[0]*(j+d[1]*k)]
   # Include on-plane voxel centers on both closed half-spaces.
   if j<=9:counts[0][label]+=1
   if j>=9:counts[1][label]+=1
f['directionColumns']=[0,1,0,-1,0,0,0,0,1]
f['directionRows']=[0,-1,0,1,0,0,0,0,1]
f['clipCenter']=center;f['halfCounts']=counts
f['orientedSamples']=[dict(ijk=q['ijk'],world=world(*q['ijk']),label=q['label'],scalar=q['scalar']) for q in f['samples']]
(p/'oriented.json').write_text(json.dumps(f,separators=(',',':')))
print(json.dumps({'points':len(f['labels']),'halfCounts':counts,'clipCenter':center,'labelSha256':hashlib.sha256(bytes(f['labels'])).hexdigest(),'scalarSha256':hashlib.sha256(bytes(f['scalars'])).hexdigest()}))
