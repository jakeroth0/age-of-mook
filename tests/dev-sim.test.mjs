import {test} from 'node:test'
import assert from 'node:assert/strict'
import {applyTuning, command, cost, createGame, powerFor, POWERS, statsFor, tick, TYPES} from '../public/game/sim.js'

function game(faction='salmon',options={}){
  const players=[faction,'husky'].map((faction,i)=>({name:'Seat '+i,faction}))
  const g=createGame({players,seed:42,...options}),p=g.players[0]
  const find=(type,id=0)=>g.entities.find(e=>e.p===id&&e.type===type)
  const issue=c=>assert.equal(command(g,0,c),undefined)
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const tune=values=>applyTuning(g,values)
  const idle=()=>issue({kind:'stop',ids:g.entities.filter(e=>e.type==='worker'&&e.p===0).map(e=>e.id)})
  const train=(building,type)=>issue({kind:'train',id:building.id,type})
  return {g,p,find,issue,advance,tune,idle,train,tc:find('keep')}
}

test('local tuning is isolated and cannot arrive as a match option, player field or order',()=>{
  const raw={'worker.hp':180}
  const a=game(),b=game('salmon',{tuning:raw,players:['salmon','husky'].map((faction,i)=>({name:'Seat '+i,faction,tuning:raw}))})
  assert.ok(command(a.g,0,{kind:'tuning',values:raw}))
  assert.deepEqual(a.g,b.g)
  const values=a.tune({...raw,'keep.hp':25,'scout.delay':Infinity,'worker.time':100,'spear.speed':1,'siege.damage':300})
  assert.deepEqual(values,{'worker.hp':180,'spear.speed':25,'siege.damage':250})
  assert.ok(Object.isFrozen(values))
  for(const e of a.g.entities)assert.equal(e.tuning,e.p===-1?undefined:values)
  assert.equal(statsFor(a.find('worker')).hp,81)
  assert.equal(statsFor(a.find('worker')),statsFor(a.find('worker',1)))
  assert.equal(statsFor(a.p,'archer'),TYPES.archer)
  assert.equal(statsFor(b.find('worker')),TYPES.worker)
  assert.equal(powerFor(a.p),POWERS.salmon)
  a.tune({})
  assert.deepEqual(a.g,b.g)
  a.advance(200)
  b.advance(200)
  assert.deepEqual(a.g,b.g)
})

test('adjustments preserve current health and attack cooldown ratios and affect new units',()=>{
  const {g,p,find,tune,tc,train,advance}=game('mooks')
  const scout=find('scout')
  Object.assign(scout,{hp:34,delay:5})
  const changes={'scout.hp':200,'scout.delay':200,'scout.speed':150,'scout.damage':125,'scout.range':50}
  tune(changes)
  changes['scout.hp']=25
  assert.deepEqual([scout.hp,scout.maxHp,scout.delay],[68,170,10])
  assert.equal(statsFor(scout).speed,TYPES.scout.speed*1.2*1.5)
  assert.equal(statsFor(scout).range,.3)
  assert.equal(statsFor(scout).damage,7.5)
  assert.equal(statsFor(scout),statsFor(p,'scout'))
  train(tc,'scout')
  advance(TYPES.scout.time)
  const fresh=g.entities.findLast(e=>e.p===0&&e.type==='scout')
  assert.notEqual(fresh,scout)
  assert.equal(fresh.tuning,g.tuning)
  assert.deepEqual([fresh.hp,fresh.maxHp],[170,170])
  fresh.hp=1
  tune({'scout.hp':25})
  assert.deepEqual([fresh.hp,fresh.maxHp],[1,21])
  fresh.hp=0
  tune({})
  assert.equal(fresh.hp,0)
  assert.equal(statsFor(scout).speed,TYPES.scout.speed*1.2)
})

