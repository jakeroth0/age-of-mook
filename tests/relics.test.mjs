import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, TYPES, cost, vision } from '../public/game/sim.js'

const maps=['valley','river','isles','campus','pond','woods']
const at=e=>Math.floor(e.x)+80*Math.floor(e.y)
const relics=g=>g.entities.filter(e=>e.type==='relic')
const unit=(g,type,p=0)=>g.entities.find(e=>e.type===type&&e.p===p)
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const issue=(g,c,p=0)=>assert.equal(command(g,p,c),undefined)
const point=e=>({x:e.x,y:e.y})
function until(g,done,max=600) {
  for(let i=0;i<max&&!done();i++)tick(g)
  assert.ok(done(),'order failed to complete by tick '+g.tick)
}
function game(map='valley',clans=['husky','mooch'],seed=47){
  const g=createGame({map,seed,players:clans.map((faction,i)=>({name:'P'+i,faction,bot:false}))})
  for(const p of g.players){
    issue(g,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)},p.id)
    Object.assign(p,{gold:1000,food:1000})
  }
  return g
}
function train(g,pids=[0]){
  for(const type of ['age','monk']){
    // Keep the race simultaneous. Mooch's Scholars Wing would finish the
    // second monk first and change the entity order on the contested can.
    for(const pid of pids){
      const branch=type==='age'&&g.players[pid].faction==='mooch'?1:undefined
      issue(g,{kind:'train',type,id:unit(g,'keep',pid).id,branch},pid)
    }
    advance(g,TYPES[type].time)
  }
  return unit(g,'monk',pids[0])
}
function countCans(g) {
  return relics(g).length+g.entities.filter(e=>e.carrying).length+g.players.reduce((n,p)=>n+p.relics,0)
}

test('all map sizes have five spread out, reachable cans without displacing existing IDs or terrain',()=>{
  for(const map of maps)for(let n=2;n<=6;n++)for(const seed of [1,2747,2147483646]){
    const g=game(map,Array(n).fill('husky'),seed)
    const cans=relics(g),label=map+' '+n+' seats '+seed
    assert.equal(cans.length,5,label)
    assert.equal(g.next,1+g.entities.length-cans.length-g.entities.filter(e=>e.type==='post').length)
    const walkable=new Set([at(unit(g,'scout'))])
    for(const i of walkable)for(const d of [1,-1,80,-80]){
      const j=i+d
      if(j>=0&&j<6400&&Math.abs(i%80-j%80)<=1&&!g.blocked[j])walkable.add(j)
    }
    for(const r of cans){
      assert.equal(r.p,-1)
      assert.equal(r.amount,1)
      assert.equal(r.hp,1)
      assert.equal(g.ids[r.id],r)
      assert.ok(walkable.has(at(r)),label)
      assert.equal(g.tiles[at(r)],'grass')
      assert.ok(g.starts.every(s=>Math.hypot(s.x-r.x,s.y-r.y)>=17),label)
      assert.ok(cans.every(e=>e===r||Math.hypot(e.x-r.x,e.y-r.y)>=11),label)
      assert.ok(g.entities.every(e=>e===r||Math.hypot(e.x-r.x,e.y-r.y)>=1.5),label)
    }
  }
})

test('Age II gates real Monk training at the Town Center, including normal costs, time and population',()=>{
  const g=game(),tc=unit(g,'keep')
  const trainMonk={kind:'train',type:'monk',id:tc.id}
  assert.equal(TYPES.keep.name,'Town Center')
  assert.equal(TYPES.worker.name,'Villager')
  assert.equal(TYPES.relic.kind,'resource')
  assert.ok(command(g,0,trainMonk))
  issue(g,{kind:'train',id:tc.id,type:'age'})
  assert.ok(command(g,0,trainMonk))
  advance(g,TYPES.age.time)
  const before=g.players[0].gold
  issue(g,trainMonk)
  assert.equal(g.players[0].gold,before-50)
  assert.equal(cost({faction:'salmon'},'monk').gold,43)
  advance(g,79)
  assert.equal(unit(g,'monk'),undefined)
  tick(g)
  assert.equal(unit(g,'monk').carrying,false)
  assert.equal(g.players[0].pop,7)
})

