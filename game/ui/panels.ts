import {icon,asset,site,$,$$,escapeText} from '../../website/shared'
import {format,fmtTime,quantity,log,ZERO} from '../../engine/core'
import {type Options,pretty,type Action} from '../../engine/input'
import {type Progress,resources,level,population} from '../state'
import {type Session} from '../session'
import {rank,skills,skillCost,lockReason,branches,type Skill,type Branch} from '../economy/upgrades'
import {couriers,capacity,allowed,deployCost,compute,performanceFor} from '../automation/network'
import {sectors} from '../../worlds/climate'
import {getRoute} from '../../worlds/routes'
import {type Hud,control,key,round,tokens,currency} from './hud'

export function btn(act:string,label:string,style='ghost',disabled=false,ic=''){
 return `<button class="action ${style}" data-act="${act}" ${disabled?'disabled':''}>${ic?icon(ic,18):''}${label}</button>`
}
export function cost(n:number,i:number,o:Options){
 return `<span class="token">${currency(i,18)}${format(n,o.notation,2)}</span>`
}
export function empty(symbol:string,title:string,note:string){
 return `<div class="empty">${icon(symbol,42)}<h3>${title}</h3><p>${note}</p></div>`
}
export class Panels{
 element=$('#screen')
 page='';prev=''
 branch:Branch='Mobility'
 type=0;selected=0;buyCount=1
 constructor(public g:Session,public hud:Hud,public opts:Options){}
 get open(){return !!this.page}
 show(page:string,keep=false){
   const s=this.g.state
   if(!keep){
    this.prev=this.page;this.page=page
    if(['couriers','network'].includes(page))this.selected=this.g.line?s.route:+(Object.keys(s.lines)[0]||s.route)
   }
   this.element.hidden=!this.open
   document.body.classList.toggle('open',this.open)
   if(!page){this.element.innerHTML='';return}
   this.draw(keep)
 }
 close(){
   this.show(this.g.result?'result':'')
 }
 header(title:string,symbol:string,eyebrow:string,closable=true){
   return `<div class="panelhead"><div class="row"><div class="badge">${icon(symbol,24)}</div><div><span class="label">${eyebrow}</span><h2>${title}</h2></div></div>
   <div class="row"><div class="balance">${tokens(this.g.core,this.g.state,this.opts)}</div>${closable?round('close','Close','x'):''}</div></div>`
 }
 draw(keep=false){
   const scroll=keep?this.element.querySelector('.scroll')?.scrollTop:0
   const prevFocus=keep?(document.activeElement as HTMLElement)?.dataset.act:null
   let body=''
   switch(this.page){
    case 'result':body=this.result();break
    case 'upgrades':body=this.upgrades();break
    case 'couriers':body=this.couriers();break
    case 'network':body=this.network();break
    case 'menu':body=this.menu();break
    case 'map':body=this.map();break
    default:body=this.header('Flight manual','book-open','Sky Relay')+this.controls()
   }
   this.element.innerHTML=`<section class="panel ${this.page}" role="dialog" aria-modal="true" aria-label="${escapeText(this.page)}">${body}</section>`
   if(scroll) $('.scroll',this.element).scrollTop=scroll
   if(prevFocus)$$<HTMLButtonElement>('[data-act]',this.element).find(b=>b.dataset.act===prevFocus)?.focus({preventScroll:true})
 }
 result(){
  const g=this.g,s=g.state,r=g.route,data=g.result!,first=r.id===0,l=g.line
  const newTime=data.run.seconds,record=data.old?data.adopted:false
  const gains=data.improvement>0?'+'+(data.improvement*100).toFixed(1)+'% production':''
  const intro=first&&(!rank(s,'double')||!population(s))
  const preview=first&&rank(s,'double')&&!data.run.shortcut
  const goal=intro?'Equip Double jump and send a Runner along your recording.':preview?'Try the launch pad on the left. Jump again near the top of your first jump.':record?'Your couriers now follow the faster path.':'Your route is saved. Couriers can run it while you explore.'
  const title=record?'New best!':data.newRoute?'Relay online!':'Route complete'
  const quick=(id:string,paid:boolean,ic:string,name:string,price:number)=>`<button data-act="${id}" class="quick ${paid?'paid':''}" ${paid||s.balances[0]+1e-8<price?'disabled':''}>${icon(paid?'check':ic,23)}<span>${name}<small>${paid?id==='deploy'?'Earning '+format(s.rates[0],this.opts.notation)+'/s':'Equipped':id==='deploy'?'Deploy courier':'Learn ability'}</small></span>${paid?'':cost(price,0,this.opts)}</button>`
  return `<div class="result-top"><div class="badge">${icon(record?'trophy':'flag',30)}</div>
  <div class="label">${r.name}</div><h2>${title}</h2>
  <div class="payout">${currency(data.resource,30)} +${format(data.reward,this.opts.notation)} ${resources[data.resource]}</div></div>
  <div class="summary"><div><small>Run time</small><b>${fmtTime(newTime)}</b></div><div><small>Best time</small><b>${fmtTime(l.best.seconds)}</b></div><div><small>Collected</small><b>${data.run.charges} / ${r.pickups.length}</b></div></div>
  ${gains?`<div class="gains">${icon('trending-up',18)} ${gains}</div>`:''}
  <div class="result-copy"><p>${goal}</p></div>
  ${first?`<div class="row purchases">${quick('buy:double',!!rank(s,'double'),'chevrons-up','Double jump',log(24))}${quick('deploy',population(s)>0,'bot','Runner',deployCost(g.core,s,0))}</div>`:
  `<div class="row purchases">${btn('upgrades','Upgrades','ghost',false,'chevrons-up')}${btn('couriers','Couriers','ghost',false,'bot')}</div>`}
  <div class="result-foot">${btn('restart',preview?'Try shortcut':'Run again','',false,'rotate-ccw')}${btn('map','Route map','ghost',false,'map')}</div>`
 }
 upgrades(){
  const g=this.g,s=g.state,o=this.opts
  const tiles=skills.filter(k=>k.branch===this.branch).map(k=>{
   const lvl=rank(s,k.id),price=skillCost(g.core,s,k),why=lockReason(s,k)
   const max=lvl===k.max,ready=!why&&s.balances[k.resource]+1e-9>=price
   return `<article class="skill ${max?'bought':ready?'buyable':''}"><div class="row"><div class="badge">${icon(k.icon,24)}</div><div><h3>${k.name}</h3><span class="sub">${max?'Equipped':k.max===1?'Ability':'Rank '+lvl+' / '+k.max}</span></div></div>
    <p>${k.effect}</p><div class="spread"><small>${why||'Rank '+lvl+' → '+(lvl+1)}</small>
    ${max?icon('check',21):btn('buy:'+k.id,cost(price,k.resource,o),'sm',!ready,'plus')}</div></article>`
  }).join('')
  return this.header('Upgrades','chevrons-up','Relay terminal')+`<div class="tabrow">${branches.filter(b=>skills.some(k=>k.branch===b)).map(b=>`<button data-act="branch:${b}" class="${b===this.branch?'active':''}">${b}</button>`).join('')}</div>
  <div class="scroll"><div class="skillgrid">${tiles}</div></div>`
 }
 couriers(){
   const g=this.g,s=g.state,l=s.lines[this.selected],u=couriers[this.type],o=this.opts
   const header=this.header('Couriers','bot',population(s)+' / '+capacity(s)+' deployed')
   if(!l)return header+empty('route','Record a run first','Reach the glowing ring to save your path. Then you can deploy a courier.')
   const price=deployCost(g.core,s,this.type,this.buyCount)
   const perf=performanceFor(g.core,s,this.selected,l,this.type)
   const attach=allowed(s,l,this.type)
   const disabled=!attach||s.balances[0]+1e-9<price||population(s)+this.buyCount>capacity(s)
   return header+`<div class="scroll"><div class="hangar">
    <div class="roster">${couriers.map((v,i)=>`<button data-act="type:${i}" class="${i===this.type?'active':''}"><img src="${asset('art/unit-'+(i+2)+'.webp')}" alt=""><b>${v.name}</b>${!allowed(s,l,i)?icon('lock',15):'<span>×'+l.fleet[i]+'</span>'}</button>`).join('')}</div>
    <div class="unitinfo"><div class="profile"><img alt="${u.name}" src="${asset('art/unit-'+(this.type+2)+'.webp')}"><div><span class="label">${u.tag}</span><h2>${u.name}</h2></div></div>
    <p>${u.hint}</p><div class="summary"><div><small>Speed</small><b>${perf.pace.toFixed(2)}×</b></div><div><small>Cycle</small><b>${perf.cycle.toFixed(2)} s</b></div>
    <div><small>Unit output</small><b>${format(perf.payload-log(perf.cycle),o.notation)}/s</b></div></div>
    <div class="row selectline">${icon('route',20)}<select aria-label="Assign route" data-field="line">${Object.keys(s.lines).map(id=>`<option value="${id}" ${this.selected===+id?'selected':''}>${getRoute(+id).name}</option>`).join('')}</select></div>
    ${attach?'':'<p class="warn">Requires '+(s.opened.some(id=>Math.floor(id/10)>=u.sector)?'Route memory':sectors[u.sector]?.name??'a later sector')+'</p>'}
    <div class="row units">${[1,10,100].map(n=>btn('count:'+n,'×'+n,'sm '+(n===this.buyCount?'':'ghost'))).join('')}${btn('deploy','Deploy '+cost(price,0,o),'',disabled)}</div>
    </div></div></div>`
 }
 network(){
  const s=this.g.state,o=this.opts
  return this.header('Network','network','Production dashboard')+`<div class="scroll"><div class="summary">${s.rates.slice(0,4).map((rate,i)=>`<div><small>${resources[i]}</small><b>${format(rate,o.notation)}/s</b></div>`).join('')}</div>
   ${Object.entries(s.lines).map(([id,l])=>`<article class="line spread"><div><h3>${getRoute(+id).name}</h3><p>${fmtTime(l.best.seconds)} · ${l.fleet.reduce((a,b)=>a+b,0)} couriers</p></div><strong>${format(this.g.production.byLine[+id],o.notation)}/s</strong>${btn('assign:'+id,'Assign','sm ghost')}</article>`).join('')||empty('waypoints','No saved routes','Reach a relay to record your first route.')}</div>`
 }
 map(){
  const g=this.g
  return this.header('Route map','map','Flight desk')+`<div class="scroll"><article class="line spread"><div><h3>${g.route.name}</h3><p>${sectors[g.route.sector].name}</p></div>${btn('restart','Launch','sm')}</article></div>`
 }
 menu(){
   return `<div class="menuinner"><span class="label">Sky Relay</span><h2>Paused</h2>
    ${btn('close','Resume','',false,'play')}
    ${btn('restart','Restart route','ghost',false,'rotate-ccw')}
    ${btn('upgrades','Upgrades','ghost',false,'chevrons-up')}
    ${btn('network','Production','ghost',false,'network')}
    ${btn('controls','Controls','ghost',false,'gamepad-2')}
    <a class="action ghost" href="${site()}">${icon('home',18)}Home</a></div>`
 }
 controls(){return `<div class="scroll"><div class="formgrid">${Object.entries(this.opts.keys).map(([action,code])=>`<div class="spread"><span>${action}</span>${key(pretty(code))}</div>`).join('')}</div></div>`}
}
