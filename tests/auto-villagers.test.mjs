import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createAutoVillagers} from '../public/game/auto-villagers.js'
import {applyTuning,command,cost,createGame,statsFor,tick} from '../public/game/sim.js'
import {connect} from '../public/game/online.js'

function setup({pid=0,faction='salmon',bot=false,send}={}){
  const players=[0,1].map(id=>({name:'P'+id,faction:id===pid?faction:'salmon',bot:id===pid&&bot}))
  const g=createGame({players,seed:42,landmarks:true})
  const p=g.players[pid]
  const keep=g.entities.find(e=>e.p===pid&&e.type==='keep')
  const rival=g.entities.find(e=>e.p!==pid&&e.type==='keep')
  const workers=()=>g.entities.filter(e=>e.p===pid&&e.type==='worker')
  const issue=cmd=>assert.equal(command(g,pid,cmd),undefined,JSON.stringify(cmd))
  issue({kind:'stop',ids:workers().map(e=>e.id)})
  const orders=[]
  const auto=createAutoVillagers(g,pid,cmd=>{
    orders.push(cmd)
    if(send)return send(cmd)
    issue(cmd)
    return true
  })
  const step=n=>{for(let i=0;i<n;i++){tick(g);auto.tick()}}
  return {g,p,keep,rival,workers,auto,orders,issue,step}
}

test('only a human Salmon player can enable their own completed Town Center',()=>{
  for(const options of [{faction:'mooks'},{faction:'davis'},{bot:true}]){
    const {auto,keep,orders}=setup(options)
    assert.equal(auto.canToggle(keep.id),false)
    assert.equal(auto.toggle(keep.id),false)
    auto.tick()
    assert.deepEqual(orders,[])
  }
  const {auto,keep,rival,workers,orders}=setup({pid:1})
  for(const id of [rival.id,workers()[0].id,-1]){
    assert.equal(auto.canToggle(id),false)
    assert.equal(auto.toggle(id),false)
  }
  keep.progress=.5
  assert.equal(auto.toggle(keep.id),false)
  keep.progress=1
  assert.equal(auto.canToggle(keep.id),true)
  assert.equal(auto.enabled(keep.id),false)
  auto.tick()
  assert.deepEqual(orders,[])
  assert.equal(auto.toggle(keep.id),true)
  auto.tick()
  assert.deepEqual(orders,[{kind:'train',id:keep.id,type:'worker'}])
})

test('an ordinary paid worker finishes before the controller orders another',()=>{
  const {auto,p,keep,orders,workers,step}=setup()
  const before=workers().length,price=cost(p,'worker').food
  assert.equal(price,34)
  p.food=2*price
  auto.toggle(keep.id)
  auto.tick()
  assert.equal(keep.queue.length,1)
  assert.equal(p.food,price)
  assert.equal(p.reserved,1)
  step(statsFor(p,'worker').time-1)
  assert.equal(orders.length,1)
  assert.equal(workers().length,before)
  step(1)
  assert.equal(orders.length,2)
  assert.equal(workers().length,before+1)
  assert.equal(p.food,0)
  assert.equal(p.reserved,1)
  step(100)
  assert.equal(orders.length,2)
  assert.equal(workers().length,before+2)
  assert.equal(p.reserved,0)
})

test('waits for tuned food price, housing including reserved units, and stun recovery',()=>{
  const {g,p,auto,keep,orders}=setup()
  applyTuning(g,{'worker.cost':150})
  const price=cost(p,'worker').food
  assert.equal(price,51)
  p.food=price-1
  auto.toggle(keep.id)
  auto.tick()
  assert.equal(orders.length,0)
  p.food=price
  p.cap=p.pop
  auto.tick()
  assert.equal(orders.length,0)
  p.cap++
  p.reserved=1
  auto.tick()
  assert.equal(orders.length,0)
  p.reserved=0
  keep.stun=10
  auto.tick()
  assert.equal(orders.length,0)
  keep.stun=0
  auto.tick()
  assert.equal(orders.length,1)
  assert.equal(p.food,0)
})

test('manual production has priority and switching off keeps already paid jobs',()=>{
  const {p,keep,auto,issue,step,orders}=setup()
  p.food=1000
  issue({kind:'train',type:'scout',id:keep.id})
  auto.toggle(keep.id)
  step(statsFor(p,'scout').time-1)
  assert.equal(orders.length,0)
  assert.deepEqual(keep.queue.map(q=>q.type),['scout'])
  step(1)
  assert.deepEqual(keep.queue.map(q=>q.type),['worker'])
  issue({kind:'train',type:'scout',id:keep.id})
  assert.equal(auto.toggle(keep.id),false)
  assert.deepEqual(keep.queue.map(q=>q.type),['worker','scout'])
  step(statsFor(p,'worker').time+statsFor(p,'scout').time+30)
  assert.equal(orders.length,1)
  assert.equal(keep.queue.length,0)
})

