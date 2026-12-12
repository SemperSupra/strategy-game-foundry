use bevy::{prelude::*,render::view::screenshot::{Screenshot,save_to_disk},window::{PresentMode,WindowResolution}};
use serde::Deserialize;
use std::{path::PathBuf,time::Instant};
#[derive(Deserialize)]struct Tile{x:f32,z:f32,h:f32,rgb:[u8;3]}
#[derive(Deserialize)]struct Cell{n:usize,width:u32,height:u32,tiles:Vec<Tile>}
#[derive(Resource)]struct Probe{cell:Cell,mode:String,path:PathBuf,frames:usize,last:Instant,samples:Vec<f64>}
fn rect(cmd:&mut Commands,x:f32,y:f32,w:f32,h:f32,color:Color,z:f32,cell:&Cell){
 cmd.spawn((Sprite::from_color(color,Vec2::new(w,h)),Transform::from_xyz(x+w/2.-cell.width as f32/2.,cell.height as f32/2.-y-h/2.,z)));
}
fn setup(mut cmd:Commands,p:Res<Probe>,mut meshes:ResMut<Assets<Mesh>>,mut mats:ResMut<Assets<StandardMaterial>>){
 let c=&p.cell;let n=c.n as f32;let w=c.width as f32;let h=c.height as f32;let k=w.min(h)/(n*2.7);
 if p.mode=="3d"{
  cmd.spawn((Camera3d::default(),bevy::core_pipeline::tonemapping::Tonemapping::None,Projection::Orthographic(OrthographicProjection{scaling_mode:bevy::camera::ScalingMode::FixedVertical{viewport_height:n*1.7},..OrthographicProjection::default_3d()}),Transform::from_xyz(n*1.6,n*1.5,n*1.6).looking_at(Vec3::new(n/2.,0.,n/2.),Vec3::Y),Msaa::Off));
  let mesh=meshes.add(Cuboid::new(0.85,1.,0.85));
  for t in &c.tiles{let mat=mats.add(StandardMaterial{base_color:Color::srgb_u8(t.rgb[0],t.rgb[1],t.rgb[2]),unlit:true,..default()});cmd.spawn((Mesh3d(mesh.clone()),MeshMaterial3d(mat),Transform::from_xyz(t.x,t.h*0.15,t.z).with_scale(Vec3::new(1.,t.h*0.3,1.))));}
 }else{
  cmd.spawn((Camera2d,Msaa::Off));
  for (i,t) in c.tiles.iter().enumerate(){let co=Color::srgb_u8(t.rgb[0],t.rgb[1],t.rgb[2]);if p.mode=="2d"{rect(&mut cmd,w/2.+(t.x-n/2.)*k,h/2.+(t.z-n/2.)*k,k-1.,k-1.,co,0.,c)}else{let x=w/2.+(t.x-t.z)*k/2.;let y=h/2.-n*k/4.+(t.x+t.z)*k/4.;let hh=t.h*k/3.;let depth=(i as f32)*0.001;rect(&mut cmd,x-k/3.,y-hh,k*0.66,hh,Color::srgb_u8(t.rgb[0]/2,t.rgb[1]/2,t.rgb[2]/2),depth,c);rect(&mut cmd,x-k/3.,y-hh-k/4.,k*0.66,k/4.,co,depth+0.0005,c)}}
 }
}
fn frames(mut cmd:Commands,mut p:ResMut<Probe>,mut exit:MessageWriter<AppExit>){
 let now=Instant::now();let dt=now.duration_since(p.last).as_secs_f64()*1000.;p.last=now;p.frames+=1;
 if p.frames>20&&p.frames<=50{p.samples.push(dt);}
 if p.frames==50{cmd.spawn(Screenshot::primary_window()).observe(save_to_disk(p.path.clone()));}
 if p.frames>50&&std::fs::metadata(&p.path).map(|m|m.len()>0).unwrap_or(false){
  p.samples.sort_by(|a,b|a.total_cmp(b));println!("{}",serde_json::json!({"framework":"bevy","mode":p.mode,"n":p.cell.n,"width":p.cell.width,"height":p.cell.height,"frame_interval_p50_ms":p.samples[15],"frame_interval_p95_ms":p.samples[28],"samples":p.samples.len()}));exit.write(AppExit::Success);
 }
}
fn main(){let a:Vec<String>=std::env::args().collect();let mut cells:Vec<Cell>=serde_json::from_slice(&std::fs::read(&a[1]).unwrap()).unwrap();let cell=cells.remove(a[2].parse::<usize>().unwrap());let width=cell.width;let height=cell.height;
App::new().insert_resource(ClearColor(Color::srgb_u8(16,24,32))).insert_resource(Probe{cell,mode:a[3].clone(),path:PathBuf::from(&a[4]),frames:0,last:Instant::now(),samples:vec![]}).add_plugins(DefaultPlugins.set(WindowPlugin{primary_window:Some(Window{resolution:WindowResolution::new(width,height),present_mode:PresentMode::AutoNoVsync,title:"Synthetic render probe".into(),..default()}),..default()})).add_systems(Startup,setup).add_systems(Update,frames).run();}
