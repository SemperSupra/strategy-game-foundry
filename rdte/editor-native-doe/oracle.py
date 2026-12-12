import json,sys,hashlib,random,subprocess
from pathlib import Path
p=Path(sys.argv[1]);f=json.loads((p/'volume.json').read_text())
src=dict(revision=0,labels=f['labels']);commands=[];rng=random.Random(42);rev=0
for i in range(180):
 idx=rng.randrange(len(src['labels']));value=rng.randrange(4);expected=rev
 if i%7==0:expected=rev-1
 elif i%11==0:idx=len(src['labels'])
 else:rev+=1
 commands.append(dict(expected=expected,index=idx,value=value))
inp=dict(source=src,commands=commands);(p/'commands.json').write_text(json.dumps(inp,separators=(',',':')))
labels=src['labels'].copy();rev=0;events=[]
for c in commands:
 if c['expected']!=rev:code='STALE'
 elif not(0<=c['index']<len(labels) and 0<=c['value']<=3):code='BOUNDS'
 else:labels[c['index']]=c['value'];rev+=1;code='ACCEPTED'
 events.append(dict(code=code,revision=rev))
state=dict(revision=rev,labels=labels);raw=json.dumps(state,separators=(',',':')).encode();expect=dict(source=state,events=events,sha256=hashlib.sha256(raw).hexdigest())
(p/'expected.json').write_text(json.dumps(expect,separators=(',',':')))
actual=json.loads(subprocess.check_output([str(p/'editcore'),(p/'commands.json').read_text()],text=True));assert actual==expect
(p/'native.json').write_text(json.dumps(actual,separators=(',',':')))
print(json.dumps(dict(commands=len(commands),accepted=rev,refused=len(commands)-rev,sha256=expect['sha256'],native='PASS')))
