import {Core,log,ZERO} from '../../engine/core'
import {type Progress,type Line,population} from '../state'
import {boost,rank,unlockedWorlds} from '../economy/upgrades'
import {getRoute} from '../../worlds/routes'
export const couriers=[
 {id:'runner',name:'Runner',tag:'Quick ground routes',hint:'Darts along short paths. Earns 25% extra on quick runs.',speed:1.06,carry:1,cost:18,sector:0,mask:1,color:'#ffc536'},
 {id:'climber',name:'Climber',tag:'Vertical routes',hint:'Magnetic claws earn 80% extra above six metres.',speed:0.96,carry:1.3,cost:110,sector:0,mask:9,color:'#29e8be'},
 {id:'jumper',name:'Jumper',tag:'Launch pads',hint:'Twin rockets double its load on a launch route.',speed:1.2,carry:1.3,cost:260,sector:1,mask:143,color:'#ff7945'},
 {id:'glider',name:'Glider',tag:'Open air',hint:'Swept wings increase payload over the long crossings.',speed:1.35,carry:1.5,cost:1200,sector:2,mask:543,color:'#61beff'},
 {id:'hauler',name:'Hauler',tag:'Bulk transfer',hint:'Carries four loads at a time. Built for Matter.',speed:0.68,carry:4,cost:4800,sector:3,mask:31,color:'#ff9a50'},
 {id:'synchronizer',name:'Synchronizer',tag:'Resonance',hint:'Conducts the whole line. Each one improves its combined yield.',speed:1.1,carry:2.1,cost:12000,sector:3,mask:1023,color:'#a895ff'},
 {id:'architect',name:'Architect',tag:'Infrastructure',hint:'Every machine on the route adds 25% carrying capacity.',speed:0.93,carry:3.6,cost:198000,sector:5,mask:1023,color:'#fc8197'},
 {id:'quantum',name:'Quantum',tag:'Instant return',hint:'Ignores travel restrictions and folds the return trip into a blink.',speed:2.02,carry:6,cost:2.6e6,sector:6,mask:1023,color:'#93f7ff'}
]
export function capacity(s:Progress){return s.mode==='Sandbox'?1e6:12+rank(s,'hangar')*24}
export function deployCost(c:Core,s:Progress,type:number,count=1){
 const unit=couriers[type]
 const deployed=population(s)
 const curve=1.14,discount=0.88**rank(s,'bulk')
 if(deployed>=32)return log(unit.cost*curve**32*count*discount)
 const scaled=Math.min(count,32-deployed)
 return log(unit.cost*discount*(curve**deployed*(curve**scaled-1)/(curve-1)+(count-scaled)*curve**32))
}
export function allowed(s:Progress,line:Line,type:number){
 const u=couriers[type]
 if(!u)return false
 if(s.mode==='Sandbox')return true
 if(unlockedWorlds(s)<=u.sector)return false
 const permit=u.mask|(rank(s,'memory')?1023:0)
 return (line.best.flags&~permit)===0
}
export function deploy(c:Core,s:Progress,id:number,type:number,count=1){
 const l=s.lines[id]
 if(!l||!Number.isInteger(count)||count<=0||!allowed(s,l,type)||population(s)+count>capacity(s))return false
 const cost=deployCost(c,s,type,count)
 if(s.mode!=='Sandbox'&&s.balances[0]+1e-10<cost)return false
 if(s.mode!=='Sandbox')s.balances[0]=c.subtract(s.balances[0],cost)
 l.fleet[type]+=count
 return true
}
export function performanceFor(c:Core,s:Progress,id:number,l:Line,type:number){
 const u=couriers[type], r=getRoute(id)
 const pace=u.speed*(1+rank(s,'drive')*0.15)
 const wait=l.orders.reduce((sum,o)=>sum+(o.command==='Hold'?o.value:0),0)
 const recall=type===7?0.1:1.3
 const cycle=c.cycle(l.best.seconds,pace,wait,recall)
 const conditional=[l.best.seconds<6?1.25:1,r.blocks[r.finish].at[1]>=6?1.8:1,l.best.shortcut?2:1,r.blocks.length>=10?1.8:1,r.resource===2?1.7:1,1,1+(s.works[id]?.length||0)*0.25,1][type]
 const payload=log(r.pay*0.34*u.carry*conditional)+boost(s)+log(1+0.1*Math.sqrt(l.fleet[5]))
 const rate=c.rate(l.fleet[type],payload,cycle,l.active&&allowed(s,l,type)?1:0)
 return {rate,payload,cycle,recall,pace,wait}
}
export function compute(c:Core,s:Progress){
 const rates:number[]=Array(5).fill(ZERO), byLine:Record<number,number>={}
 for(const [key,l] of Object.entries(s.lines)){
   const id=+key,r=getRoute(id)
   let total=ZERO
   for(let type=0;type<l.fleet.length;type++){
    if(!l.fleet[type])continue
    total=c.add(total,performanceFor(c,s,id,l,type).rate)
   }
   byLine[id]=total
   rates[r.resource]=c.add(rates[r.resource],total)
 }
 return {rates,byLine}
}
