import json,subprocess,time,sys
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);binary=sys.argv[2];root.mkdir(parents=True,exist_ok=True)
def x(*a):subprocess.run(['xdotool',*a],check=True)
def tap(k):
 x('keydown',k);time.sleep(.18);x('keyup',k)
def rows():
 try:return [json.loads(v) for v in (root/'journal.jsonl').read_text().splitlines() if v.strip()]
 except (FileNotFoundError,json.JSONDecodeError):return []
def wait(fn):
 end=time.monotonic()+15
 while time.monotonic()<end:
  a=rows()
  if fn(a):return a
  if p.poll() is not None:raise AssertionError(('early exit',p.returncode,a[-1:]))
  time.sleep(.04)
 raise AssertionError(('deadline',rows()[-2:]))
def event(k,name):
 n=len(rows());tap(k);return next(r for r in wait(lambda a:any(q['event']==name for q in a[n:]))[n:] if r['event']==name)
def capture():
 c=event('F12','capture');im=Image.open(root/('capture-%d.png'%c['sequence'])).convert('RGB');assert im.size==(640,490)
 eligible=[e for e in c['state']['entities'] if e['kind']=='ship' and 2<=e['x']<638 and 2<=e['y']<418]
 assert eligible
 for e in eligible:assert im.getpixel((int(e['x']),int(e['y'])+50))==((102,191,255) if e['owner']=='p1' else (255,161,0)),e
 return c,len(eligible)
p=subprocess.Popen([binary,str(root)],cwd=root)
try:
 wait(lambda a:any(r['event']=='ready' for r in a))
 wid=subprocess.check_output(['xdotool','search','--sync','--onlyvisible','--name','Native Local Duel'],text=True,timeout=10).splitlines()[0];x('windowfocus','--sync',wid)
 markers=0
 for mode in ('arcade','inertial'):
  # Actual thrust/steer and opposite-player secondary fire before a clean match.
  n=len(rows());x('keydown','w');x('keydown','d');x('keydown','slash');time.sleep(.7);x('keyup','slash');x('keyup','d');x('keyup','w')
  a=wait(lambda a:any(r['mode']==mode and any(e['kind']=='ship' and e['owner']=='p1' and abs(e['vx'])+abs(e['vy'])>0 for e in r['state']['entities']) and any(e['kind']=='projectile' and e['owner']=='p2' for e in r['state']['entities']) for r in a[n:]))
  pause=event('p','pause');assert pause['paused'];time.sleep(.25);cap,k=capture();markers+=k;assert cap['state']==pause['state']
  r=event('r','restart');assert r['state']['tick']==0 and not r['paused']
  n=len(rows());x('keydown','space');time.sleep(1.2);x('keyup','space')
  a=wait(lambda a:any(r['mode']==mode and r['state']['gameOver'] and r['state']['Score']['p1']==500 and r['state']['Lives']['p2']==0 for r in a[n:]))
  c,k=capture();markers+=k;assert c['state']['gameOver']
  if mode=='arcade':
   r=event('m','mode');assert r['mode']=='inertial' and r['state']['tick']==0
 tap('Escape');p.wait(timeout=10);assert p.returncode==0
 rs=json.loads((root/'recordings.json').read_text());assert len(rs)==4
 for mode in ('arcade','inertial'):
  matches=[r for r in rs if r['Mode']==mode];assert len(matches)==2
  assert any(q['P1']['Thrust'] and q['P1']['Right'] for q in matches[0]['Inputs'])
  assert any(q['P2']['FireSecondary'] for q in matches[0]['Inputs'])
  assert matches[1]['States'][-1]['gameOver'] and matches[1]['States'][-1]['Score']['p1']==500
 print(json.dumps({'actualKeyboard':'PASS','modes':2,'pauseExact':'PASS','restart':'PASS','matchEnd':2,'recordings':4,'ticks':sum(len(r['Inputs']) for r in rs),'centerPixels':markers}))
finally:
 if p.poll() is None:p.terminate();p.wait(timeout=5)
