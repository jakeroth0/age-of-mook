import test from 'node:test'
import assert from 'node:assert/strict'
import {clean,command,cost,createGame,place,tick,TYPES} from '../public/game/sim.js'
import {QUEUE_LIMIT} from '../public/game/queue-limit.js'
import {stateDigest} from '../public/game/network.js'

function start(faction='salmon'){
  const g=createGame({map:'valley',seed:42,landmarks:true,players:[{faction},{faction:'mooks'}]})
  const p=g.players[0],town=g.entities.find(e=>e.p===0&&e.type==='keep')
  const issue=c=>assert.equal(command(g,0,c),undefined)
  const train=(type,b=town)=>issue({kind:'train',id:b.id,type})
  const cancel=(type,b=town)=>issue({kind:'cancel',id:b.id,type})
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const workers=g.entities.filter(e=>e.p===0&&e.type==='worker').map(e=>e.id)
  issue({kind:'stop',ids:workers})
  Object.assign(p,{food:10000,gold:10000})
  return {g,p,town,workers,issue,train,cancel,advance}
}

test('each paid building can hold 30 jobs, paying once and releasing only its own reservations',()=>{
  const {g,p,town,train,cancel}=start()
  assert.equal(QUEUE_LIMIT,30)
  const site=place(g,'barracks',0,19.5,13.5)
  const price=cost(p,'spear')
  for(let i=0;i<QUEUE_LIMIT;i++)train('spear',site)
  assert.deepEqual([p.food,p.gold],[10000-30*price.food,10000-30*price.gold])
  const full=stateDigest(g)
  assert.match(command(g,0,{kind:'train',id:site.id,type:'spear'}),/queue full/)
  assert.equal(stateDigest(g),full)
  for(let i=0;i<QUEUE_LIMIT;i++)train('worker')
  assert.deepEqual([town.queue.length,site.queue.length,p.reserved],[30,30,60])
  cancel('spear',site)
  assert.equal(p.gold,10000-29*price.gold)
  site.hp=0
  clean(g)
  assert.equal(p.reserved,30)
  for(let i=0;i<QUEUE_LIMIT;i++)cancel()
  assert.deepEqual([p.food,p.gold,p.reserved],[10000-29*price.food,10000-29*price.gold,0])
})

test('a completed recruit waits at zero until a house opens space, with no extra charge',()=>{
  const {g,p,town,workers,train,issue,advance}=start()
  for(let i=0;i<10;i++)train('worker')
  advance(9*TYPES.worker.time+30)
  assert.deepEqual([p.pop,p.cap,p.reserved],[14,14,2])
  assert.deepEqual(town.queue.map(q=>q.left),[0,TYPES.worker.time])
  issue({kind:'build',type:'house',ids:workers,x:19,y:13})
  const paid=p.food
  for(let i=0;i<250&&p.cap===14;i++)tick(g)
  tick(g)
  assert.deepEqual([p.pop,p.cap,p.reserved],[15,22,1])
  advance(TYPES.worker.time)
  assert.deepEqual([p.pop,p.reserved,p.food],[16,0,paid])
})

test('typed cancellation refunds the newest match while preserving active progress and unrelated jobs',()=>{
  const {g,p,town,train,cancel,advance}=start()
  for(const type of ['worker','scout','worker','scout'])train(type)
  advance(23)
  const first=town.queue[0],remaining=first.left
  cancel('worker')
  assert.equal(town.queue[0],first)
  assert.equal(first.left,remaining)
  assert.deepEqual(town.queue.map(j=>j.type),['worker','scout','scout'])
  cancel('worker')
  assert.equal(p.food,10000-2*cost(p,'scout').food)
  const before=stateDigest(g)
  for(const type of ['worker','spear','constructor','__proto__',null,['scout'],{}]){
    assert.ok(command(g,0,{kind:'cancel',id:town.id,type}))
  }
  assert.ok(command(g,1,{kind:'cancel',id:town.id,type:'scout'}))
  assert.equal(stateDigest(g),before)
  assert.equal(p.reserved,2)
  cancel()
  advance(TYPES.scout.time)
  assert.deepEqual([p.pop,p.reserved,town.queue.length],[7,0,0])
})

test('typed cancellation cannot abandon a landmark or free a population slot for an upgrade',()=>{
  const {g,p,train,cancel}=start()
  const site=place(g,'landmark2a',0,19.5,13.5,0,.5)
  assert.ok(command(g,0,{kind:'cancel',id:site.id,type:'worker'}))
  assert.equal(site.progress,.5)
  assert.equal(g.ids[site.id],site)
  const barracks=place(g,'barracks',0,10.5,21.5)
  p.age=2
  train('spear',barracks)
  const before=[p.food,p.gold,p.reserved]
  train('veteranSpear',barracks)
  train('spear',barracks)
  cancel('veteranSpear',barracks)
  assert.deepEqual(barracks.queue.map(q=>q.type),['spear','spear'])
  cancel(undefined,barracks)
  assert.deepEqual([p.food,p.gold,p.reserved],before)
})

test('a long paid queue defers free school training and bots keep house funds available',()=>{
  const {g,p,train,cancel,advance}=start('mooks')
  const school=place(g,'school',0,19.5,13.5)
  Object.assign(school,{autoLeft:1,completedTick:0})
  for(let i=0;i<30;i++)train('worker')
  advance(5)
  assert.equal(school.autoLeft,1)
  for(let i=0;i<23;i++)cancel()
  tick(g)
  assert.deepEqual([p.pop,p.reserved],[7,7])
  const bot=g.players[1],id=g.entities.find(e=>e.p===1&&e.type==='keep').id
  Object.assign(bot,{bot:true,food:1000})
  const buy=()=>command(g,1,{kind:'train',id,type:'worker'})
  for(let i=0;i<8;i++)assert.equal(buy(),undefined)
  const food=bot.food
  assert.match(buy(),/house/)
  assert.equal(bot.food,food)
})

test('six long queues and typed cancellations replay identically from serialized commands',()=>{
  const setup=()=>{
    const players=['mooks','burd','salmon','mooch','josh','davis'].map(faction=>({faction}))
    const g=createGame({map:'valley',seed:58,players,landmarks:true})
    for(const p of g.players)p.food=5000
    return g
  }
  const live=setup(),replay=setup()
  function send(pid,cmd){
    assert.equal(command(live,pid,cmd),undefined)
    assert.equal(command(replay,pid,JSON.parse(JSON.stringify(cmd))),undefined)
  }
  const towns=live.entities.filter(e=>e.type==='keep')
  assert.equal(towns.length,6)
  for(const {p,id} of towns){
    for(let i=0;i<QUEUE_LIMIT;i++)send(p,{kind:'train',id,type:i%2?'scout':'worker'})
  }
  for(let t=0;t<100;t++){
    if(t===78)for(const {p,id} of towns)send(p,{kind:'cancel',id,type:'worker'})
    tick(live)
    tick(replay)
  }
  assert.ok(live.players.every(p=>p.reserved===28))
  assert.equal(stateDigest(live),stateDigest(replay))
  for(const {id,queue} of towns)assert.deepEqual(queue,replay.ids[id].queue)
})
