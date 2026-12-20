import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,vision} from '../public/game/sim.js'
import {queuedWaypoints} from '../public/game/world.js'

globalThis.mookBrowser=true
globalThis.document={querySelector:s=>s==='#dialog'?{open:false}:null,addEventListener(){}}
const {battleKeys}=await import('../public/game/controls.js')

test('Shift stays held while switching from an armed tool to a different villager building',()=>{
  const selected=[{type:'worker',p:0}]
  let mode='build',grid=''
  const actions=[]
  const input=battleKeys({
    g:{players:[{faction:'mooks'}],objectives:true},pid:0,
    at:()=>selected,mode:()=>mode,grid:()=>grid,building:()=>false,
    clearMode:()=>{mode='';grid=''},setGrid:v=>grid=v,
    product:(type,shift)=>{actions.push([type,shift]);mode='build'},
    useOrder:action=>actions.push(action)
  })
  const press=letter=>{
    let consumed=false
    input({code:'Key'+letter,key:letter,shiftKey:true,preventDefault(){consumed=true}})
    return consumed
  }
  for(const [a,b,type] of [['Q','A','farm'],['Q','Q','house'],['W','S','stable'],['E','Z','castle']]){
    assert.ok(press(a));assert.equal(grid,a.toLowerCase())
    assert.ok(press(b));assert.deepEqual(actions.pop(),[type,true])
  }
  mode='attackMove'
  assert.ok(press('Q'));assert.ok(press('R'))
  assert.deepEqual(actions.pop(),['mine',true])
  mode='power'
  assert.equal(press('Q'),false)
  assert.equal(mode,'power')
  mode=''
  assert.ok(press('V'))
  assert.equal(actions.pop(),'hold')
})

test('one worker follows two different paid foundations and a final gather order',()=>{
  const g=createGame({seed:2891,map:'campus',players:[{faction:'salmon'},{faction:'husky'}]})
  const worker=g.entities.findLast(e=>e.p===0&&e.type==='worker')
  const gold=g.entities.find(e=>e.type==='gold')
  const issue=c=>assert.equal(command(g,0,{ids:[worker.id],append:true,...c}),undefined)
  issue({kind:'move',x:11.5,y:21.5,append:false})
  const first=g.next
  issue({kind:'build',type:'house',x:13.5,y:22.5})
  const second=g.next
  issue({kind:'build',type:'farm',x:17.5,y:22.5})
  issue({kind:'target',target:gold.id})
  assert.deepEqual(worker.pending.map(q=>q.target),[first,second,gold.id])
  const points=queuedWaypoints(g,new Set([worker.id]),0,vision(g,0))
  assert.deepEqual(points.map(q=>q.step),[1,2,3,4])
  for(let i=0;i<250;i++)tick(g)
  assert.equal(g.ids[first].progress,1)
  assert.equal(g.ids[second].progress,1)
  assert.equal(worker.order.kind,'gather')
  assert.equal(worker.order.target,gold.id)
})

test('route badges merge shared commands and reveal no hidden enemy positions',()=>{
  const g=createGame({seed:2891,map:'campus',players:[{faction:'salmon'},{faction:'husky'}]})
  const enemy=g.entities.find(e=>e.p===1&&e.type==='scout')
  const workers=g.entities.filter(e=>e.p===0&&e.type==='worker')
  const mask=new Uint8Array(6400).fill(2)
  for(const u of workers){
    u.order={kind:'move',x:17,y:23}
    u.pending=[{kind:'target',target:enemy.id},{kind:'move',x:11,y:14}]
  }
  const ids=new Set(workers.map(w=>w.id))
  const route=()=>queuedWaypoints(g,ids,0,mask)
  assert.deepEqual(route().map(point=>point.hostile),[false,true,false])
  workers.forEach(u=>u.pending.push({kind:'hold'}))
  assert.deepEqual(route().map(point=>point.step),[1,2,3])
  mask[Math.floor(enemy.x)+80*Math.floor(enemy.y)]=1
  assert.deepEqual(route().map(point=>point.x),[17,11])
  assert.deepEqual(queuedWaypoints(g,ids,1,mask),[])
})
