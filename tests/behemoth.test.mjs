import { test } from 'node:test'
import assert from 'node:assert/strict'
import { applyTuning, command, cost, createGame, hasBehemoth, statsFor, tick, TYPES } from '../public/game/sim.js'

const step=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const train=(g,b,type='behemoth')=>command(g,b.p,{kind:'train',id:b.id,type})
const cancel=(g,b)=>command(g,b.p,{kind:'cancel',id:b.id})
const price=(p,type)=>Object.values(cost(p,type)).reduce((a,b)=>a+b,0)
const players=(clans=['josh','mooch'])=>clans.map(faction=>({name:faction,faction}))

test('Quakehorn reserves one slot across Workshops, refunds correctly and can be retrained after death',()=>{
  const g=createGame({seed:42,players:players()}),p=g.players[0]
  const workers=g.entities.filter(e=>e.p===0&&e.type==='worker').map(e=>e.id)
  assert.equal(command(g,0,{kind:'stop',ids:workers}),undefined)
  Object.assign(p,{food:2000,gold:2000,age:2})
  function build(x,y){
    const id=g.next
    assert.equal(command(g,0,{kind:'build',type:'workshop',ids:workers,x,y}),undefined)
    for(let i=0;i<310&&g.ids[id].progress<1;i++)tick(g)
    assert.equal(g.ids[id].progress,1)
    return g.ids[id]
  }
  const a=build(19,13),b=build(10,21)
  assert.match(train(g,a),/Age III/)
  p.age=3
  const funds=()=>[p.food,p.gold,p.reserved]
  const before=funds()
  p.cap=p.pop
  assert.equal(train(g,a),undefined)
  assert.match(train(g,b),/already/)
  p.cap=14
  assert.deepEqual(funds(),[before[0]-300,before[1]-200,1])
  applyTuning(g,{'siege.cost':150})
  assert.equal(cancel(g,a),undefined)
  assert.deepEqual(funds(),before)
  applyTuning(g,{})
  assert.equal(train(g,a,'siege'),undefined)
  assert.equal(train(g,a),undefined)
  assert.match(train(g,b),/already/)
  a.hp=0
  tick(g)
  assert.equal(p.reserved,0)
  assert.equal(train(g,b),undefined)
  step(g,399)
  assert.equal(b.queue[0].left,1)
  tick(g)
  const beast=g.entities.find(e=>e.variant==='behemoth')
  const stats=statsFor(beast)
  assert.deepEqual([beast.type,beast.hp,p.pop,p.reserved],['siege',500,7,0])
  assert.deepEqual([stats.sight,stats.speed,stats.range,stats.damage,stats.delay],[10,1.35,5.5,65,40])
  assert.match(train(g,b),/already/)
  assert.equal(train(g,b,'torsion'),undefined)
  step(g,TYPES.torsion.time)
  assert.equal(statsFor(beast).damage,69)
  applyTuning(g,{'siege.hp':150})
  assert.equal(beast.hp,750)
  beast.hp=0
  tick(g)
  assert.equal(hasBehemoth(g,0),false)
  assert.equal(train(g,b),undefined)
})

// Place fresh records on the Drillfield. Keep the two Town Centers in
// their original corners and let fog refresh before ordering attacks.
function arena(clans){
  const g=createGame({seed:42,map:'campus',players:players(clans)})
  const scout=g.entities.find(e=>e.type==='scout')
  g.entities=g.entities.filter(e=>e.type==='keep')
  g.ids=Object.fromEntries(g.entities.map(e=>[e.id,e]))
  for(const p of g.players)Object.assign(p,{age:3,food:1000,gold:1000,pop:0})
  function add(p,type,x,y){
    const owner=g.players[p],s=statsFor(owner,type),id=g.next++
    const e={...structuredClone(scout),id,p,faction:owner.faction,age:3,x,y,
      type:s.base||type,hp:s.hp,maxHp:s.hp,stun:3}
    if(s.base)e.variant=type
    if(s.kind==='building')Object.assign(e,{progress:1,queue:[]})
    else owner.pop++
    g.ids[id]=e
    g.entities.push(e)
    return e
  }
  return {g,add}
}
const attack=(g,u,t)=>assert.equal(command(g,u.p,{kind:'target',ids:[u.id],target:t.id}),undefined)

test('availability follows the clan of each player, including in a Josh mirror match',()=>{
  for(const second of ['mooch','josh']){
    const {g,add}=arena(['josh',second])
    const a=add(0,'workshop',31,40),b=add(1,'workshop',57,40)
    assert.equal(train(g,a),undefined)
    if(second==='josh')assert.equal(train(g,b),undefined)
    else assert.match(train(g,b),/Josh/)
    assert.equal(hasBehemoth(g,1),second==='josh')
  }
})

test('a Josh bot needs an escort and pays the full cost and training time',()=>{
  for(const [troops,gold,allowed] of [[9,200,false],[10,199,false],[10,200,true]]){
    const {g,add}=arena(),p=g.players[0]
    Object.assign(p,{bot:true,gold})
    // Finish the Workshop's research so this decision is about recruitment.
    p.research.torsion=true
    // A paid foundation avoids reserving the escort's budget for the next project.
    add(0,'barracks',18,20).progress=.25
    const workshop=add(0,'workshop',22,20)
    for(let i=0;i<troops;i++)add(0,'spear',20+i,25)
    tick(g)
    assert.equal(hasBehemoth(g,0),allowed)
    if(allowed){
      assert.equal(workshop.queue[0].total,400)
      assert.deepEqual([p.gold,p.food],[0,1000-300-TYPES.worker.food])
    }
  }
})

