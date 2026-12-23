import { test } from 'node:test'
import assert from 'node:assert/strict'
import { gatherPercent } from '../public/game/economy.js'
import { food, currency } from '../public/game/currency.js'
import { QUEUE_LIMIT } from '../public/game/queue-limit.js'
import { createGame, command, canBuild, buildSite, tick, TYPES, statsFor, POP_LIMIT } from '../public/game/sim.js'

const pairs = [['mill','food'],['mine','gold']]
const owner = {id:0,faction:'josh'}
const node = type => ({type,x:20.5,y:20.5,p:-1})
const site = (type, props={}) => ({type,x:22.5,y:22.5,p:0,hp:300,progress:1,...props})

test('TC-only gathering is viable and each station serves only its own matching resource', () => {
  for (const [building,resource] of pairs) {
    const g = {tick:0,entities:[site('keep'),site(building,{p:1,upgraded:true})]}
    assert.equal(gatherPercent(g,owner,node(resource)),100)
    g.entities.push(site(building))
    for (const type of ['food','wood','gold','relic']) {
      assert.equal(gatherPercent(g,owner,node(type)),type===resource?115:100)
    }
    assert.equal(gatherPercent(g,{id:1},node(resource)),130)
  }
})

test('coverage is a seven-tile circle including its edge', () => {
  const g = {tick:1,entities:[site('mine',{x:13.5,y:20.5})]}
  const ore = node('gold')
  assert.equal(gatherPercent(g,owner,ore),115)
  assert.equal(gatherPercent(g,owner,{...ore,y:20.6}),100)
  assert.equal(gatherPercent(g,owner,{...ore,x:18.5,y:25.5}),100)
  assert.equal(gatherPercent(g,owner,{...ore,x:18.5,y:24.5}),115)
})

test('overlapping stations use the best completed local upgrade and lose it on destruction', () => {
  for (const [building,resource] of pairs) {
    const first=site(building,{progress:.99})
    const second=site(building,{x:18.5})
    const g={tick:1,entities:[first,site(building,{x:40,upgraded:true})]}
    const rate=()=>gatherPercent(g,owner,node(resource))
    assert.equal(rate(),100)
    first.progress=1
    assert.equal(rate(),115)
    g.entities.push(second)
    assert.equal(rate(),115)
    second.upgraded=true
    assert.equal(rate(),130)
    first.upgraded=true
    assert.equal(rate(),130)
    first.hp=0
    assert.equal(rate(),130)
    second.hp=0
    assert.equal(rate(),100)
    g.entities=[site(building)]
    assert.equal(rate(),115)
    g.tick++
    g.entities=[]
    assert.equal(rate(),100)
  }
})

test('economies are isolated across matches and cosmetic resource names never affect gathering', () => {
  const g={tick:1,entities:pairs.map(([type])=>site(type))}
  const other={tick:1,entities:[]}
  const snapshot=structuredClone(g)
  for(const faction of ['mooks','burd','mooch','salmon','husky','josh','davis']){
    const p={id:0,faction}
    for(const [,type] of pairs){
      const resource=node(type)
      resource.name=type==='food'?food(faction).name:currency(faction).ticker
      assert.equal(gatherPercent(g,p,resource),115)
      assert.equal(gatherPercent(other,p,resource),100)
    }
  }
  assert.deepEqual(g,snapshot)
})

