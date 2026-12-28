import { $,icon,crystal,asset,escapeText } from '../../website/shared'
import {Core,format,fmtTime,quantity,dist,clamp,ZERO} from '../../engine/core'
import type {Session} from '../session'
import {resources,icons,population} from '../state'
import {rank,skillCost,skills,lockReason} from '../economy/upgrades'
import type {Viewport} from '../../engine/rendering/renderer'
import {pretty,type Options,type Action} from '../../engine/input'
import {sectors} from '../../worlds/climate'
export function currency(id:number,size=21){return id===0?crystal(size):icon(icons[id],size,'currency c'+id)}
export function round(action:string,label:string,symbol:string,size=20){
 return `<button class="round" aria-label="${label}" data-act="${action}" title="${label}">${icon(symbol,size)}</button>`
}
export function key(name:string){return '<kbd>'+escapeText(name)+'</kbd>'}
export function control(o:Options,name:Action){return key(pretty(o.keys[name]))}
export function tokens(core:Core,s:Session['state'],opts:Options){
 return s.balances.map((b,i)=>i===0||b>ZERO/2||s.rates[i]>ZERO/2?`<span class="token" title="${resources[i]}">${currency(i,20)}<b>${format(b,opts.notation)}</b></span>`:'').join('')
}
export class Hud{
 element=$('#hud');toastEl=$('#toast')
 lastRev=-1
 timeout=0
 private amount=0
 private lastCount=''
 private lastHint=''
 private hasShot=false
 private lastRate=0
 constructor(public g:Session,public view:Viewport,public opts:Options){
  this.amount=quantity(g.state.balances[0]);this.mount()
 }
 mount(){
  const {opts:o,g}=this
  const s=g.state,r=g.route
  const tool=(a:Action,label:string,symbol:string,extra='')=>`<button id="btn-${a}" data-act="${a}" class="tool ${extra}" aria-label="${label}" title="${label} · ${pretty(o.keys[a])}">${icon(symbol,22)}<span>${label}</span>${control(o,a)}</button>`
  this.element.className=o.minimal?'minimal':''
  this.element.innerHTML=`
   <div class="tl"><button class="statusbox location" data-act="map" title="Choose a route">
     <div class="location-icon">${icon('map-pin',24)}</div>
     <div><span class="label">${sectors[r.sector].name}</span><h2>${r.name}</h2></div>${icon('chevron-down',17)}
   </button>
   <div id="objective" class="hint objective"></div></div>
   <button class="statusbox wallet" data-act="network" aria-label="Production details">
    <div class="energy-icon">${crystal(30)}</div>
    <span><small class="label">Energy</small><strong id="energy">0</strong></span>
    <span id="rate">+0/s</span>
    <span class="bank" id="bank"></span>
   </button>
   <div class="tr">
    <div class="row">${round('sound',o.sound?'Mute':'Unmute',o.sound?'volume-2':'volume-x')}${round('fullscreen','Fullscreen',document.fullscreenElement?'minimize':'maximize')}${round('menu','Pause menu','menu',22)}</div>
    <div id="clock"></div><span id="stats"></span>
   </div>
   <div class="world-label" id="target"></div>
   <div class="world-label" id="pad-label"></div>
   <div class="world-label" id="terminal-label"></div>
   <div id="dock">${tool('upgrades','Upgrades','chevrons-up','hot')}${tool('couriers','Couriers','bot')}${tool('map','Map','map')}${tool('build','Build','construction')}</div>
   <div id="help"></div><div id="abilities"></div>
   <div class="touch" id="touch">
    <div data-touch="stick" aria-label="Joystick"><i id="thumb"></i></div>
    <button data-touch="jump" aria-label="Jump">${icon('arrow-up',34)}</button><button data-touch="dash" aria-label="Dash">${icon('fast-forward',21)}</button>
    <button data-touch="sprint" aria-label="Sprint">${icon('footprints',20)}</button>
   </div>
  `
  this.lastRev=-1;this.lastCount='';this.lastHint=''
  this.refresh()
 }
 refresh(){
  const g=this.g,s=g.state,r=g.route,o=this.opts,l=g.line
  const n=population(s)
  $('#objective').innerHTML=`<span class="dot"></span><span>${l&&r.id===0&&!l.best.shortcut&&rank(s,'double')?'Double jump to the high pad on the left.':l?'Beat your best time of '+fmtTime(l.best.seconds):r.brief}</span>`
  const ability=(id:string,name:string,action:Action,symbol:string)=>rank(s,id)?`<div data-ability="${id}">${icon(symbol,19)}${name} ${control(o,action)}</div>`:''
  $('#abilities').innerHTML=ability('double','Double jump','jump','chevrons-up')+ability('dash','Dash','dash','fast-forward')+ability('hook','Grapple','grapple','cable')+ability('flight','Fly','flight','rocket')
  $('#btn-couriers span').textContent=n?'Couriers · '+n:'Couriers'
  $('#btn-build').hidden=r.sector===0&&!l&&s.mode!=='Sandbox'
  $('#touch [data-touch="dash"]').toggleAttribute('hidden',!rank(s,'dash'))
  $('#touch [data-touch="sprint"]').toggleAttribute('hidden',!rank(s,'sprint'))
  $('#target').innerHTML=`<div>${icon('flag',13,'solid')}<span>Relay</span><b></b></div><i></i>`
  $('#pad-label').innerHTML=`<div>${icon(rank(s,'double')?'chevrons-up':'lock',14)}<span>${rank(s,'double')?'Launch pad':'Double jump'}</span></div><i></i>`
  $('#terminal-label').innerHTML=`<button data-act="upgrades">${icon('chevrons-up',15)}<span>Upgrades</span>${control(o,'upgrades')}</button><i></i>`
  $('#rate').textContent='+'+format(s.rates[0],o.notation)+'/s'
  $('#stats').hidden=!o.fps
  this.lastRev=g.revision
 }
 toast(message:string,ms=2300){
  clearTimeout(this.timeout);this.toastEl.textContent=message;this.toastEl.classList.add('shown')
  this.timeout=window.setTimeout(()=>this.toastEl.classList.remove('shown'),ms)
 }
 burst(value:number){
   const e=document.createElement('div')
   e.className='receipt';e.innerHTML=crystal(20)+' +'+format(value,this.opts.notation)
   this.element.appendChild(e);setTimeout(()=>e.remove(),1100)
 }
 tick(dt:number,gamepad:boolean){
  const {g,view,opts:o}=this,s=g.state,r=g.route,p=g.p
  if(this.lastRev!==g.revision)this.refresh()
  this.amount+=(quantity(s.balances[0])-this.amount)*Math.min(1,dt*12)
  const cash=s.balances[0]>100||this.amount<0.005?s.balances[0]:Math.log10(this.amount)
  $('#energy').textContent=format(cash,o.notation,1)
  $('#stats').textContent=o.fps?view.backend+' · '+Math.round(view.fps)+' FPS':''
  const info=fmtTime(g.elapsed)
  const clocks=$('#clock')
  const count=g.collected.size+'/'+r.pickups.length
  if(this.lastCount!==count){
    clocks.innerHTML=`<span>${icon('timer',17)}<b>${info}</b></span><span>${crystal(18)}${count}</span>`
    this.lastCount=count
  }else $('b',clocks).textContent=info
  const now=Math.floor(view.t*5)
  if(now!==this.lastRate){
    this.lastRate=now
    $('#bank').innerHTML=s.balances.map((b,i)=>i>0&&b>ZERO/2?`<span>${currency(i,18)}${format(b,o.notation,1)}</span>`:'').join('')
    $('#btn-upgrades').classList.toggle('ready',skills.some(k=>!lockReason(s,k)&&s.balances[k.resource]>=skillCost(g.core,s,k)))
  }
  const terminal=dist(p,[-3.56,0,-1.38])<3.2
  const loc=(selector:string,v:ReturnType<Viewport['project']>,visible:boolean)=>{
   const el=$(selector)
   el.hidden=!v.visible||!visible||v.y<60||v.y>innerHeight-82
   if(!el.hidden)el.style.transform='translate('+v.x+'px,'+v.y+'px) translate(-50%,-100%)'
  }
  loc('#terminal-label',view.project([-3.56,2.21,-1.38]),terminal)
  loc('#target',view.project(g.finish,5.48),dist(p,g.finish)>7)
  $('#target b').textContent=Math.round(dist(p,g.finish))+' m'
  const pad=r.blocks.find(b=>b.kind==='boost')
  if(pad)loc('#pad-label',view.project(pad.at,1.12),p[2]>pad.at[2]+1&&!o.minimal)
  else $('#pad-label').hidden=true
  let which=gamepad?'pad':terminal?'terminal':!g.started?'idle':g.fallen>0?'fall':g.elapsed<11&&!g.line?'start':'run'
  if(this.lastHint!==which){
   this.lastHint=which
   const hint=which==='pad'?key('L')+' Move '+key('A')+' Jump '+key('R')+' Look':which==='terminal'?control(o,'upgrades')+' Open terminal':which==='idle'?control(o,'forward')+control(o,'left')+control(o,'back')+control(o,'right')+' Move <i></i>'+control(o,'jump')+' Jump <i></i>'+icon('mouse',17)+' Drag to look':which==='start'?control(o,'jump')+' Hold for a higher jump <i></i>'+control(o,'restart')+' Retry':which==='fall'?'Returning to launch…':control(o,'restart')+' Retry <i></i>'+control(o,'recenter')+' Center camera'
   $('#help').innerHTML=hint;$('#help').hidden=!o.hints
  }
 }
}
