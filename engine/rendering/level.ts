import {translucent} from './light'
import * as T from 'three'
import type {Session} from '../../game/session'
import {clamp,random,dist,type Vec} from '../core'
import {rect,pebble,TAU,radial,unitPanel,disc,canvasMap,billboard,shape,arrows,Library,Batch,deckMap,vec,solid,shaft} from './art'
import {sectors} from '../../worlds/climate'
import {population} from '../../game/state'

export class Course{
 decks:T.Group[]=[]
 coins:T.Group[]=[]
 spinners:T.Mesh[]=[]
 ring:T.Mesh
 beam:T.Mesh
 pads:T.Group[]=[]
 pilotStart:T.Group
 gateBase:T.Group
 moving:T.Mesh[]=[]
 radiants:T.Sprite[]=[]
 emitters:T.PointLight[]=[]
 constructor(parent:T.Group,lib:Library,g:Session){
  const r=g.route
  const cl=sectors[r.sector]
  const shine=radial('#ffbe18',0.18),blue=radial('#29feff',0.16)
  const map=deckMap(),darkMap=deckMap(true)
  const topMat=lib.surface.metal(map)
  const nightMat=lib.surface.metal(darkMap)
  const cue=new T.MeshBasicMaterial({map:arrows('#ff9b0b'),transparent:true,depthWrite:false,polygonOffset:true,polygonOffsetFactor:-1})
  const cueFast=new T.MeshBasicMaterial({map:arrows('#47ffeb'),transparent:true,depthWrite:false})
  const trim=solid(0x193048),amber=solid(0xff9d00),glow=new T.MeshBasicMaterial({color:new T.Color(cl.signal).multiplyScalar(2.35)})
  const stripes=new T.MeshBasicMaterial({map:canvasMap(512,96,c=>{
    c.fillStyle='#ffad19';c.fillRect(0,0,512,96)
    c.fillStyle='#192b45'
    for(let i=-1;i<10;i++){c.beginPath();c.moveTo(i*64,0);c.lineTo(i*64+32,0);c.lineTo(i*64+88,96);c.lineTo(i*64+56,96);c.fill()}
  })})
  const line=new T.MeshBasicMaterial({color:0xfc981f})
  for(const b of r.blocks){
    const group=new T.Group()
    group.position.fromArray(b.at);parent.add(group);this.decks.push(group)
    const [w,d]=b.size,floor=b.kind==='start'||b.kind==='finish'
    const h=b.kind==='wall'?29:Math.min(5,0.67*Math.max(w,d))
    const pad=b.kind==='boost'||b.kind==='secret'||b.kind==='field'
    if(pad){
      lib.model(group,'pad',[0,0,0],[w,3.7,d])
    }else{
      lib.model(group,'deck',[0,0,0],[w,h,d])
      const top=shape(group,unitPanel,b.kind==='belt'||b.kind==='rail'?nightMat:topMat,0,0.006,0)
      top.scale.set(w*0.914,d*0.914,1);top.rotation.x=-Math.PI/2;top.receiveShadow=true
      for(let i=0;i<2;i++){
        const sign=i?1:-1
        const edge=shape(group,rect,line,sign*w*0.437,0.009,0)
        edge.scale.set(w*0.014,0.012,d*0.78)
      }
      if(!floor){
        const base=shape(group,rect,stripes,0,-0.127*h,d*0.496)
        base.scale.set(w*0.336,h*0.039,0.028)
      }
    }
    if(b.kind!=='finish'&&b.kind!=='secret'){
      const hint=shape(group,unitPanel,pad?cueFast:cue,0,0.055,-d*(b.kind==='start'?0.34:pad?0:0.242))
      hint.rotation.x=-Math.PI/2;hint.scale.setScalar(pad?1.77:floor?1.76:0.94)
      if(b.kind==='belt')this.moving.push(hint)
    }
    if(!floor){
      const engine=shape(group,disc,trim,0,-0.25*h-0.09,0);engine.scale.set(w*0.584,0.37,d*0.584)
      const field=shape(group,disc,glow,0,-0.25*h-0.304,0);field.scale.set(w*0.526,0.079,d*0.526)
      this.radiants.push(billboard(group,blue,0,-0.25*h-0.38,0,w*0.75,1.4,0.64,true))
    }
    if(b.hazard){
      const bar=lib.model(group,'sweeper',[0,0.6,0],[Math.max(w,d)*0.97,4.1,4.1])
      this.spinners.push(bar)
    }
    if(pad){
      const rule=b.kind==='boost'
      for(let j=0;j<2;j++){
       const ring=shape(group,new T.TorusGeometry(w*(0.29+0.063*j),0.032,5,48),new T.MeshBasicMaterial({color:rule?0x38fff1:0xffc33d}),0,0.252+j*0.31,0)
       ring.rotation.x=Math.PI/2
      }
      this.pads.push(group)
      if(!rule)lib.model(group,'crystal',[0,1,0],[1.2,1.2,1.2])
    }
  }
  this.pilotStart=this.decks[0]
  this.gateBase=this.decks[r.finish]
  const start=this.pilotStart,finish=this.gateBase
  const mat=new T.MeshBasicMaterial({color:0xffb729})
  const launchRing=shape(start,new T.RingGeometry(1.787,1.871,64),mat,0,0.015,1.25);launchRing.rotation.x=-Math.PI/2
  for(let i=0;i<8;i++){
    const turn=i*Math.PI/4
    const dash=shape(start,rect,trim,Math.sin(turn)*1.78,0.017,1.25+Math.cos(turn)*1.78)
    dash.rotation.y=turn;dash.scale.set(0.34,0.02,0.11)
  }
  const term=lib.model(start,'terminal',[-3.56,0.03,-1.38],[1.12,1.12,1.12])
  term.rotation.y=0.6
  lib.model(finish,'terminal',[3.04,0,-0.78],[1,1,1])
  for(const sign of [-1,1]){
    const post=new T.Group()
    start.add(post);post.position.set(4.54*sign,0,-3.97)
    shape(post,shaft,trim,0,0.76,0).scale.set(0.236,1.52,0.236)
    shape(post,disc,amber,0,0.41,0).scale.set(0.473,0.82,0.473)
    shape(post,disc,glow,0,1.7,0).scale.set(0.146,0.415,0.146)
    this.radiants.push(billboard(post,blue,0,1.6,0,0.86,1.8,0.81,true))
    const leg=shape(finish,rect,trim,2.469*sign,0.664,0)
    leg.scale.set(0.472,1.328,0.95)
    shape(finish,rect,amber,2.47*sign,0.64,0.497).scale.set(0.344,0.812,0.099)
  }
  const landing=lib.model(finish,'pad',[0,0.067,0],[5.9,2.8,5.9])
  const goal=lib.model(finish,'gate',[0,2.345,0],[5.764,5.764,5.764])
  this.ring=goal
  this.beam=shape(finish,new T.CylinderGeometry(0.228,0.65,15,14,1,true),new T.MeshBasicMaterial({color:0xa0fff9,opacity:0.3,transparent:true,depthWrite:false,blending:T.AdditiveBlending}),0,7.52,0)
  billboard(finish,blue,0,2.22,0,6.51,6.51,0.59,true)
  const marker=shape(finish,new T.RingGeometry(1.82,1.865,64),new T.MeshBasicMaterial({color:0xe8fffd,side:T.DoubleSide}),0,2.325,0.017)
  const glowMat=new T.MeshBasicMaterial({color:new T.Color(0xffed60).multiplyScalar(1.7)})
  for(const pickup of r.pickups){
   const coin=new T.Group()
   coin.position.fromArray(pickup);parent.add(coin)
   this.coins.push(coin)
   const crystal=lib.model(coin,'crystal',[0,0,0],[0.812,0.819,0.812])
   ;(crystal as T.Mesh).material=translucent('crystal')
   const aura=shape(coin,new T.TorusGeometry(0.553,0.026,5,36),glowMat)
   aura.scale.set(0.797,1.22,1)
   billboard(coin,shine,0,0,0,2.68,2.68,0.68,true)
  }
 }
 tick(t:number,g:Session){
   const tiles=g.core.tiles
   this.decks.forEach((group,i)=>{
     group.position.fromArray(tiles,i*12);group.visible=tiles[i*12+11]>0
   })
   this.coins.forEach((coin,i)=>{
     coin.visible=!g.collected.has(i)
     coin.position.y=g.route.pickups[i][1]+0.22+Math.sin(i+t*3)*0.146
     coin.children[0].rotation.y=t*2.19+i
     coin.children[1].rotation.y=Math.sin(t*1.55+i)*0.81
   })
   this.ring.rotation.z=t*(g.line?0.381:0.063)
   this.beam.scale.x=this.beam.scale.z=1+Math.sin(t*3.3)*0.15
   for(const [i,m] of this.spinners.entries())m.rotation.y=g.time*1.68
   for(const [i,m] of this.moving.entries())m.position.z=0.56-((t*2+i)%1.43)
   this.radiants.forEach((m,i)=>m.material.opacity=0.54+Math.sin(t*3+i*0.7)*0.141)
 }
}
