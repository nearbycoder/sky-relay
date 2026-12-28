import type {Core} from '../../engine/core'
import type {Progress} from '../state'
import {encode,decode,MAX_FILE} from './codec'
import {catchUp,type OfflineReport} from './offline'
import {startMode} from '../modes'

const KEY='sky-relay.'
export const slots=[1,2,3,4,5,6,7,8]
export const localGet=(key:string)=>{try{return localStorage.getItem(KEY+key)}catch{return null}}
export const localSet=(key:string,value:string)=>{try{localStorage.setItem(KEY+key,value);return true}catch{return false}}
export interface SaveMeta {mode:string;name:string;time:number;worlds:number;seconds:number;couriers:number;revision:string}
interface SlotData{current:string;prior?:string;revision:string}
interface SlotResult{state:Progress;offline?:OfflineReport;recovered:boolean}
function database():Promise<IDBDatabase|undefined>{
 return new Promise(resolve=>{
  try{
    const req=indexedDB.open('sky-relay',1)
    req.onupgradeneeded=()=>{req.result.createObjectStore('records')}
    req.onsuccess=()=>resolve(req.result)
    req.onerror=req.onblocked=()=>resolve(undefined)
  }catch{resolve(undefined)}
 })
}
const slotKey=(n:number)=>'slot-'+n
const version=()=>Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,11)
interface Picker {
 showOpenFilePicker?:(opts:{multiple:false})=>Promise<FileSystemFileHandle[]>
 showSaveFilePicker?:(opts:{suggestedName:string})=>Promise<FileSystemFileHandle>
}
export const fileSyncAvailable=()=>typeof (window as Picker).showSaveFilePicker==='function'
export class SaveStore{
 private db?:IDBDatabase
 private generation=''
 private chain=Promise.resolve()
 private mirror?:FileSystemFileHandle
 private mirrorTime=0
 private mirrorTick=0
 private get slotKey(){return slotKey(this.slot)}
 slot=1
 warning=''
 protected=false
 constructor(public core:Core,private notify:(msg:string)=>void){}
 get linked(){return this.mirror?.name??''}
 get driver(){return this.db?'IndexedDB':'Local storage'}
 private async get<T>(key:string):Promise<T|undefined>{
   if(!this.db){const val=localGet(key);return val?JSON.parse(val) as T:undefined}
   return new Promise((resolve,reject)=>{
    const req=this.db!.transaction('records').objectStore('records').get(key)
    req.onsuccess=()=>resolve(req.result as T);req.onerror=()=>reject(req.error)
   })
 }
 async init(){
   this.db=await database()
   const last=Number(localGet('last'))
   if(slots.includes(last))this.slot=last
   return this.read(this.slot)
 }
 async list(){
   return Promise.all(slots.map(async id=>{
    const data=await this.get<SlotData>(slotKey(id))
    if(!data)return
    try{return decode(this.core,data.current)}catch{
     if(data.prior)try{return decode(this.core,data.prior)}catch{}
     return null
    }
   }))
 }
 async backup(){
    const data=await this.get<SlotData>(this.slotKey)
    return data?.prior?decode(this.core,data.prior):undefined
 }
 async read(n:number):Promise<SlotResult>{
   await this.chain
   if(!slots.includes(n))throw Error('Unknown save slot.')
   const data=await this.get<SlotData>(slotKey(n))
   let state=startMode('Campaign'),recovered=false,unsafe=false
   if(data){
    try{state=decode(this.core,data.current)}
    catch{
      try{state=decode(this.core,data.prior??'');recovered=true}
      catch{unsafe=true}
    }
   }
   this.generation=data?.revision||''
   this.slot=n;localSet('last',String(n))
   this.unlink();this.protected=unsafe
   this.warning=unsafe?'Slot '+n+' is unreadable and protected. Choose another slot or import a save.':recovered?'Recovered the previous save.':''
   const offline=unsafe?undefined:catchUp(this.core,state)
   return {state,offline,recovered}
 }
 private write(key:string,body:string,next:string,expected:string,replacing:boolean){
   const apply=(before?:SlotData):SlotData=>{
    if((before?.revision||'')!==expected)throw Error('Another tab saved here. Export your progress or reload before continuing.')
    let prior=before?.current
    if(before?.current&&before.prior){
       if(replacing){
         try{decode(this.core,before.current)}catch{prior=before.prior}
       }else prior=before.prior
    }
    return {current:body,prior,revision:next}
   }
   if(!this.db){
      const raw=localGet(key)
      const value=apply(raw?JSON.parse(raw):undefined)
      if(!localSet(key,JSON.stringify(value)))throw Error('Storage is full or blocked. Export a copy now.')
      return Promise.resolve()
   }
   return new Promise<void>((resolve,reject)=>{
     const tx=this.db!.transaction('records','readwrite')
     const store=tx.objectStore('records')
     const req=store.get(key)
     req.onsuccess=()=>{
       try{store.put(apply(req.result),key)}
       catch(e){tx.abort();reject(e)}
     }
     tx.oncomplete=()=>resolve()
     tx.onabort=tx.onerror=()=>reject(tx.error||Error('Could not write save.'))
   })
 }
 private backupAt=0
 save(s:Progress,manual=false,replace=false){
   if(this.protected&&!replace)return Promise.resolve(false)
   if(this.protected&&replace) this.protected=false
   const now=Date.now()
   s.saved=now
   const body=encode(this.core,s),key=this.slotKey,revision=version()
   const next=this.chain.then(async()=>{
    if(this.protected&&!replace)return false
    const rotate=replace||now-this.backupAt>=60000
    await this.write(key,body,revision,this.generation,rotate)
    this.generation=revision
    if(rotate)this.backupAt=now
    this.warning=''
    if(this.mirror&&(manual||now-this.mirrorTick>=60000)){
      this.mirrorTick=now
      try{await this.sync(body)}catch(e){
        this.unlink()
        this.notify('Local save complete. Mirror paused. '+(e as Error).message)
      }
    }
    return true
   }).catch((e:Error)=>{
     this.warning=e.message||'Storage unavailable. Export a copy of your save.'
     if(this.warning.startsWith('Another tab'))this.protected=true
     this.notify(this.warning)
     return false
   })
   this.chain=next.then(()=>{})
   return next
 }
 async replace(n:number,s:Progress){
   const oldSlot=this.slot,gen=this.generation
   await this.chain
   const existing=await this.get<SlotData>(slotKey(n))
   if(!slots.includes(n))throw Error('Unknown save slot.')
   this.slot=n;this.generation=existing?.revision||'';this.unlink()
   if(!await this.save(s,true,true)){
     this.slot=oldSlot;this.generation=gen;throw Error(this.warning)
   }
   localSet('last',String(n))
 }
 async link(s:Progress){
   const handle=await (window as Picker).showSaveFilePicker?.({suggestedName:'Sky-Relay-slot-'+this.slot+'.json'})
   if(!handle)throw Error('This browser does not support file mirroring.')
   const current=await handle.getFile()
   if(current.size)throw Error('Choose a new, empty mirror file. Existing files can be imported from Saves.')
   this.mirror=handle;this.mirrorTime=current.lastModified;this.mirrorTick=0
   await this.save(s,true)
 }
 unlink(){this.mirror=undefined;this.mirrorTime=0}
 private async sync(body:string){
  const h=this.mirror
  if(!h)return
  const f=await h.getFile()
  if(f.lastModified!==this.mirrorTime)throw Error('The cloud file changed. Import it to continue.')
  const w=await h.createWritable()
  try{await w.write(body);await w.close()}catch(e){await w.abort().catch(()=>{});throw e}
  this.mirrorTime=(await h.getFile()).lastModified
 }
}
export function download(name:string,body:string){
 const url=URL.createObjectURL(new Blob([body],{type:'application/json'}))
 const link=document.createElement('a');link.download=name;link.href=url
 link.click();setTimeout(()=>URL.revokeObjectURL(url),3000)
}
export function upload():Promise<string>{
 return new Promise((resolve,reject)=>{
   const picker=document.createElement('input');picker.type='file';picker.accept='.json,application/json'
   picker.oncancel=()=>resolve('')
   picker.onchange=()=>{
    const f=picker.files?.[0]
    if(!f)return resolve('')
    if(f.size>MAX_FILE)return reject(Error('This file is too large.'))
    f.text().then(resolve,reject)
   }
   picker.click()
 })
}
