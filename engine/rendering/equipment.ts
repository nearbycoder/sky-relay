import * as T from 'three'
import {Library, Batch, radial, billboard, shape, disc, shaft, pebble, rect, TAU, vec} from './art'
import type {Session} from '../../game/session'
import type {Route} from '../../worlds/routes'
import type {Vec} from '../core'

// Physical attachments share mesh buffers with the environment kit. Movement
// surfaces and anchor positions come from the same recipe as the Blood tiles.
export class Equipment {
 anchors:T.Group[]=[]
 pulsing:T.Mesh[]=[]
 rotors:T.Mesh[]=[]
 tether:T.Mesh
 relic?:T.Group
 id:number
 constructor(parent:T.Group,lib:Library,g:Pick<Session,'state'|'route'>,r:Route=g.route){
  this.id=r.id
  const bright=new T.MeshBasicMaterial({color:new T.Color(0x39f9fc).multiplyScalar(2.3)})
  const lit=new T.MeshBasicMaterial({color:new T.Color(0xf789fc).multiplyScalar(2)})
  const white=new T.MeshBasicMaterial({color:0xf6ffff})
  const batch=new Batch(lib)
  const halo=radial('#16ffff',0.08)
  this.tether=shape(parent,shaft,bright)
  const nook=r.blocks.find(b=>b.tag==='hollow')
  if(nook){
   const [x,y,z]=nook.at,sign=x>0?1:-1
   const relic=this.relic=new T.Group()
   parent.add(relic);relic.position.fromArray(nook.at)
   lib.model(relic,'terminal',[0,0,0],[0.76,0.76,0.76])
   const disk=lib.model(relic,'gate',[0,1.98,0],[1.21,1.21,1.21])
   shape(relic,pebble,lit,0,1.98,0).scale.set(0.26,0.45,0.26)
   billboard(relic,radial('#ec7bff',0.14),0,1.91,0,3.43,3.49,0.94,true)
   const rock=[0x405677,0x744348,0x2c6056,0x403553,0x634773,0x273660,0x705056,0x281c46][r.sector]
   // A partial arch conceals the find, leaving the approach and return open.
   for(let j=0;j<8;j++){
    const a=-1.42+0.419*j,px=x+sign*3.61*Math.cos(a),pz=z+3.82*Math.sin(a)
    batch.put(pebble,px,y-1,pz,1.54,4.84+Math.sin(j+0.59),1.38,rock,j,0.21)
    batch.put(pebble,px,y+3.36,pz,1.73,1.17,1.76,rock,j*0.6)
    batch.put('crystal',px-0.99*sign,y+0.32+Math.sin(j)*0.31,pz,0.63,1.66,0.78,0xbe89fe,j,0.21)
   }
   for(let j=0;j<9;j++){
    const a=j*TAU/9
    batch.put(pebble,x+2.21*Math.sin(a),y+0.094,z+2.21*Math.cos(a),0.099,0.082,0.099,0xfa99fb,a,0,0,false)
   }
  }
  for(const at of r.anchors){
    const anchor=new T.Group()
    anchor.position.fromArray(at);parent.add(anchor);this.anchors.push(anchor)
    const base=lib.model(anchor,'gate',[0,0,0],[1.64,1.64,1.64])
    shape(anchor,pebble,bright).scale.set(0.24,0.43,0.26)
    const loop=shape(anchor,new T.TorusGeometry(0.94,0.032,6,36),white)
    billboard(anchor,halo,0,0,0,3.5,3.5,0.89,true)
    lib.model(anchor,'pad',[0,1.05,0],[1.11,1.2,1.11])
  }
  for(const item of g.state.works[r.id]||[]){
    const [x,y,z]=item.at,scale=0.6+0.19*item.rank
    if(item.key==='portal'){
      const goal=r.blocks[Math.min(r.finish,item.socket+2+item.rank)].at
      for(const [px,py,pz] of [item.at,goal]){
       const wheel=lib.model(parent,'gate',[px,py+1.35,pz],[2.68,2.68,2.68])
       this.rotors.push(wheel)
       const core=shape(parent,new T.CircleGeometry(1.07,32),new T.MeshBasicMaterial({color:0xba4cff,side:T.DoubleSide,opacity:0.42,transparent:true,depthWrite:false}),px,py+1.34,pz)
       this.pulsing.push(shape(parent,new T.TorusGeometry(1.05,0.068,6,42),lit,px,py+1.34,pz))
      }
    }else if(item.key==='gravity'){
      const d=3+item.rank*2
      for(let j=0;j<3;j++){
       const orbit=shape(parent,new T.TorusGeometry(d,0.052,6,60),bright,x,y,z)
       orbit.rotation.set(Math.PI/2,0,j*1.047)
       orbit.rotateY(j*1.047)
       this.pulsing.push(orbit)
      }
      shape(parent,new T.SphereGeometry(d,24,14),new T.MeshBasicMaterial({color:0x3ae9ff,transparent:true,opacity:0.073,depthWrite:false,side:T.DoubleSide}),x,y,z)
    }else if(['pipe','processor','power','storage','hangar'].includes(item.key)){
      const deck=r.blocks[item.socket]
      batch.put('deck',x,y,z,3.14,2.33,3.21)
      batch.beam([x,y-0.12,z],[deck.at[0],deck.at[1]-0.37,deck.at[2]],2.53,0xffffff,'conduit')
      if(item.key==='pipe'){
       const to=g.route.blocks[item.socket+1].at
       batch.beam([x,y+0.96,z],[to[0],to[1]-0.55,to[2]],4.8*scale,0xffffff,'conduit')
       batch.put('terminal',x,y,z,scale,scale,scale)
      }else if(item.key==='processor'){
       batch.put('reactor',x,y+1.93*scale,z,2.53,4.24*scale,2.53)
       batch.put(disc,x,y+4.81*scale,z,0.45,0.33,0.45,0xff8729,0,0,0,false)
      }else if(item.key==='power'){
       batch.put('terminal',x,y,z,1,1,1)
       const crystal=lib.model(parent,'crystal',[x,y+2.47,z],[scale,scale,scale])
       this.rotors.push(crystal)
       billboard(parent,halo,x,y+2.47,z,3.66,3.66,1,true)
      }else if(item.key==='storage'){
       const h=3.4*scale
       batch.put(disc,x,y+h*0.5,z,2.31,h,2.31,0xc9e4f2)
       for(let i=0;i<5;i++)batch.put(disc,x,y+0.18+h*0.231*i,z,2.37,0.111,2.37,i%2?0xffbb1e:0x163258)
      }else{
       batch.put('pad',x,y+0.15,z,2.84,1.21,2.84)
       for(let j=0;j<item.rank;j++)batch.put('runner',x+0.81*(j-0.5*(item.rank-1)),y+0.65,z,0.64,0.64,0.64)
      }
      for(let j=0;j<item.rank;j++)batch.put(rect,x+0.32*j-0.32,y-0.26,z+1.62,0.22,0.15,0.046,0xffcd35,0,0,0,false)
    }
  }
  batch.bake(parent)
 }
 tick(t:number,g:Session){
   if(this.relic){
     const locked=!g.state.discoveries.includes(this.id)
     for(let j=1;j<this.relic.children.length;j++)this.relic.children[j].visible=locked
     this.relic.children[1].rotation.y=t*1.55
   }
   const active=this.id===g.route.id
   this.anchors.forEach((anchor,i)=>{
    anchor.scale.setScalar(active&&i===g.activeAnchor?1.24:0.97)
    anchor.children[0].rotation.z=t*1.31
    anchor.children[2].visible=active&&i===g.activeAnchor
   })
   const p=g.p
   this.tether.visible=active&&p[31]>0.1&&p[14]>0&&!!(p[17]&16)
   if(this.tether.visible){
     const at=vec(p[0],p[1]+1.3,p[2]),end=vec(p[20],p[21],p[22])
     this.tether.position.copy(at).lerp(end,0.5)
     const dir=end.sub(at)
     this.tether.scale.set(0.064,dir.length(),0.064)
     this.tether.quaternion.setFromUnitVectors(vec(0,1,0),dir.normalize())
   }
   for(const m of this.rotors)m.rotation.z=t*1.55
   for(const m of this.pulsing)m.scale.setScalar(1+Math.sin(t*4.3)*0.05)
 }
}
