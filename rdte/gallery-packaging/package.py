"""Native MSI / macOS pkg qualification on disposable standard hosted runners only."""
from pathlib import Path
import sys,os,subprocess,hashlib,shutil,json,platform,plistlib
root=Path(sys.argv[1]).resolve();build=Path(sys.argv[2]).resolve();evidence=Path(sys.argv[3]).resolve()
windows=sys.platform=='win32';mac=sys.platform=='darwin'
assert windows or mac
def run(args,**kw):
 print('RUN',str(args[0]),flush=True)
 return subprocess.run([str(x) for x in args],check=True,timeout=120,**kw)
def sha(p):return hashlib.sha256(Path(p).read_bytes()).hexdigest()
def getrows(d):return [json.loads(x) for x in (d/'journal.jsonl').read_text().splitlines() if x.strip()]
def install_windows():
 wix=Path(os.environ.get('WIX','C:/Program Files (x86)/WiX Toolset v3.14/'))/'bin'
 assert (wix/'candle.exe').is_file() and (wix/'light.exe').is_file(),str(wix)
 dest=Path(os.environ['ProgramFiles'])/'SGF-R14-EvolutionGallery'
 assert not dest.exists(),str(dest)
 code='{710E0D59-EE02-41CA-B88F-50CDB8E33A41}'
 pkg=root/'gallery.msi'
 # Source files are relative to the build directory (no private or external payload).
 wxs=build/'gallery.wxs';wxs.write_text('''<?xml version="1.0" encoding="UTF-8"?>
<Wix xmlns="http://schemas.microsoft.com/wix/2006/wi"><Product Id="{710E0D59-EE02-41CA-B88F-50CDB8E33A41}" Name="SGF R14 Experimental Gallery" Language="1033" Version="0.3.0" Manufacturer="Experimental Qualification" UpgradeCode="{6B24BE98-3D71-464F-A880-AB119341A2C0}">
<Package InstallerVersion="500" Compressed="yes" InstallScope="perMachine" Platform="x64"/><MediaTemplate EmbedCab="yes"/>
<Directory Id="TARGETDIR" Name="SourceDir"><Directory Id="ProgramFiles64Folder"><Directory Id="INSTALLFOLDER" Name="SGF-R14-EvolutionGallery">
<Component Id="Application" Guid="{B888AD2E-2C9B-4A2C-99FE-7AAC2E716CC0}" Win64="yes"><File Id="Exe" Source="gallery.exe" KeyPath="yes"/><File Id="License" Source="reference.LICENSE"/></Component>
</Directory></Directory></Directory><Feature Id="Main" Level="1"><ComponentRef Id="Application"/></Feature></Product></Wix>''')
 run([wix/'candle.exe','-arch','x64','-out',build/'gallery.wixobj',wxs],cwd=build)
 run([wix/'light.exe','-out',pkg,build/'gallery.wixobj'],cwd=build)
 try:
  run(['msiexec.exe','/i',pkg,'/qn','/norestart','/L*v',evidence/'install.log'])
 except BaseException:
  subprocess.run(['msiexec.exe','/x',code,'/qn','/norestart'],timeout=120);raise
 def remove():
  run(['msiexec.exe','/x',code,'/qn','/norestart','/L*v',evidence/'uninstall.log']);assert not (dest/'gallery.exe').exists()
 return dest/'gallery.exe',pkg,remove
