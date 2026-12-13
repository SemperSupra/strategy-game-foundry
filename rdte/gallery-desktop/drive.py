import json,subprocess,time,sys,hashlib
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);binary=sys.argv[2];root.mkdir(parents=True,exist_ok=True)
def tap(k):
 subprocess.run(['xdotool','keydown',k],check=True);time.sleep(.18);subprocess.run(['xdotool','keyup',k],check=True)
def rows(d):
 try:return [json.loads(v) for v in (d/'journal.jsonl').read_text().splitlines() if v.strip()]
 except (FileNotFoundError,json.JSONDecodeError):return []
def wait(d,p,fn):
 end=time.monotonic()+15
 while time.monotonic()<end:
  a=rows(d)
  if fn(a):return a
  if p.poll() is not None:raise AssertionError(('early exit',p.returncode,a[-1:]))
  time.sleep(.04)
 raise AssertionError(('deadline',rows(d)[-2:]))
def start(d,engine):
 d.mkdir(exist_ok=True);(d/'journal.jsonl').unlink(missing_ok=True)
 p=subprocess.Popen([binary,engine,str(d)],cwd=d)
 try:
  wait(d,p,lambda a:any(r['event']=='ready' for r in a))
  end=time.monotonic()+10
  while time.monotonic()<end:
   q=subprocess.run(['xdotool','search','--onlyvisible','--name','Native Evolution Gallery'],text=True,capture_output=True)
   if q.returncode==0 and q.stdout.strip():
    subprocess.run(['xdotool','windowfocus','--sync',q.stdout.splitlines()[0]],check=True);return p
   if p.poll() is not None:raise AssertionError('window exited')
   time.sleep(.08)
  raise AssertionError('window mapping deadline')
 except:
  if p.poll() is None:p.terminate();p.wait(timeout=5)
  raise
def event(d,p,k,name,code='ACCEPTED'):
 n=len(rows(d));tap(k);r=next(r for r in wait(d,p,lambda a:any(x['event']==name for x in a[n:]))[n:] if r['event']==name);assert r['code']==code,r;return r
def capture(d,p,tag):
 c=event(d,p,'F12','capture');im=Image.open(d/('capture-%d.png'%c['sequence'])).convert('RGBA');assert im.size==(640,450)
 assert hashlib.sha256(im.crop((16,80,400,296)).tobytes()).hexdigest()==c['observation']['selectedHash'];(d/('capture-%d.png'%c['sequence'])).rename(d/(tag+'.png'));return c
def stop(p):
 tap('Escape');p.wait(timeout=8);assert p.returncode==0
all_rows=[]
for engine in ('emblem','motif'):
 d=root/engine;p=start(d,engine)
 try:
  first=rows(d)[0];assert first['observation']['revision']==0
  captures=[capture(d,p,'initial')]
  event(d,p,'n','select');event(d,p,'e','edit');event(d,p,'k','pick')
  mutated=event(d,p,'m','mutate');captures.append(capture(d,p,'mutated'))
  undone=event(d,p,'u','undo');assert undone['observation']['state']!=mutated['observation']['state']
  saved=event(d,p,'s','save');raw=(d/'session.json').read_bytes()
  # A separate CLI process reads the exact durable session, not a GUI screenshot.
  inspected=json.loads(subprocess.check_output([binary,'--inspect',engine,str(d/'session.json')],text=True));assert inspected==saved['observation']
  assert subprocess.run([binary,'--inspect','motif' if engine=='emblem' else 'emblem',str(d/'session.json')],capture_output=True).returncode==2
  replay=event(d,p,'m','mutate');assert replay['observation']['state']==mutated['observation']['state']
  assert replay['observation']['selectedHash']==mutated['observation']['selectedHash']
  (d/'session.json').write_text('{"schema":"bad"}');bad=event(d,p,'l','load','REFUSED');assert bad['observation']==replay['observation'];(d/'session.json').write_bytes(raw)
  restored=event(d,p,'l','load');assert restored['observation']==saved['observation']
  stop(p);firstlog=rows(d);(d/'journal-first.json').write_text(json.dumps(firstlog))
  p=start(d,engine);assert rows(d)[0]['observation']==saved['observation']
  again=event(d,p,'m','mutate');assert again['observation']==replay['observation'];captures.append(capture(d,p,'reopened-mutation'))
  event(d,p,'n','select');event(d,p,'k','pick');g=event(d,p,'g','advance');assert g['observation']['state']['generation']==1;captures.append(capture(d,p,'evolved'))
  final=event(d,p,'s','save');stop(p);all_rows.extend(firstlog+rows(d))
  assert json.loads(subprocess.check_output([binary,'--inspect',engine,str(d/'session.json')],text=True))==final['observation']
  (d/'captures.json').write_text(json.dumps(captures))
 finally:
  if p.poll() is None:p.terminate();p.wait(timeout=5)
(root/'all-observations.json').write_text(json.dumps(all_rows))
print(json.dumps({'engines':2,'actualKeyboard':'PASS','saveFileProcessReopen':'PASS','undoRngReplay':'PASS','generationAdvance':'PASS','invalidSavePreserved':'PASS','cliSameObservation':'PASS','crossEngineRefused':'PASS','exactScreenshotCrops':8,'observations':len(all_rows)}))
