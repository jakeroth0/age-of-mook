import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,TYPES,canBuild} from '../public/game/sim.js'
import {objectivesStatus,objectiveTarget} from '../public/game/objectives.js'

const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const own=(g,pid,type)=>g.entities.find(e=>e.p===pid&&e.type===type)
const issue=(g,pid,c)=>assert.equal(command(g,pid,c),undefined)
const until=(g,done,n=500)=>{
  for(let i=0;i<n&&!done();i++)tick(g)
  assert.ok(done(),'expected condition by tick '+g.tick)
}
function match(objectives=true){
  const players=[1,2,1,2].map(team=>({team,faction:'husky'}))
  const g=createGame({format:'2v2',players,seed:42,objectives})
  for(const p of g.players){
    Object.assign(p,{food:1000,wood:1000,gold:1000,stone:1000})
    issue(g,p.id,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)})
  }
  return g
}
function build(g,pid=0){
  const player=g.players[pid],worker=own(g,pid,'worker')
  const tc=own(g,pid,'keep')
  player.age=4
  const side=tc.y<40?1:-1
  const x=tc.x+4*side,y=tc.y-side
  issue(g,pid,{kind:'build',ids:[worker.id],type:'monument',x,y})
  return g.ids[player.monument]
}
// Issue real pickup and deposit orders. Only travel is skipped.
function bank(g,pid,count){
  const p=g.players[pid],tc=own(g,pid,'keep')
  p.age=Math.max(p.age,2)
  let monk=own(g,pid,'monk')
  if(!monk){
    issue(g,pid,{kind:'train',id:tc.id,type:'monk'})
    advance(g,TYPES.monk.time)
    monk=own(g,pid,'monk')
  }
  for(let i=0;i<count;i++){
    const relic=own(g,-1,'relic')
    Object.assign(monk,{x:relic.x,y:relic.y})
    advance(g,3)
    issue(g,pid,{kind:'target',target:relic.id,ids:[monk.id]})
    tick(g)
    assert.ok(monk.carrying)
    Object.assign(monk,{x:tc.x,y:tc.y+2})
    tick(g)
    assert.ok(!monk.carrying)
  }
}

test('default matches ignore stored relics, reject Monuments and still resolve elimination',()=>{
  for(const opt of [false,'true',1]){
    const g=match(opt)
    assert.equal(g.objectives,false)
    const tc=own(g,0,'keep')
    g.players[0].age=4
    const illegal={kind:'build',ids:[own(g,0,'worker').id],type:'monument',x:tc.x+4,y:tc.y-1}
    assert.ok(!canBuild(g,0,'monument',illegal.x,illegal.y))
    assert.match(command(g,0,illegal),/Enable/)
    bank(g,0,3)
    g.tick+=1300
    tick(g)
    assert.equal(g.winner,null)
    assert.deepEqual(objectivesStatus(g),[])
    issue(g,1,{kind:'surrender'})
    issue(g,3,{kind:'surrender'})
    assert.equal(g.winner,0)
  }
})

test('a Monument is locked until Age IV, costs resources once and must stand exactly two minutes after completion',()=>{
  const g=match(),p=g.players[0],worker=own(g,0,'worker')
  const cmd={kind:'build',type:'monument',x:17.5,y:12.5,ids:[worker.id]}
  p.age=3
  assert.match(command(g,0,cmd),/Age IV/)
  p.age=4
  p.stone=249
  assert.match(command(g,0,cmd),/resources/)
  p.stone=250
  const m=build(g)
  assert.equal(m.maxHp,2200)
  assert.match(command(g,0,cmd),/Only one/)
  assert.deepEqual([p.wood,p.gold,p.stone],[650,700,0])
  advance(g,299)
  assert.ok(m.progress<1)
  assert.deepEqual(objectivesStatus(g),[])
  until(g,()=>m.progress===1)
  assert.deepEqual(objectivesStatus(g),[{pid:0,kind:'monument',remaining:120}])
  advance(g,1199)
  assert.equal(g.winner,null)
  assert.equal(objectivesStatus(g)[0].remaining,1)
  tick(g)
  assert.equal(g.tick,m.completedTick+1200)
  assert.equal(g.winner,0)
  assert.equal(g.victoryKind,'monument')
  assert.equal(objectivesStatus(g)[0].remaining,0)
  const end=g.tick
  tick(g)
  assert.equal(g.tick,end)
})

