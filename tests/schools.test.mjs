import { test } from 'node:test'
import assert from 'node:assert/strict'
import { canBuild, command, createGame, schoolTime, statsFor, tick, TYPES } from '../public/game/sim.js'

// Open sites on seed 42. Workers travel, build and train on the normal clock.
const sites=[[19.5,13.5],[10.5,21.5],[9.5,9.5],[17.5,22.5],[23.5,16.5],[3.5,16.5]]
function setup(faction='mooks'){
  const players=[faction,'mooks'].map((faction,i)=>({name:'P'+i,faction}))
  const g=createGame({seed:42,map:'valley',players})
  const p=g.players[0]
  const own=type=>g.entities.filter(e=>e.type===type&&e.p===0)
  const [tc]=own('keep'), workers=own('worker')
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  issue({kind:'stop',ids:workers.map(w=>w.id)})
  Object.assign(p,{food:5000,gold:5000})
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const foundation=(type,index)=>{
    const [x,y]=sites[index]
    return {kind:'build',type,ids:[workers[index%workers.length].id],x,y}
  }
  const build=(type,index=0)=>{
    const id=g.next
    issue(foundation(type,index))
    return g.ids[id]
  }
  const finish=(...buildings)=>{
    for(let i=0;i<250&&buildings.some(b=>b.progress<1);i++)tick(g)
    for(const b of buildings)assert.equal(b.progress,1,b.type+' did not finish')
  }
  const train=(b,type)=>issue({kind:'train',id:b.id,type})
  const ageUp=()=>{
    const age=p.age+1,type=age===2?'age':'age'+age
    train(tc,type)
    advance(TYPES[type].time)
    assert.equal(p.age,age)
  }
  return {g,p,tc,own,issue,advance,foundation,build,finish,train,ageUp}
}

test('each specialized building accepts its own unit and duplicate buildings train simultaneously',()=>{
  const lines={barracks:'spear',range:'archer',stable:'rider',workshop:'siege'}
  for(const [building,unit] of Object.entries(lines)){
    const {g,p,build,finish,own,train,advance,ageUp,foundation}=setup('husky')
    if(building==='workshop'){
      assert.match(command(g,0,foundation(building,0)),/Age II/)
      ageUp()
    }
    const first=build(building),second=build(building,1)
    finish(first,second)
    const pop=p.pop
    for(const other of Object.values(lines))if(unit!==other){
      assert.match(command(g,0,{kind:'train',id:first.id,type:other}),/Cannot train/)
    }
    train(first,unit)
    train(second,unit)
    assert.equal(p.reserved,2)
    advance(TYPES[unit].time-1)
    assert.equal(own(unit).length,0)
    tick(g)
    assert.equal(own(unit).length,2)
    assert.deepEqual([p.pop,p.reserved],[pop+2,0])
    train(first,unit)
    train(second,unit)
    first.hp=0
    advance(TYPES[unit].time)
    assert.equal(own(unit).length,3)
    assert.deepEqual([p.pop,p.reserved],[pop+3,0])
  }
})

test('only Heron can place schools, and foundations count toward the 2 / 3 / 4 limits',()=>{
  for(const clan of ['burd','mooch','salmon','husky','josh','davis']){
    const {g,foundation}=setup(clan)
    assert.equal(canBuild(g,0,'school',...sites[0]),false)
    assert.match(command(g,0,foundation('school',0)),/Only Heron/)
  }
  const {g,p,build,ageUp,foundation,own}=setup()
  const first=build('school')
  assert.match(command(g,0,{kind:'train',id:first.id,type:'archer'}),/construction/)
  for(let age=1;age<=3;age++){
    if(age>1)ageUp()
    assert.ok(canBuild(g,0,'school',...sites[age]))
    build('school',age)
    const before=[p.food,p.gold,g.next]
    assert.equal(own('school').length,age+1)
    assert.equal(canBuild(g,0,'school',...sites[age+1]),false)
    assert.match(command(g,0,{...foundation('school',age+1),append:true}),/limit/)
    assert.deepEqual([p.food,p.gold,g.next],before)
  }
  first.hp=0
  tick(g)
  assert.equal(g.ids[first.id],undefined)
  assert.ok(canBuild(g,0,'school',...sites[5]))
  build('school',5)
  assert.equal(own('school').length,4)
  assert.ok(command(g,0,{kind:'train',id:own('keep')[0].id,type:'age4'}))
})

