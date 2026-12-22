import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, vision, TYPES, POWERS, statsFor } from '../public/game/sim.js'

function game(faction, ...others){
  const players=[faction,...(others.length?others:['husky'])].map((clan,i)=>({name:'P'+i,faction:clan,bot:false}))
  const g=createGame({seed:42,map:'valley',players})
  // Isolate battle traits from ordinary gathering and make recruitment affordable.
  for(const p of g.players) {
    Object.assign(p,{food:2000,gold:2000})
    issue(g,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)},p.id)
  }
  return g
}
function advance(g,n){for(let i=0;i<n;i++)tick(g)}
function issue(g,c,pid=0){assert.equal(command(g,pid,c),undefined)}
const own=(g,type,pid=0)=>g.entities.find(e=>e.type===type&&e.p===pid)
const cell=(x,y)=>Math.floor(x)+Math.floor(y)*80
function ageUp(g){
  issue(g,{kind:'train',id:own(g,'keep').id,type:'age'})
  advance(g,TYPES.age.time)
  assert.equal(g.players[0].age,2)
}
function recruit(g,type){
  const site={spear:'barracks',archer:'range',rider:'stable',siege:'workshop'}[type]
  if(!own(g,site)){
    if(site==='workshop'&&g.players[0].age===1)ageUp(g)
    const home=g.starts[0]
    const [x,y]=site==='workshop'?[home.x-4,home.y+7]:[home.x+5,home.y-1]
    issue(g,{kind:'build',type:site,ids:[own(g,'worker').id],x,y})
    advance(g,180)
    assert.equal(own(g,site).progress,1)
  }
  issue(g,{kind:'train',id:own(g,site).id,type})
  advance(g,TYPES[type].time)
  return g.entities.findLast(e=>e.p===0&&e.type===type)
}
// Position genuine recruited units on open terrain. Hold both sides until
// sight has refreshed, then release only the attacker for a measured strike.
function strike(g,attacker,distance=1,fort=false){
  const target=own(g,fort?'keep':'scout',1)
  if(!fort)Object.assign(target,{x:44.5,y:40.5})
  target.stun=200
  Object.assign(attacker,{x:target.x-distance,y:target.y,stun:3})
  advance(g,3)
  issue(g,{kind:'target',ids:[attacker.id],target:target.id})
  tick(g)
  return target
}

test('existing and newly created units and buildings inherit age and clan only from their own seat',()=>{
  const g=game('salmon','salmon','mooch','husky','burd','mooks')
  for(const e of g.entities)if(e.p>=0){
    assert.equal(e.faction,g.players[e.p].faction)
    assert.equal(e.age,1)
  }
  const rider=recruit(g,'rider')
  assert.equal(rider.maxHp,110)
  rider.hp-=19
  ageUp(g)
  assert.equal(rider.maxHp,145)
  assert.equal(rider.hp,126,'evolution must preserve missing HP')
  const newRider=recruit(g,'rider')
  assert.equal(newRider.maxHp,145)
  assert.equal(newRider.hp,145)
  assert.equal(statsFor(g.players[1],'rider').hp,110)
  recruit(g,'siege')
  for(const e of g.entities)if(e.p>=0){
    assert.equal(e.faction,g.players[e.p].faction)
    assert.equal(e.age,e.p===0?2:1)
  }
  assert.equal(TYPES.rider.hp,110)
})

test('Penny runs 20% faster, and the Agent sees exactly three more tiles',()=>{
  const g=game('mooks')
  const penny=own(g,'scout')
  const x=penny.x
  issue(g,{kind:'move',ids:[penny.id],x:x+18,y:penny.y})
  advance(g,10)
  assert.ok(Math.abs(penny.x-x-TYPES.scout.speed*1.2)<.001)
  assert.equal(statsFor(g.players[1],'scout').speed,TYPES.scout.speed)
  const agentGame=game('mooch')
  const agent=own(agentGame,'scout')
  const mask=vision(agentGame,0)
  assert.equal(mask[cell(agent.x,agent.y+17)],2)
  assert.equal(mask[cell(agent.x,agent.y+18)],0)
})

