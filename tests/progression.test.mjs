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
    Object.assign(seat,{food:10000,wood:10000,gold:10000})
  }
  const advance=(branch=0)=>{
    const id=['','age','age3','age4'][p.age]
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

test('every clan chooses and stacks one of two paths in each of three advances',()=>{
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
  const before=[p.food,p.wood,p.gold,statsFor(tc).damage]
  assert.match(request(range,locked),/matching clan and age path/)
  assert.match(request(range,foreign),/matching clan and age path/)
  assert.ok(request(range,selected))
  assert.equal(range.queue.length,0)
  const spec=RESEARCH[selected]
  train(mine,selected)
  assert.deepEqual([p.food,p.wood,p.gold],[before[0]-spec.food,before[1]-spec.wood,before[2]-spec.gold])
  issue({kind:'cancel',id:mine.id})
  assert.deepEqual([p.food,p.wood,p.gold,statsFor(tc).damage],before)
  train(mine,selected)
  step(spec.time-1)
  assert.equal(p.research[selected],undefined)
  step(1)
  assert.deepEqual(p.research,{[selected]:true})
  assert.equal(p.bonuses[spec.effect],spec.value)
  assert.equal(statsFor(tc).damage,before[3]+spec.value)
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
  advance(0)
  const before=[p.food,p.gold,p.bonuses]
  train(tc,'age4',1)
  assert.ok(request('age4',0))
  step(TYPES.age4.time-1)
  assert.equal(p.age,3)
  assert.equal(p.paths[4],undefined)
  issue({kind:'cancel',id:tc.id})
  assert.deepEqual([p.food,p.gold,p.bonuses],before)
  advance(0)
  assert.equal(p.paths[4],0)
  assert.ok(request('age4',1))
  assert.equal(statsFor(tc).damage,TYPES.keep.damage+16)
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
  assert.equal(statsFor(existing).damage,base+2)
  assert.ok(request(b,'veteranSpear'))
  assert.ok(request(b,'eliteSpear'))
  assert.equal(p.reserved,0)
  advance()
  assert.ok(request(smith,'tempered'))
  train(b,'eliteSpear')
  train(smith,'forged')
  step(TYPES.eliteSpear.time)
  train(smith,'tempered')
  train(b,'spear')
  step(TYPES.tempered.time)
  const [first,newer]=own('spear')
  assert.equal(first.id,existing.id)
  assert.equal(statsFor(first).damage,base*1.25+2+3+1+2)
  assert.equal(statsFor(first),statsFor(newer))
  assert.equal(statsFor(p,'spear'),statsFor(first))
  assert.equal(statsFor(g.players[1],'spear').damage,base)
  applyTuning(g,{'spear.damage':200})
  assert.equal(statsFor(first).damage,(base*1.25+8)*2)
  applyTuning(g,{})
  assert.equal(statsFor(first).damage,base*1.25+8)
})

test('Age IV University research stacks with paths and improves actual queue times',()=>{
  const {p,g,tc,step,train,advance,build}=setup()
  advance(0)
  advance(0)
  assert.ok(!canBuild(g,0,'university',19,13))
  advance(1)
  const university=build('university',0)
  const initial=statsFor(tc).damage
  assert.equal(p.productionBonus,30)
  train(university,'drilling')
  step(Math.ceil(TYPES.drilling.time/1.3))
  assert.equal(p.productionBonus,50)
  train(university,'ballistics')
  step(Math.ceil(TYPES.ballistics.time/1.5)-1)
  assert.equal(statsFor(tc).damage,initial)
  step(1)
  assert.equal(statsFor(tc).damage,initial+6)
  const stone=p.stone
  step(100)
  assert.equal(p.stone-stone,14)
  assert.equal(g.players[1].stone,0)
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
  const funds=()=>[p.food,p.wood,p.gold,p.reserved]
  const before=funds()
  train(barracks,'guard')
  train(workshop,'ram')
  assert.deepEqual(funds(),[before[0]-75,before[1]-140,before[2]-65,before[3]+2])
  issue({kind:'cancel',id:barracks.id})
  issue({kind:'cancel',id:workshop.id})
  assert.deepEqual(funds(),before)
  const variant=id=>g.entities.find(e=>e.variant===id)
  train(barracks,'guard')
  train(workshop,'ram')
  step(74)
  assert.equal(variant('guard'),undefined)
  step(1)
  const guard=variant('guard')
  assert.deepEqual([guard.type,guard.hp,statsFor(guard).damage],['spear',140,13])
  assert.equal(variant('ram'),undefined)
  step(35)
  const ram=variant('ram')
  assert.deepEqual([ram.type,ram.hp,statsFor(ram).damage],['siege',320,50])
  train(barracks,'veteranSpear')
  train(range,'veteranArcher')
  step(TYPES.veteranArcher.time)
  assert.equal(statsFor(guard).damage,15)
  advance(1)
  const fundsIII=funds()
  train(range,'crossbow')
  assert.deepEqual(funds(),[fundsIII[0]-60,fundsIII[1],fundsIII[2]-30,1])
  step(85)
  const bow=variant('crossbow')
  assert.deepEqual([bow.type,bow.hp,statsFor(bow).damage],['archer',70,12*1.25+2])
  assert.equal(own('archer').length,1)
  assert.equal(statsFor(guard).damage,13*1.25+2)
  assert.equal(statsFor(ram).range,1)
  train(workshop,'torsion')
  step(TYPES.torsion.time)
  assert.equal(statsFor(ram).damage,50*1.25+8)
  assert.equal(p.reserved,0)
  assert.deepEqual(cost({faction:'salmon'},'guard'),{food:64,wood:0,gold:30})
  const previous=funds()
  train(barracks,'guard')
  applyTuning(g,{'spear.hp':200,'spear.time':200,'spear.cost':50})
  assert.equal(barracks.queue[0].left,150)
  assert.equal(guard.hp,280)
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
  assert.equal(strike('guard','rider'),13)
  assert.equal(strike('archer','guard'),9-3)
  assert.equal(strike('spear','guard'),11-3)
  assert.equal(strike('spear','guard',2,{armor:2}),11-3-2)
  assert.equal(strike('archer','ram'),9-6)
  assert.equal(strike('spear','ram'),11)
  assert.equal(strike('crossbow','spear',3),15)
  assert.equal(strike('crossbow','rider',3),15+10)
  assert.equal(strike('crossbow','guard',3),15+10-3)
  assert.equal(strike('crossbow','guard',3,{plates:2}),15+10-3-2)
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
  assert.equal(tc.maxHp-tc.hp,50)
  assert.equal(ram.delay,20)
  assert.equal(scout.hp,scout.maxHp)
  assert.equal(g.fx.find(f=>f.sourceId===ram.id).type,'hit')
  issue({kind:'hold',ids:[ram.id]})
  step(20)
  assert.equal(tc.maxHp-tc.hp,100)
  assert.equal(scout.hp,scout.maxHp)
})