def install_mac():
 payload=root/'payload';app=payload/'SGF-R14-EvolutionGallery.app';contents=app/'Contents';exe=contents/'MacOS'/'gallery'
 exe.parent.mkdir(parents=True);(contents/'Resources').mkdir();shutil.copy2(build/'gallery',exe);shutil.copy2(build/'reference.LICENSE',contents/'Resources'/'reference.LICENSE')
 with (contents/'Info.plist').open('wb') as f:plistlib.dump(dict(CFBundleIdentifier='invalid.example.sgf.r14.gallery',CFBundleName='SGF R14 Evolution Gallery',CFBundleExecutable='gallery',CFBundlePackageType='APPL',CFBundleVersion='0.3.0',CFBundleShortVersionString='0.3.0',NSHighResolutionCapable=True),f)
 dest=Path('/Applications/SGF-R14-EvolutionGallery.app');assert not dest.exists()
 pkg=root/'gallery.pkg';run(['pkgbuild','--root',payload,'--identifier','invalid.example.sgf.r14.gallery','--version','0.3.0','--install-location','/Applications',pkg])
 with (evidence/'install.log').open('w') as f:run(['sudo','installer','-pkg',pkg,'-target','/'],stdout=f,stderr=subprocess.STDOUT)
 with (evidence/'pkg-info.txt').open('w') as f:run(['pkgutil','--pkg-info','invalid.example.sgf.r14.gallery'],stdout=f)
 def remove():
  # pkg has no generic uninstaller: remove only the verified newly installed app and forget its own receipt.
  run(['sudo','rm','-rf',str(dest)]);run(['sudo','pkgutil','--forget','invalid.example.sgf.r14.gallery']);assert not dest.exists()
 return dest/'Contents/MacOS/gallery',pkg,remove
exe,pkg,remove=install_windows() if windows else install_mac()
try:
 expected=build/('gallery.exe' if windows else 'gallery')
 assert exe.is_file() and sha(exe)==sha(expected),'installed payload identity'
 (evidence/'package.json').write_text(json.dumps({'os':platform.platform(),'architecture':platform.machine(),'packageSha256':sha(pkg),'installedSha256':sha(exe),'packageType':'MSI' if windows else 'pkg','unsigned':True}))
 rows=[];receipts=[]
 for engine in ('emblem','motif'):
  data=evidence/engine;data.mkdir()
  for phase,flag in [('first','--qualification-smoke'),('reopen','--qualification-reopen')]:
   with (data/(phase+'.log')).open('w') as log:run([exe,flag,engine,data],cwd=data,stdout=log,stderr=subprocess.STDOUT)
   events=getrows(data);ready=events[0];cap=next(x for x in events if x['event']=='capture');saved=next(x for x in events if x['event']=='save')
   assert all(x['code']=='ACCEPTED' for x in events if x['command'] is not None)
   assert saved['observation']==cap['observation'] and events[-1]['event']=='exit'
   if phase=='first':
    assert cap['observation']['state']['generation']==1;first=cap['observation']
   else:assert ready['observation']==first
   inspect=json.loads(subprocess.check_output([str(exe),'--inspect',engine,str(data/'session.json')],text=True,timeout=30));assert inspect==cap['observation']
   invalid=subprocess.run([str(exe),'--inspect','motif' if engine=='emblem' else 'emblem',str(data/'session.json')],capture_output=True,timeout=30);assert invalid.returncode==2
   result=run([build/('check.exe' if windows else 'check'),data/'capture-1.png',data/'render.png',cap['observation']['selectedHash']],capture_output=True,text=True)
   receipt=json.loads(result.stdout);receipts.append({'engine':engine,'phase':phase,**receipt});print(json.dumps(receipts[-1]),flush=True)
   (data/'capture-1.png').rename(data/(phase+'.png'));(data/'journal.jsonl').rename(data/(phase+'.jsonl'));rows.extend(events)
 (evidence/'all-observations.json').write_text(json.dumps(rows));(evidence/'gui-receipts.json').write_text(json.dumps(receipts))
finally:remove()
assert all((evidence/x/'session.json').is_file() for x in ('emblem','motif'))
print(json.dumps({'installedNativeGui':'PASS','engines':2,'actualProcessReopen':'PASS','screenshotCrops':4,'cliSameObservation':'PASS','crossEngineRefused':'PASS','uninstallUserDataRetained':'PASS','packageType':'MSI' if windows else 'pkg','inputScope':'scripted native dispatch, NOT actual OS keyboard'}))
