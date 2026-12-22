import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,cost,place,tick} from '../public/game/sim.js'
import {coachAdvice} from '../public/game/coach.js'
import {split} from '../public/game/town-plan.js'

function start(faction='husky',landmarks=true){
  const g=createGame({players:[{faction},{faction:'josh'}],landmarks,seed:12})
  const p=g.players[0]
  const own=type=>g.entities.filter(e=>e.type===type&&e.p===p.id)
  const advice=()=>{
    const a=coachAdvice(g,p)
    if(a){
      assert.ok(a.id&&a.title.length<=30&&a.detail.length<=75,JSON.stringify(a))
      assert.ok(['idle','town','build','age','gather'].includes(a.action))
      assert.ok(['gold','food','pop','age','idle','home'].includes(a.resource))
    }
    return a
  }
  return {g,p,advice,workers:own('worker'),town:own('keep')[0]}
}

// Somebody from the group that has more hands than it needs.
function spareHand(g,p,advice){
  const crew=g.entities.filter(e=>e.p===p.id&&e.type==='worker'&&e.order?.kind==='gather')
  const need=split(crew.length)
  const surplus=r=>crew.filter(w=>w.order.resource===r).length-need[r]
  return crew.filter(w=>w.order.resource!==advice.resource&&surplus(w.order.resource)>0)
    .sort((a,b)=>surplus(b.order.resource)-surplus(a.order.resource))[0]
}

test('opening steps use the real idle villager, then the actual cost of training',()=>{
  for(const f of ['salmon','josh']){
    const {g,p,advice,workers,town}=start(f)
    assert.equal(advice()?.action,'town')
    assert.equal(command(g,0,{kind:'stop',ids:[workers[1].id]}),undefined)
    const a=advice()
    assert.equal(a.action,'idle')
    assert.equal(a.resource,'food')
    assert.match(a.detail,/Right-click berries/)
    const idle=workers.find(w=>!w.order)
    assert.equal(command(g,0,{kind:'target',ids:[idle.id],target:workers[0].order.target}),undefined)
    assert.equal(advice().action,'town')
    assert.ok(advice().detail.includes(cost(p,'worker').food+' food'))
    assert.equal(command(g,0,{kind:'train',id:town.id,type:'worker'}),undefined)
    assert.notEqual(advice()?.action,'town')
  }
})

test('housing includes production reservations, missing food, ongoing builds and Husky mills',()=>{
  const {g,p,workers,advice}=start()
  p.reserved=p.cap-p.pop
  p.food=0
  for(const w of workers)w.order={kind:'gather',resource:'gold'}
  assert.equal(advice().resource,'food')
  assert.match(advice().detail,/65 more food/)
  p.food=65
  assert.equal(advice().id,'house')
  const b=place(g,'mill',0,14,22,0,.3)
  assert.equal(advice().id,'resume-house')
  workers[0].order={kind:'build',target:b.id}
  assert.notEqual(advice()?.resource,'pop')
  p.cap=200
  p.pop=200
  b.hp=0
  assert.notEqual(advice()?.resource,'pop')
})

test('landmark readiness uses age costs and does not repeat an active project',()=>{
  const {g,p,advice,workers}=start()
  for(const n of [2,3]){
    p.age=n-1
    const type='landmark'+n+'b',price=cost(p,type)
    Object.assign(p,price)
    p.gold--
    assert.notEqual(advice()?.action,'age')
    p.gold++
    assert.equal(advice().id,'advance-'+n)
    assert.equal(advice().action,'age')
    assert.ok(advice().detail.includes(price.gold+' gold'))
    const site=place(g,type,0,20,20,0,.45)
    assert.equal(advice().id,'resume-landmark')
    assert.equal(advice().action,'build')
    workers[0].order={kind:'build',target:site.id}
    assert.notEqual(advice()?.action,'age')
    site.hp=0
  }
  p.age=3
  assert.notEqual(advice()?.action,'age')
})

test('a Davis pair is distinct from advancing, including concurrent construction',()=>{
  const {g,p,workers,advice}=start('davis')
  Object.assign(p,{age:2,food:350,gold:200,paths:{2:0}})
  p.pop=p.cap=200
  assert.equal(advice().id,'pair-2')
  const second=place(g,'landmark2b',0,21,16,0,.15)
  workers[0].order={kind:'build',target:second.id}
  assert.notEqual(advice()?.action,'age')
  Object.assign(p,{food:800,gold:500})
  assert.equal(advice().id,'advance-3')
})

test('gather recommendations converge as workers move, between food and gold',()=>{
  const {g,p,advice,workers}=start()
  Object.assign(p,{age:3,food:0,gold:0})
  while(workers.length<10)workers.push(place(g,'worker',0,17,19))
  for(const w of workers)w.order={kind:'gather',resource:'food'}
  const tasks=[]
  for(let i=0;i<10;i++){
    const a=advice()
    if(!a)break
    assert.equal(a.action,'gather')
    tasks.push(a.resource)
    const spare=spareHand(g,p,a)
    assert.equal(spare.order.resource,'food')
    spare.order.resource=a.resource
  }
  assert.deepEqual(tasks,['gold','gold','gold','gold'])
  assert.equal(advice(),null)
  workers.find(w=>w.order.resource==='food').order.resource='gold'
  assert.equal(advice().resource,'food')
})

test('a spare worker comes from the surplus group and stays on food until housing is funded',()=>{
  const {g,p,workers,advice}=start()
  p.pop=p.cap
  p.food=12
  for(const worker of workers)worker.order={kind:'gather',resource:'gold'}
  const move=advice(),w=spareHand(g,p,move)
  assert.equal(move.resource,'food')
  assert.equal(w.order.resource,'gold')
  w.order.resource='food'
  assert.equal(advice().id,'gather-food')
  for(const worker of workers.slice(0,3))worker.order.resource='food'
  assert.equal(advice(),null)
  p.food=65
  assert.equal(advice().id,'house')
})

test('coaching never changes the match or responds to opponents, hidden units or finished games',()=>{
  const {g,p,advice,workers}=start()
  const before=structuredClone(g),a=advice()
  assert.deepEqual(advice(),a)
  assert.deepEqual(g,before)
  place(g,'landmark2a',1,61,59,0,.8)
  assert.deepEqual(advice(),a)
  workers[1].order=null
  assert.equal(advice().action,'idle')
  workers[1].sheltered=true
  assert.notEqual(advice()?.action,'idle')
  p.dead=true
  assert.equal(advice(),null)
  p.dead=false
  g.winner=0
  assert.equal(advice(),null)
})

test('legacy matches use their Town Center and suppress duplicate advancement',()=>{
  const {g,p,town,advice}=start('husky',false)
  Object.assign(p,{food:500,gold:300})
  assert.equal(advice().action,'town')
  assert.equal(command(g,0,{kind:'train',type:'age',id:town.id}),undefined)
  tick(g)
  assert.notEqual(advice()?.resource,'age')
})
