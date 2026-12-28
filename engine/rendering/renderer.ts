import * as T from 'three'
import type {WebGPURenderer} from 'three/webgpu'
import {Library,disposeTree,vec,TAU,rect,pebble,solid} from './art'
import {Sky} from './sky'
import {Landscape} from './terrain'
import {Course} from './level'
import {Pilot,Fleet} from './pilot'
import {clamp,random,type Vec} from '../core'
import {sectors} from '../../worlds/climate'
import {population} from '../../game/state'
import type {Session,Cue} from '../../game/session'

type Backend=T.WebGLRenderer|WebGPURenderer
export type Graphics='Low'|'Balanced'|'High'
export type Engine='Auto'|'WebGPU'|'WebGL 2'
export interface VisualSettings{quality:Graphics;backend:Engine;fov:number;distance:number;motion:boolean;trails:boolean}
type Particle={start:T.Vector3;vel:T.Vector3;color:T.Color;birth:number;life:number;scale:number}
class Sparks{
 mesh=new T.InstancedMesh(rect,new T.MeshBasicMaterial(),380)
 pieces:Particle[]=[]
 cursor=0
 obj=new T.Object3D()
 constructor(root:T.Group){root.add(this.mesh);this.mesh.frustumCulled=false;this.mesh.count=0}
 burst(p:Vec,kind:Cue,t:number){
  const n=kind==='finish'||kind==='best'||kind==='ascend'?110:kind==='pickup'?24:kind==='land'?7:13
  const size=n===110?3.4:1
  const palette=kind==='pickup'||n>99?[0xffb91d,0xff7d11,0xfff9c5,0xffe744]:[0xffffff,0x47fdff,0x59c7ff]
  for(let j=0;j<n;j++){
   const theta=Math.random()*TAU,r=(1+Math.random()*2.6)*size
   const q=this.pieces[this.cursor]??{start:new T.Vector3(),vel:new T.Vector3(),color:new T.Color(),life:0,birth:0,scale:0}
   q.start.fromArray(p);q.start.y+=0.1
   q.vel.set(Math.cos(theta)*r,(Math.random()*3.64+1)*size,Math.sin(theta)*r)
   q.color.setHex(palette[j%palette.length]);q.life=Math.random()*0.24+0.36+(size-1)*0.43
   q.birth=t;q.scale=0.045+Math.random()*0.086
   this.pieces[this.cursor]=q;this.cursor=(this.cursor+1)%380
  }
 }
 tick(t:number){
  let n=0
  for(const q of this.pieces){
    const u=t-q.birth
    if(u<0||u>q.life)continue
    const size=q.scale*(1-u/q.life)
    const obj=this.obj;obj.position.copy(q.start).addScaledVector(q.vel,u)
    obj.position.y-=5.5*u*u
    obj.rotation.set(u*6,q.birth,u*8);obj.scale.set(size*0.84,size*1.85,size*0.65)
    obj.updateMatrix();this.mesh.setMatrixAt(n,obj.matrix);this.mesh.setColorAt(n++,q.color)
  }
  if(n>0){this.mesh.instanceMatrix.needsUpdate=true;if(this.mesh.instanceColor)this.mesh.instanceColor.needsUpdate=true}
  this.mesh.count=n
 }
}
export class Viewport{
 scene=new T.Scene()
 camera=new T.PerspectiveCamera(57,1,0.08,315)
 light=new T.DirectionalLight(0xfff6db,2.01)
 ambient=new T.HemisphereLight(0xfffafa,0x7d9bda,1.35)
 sun=new T.Vector3(-16,27,9)
 yaw=0;pitch=0.232;radius=7.21
 t=0;fps=60;lastSecond=0;fpsCount=0
 stage=new T.Group()
 pilot!:Pilot;fleet!:Fleet;level!:Course;sky!:Sky;land!:Landscape;fx!:Sparks
 focus=new T.Vector3()
 trackY=0
 network=false
 freeCamera=false
 backend='WebGL 2'
 private id=-1
 private quality=''
 private reset=true
 private constructor(public canvas:HTMLCanvasElement,public render:Backend,public lib:Library,public options:VisualSettings){
   this.scene.add(this.light,this.light.target,this.ambient)
   this.light.shadow.normalBias=0.024
   this.light.shadow.bias=-0.0004
   const sh=this.light.shadow.camera
   sh.near=0.5;sh.far=78;sh.left=sh.bottom=-21;sh.right=sh.top=21
   this.render.shadowMap.type=T.PCFShadowMap
   this.resize()
 }
 static async create(canvas:HTMLCanvasElement,options:VisualSettings,onstage:(s:string)=>void){
  const assets=Library.load()
  let gpu:Backend|undefined
  if(options.backend!=='WebGL 2'&&navigator.gpu&&window.isSecureContext){
   try{
    const adapter=await navigator.gpu.requestAdapter({powerPreference:'high-performance'})
    if(adapter&&!adapter.info.isFallbackAdapter){
     const {WebGPURenderer}=await import('three/webgpu')
     const renderer=new WebGPURenderer({canvas,antialias:true,alpha:false,powerPreference:'high-performance'})
     await renderer.init()
     gpu=renderer
    }
   }catch(err){console.warn('WebGPU unavailable. Switching to WebGL 2.',err)}
  }
  onstage('Assembling the wind farm')
  const out=gpu??new T.WebGLRenderer({canvas,antialias:options.quality!=='Low',powerPreference:'high-performance',alpha:false})
  const viewport=new Viewport(canvas,out,await assets,options)
  viewport.backend=gpu?'WebGPU':'WebGL 2'
  return viewport
 }
 resize(){
   const w=this.canvas.clientWidth||innerWidth,h=this.canvas.clientHeight||innerHeight
   const quality=this.options.quality
   this.render.setPixelRatio(Math.min(window.devicePixelRatio,quality==='High'?2:quality==='Low'?0.83:1.35))
   this.render.setSize(w,h,false);this.camera.aspect=w/h
   this.camera.updateProjectionMatrix()
   this.render.shadowMap.enabled=quality!=='Low'
   this.light.castShadow=quality!=='Low'
   const resolution=quality==='High'?2048:1024
   this.light.shadow.mapSize.set(resolution,resolution)
   if(this.light.shadow.map){this.light.shadow.map.dispose();this.light.shadow.map=null}
 }
 load(g:Session){
  const r=g.route,cl=sectors[r.sector]
  this.id=r.id;this.quality=this.options.quality
  this.resize()
  disposeTree(this.stage,this.lib)
  this.stage=new T.Group();this.scene.add(this.stage)
  this.scene.background=new T.Color(cl.fog)
  this.scene.fog=new T.FogExp2(cl.fog,0.0106)
  this.light.color.set(cl.light)
  this.ambient.color.set(cl.floor)
  this.sky=new Sky(this.stage,cl,714+r.id)
  this.land=new Landscape(this.stage,this.lib,r,cl,this.quality==='High'?1.25:this.quality==='Low'?0.45:0.91,r.id+g.state.variant*61)
  this.level=new Course(this.stage,this.lib,g)
  this.pilot=new Pilot(this.stage,this.lib)
  this.fleet=new Fleet(this.stage,this.lib)
  this.fx=new Sparks(this.stage)
  this.resetCamera()
 }
 resetCamera(){
  this.yaw=0;this.pitch=0.232;this.radius=this.options.distance;this.reset=true
  this.pilot?.reset()
 }
 project(point:Vec,offset:number=0){
  const v=vec(...point);v.y+=offset
  v.project(this.camera)
  return {x:(v.x+1)*0.5*this.canvas.clientWidth,y:(1-v.y)*0.5*this.canvas.clientHeight,visible:v.z<1&&v.z>-1&&Math.abs(v.x)<1&&Math.abs(v.y)<1}
 }
 private follow(g:Session,dt:number,pos:Vec){
  const p=g.p
  const [x,y,z]=pos
  const aimY=p[6]?y:clamp(y,this.trackY-2.3,this.trackY+2.3)
  const mix=this.reset?1:1-Math.exp(-dt*(p[6]?14:6))
  this.trackY=this.reset?y:this.trackY+(aimY-this.trackY)*mix
  const camera=this.camera
  const focus=vec(x,this.trackY+2.045,z)
  const fwd=vec(-Math.sin(this.yaw),0,-Math.cos(this.yaw))
  const lift=clamp((y-this.trackY)*0.27,-0.7,0.53)
  focus.y+=lift
  focus.addScaledVector(fwd,1.93)
  const close=this.reset?1:1-Math.exp(-dt*22)
  this.focus.lerp(focus,close)
  const r=this.radius+(this.camera.aspect<0.98?1.17:0)+1.3
  const pitch=this.pitch+(p[4]<-5&&this.options.motion?0.026:0)
  const eye=this.focus.clone().addScaledVector(fwd,-r*Math.cos(pitch))
  eye.y+=Math.sin(pitch)*r
  camera.position.copy(eye)
  const proposed=this.options.fov+(this.options.motion?Math.min(7,Math.max(0,p[27]-8)*0.46):0)
  camera.fov+=(proposed-camera.fov)*(this.reset?1:1-Math.exp(-dt*7))
  camera.updateProjectionMatrix();camera.lookAt(this.focus)
  this.reset=false
 }
 frame(g:Session,dt:number,paused=false){
   if(g.route.id!==this.id||this.quality!==this.options.quality)this.load(g)
   const p=g.p
   if(!paused)this.t+=dt
   const t=this.t,pos=g.position
   if(!this.freeCamera)this.follow(g,dt,pos)
   this.pilot.update(p,t,paused?0:dt,pos)
   this.light.target.position.set(pos[0],pos[1],pos[2]-6)
   this.light.position.copy(this.light.target.position).add(this.sun)
   this.sky.tick(this.camera)
   this.land.tick(t,paused?0:dt,!!g.line)
   this.level.tick(t,g)
   this.fleet.tick(g,t,this.camera,this.network||this.options.trails)
   this.fx.tick(t)
   this.render.render(this.scene,this.camera)
   this.lastSecond+=dt;this.fpsCount++
   if(this.lastSecond>0.67){this.fps=this.fpsCount/this.lastSecond;this.fpsCount=0;this.lastSecond=0}
 }
}
