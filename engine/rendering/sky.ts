import * as T from 'three'
import {random,type Vec} from '../core'
import {canvasMap,radial,billboard,shape,vec,TAU,unitPanel} from './art'
import {type Climate} from '../../worlds/climate'

function cloud(seed:number){
 const rng=random(seed)
 return canvasMap(768,312,c=>{
  const puffs:{x:number;y:number;r:number}[]=[]
  for(let i=0;i<52;i++){
    const a=rng()*2-1
    const r=(1-a*a)*(25+rng()*55)+13
    puffs.push({x:384+a*318,y:218-r*rng()*1.25,r})
  }
  puffs.push({x:372,y:132,r:97},{x:479,y:181,r:85})
  c.filter='blur(2px)'
  for(const p of puffs.sort((a,b)=>a.y-b.y)){
   const g=c.createRadialGradient(p.x-p.r*0.14,p.y-p.r*0.8,p.r*0.13,p.x,p.y,p.r*1.12)
   g.addColorStop(0,'#fffef0');g.addColorStop(0.52,'#f3fcff');g.addColorStop(1,'#bad9f1')
   c.fillStyle=g;c.beginPath();c.ellipse(p.x,p.y,p.r*1.25,p.r,0,0,TAU);c.fill()
  }
  c.filter='none'
  c.globalCompositeOperation='destination-in'
  const m=c.createLinearGradient(0,0,0,303)
  m.addColorStop(0,'white');m.addColorStop(0.57,'white');m.addColorStop(1,'transparent')
  c.fillStyle=m;c.fillRect(0,0,768,312)
 })
}
export class Sky {
 root=new T.Group()
 constructor(parent:T.Object3D,cl:Climate,seed:number){
  parent.add(this.root)
  const rng=random(seed)
  const g=new T.SphereGeometry(248,48,56),positions=g.getAttribute('position')
  const colors=[]
  const top=new T.Color(cl.sky),fog=new T.Color(cl.horizon),base=new T.Color(cl.floor)
  for(let j=0;j<positions.count;j++){
    const y=positions.getY(j)/248
    const col=y>0?fog.clone().lerp(top,Math.min(1,Math.pow(y*2.6,0.52))):fog.clone().lerp(base,Math.min(1,-y*4))
    colors.push(...col.toArray())
  }
  g.setAttribute('color',new T.Float32BufferAttribute(colors,3))
  let dome=shape(this.root,g,new T.MeshBasicMaterial({vertexColors:true,side:T.BackSide,depthWrite:false,fog:false}))
  dome.renderOrder=-10
  const night=top.g<0.027&&top.r<0.025
  const clouds=[cloud(444),cloud(87),cloud(385)]
  for(let i=0;i<40;i++){
   const a=i*2.39996,r=109+rng()*57,y=i<22?(0.128+rng()*0.411)*r:-(0.125+rng()*0.108)*r
   const w=52+rng()*66
   const m=billboard(this.root,clouds[i%3],Math.sin(a)*r,y,-Math.cos(a)*r,w,w*(i<22?0.31:0.42),night?0.17:0.65)
   m.material.fog=false;m.material.color.set(night?cl.fog:cl.floor).lerp(new T.Color(0xffffff),night?0.04:0.26)
   m.renderOrder=-7
  }
  const light=billboard(this.root,radial(night?'#b8c8ff':'#fff8c8',0.085),-68,61,-101,141,141,0.74,true)
  light.renderOrder=-6
  const sun=shape(this.root,new T.SphereGeometry(7.1,24,24),new T.MeshBasicMaterial({color:night?0x9cbbff:0xfffce9,fog:false,depthWrite:false}),-68,61,-101)
  sun.renderOrder=-5
 }
 tick(camera:T.Camera){this.root.position.copy(camera.position)}
}
