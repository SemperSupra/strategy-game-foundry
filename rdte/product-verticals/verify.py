import json,sys,hashlib
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);work=sys.argv[2]
if work=='evo':
 gallery=json.loads((root/'gallery.json').read_text())
 for f in gallery:
  raw=(root/(f['id']+'.rgba')).read_bytes()
  assert hashlib.sha256(raw).hexdigest()==f['hash']
  if sys.argv[3]=='prepare':Image.frombytes('RGBA',(f['width'],f['height']),raw).save(root/(f['id']+'.png'))
  else:
   expected=Image.frombytes('RGBA',(f['width'],f['height']),raw).convert('RGB')
   for surface in ('native','browser'):
    actual=Image.open(root/(surface+'-'+f['id']+'.png')).convert('RGB')
    assert actual.size==expected.size and actual.tobytes()==expected.tobytes(),(surface,f['id'],'pixel mismatch')
 print(json.dumps({'workload':work,'stage':sys.argv[3],'exact':len(gallery)*(2 if sys.argv[3]!='prepare' else 1)}))
else:
 images=list(root.glob('native-*.png'))+list(root.glob('browser-*.png'))
 assert len(images)==14,len(images)
 for p in images:
  im=Image.open(p).convert('RGB');colors=im.getcolors(im.width*im.height);assert colors and len(colors)>=3 and 1-max(colors)[0]/(im.width*im.height)>.0005,(p,len(colors))
 # Independent per-frame entity-position witness: evaluate the final center-marker pass,
 # considering deterministic draw order and occlusion by the status text.
 replays=json.loads((root/'replay.json').read_text());markers=0;frames=0
 for replay in replays:
  for i in (30,180,359):
   state=replay['states'][i]
   path=root/('native-%s-%s-%s.png'%(replay['mode'],replay['seed'],state['tick']))
   im=Image.open(path).convert('RGB'); expected={}
   for e in state['entities']:
    color=(130,150,180)
    if e['type']=='ship':color=(255,161,0) if e['owner']=='p2' else (102,191,255)
    elif e['type']=='projectile':color=(253,249,0)
    x,y=int(e['x']),int(e['y'])
    for xx in range(x-1,x+2):
     for yy in range(y-1,y+2):
      if 0<=xx<im.width and 24<=yy<im.height:expected[(xx,yy)]=color
   assert expected,(path,'no eligible entity markers')
   wrong=[(xy,col,im.getpixel(xy)) for xy,col in expected.items() if im.getpixel(xy)!=col]
   assert not wrong,(path,'entity position/color mismatch',wrong[:3])
   markers+=len(expected);frames+=1
 print(json.dumps({'workload':work,'nonblank':len(images),'nativeFrames':frames,'entityMarkerPixels':markers,'scope':'native replay and browser actual input canvas'}))