test('Sonic Burp, Chip Chord and Fore! retain their damage and effect identities',()=>{
  for(const [clan,name,amount,stun] of [['mooks','Sonic Burp',46,15],['salmon','Chip Chord',43,0],['davis','Fore!',43,0]]){
    const g=game(clan)
    const foe=own(g,'scout',1)
    Object.assign(foe,{x:19,y:19})
    assert.equal(POWERS[clan].name,name)
    issue(g,{kind:'power',x:19,y:19})
    assert.equal(foe.hp,foe.maxHp-amount)
    assert.equal(foe.stun,stun)
    assert.ok(g.fx.some(f=>f.type===clan))
  }
})

test('Burd knights have 20 bonus HP and recharge their first-strike bonus after 30 ticks',()=>{
  const g=game('burd')
  const knight=recruit(g,'rider')
  assert.equal(knight.hp,TYPES.rider.hp+20)
  const target=strike(g,knight)
  assert.equal(target.maxHp-target.hp,15)
  assert.ok(g.fx.some(f=>f.tick===g.tick&&f.charge))
  advance(g,10)
  assert.equal(target.maxHp-target.hp,15+8)
  knight.stun=27
  advance(g,28)
  assert.equal(target.maxHp-target.hp,15+8+8)
  assert.ok(!g.fx.some(f=>f.charge))
  knight.stun=29
  advance(g,30)
  assert.equal(target.maxHp-target.hp,15+8+8+15)
  assert.ok(g.fx.some(f=>f.tick===g.tick&&f.charge))
})

test('only Age II Burd earns one offshore gold per five full seconds after advancing',()=>{
  const g=game('burd','burd')
  advance(g,51)
  assert.equal(g.players[0].gold,2000)
  ageUp(g)
  const starting=g.players[0].gold
  assert.equal(starting,2000-TYPES.age.gold)
  advance(g,49)
  assert.equal(g.players[0].gold,starting)
  tick(g)
  assert.equal(g.players[0].gold,starting+1)
  advance(g,100)
  assert.equal(g.players[0].gold,starting+3)
  assert.equal(g.players[1].gold,2000)
})

test('Mooch Camels steal up to five food while Pride Guards still take two',()=>{
  for(const [type,amount] of [['rider',5],['spear',2]]){
    const g=game('mooch')
    const thief=recruit(g,type)
    const before=g.players[0].food
    g.players[1].food=amount+1
    strike(g,thief)
    assert.equal(g.players[0].food,before+amount)
    assert.equal(g.players[1].food,1)
    advance(g,10)
    assert.equal(g.players[0].food,before+amount+1)
    assert.equal(g.players[1].food,0)
  }
})

test('Age II glasses extend Piano Bard range on existing and future archers',()=>{
  const g=game('salmon')
  const bard=recruit(g,'archer')
  assert.equal(statsFor(bard).range,5.6)
  const foe=strike(g,bard,7)
  assert.equal(foe.hp,foe.maxHp)
  assert.equal(bard.moving,true)
  issue(g,{kind:'stop',ids:[bard.id]})
  Object.assign(bard,{x:16.5,y:14.5})
  ageUp(g)
  const newer=recruit(g,'archer')
  assert.equal(statsFor(bard).range,7)
  assert.equal(statsFor(newer).range,7)
  assert.equal(statsFor(bard).sight,10)
  strike(g,bard,7)
  assert.equal(foe.maxHp-foe.hp,statsFor(bard).damage)
  assert.equal(bard.moving,false)
  assert.ok(g.fx.some(f=>f.type==='note'))
})

test('clan projectiles preserve attack identity, artillery splash and Husky peanut damage',()=>{
  for(const [clan,type,shot,damage] of [
    ['mooks','archer','pulse',4],['burd','archer','round',4],['mooch','archer','arrow',4],
    ['salmon','archer','note',4],['husky','archer','disc',5],
    ['husky','siege','boulder',18],['mooch','siege','cookie',14],['burd','siege','stone',14],['davis','siege','golf',14]
  ]){
    const g=game(clan)
    const shooter=recruit(g,type)
    const foe=strike(g,shooter,4)
    assert.equal(foe.maxHp-foe.hp,damage,shot)
    const fx=g.fx.find(f=>f.type===shot&&f.p===0&&f.tick===g.tick)
    assert.ok(fx,shot)
    assert.equal(fx.eType,type)
    assert.equal(fx.radius,type==='siege'?2.1:0)
    if(shot==='boulder')assert.ok(g.fx.some(f=>f.type==='peanut'))
  }
})

