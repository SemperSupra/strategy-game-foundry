"""Matched integer state kernel; native language screen, no renderer claims."""
import os,subprocess,time,json,random,statistics,sys
from pathlib import Path
out=Path(sys.argv[1]);out.mkdir(parents=True,exist_ok=True)
go='''package main
import("fmt";"os";"strconv")
func main(){n,_:=strconv.Atoi(os.Args[1]);s:=uint32(42);a:=make([]uint32,n);for i:=range a{s^=s<<13;s^=s>>17;s^=s<<5;a[i]=s};for t:=0;t<1000;t++{for i:=range a{a[i]=(a[i]*1664525+1013904223)^uint32(t+i)}};v:=uint32(0);for _,x:=range a{v=v*33+x};fmt.Println(v)}'''
rust='''fn main(){let n:usize=std::env::args().nth(1).unwrap().parse().unwrap();let mut s=42u32;let mut a=vec![0u32;n];for x in &mut a{s^=s<<13;s^=s>>17;s^=s<<5;*x=s;}for t in 0..1000{for (i,x) in a.iter_mut().enumerate(){*x=x.wrapping_mul(1664525).wrapping_add(1013904223)^((t+i) as u32)}}let v=a.iter().fold(0u32,|v,x|v.wrapping_mul(33).wrapping_add(*x));println!("{}",v);}'''
cpp='''#include <cstdint>
#include <vector>
#include <iostream>
#include <cstdlib>
int main(int argc,char**argv){int n=atoi(argv[1]);uint32_t s=42;std::vector<uint32_t>a(n);for(auto &x:a){s^=s<<13;s^=s>>17;s^=s<<5;x=s;}for(int t=0;t<1000;t++)for(int i=0;i<n;i++)a[i]=(a[i]*1664525u+1013904223u)^uint32_t(t+i);uint32_t v=0;for(auto x:a)v=v*33u+x;std::cout<<v<<"\\n";}'''
js='''let n=Number(process.argv[2]),s=42,a=new Uint32Array(n);for(let i=0;i<n;i++){s^=s<<13;s^=s>>>17;s^=s<<5;a[i]=s;}for(let t=0;t<1000;t++)for(let i=0;i<n;i++)a[i]=(Math.imul(a[i],1664525)+1013904223)^(t+i);let v=0;for(const x of a)v=(Math.imul(v,33)+x)>>>0;console.log(v);'''
os.chdir(out)
for path,data in [('kernel.go',go),('kernel.rs',rust),('kernel.cpp',cpp),('kernel.cjs',js)]:Path(path).write_text(data)
for name,cmd in [('go',['go','build','-trimpath','-o','go-kernel','kernel.go']),('rust',['rustc','-C','opt-level=3','kernel.rs','-o','rust-kernel']),('cpp',['g++','-O3','-std=c++17','kernel.cpp','-o','cpp-kernel'])]:
 t=time.perf_counter();subprocess.run(cmd,check=True);print(name,'build seconds',time.perf_counter()-t,flush=True)
def oracle(n):
 mask=2**32-1;s=42;a=[]
 for i in range(n):s^=(s<<13)&mask;s^=s>>17;s^=(s<<5)&mask;a.append(s)
 for t in range(1000):
  a=[(((x*1664525+1013904223)&mask)^(t+i)) for i,x in enumerate(a)]
 v=0
 for x in a:v=(v*33+x)&mask
 return v
commands={'go':['./go-kernel'],'rust':['./rust-kernel'],'cpp':['./cpp-kernel'],'node':['node','kernel.cjs']}
rows=[]
for n in [1024,16384]:
 expected=oracle(n)
 for repeat in range(5):
  names=list(commands);random.Random(42+repeat+n).shuffle(names)
  for name in names:
   t=time.perf_counter();actual=int(subprocess.check_output(commands[name]+[str(n)],text=True));elapsed=(time.perf_counter()-t)*1000
   assert actual==expected,(name,actual,expected)
   rows.append(dict(language=name,n=n,repeat=repeat,ms=elapsed,checksum=actual,metric='process startup plus kernel and output'))
   print(json.dumps(rows[-1]),flush=True)
Path('kernel.json').write_text(json.dumps(rows,indent=2))
for name in commands:
 for n in [1024,16384]:
  data=[x['ms'] for x in rows if x['language']==name and x['n']==n];print(json.dumps(dict(language=name,n=n,median_ms=statistics.median(data),min_ms=min(data),max_ms=max(data))))
for x in ['go-kernel','rust-kernel','cpp-kernel']:Path(x).unlink()