test('villagers can construct, upgrade and lose a gathering station without using population', () => {
  for(const [building,resource] of pairs) {
    const players=['husky','josh'].map(faction=>({name:faction,faction}))
    const g=createGame({players,seed:42,map:'valley'})
    const p=g.players[0]
    const issue=c=>assert.equal(command(g,0,c),undefined)
    const advance=n=>{while(n-->0)tick(g)}
    const villagers=g.entities.filter(e=>e.p===0&&e.type==='worker')
    const target=g.entities.find(e=>e.type===resource)
    const [worker]=villagers
    const ids=[worker.id]
    issue({kind:'stop',ids:villagers.map(e=>e.id)})
    Object.assign(p,{food:3000,gold:3000})
    const site = g.starts[0]
    const location = Array.from({length:121},(_,i)=>({x:site.x+i%11-5,y:site.y+Math.floor(i/11)-5}))
      .filter(a=>Math.hypot(a.x-target.x,a.y-target.y)<=7 && canBuild(g,0,building,a.x,a.y))
      .sort((a,b)=>Math.hypot(a.x-worker.x,a.y-worker.y)-Math.hypot(b.x-worker.x,b.y-worker.y))[0]
    assert.ok(location,'A clear, visible station site')
    const id=g.next
    issue({kind:'build',ids,type:building,...location})
    const b=g.ids[id]
    const tools={kind:'train',id,type:'tools'}
    assert.equal(gatherPercent(g,p,target),100)
    assert.ok(command(g,0,tools))
    advance(TYPES[building].time+100)
    assert.equal(b.progress,1)
    assert.equal(gatherPercent(g,p,target),115)
    issue({kind:'target',ids,target:target.id})
    advance(100)
    // Measure the full integer bank, including the uncredited fraction.
    const balance=()=>p[resource]*10000+p.bank[resource]
    const rate=()=>{
      const before=balance()
      advance(40)
      return balance()-before
    }
    const ordinary=rate()
    const holdings=()=>[p.food,p.gold,p.pop,p.reserved]
    const start=holdings()
    issue(tools)
    assert.equal(p.reserved,0)
    assert.ok(command(g,0,tools))
    issue({kind:'cancel',id})
    assert.deepEqual(holdings(),start)
    issue(tools)
    advance(TYPES.tools.time-1)
    assert.equal(gatherPercent(g,p,target),115)
    tick(g)
    assert.equal(b.upgraded,true)
    assert.ok(command(g,0,tools))
    assert.equal(gatherPercent(g,p,target),130)
    assert.equal(p.pop,start[2])
    const boosted=rate()
    b.hp=0
    tick(g)
    assert.equal(g.ids[b.id],undefined)
    assert.equal(gatherPercent(g,p,target),100)
    const base=rate()
    assert.ok(base>0)
    assert.equal(ordinary*100,115*base)
    assert.equal(boosted*100,130*base)
  }
})

function ages(faction='husky'){
  const g=createGame({seed:42,map:'valley',players:[0,1].map(i=>({name:'P'+i,faction}))})
  const p=g.players[0]
  const own=(type,seat=0)=>g.entities.find(e=>e.p===seat&&e.type===type)
  const tc=own('keep')
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const train=type=>command(g,0,{kind:'train',id:tc.id,type})
  const cancel=()=>command(g,0,{kind:'cancel',id:tc.id})
  const start=type=>assert.equal(train(type),undefined)
  const complete=type=>{start(type);advance(TYPES[type].time)}
  const idle=g.entities.filter(e=>e.p===0&&e.type==='worker').map(e=>e.id)
  assert.equal(command(g,0,{kind:'stop',ids:idle}),undefined)
  Object.assign(p,{food:5000,gold:5000})
  return {g,p,tc,own,advance,train,start,complete,cancel}
}

test('Age III requires completed Age II, is paid once, and cannot queue twice or exceed the queue limit',()=>{
  const {p,tc,advance,train,start,cancel}=ages()
  const balances=()=>[p.food,p.gold,p.reserved,tc.queue.length]
  assert.ok(train('age3'))
  start('age')
  assert.ok(train('age3'))
  advance(TYPES.age.time)
  assert.equal(p.age,2)
  for(let i=0;i<QUEUE_LIMIT;i++)start('worker')
  const full=balances()
  assert.ok(train('age3'))
  assert.deepEqual(balances(),full)
  for(let i=0;i<QUEUE_LIMIT;i++)assert.equal(cancel(),undefined)
  assert.equal(p.reserved,0)
  p.gold=TYPES.age3.gold-1
  const short=balances()
  assert.ok(train('age3'))
  assert.deepEqual(balances(),short)
  p.gold++
  const before=p.food
  start('age3')
  assert.ok(train('age3'))
  assert.deepEqual(balances(),[before-TYPES.age3.food,0,0,1])
  advance(TYPES.age3.time-1)
  assert.equal(p.age,2)
  advance(1)
  assert.equal(p.age,3)
  p.gold=5000
  const finished=balances()
  assert.ok(train('age3'))
  assert.ok(train('age'))
  assert.deepEqual(balances(),finished)
})

test('at the 200 population limit, Age III can queue, cancel and finish without occupying a seat',()=>{
  const {p,tc,start,complete,cancel,advance}=ages()
  complete('age')
  assert.equal(POP_LIMIT,200)
  p.pop=p.cap=POP_LIMIT
  const held=()=>[p.food,p.gold,p.pop,p.reserved]
  const before=held()
  start('age3')
  advance(30)
  assert.equal(p.reserved,0)
  assert.equal(cancel(),undefined)
  assert.ok(cancel())
  assert.deepEqual(held(),before)
  complete('age3')
  assert.equal(p.age,3)
  assert.equal(p.pop,POP_LIMIT)
  assert.equal(p.reserved,0)
  start('worker')
  advance(TYPES.worker.time+1)
  assert.equal(tc.queue[0].left,0)
  assert.deepEqual([p.pop,p.reserved],[POP_LIMIT,1])
  const paid=p.food
  assert.equal(cancel(),undefined)
  assert.deepEqual([p.pop,p.reserved,p.food],[POP_LIMIT,0,paid+TYPES.worker.food])
})

