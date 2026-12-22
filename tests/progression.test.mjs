import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, TYPES, canBuild, statsFor, applyTuning, cost } from '../public/game/sim.js'
import { PATHS, RESEARCH } from '../public/game/paths.js'
import { ageFor, researchError } from '../public/game/progression.js'

function setup(factions=['josh','josh']){
  const g=createGame({seed:42,players:factions.map(faction=>({name:faction,faction}))})
  const p=g.players[0]
  const own=(type,pid=0)=>g.entities.filter(e=>e.p===pid&&e.type===type)
  const step=n=>{for(let i=0;i<n;i++)tick(g)}
  const issue=(cmd,pid=0)=>assert.equal(command(g,pid,cmd),undefined,JSON.stringify(cmd))
  const train=(building,type,branch)=>issue({kind:'train',id:building.id,type,branch},building.p)
  const tc=own('keep')[0]
  for(const seat of g.players){
    issue({kind:'stop',ids:own('worker',seat.id).map(w=>w.id)},seat.id)
    Object.assign(seat,{food:10000,gold:10000})
  }
  const advance=(branch=0)=>{
    const id=['','age','age3'][p.age]
    train(tc,id,branch)
    step(TYPES[id].time)
    assert.equal(p.age,ageFor[id])
  }
  const build=(type,n)=>{
    const sites=[[19,13],[10,21],[9,9],[17,22],[23,16],[20,19]]
    const [x,y]=sites[n]
    const builder=own('worker')[n%5]
    const id=g.next
    issue({kind:'build',type,x,y,ids:[builder.id]})
    const b=g.ids[id]
    for(let i=0;i<310&&b.progress<1;i++)tick(g)
    assert.equal(b.progress,1,type)
    return b
  }
  return {g,p,own,tc,step,issue,train,advance,build}
}

test('every clan chooses and stacks one of two paths in both advances',()=>{
  // Exercise every clan in two games within the six-seat limit.
  const clans=Object.keys(PATHS)
  for(const branch of [0,1])for(const seats of [clans.slice(0,4),clans.slice(4)]){
    const {g,own,step,train}=setup(seats)
    for(const [type,age] of Object.entries(ageFor)){
      for(const p of g.players){
        const tc=own('keep',p.id)[0]
        train(tc,type,branch)
        assert.equal(tc.queue[0].branch,branch)
        assert.equal(p.paths[age],undefined)
        assert.equal(p.reserved,0)
      }
      step(TYPES[type].time)
      for(const p of g.players){
        assert.equal(p.age,age)
        const expected={}
        for(let a=2;a<=age;a++){
          assert.equal(p.paths[a],branch)
          const [selected,locked]=[branch,1-branch].map(i=>PATHS[p.faction][a][i].unlock)
          const {effect,value}=PATHS[p.faction][a][branch]
          assert.equal(researchError(g,p,selected),undefined,selected)
          assert.match(researchError(g,p,locked),/matching clan and age path/,locked)
          assert.ok(TYPES[RESEARCH[selected].building].trains.includes(selected))
          expected[effect]=(expected[effect]||0)+value
        }
        assert.deepEqual(p.bonuses,expected)
        for(const e of g.entities.filter(e=>e.p===p.id)){
          assert.equal(e.age,age)
          assert.equal(e.bonuses,p.bonuses)
        }
      }
    }
  }
})

test('an age path opens a paid project at its host and blocks the other path and rival clans',()=>{
  const {g,p,tc,step,train,issue,build,advance}=setup()
  const mine=build('mine',0),range=build('range',1)
  const [selected,locked]=PATHS.josh[2].map(route=>route.unlock)
  const foreign=PATHS.salmon[2][0].unlock
  const request=(b,type)=>command(g,0,{kind:'train',id:b.id,type})
  assert.match(request(mine,selected),/Age II/)
  advance(0)
  const before=[p.food,p.gold,statsFor(tc).damage]
  assert.match(request(range,locked),/matching clan and age path/)
  assert.match(request(range,foreign),/matching clan and age path/)
  assert.ok(request(range,selected))
  assert.equal(range.queue.length,0)
  const spec=RESEARCH[selected]
  train(mine,selected)
  assert.deepEqual([p.food,p.gold],[before[0]-spec.food,before[1]-spec.gold])
  issue({kind:'cancel',id:mine.id})
  assert.deepEqual([p.food,p.gold,statsFor(tc).damage],before)
  train(mine,selected)
  step(spec.time-1)
  assert.equal(p.research[selected],undefined)
  step(1)
  assert.deepEqual(p.research,{[selected]:true})
  assert.equal(p.bonuses[spec.effect],spec.value)
  assert.equal(statsFor(tc).damage,before[2]+spec.value)
  assert.match(request(mine,selected),/Already researched/)
  advance(1)
  assert.match(request(range,locked),/matching clan and age path/)
})

