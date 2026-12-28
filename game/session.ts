import {Core,STEP,ZERO,log,dist,type Vec} from '../engine/core'
import {getRoute,fillTiles,type Route} from '../worlds/routes'
import {type Progress,type Recording,line,level} from './state'
import {buy,configure,rank,boost} from './economy/upgrades'
import {allowed,compute,deploy} from './automation/network'

export type Cue='jump'|'double'|'land'|'dash'|'pickup'|'fall'|'finish'|'best'|'upgrade'|'deploy'|'alert'|'boost'|'travel'|'secret'|'ascend'|'medal'|'press'
export interface Notice {type:Cue;text?:string;position?:Vec;value?:number}
export interface Input{
 x:number;z:number;lookX:number;lookZ:number;press:boolean;held:boolean;dash:boolean;sprint:boolean;dive:boolean;
 grapple:boolean;flight:boolean;blink:boolean;reverse:boolean;launch:boolean
}
export function idle():Input{return {x:0,z:0,lookX:0,lookZ:-1,press:false,held:false,dash:false,sprint:false,dive:false,grapple:false,flight:false,blink:false,reverse:false,launch:false}}
export interface Result {run:Recording;old:number;reward:number;resource:number;adopted:boolean;newRoute:boolean;improvement:number}
export class Session{
 route:Route
 ticks=0
 time=0
 elapsed=0
 started=false
 result:Result|null=null
 collected=new Set<number>()
 switched=false
 shortcut=false
 path:number[]=[]
 checkpoint=-1
 speedCap=0
 fallen=0
 lastSafe=0
 events:Notice[]=[]
 production:ReturnType<typeof compute>
 revision=0
 networkRevision=0
 economySteps=0
 constructor(public core:Core,public state:Progress){
  this.route=getRoute(state.route)
  this.production=compute(core,state)
  this.refresh()
  this.reset()
 }
 get p(){return this.core.player}
 get line(){return this.state.lines[this.state.route]}
 get finish(){return this.route.blocks[this.route.finish].at}
 get position():Vec{return [this.p[0],this.p[1],this.p[2]]}
 get atTerminal(){return this.p[6]===1||this.p[6]===this.route.finish+1||this.result!==null}
 notify(type:Cue,text?:string,position?:Vec,value?:number){this.events.push({type,text,position,value})}
 refresh(){
  configure(this.state,this.core.controls,this.speedCap)
  this.production=compute(this.core,this.state)
  this.state.rates=this.production.rates
  this.networkRevision++
  this.revision++
 }
 reset(){
  this.p.fill(0);this.p[6]=1;this.p[2]=1.25
  this.collected.clear();this.path=[];this.shortcut=false;this.started=false;this.elapsed=0
  this.switched=false;this.result=null;this.checkpoint=-1;this.fallen=0;this.lastSafe=0
  fillTiles(this.route,this.core.tiles,0,STEP,false)
  fillTiles(this.route,this.core.tiles,this.time,STEP,false)
  this.revision++
 }
 travel(id:number){
  if(!this.state.opened.includes(id)&&this.state.mode!=='Sandbox')return false
  this.state.route=id
  this.route=getRoute(id);this.time=0
  this.reset();this.refresh()
  this.notify('travel',this.route.name)
  return true
 }
 purchase(id:string){
  if(!buy(this.core,this.state,id))return false
  this.refresh()
  this.notify('upgrade')
  return true
 }
 deploy(id:number,type=0,count=1){
  if(!deploy(this.core,this.state,id,type,count))return false
  this.refresh();this.notify('deploy')
  return true
 }
 credit(i:number,amount:number){
  const s=this.state
  s.earned[i]=this.core.add(s.earned[i],amount)
  s.balances[i]=this.core.add(s.balances[i],amount)
  if(i===0)s.peak=Math.max(s.peak,s.earned[0])
 }
 accrue(seconds:number){
  const s=this.state
  this.core.accrue(s.balances,s.rates,seconds)
  this.core.accrue(s.earned,s.rates,seconds)
  s.peak=Math.max(s.peak,s.earned[0])
 }
 private record(){
  this.path.push(this.elapsed,...this.position,this.p[16])
 }
 private finishRun(){
  const s=this.state,r=this.route,existing=this.line
  if(this.path[this.path.length-5]!==this.elapsed)this.record()
  const issue=this.core.validate(this.path,this.finish,this.elapsed)
  if(issue){
   this.reset()
   this.notify('alert','Signal lost. Record a continuous run.')
   return
  }
  const run:Recording={seconds:this.elapsed,path:this.path,flags:this.p[17],charges:this.collected.size,shortcut:this.shortcut}
  const reward=this.core.reward(r.pay,run.charges*r.pay*0.12,run.seconds,r.par,boost(s,true))
  this.credit(r.resource,reward)
  const previous=existing?.best.seconds??0
  const before=this.production.byLine[r.id]??ZERO
  let adopted=false
  if(!existing){s.lines[r.id]=line(run);adopted=true}
  else{
   existing.runs++
   if(previous>run.seconds+0.001&&existing.fleet.every((n,i)=>!n||allowed(s,{...existing,best:run},i))){
    existing.previous=existing.best
    existing.best=run;existing.orders=[]
    adopted=true
   }else existing.previous=run
  }
  this.refresh()
  this.result={run,old:previous,reward,resource:r.resource,newRoute:!existing,adopted,
    improvement:before<=ZERO/2?0:10**(this.production.byLine[r.id]-before)-1}
  this.started=false
  this.notify(existing&&adopted?'best':'finish',undefined,this.finish,reward)
 }
 tick(input:Input){
  const s=this.state,c=this.core.controls,p=this.p,tiles=this.core.tiles,r=this.route
  this.ticks++
  this.economySteps++
  if(this.economySteps===12){
    this.economySteps=0;this.accrue(0.1)
  }
  this.time+=STEP
  if(this.result)return
  s.seconds+=STEP
  fillTiles(r,tiles,this.time,STEP,this.switched)
  if(this.fallen>0){
   this.fallen-=STEP
   if(this.fallen<=0)this.reset()
   return
  }
  if(!this.started&&(input.press||Math.hypot(input.x,input.z)>0.05||input.dash||input.launch||input.blink)){
    this.started=true;this.record()
  }
  c[0]=input.x;c[1]=input.z;c[2]=+input.press;c[3]=+input.held;c[4]=+input.sprint
  c[5]=+input.dash;c[6]=+input.dive;c[7]=+input.grapple;c[23]=+input.flight
  c[24]=input.lookX;c[25]=input.lookZ;c[28]=+input.blink;c[30]=+input.reverse;c[38]=+input.launch
  this.core.step(r.blocks.length)
  if(p[16]&1)this.notify(p[9]?'double':'jump',undefined,this.position)
  if(p[16]&2)this.notify('land',undefined,this.position)
  if(p[16]&(4|16|64|256))this.notify('dash',undefined,this.position)
  if(p[16]&8){
    if(r.blocks.some(b=>b.kind==='boost'&&dist(b.at,p)<4))this.shortcut=true
    this.notify('boost',undefined,this.position)
  }
  if(!this.started)return
  this.elapsed+=STEP
  if(this.elapsed-this.path[this.path.length-5]>=1/15-1e-6)this.record()
  if(p[6])this.lastSafe=p[1]
  if(p[1]<Math.min(-4.25,this.lastSafe-6.5)||this.elapsed>299){
   this.fallen=0.35;s.falls++
   this.notify('fall')
   return
  }
  const found=r.pickups
  for(let i=0;i<found.length;i++){
   if(this.collected.has(i))continue
   const point=found[i]
   if(Math.hypot(p[0]-point[0],p[2]-point[2])<1.53&&Math.abs(p[1]+0.86-point[1])<2.0){
    this.collected.add(i)
    this.notify('pickup',undefined,point)
   }
  }
  const standing=r.blocks[p[6]-1]
  if(standing?.kind==='secret'&&!s.secrets.includes(r.id)){
   s.secrets.push(r.id);this.credit(1,log(5+r.sector*12));this.notify('secret','Hidden cache  ·  +'+(5+r.sector*12)+' Flux',this.position)
  }
  if(p[6]===r.finish+1&&dist(p,this.finish)<=2.85)this.finishRun()
 }
}
