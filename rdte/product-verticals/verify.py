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
 print(json.dumps({'workload':work,'nonblank':len(images),'scope':'native replay and browser actual input canvas'}))