test('age orders validate the branch before charging, lock while advancing, and can be cancelled and changed',()=>{
  const {g,p,step,train,tc,issue,advance}=setup()
  const request=(type,branch)=>command(g,0,{kind:'train',id:tc.id,type,branch})
  for(const branch of [-1,2,1.5,NaN,null,'0',false,{effect:'speed',value:200}])assert.ok(request('age',branch))
  assert.ok(request('worker',1))
  assert.ok(request('age3',0))
  assert.ok(request('age4',0))
  assert.deepEqual([p.food,p.gold,tc.queue.length],[10000,10000,0])
  advance(1)
  const before=[p.food,p.gold,p.bonuses]
  train(tc,'age3',1)
  assert.ok(request('age3',0))
  step(TYPES.age3.time-1)
  assert.equal(p.age,2)
  assert.equal(p.paths[3],undefined)
  issue({kind:'cancel',id:tc.id})
  assert.deepEqual([p.food,p.gold,p.bonuses],before)
  advance(0)
  assert.equal(p.paths[3],0)
  assert.ok(request('age3',1))
  assert.ok(request('age4',1))
  assert.equal(statsFor(tc).damage,TYPES.keep.damage+6)
  assert.equal(statsFor(g.players[1],'keep').damage,TYPES.keep.damage)
  assert.equal(p.reserved,0)
})

test('research is unique per player across duplicate buildings and can be retried after destruction',()=>{
  const {g,p,tc,own,issue,step,train,build,advance}=setup()
  const request=(b,type)=>command(g,0,{kind:'train',id:b.id,type})
  assert.ok(!canBuild(g,0,'blacksmith',19,13))
  const a=build('barracks',0),b=build('barracks',1)
  assert.ok(request(a,'veteranSpear'))
  assert.ok(request(tc,'veteranSpear'))
  assert.ok(researchError(g,p,'constructor'))
  advance()
  assert.ok(canBuild(g,0,'blacksmith',9,9))
  const smith=build('blacksmith',2)
  train(a,'spear')
  step(TYPES.spear.time)
  const [existing]=own('spear')
  const base=statsFor(existing).damage
  const before=[p.food,p.gold,p.pop,p.reserved]
  train(a,'veteranSpear')
  assert.equal(p.food,before[0]-RESEARCH.veteranSpear.food)
  assert.ok(request(b,'veteranSpear'))
  assert.ok(request(smith,'veteranSpear'))
  issue({kind:'cancel',id:a.id})
  assert.deepEqual([p.food,p.gold,p.pop,p.reserved],before)
  train(a,'veteranSpear')
  step(1)
  a.hp=0
  step(1)
  train(b,'veteranSpear')
  step(TYPES.veteranSpear.time-1)
  assert.equal(statsFor(existing).damage,base)
  step(1)
  assert.equal(statsFor(existing).damage,base+1)
  assert.ok(request(b,'veteranSpear'))
  assert.ok(request(b,'eliteSpear'))
  assert.equal(p.reserved,0)
  advance()
  assert.ok(request(smith,'tempered'))
  assert.ok(request(b,'eliteSpear'))
  train(smith,'forged')
  train(b,'spear')
  step(Math.max(TYPES.forged.time,TYPES.spear.time))
  const [first,newer]=own('spear')
  assert.equal(first.id,existing.id)
  assert.equal(statsFor(first).damage,9+1+1)
  assert.equal(statsFor(first),statsFor(newer))
  assert.equal(statsFor(p,'spear'),statsFor(first))
  assert.equal(statsFor(g.players[1],'spear').damage,TYPES.spear.damage)
  applyTuning(g,{'spear.damage':200})
  assert.equal(statsFor(first).damage,11*2)
  applyTuning(g,{})
  assert.equal(statsFor(first).damage,11)
})

