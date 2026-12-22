import {test} from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,tick,TYPES,cost,place} from '../public/game/sim.js'

const match = (faction='salmon')=>createGame({
  map:'campus',seed:2891,
  players:[{name:'Test',bot:false,faction},{name:'Rival',bot:false,faction:'husky'}]
})
const get=(g,type,p=0)=>g.entities.find(e=>e.p===p&&e.type===type)
const issue=(g,c,pid=0)=>assert.equal(command(g,pid,c),undefined)
const advance=(g,count)=>{for(let n=0;n<count;n++)tick(g)}
const pos=(e,x,y)=>Math.hypot(e.x-x,e.y-y)
const worker=g=>{
  const w=g.entities.findLast(e=>e.p===0&&e.type==='worker')
  issue(g,{kind:'stop',ids:[w.id]})
  return w
}
const idle=(e)=>!e.order&&!e.pending?.length

test('queued waypoints follow each other, then hold. Stop and replacement clear all pending orders',()=>{
  const g=match(),u=get(g,'scout'),ids=[u.id]
  issue(g,{kind:'move',ids,x:12.5,y:24.5})
  const current={...u.order}
  issue(g,{kind:'attackMove',ids,x:19.5,y:24.5,append:true})
  issue(g,{kind:'hold',ids,append:true})
  assert.deepEqual(u.order,current)
  assert.deepEqual(u.pending.map(c=>c.kind),['attackMove','hold'])
  advance(g,18)
  assert.equal(u.order.kind,'attackMove')
  advance(g,28)
  assert.equal(u.order.kind,'hold')
  assert.ok(pos(u,19.5,24.5)<.5)
  issue(g,{kind:'move',ids,x:25,y:27})
  issue(g,{kind:'patrol',ids,x:30,y:27,append:true})
  assert.equal(u.pending.length,1)
  issue(g,{kind:'move',ids,x:28,y:28})
  assert.equal(u.pending.length,0)
  issue(g,{kind:'move',ids,x:30,y:27,append:true})
  issue(g,{kind:'stop',ids})
  assert.ok(idle(u))
})
test('mixed formations retain spacing, reject overflowing orders atomically, and ignore enemy ids',()=>{
  const g=match(),a=get(g,'scout'),b=worker(g),enemy=get(g,'scout',1)
  const ids=[a.id,b.id,enemy.id,a.id]
  issue(g,{kind:'move',ids,x:9,y:24})
  issue(g,{kind:'move',ids,x:28,y:20,append:true})
  assert.notEqual(a.pending[0].x,b.pending[0].x)
  assert.equal((a.pending[0].x+b.pending[0].x)/2,28)
  assert.equal(enemy.order,null)
  for(let i=1;i<24;i++)issue(g,{kind:'move',ids:[a.id],append:true,x:22,y:18})
  assert.match(command(g,0,{kind:'move',ids,append:true,x:16,y:11}),/full/)
  assert.equal(b.pending.length,1)
  assert.equal(a.pending.length,24)
  assert.ok(command(g,0,{kind:'patrol',ids,x:-4,y:12}))
  assert.ok(command(g,0,{kind:'hold',ids:[enemy.id]}))
  assert.equal(a.pending.length,24)
})
test('queued workers switch tasks after depletion and build commands charge only once',()=>{
  const g=match(),p=g.players[0]
  const u=g.entities.find(e=>e.p===0&&e.order?.resource==='food')
  const node=g.ids[u.order.target],gold=get(g,'gold',-1)
  node.hp=node.amount=1
  issue(g,{kind:'target',ids:[u.id],target:gold.id,append:true})
  advance(g,40)
  assert.equal(u.order.target,gold.id)
  issue(g,{kind:'hold',ids:[u.id],append:true})
  const price=cost(p,'house').food,stock=p.food
  const build={kind:'build',ids:[u.id,u.id],type:'house',x:14.5,y:20.5}
  assert.ok(command(g,0,{...build,x:14.5,y:14.5,append:true}))
  assert.equal(p.food,stock)
  assert.equal(u.pending.length,1)
  issue(g,build)
  assert.equal(p.food,stock-price)
  assert.equal(u.pending.length,0)
  assert.ok(command(g,0,build))
  assert.equal(p.food,stock-price)
  assert.equal(u.order.kind,'build')
})
test('hold fights only in range while patrol loops and engages enemies en route',()=>{
  const g=match(),a=get(g,'scout'),b=get(g,'worker',1),ids=[a.id]
  Object.assign(a,{x:35.5,y:38.5})
  // Scouts hit softly, so start with a villager who is already hurt.
  Object.assign(b,{x:38.5,y:38.5,order:null,hp:12,maxHp:12})
  issue(g,{kind:'hold',ids})
  advance(g,15)
  assert.equal(pos(a,35.5,38.5),0)
  assert.equal(b.hp,b.maxHp)
  b.x=36.3
  advance(g,10)
  assert.ok(b.hp<b.maxHp)
  assert.equal(pos(a,35.5,38.5),0)
  b.x=39
  issue(g,{kind:'patrol',ids,x:43.5,y:38.5})
  advance(g,90)
  assert.equal(b.hp,0)
  let left=false,right=false
  for(let i=0;i<80;i++){
    tick(g)
    assert.equal(a.order.kind,'patrol')
    if(a.x<36)left=true
    if(a.x>43)right=true
  }
  assert.ok(left&&right)
  issue(g,{kind:'hold',ids,append:true})
  advance(g,22)
  assert.equal(a.order.kind,'hold')
})
test('a barracks remembers the last rally set during construction for its first recruit',()=>{
  const g=match('mooks'),p=g.players[0],w=worker(g)
  p.food=p.gold=1000
  issue(g,{kind:'build',ids:[w.id],type:'barracks',x:14.5,y:20.5})
  const b=get(g,'barracks'),id=b.id,train={kind:'train',id,type:'spear'}
  const before=[p.food,p.gold,p.reserved]
  assert.equal(b.progress,0)
  issue(g,{kind:'rally',id,x:24,y:19})
  assert.match(command(g,0,train),/Finish construction/)
  assert.deepEqual(b.queue,[])
  assert.deepEqual([p.food,p.gold,p.reserved],before)
  advance(g,45)
  assert.ok(b.progress>0&&b.progress<1)
  // Once somebody has started on it, the money stays in the building.
  assert.ok(command(g,0,{kind:'cancel',id}))
  const destination={x:14.5,y:28.5}
  issue(g,{kind:'rally',id,...destination})
  assert.ok(command(g,1,{kind:'rally',id,x:30,y:30}))
  assert.ok(command(g,0,{kind:'rally',id,x:30,y:30,target:get(g,'scout',1).id}))
  advance(g,110)
  assert.equal(b.progress,1)
  assert.deepEqual(b.rally,destination)
  const first=g.next
  issue(g,train)
  advance(g,TYPES.spear.time)
  assert.deepEqual(g.ids[first].order,{kind:'move',...destination})
})
test('only live unit-producing foundations accept rally points',()=>{
  const g=match('mooks'),point={x:18.5,y:20.5}
  const sites=['keep','barracks','range','stable','workshop','school','monastery','market']
  for(const [i,type] of sites.entries()){
    const b=place(g,type,0,20.5+i*4,26.5,0,.25)
    issue(g,{kind:'rally',id:b.id,...point})
    assert.deepEqual(b.rally,point,type)
    b.hp=0
    assert.ok(command(g,0,{kind:'rally',id:b.id,...point}))
  }
  for(const [i,type] of ['house','farm','mill','mine','blacksmith','tower'].entries()){
    const b=place(g,type,0,20.5+i*4,32.5,0,.25)
    assert.ok(command(g,0,{kind:'rally',id:b.id,...point}),type)
    assert.equal(b.rally,undefined)
  }
})
test('rally directs worker gathering and safely falls back to the last visible position',()=>{
  const g=match(),b=get(g,'keep'),id=b.id,node=get(g,'food',-1),enemy=get(g,'scout',1)
  const set={kind:'rally',id,x:node.x,y:node.y,target:node.id}
  assert.ok(command(g,1,set))
  assert.ok(command(g,0,{...set,target:enemy.id}))
  assert.ok(command(g,0,{...set,x:NaN}))
  issue(g,set)
  const first=g.next
  issue(g,{kind:'train',id,type:'worker'})
  advance(g,TYPES.worker.time)
  assert.equal(g.ids[first].order.kind,'gather')
  assert.equal(g.ids[first].order.target,node.id)
  Object.assign(enemy,{x:22.5,y:22.5})
  advance(g,4)
  issue(g,{...set,target:enemy.id})
  const lastVisible={x:enemy.x,y:enemy.y}
  Object.assign(enemy,{x:65,y:58})
  const second=g.next
  issue(g,{kind:'train',id,type:'scout'})
  advance(g,TYPES.scout.time)
  assert.deepEqual(g.ids[second].order,{kind:'move',...lastVisible})
  assert.ok(command(g,0,{kind:'target',ids:[second],append:true,target:enemy.id}))
  assert.ok(!g.ids[second].pending?.length)
})
test('expired queued attack does not pursue the hidden target or block the next leg',()=>{
  const g=match(),a=get(g,'scout'),b=get(g,'scout',1),ids=[a.id]
  Object.assign(b,{x:21,y:22})
  advance(g,3)
  issue(g,{kind:'move',ids,x:9,y:26})
  issue(g,{kind:'target',ids,append:true,target:b.id})
  issue(g,{kind:'hold',ids,append:true})
  Object.assign(b,{x:65,y:58})
  advance(g,50)
  assert.equal(a.order.kind,'hold')
  assert.ok(pos(a,9,26)<.4)
})
test('cancel refunds last paid job, correctly handles discounted units, Age II and finished production',()=>{
  const g=match(),p=g.players[0],b=get(g,'keep'),id=b.id
  p.food=p.gold=500
  issue(g,{kind:'train',id,type:'worker'})
  issue(g,{kind:'train',id,type:'age'})
  issue(g,{kind:'train',id,type:'scout'})
  const cancel={kind:'cancel',id}
  assert.ok(command(g,1,cancel))
  assert.equal(p.reserved,2)
  issue(g,cancel)
  assert.equal(p.reserved,1)
  assert.deepEqual(b.queue.map(j=>j.type),['worker','age'])
  assert.equal(p.food,500-cost(p,'worker').food-cost(p,'age').food)
  issue(g,cancel)
  assert.equal(p.gold,500)
  assert.equal(p.reserved,1)
  issue(g,cancel)
  assert.equal(p.food,500)
  assert.equal(p.reserved,0)
  assert.ok(command(g,0,cancel))
  assert.equal(p.food,500)
  issue(g,{kind:'train',id,type:'worker'})
  advance(g,TYPES.worker.time)
  const stock=p.food
  assert.ok(command(g,0,cancel))
  assert.equal(p.food,stock)
  assert.equal(p.reserved,0)
})