test('scouting reveals the can, only monks can collect, and a successful return generates one gold per second',()=>{
  for(const map of maps){
    const g=game(map),monk=train(g),r=relics(g)[0]
    const scout=unit(g,'scout'),villager=unit(g,'worker')
    const target={kind:'target',ids:[monk.id],target:r.id}
    assert.equal(vision(g,0)[at(r)],0)
    assert.ok(command(g,0,target))
    issue(g,{kind:'move',ids:[scout.id],...point(r)})
    until(g,()=>vision(g,0)[at(r)]===2)
    issue(g,{kind:'move',ids:[scout.id],x:9,y:8})
    until(g,()=>vision(g,0)[at(r)]===1)
    assert.ok(command(g,0,{...target,ids:[villager.id]}))
    assert.ok(command(g,0,{kind:'target',ids:[monk.id],target:unit(g,'food',-1).id}))
    issue(g,{...target,ids:[monk.id,villager.id]})
    assert.equal(villager.order,null)
    assert.equal(monk.order.kind,'collect')
    until(g,()=>monk.carrying)
    assert.equal(monk.relicId,r.id)
    assert.equal(monk.order.kind,'deposit')
    assert.equal(g.ids[r.id],undefined)
    assert.equal(relics(g).length,4)
    const p=g.players[0],gold=p.gold
    assert.equal(p.relics,0)
    until(g,()=>p.relics===1)
    assert.equal(monk.carrying,false)
    assert.equal(monk.relicId,null)
    assert.equal(p.gold,gold)
    advance(g,9)
    assert.equal(p.gold,gold)
    advance(g,21)
    assert.equal(p.gold,gold+3)
    assert.equal(countCans(g),5)
  }
})

test('finishing a diagonal return at a Town Center corner does not strand the can',()=>{
  const g=game('river'),monk=train(g),tc=unit(g,'keep'),[can]=relics(g)
  // A step of 0.3 tiles can reach this corner with a little distance left.
  Object.assign(monk,{x:tc.x+2.2098,y:tc.y+2.2098})
  Object.assign(can,point(monk))
  issue(g,{kind:'target',ids:[monk.id],target:can.id})
  tick(g)
  assert.equal(monk.carrying,true)
  tick(g)
  assert.equal(monk.order?.kind,'deposit')
  tick(g)
  assert.equal(monk.carrying,false)
  assert.equal(g.players[0].relics,1)
  assert.equal(countCans(g),5)
})

test('stop and movement keep the can, a second pickup is refused, and targeting home resumes delivery',()=>{
  const g=game(),monk=train(g),[a,b]=relics(g)
  Object.assign(monk,point(a))
  Object.assign(unit(g,'scout'),point(b))
  advance(g,3)
  issue(g,{kind:'target',ids:[monk.id],target:a.id})
  tick(g)
  issue(g,{kind:'stop',ids:[monk.id]})
  assert.equal(monk.order,null)
  assert.equal(monk.carrying,true)
  assert.ok(command(g,0,{kind:'target',ids:[monk.id],target:b.id}))
  issue(g,{kind:'move',ids:[monk.id],x:20,y:19})
  until(g,()=>!monk.order)
  assert.equal(monk.relicId,a.id)
  assert.equal(g.players[0].relics,0)
  issue(g,{kind:'target',ids:[monk.id],target:unit(g,'keep').id})
  until(g,()=>!monk.carrying)
  assert.equal(g.players[0].relics,1)
  assert.equal(countCans(g),5)
})

test('two seats racing to one can cannot duplicate it and a killed carrier drops the original for an opponent',()=>{
  const g=game(),a=train(g,[0,1]),b=unit(g,'monk',1),r=relics(g)[0]
  Object.assign(a,{x:r.x-.4,y:r.y})
  Object.assign(b,{x:r.x+.4,y:r.y})
  advance(g,3)
  issue(g,{kind:'target',ids:[a.id],target:r.id})
  issue(g,{kind:'target',ids:[b.id],target:r.id},1)
  tick(g)
  assert.ok(a.carrying&&!b.carrying)
  assert.equal(countCans(g),5)
  const drop=point(a)
  a.hp=60
  issue(g,{kind:'power',...drop},1)
  assert.equal(g.ids[a.id],undefined)
  assert.deepEqual(point(g.ids[r.id]),drop)
  assert.equal(countCans(g),5)
  issue(g,{kind:'target',ids:[b.id],target:r.id},1)
  until(g,()=>g.players[1].relics===1)
  assert.equal(g.players[0].relics,0)
  assert.equal(countCans(g),5)
})

test('monks remain unarmed when idle, holding, patrolling, attack-moving or directly targeting enemies',()=>{
  const g=game(),monk=train(g),foe=unit(g,'scout',1)
  Object.assign(monk,{x:40,y:40})
  Object.assign(foe,{x:41,y:40,stun:300})
  advance(g,12)
  assert.ok(command(g,0,{kind:'target',ids:[monk.id],target:foe.id}))
  for(const kind of ['hold','patrol','attackMove']){
    issue(g,{kind,ids:[monk.id],x:42,y:40})
    advance(g,35)
    assert.equal(foe.hp,foe.maxHp)
    assert.equal(monk.hit,-100)
  }
})

