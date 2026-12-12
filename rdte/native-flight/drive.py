import json,subprocess,time,sys,os
from pathlib import Path
from PIL import Image
root=Path(sys.argv[1]);binary=sys.argv[2]
p=subprocess.Popen([binary,str(root)],cwd=root)
def rows():
 try:return [json.loads(x) for x in (root/'journal.jsonl').read_text().splitlines() if x.strip()]
 except (FileNotFoundError,json.JSONDecodeError):return []
def wait(fn):
 end=time.monotonic()+15
 while time.monotonic()<end:
  a=rows()
  if fn(a):return a
  if p.poll() is not None:raise AssertionError(('early process exit',p.returncode,a[-3:]))
  time.sleep(.05)
 raise AssertionError(('deadline',rows()[-3:]))
def x(*a):subprocess.run(['xdotool',*a],check=True)
def tap(key):
 x('keydown',key);time.sleep(.18);x('keyup',key)
try:
 wait(lambda a:any(r['event']=='ready' for r in a))
 wid=subprocess.check_output(['xdotool','search','--name','Native Flight Trainer'],text=True).splitlines()[0]
 x('windowfocus','--sync',wid)
 for mode in ('arcade','inertial'):
  before=len(rows());x('keydown','w');x('keydown','d');time.sleep(.65);x('keyup','d');x('keyup','w')
  a=wait(lambda a:any(r['mode']==mode and r['event']=='tick' and r['state']['thrusting'] and r['state']['steeringDirection']==1 for r in a[before:]))
  assert any(r['state']['vx']!=0 or r['state']['vy']!=0 for r in a[before:] if r['event']=='tick')
  tap('p');a=wait(lambda a:any(r['mode']==mode and r['event']=='pause' and r['paused'] for r in a[before:]));pause=next(r for r in reversed(a) if r['event']=='pause')
  x('keydown','w');time.sleep(.25);x('keyup','w');tap('F12')
  a=wait(lambda a:any(r['mode']==mode and r['event']=='capture' for r in a[before:]))
  cap=next(r for r in reversed(a) if r['event']=='capture');assert cap['paused'] and cap['ticks']==pause['ticks'] and cap['state']==pause['state']
  image=root/'trainer.png';im=Image.open(image).convert('RGB');assert im.size==(640,420) and im.getpixel((int(cap['state']['x']),int(cap['state']['y'])))==(255,161,0)
  image.rename(root/(mode+'.png'))
  tap('r');wait(lambda a:any(r['event']=='restart' and r['mode']==mode and r['ticks']==0 and not r['paused'] for r in a[before:]))
  if mode=='arcade':
   tap('m');wait(lambda a:any(r['event']=='mode' and r['mode']=='inertial' and r['ticks']==0 for r in a))
 tap('Escape');p.wait(timeout=10);assert p.returncode==0
 print(json.dumps({'actualNativeKeyboard':'PASS','modes':2,'pauseState':'PASS','restart':'PASS','centerPixels':2,'scope':'live native flight trainer; not full combat match'}))
finally:
 if p.poll() is None:p.terminate();p.wait(timeout=5)