test('climbing spears do double damage to buildings only',()=>{
  for(const fort of [false,true]){
    const g=game('husky')
    const climber=recruit(g,'spear')
    const foe=strike(g,climber,fort?2:1,fort)
    assert.equal(foe.maxHp-foe.hp,fort?14:7)
    assert.equal(g.fx.some(f=>f.type==='rope'),fort)
  }
})

test('six-seat bots pair across the map, then use the same perimeter fallback as five-seat bots',()=>{
  for(const ring of [[0,2,4,1,3],[0,2,4,1,3,5]])for(const seed of [42,43])for(const lost of [null,2]){
    const players=ring.map((_,i)=>({name:'Bot '+i,faction:'mooch',bot:true}))
    const g=createGame({players,seed,map:'valley',difficulty:'standard'})
    if(lost!==null)issue(g,{kind:'surrender'},lost)
    // Step through one full AI decision cycle once the scouts have seen their
    // own surroundings and long-range scouting unlocks.
    for(const p of g.players)p.stops=8
    g.tick=450
    advance(g,20)
    const active=ring.filter(id=>id!==lost)
    if(!(seed&1))active.reverse()
    for(let i=0;i<active.length;i++){
      const scout=own(g,'scout',active[i])
      const partner=[5,4,3,2,1,0][active[i]]
      const target=ring.length===6 && partner!==lost ? partner : active[(i+1)%active.length]
      const expected=g.starts[target]
      assert.deepEqual(scout.order,{kind:'move',...expected})
    }
  }
})

test('Josh workers construct buildings at 125% rate, without a faster repair rate or free repairs',()=>{
  for(const type of ['house','barracks','range','stable','workshop','tower','mill','mine','market','monastery']){
    const g=game('josh')
    if(['workshop','market','monastery'].includes(type))ageUp(g)
    const w=own(g,'worker')
    Object.assign(w,{x:TYPES[type].radius>1?17.5:18.5,y:13.5})
    issue(g,{kind:'build',type,ids:[w.id],x:19.5,y:13.5})
    const b=own(g,type)
    const duration=TYPES[type].time*4/5
    assert.equal(statsFor(b).time,duration)
    advance(g,4)
    assert.equal(b.progress,5/TYPES[type].time)
    const lost=type==='house'?0:7
    b.hp-=lost
    advance(g,duration-5)
    assert.ok(b.progress<1)
    tick(g)
    assert.equal(b.progress,1)
    assert.equal(b.hp,b.maxHp-lost)
    if(lost){
      issue(g,{kind:'target',ids:[w.id],target:b.id})
      advance(g,4)
      assert.equal(b.hp,b.maxHp-3)
    }
  }
})

test('Tony bites three times harder than other scouts, fighting dogs move faster with less HP, and the stone monster launches crags',()=>{
  const g=game('josh')
  const tony=own(g,'scout')
  assert.equal(statsFor(tony).sight,14)
  const foe=strike(g,tony)
  assert.equal(foe.maxHp-foe.hp,6)
  const dogs=recruit(g,'rider')
  assert.equal(dogs.hp,TYPES.rider.hp-15)
  assert.ok(Math.abs(statsFor(dogs).speed-TYPES.rider.speed*1.15)<.0001)
  const siegeGame=game('josh')
  const stone=recruit(siegeGame,'siege')
  assert.equal(stone.maxHp,TYPES.siege.hp+20)
  const target=strike(siegeGame,stone,6)
  assert.equal(target.maxHp-target.hp,TYPES.siege.damage)
  assert.ok(siegeGame.fx.some(f=>f.type==='crag'&&f.radius===2.1))
})