test('Faultfire hits the nearest four other enemies only, with its own effect and no Titan deed',()=>{
  const {g,add}=arena()
  const beast=add(0,'behemoth',35,40),target=add(1,'rider',40,40)
  const friend=add(0,'worker',39.25,40)
  const others=[1.95,.75,-.75,1.35,-1.35,-2.25].map(dy=>add(1,'worker',40,40+dy))
  // Only the fire counts here, not whether the rider strikes in the same tick.
  target.delay=40
  step(g,3)
  attack(g,beast,target)
  tick(g)
  // Veteran riders carry 3 ranged armor.
  assert.equal(target.hp,155-(65-3))
  assert.equal(friend.hp,50)
  assert.deepEqual(others.map(u=>u.hp),[50,17,17,17,17,50])
  const fx=g.fx.find(f=>f.type==='faultfire')
  assert.deepEqual([fx.eType,fx.sourceId,fx.targetId,fx.flight,fx.duration,fx.radius],
    ['siege',beast.id,target.id,4,16,2.1])
  assert.equal(g.players[0].deeds,0)
  assert.equal(beast.delay,40)
})

test('two Crag Titans outdamage a slightly cheaper Quakehorn but have less combined health',()=>{
  for(const kind of ['behemoth','siege']){
    const {g,add}=arena()
    const army=(kind==='siege'?[-1,1]:[0]).map(dy=>add(0,kind,35,40+dy))
    const workshop=add(1,'workshop',40,40)
    step(g,3)
    for(const u of army)attack(g,u,workshop)
    tick(g)
    const hp=army.reduce((total,u)=>total+u.hp,0)
    assert.deepEqual([price(g.players[0],kind)*army.length,hp,workshop.maxHp-workshop.hp],
      kind==='siege'?[560,300,252]:[500,500,130])
  }
})

test('Quakehorn defeats a tight group of three catapults at close range',()=>{
  const {g,add}=arena()
  const beast=add(0,'behemoth',35,40)
  const engines=[0,-1.5,1.5].map(dy=>add(1,'siege',40,40+dy))
  step(g,3)
  attack(g,beast,engines[0])
  for(const u of engines)attack(g,u,beast)
  for(let i=0;i<150&&engines.some(e=>e.hp>0);i++)tick(g)
  assert.deepEqual(engines.map(e=>e.hp),[0,0,0])
  assert.equal(beast.hp,338)
})

test('five riders or crossbows at equal or lower cost defeat an unescorted beast under return fire',t=>{
  for(const kind of ['rider','crossbow']){
    const {g,add}=arena()
    const beast=add(0,'behemoth',35,40)
    const army=[0,-1,1,-2,2].map(dy=>add(1,kind,40,40+dy))
    assert.equal(price(g.players[1],kind)*army.length,kind==='rider'?475:500)
    step(g,3)
    attack(g,beast,army[0])
    for(const u of army)attack(g,u,beast)
    const start=g.tick
    while(beast.hp>0&&g.tick-start<80)tick(g)
    const survivors=army.filter(u=>u.hp>0).length
    t.diagnostic(kind+' squad won in '+(g.tick-start)/10+'s with '+survivors+' survivors')
    assert.equal(beast.hp,0)
    assert.ok(survivors>=3)
  }
})

// Near-equal budgets, no research, five-tile start. The defender focuses the
// beast. Josh gives each escort its own target, with no second round of orders.
test('an escort can hold the field, but a timed spell turns the skirmish',t=>{
  const offsets=[0,-1,1,-2,2,-3,3,-4,4,-5,5,-6]
  const survivors=units=>units.filter(e=>e.hp>0).length
  function fight(kind,n,escorts,spell){
    const {g,add}=arena(['josh','husky'])
    const beast=add(0,'behemoth',35,40)
    const screen=offsets.slice(0,escorts).map(y=>add(0,'spear',37,40+y))
    const defenders=offsets.slice(0,n).map(y=>add(1,kind,40,40+y))
    const difference=price(g.players[0],'behemoth')+escorts*price(g.players[0],'spear')-n*price(g.players[1],kind)
    assert.ok(Math.abs(difference)<=40)
    step(g,3)
    attack(g,beast,defenders[0])
    screen.forEach((u,i)=>attack(g,u,defenders[i]))
    for(const u of defenders)attack(g,u,beast)
    if(spell)assert.equal(command(g,1,{...spell,x:35,y:40}),undefined)
    const attackers=[beast,...screen]
    while(survivors(attackers)&&survivors(defenders)&&g.tick<400)tick(g)
    assert.ok(g.tick<400)
    return [survivors(attackers),survivors(defenders)]
  }
  const arms=[['rider',8,4],['crossbow',8,4],['archer',11,4],['spear',12,4],['guard',8,5]]
  for(const [kind,n,escorts] of arms){
    const run=card=>fight(kind,n,escorts,card)
    const plain=run(null),snare=run({kind:'spell',slot:2,card:2}),flash=run({kind:'power'})
    t.diagnostic(kind+' (Josh/Husky survivors) no spell '+plain.join('/')+', Ice Snare '+snare.join('/')+', Flash '+flash.join('/'))
    // Spears barely scratch Guards, so only lighter troops must pay for the win.
    if(kind!=='guard')assert.ok(flash[1]<n,'the escorts must get a chance to respond to Flash')
    if(kind==='rider'){
      assert.ok(plain[0]>0)
      assert.ok(flash[1]>0,'Flash must turn the fight')
    }
  }
})
