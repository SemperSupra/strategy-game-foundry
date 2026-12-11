import test from 'node:test';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {pathToFileURL} from 'node:url';
const {resolve} = await import(pathToFileURL(process.env.CEDAR_CORE));
const bytes = {shell:Buffer.from('generic shell'),model:Buffer.from('fixed model'),rich:Buffer.from('optional view')};
const artifacts = Object.entries(bytes).map(([id,b])=>({id,url:id+'.txt',size:b.length,sha256:createHash('sha256').update(b).digest('hex')}));
const policy = {admittedRelease:'synthetic-r2',admittedProfiles:['minimum','enhanced']};
const manifest={schema:1,release:'synthetic-r2',artifacts,components:[
{id:'base',requires:[],artifacts:['shell','model']},{id:'rich',requires:['base'],artifacts:['rich']}],
profiles:[{id:'enhanced',job:'preview',requires:['browser','rich-view'],roots:['rich']},{id:'minimum',job:'preview',requires:['browser'],roots:['base']}]};
const select=(host,extras={})=>resolve(manifest,{job:'preview',host,...policy,...extras});
test('minimum closure excludes optional payload',()=>{const p=select(['browser']);assert.equal(p.profile,'minimum');assert.deepEqual(p.artifacts.map(x=>x.id),['shell','model']);});
test('enhanced retains identical model identity',()=>{const a=select(['browser']),b=select(['browser','rich-view']);assert.equal(b.profile,'enhanced');assert.equal(a.artifacts[1].sha256,b.artifacts[1].sha256);assert.ok(b.materializedBytes>a.materializedBytes);});
test('explicit profile never falls back',()=>assert.throws(()=>select(['browser'],{profile:'enhanced'}),e=>e.code==='CAPABILITY'));
test('unadmitted release rejected',()=>assert.throws(()=>select(['browser'],{admittedRelease:'wrong'}),e=>e.code==='ADMISSION'));
test('enhanced capability cannot override admission',()=>assert.equal(select(['browser','rich-view'],{admittedProfiles:['minimum']}).profile,'minimum'));
test('missing artifact fails closed',()=>assert.throws(()=>resolve({...manifest,artifacts:artifacts.slice(0,2)},{job:'preview',host:['browser'],...policy}),e=>e.code==='REFERENCE'));
test('every selected artifact identity checked against actual bytes; altered input differs',()=>{for(const a of select(['browser','rich-view']).artifacts){assert.equal(createHash('sha256').update(bytes[a.id]).digest('hex'),a.sha256);assert.equal(bytes[a.id].length,a.size);}assert.notEqual(createHash('sha256').update('tamper').digest('hex'),artifacts[1].sha256);});