test('Age III market research stacks with gold from a clan path and leaves other seats unchanged',()=>{
  const {p,g,step,train,advance,build}=setup()
  advance(0)
  const market=build('market',0)
  const request=type=>command(g,0,{kind:'train',id:market.id,type})
  assert.match(request('charter'),/Age III/)
  advance(0)
  assert.equal(TYPES.university,undefined)
  assert.equal(p.bonuses.gold,14)
  train(market,'charter')
  step(TYPES.charter.time-1)
  assert.equal(p.bonuses.gold,14)
  step(1)
  assert.equal(p.bonuses.gold,26)
  assert.match(request('charter'),/Already researched/)
  const {gold}=p
  step(100)
  assert.equal(p.gold-gold,26)
  assert.equal(g.players[1].gold,10000)
})

test('melee and ranged protection subtract the right damage from an actual hit',()=>{
  const {g,p,own,build,advance,train,step,issue}=setup()
  advance(0)
  const smith=build('blacksmith',0)
  train(smith,'rings')
  step(TYPES.rings.time)
  const victim=own('scout')[0],attacker=own('scout',1)[0]
  function hit(type){
    Object.assign(victim,{x:40.5,y:40.5,stun:50,hp:victim.maxHp})
    Object.assign(attacker,{x:39.5,y:40.5,type,delay:0,stun:3})
    step(3)
    issue({kind:'target',ids:[attacker.id],target:victim.id},1)
    step(1)
    const damage=victim.maxHp-victim.hp
    Object.assign(attacker,{x:60.5,y:61.5,order:null,foe:0})
    return damage
  }
  assert.equal(hit('spear'),TYPES.spear.damage-1)
  assert.equal(hit('archer'),TYPES.archer.damage)
  train(smith,'padding')
  step(TYPES.padding.time)
  assert.equal(hit('archer'),TYPES.archer.damage-1)
  assert.deepEqual(p.research,{rings:true,padding:true})
})

test('specialists train only at paid sites in the right age, refund and keep their role research',()=>{
  const {g,p,own,build,advance,step,issue,train}=setup(['mooks','burd'])
  const request=(b,type)=>command(g,0,{kind:'train',id:b.id,type})
  const barracks=build('barracks',0),range=build('range',1),school=build('school',2)
  assert.match(request(barracks,'guard'),/Age II/)
  assert.match(request(range,'crossbow'),/Age III/)
  advance(1)
  const workshop=build('workshop',3)
  assert.match(request(range,'crossbow'),/Age III/)
  for(const type of ['guard','crossbow','ram'])assert.ok(request(school,type))
  assert.ok(request(workshop,'guard'))
  const funds=()=>[p.food,p.gold,p.reserved]
  const before=funds()
  train(barracks,'guard')
  train(workshop,'ram')
  assert.deepEqual(funds(),[before[0]-185,before[1]-90,before[2]+2])
  issue({kind:'cancel',id:barracks.id})
  issue({kind:'cancel',id:workshop.id})
  assert.deepEqual(funds(),before)
  const variant=id=>g.entities.find(e=>e.variant===id)
  train(barracks,'guard')
  train(workshop,'ram')
  step(TYPES.guard.time-1)
  assert.equal(variant('guard'),undefined)
  step(1)
  const guard=variant('guard')
  assert.deepEqual([guard.type,guard.hp,statsFor(guard).damage],['spear',120,10])
  assert.equal(variant('ram'),undefined)
  step(TYPES.ram.time-TYPES.guard.time)
  const ram=variant('ram')
  assert.deepEqual([ram.type,ram.hp,statsFor(ram).damage],['siege',410,90])
  train(barracks,'veteranSpear')
  train(range,'veteranArcher')
  step(TYPES.veteranArcher.time)
  assert.equal(statsFor(guard).damage,11)
  advance(1)
  const fundsIII=funds()
  train(range,'crossbow')
  assert.deepEqual(funds(),[fundsIII[0]-60,fundsIII[1]-40,1])
  step(TYPES.crossbow.time)
  const bow=variant('crossbow')
  assert.deepEqual([bow.type,bow.hp,statsFor(bow).damage],['archer',80,11+1])
  assert.equal(own('archer').length,1)
  assert.equal(statsFor(guard).damage,12+1)
  assert.deepEqual([guard.hp,guard.maxHp],[155,155])
  assert.equal(statsFor(ram).range,1)
  train(workshop,'torsion')
  step(TYPES.torsion.time)
  assert.equal(statsFor(ram).damage,90+4)
  assert.equal(p.reserved,0)
  assert.deepEqual(cost({faction:'salmon'},'guard'),{food:64,gold:21})
  const previous=funds()
  train(barracks,'guard')
  applyTuning(g,{'spear.hp':200,'spear.time':200,'spear.cost':50})
  assert.equal(barracks.queue[0].left,2*TYPES.guard.time)
  assert.equal(guard.hp,310)
  assert.equal(cost(p,'guard').food,38)
  issue({kind:'cancel',id:barracks.id})
  assert.deepEqual(funds(),previous)
})

