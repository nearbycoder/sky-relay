import {idle,type Input,type Session} from '../game/session'
import {clamp,type Notation} from './core'
import type {Viewport,VisualSettings} from './rendering/renderer'

export const bindings={
 forward:'KeyW',back:'KeyS',left:'KeyA',right:'KeyD',jump:'Space',sprint:'ShiftLeft',dash:'KeyE',dive:'KeyQ',grapple:'KeyF',flight:'KeyV',blink:'KeyT',reverse:'KeyG',launch:'KeyL',
 restart:'KeyR',upgrades:'KeyU',couriers:'KeyC',map:'KeyM',build:'KeyB',network:'KeyN',recenter:'KeyZ',menu:'Escape',hide:'KeyH'
}
export type Action=keyof typeof bindings
export const pretty=(code:string)=>code.replace(/^Key|^Digit/,'').replace('ShiftLeft','Shift').replace('Arrow','').replace('Escape','Esc')
export interface Options extends VisualSettings{
 sound:boolean;music:number;effects:number;look:number;invert:boolean;cap:number;minimal:boolean;notation:Notation
 keys:Record<Action,string>;hints:boolean;fps:boolean;assist:boolean
}
export function defaults():Options{
 return {quality:'Balanced',backend:'Auto',motion:!matchMedia('(prefers-reduced-motion: reduce)').matches,fov:58,distance:8.2,trails:true,
 sound:true,music:0.44,effects:0.7,look:0.92,invert:false,cap:0,minimal:false,notation:'Compact',keys:{...bindings},hints:true,fps:false,assist:false}
}
export class Controls{
 down=new Set<string>();edges=new Set<string>()
 drag?:{id:number;x:number;y:number}
 stick?:{id:number;x:number;y:number;sx:number;sy:number}
 lookX=0;lookY=0
 gamepad=false
 private previous:boolean[]=[]
 capture?:Action
 constructor(public view:Viewport,public opts:Options,private dispatch:(a:Action|string)=>void,private audio:()=>void){
   window.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.metaKey||e.altKey||e.repeat)return
    if(this.capture){e.preventDefault();dispatch('key:'+e.code);return}
    if(e.target instanceof HTMLInputElement||e.target instanceof HTMLTextAreaElement||e.target instanceof HTMLSelectElement){if(e.code==='Escape')dispatch('menu');return}
    if(e.target instanceof HTMLButtonElement&&(e.code==='Space'||e.code==='Enter')&&document.body.classList.contains('open'))return
    if(e.code==='Enter'&&document.body.classList.contains('open')){dispatch('enter');return}
    if(e.code==='ArrowDown'||e.code==='ArrowUp'||e.code==='ArrowLeft'||e.code==='ArrowRight'){this.down.add(e.code);e.preventDefault();return}
    const a=(Object.keys(opts.keys) as Action[]).find(k=>opts.keys[k]===e.code)
    if(!a)return
    e.preventDefault()
    audio();this.gamepad=false
    this.down.add(a);this.edges.add(a)
    dispatch(a)
   })
   window.addEventListener('keyup',e=>{
    this.down.delete(e.code)
    for(const [key,code] of Object.entries(this.opts.keys))if(code===e.code)this.down.delete(key)
   })
   const canvas=view.canvas
   canvas.addEventListener('pointerdown',e=>{
    if(e.button>2)return
    canvas.setPointerCapture(e.pointerId)
    this.drag={id:e.pointerId,x:e.clientX,y:e.clientY}
    audio()
   })
   canvas.addEventListener('contextmenu',e=>e.preventDefault())
   window.addEventListener('pointermove',e=>{
    const d=this.drag
    if(d?.id===e.pointerId){
      this.orbit(e.clientX-d.x,e.clientY-d.y)
      d.x=e.clientX;d.y=e.clientY
    }
    const a=this.stick
    if(a?.id===e.pointerId){
      a.sx=clamp((e.clientX-a.x)/43,-1,1);a.sy=clamp((e.clientY-a.y)/43,-1,1)
      const thumb=document.getElementById('thumb')!
      thumb.style.transform='translate('+a.sx*36+'px,'+a.sy*36+'px)'
    }
   })
   const release=(e:PointerEvent)=>{
    if(e.pointerId===this.drag?.id)this.drag=undefined
    if(e.pointerId===this.stick?.id){
      this.stick=undefined
      document.getElementById('thumb')!.style.transform='none'
    }
   }
   window.addEventListener('pointerup',release);window.addEventListener('pointercancel',release)
   canvas.addEventListener('wheel',e=>{view.radius=clamp(view.radius+e.deltaY*0.008,4.6,13.4)},{passive:true})
   window.addEventListener('blur',()=>this.clear())
   document.addEventListener('pointerdown',e=>{
    const target=(e.target as HTMLElement).closest<HTMLElement>('[data-touch]')
    if(!target)return
    e.preventDefault()
    const which=target.dataset.touch!
    if(which==='stick'){
     const p=target.getBoundingClientRect()
     this.stick={id:e.pointerId,x:p.x+p.width/2,y:p.y+p.height/2,sx:0,sy:0}
    }else{
     target.setPointerCapture(e.pointerId)
     this.down.add(which);this.edges.add(which)
     target.onlostpointercapture=()=>this.down.delete(which)
    }
    audio()
   })
 }
 orbit(x:number,y:number){
   if(Math.abs(x)+Math.abs(y)>0.2)this.steeringDelay=1.5
   this.view.yaw-=x*0.006*this.opts.look
   this.view.pitch=clamp(this.view.pitch+y*(this.opts.invert?-1:1)*0.004*this.opts.look,-0.14,1.28)
 }
 clear(){this.down.clear();this.edges.clear();this.drag=undefined;this.stick=undefined;this.lookX=0;this.lookY=0}
 pad(dt:number){
  const pad=navigator.getGamepads?.().find(Boolean)
  if(!pad)return
  const dead=(v:number)=>Math.abs(v)>0.14?v:0
  const axis=pad.axes.map(dead)
  const open=document.body.classList.contains('open')
  const actions=open?['enter','menu','upgrades','map','','','','','','menu','','','padPrev','padNext','padPrev','padNext']:
    ['jump','dash','grapple','upgrades','sprint','dive','flight','blink','map','menu','recenter','network','couriers','build','restart','launch']
  if(!open){
    this.orbit((axis[2]||0)*dt*430,(axis[3]||0)*dt*430)
    this.lookX=axis[0]||0;this.lookY=axis[1]||0
  }
  pad.buttons.forEach((b,i)=>{
    const action=actions[i];if(!action)return
    if(b.pressed&&!this.previous[i]){
      this.gamepad=true;this.audio()
      this.down.add(action);this.edges.add(action);this.dispatch(action)
    }
    if(!b.pressed&&this.previous[i])this.down.delete(action)
  })
  this.previous=pad.buttons.map(b=>b.pressed)
 }
 private steeringDelay=0
 steer(g:Session,dt:number){
    this.steeringDelay-=dt
    if(!this.opts.assist||this.drag||this.steeringDelay>0||this.down.has('ArrowLeft')||this.down.has('ArrowRight')||g.exploring)return
    if(!this.down.has('forward')&&this.lookY>=-0.4&&(this.stick?.sy??0)>=-0.4)return
    const i=g.p[6]-1
    if(i<0||i>=g.route.finish||i===0&&g.route.id%10!==0||g.p[15]<0.08)return
    const to=g.route.blocks[i+1].at
    const angle=Math.atan2(g.p[0]-to[0],g.p[2]-to[2])
    const diff=Math.atan2(Math.sin(angle-this.view.yaw),Math.cos(angle-this.view.yaw))
    if(Math.abs(diff)<1.3)this.view.yaw+=diff*(1-Math.exp(-dt*2.62))
 }
 read(dt:number):Input{
  const is=(action:string)=>this.down.has(action)
  this.view.yaw+=(+is('ArrowLeft')-+is('ArrowRight'))*dt*2.33
  this.view.pitch=clamp(this.view.pitch+(+is('ArrowDown')-+is('ArrowUp'))*dt*1.5,-0.14,1.28)
  const a=this.view.yaw,cos=Math.cos(a),sin=Math.sin(a)
  const x=+is('right')-+is('left')+(this.stick?.sx||this.lookX),z=+is('back')-+is('forward')+(this.stick?.sy||this.lookY)
  const len=Math.max(1,Math.hypot(x,z))
  const edge=(key:string)=>this.edges.has(key)
  const input:Input={x:(x*cos+z*sin)/len,z:(-x*sin+z*cos)/len,lookX:-sin,lookZ:-cos,press:edge('jump'),held:is('jump'),sprint:is('sprint'),dash:edge('dash'),dive:edge('dive'),grapple:edge('grapple'),flight:is('flight'),blink:edge('blink'),reverse:edge('reverse'),launch:edge('launch')}
  this.edges.clear()
  return input
 }
}
