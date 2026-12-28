import '../website/base.css'
import './ui/hud.css'
import './ui/panels.css'
import {Core,STEP,format,log} from '../engine/core'
import {Viewport} from '../engine/rendering/renderer'
import {Controls,defaults,type Options} from '../engine/input'
import {Mixer} from '../engine/audio/mixer'
import {newGame,population,level} from './state'
import {rank,skills} from './economy/upgrades'
import {Session} from './session'
import {Hud} from './ui/hud'
import {Panels} from './ui/panels'
import {asset,$,$$,icon,site,escapeText} from '../website/shared'

async function main(){
 const stage=(text:string)=>{$('#loadinfo').textContent=text}
 const canvas=$<HTMLCanvasElement>('#world')
 if(!window.WebAssembly)throw Error('This browser needs WebAssembly to run Sky Relay.')
 const settings=defaults()
 const mixer=new Mixer(settings)
 const [core,view]=await Promise.all([Core.load(),Viewport.create(canvas,settings,stage)])
 stage('Aligning the stepping stones')
 const g=new Session(core,newGame())
 const hud=new Hud(g,view,settings),panels=new Panels(g,hud,settings)
 const controls=new Controls(view,settings,dispatch,()=>mixer.unlock())
 view.load(g);view.frame(g,0);hud.tick(0,false)
 const loading=$('#loading')
 loading.style.opacity='0';loading.style.pointerEvents='none';setTimeout(()=>loading.remove(),520)
 const focus=()=>canvas.focus({preventScroll:true})
 function show(page:string){
   controls.clear();panels.show(page)
   if(!page)focus()
 }
 function restart(){
   g.reset();view.resetCamera();show('');hud.mount()
 }
 function dispatch(action:string){
  const [a,k]=action.split(':'),s=g.state
  if(a==='menu'){
    if(!panels.open)show('menu')
    else if(panels.page==='result')show('menu')
    else show(g.result?'result':'')
    return
  }
  if(a==='close'){show(g.result?'result':'');return}
  if(a==='restart'){restart();return}
  if(a==='enter'){
    const btn=document.activeElement as HTMLButtonElement
    if(btn?.matches('#screen button'))btn.click()
    else if(g.result)restart()
    else if(panels.open)show('')
    return
  }
  if(a==='padNext'||a==='padPrev'){
    const all=$$<HTMLButtonElement>('#screen button:not(:disabled),#screen a')
    all[(all.indexOf(document.activeElement as HTMLButtonElement)+(a==='padNext'?1:-1)+all.length)%all.length]?.focus()
    return
  }
  if(a==='recenter'){view.resetCamera();return}
  if(a==='hide'){settings.minimal=!settings.minimal;hud.mount();return}
  if(a==='fullscreen'){
    if(document.fullscreenElement)void document.exitFullscreen()
    else if(document.documentElement.requestFullscreen)void document.documentElement.requestFullscreen().catch(()=>hud.toast('Fullscreen is unavailable here.'))
    else hud.toast('Use your browser’s fullscreen control.')
    return
  }
  if(a==='sound'){settings.sound=!settings.sound;if(settings.sound)mixer.unlock();hud.mount();return}
  if(['upgrades','map','couriers','network','controls','build'].includes(a)){
    if(panels.page===a){show(g.result?'result':'');return}
    if(a==='upgrades')panels.branch='Mobility'
    if(a==='couriers'){panels.type=0;panels.buyCount=1}
    show(a);return
  }
  if(a==='fastbuy'&&g.receipt){if(g.purchase('double'))hud.toast('Double jump equipped',1300);return}
  if(a==='fastdeploy'&&g.receipt){if(g.deploy(g.receipt.id))hud.toast('Runner online',1300);return}
  if(a==='rerun'&&g.receipt){g.travel(g.receipt.id);view.resetCamera();hud.mount();return}
  if(a==='assign'){show('couriers');panels.selected=+k;panels.draw();return}
  if(!panels.open)return
  if(a==='branch')panels.branch=k as typeof panels.branch
  else if(a==='buy'){
    if(g.purchase(k))hud.toast((skills.find(v=>v.id===k)?.name??k)+' installed',1300)
    else hud.toast('More resources needed.')
  }else if(a==='type')panels.type=+k
  else if(a==='count')panels.buyCount=+k
  else if(a==='deploy'){
    const result=panels.page==='result'
    const n=result?1:panels.buyCount
    if(g.deploy(result?s.route:panels.selected,result?0:panels.type,n))hud.toast(n===1?'Courier online':n+' couriers online',1400)
    else hud.toast('Check capacity, route abilities and Energy.')
  }else return
  panels.draw(true)
 }
 document.addEventListener('fullscreenchange',()=>{view.resize();hud.mount()})
 window.addEventListener('resize',()=>view.resize())
 document.addEventListener('click',e=>{
   const target=(e.target as HTMLElement).closest<HTMLElement>('[data-act]')
   if(!target||target.matches(':disabled'))return
   mixer.unlock();mixer.sound('press');dispatch(target.dataset.act!)
   if(!panels.open)focus()
 })
 document.addEventListener('change',e=>{
   const target=e.target as HTMLSelectElement
   if(target.dataset.field==='line'){panels.selected=+target.value;panels.draw(true)}
 })
 document.addEventListener('visibilitychange',()=>{if(document.hidden&&!panels.open)show('menu');clock=performance.now()})
 const flash=$('#flash')
 let clock=performance.now(),acc=0,menuClock=0
 function render(now:number){
   const dt=Math.min(0.12,Math.max(0,(now-clock)/1000))
   clock=now;controls.pad(dt)
   if(!panels.open){
     acc+=dt
     while(acc+1e-9>=STEP){
       g.tick(controls.read(STEP))
       acc-=STEP
       if(g.result&&!g.continueJourney()){show('result');acc=0;break}
     }
   }else{
     menuClock+=dt
     if(menuClock>=0.1){
       g.accrue(menuClock);menuClock=0
       const balance=$('#screen .balance')
       if(balance){
         const nums=$$('b',balance)
         let j=0
         g.state.balances.forEach((n,i)=>{if((i===0||n>-1e29||g.state.rates[i]>-1e29)&&nums[j])nums[j++].textContent=format(n,settings.notation)})
       }
     }
   }
   for(const e of g.events){
    mixer.sound(e.type)
    if(e.text)hud.toast(e.text)
    if(e.position)view.fx.burst(e.position,e.type,view.t)
    if(e.type==='fall'||e.type==='travel')view.resetCamera()
    if(e.type==='pickup')hud.burst(log(g.route.pay*0.12))
    if(['boost','best','finish','ascend'].includes(e.type)&&settings.motion){
     flash.classList.remove('fire');void flash.offsetWidth;flash.classList.add('fire')
    }
   }
   g.events.length=0
   mixer.update(dt,population(g.state),g.route.sector,panels.open)
   if(!panels.open||g.result||view.freeCamera){
    view.frame(g,dt,panels.open&&!g.result);hud.tick(dt,controls.gamepad)
   }
   requestAnimationFrame(render)
 }
 if(import.meta.env.DEV)Object.assign(window,{relay:{g,hud,panels,view,controls,dispatch,settings}})
 requestAnimationFrame(render)
}
main().catch(err=>{
 console.error(err)
 const boot=$('.boot')
 boot.innerHTML=`<img src="${asset('mark.svg')}" alt=""><strong>Launch interrupted</strong><p id="loadinfo">${escapeText(err.message)}<br>Use a current browser with hardware acceleration and WebGL 2 or WebGPU enabled.</p><a class="action" href="">Retry</a><a class="action ghost" href="${site()}">Back home</a>`
})
