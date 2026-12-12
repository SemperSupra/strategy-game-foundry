// Thin native transport for the exact existing generated shader implementation.
#include <cstdint>
#include <fstream>
#include <iostream>
#include <string>
#include <stdexcept>
#include <chrono>
extern "C" uintptr_t arena_buffer(uint32_t);
extern "C" uint32_t arena_size(uint32_t);
extern "C" uint32_t arena_control();
extern "C" uint32_t arena_dispatch(uint32_t,uint32_t);
void require(bool b,const char* m){if(!b)throw std::runtime_error(m);}
void load(const std::string& path,uint32_t id){
 auto sz=arena_size(id);require(sz>0&&arena_buffer(id)!=0,"buffer id");
 std::ifstream f(path,std::ios::binary|std::ios::ate);require(bool(f),"open input");require(f.tellg()==std::streamoff(sz),"size mismatch");f.seekg(0);f.read(reinterpret_cast<char*>(arena_buffer(id)),sz);require(bool(f),"read input");
}
void save(const std::string& path,uint32_t id){std::ofstream f(path,std::ios::binary);f.write(reinterpret_cast<const char*>(arena_buffer(id)),arena_size(id));require(bool(f),"write output");}
int main(int argc,char**argv){
 require(argc==2,"case path");std::string d=argv[1];require(arena_control()==1,"atomic control");
 for(uint32_t id=1;id<=8;id++)load(d+"/initial-"+std::to_string(id)+".bin",id);
 std::ifstream plan(d+"/plan.txt");require(bool(plan),"plan");uint32_t t,n,expected=1;auto start=std::chrono::steady_clock::now();
 while(plan>>t>>n){require(t==expected++&&t<=3&&n>0&&n<=64,"tick bounds");load(d+"/params-"+std::to_string(t)+".bin",0);
 for(uint32_t j=0;j<n;j++){uint32_t id,groups;require(bool(plan>>id>>groups),"pass");require(arena_dispatch(id,groups)==1,"dispatch refused");}
 for(uint32_t id=1;id<=8;id++)save(d+"/native-"+std::to_string(t)+"-"+std::to_string(id)+".bin",id);
 }require(expected==4,"complete ticks");
 auto ms=std::chrono::duration<double,std::milli>(std::chrono::steady_clock::now()-start).count();std::cout<<"NATIVE_SERIAL "<<d<<" "<<ms<<" ms including file IO\n";
}