test('an upgrade in a mixed queue costs no population when either cancelled or destroyed',()=>{
  const {g,p,tc,train,start,complete,cancel}=ages()
  complete('age')
  start('worker')
  start('age3')
  assert.equal(p.reserved,1)
  assert.ok(train('age3'))
  assert.equal(cancel(),undefined)
  assert.equal(p.reserved,1)
  start('age3')
  start('scout')
  assert.equal(p.reserved,2)
  tc.hp=0
  tick(g)
  assert.equal(p.reserved,0)
  assert.equal(p.age,2)
  assert.equal(p.dead,true)
})

test('each age ranks up only the advancing seat’s troops, including existing units, new recruits and clan bonuses',()=>{
  const {g,p,own,advance,complete}=ages()
  const scout=own('scout'), enemy=own('scout',1)
  complete('age')
  const types=['scout','spear','archer','rider','siege','worker','monk','trader','keep','tower']
  const rival=types.map(type=>statsFor(g.players[1],type))
  // AoE4 Feudal and Castle values. Scouts, civilians and forts do not rank up.
  assert.deepEqual(['spear','rider','siege'].map(type=>[statsFor(p,type).hp,statsFor(p,type).damage]),[[90,8],[125,9],[110,14*1.25]])
  complete('age3')
  assert.deepEqual(['spear','rider','siege'].map(type=>[statsFor(p,type).hp,statsFor(p,type).damage]),[[110,9],[155,11],[130,18*1.25]])
  assert.equal(scout.age,3)
  assert.equal(enemy.age,1)
  for (const [i,type] of types.entries()) {
    if(['scout','worker','monk','trader','tower'].includes(type))assert.equal(statsFor(p,type).damage,TYPES[type].damage,type)
    assert.equal(statsFor(g.players[1],type),rival[i],type+' rival')
  }
  assert.equal(statsFor(p,'archer').damage,7*1.25)
  complete('scout')
  const recruit=g.entities.findLast(e=>e.p===0&&e.type==='scout')
  assert.notEqual(recruit.id,scout.id)
  assert.equal(recruit.age,3)
  assert.equal(statsFor(recruit).damage,statsFor(scout).damage)
  Object.assign(scout,{x:43.5,y:40.5,stun:3})
  Object.assign(enemy,{x:44.5,y:40.5,stun:20})
  advance(3)
  assert.equal(command(g,0,{kind:'target',ids:[scout.id],target:enemy.id}),undefined)
  tick(g)
  assert.equal(enemy.maxHp-enemy.hp,TYPES.scout.damage)
})

test('clicking each resource previews a nearby station, leaves the node clear and sends builders to work',()=>{
  for(const [type,resource] of pairs){
    const g=createGame({seed:42,map:'campus',players:['husky','burd'].map(faction=>({faction}))})
    const p=g.players[0],workers=g.entities.filter(e=>e.p===0&&e.type==='worker')
    const ids=workers.map(e=>e.id)
    assert.equal(command(g,0,{kind:'stop',ids}),undefined)
    const node=g.entities.find(e=>e.type===resource)
    const site=buildSite(g,0,type,node.x,node.y)
    assert.ok(site)
    assert.equal(site.node,node.id)
    assert.equal(buildSite(g,1,type,node.x,node.y),null)
    assert.equal(buildSite(g,0,'house',node.x,node.y),null)
    assert.ok(Math.hypot(site.x-node.x,site.y-node.y)<=4)
    const before=node.amount,stock=p.food
    const id=g.next
    assert.equal(command(g,0,{kind:'build',type,x:node.x,y:node.y,ids:ids.slice(0,2)}),undefined)
    assert.equal(p.food,stock-50)
    const station=g.ids[id]
    assert.deepEqual([station.x,station.y],[site.x,site.y])
    for(let k=0;k<180;k++)tick(g)
    assert.equal(station.progress,1)
    assert.ok(node.amount<before)
    for(const e of workers.slice(0,2))assert.deepEqual(e.order,{kind:'gather',resource,target:node.id})
  }
})
