import {Core,log,quantity,type View} from '../../engine/core'
import {level,type Progress} from '../state'
export type Branch='Mobility'|'Production'|'Automation'|'Infrastructure'|'Discovery'|'Prestige'
export const branches:Branch[]=['Mobility','Production','Automation','Infrastructure','Discovery','Prestige']
export interface Skill{
 id:string;name:string;branch:Branch;icon:string;effect:string
 max:number;resource:number;base:number;scale:number;requires?:string;world:number
}
export const skills:Skill[]=[]
function add(branch:Branch,id:string,name:string,icon:string,effect:string,base:number,max=1,scale=2,resource=0,world=0,requires?:string){
 skills.push({branch,id,name,icon,effect,base,max,scale,resource,world,requires})
}
add('Mobility','double','Double jump','chevrons-up','Jump again in midair. Reach the high launch pad on the left.',24)
add('Mobility','sprint','Sprint','footprints','Hold Shift to run 32% faster.',14)
add('Mobility','spring','Spring heels','arrow-big-up','Increase takeoff speed by 4% per rank.',38,5,2.1)
add('Mobility','stride','Long stride','wind','Increase running speed by 5% per rank.',48,8,1.9)
add('Mobility','dash','Air dash','fast-forward','Press E to burst forward, even in midair.',85,1,2,0,0,'double')
add('Production','yield','Bright coils','zap','Multiply every delivery by 1.5 per rank.',28,32,2.25)
add('Production','harvest','Hand tuning','hand-coins','Multiply manual rewards by 1.7 per rank.',34,24,2)
add('Automation','drive','Fast rotors','gauge','Increase courier travel speed by 15% per rank.',42,18,2.25)
add('Automation','cargo','Cargo rack','package-plus','Multiply courier payload by 1.35 per rank.',79,24,2.07)
add('Automation','memory','Route memory','memory-stick','Teach runners to reproduce air dashes and advanced moves.',115)
export function unlockedWorlds(s:Progress){return Math.max(...s.opened.map(i=>Math.floor(i/10)))+1}
export function rank(s:Progress,id:string){return s.mode==='Sandbox'?(skills.find(k=>k.id===id)?.max??0):level(s,id)}
export function skillCost(c:Core,s:Progress,k:Skill){return c.price(k.base,k.scale,level(s,k.id))}
export function lockReason(s:Progress,k:Skill):string{
 if(rank(s,k.id)>=k.max)return 'Max rank'
 if(unlockedWorlds(s)<=k.world)return 'Reach sector '+(k.world+1)
 if(k.requires&&!rank(s,k.requires))return 'Requires '+skills.find(a=>a.id===k.requires)?.name
 return ''
}
export function buy(c:Core,s:Progress,id:string){
 const k=skills.find(k=>k.id===id)
 if(!k||lockReason(s,k))return false
 const cost=skillCost(c,s,k)
 if(s.balances[k.resource]+1e-10<cost)return false
 s.balances[k.resource]=c.subtract(s.balances[k.resource],cost)
 s.skills[id]=level(s,id)+1
 return true
}
export function boost(s:Progress,manual=false){
 return rank(s,'yield')*log(1.5)+s.history.length*log(3)+(manual?rank(s,'harvest')*log(1.7):rank(s,'cargo')*log(1.35))
}
export function configure(s:Progress,c:View,speedCap=0){
 const n=(id:string)=>rank(s,id)
 c[8]=7.2*(1+n('stride')*0.05)
 c[9]=10.3*(1+n('spring')*0.04)
 c[10]=57+n('response')*8;c[11]=22+n('air')*3.8
 c[12]=n('double')+n('triple')
 c[13]=n('dash')+n('reserve')
 c[14]=21+1.5*n('thruster')
 c[15]=n('glide')?3.6-n('loft')*0.3:0
 c[16]=24-n('feather')*0.65
 c[17]=0.15+0.08*n('coast')
 c[18]=n('ledge')*0.53+n('mantle')*0.42
 c[19]=n('wall')+n('runwall')
 c[20]=speedCap
 c[21]=1+0.025*n('rebound')
 c[22]=n('flight')*3+n('tank')*1.75
 c[26]=n('hook')*16+n('cable')*3
 c[27]=1+n('sprint')*0.32
 c[29]=n('blink')*8+n('warp')*4
 c[31]=2.5-n('cooldown')*0.25
 c[32]=n('reverse')*0.82
 c[33]=n('slide');c[34]=n('pound')
 c[35]=0.18+n('jet')*0.02
 c[36]=19+n('winch')*2
 c[37]=1.5-n('transfer')*0.7
 c[39]=n('launch')*18
 c[40]=7+n('soar')*2
}
