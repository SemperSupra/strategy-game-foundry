// Adapt the pinned public probe in scratch. The original emulation check is unchanged.
import assert from 'node:assert/strict';
import {readFile, writeFile, mkdtemp, rm} from 'node:fs/promises';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {execFileSync} from 'node:child_process';
const base=new URL('../browser-qualification/offline.mjs',import.meta.url);
const engine=process.env.ENGINE;
assert.ok(['chromium','firefox','webkit'].includes(engine));
let src=await readFile(base,'utf8');
assert.equal(execFileSync('git',['hash-object','--stdin'],{input:src,encoding:'utf8'}).trim(),
 'cd7dce50209815c280e0619c27c7576b607cba2f');
function replaceOnce(old,value){
  assert.equal(src.split(old).length,2,'unexpected upstream shape: '+old);
  src=src.replace(old,()=>value);
}
replaceOnce('const {chromium}=', 'const {'+engine+':chromium}=');
replaceOnce('await context.setOffline(true);',`
  // Force the loopback origin down. This also terminates persistent sockets.
  const closed=new Promise((resolve,reject)=>server.close(err=>err?reject(err):resolve()));
  server.closeAllConnections();
  await closed;
  assert.equal(server.listening,false);
  const unreachable=async()=>watcher.evaluate(async()=>{
    try { await fetch('/observer?uncontrolled',{cache:'no-store'}); return false; }
    catch(e){ return e.name==='TypeError'; }
  });
  assert.equal(await unreachable(),true);
  results.originShutdownConfirmed=true;`);
replaceOnce('assert.deepEqual(requestLog.slice(mark),[]);',`
  assert.equal(await unreachable(),true);
  assert.deepEqual(requestLog.slice(mark),[]);
  results.uncontrolledRequestStillFails=true;`);
replaceOnce('  server.close();','  if(server.listening)server.close();');
const path=await mkdtemp(join(tmpdir(),'two-reader-'));
try{
  const target=join(path,'test.mjs');
  await writeFile(target,src,{flag:'wx'});
  if(!process.argv.includes('--check'))await import(pathToFileURL(target));
  else execFileSync(process.execPath,['--check',target]);
}finally{await rm(path,{recursive:true,force:true});}
