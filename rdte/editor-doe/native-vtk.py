"""Actual native VTK C++ library via Python qualification harness, not product runtime."""
import json,sys,math,time
from pathlib import Path
import vtk
from vtk.util.numpy_support import vtk_to_numpy
import numpy as np
root=Path(sys.argv[1]);f=json.loads((root/'volume.json').read_text())
reader=vtk.vtkXMLImageDataReader();reader.SetFileName(str(root/'phantom.vti'));reader.Update();image=reader.GetOutput()
assert list(image.GetDimensions())==f['dims']
assert np.allclose(image.GetSpacing(),f['spacing'],rtol=0,atol=1e-10)
assert np.allclose(image.GetOrigin(),f['origin'],rtol=0,atol=1e-10)
labels=vtk_to_numpy(image.GetPointData().GetArray('labels'));field=vtk_to_numpy(image.GetPointData().GetArray('field'))
assert np.array_equal(labels,f['labels']) and np.array_equal(field,f['scalars'])
assert np.bincount(labels,minlength=4).tolist()==f['counts']
for s in f['samples']:
 i,j,k=s['ijk'];idx=i+f['dims'][0]*(j+f['dims'][1]*k)
 assert int(labels[idx])==s['label'] and int(field[idx])==s['scalar']
 assert np.allclose(image.GetPoint(idx),s['world'],atol=1e-10)
# Edit a copy and serialize; verify exact one-voxel delta, no authoritative input mutation.
copy=vtk.vtkImageData();copy.DeepCopy(image);dest=vtk_to_numpy(copy.GetPointData().GetArray('labels'));index=next(i for i,x in enumerate(f['labels']) if x==3);dest[index]=2;copy.GetPointData().GetArray('labels').Modified()
writer=vtk.vtkXMLImageDataWriter();writer.SetFileName(str(root/'edited.vti'));writer.SetInputData(copy);assert writer.Write()==1
rr=vtk.vtkXMLImageDataReader();rr.SetFileName(str(root/'edited.vti'));rr.Update();after=vtk_to_numpy(rr.GetOutput().GetPointData().GetArray('labels'))
assert np.flatnonzero(after!=labels).tolist()==[index] and after[index]==2 and labels[index]==3
assert rr.GetOutput().GetOrigin()==image.GetOrigin() and rr.GetOutput().GetSpacing()==image.GetSpacing()
# Actual native visualization: discrete per-label surfaces, independent extraction witness.
ren=vtk.vtkRenderer();ren.SetBackground(.04,.06,.09)
colors=[(.6,.4,.2),(.2,.6,.8),(.95,.3,.2)]
counts={}
for label in (1,2,3):
 start=time.perf_counter();mc=vtk.vtkDiscreteMarchingCubes();mc.SetInputData(image);mc.SetValue(0,label);mc.Update();poly=mc.GetOutput();assert poly.GetNumberOfCells()>0
 counts[str(label)]={'triangles':poly.GetNumberOfCells(),'extract_ms':(time.perf_counter()-start)*1000}
 mapper=vtk.vtkPolyDataMapper();mapper.SetInputData(poly);mapper.ScalarVisibilityOff()
 actor=vtk.vtkActor();actor.SetMapper(mapper);actor.GetProperty().SetColor(*colors[label-1]);actor.GetProperty().SetOpacity([.18,.45,1.][label-1]);ren.AddActor(actor)
win=vtk.vtkRenderWindow();win.SetOffScreenRendering(1);win.AddRenderer(ren);win.SetSize(640,480);ren.ResetCamera();ren.GetActiveCamera().Azimuth(35);ren.GetActiveCamera().Elevation(20);ren.ResetCameraClippingRange()
win.Render();cap=vtk.vtkWindowToImageFilter();cap.SetInput(win);cap.ReadFrontBufferOff();cap.Update()
png=vtk.vtkPNGWriter();png.SetFileName(str(root/'vtk-surface.png'));png.SetInputConnection(cap.GetOutputPort());png.Write()
# Sample label at physical position independently, and produce orthogonal slices without changing source.
slices={}
for axis in range(3):
 ijk=[d//2 for d in f['dims']];arr=labels.reshape(f['dims'][2],f['dims'][1],f['dims'][0]);plane=np.take(arr,ijk[axis],axis=2-axis);slices[str(axis)]=np.bincount(plane.ravel(),minlength=4).tolist()
result=dict(vtk=vtk.vtkVersion.GetVTKVersion(),points=image.GetNumberOfPoints(),counts=f['counts'],spacing=f['spacing'],origin=f['origin'],voxel_volume=math.prod(f['spacing']),labels_exact=True,scalar_exact=True,edit_delta=1,source_unchanged=True,physical_samples=len(f['samples']),slices=slices,surface=counts,scope='native VTK data and synthetic surface render, not FEM/anatomical validation')
(root/'vtk-receipt.json').write_text(json.dumps(result,indent=2));print(json.dumps(result))
