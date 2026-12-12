"""Original synthetic geometric instrument, not human or proprietary anatomy."""
import json,struct,hashlib,sys,math
from pathlib import Path
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
# Asymmetric, anisotropic, overlapping nested synthetic fields. x varies fastest.
dims=(24,20,16); spacing=(0.7,1.1,1.8); origin=(-8.0,-11.0,2.0)
labels=[]; scalars=[]
for z in range(dims[2]):
 for y in range(dims[1]):
  for x in range(dims[0]):
   q=((x-11)/9)**2+((y-9)/7)**2+((z-7)/5)**2
   label=0 if q>1 else (3 if ((x-12)/3)**2+((y-8)/3)**2+((z-6)/2)**2<=1 else (2 if q<0.44 else 1))
   labels.append(label);scalars.append((x*3+y*5+z*7)%251)
def offset(i,j,k):return i+dims[0]*(j+dims[1]*k)
samples=[(0,0,0),(11,9,7),(12,8,6),(4,9,7),(11,9,11),(23,19,15)]
expected=dict(dims=dims,spacing=spacing,origin=origin,counts=[labels.count(i) for i in range(4)],samples=[dict(ijk=q,label=labels[offset(*q)],scalar=scalars[offset(*q)],world=[origin[a]+q[a]*spacing[a] for a in range(3)]) for q in samples])
(out/'volume.json').write_text(json.dumps(dict(**expected,labels=labels,scalars=scalars),separators=(',',':')))
extent=' '.join(str(x) for n in dims for x in (0,n-1));sp=' '.join(map(str,spacing));org=' '.join(map(str,origin))
(out/'phantom.vti').write_text(f'<VTKFile type="ImageData" version="1.0" byte_order="LittleEndian"><ImageData WholeExtent="{extent}" Origin="{org}" Spacing="{sp}"><Piece Extent="{extent}"><PointData Scalars="labels"><DataArray type="UInt8" Name="labels" format="ascii">{" ".join(map(str,labels))}</DataArray><DataArray type="UInt8" Name="field" format="ascii">{" ".join(map(str,scalars))}</DataArray></PointData><CellData/></Piece></ImageData></VTKFile>')
# GLB two-joint instrument with one morph target and animation channels for bone translation and morph weights.
buf=bytearray();views=[];access=[]
def add(values,fmt,type_,component,count,minimum=None,maximum=None,target=None):
 while len(buf)%4:buf.append(0)
 data=struct.pack('<'+fmt*len(values),*values);start=len(buf);buf.extend(data)
 v=dict(buffer=0,byteOffset=start,byteLength=len(data))
 if target:v['target']=target
 views.append(v);a=dict(bufferView=len(views)-1,componentType=component,count=count,type=type_)
 if minimum is not None:a['min']=minimum
 if maximum is not None:a['max']=maximum
 access.append(a);return len(access)-1
pos=[(-.35,0,0),(.35,0,0),(-.35,1,0),(.35,1,0),(-.35,2,0),(.35,2,0)]
flat=lambda xs:[n for x in xs for n in x]
pa=add(flat(pos),'f','VEC3',5126,6,[-.35,0,0],[.35,2,0],34962)
na=add([0,0,1]*6,'f','VEC3',5126,6,target=34962)
# Distinct per-vertex color witness: a flat, uniformly lit material can validly produce only two image colors.
# Retain the predeclared image oracle; this treatment makes gradient/attribute rendering independently observable.
co=add(flat([(1.,.2,.1),(.1,1.,.2),(.2,.3,1.),(1.,.8,.1),(.8,.1,1.),(.1,1.,1.)]),'f','VEC3',5126,6,target=34962)
jo=add(flat([(0,0,0,0)]*2+[(0,1,0,0)]*2+[(1,0,0,0)]*2),'H','VEC4',5123,6,target=34962)
we=add(flat([(1.,0,0,0)]*2+[(.5,.5,0,0)]*2+[(1.,0,0,0)]*2),'f','VEC4',5126,6,target=34962)
ix=add([0,1,2,1,3,2,2,3,4,3,5,4],'H','SCALAR',5123,12,[0],[5],34963)
mo=add(flat([(0,0,0)]*4+[(0,.4,.15)]*2),'f','VEC3',5126,6,[0,0,0],[0,.4,.15],34962)
identity=[1,0,0,0,0,1,0,0,0,0,1,0,0,0,0,1]
second=identity.copy();second[13]=-1
ib=add(identity+second,'f','MAT4',5126,2)
tm=add([0.,1.],'f','SCALAR',5126,2,[0],[1])
tr=add([0,1,0,.5,1,0],'f','VEC3',5126,2)
mw=add([0.,1.],'f','SCALAR',5126,2)
doc=dict(asset=dict(version='2.0',generator='original synthetic instrument'),scene=0,scenes=[dict(nodes=[0,2])],nodes=[dict(name='root_joint',children=[1]),dict(name='tip_joint',translation=[0,1,0]),dict(name='instrument',mesh=0,skin=0,weights=[0])],skins=[dict(joints=[0,1],inverseBindMatrices=ib,skeleton=0)],meshes=[dict(weights=[0],extras=dict(targetNames=['extension']),primitives=[dict(attributes=dict(POSITION=pa,NORMAL=na,COLOR_0=co,JOINTS_0=jo,WEIGHTS_0=we),indices=ix,material=0,targets=[dict(POSITION=mo)])])],materials=[dict(doubleSided=True,pbrMetallicRoughness=dict(baseColorFactor=[1,1,1,1],metallicFactor=0,roughnessFactor=1))],animations=[dict(name='bend_extend',samplers=[dict(input=tm,output=tr,interpolation='LINEAR'),dict(input=tm,output=mw,interpolation='LINEAR')],channels=[dict(sampler=0,target=dict(node=1,path='translation')),dict(sampler=1,target=dict(node=2,path='weights'))])],buffers=[dict(byteLength=len(buf))],bufferViews=views,accessors=access)
raw=json.dumps(doc,separators=(',',':')).encode();raw+=b' '*((-len(raw))%4);buf+=b'\0'*((-len(buf))%4)
glb=struct.pack('<4sII',b'glTF',2,12+8+len(raw)+8+len(buf))+struct.pack('<I4s',len(raw),b'JSON')+raw+struct.pack('<I4s',len(buf),b'BIN\0')+buf
(out/'instrument.glb').write_bytes(glb)
print(json.dumps(dict(dims=dims,counts=expected['counts'],volume_sha256=hashlib.sha256((out/'phantom.vti').read_bytes()).hexdigest(),glb_sha256=hashlib.sha256(glb).hexdigest())))