test('manual cancellation refunds the worker and stops automation until explicitly re-enabled',()=>{
  const {p,keep,rival,auto,issue,step,orders}=setup()
  const food=p.food
  auto.toggle(keep.id)
  auto.tick()
  auto.cancelled(rival.id)
  assert.equal(auto.enabled(keep.id),true)
  issue({kind:'cancel',id:keep.id})
  auto.cancelled(keep.id)
  assert.equal(auto.enabled(keep.id),false)
  step(90)
  assert.equal(orders.length,1)
  assert.deepEqual([p.food,p.reserved,keep.queue.length],[food,0,0])
  auto.toggle(keep.id)
  auto.tick()
  assert.equal(orders.length,2)
})

test('pending and rejected sends are throttled on simulation time, even during repeated frames',()=>{
  for(const sent of [true,false]){
    const {g,keep,auto,orders}=setup({send:()=>sent})
    auto.toggle(keep.id)
    for(let i=0;i<300;i++)auto.tick()
    assert.equal(orders.length,1)
    for(let i=1;i<30;i++){g.tick++;auto.tick()}
    assert.equal(orders.length,1)
    g.tick++
    auto.tick()
    assert.equal(orders.length,2)
    assert.equal(keep.queue.length,0)
  }
})

test('loss of the building, defeat or a finished match stops orders and a new controller starts off',()=>{
  for(const stop of [s=>s.keep.hp=0,s=>delete s.g.ids[s.keep.id],s=>s.p.dead=true,s=>s.g.winner=0]){
    const s=setup()
    s.p.food=0
    s.auto.toggle(s.keep.id)
    assert.equal(createAutoVillagers(s.g,0,()=>true).enabled(s.keep.id),false)
    stop(s)
    s.p.food=500
    s.auto.tick()
    assert.equal(s.auto.canToggle(s.keep.id),false)
    assert.equal(s.orders.length,0)
  }
})

test('LAN automation waits for a fresh replay and for manual orders to reach the simulation',async t=>{
  let game,runPoll,now=100,ms=100,more=false
  const players=[{name:'Host',faction:'burd'},{name:'Guest',faction:'salmon'}]
  t.mock.method(performance,'now',()=>now)
  t.mock.method(globalThis,'setTimeout',(fn,delay)=>{if(delay<1000)runPoll=fn})
  t.mock.method(globalThis,'fetch',async(_url,init)=>{
    const {op,commands}=JSON.parse(init.body)
    if(op!=='sync')return Response.json({players,pid:1,code:'T3ST12',seed:42,started:true})
    // A nonfinal replay page carries a full 100 records, each with a
    // newer cursor. Even another seat's backlog should suspend automation.
    const scout=game.entities.find(e=>e.type==='scout'&&e.p===0)
    const events=commands?[{seq:1,pid:1,tick:2,commands}]:more?
      Array.from({length:100},(_,i)=>({seq:i+2,pid:0,tick:3,commands:[{kind:'hold',ids:[scout.id]}]})):[]
    if(!more&&ms===900)assert.equal(JSON.parse(init.body).since,101)
    return Response.json({ms,more,lead:1,events})
  })
  const session=await connect({code:'T3ST12',...players[1],onStart:g=>{game=g}})
  t.after(()=>session.close())
  await runPoll() // Resolve the room before reading the first command page.
  assert.equal(session.canAutoTrain(),false)
  await runPoll()
  session.advance()
  assert.equal(session.canAutoTrain(),true)
  const keep=game.entities.find(e=>e.p===session.pid&&e.type==='keep')
  session.send({kind:'train',type:'scout',id:keep.id})
  assert.equal(session.canAutoTrain(),false)
  ms=200
  await runPoll()
  session.advance()
  assert.equal(keep.queue.length,0)
  assert.equal(session.canAutoTrain(),false)
  now+=100
  session.advance()
  assert.equal(keep.queue[0].type,'scout')
  assert.equal(session.canAutoTrain(),true)
  more=true
  await runPoll()
  assert.equal(session.canAutoTrain(),false)
  more=false
  ms=900
  await runPoll()
  assert.equal(session.canAutoTrain(),false)
  session.advance()
  assert.equal(session.canAutoTrain(),true)
  now+=1500
  assert.equal(session.canAutoTrain(),false)
})
