import json,subprocess,time,sys,os
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);binary=sys.argv[2];root.mkdir(parents=True,exist_ok=True)
def x(*a):subprocess.run(['xdotool',*a],check=True)
def tap(k):
 x('keydown',k);time.sleep(.18);x('keyup',k)
def rows():
 try:return [json.loads(v) for v in (root/'journal.jsonl').read_text().splitlines() if v.strip()]
 except (FileNotFoundError,json.JSONDecodeError):return []
def wait(fn,p):
 end=time.monotonic()+15
 while time.monotonic()<end:
  a=rows()
  if fn(a):return a
  if p.poll() is not None:raise AssertionError(('early exit',p.returncode,a[-2:]))
  time.sleep(.04)
 raise AssertionError(('deadline',rows()[-2:]))
def event(k,name,p):
 before=len(rows());tap(k);return next(r for r in wait(lambda a:any(r['event']==name for r in a[before:]),p)[before:] if r['event']==name)
def start():
 # Never let the previous process's ready receipt satisfy a fresh launch.
 (root/'journal.jsonl').unlink(missing_ok=True)
 p=subprocess.Popen([binary,str(root)],cwd=root)
 try:
  wait(lambda a:any(r['event']=='ready' for r in a),p)
  end=time.monotonic()+10
  while time.monotonic()<end:
   q=subprocess.run(['xdotool','search','--onlyvisible','--name','Native Emblem Gallery'],text=True,capture_output=True)
   if q.returncode==0 and q.stdout.strip():
    wid=q.stdout.splitlines()[0];x('windowfocus','--sync',wid);return p
   if p.poll() is not None:raise AssertionError(('early window exit',p.returncode))
   time.sleep(.08)
  raise AssertionError('window mapping deadline')
 except:
  if p.poll() is None:p.terminate();p.wait(timeout=5)
  raise
captures=[];p=start()
try:
 initial=rows()[0];assert initial['session']['selected']==0
 captures.append(event('F12','capture',p))
 n=event('n','next',p);assert n['session']['selected']==1 and n['session']['revision']==1
 captures.append(event('F12','capture',p))
 e=event('e','edit',p);assert e['session']['cases'][1]['Genome'][4]==n['session']['cases'][1]['Genome'][4]+1024
 captures.append(event('F12','capture',p))
 m=event('m','mutate',p);assert m['session']['cases'][1]['Genome']!=e['session']['cases'][1]['Genome']
 captures.append(event('F12','capture',p))
 u=event('u','undo',p);assert u['session']==e['session'] and u['sha256']==e['sha256']
 saved=event('s','saved',p);assert saved['session']==e['session']
 event('n','next',p);r=event('l','restored',p);assert r['session']==saved['session'] and r['sha256']==saved['sha256']
 path=root/'session.json';raw=path.read_bytes();path.write_text('{"bad":1}')
 bad=event('l','load-refused',p);assert bad['session']==saved['session'] and bad['sha256']==saved['sha256'];path.write_bytes(raw)
 tap('Escape');p.wait(timeout=8);assert p.returncode==0
 (root/'journal-first.jsonl').write_bytes((root/'journal.jsonl').read_bytes())
 p=start();assert rows()[0]['session']==saved['session'] and rows()[0]['sha256']==saved['sha256']
 tap('Escape');p.wait(timeout=8);assert p.returncode==0
 for c in captures:
  im=Image.open(root/('capture-%d.png'%c['sequence'])).convert('RGBA');assert im.size==(640,420)
  import hashlib
  b=im.crop((16,80,400,296)).tobytes();assert hashlib.sha256(b).hexdigest()==c['sha256'],c['sequence']
 (root/'captures.json').write_text(json.dumps(captures))
 print(json.dumps({'actualNativeKeyboard':'PASS','captures':len(captures),'pixelExact':len(captures),'selection':'PASS','edit':'PASS','mutation':'PASS','undo':'PASS','saveReload':'PASS','processReopen':'PASS','invalidSavePreserved':'PASS'}))
finally:
 if p.poll() is None:p.terminate();p.wait(timeout=5)