test('a Town Center rally to a discovered can and a queued second trip deposit exactly two relics',()=>{
  const g=game(),tc=unit(g,'keep'),[a,b]=relics(g)
  issue(g,{kind:'train',id:tc.id,type:'age'})
  advance(g,TYPES.age.time)
  Object.assign(unit(g,'scout'),point(a))
  advance(g,3)
  issue(g,{kind:'rally',id:tc.id,...point(a),target:a.id})
  issue(g,{kind:'train',id:tc.id,type:'monk'})
  advance(g,80)
  const monk=unit(g,'monk')
  assert.equal(monk.order.kind,'collect')
  Object.assign(unit(g,'scout'),point(b))
  advance(g,3)
  issue(g,{kind:'target',ids:[monk.id],target:b.id,append:true})
  assert.equal(monk.pending.length,1)
  until(g,()=>g.players[0].relics===2,1000)
  const gold=g.players[0].gold
  advance(g,100)
  assert.equal(g.players[0].gold,gold+20)
  assert.equal(countCans(g),5)
})

test('a lost Town Center eliminates carriers, drops their cans, and leaves the last center victorious',()=>{
  const g=game('river',['husky','mooch','mooks']),monk=train(g),r=relics(g)[0]
  Object.assign(monk,point(r))
  advance(g,3)
  issue(g,{kind:'target',ids:[monk.id],target:r.id})
  tick(g)
  assert.ok(monk.carrying)
  unit(g,'keep').hp=0
  tick(g)
  assert.ok(g.players[0].dead)
  assert.ok(g.ids[r.id])
  assert.equal(g.winner,null)
  unit(g,'keep',1).hp=0
  tick(g)
  assert.equal(g.winner,2)
  assert.equal(countCans(g),5)
})

test('an Age II bot can scout, train a monk and retrieve a visible can',()=>{
  const g=game(),p=g.players[0]
  issue(g,{kind:'train',id:unit(g,'keep').id,type:'age'})
  advance(g,TYPES.age.time)
  Object.assign(unit(g,'scout'),point(relics(g)[0]))
  advance(g,3)
  p.bot=true
  until(g,()=>p.relics>0,1200)
  assert.equal(countCans(g),5)
})

test('Josh houses grow one food per two seconds only while completed and alive',()=>{
  const g=game('valley',['josh','burd'])
  const w=unit(g,'worker')
  issue(g,{kind:'build',type:'house',ids:[w.id],x:15,y:19})
  const b=unit(g,'house')
  until(g,()=>b.progress===1)
  const food=g.players[0].food
  advance(g,19)
  assert.equal(g.players[0].food,food)
  advance(g,21)
  assert.equal(g.players[0].food,food+2)
  b.hp=0
  advance(g,20)
  assert.equal(g.players[0].food,food+2)
})

test('a monastery trains, rallies and banks a Bud Light, then releases the same can and stops income on destruction',()=>{
  const g=game(),p=g.players[0],home=unit(g,'keep'),worker=unit(g,'worker')
  const build={kind:'build',type:'monastery',x:19.5,y:13.5,ids:[worker.id]}
  assert.match(command(g,0,build),/Age II/)
  issue(g,{kind:'train',type:'age',id:home.id})
  advance(g,TYPES.age.time)
  issue(g,build)
  const b=unit(g,'monastery'),r=relics(g)[0]
  until(g,()=>b.progress===1)
  Object.assign(unit(g,'scout'),point(r))
  advance(g,3)
  issue(g,{kind:'rally',id:b.id,...point(r),target:r.id})
  issue(g,{kind:'train',type:'monk',id:b.id})
  until(g,()=>b.relics===1,1000)
  assert.equal(b.stored[0].id,r.id)
  assert.equal(home.relics,0)
  const balance=p.gold
  advance(g,600)
  assert.equal(p.gold,balance+60)
  b.hp=0
  tick(g)
  assert.equal(g.ids[b.id],undefined)
  assert.equal(p.relics,0)
  assert.deepEqual(point(g.ids[r.id]),point(b))
  assert.equal(countCans(g),5)
  advance(g,30)
  assert.equal(p.gold,balance+60)
  issue(g,{kind:'target',ids:[unit(g,'monk').id],target:r.id})
  until(g,()=>home.relics===1)
  assert.equal(countCans(g),5)
})