test('guards resist both kinds of hit, crossbows pierce heavy targets and rams shrug off arrows',()=>{
  const {own,step,issue}=setup(['mooks','josh'])
  const a=own('scout')[0],b=own('scout',1)[0]
  function strike(from,to,age=2,bonuses){
    for(const [e,type] of [[a,from],[b,to]]){
      const t=TYPES[type]
      Object.assign(e,{type:t.base||type,variant:t.base?type:undefined,age,order:null,foe:0,
        delay:0,hp:t.hp,maxHp:t.hp,stun:e===a?3:10,x:39.5+e.p,y:40.5,bonuses:e===b?bonuses:undefined})
    }
    step(3)
    issue({kind:'target',target:b.id,ids:[a.id]})
    step(1)
    return b.maxHp-b.hp
  }
  assert.equal(strike('guard','rider'),10)
  assert.equal(strike('archer','guard'),5-3)
  assert.equal(strike('spear','guard'),8-3)
  assert.equal(strike('spear','guard',2,{armor:2}),8-3-2)
  assert.equal(strike('archer','ram'),1)
  assert.equal(strike('archer','rider'),5-2)
  assert.equal(strike('spear','ram'),8)
  assert.equal(strike('crossbow','spear',3),11)
  assert.equal(strike('crossbow','rider',3),11-3)
  assert.equal(strike('crossbow','guard',3),11+13-4)
  assert.equal(strike('crossbow','guard',3,{plates:2}),11+13-4-2)
})

test('a ram hits buildings in melee without splash and ignores enemy troops across order types',()=>{
  const {g,own,advance,build,step,train,issue}=setup()
  advance(0)
  const workshop=build('workshop',0)
  train(workshop,'ram')
  step(TYPES.ram.time)
  const ram=own('siege')[0],tc=own('keep',1)[0],scout=own('scout',1)[0]
  Object.assign(ram,{x:tc.x-5,y:tc.y,stun:3})
  Object.assign(scout,{x:tc.x-2,y:tc.y,stun:150})
  tc.stun=150
  step(3)
  for(const append of [false,true])assert.ok(command(g,0,{kind:'target',ids:[ram.id],target:scout.id,append}))
  assert.equal(ram.order,null)
  assert.equal(ram.pending.length,0)
  issue({kind:'target',ids:[ram.id],target:tc.id})
  step(1)
  assert.equal(tc.hp,tc.maxHp)
  for(let i=0;i<50&&tc.hp===tc.maxHp;i++)step(1)
  assert.equal(tc.maxHp-tc.hp,90)
  assert.equal(ram.delay,26)
  assert.equal(scout.hp,scout.maxHp)
  assert.equal(g.fx.find(f=>f.sourceId===ram.id).type,'hit')
  issue({kind:'hold',ids:[ram.id]})
  step(26)
  assert.equal(tc.maxHp-tc.hp,180)
  assert.equal(scout.hp,scout.maxHp)
})
