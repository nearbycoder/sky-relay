import {bindings,defaults,pretty,type Options,type Action} from '../../engine/input'
import {localGet,localSet} from '../saves/storage'
import {icon,escapeText} from '../../website/shared'
import {btn,notice,tabs,opt,fact} from './widgets'
import {key} from './hud'
import type {Viewport} from '../../engine/rendering/renderer'
import {clamp} from '../../engine/core'
export const optionLists={quality:['Low','Balanced','High'],backend:['Auto','WebGPU','WebGL 2'],notation:['Compact','Scientific','Engineering']}
export const limits={fov:[46,85,1],distance:[5,13,0.1],cap:[0,35,1],music:[0,1,0.01],effects:[0,1,0.01],look:[0.2,2.8,0.01]}
export function setOption(o:Options,k:string,value:unknown){
 if(!Object.hasOwn(o,k)||k==='keys')return false
 if(Object.hasOwn(optionLists,k)){
   if(!(optionLists[k as keyof typeof optionLists] as string[]).includes(String(value)))return false
 }else if(Object.hasOwn(limits,k)){
   const [min,max]=limits[k as keyof typeof limits]
   if(!Number.isFinite(Number(value)))return false
   value=clamp(Number(value),min,max)
 }else if(typeof value!=='boolean')return false
 Object.assign(o,{[k]:value});return true
}
export function loadOptions(){
 const o=defaults()
 try{
  const data=JSON.parse(localGet('settings')||'{}')
  for(const [k,v] of Object.entries(data))setOption(o,k,v)
  const keys=Object.keys(o.keys) as Action[]
  if(data.keys&&new Set(keys.map(k=>data.keys[k])).size===keys.length&&keys.every(k=>/^[A-Za-z0-9]{1,30}$/.test(data.keys[k]))){
   for(const k of keys)o.keys[k]=data.keys[k]
  }
 }catch{}
 return o
}
export function saveOptions(o:Options){localSet('settings',JSON.stringify(o))}
const names:Partial<Record<Action,string>>={dive:'Slide / ground pound',grapple:'Grapple',blink:'Blink',flight:'Powered flight',reverse:'Reverse gravity',launch:'Launch',hide:'Minimal HUD',recenter:'Center camera',restart:'Return to station',menu:'Menu',network:'Production'}
const readout=(k:string,n:number)=>['music','effects'].includes(k)?Math.round(100*n)+'%':k==='fov'?n+'°':k==='distance'?n.toFixed(1)+' m':k==='cap'?n?n+' m/s':'Off':n.toFixed(2)+'×'
export class Settings{
 tab='Display'
 capture?:Action
 constructor(private o:Options,private view:Viewport){}
 map(k:Action,code:string){
  const keys=this.o.keys
  if(!Object.hasOwn(keys,k)||!/^[a-zA-Z0-9]+$/.test(code)||code.startsWith('Arrow')||['Tab','Enter','MetaLeft','MetaRight','AltLeft','AltRight','F5','F12'].includes(code))return false
  const existing=(Object.keys(keys) as Action[]).find(a=>keys[a]===code)
  if(existing)keys[existing]=keys[k]
  keys[k]=code
  return true
 }
 update(k:string,v:unknown){
  if(!setOption(this.o,k,v))return false
  if(k==='quality')this.view.resize()
  if(k==='distance')this.view.radius=this.o.distance
  const hint=document.getElementById('range-'+k)
  if(hint)hint.textContent=readout(k,Number(v))
  return true
 }
 content(){
  const o=this.o,tab=this.tab
  const slider=(k:keyof typeof limits,title:string)=>{
   const [a,b,step]=limits[k]
   return fact(title,`<div class="row range"><input type="range" aria-label="${title}" data-option="${k}" min="${a}" max="${b}" step="${step}" value="${o[k]}"><b id="range-${k}">${readout(k,o[k])}</b></div>`)
  }
  const toggle=(k:keyof Options,name:string)=>fact(name,`<button role="switch" aria-label="${name}" aria-checked="${o[k]}" class="switch" data-act="toggle:${k}"><i></i></button>`)
  const choices=(k:keyof typeof optionLists,name:string)=>fact(name,`<select aria-label="${name}" data-option="${k}">${optionLists[k].map(option=>opt(option,option,o[k]===option)).join('')}</select>`)
  let body=''
  if(tab==='Display')body=choices('quality','Graphics')+choices('backend','Renderer')+
    notice('Running on '+this.view.backend+'. Renderer changes take effect after a refresh. High includes contact shadows, volumetric fog, bloom and planar reflections. Low reduces the render resolution.','monitor')+
    slider('fov','Field of view')+slider('distance','Camera distance')+toggle('motion','Speed effects and flashes')+toggle('trails','Courier paths')+toggle('fps','Performance overlay')+
    fact('Fullscreen',btn('fullscreen',document.fullscreenElement?'Exit':'Enter','sm ghost',false,'maximize'))
  if(tab==='Play')body=slider('cap','Speed limit')+slider('look','Look sensitivity')+toggle('invert','Invert vertical look')+toggle('assist','Follow bends')+toggle('minimal','Minimal HUD')+toggle('hints','Show control hints')+choices('notation','Number format')+
    notice('The speed limit affects walking and sprinting. Dash and launch pads keep their full range. Follow bends gently steers the camera toward the next landing.','wind')
  if(tab==='Audio')body=toggle('sound','Sound')+slider('music','Adaptive music')+slider('effects','Sound effects')+notice('The soundtrack changes as you train couriers and bring new districts online.','music-2')
  if(tab==='Keys')body=notice('Choose an action, then press a key. Reusing a key swaps the two bindings. Escape cancels. Drag to rotate, use the wheel to zoom, or look around with the arrow keys.','keyboard')+
   '<div class="formgrid">'+(Object.keys(o.keys) as Action[]).map(a=>fact(names[a]||a,btn('bind:'+a,this.capture===a?'Press a key':key(pretty(o.keys[a])),'sm ghost'))).join('')+'</div>'+
   '<div class="row wrap">'+btn('resetKeys','Reset bindings','sm ghost',false,'rotate-ccw')+'</div>'
  if(tab==='Gamepad')body=notice('Connect a standard controller and press a button. The HUD switches when you use it.','gamepad-2')+'<div class="formgrid">'+[
   ['Move / look','L / R sticks'],['Jump / glide','A'],['Air dash','B'],['Grapple','X'],['Upgrades','Y'],['Sprint','LB'],['Slide / dive','RB'],['Flight','LT'],['Blink','RT'],['Camera / network','L3 / R3'],['Couriers / build','↑ / ↓'],['Retry / launch','← / →'],['Map / menu','View / Start'],['Navigate / select','D-pad / A'],['Back','B']
   ].map(([k,v])=>fact(k,key(v))).join('')+'</div>'
  return tabs(['Display','Play','Audio','Keys','Gamepad'],tab,'optionTab')+'<div class="scroll preferences">'+body+'</div>'
 }
}