test('Coconut Charge requires vision and affects only living units of its own seat within six tiles',()=>{
  const g=game('josh','josh')
  const tony=own(g,'scout')
  const rival=own(g,'scout',1)
  const keep=own(g,'keep')
  const [close,edge,outside]=g.entities.filter(e=>e.p===0&&e.type==='worker')
  assert.ok(command(g,0,{kind:'power',x:65,y:65}))
  assert.equal(g.players[0].cooldown,0)
  tony.hp=14
  keep.hp-=50
  close.hp=40
  Object.assign(edge,{x:tony.x+6,y:tony.y,hp:10})
  Object.assign(outside,{x:tony.x+6.1,y:tony.y,hp:10})
  Object.assign(rival,{x:tony.x,y:tony.y-1,hp:12})
  issue(g,{kind:'power',x:tony.x,y:tony.y})
  assert.equal(tony.hp,44)
  assert.equal(close.hp,close.maxHp)
  assert.equal(edge.hp,40)
  for(const u of [tony,close,edge])assert.equal(u.hasteUntil,80)
  assert.equal(outside.hp,10)
  assert.equal(rival.hp,12)
  assert.equal(keep.hp,keep.maxHp-50)
  for(const u of [outside,rival,keep])assert.ok(!u.hasteUntil)
  assert.equal(g.players[0].cooldown,500)
  assert.ok(g.fx.some(f=>f.type==='josh'&&f.radius===6))
})

test('Coconut Charge adds 35% speed for exactly 80 movement steps, then expires',()=>{
  const g=game('josh')
  const tony=own(g,'scout'), x=tony.x
  issue(g,{kind:'power',x,y:tony.y})
  issue(g,{kind:'move',ids:[tony.id],x:77,y:tony.y})
  advance(g,80)
  assert.ok(Math.abs(tony.x-x-TYPES.scout.speed*8*1.35)<.001)
  const last=tony.x
  advance(g,10)
  assert.ok(Math.abs(tony.x-last-TYPES.scout.speed)<.001)
})

test('Josh bot centers Coconut Charge on its own wounded group while enemies are close',()=>{
  const g=game('josh','josh')
  g.players[0].bot=true
  g.tick=460
  const workers=g.entities.filter(e=>e.type==='worker'&&e.p===0)
  const allies=g.entities.filter(e=>e.p===0&&TYPES[e.type].kind==='unit').map(e=>[e.x,e.y])
  for(const w of workers)w.hp=10
  const enemy=own(g,'scout',1)
  Object.assign(enemy,{x:21.5,y:19.5,hp:35,stun:30})
  tick(g)
  const fx=g.fx.find(f=>f.type==='josh')
  assert.ok(fx&&allies.some(([x,y])=>x===fx.x&&y===fx.y))
  assert.ok(workers.some(w=>w.hp===40&&w.hasteUntil===540))
  assert.equal(enemy.hp,35)
  assert.ok(!enemy.hasteUntil)
})

test('Husky mills supply housing on completion and each Age physically extends Town Center fire',()=>{
  const g=game('husky','husky')
  const [p,rival]=g.players
  const start=p.cap
  issue(g,{kind:'build',type:'mill',ids:[own(g,'worker').id],x:19.5,y:13.5})
  assert.equal(p.cap,start)
  advance(g,150)
  assert.equal(own(g,'mill').progress,1)
  assert.equal(p.cap,start+8)
  assert.equal(rival.cap,start)
  own(g,'mill').hp=0
  tick(g)
  assert.equal(p.cap,start)
  const keep=own(g,'keep'), enemy=own(g,'scout',1)
  const takesFire=distance=>{
    Object.assign(enemy,{x:keep.x+distance,y:keep.y,stun:100})
    const before=enemy.hp
    advance(g,TYPES.keep.delay)
    enemy.x=60
    advance(g,TYPES.keep.delay)
    return before-enemy.hp
  }
  assert.equal(takesFire(7.5),0)
  ageUp(g)
  assert.equal(takesFire(7.5),TYPES.keep.damage)
  assert.equal(takesFire(8.5),0)
  issue(g,{kind:'train',id:keep.id,type:'age3'})
  advance(g,TYPES.age3.time)
  assert.equal(takesFire(8.5),TYPES.keep.damage)
  assert.equal(statsFor(own(g,'keep',1)).range,TYPES.keep.range)
})

