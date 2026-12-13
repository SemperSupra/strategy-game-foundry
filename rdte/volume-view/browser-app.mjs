import '@kitware/vtk.js/Rendering/Profiles/Volume';
import vtkFullScreenRenderWindow from '@kitware/vtk.js/Rendering/Misc/FullScreenRenderWindow';
import vtkImageData from '@kitware/vtk.js/Common/DataModel/ImageData';
import vtkDataArray from '@kitware/vtk.js/Common/Core/DataArray';
import vtkVolume from '@kitware/vtk.js/Rendering/Core/Volume';
import vtkVolumeMapper from '@kitware/vtk.js/Rendering/Core/VolumeMapper';
import vtkColorTransferFunction from '@kitware/vtk.js/Rendering/Core/ColorTransferFunction';
import vtkPiecewiseFunction from '@kitware/vtk.js/Common/DataModel/PiecewiseFunction';
import vtkPlane from '@kitware/vtk.js/Common/DataModel/Plane';
const f=await (await fetch('/oriented.json')).json(),d=f.dims,s=f.spacing,o=f.origin,c=f.clipCenter;
const require=(v,m)=>{if(!v)throw Error(m)};
const eq=(a,b)=>a.length===b.length&&a.every((x,i)=>Math.abs(x-b[i])<1e-8);
const hex=async a=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',a)),x=>x.toString(16).padStart(2,'0')).join('');
const image=vtkImageData.newInstance();image.setDimensions(...d);image.setSpacing(...s);image.setOrigin(...o);image.setDirection(...f.directionColumns);
const labels=Uint8Array.from(f.labels),scalar=Uint8Array.from(f.scalars);
image.getPointData().setScalars(vtkDataArray.newInstance({name:'labels',values:labels,numberOfComponents:1}));
image.getPointData().addArray(vtkDataArray.newInstance({name:'field',values:scalar,numberOfComponents:1}));
const counts=[[0,0,0,0],[0,0,0,0]];
for(let k=0;k<d[2];k++)for(let j=0;j<d[1];j++)for(let i=0;i<d[0];i++){
 const idx=i+d[0]*(j+d[1]*k),w=image.indexToWorld([i,j,k]),expected=[o[0]-j*s[1],o[1]+i*s[0],o[2]+k*s[2]];
 require(eq(w,expected),'world coordinate '+idx);require(eq(image.worldToIndex(w),[i,j,k]),'inverse '+idx);
 require(image.computeOffsetIndex([i,j,k])===idx,'storage offset '+idx);
 if(w[0]>=c[0]-1e-8)counts[0][labels[idx]]++;if(w[0]<=c[0]+1e-8)counts[1][labels[idx]]++;
}
require(JSON.stringify(counts)===JSON.stringify(f.halfCounts),'half counts');
const full=vtkFullScreenRenderWindow.newInstance({background:[0,0,0],defaultViewAPI:'WebGL'});
const renderer=full.getRenderer(),win=full.getRenderWindow(),mapper=vtkVolumeMapper.newInstance();
mapper.setInputData(image);mapper.setSampleDistance(.35);if(mapper.setAutoAdjustSampleDistances)mapper.setAutoAdjustSampleDistances(false);
const ctf=vtkColorTransferFunction.newInstance(),otf=vtkPiecewiseFunction.newInstance();
for(const [i,col,a] of [[0,[0,0,0],0],[1,[1,.55,.18],.48],[2,[.1,.75,1],.7],[3,[1,.15,.25],.95]]){ctf.addRGBPoint(i,...col);otf.addPoint(i,a);}
const vol=vtkVolume.newInstance();vol.setMapper(mapper);const prop=vol.getProperty();prop.setRGBTransferFunction(0,ctf);prop.setScalarOpacity(0,otf);prop.setInterpolationTypeToNearest();prop.setShade(false);prop.setScalarOpacityUnitDistance(0,1.0);
renderer.addVolume(vol);const cam=renderer.getActiveCamera();cam.setParallelProjection(true);cam.setPosition(c[0],c[1],c[2]+100);cam.setFocalPoint(...c);cam.setViewUp(0,1,0);cam.setParallelScale(12);renderer.resetCameraClippingRange();
const initialLabels=await hex(labels),initialScalar=await hex(scalar);
window.stage=async name=>{
 mapper.removeAllClippingPlanes();
 if(name!=='full'&&name!=='restored'){const plane=vtkPlane.newInstance();plane.setNormal(...(name==='negative'?[-1,0,0]:[1,0,0]));plane.setOrigin(...(name==='empty'?[c[0]+100,c[1],c[2]]:c));mapper.addClippingPlane(plane);}
 for(let i=0;i<4;i++){win.render();await new Promise(requestAnimationFrame);}
 const gl=document.querySelector('canvas').getContext('webgl2');require(gl,'WebGL2 required');gl.finish();
 require(await hex(labels)===initialLabels&&await hex(scalar)===initialScalar,'input mutated');
 const ext=gl.getExtension('WEBGL_debug_renderer_info');return {backend:ext?gl.getParameter(ext.UNMASKED_RENDERER_WEBGL):gl.getParameter(gl.RENDERER),points:labels.length,forwardInverse:labels.length,halfCounts:counts,labelSha256:initialLabels,scalarSha256:initialScalar,sourceUnchanged:true};
};
window.ready=true;
