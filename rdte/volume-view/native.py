"""Native VTK GPU volume mapper via Python test harness; actual Mesa software GPU."""
import json,sys,math,hashlib
from pathlib import Path
import vtk
from vtk.util.numpy_support import vtk_to_numpy
import numpy as np
p=Path(sys.argv[1]);f=json.loads((p/'oriented.json').read_text());d=f['dims'];o=f['origin'];s=f['spacing']
reader=vtk.vtkXMLImageDataReader();reader.SetFileName(str(p/'phantom.vti'));reader.Update();image=reader.GetOutput()
image.SetDirectionMatrix(*f['directionRows'])
labels=vtk_to_numpy(image.GetPointData().GetArray('labels'));field=vtk_to_numpy(image.GetPointData().GetArray('field'))
assert np.array_equal(labels,f['labels']) and np.array_equal(field,f['scalars'])
counts=[[0]*4,[0]*4]
for k in range(d[2]):
 for j in range(d[1]):
  for i in range(d[0]):
   idx=i+d[0]*(j+d[1]*k);w=image.GetPoint(idx);expected=[o[0]-j*s[1],o[1]+i*s[0],o[2]+k*s[2]]
   assert np.allclose(w,expected,rtol=0,atol=1e-8),(idx,w,expected)
   inverse=[0.0]*3;image.TransformPhysicalPointToContinuousIndex(w,inverse);assert np.allclose(inverse,[i,j,k],rtol=0,atol=1e-8)
   if w[0]>=f['clipCenter'][0]-1e-8:counts[0][int(labels[idx])]+=1
   if w[0]<=f['clipCenter'][0]+1e-8:counts[1][int(labels[idx])]+=1
assert counts==f['halfCounts'],counts
mapper=vtk.vtkGPUVolumeRayCastMapper();mapper.SetInputData(image);mapper.SetSampleDistance(.35);mapper.SetAutoAdjustSampleDistances(False)
if hasattr(mapper,'SetUseJittering'):mapper.SetUseJittering(False)
ctf=vtk.vtkColorTransferFunction();otf=vtk.vtkPiecewiseFunction()
for i,c,a in [(0,(0,0,0),0),(1,(1,.55,.18),.48),(2,(.1,.75,1),.7),(3,(1,.15,.25),.95)]:
 ctf.AddRGBPoint(i,*c);otf.AddPoint(i,a)
prop=vtk.vtkVolumeProperty();prop.SetColor(ctf);prop.SetScalarOpacity(otf);prop.SetInterpolationTypeToNearest();prop.ShadeOff();prop.SetScalarOpacityUnitDistance(1.0)
volume=vtk.vtkVolume();volume.SetMapper(mapper);volume.SetProperty(prop)
ren=vtk.vtkRenderer();ren.SetBackground(0,0,0);ren.AddVolume(volume);win=vtk.vtkRenderWindow();win.SetOffScreenRendering(1);win.SetMultiSamples(0);win.SetSize(640,480);win.AddRenderer(ren)
c=f['clipCenter'];cam=ren.GetActiveCamera();cam.ParallelProjectionOn();cam.SetPosition(c[0],c[1],c[2]+100);cam.SetFocalPoint(*c);cam.SetViewUp(0,1,0);cam.SetParallelScale(12);ren.ResetCameraClippingRange()
def render(name,normal=None,origin=None):
 mapper.RemoveAllClippingPlanes()
 if normal:
  plane=vtk.vtkPlane();plane.SetNormal(*normal);plane.SetOrigin(*origin);mapper.AddClippingPlane(plane)
 win.Render();cap=vtk.vtkWindowToImageFilter();cap.SetInput(win);cap.ReadFrontBufferOff();cap.Update();writer=vtk.vtkPNGWriter();writer.SetFileName(str(p/('native-'+name+'.png')));writer.SetInputConnection(cap.GetOutputPort());writer.Write()
for name,normal,origin in [('full',None,None),('positive',(1,0,0),c),('negative',(-1,0,0),c),('empty',(1,0,0),(c[0]+100,c[1],c[2])),('restored',None,None)]:render(name,normal,origin)
assert np.array_equal(labels,f['labels']) and np.array_equal(field,f['scalars'])
result=dict(backend=mapper.GetClassName(),vtk=vtk.vtkVersion.GetVTKVersion(),points=len(labels),forwardInverse=len(labels),halfCounts=counts,labelSha256=hashlib.sha256(labels.tobytes()).hexdigest(),scalarSha256=hashlib.sha256(field.tobytes()).hexdigest(),clipStates=5,sourceUnchanged=True)
(p/'native-receipt.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
(p/'native-renderer.txt').write_text(win.ReportCapabilities())