test('Burd discounts both gathering buildings and Salmon discounts only mills',()=>{
  for(const [faction,prices] of [['burd',[40,40]],['salmon',[35,50]],['josh',[50,50]]]){
    const g=game(faction)
    const p=g.players[0]
    for(const [i,type] of ['mill','mine'].entries()){
      const before=p.food
      issue(g,{kind:'build',type,ids:[own(g,'worker').id],x:18.5+2*i,y:13.5})
      assert.equal(before-p.food,prices[i],faction+' '+type)
    }
  }
})

test('Mooch production speeds up at three and six nearby buildings and slows again after losses',()=>{
  const g=game('mooch','mooch')
  const p=g.players[0],tc=own(g,'keep')
  function house(x,y){
    issue(g,{kind:'build',type:'house',ids:[own(g,'worker').id],x,y})
    advance(g,160)
    const b=g.entities.findLast(e=>e.p===0&&e.type==='house')
    assert.equal(b.progress,1)
    return b
  }
  const measure=bonus=>{
    assert.equal(p.productionBonus,bonus)
    assert.equal(g.players[1].productionBonus,0)
    const pop=p.pop
    issue(g,{kind:'train',id:tc.id,type:'worker'})
    const duration=Math.ceil(TYPES.worker.time*100/(100+bonus))
    advance(g,duration-1)
    assert.equal(p.pop,pop)
    tick(g)
    assert.equal(p.pop,pop+1)
  }
  house(18.5,13.5)
  house(20.5,13.5)
  const distant=house(4.5,23.5)
  assert.ok(Math.hypot(distant.x-tc.x,distant.y-tc.y)>12)
  measure(0)
  const third=house(22.5,13.5)
  measure(10)
  house(9.5,21.5)
  house(6.5,21.5)
  house(15.5,21.5)
  measure(20)
  third.hp=0
  advance(g,10)
  measure(10)
})

test('Mooch camels hit opposing cavalry 50% harder while retaining their normal hit against scouts',()=>{
  for(const type of ['scout','rider']){
    const g=game('mooch')
    const camel=recruit(g,'rider')
    const enemy=own(g,'scout',1)
    Object.assign(enemy,{type,x:44.5,y:40.5,stun:100})
    Object.assign(camel,{x:43.5,y:40.5,stun:3})
    advance(g,3)
    issue(g,{kind:'target',ids:[camel.id],target:enemy.id})
    tick(g)
    assert.equal(enemy.maxHp-enemy.hp,TYPES.rider.damage*(type==='rider'?1.5:1))
  }
})

test('Josh and Davis archers reach farther, but only Josh gains watchtower range',()=>{
  for(const faction of ['josh','burd','davis']){
    const g=game(faction)
    const ranger=recruit(g,'archer')
    const foe=strike(g,ranger,6.5)
    assert.equal(foe.maxHp-foe.hp,faction==='burd'?0:TYPES.archer.damage)
    issue(g,{kind:'build',type:'tower',ids:[own(g,'worker').id],x:10.5,y:21.5})
    advance(g,180)
    const tower=own(g,'tower')
    assert.equal(tower.progress,1)
    const enemy=own(g,'worker',1)
    Object.assign(enemy,{x:tower.x,y:tower.y+8.5,stun:100})
    advance(g,5)
    assert.equal(enemy.maxHp-enemy.hp,faction==='josh'?TYPES.tower.damage:0)
  }
})

test('Heron workshop siege upgrades in place to a Bagel Bombard with building damage and splash',()=>{
  const g=game('mooks')
  const cannon=recruit(g,'siege')
  assert.equal(statsFor(cannon).range,TYPES.siege.range)
  issue(g,{kind:'train',id:own(g,'keep').id,type:'age3'})
  advance(g,TYPES.age3.time)
  const stats=statsFor(cannon)
  assert.ok(stats.range>TYPES.siege.range)
  const fort=own(g,'keep',1)
  const bystander=own(g,'scout',1)
  Object.assign(bystander,{x:fort.x+2,y:fort.y,stun:100})
  strike(g,cannon,10,true)
  assert.equal(fort.maxHp-fort.hp,Math.round(stats.damage*7))
  assert.equal(bystander.maxHp-bystander.hp,Math.round(stats.damage*.75))
  assert.ok(g.fx.some(f=>f.type==='bagel'&&f.radius===2.1))
})
