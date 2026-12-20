import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,applyTuning,command,cost,statsFor,tick,TYPES} from '../public/game/sim.js'
import {createSandbox} from '../public/game/sandbox.js'
import {coachAdvice} from '../public/game/coach.js'
import {counters} from '../public/game/results-data.js'
import {decodePreset,encodePreset,originalPace} from '../public/game/dev-codes.js'
import {sections} from '../public/game/balance.js'

function match({make=createGame,soloPace=true,faction='mooks'}={}){
  const players=[{name:'Home',faction},{name:'AI',faction:'burd',bot:true}]
  return make({landmarks:true,soloPace,seed:42,players})
}
const stats=(p,type)=>{
  const {food,gold}=cost(p,type)
  return [food,gold,statsFor(p,type).time]
}

test('solo and sandbox slow only Ages III and IV for both paths and all seats',()=>{
  const net=match({soloPace:false})
  const original={'3':[400,250,300],'4':[700,450,450]}
  const slower={'3':[500,313,400],'4':[1000,643,600]}
  for(const make of [createGame,createSandbox]){
    const solo=match({make})
    for(const p of solo.players){
      assert.equal(p.tuning,undefined)
      assert.deepEqual(stats(p,'landmark2a'),stats(net.players[p.id],'landmark2a'))
      for(const age of [3,4])for(const type of ['age'+age,'landmark'+age+'a','landmark'+age+'b']){
        assert.deepEqual(stats(p,type),slower[age])
        assert.deepEqual(stats(net.players[p.id],type),original[age])
      }
    }
    applyTuning(solo,decodePreset(encodePreset(originalPace)))
    for(const p of solo.players)for(const age of [3,4]){
      assert.deepEqual(stats(p,'landmark'+age+'a'),original[age])
    }
    applyTuning(solo,{})
    assert.deepEqual(stats(solo.players[0],'landmark3a'),slower[3])
  }
  assert.deepEqual(net,match({soloPace:false}))
})

test('the four sliders share their prices with the coach, AI savings and actual foundations',()=>{
  const g=match(),p=g.players[0]
  const fields=sections.find(s=>s.tab==='Ages').fields
  assert.deepEqual(fields.map(f=>f.base),[500,40,1000,60])
  const draft={'ageIII.cost':120,'ageIII.time':150,'ageIV.cost':90,'ageIV.time':200}
  const code=encodePreset(draft)
  assert.equal(code,'AOM1[ageIII.cost=120,ageIII.time=150,ageIV.cost=90,ageIV.time=200]')
  applyTuning(g,decodePreset(code))
  for(const seat of g.players){
    for(const type of ['age3','landmark3a','landmark3b'])assert.deepEqual(stats(seat,type),[600,376,600])
    for(const type of ['age4','landmark4a','landmark4b'])assert.deepEqual(stats(seat,type),[900,579,1200])
    assert.equal(statsFor(seat,'landmark2b').time,TYPES.landmark2b.time)
  }
  const worker=g.entities.find(e=>e.p===0&&e.type==='worker')
  const build={kind:'build',type:'landmark3a',ids:[worker.id],x:19,y:13}
  Object.assign(p,{age:2,food:600,gold:375})
  assert.notEqual(coachAdvice(g,p)?.id,'advance-3')
  assert.match(command(g,0,build),/resources/i)
  p.gold++
  assert.match(coachAdvice(g,p).detail,/600 food and 376 gold/)
  assert.equal(command(g,0,build),undefined)
  assert.deepEqual([p.food,p.gold],[0,0])
  assert.equal(statsFor(g.ids[g.next-1]).time,600)
})

test('live edits preserve construction progress and cancellation refunds only the paid amount',()=>{
  const g=match({faction:'burd'}),p=g.players[0]
  p.age=2
  p.food=p.gold=2000
  const ids=g.entities.filter(e=>e.p===0&&e.type==='worker').map(e=>e.id)
  assert.equal(command(g,0,{kind:'stop',ids}),undefined)
  const build={kind:'build',type:'landmark3b',ids:[ids[0]],x:19,y:13}
  const id=g.next
  assert.equal(command(g,0,build),undefined)
  const site=g.ids[id]
  for(let i=0;i<100;i++)tick(g)
  const before=site.progress
  assert.ok(before>0&&before<1)
  applyTuning(g,{'ageIII.time':200,'ageIII.cost':150})
  assert.equal(site.progress,before)
  assert.equal(statsFor(site).time,800)
  tick(g)
  assert.ok(Math.abs(site.progress-before-1/800)<1e-9)
  assert.equal(command(g,0,{kind:'cancel',id}),undefined)
  assert.ok(command(g,0,{kind:'cancel',id}))
  assert.deepEqual([p.food,p.gold],[2000,2000])
  assert.equal(command(g,0,build),undefined)
  assert.deepEqual([p.food,p.gold],[1250,1530])
  applyTuning(g,{})
  assert.equal(command(g,0,{kind:'cancel',id:g.next-1}),undefined)
  assert.deepEqual([p.food,p.gold],[2000,2000])
})

test('original pace reproduces the network construction rate including builder bonuses',()=>{
  for(const faction of ['josh','davis']){
    const net=match({faction,soloPace:false}),solo=match({faction})
    applyTuning(solo,originalPace)
    for(const type of ['landmark3b','landmark4a']){
      assert.deepEqual(stats(solo.players[0],type),stats(net.players[0],type))
      assert.ok(statsFor(solo.players[0],type).time<TYPES[type].time)
    }
  }
})

test('the AI finishes both later ages more slowly and the report records the final build ticks',()=>{
  function run(pace){
    const g=createSandbox({seed:42,map:'campus',landmarks:true,soloPace:true,
      players:[{name:'Home',faction:'mooch'},{name:'AI',faction:'mooks'}]},{ai:true})
    const bot=g.players[1]
    applyTuning(g,pace)
    while(g.tick<7500 && bot.age<4)tick(g)
    assert.equal(bot.age,4)
    const {ages}=counters(bot)
    for(const age of [2,3,4]){
      const building=g.entities.find(e=>e.p===1&&e.type.startsWith('landmark'+age))
      assert.equal(ages[age],building.completedTick)
    }
    return ages
  }
  const original=run(originalPace),slower=run({})
  assert.equal(slower[2],original[2])
  assert.ok(slower[3]>original[3] && slower[4]>original[4])
})
