import test from 'node:test'
import assert from 'node:assert/strict'
import {core,game,runOpening} from './harness'
import {dist,log,quantity,STEP,ZERO} from '../engine/core'
import {getRoute} from '../worlds/routes'
import {twin,lane,adjacent,base} from '../worlds/topology'
import {idle,Session} from '../game/session'
import {startMode} from '../game/modes'
import {relics} from '../worlds/hollows'
import {openSector,ascend,ascension,rekindle} from '../game/progression'

test('all 80 paths fit the same 49 junctions and include a hidden workshop',async()=>{
 await core()
 let landings=0
 for(let i=0;i<80;i++){
  const r=getRoute(i),end=r.blocks[r.finish].at
  assert.ok(r.blocks.some(b=>b.tag==='hollow'),r.name)
  assert.ok(r.blocks.some(b=>b.kind==='secret'))
  assert.equal(end[0],0)
  assert.ok(end[2]<-20)
  if(lane(i)){
    const p=getRoute(twin(i))
    assert.ok(dist(p.blocks[p.finish].at,end)<0.001)
    assert.equal(Math.sign(r.blocks[1].at[0]),lane(i))
  }
  for(const next of adjacent(i,1))assert.ok(Math.abs(base(i)+end[1]-base(next))<0.001)
  for(let k=1;k<=r.finish;k++){
    const b=r.blocks[k]
    assert.ok(dist(b.at,r.blocks[k-1].at)<17)
    assert.ok(b.at.every(Number.isFinite))
    for(let j=k+2;j<=r.finish;j++){
     const other=r.blocks[j]
     assert.ok(Math.abs(b.at[0]-other.at[0])>=(b.size[0]+other.size[0])/2||Math.abs(b.at[2]-other.at[2])>=(b.size[1]+other.size[1])/2)
    }
    landings++
  }
 }
 assert.ok(landings>1000)
})
test('a clean crossing preserves momentum and accepts steering into either fork',async()=>{
 for(const direction of [-1,1]){
  const g=await game();assert.ok(runOpening(g))
  const pos=g.position,velocity=[...g.p.slice(3,6)]
  assert.equal(g.continueJourney(),true)
  assert.equal(g.result,null)
  assert.equal(g.state.route,1)
  assert.deepEqual([...g.p.slice(3,6)],velocity)
  assert.ok(g.position.every((v,i)=>Math.abs(v+g.stream.shift[i]-pos[i])<1e-7))
  assert.deepEqual(g.state.opened.sort(),[0,1,2])
  for(let i=0;i<32;i++)g.tick({...idle(),x:direction})
  assert.equal(lane(g.state.route),direction)
  assert.equal(g.p[6],1)
  assert.ok(g.receipt)
  assert.ok(g.deploy(0))
  const money=g.state.balances[0]
  for(let i=0;i<240;i++)g.tick(idle())
  assert.ok(g.state.balances[0]>money)
 }
})
test('a workshop grants a durable upgrade exactly once',async()=>{
 const g=await game(),c=g.core.controls[17]
 const i=g.route.blocks.findIndex(b=>b.tag==='hollow')
 g.p.set(g.route.blocks[i].at);g.p[6]=i+1;g.started=true
 for(let k=0;k<5;k++)g.tick(idle())
 assert.deepEqual(g.state.discoveries,[0])
 assert.equal(g.core.controls[17],c+0.04)
 assert.equal(g.events.filter(e=>e.type==='secret').length,1)
})
test('Ascension, retained hardware, startup grants and higher prestige',async()=>{
 const g=await game()
 assert.ok(runOpening(g));const s=g.state
 assert.equal(ascension(g.core,s),0)
 s.peak=6;s.opened.push(10,20,30)
 s.skills={archive:1,boots:1,headstart:2,legacy:1,air:4}
 s.discoveries=[1,2];s.earned[0]=6
 const amount=ascension(g.core,s)
 assert.ok(amount>0)
 assert.ok(ascend(g.core,s))
 assert.equal(s.lines[0].fleet[0],2)
 assert.deepEqual(s.discoveries,[1,2])
 assert.ok(Math.abs(quantity(s.balances[4])-amount)<1e-6)
 assert.equal(s.skills.double,1);assert.ok(!s.skills.air)
 assert.ok(Math.abs(quantity(s.balances[0])-900)<1e-6)
 assert.equal(s.history.length,1);assert.equal(s.variant,1)
 assert.equal(rekindle(s),false)
 s.history.push(s.history[0],s.history[0]);s.done=true
 assert.ok(rekindle(s));assert.equal(s.orbits,1)
 assert.equal(s.skills.dash,1);assert.ok(!s.lines[0])
})
