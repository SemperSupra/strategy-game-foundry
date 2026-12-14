"""Windows native renderer treatments; diagnostic only, never bypass a venue restriction."""
from pathlib import Path
import sys,os,subprocess,hashlib,json,ctypes
from ctypes import wintypes
root=Path(sys.argv[1]).resolve();build=Path(sys.argv[2]).resolve();ev=Path(sys.argv[3]).resolve()
assert sys.platform=='win32'
def run(args,**kw):
 return subprocess.run([str(x) for x in args],timeout=120,**kw)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
# Read-only venue diagnostics, no changes to desktop/session/access settings.
u=ctypes.WinDLL('user32',use_last_error=True);k=ctypes.WinDLL('kernel32',use_last_error=True)
u.GetProcessWindowStation.restype=wintypes.HANDLE
u.GetUserObjectInformationW.argtypes=[wintypes.HANDLE,ctypes.c_int,ctypes.c_void_p,wintypes.DWORD,ctypes.POINTER(wintypes.DWORD)]
u.OpenInputDesktop.argtypes=[wintypes.DWORD,wintypes.BOOL,wintypes.DWORD];u.OpenInputDesktop.restype=wintypes.HANDLE
u.CloseDesktop.argtypes=[wintypes.HANDLE]
station=u.GetProcessWindowStation();name=ctypes.create_unicode_buffer(256);need=wintypes.DWORD()
stationName=name.value if u.GetUserObjectInformationW(station,2,name,ctypes.sizeof(name),ctypes.byref(need)) else None
desk=u.OpenInputDesktop(0,False,1);desktopError=ctypes.get_last_error() if not desk else 0
if desk:u.CloseDesktop(desk)
sid=wintypes.DWORD();k.ProcessIdToSessionId(os.getpid(),ctypes.byref(sid))
venue={'sessionId':sid.value,'windowStation':stationName,'inputDesktopReadable':bool(desk),'inputDesktopError':desktopError}
print(json.dumps({'venue':venue}),flush=True);(ev/'windows-venue.json').write_text(json.dumps(venue))
# Do not assume a GUI failure means the compiled domain or packaged file is invalid.
results=[]
for name,tag in [('gl33',None),('gl11','opengl11')]:
 binary=build/(name+'.exe')
 cmd=['go','build','-trimpath','-o',binary]
 if tag:cmd+=['-tags',tag]
 cmd+=['session.go','ga.go','desktop.go']
 q=run(cmd,cwd=build,capture_output=True,text=True);(ev/(name+'-build.log')).write_text(q.stdout+q.stderr)
 if q.returncode:print(q.stdout+q.stderr);raise SystemExit('build failure '+name)
 d=ev/name;d.mkdir()
 save=d/'session.json';save.write_text(json.dumps({'schema':'sgf.gallery.v2','engine':'emblem','seed':42,'commands':[]}))
 q=run([binary,'--inspect','emblem',save],capture_output=True,text=True);(d/'cli.log').write_text(q.stdout+q.stderr)
 assert q.returncode==0,(name,q.returncode,q.stderr)
 initial=json.loads(q.stdout);assert initial['engine']=='emblem' and initial['revision']==0
 # Both builds have identical accepted core, same input and same actual drawing loop.
 try:
  with (d/'gui.log').open('w',encoding='utf-8') as log:
   q=run([binary,'--qualification-smoke','emblem',d],cwd=d,stdout=log,stderr=subprocess.STDOUT)
  code=q.returncode
 except subprocess.TimeoutExpired:code='TIMEOUT'
 log=(d/'gui.log').read_text(encoding='utf-8',errors='replace')
 print('GUI_LOG',name,log[-6000:],flush=True)
 row={'treatment':name,'tag':tag or 'default','binarySha256':sha(binary),'initial':initial,'cli':'PASS','exitCode':code,'gui':'FAIL','reason':'process did not complete'}
 if code==0:
  try:
   events=[json.loads(x) for x in (d/'journal.jsonl').read_text().splitlines() if x.strip()];assert events[0]['observation']==initial
   cap=next(x for x in events if x['event']=='capture')
   assert events[-1]['event']=='exit' and cap['observation']['state']['generation']==1
   assert all(x['code']=='ACCEPTED' for x in events if x['command'] is not None)
   q=run([build/'check.exe',d/'capture-1.png',d/'render.png',cap['observation']['selectedHash']],capture_output=True,text=True)
   assert q.returncode==0,q.stdout+q.stderr
   receipt=json.loads(q.stdout)
   q=run([binary,'--inspect','emblem',save],capture_output=True,text=True);assert q.returncode==0 and json.loads(q.stdout)==cap['observation']
   row.update(gui='PASS',reason='native window and exact screenshot/CLI witness',capture=receipt,final=cap['observation'])
  except Exception as e:row['reason']='post-launch oracle: '+str(e)
 results.append(row);print(json.dumps({k:v for k,v in row.items() if k not in ('initial','final')}),flush=True)
 binary.unlink()
assert results[0]['initial']==results[1]['initial'],'same-core observation drift'
(ev/'diagnostic.json').write_text(json.dumps({'venue':venue,'results':results},indent=2))
# Qualification of the experiment means two interpretable receipts, not that both GUI treatments pass.
print(json.dumps({'diagnostic':'COMPLETE','cliPass':sum(r['cli']=='PASS' for r in results),'guiPass':sum(r['gui']=='PASS' for r in results),'treatments':[{'treatment':r['treatment'],'gui':r['gui'],'exitCode':r['exitCode'],'reason':r['reason']} for r in results]}))