test('live edits keep paid training progress, old prices on cancellation and discounted costs',()=>{
  const {p,tc,idle,train,tune,advance,issue}=game()
  idle()
  const before=p.food
  train(tc,'worker')
  advance(10)
  tune({'worker.cost':200,'worker.time':50,'spear.cost':150,'rider.cost':200})
  assert.deepEqual([tc.queue[0].left,tc.queue[0].total],[20,25])
  assert.equal(cost(p,'worker').food,68)
  assert.deepEqual(cost(p,'spear'),{food:57,wood:20,gold:0})
  assert.deepEqual(cost(p,'rider'),{food:110,wood:0,gold:42})
  train(tc,'worker')
  assert.equal(before-p.food,34+68)
  tune({'worker.cost':25,'worker.time':200})
  assert.equal(tc.queue[0].left,80)
  assert.equal(tc.queue[1].left,100)
  issue({kind:'cancel',id:tc.id})
  assert.equal(p.food,before-34)
  tune({})
  issue({kind:'cancel',id:tc.id})
  assert.deepEqual([p.food,p.reserved],[before,0])
  tune({'worker.time':50})
  train(tc,'worker')
  advance(24)
  assert.equal(p.pop,6)
  advance(1)
  assert.equal(p.pop,7)
})

test('Salmon evolution and Age III attacks stack with settings and survive reset',()=>{
  const {g,p,find,issue,idle,train,tune,advance,tc}=game()
  idle()
  Object.assign(p,{wood:2000,gold:2000,food:2000})
  tune({'rider.hp':150,'rider.damage':200,'archer.range':150})
  issue({kind:'build',ids:[find('worker').id],type:'stable',x:19.5,y:13.5})
  advance(180)
  assert.equal(find('stable').tuning,g.tuning)
  train(find('stable'),'rider')
  advance(TYPES.rider.time)
  const rider=find('rider')
  assert.equal(rider.hp,198)
  rider.hp-=10
  train(tc,'age')
  advance(TYPES.age.time)
  assert.deepEqual([rider.hp,rider.maxHp],[218,228])
  assert.equal(statsFor(p,'archer').range,10.5)
  train(tc,'age3')
  advance(TYPES.age3.time)
  assert.equal(statsFor(rider).damage,35)
  tune({})
  assert.equal(statsFor(rider).damage,17.5)
  assert.equal(statsFor(p,'archer').range,7)
  assert.equal(rider.maxHp,152)
})

test('each gathering rate scales independently with exact fractional banking and clan bonuses',()=>{
  const {p,tune,advance}=game('burd')
  const totals=()=>['food','wood','gold'].map(t=>p[t]*10000+p.bank[t])
  advance(60)
  const start=totals()
  tune({'economy.food':125,'economy.wood':50,'economy.gold':225})
  advance(100)
  const after=totals()
  assert.deepEqual(after.map((v,i)=>v-start[i]),[2*19*115*125,17*115*50,14*115*225])
  tune({})
  advance(100)
  assert.deepEqual(totals().map((v,i)=>v-after[i]),[2*19*115*100,17*115*100,14*115*100])
})

test('all attack powers scale damage, stun, radius and cooldown without changing other clans',()=>{
  for(const faction of ['mooks','burd','husky','salmon','mooch','davis']){
    const {p,find,tune,issue,advance}=game(faction)
    const enemy=find('scout',1),power=POWERS[faction],prefix='power.'+faction+'.'
    tune({[prefix+'cd']:50,[prefix+'radius']:200,[prefix+'damage']:50,[prefix+'stun']:200})
    const cast={kind:'power',x:14.5,y:14.5}
    Object.assign(enemy,{x:cast.x+power.radius+1,y:cast.y})
    const stats=powerFor(p)
    assert.equal(stats.radius,power.radius*2)
    assert.equal(powerFor(p),stats)
    issue(cast)
    assert.equal(p.cooldown,power.cd/2)
    assert.equal(enemy.maxHp-enemy.hp,Math.round((power.damage||0)/2))
    assert.equal(enemy.stun,faction==='husky'?40:(power.stun||0)*2)
    if(faction==='husky')assert.equal(stats.stun,120) // six-second defense blind at double duration
    advance(5)
    tune({})
    assert.equal(p.cooldown,power.cd-10)
    assert.equal(powerFor(p),power)
  }
  const {find,tune,issue}=game('mooks')
  const enemy=find('scout',1)
  Object.assign(enemy,{x:16.5,y:17.5})
  tune({'power.mooks.damage':0,'power.mooks.stun':0})
  issue({kind:'power',x:16.5,y:17.5})
  assert.deepEqual([enemy.hp,enemy.stun],[enemy.maxHp,0])
})