test('teammates can pool three relics. Losing a store resets the clock and drops the original can',()=>{
  const g=match()
  bank(g,0,1)
  bank(g,2,2)
  assert.deepEqual(objectivesStatus(g),[{pid:2,kind:'relics',remaining:120}])
  const tc=own(g,0,'keep'),[stored]=tc.stored
  g.tick+=1199
  tc.hp=0
  tick(g)
  assert.equal(g.winner,null)
  assert.equal(g.ids[stored.id].type,'relic')
  assert.deepEqual(objectivesStatus(g),[])
  bank(g,2,1)
  assert.equal(objectivesStatus(g)[0].remaining,120)
  g.tick+=1199
  tick(g)
  assert.equal(g.winner,2)
  assert.equal(g.victoryKind,'relics')
})

test('retaining three after a teammate falls preserves elapsed time and gives a living winner',()=>{
  const g=match()
  bank(g,0,2)
  bank(g,2,1)
  const since=g.tick
  bank(g,2,2)
  issue(g,0,{kind:'surrender'})
  assert.equal(g.races[0].since,since)
  assert.equal(g.races[0].pid,2)
  g.tick=since+1199
  tick(g)
  assert.equal(g.winner,2)
})

test('a destroyed first Monument cannot shorten an allied Monument timer or prevent rebuilding',()=>{
  const g=match()
  const a=build(g)
  until(g,()=>a.progress===1)
  const b=build(g,2)
  until(g,()=>b.progress===1)
  assert.equal(objectivesStatus(g).length,1)
  const defenders=g.entities.filter(e=>e.p===0)
  assert.equal(objectiveTarget(g,g.players[1],defenders,[]),own(g,0,'keep'))
  assert.equal(objectiveTarget(g,g.players[1],defenders,defenders),a)
  g.tick=a.completedTick+1199
  a.hp=0
  tick(g)
  assert.equal(g.winner,null)
  assert.equal(g.races[0].since,b.completedTick)
  assert.equal(g.races[0].pid,2)
  assert.ok(canBuild(g,0,'monument',a.x,a.y))
  g.tick=b.completedTick+1199
  tick(g)
  assert.equal(g.winner,2)
})

test('simultaneous elimination takes precedence over an expiring objective',()=>{
  const g=match()
  bank(g,0,3)
  g.tick+=1199
  own(g,0,'keep').hp=0
  own(g,2,'keep').hp=0
  tick(g)
  assert.equal(g.winner,1)
  assert.equal(g.victoryKind,undefined)
  assert.deepEqual(g.races,[])
})

test('opposing Monuments finished on the same tick draw regardless of command order',()=>{
  for(const order of [[0,1],[1,0]]){
    const g=match()
    for(const pid of order){
      const m=build(g,pid)
      m.progress=299/300
      Object.assign(own(g,pid,'worker'),{x:m.x,y:m.y+(pid===0?2:-2)})
    }
    tick(g)
    assert.deepEqual(objectivesStatus(g),[0,1].map(pid=>({pid,kind:'monument',remaining:120})))
    g.tick+=1199
    tick(g)
    assert.equal(g.winner,-1)
    assert.equal(g.victoryKind,undefined)
    assert.equal(g.races.length,2)
  }
})

test('a late-game bot can pay for and complete a Monument on its own',()=>{
  const g=match(),p=g.players[0]
  Object.assign(p,{age:4,food:6000,wood:6000,gold:6000,bot:true})
  until(g,()=>g.ids[p.monument]?.progress===1,2800)
  assert.ok(p.stone<=750)
  assert.equal(objectivesStatus(g)[0].kind,'monument')
})
