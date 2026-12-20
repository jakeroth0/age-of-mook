import assert from 'node:assert/strict'
import test from 'node:test'
import {command,createGame,place,tick} from '../public/game/sim.js'
import {farmer} from '../public/game/harvest.js'

const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
const ids=group=>group.map(w=>w.id)
function setup(){
  const g=createGame({map:'valley',seed:42,players:[{faction:'husky'},{faction:'burd'}]})
  const workers=g.entities.filter(w=>w.p===0&&w.type==='worker')
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  issue({kind:'stop',ids:ids(workers)})
  const target=(plot,group=workers,append=false)=>issue({kind:'target',ids:ids(group),target:plot.id,append})
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const farm=(x,y,owner=0,progress=1)=>place(g,'farm',owner,x+.5,y+.5,0,progress)
  return {g,workers,issue,target,advance,farm}
}

for(const resource of ['gold','food'])test(resource+' workers find the closest explored and reachable supply beyond eleven tiles',()=>{
  const {g,workers,target,advance}=setup()
  for(const e of g.entities)if(['gold','food','deer'].includes(e.type))e.hp=e.amount=0
  const start=place(g,resource,-1,18.5,17.5,1)
  const sealed=place(g,resource,-1,22.5,17.5,100)
  for(const offset of [-80,-1,1,80])g.blocked[tile(sealed)+offset]=1
  const unseen=place(g,resource,-1,29.5,17.5,100)
  const next=place(g,resource,-1,31.5,17.5,100)
  const last=place(g,resource,-1,35.5,17.5,100)
  g.masks[0][tile(next)]=g.masks[0][tile(last)]=1
  const team=workers.slice(-2)
  target(start,team)
  advance(12)
  assert.equal(g.ids[start.id],undefined)
  assert.equal(g.masks[0][tile(unseen)],0)
  for(const w of team)assert.equal(w.order.target,next.id)
  advance(90)
  assert.ok(next.amount<100)
  assert.equal(sealed.amount+unseen.amount+last.amount,300)
})

test('wild food changes from a food patch to a hunt with the right source and no gold diversion',()=>{
  const {g,workers,target,advance}=setup()
  const node=place(g,'food',-1,18.5,17.5,1)
  const deer=place(g,'deer',-1,19.5,18.5,90)
  const worker=workers.at(-1)
  target(node,[worker])
  advance(46)
  assert.equal(worker.order.target,deer.id)
  assert.equal(worker.order.source,'deer')
  assert.equal(worker.order.resource,'food')
  assert.ok(deer.hunted&&deer.amount<90)
})

test('one click fills the closest free plots, preserves occupied plots and parks surplus workers together',()=>{
  const {g,workers,target,advance,farm}=setup()
  const plots=[farm(14,20),farm(12,20),farm(16,20)]
  const enemy=farm(14,22,1),distant=farm(24,20)
  target(plots[0],[workers[0]])
  target(plots[0],workers.slice(1))
  const parked=workers.filter(w=>w.order?.kind==='move')
  assert.equal(parked.length,2)
  assert.equal(farmer(g,plots[0]),workers[0])
  assert.equal(new Set(plots.map(f=>farmer(g,f))).size,3)
  advance(120)
  assert.ok(parked.every(w=>!w.order))
  assert.ok(Math.hypot(parked[0].x-parked[1].x,parked[0].y-parked[1].y)<1.65)
  for(const w of parked)for(const f of plots)assert.ok(Math.hypot(w.x-f.x,w.y-f.y)>1.35)
  assert.equal(farmer(g,enemy),undefined)
  assert.equal(farmer(g,distant),undefined)
  for(const f of plots)assert.equal(workers.filter(w=>w.order?.target===f.id).length,1)
})

test('Shift reserves separate farm assignments after movement, including an unfinished field',()=>{
  const {g,workers,issue,target,advance,farm}=setup()
  const plots=[farm(12,20),farm(14,20,0,.25),farm(16,20)]
  const group=workers.slice(0,3)
  issue({kind:'move',ids:ids(group),x:10.5,y:24.5})
  target(plots[1],group,true)
  assert.ok(group.every(w=>w.order.kind==='move'&&w.pending.length===1))
  assert.deepEqual(new Set(group.map(w=>w.pending[0].target)),new Set(ids(plots)))
  const spare=farm(16,22)
  target(plots[0],[workers[3]])
  assert.equal(farmer(g,spare),workers[3])
  advance(210)
  assert.ok(plots.every(f=>f.progress===1&&group.includes(farmer(g,f))))
})

test('an explicit queued order on depletion takes priority over the automatic search',()=>{
  const {g,workers,target,advance}=setup()
  const team=workers.slice(-2)
  const vein=place(g,'gold',-1,18.5,17.5,1)
  const patch=g.entities.find(e=>e.type==='food')
  target(vein,team)
  target(patch,team,true)
  advance(24)
  assert.ok(team.every(w=>w.order.target===patch.id&&w.order.resource==='food'))
})