test('Josh healing, haste and duration apply through actual movement and preserve remaining time',()=>{
  const {p,find,tune,issue,advance}=game('josh')
  const tony=find('scout'),x=tony.x
  tony.hp=10
  tune({'power.josh.heal':50,'power.josh.haste':200,'power.josh.duration':50})
  issue({kind:'power',x,y:tony.y})
  assert.equal(tony.hp,25)
  assert.equal(tony.hasteUntil,40)
  assert.match(powerFor(p).desc,/70%/)
  issue({kind:'move',ids:[tony.id],x:x+40,y:tony.y})
  advance(10)
  assert.ok(Math.abs(tony.x-x-TYPES.scout.speed*1.7)<.001)
  tune({})
  assert.equal(tony.hasteUntil,70)
  tune({'power.josh.haste':0})
  assert.equal(tony.hasteUntil,undefined)
})

test('the five damage multipliers apply only to their designated matchup',()=>{
  for(const [type,target,key,expected] of [
    ['spear','rider','spear',17],['archer','spear','archer',10],['rider','archer','rider',16],
    ['rider','siege','antiSiege',18],['siege','keep','siege',60],['spear','scout','spear',11]
  ]){
    const {find,tune,issue,advance}=game('salmon')
    const actor=find('scout'),fort=target==='keep'
    const foe=find(fort?'keep':'scout',1)
    if(!fort)Object.assign(foe,{x:40.5,y:40.5,type:target,maxHp:TYPES[target].hp,hp:TYPES[target].hp})
    Object.assign(actor,{type,hp:TYPES[type].hp,maxHp:TYPES[type].hp,x:foe.x-(fort?7:.9),y:foe.y,stun:3})
    foe.stun=20
    tune({['counter.'+key]:50})
    advance(3)
    issue({kind:'target',ids:[actor.id],target:foe.id})
    advance(1)
    assert.equal(foe.maxHp-foe.hp,expected,key+' vs '+target)
  }
})

test('very short melee reach still permits contact and long shots require a spotter',()=>{
  for(const type of ['worker','spear','rider','scout']){
    const {find,issue,tune,advance}=game('mooch')
    const actor=find('scout'),enemy=find('scout',1)
    Object.assign(actor,{type,hp:TYPES[type].hp,maxHp:TYPES[type].hp,x:38,y:40,stun:3})
    Object.assign(enemy,{x:42,y:40,stun:200})
    tune({[type+'.range']:25,[type+'.speed']:25})
    advance(3)
    issue({kind:'target',ids:[actor.id],target:enemy.id})
    advance(120)
    assert.ok(enemy.hp<enemy.maxHp,type)
  }
  const {find,tune,advance,idle}=game('mooch')
  idle()
  const archer=find('scout'),enemy=find('scout',1)
  Object.assign(archer,{type:'archer',x:32.5,y:40.5,hp:60,maxHp:60})
  Object.assign(enemy,{x:44.5,y:40.5,stun:200})
  tune({'archer.range':250})
  advance(12)
  assert.equal(enemy.hp,enemy.maxHp)
  Object.assign(find('worker'),{x:43.5,y:42.5,stun:200})
  advance(6)
  assert.equal(enemy.hp,enemy.maxHp-TYPES.archer.damage)
  assert.equal(archer.x,32.5)
})
