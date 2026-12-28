import type {Vec,View} from '../engine/core'
export type Kind='start'|'deck'|'finish'|'lift'|'belt'|'boost'|'secret'|'wall'|'rail'|'field'|'phase'|'plate'|'build'
export interface Platform {at:Vec; size:[number,number]; kind:Kind; drift?:Vec;period?:number;force?:[number,number]; hazard?:boolean; tag?:string}
export interface Route {
 id:number; name:string; sector:number; par:number; pay:number; resource:number
 blocks:Platform[]; finish:number; pickups:Vec[]; anchors:Vec[]
 brief:string; condition?:'speed'|'cargo'|'switch'|'chain'
}
export function block(x:number,y:number,z:number,w:number,d:number,kind:Kind='deck',props:Partial<Platform>={}):Platform {
 return {at:[x,y,z],size:[w,d],kind,...props}
}
export function sunrise():Route{
 const blocks=[block(0,0,0,11,10,'start'), block(0,0.42,-8.7,5.6,4.8),
  block(1.06,0.84,-15.33,5.7,5.1),block(0.25,1.26,-22.1,5.65,5.0),
  block(0,1.68,-29.85,9,7.75,'finish'),
  block(-4.41,3.19,-10.48,5.2,4.62,'boost',{force:[3.55,-17.25]}),
  block(8.53,2.74,-14.37,3.38,3.4,'secret')]
 return {id:0,sector:0,name:'Sunrise Steps',par:5.2,pay:42,resource:0,blocks,finish:4,anchors:[],
  pickups:[[0,1.19,-8.7],[1.06,1.61,-15.33],[0.25,2.03,-22.1]],
  brief:'Jump the gaps and reach the glowing ring.'}
}
export function getRoute(id:number):Route {return sunrise()}
export function fillTiles(r:Route, tiles:View, t:number, dt:number, switched:boolean){
 const start=t===0
 for(let j=0;j<r.blocks.length;j++){
  const b=r.blocks[j],i=j*12
  const wave=b.drift? Math.sin((Math.PI*2*t)/(b.period||4)):0
  for(let k=0;k<3;k++){
   const n=b.at[k]+wave*(b.drift?.[k]||0)
   tiles[i+5+k]=start?0:n-tiles[i+k]
   tiles[i+k]=n
  }
  tiles[i+3]=b.size[0]/2;tiles[i+4]=b.size[1]/2
  tiles[i+8]=b.kind==='boost'?3:b.kind==='belt'||b.kind==='rail'?2:b.kind==='wall'?5:0
  tiles[i+9]=b.force?.[0]??0;tiles[i+10]=b.force?.[1]??0
  tiles[i+11]=b.kind==='phase'&&Math.cos(t*2.1+j)<-0.52?0:1
 }
}