test('Shift-building reserves real sites and charges once, preserving routes without disturbing non-workers',()=>{
  const g=match(),p=g.players[0],u=worker(g),s=get(g,'scout'),ids=[u.id,u.id,s.id]
  issue(g,{kind:'move',ids,x:11.5,y:21.5})
  const movement={...u.order},original={...s.order},stock=p.food
  const build={kind:'build',type:'house',x:13.5,y:22.5,ids,append:true}
  issue(g,build)
  assert.deepEqual(u.order,movement)
  assert.deepEqual(s.order,original)
  assert.equal(s.pending.length,0)
  assert.equal(u.pending.length,1)
  assert.equal(g.ids[u.pending[0].target].progress,0)
  assert.ok(command(g,0,build))
  assert.equal(p.food,stock-cost(p,'house').food)
  assert.equal(u.pending.length,1)
  issue(g,{...build,x:17.5})
  assert.equal(u.pending.length,2)
  assert.equal(p.food,stock-cost(p,'house').food*2)
  assert.notEqual(u.pending[0].target,u.pending[1].target)
  advance(g,210)
  assert.equal(g.entities.filter(e=>e.p===0&&e.type==='house'&&e.progress===1).length,2)
  assert.equal(p.cap,30)
  assert.ok(idle(u))
})
test('Shift-building starts idle workers immediately, skips finished sites, and rejects a full queue before payment',()=>{
  const g=match(),p=g.players[0],a=worker(g),b=get(g,'worker'),ids=[a.id,b.id]
  issue(g,{kind:'move',ids:[b.id],x:7.5,y:25.5})
  const build={kind:'build',type:'house',x:15.5,y:19.5,ids,append:true}
  issue(g,build)
  assert.equal(a.order.kind,'build')
  assert.equal(a.order.target,b.pending[0].target)
  assert.equal(a.pending.length,0)
  for(let i=1;i<24;i++)issue(g,{kind:'move',ids:[b.id],x:9.5,y:25.5,append:true})
  const money=p.food
  assert.match(command(g,0,{...build,x:18.5}),/full/)
  assert.equal(p.food,money)
  assert.equal(g.entities.filter(e=>e.type==='house').length,1)
  advance(g,210)
  assert.equal(get(g,'house').progress,1)
  assert.ok(idle(a)&&idle(b))
})
test('monks can queue two independent relic runs and patrol without attacking',()=>{
  const g=match(),p=g.players[0],b=get(g,'keep')
  p.age=2
  const id=g.next
  issue(g,{kind:'train',id:b.id,type:'monk'})
  advance(g,TYPES.monk.time)
  const monk=g.ids[id],ids=[id],relics=g.entities.filter(e=>e.type==='relic')
  Object.assign(relics[0],{x:18.5,y:21.5})
  Object.assign(relics[1],{x:17.5,y:22.5})
  issue(g,{kind:'target',ids,target:relics[0].id})
  for(let i=0;i<60&&!monk.carrying;i++)tick(g)
  assert.equal(monk.order.kind,'deposit')
  issue(g,{kind:'target',ids,target:relics[1].id,append:true})
  assert.equal(monk.pending.length,1)
  advance(g,150)
  assert.equal(p.relics,2)
  assert.ok(idle(monk))
  const enemy=get(g,'worker',1)
  Object.assign(monk,{x:35.5,y:38.5})
  Object.assign(enemy,{x:37.5,y:38.5,order:null})
  issue(g,{kind:'patrol',ids,x:40.5,y:38.5})
  advance(g,45)
  assert.equal(monk.order.kind,'patrol')
  assert.equal(enemy.hp,enemy.maxHp)
  assert.equal(monk.hit,-100)
})

test('a Shift foundation starts during a lone harvest without skipping a queued waypoint',()=>{
  const g=match(),worker=get(g,'worker'),ids=[worker.id]
  const node=g.entities.find(e=>e.type==='gold'&&Math.hypot(e.x-worker.x,e.y-worker.y)<10)
  const mine=()=>issue(g,{kind:'target',ids,target:node.id})
  mine()
  assert.equal(worker.order.kind,'gather')
  const house={kind:'build',type:'house',x:13.5,y:22.5,ids,append:true}
  issue(g,house)
  assert.equal(worker.order.kind,'build')
  assert.equal(worker.pending.length,0)
  advance(g,150)
  assert.equal(get(g,'house').progress,1)
  mine()
  issue(g,{kind:'move',ids,x:12,y:23,append:true})
  issue(g,{...house,x:17.5})
  assert.equal(worker.order.kind,'gather')
  assert.deepEqual(worker.pending.map(x=>x.kind),['move','target'])
})
