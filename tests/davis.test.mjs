import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clans,unitName} from '../public/game/lineups.js'
import {food,currency} from '../public/game/currency.js'
import {DEEDS} from '../public/game/deeds.js'
import {PATHS} from '../public/game/paths.js'
import {command,createGame,statsFor,tick,TYPES,powerFor,applyTuning} from '../public/game/sim.js'

function match(factions=['davis','davis'],format='ffa'){
  const g=createGame({seed:42,format,players:factions.map(faction=>({faction}))})
  const p=g.players[0]
  const get=(type,pid=0)=>g.entities.find(e=>e.p===pid&&(e.variant||e.type)===type)
  const step=n=>{for(let i=0;i<n;i++)tick(g)}
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  return {g,p,get,step,issue}
}

test('Davis is a seventh clan pick in an ordinary six-player game',()=>{
  const {p,g}=match(['davis','mooks','mooch','burd','salmon','husky'],'3v3')
  assert.equal(g.players.length,6)
  assert.equal(p.color,'#dc3545')
  assert.equal(food(p.faction).name,'MREs')
  assert.equal(currency(p.faction).ticker,'Medals')
  assert.equal(clans.davis.trait,'Range Cards')
  const units=['worker','scout','spear','archer','rider','siege','monk','trader']
  assert.deepEqual(units.map(t=>unitName('davis',t)),
    ['Cadet','Range Scout','Honor Guard','Iron Archer','Fairway Rider','Long Drive','Chaplain','Quartermaster'])
  for(const age of [1,2,3,4]){
    const owner={age,faction:'davis'}
    assert.equal(statsFor(owner,'archer').range,TYPES.archer.range+1)
    assert.equal(statsFor(owner,'crossbow').range,TYPES.crossbow.range)
    assert.equal(statsFor(owner,'siege').range,TYPES.siege.range)
  }
})

test('Fore! needs a hit for Birdie, spares allies and applies the ordinary villager reduction',()=>{
  const {p,g,get,issue}=match(['davis','davis','josh','burd'],'2v2')
  const cast={kind:'power',x:g.starts[0].x,y:g.starts[0].y}
  issue(cast)
  assert.equal(p.deeds,0)
  assert.equal(p.cooldown,480)
  assert.match(command(g,p.id,cast),/recharging/)
  p.cooldown=0
  const targets=[get('scout',1),get('worker',1),get('scout',2),get('scout',3)]
  const distances=[5.5,3,2,5.6]
  targets.forEach((e,i)=>Object.assign(e,{x:cast.x+distances[i],y:cast.y}))
  const before=targets.map(e=>e.hp)
  issue(cast)
  assert.deepEqual(targets.map((e,i)=>before[i]-e.hp),[43,24,0,0])
  assert.equal(g.fx.at(-1).type,'davis')
  assert.equal(g.fx.at(-1).radius,5.5)
  assert.equal(p.deeds,2)
  assert.equal(g.players[1].deeds,0)
})

test('Davis training and research use real queues, and Long Drive earns its deed on firing',()=>{
  const {p,g,get,step,issue}=match()
  Object.assign(p,{food:5000,wood:5000,gold:5000})
  const ids=g.entities.filter(e=>e.p===0&&e.type==='worker').map(e=>e.id)
  function build(type,x,y){
    issue({kind:'build',type,x,y,ids})
    const b=get(type)
    for(let i=0;i<200&&b.progress<1;i++)tick(g)
    assert.equal(b.progress,1)
    return b
  }
  const train=(b,type,branch)=>issue({kind:'train',id:b.id,type,branch})
  const range=build('range',19.5,13.5)
  train(range,'archer')
  step(TYPES.archer.time-1)
  assert.equal(p.deeds,0)
  tick(g)
  assert.equal(p.deeds,1)
  for(const type of ['age','age3']){
    train(get('keep'),type,0)
    step(TYPES[type].time)
  }
  const id=PATHS.davis[3][0].unlock
  const archer=get('archer'),damage=statsFor(archer).damage
  train(range,id)
  step(TYPES[id].time)
  assert.equal(statsFor(archer).damage,damage+2)
  assert.equal(statsFor(archer).range,6.6)
  const shop=build('workshop',10.5,21.5)
  train(shop,'siege')
  step(TYPES.siege.time)
  assert.equal(p.deeds,1)
  const gun=get('siege'),target=get('keep',1)
  Object.assign(gun,{x:target.x-5,y:target.y,stun:3})
  step(3)
  issue({kind:'target',ids:[gun.id],target:target.id})
  tick(g)
  assert.ok(g.fx.some(f=>f.p===0&&f.type==='golf'))
  assert.deepEqual(DEEDS.davis.goals.filter((d,i)=>p.deeds&(1<<i)).map(d=>d.id),['practice','drive'])
  assert.equal(g.players[1].deeds,0)
})

test('DEV changes to Fore! do not change Chip Chord',()=>{
  const {p,g}=match(['davis','salmon'])
  applyTuning(g,{'power.davis.damage':200,'power.davis.cd':50,'power.davis.radius':150})
  const pick=owner=>{const {damage,cd,radius}=powerFor(owner);return [damage,cd,radius]}
  assert.deepEqual(pick(p),[86,240,8.25])
  assert.match(powerFor(p).desc,/86 damage/)
  assert.deepEqual(pick(g.players[1]),[43,480,5.5])
})