test('Heron schools train for free on repeat, pause in place, reset on switch and obey rallies',()=>{
  const {g,p,build,finish,own,issue,advance,train}=setup()
  const school=build('school')
  finish(school)
  assert.equal(school.autoLeft,450)
  assert.equal(school.autoType,'spear')
  const rally={x:25.5,y:15.5}
  issue({kind:'rally',id:school.id,...rally})
  const active=()=>[school.autoType,school.autoLeft,school.paused]
  advance(40)
  train(school,'spear')
  advance(460)
  assert.deepEqual(active(),['spear',410,true])
  assert.equal(own('spear').length,0)
  train(school,'spear')
  advance(409)
  assert.equal(own('spear').length,0)
  tick(g)
  assert.deepEqual(own('spear')[0].order,{kind:'move',...rally})
  assert.deepEqual(active(),['spear',450,false])
  advance(42)
  train(school,'archer')
  assert.deepEqual(active(),['archer',500,false])
  assert.match(command(g,0,{kind:'cancel',id:school.id}),/Nothing/)
  assert.ok(command(g,1,{kind:'train',id:school.id,type:'spear'}))
  assert.ok(command(g,0,{kind:'train',id:school.id,type:'worker'}))
  assert.deepEqual(active(),['archer',500,false])
  Object.assign(p,{food:0,gold:0})
  advance(2*schoolTime('archer')-1)
  assert.equal(own('archer').length,1)
  tick(g)
  assert.equal(own('archer').length,2)
  // Heron's ovens continue paying 1.5 food per second through training.
  assert.deepEqual([p.food,p.gold,p.pop,p.reserved],[150,0,9,0])
  assert.deepEqual(school.queue,[])
})

test('school riders unlock at Age II and the Bagel Bombard requires Age III',()=>{
  const {g,p,build,finish,train,ageUp,advance,own}=setup()
  const school=build('school')
  finish(school)
  const request=type=>command(g,0,{kind:'train',id:school.id,type})
  assert.match(request('rider'),/Age II/)
  assert.match(request('siege'),/Age III/)
  ageUp()
  train(school,'rider')
  assert.equal(school.autoLeft,650)
  assert.match(request('siege'),/Age III/)
  assert.equal(school.autoType,'rider')
  advance(650)
  assert.equal(own('rider').length,1)
  ageUp()
  train(school,'siege')
  assert.equal(school.autoLeft,950)
  // The first age path selected above is the Drill Academy (+16%).
  assert.equal(p.productionBonus,16)
  advance(Math.ceil(950*100/116)-1)
  assert.equal(own('siege').length,0)
  tick(g)
  const [cannon]=own('siege')
  assert.equal(cannon.age,3)
  assert.ok(statsFor(cannon).range>TYPES.siege.range)
  assert.ok(statsFor(cannon).damage>statsFor({...p,faction:'burd'},'siege').damage)
  assert.ok(statsFor(cannon).delay>TYPES.siege.delay)
  assert.equal(p.reserved,0)
})

test('schools respect paid reservations, compete for the last slot and stop on destruction',()=>{
  const {g,p,tc,build,finish,train,advance,own,issue}=setup()
  const a=build('school'),b=build('school',1)
  finish(a,b)
  // Stage both schools one tick from completion. Reserve all eight spaces
  // with paid jobs, six at the Town Center and two at a barracks.
  const barracks=build('barracks',2)
  finish(barracks)
  for(let i=0;i<6;i++)train(tc,'worker')
  for(let i=0;i<2;i++)train(barracks,'spear')
  assert.equal(p.pop+p.reserved,p.cap)
  a.autoLeft=b.autoLeft=1
  advance(10)
  assert.deepEqual([a.autoLeft,b.autoLeft,p.reserved],[1,1,8])
  issue({kind:'cancel',id:tc.id})
  tick(g)
  assert.deepEqual([own('spear').length,a.autoLeft,b.autoLeft,p.reserved],[1,450,1,7])
  b.hp=0
  issue({kind:'cancel',id:tc.id})
  tick(g)
  assert.equal(g.ids[b.id],undefined)
  assert.equal(own('spear').length,1)
  assert.equal(p.reserved,6)
  advance(449)
  assert.equal(own('spear').length,4)
  assert.deepEqual([p.pop,p.reserved],[p.cap,0])
  advance(500)
  assert.equal(own('spear').length,4)
})
