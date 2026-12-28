import * as T from 'three'
import {Library, Batch,disposeTree,vec,disc,solid,pebble,shape,rect,TAU} from './art'
import {type Vec,random} from '../core'
import type {Span} from '../../worlds/stream'
import type {Session} from '../../game/session'
import {sectors} from '../../worlds/climate'
import {Course} from './level'
import {District} from './district'
import {Fleet} from './pilot'
import {lane} from '../../worlds/topology'

function distant(root:T.Group,lib:Library,a:Span){
 const batch=new Batch(lib)
 const r=a.r,cl=sectors[r.sector]
 for(let i=1;i<r.finish;i++){
   const b=r.blocks[i],[w,d]=b.size
   batch.put(b.kind==='field'?'pad_far':'deck_far',...b.at,w,3.3,d,0xffffff,0,0,0,true,false)
 }
 for(const [x,y,z] of r.pickups)batch.put('crystal_far',x,y+0.18,z,0.78,0.86,0.78,0xffdb33,0,0,0,false,false)
 if(lane(r.id)!==1){
   const p=r.blocks[a.row<0?0:r.finish].at
   batch.put('deck_far',...p,10,5,8.6)
   batch.put('gate_far',p[0],p[1]+2.345,p[2],5.76,5.76,5.76)
 }
 batch.bake(root)
}

function station(root:T.Group,lib:Library,a:Span){
 // A shared hub is visible from every approach. The central gate and both
 // launch arrows remain in place when the active courier path changes.
 const cl=sectors[a.r.sector],rng=random(a.id*555+877)
 const batch=new Batch(lib)
 batch.put(disc,0,-0.95,0,11.49,0.99,10.48,cl.turf)
 for(let j=0;j<17;j++){
   const ang=j*TAU/17
   batch.put(pebble,4.35*Math.sin(ang),-3.87,3.49*Math.cos(ang),1.76,3.47+rng()*0.43,1.82,j%2?cl.rock:cl.shade,ang)
   if(j%3===0)batch.put(rect,5.65*Math.sin(ang),-1.23,4.96*Math.cos(ang),0.74,0.13,0.74,cl.signal,ang,0,0,false)
 }
 batch.put('reactor',0,-6.32,0,6.21,7.32,6.21)
 batch.bake(root)
 const ring=lib.model(root,'gate',[0,0.03,0],[4.75,4.75,1.11])
 ring.rotation.x=-Math.PI/2
}
class Chunk{
 root=new T.Group()
 far=new T.Group()
 near?:T.Group
 course?:Course
 fleet?:Fleet
 district?:District
 constructor(stage:T.Group,private lib:Library,public span:Span){
   stage.add(this.root);this.root.add(this.far)
   distant(this.far,lib,span)
 }
 warm(g:Session){
   if(this.near)return
   const group=this.near=new T.Group()
   this.root.add(group)
   this.course=new Course(group,this.lib,g,this.span.r)
   this.fleet=new Fleet(group,this.lib,this.span.id)
   if(lane(this.span.id)!==1){
     this.district=new District(group,this.lib,g,this.span.r)
     if(this.span.id>0&&this.span.id<1e6)station(group,this.lib,this.span)
   }
 }
 tick(g:Session,t:number,dt:number,cam:T.Camera,show:boolean,free:boolean,isolated:number){
   const a=this.span
   this.root.position.fromArray(a.offset)
   const end=a.r.blocks[a.r.finish].at
   const z=cam.position.z-a.offset[2]
   const d=a.row===0?0:Math.max(z,0,end[2]-z)
   this.root.visible=d<187
   if(!this.root.visible)return
   if((a.row===0||d<27)&&!this.near)this.warm(g)
   this.far.visible=!this.near||d>48
   if(!this.near)return
   this.near.visible=!this.far.visible
   if(!this.near.visible)return
   this.course!.tick(t,g,cam,!free,a)
   this.district?.tick(g,t,dt,a.id)
   this.fleet!.isolated=isolated
   this.fleet!.tick(g,t,cam,show,a)
 }
 release(){disposeTree(this.root,this.lib)}
}
export class StreamingScene{
 chunks=new Map<number,Chunk>()
 private rev=-1
 isolated=-1
 constructor(private stage:T.Group,private lib:Library){}
 tick(g:Session,t:number,dt:number,cam:T.Camera,show:boolean,free:boolean){
   if(this.rev!==g.stream.revision){
    this.rev=g.stream.revision
    for(const [id,entry] of this.chunks){
      if(!g.stream.spans.some(q=>q.id===id)){
        entry.release();this.chunks.delete(id)
      }
    }
    for(const span of g.stream.spans){
      let chunk=this.chunks.get(span.id)
      if(!chunk){
       chunk=new Chunk(this.stage,this.lib,span)
       this.chunks.set(span.id,chunk)
      }
      chunk.span=span
    }
   }
   for(const chunk of this.chunks.values())chunk.tick(g,t,dt,cam,show,free,this.isolated)
 }
}
