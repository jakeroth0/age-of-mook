import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,TYPES,canBuild,place} from '../public/game/sim.js'
import {objectivesStatus,objectiveTarget} from '../public/game/objectives.js'
import {siteCount} from '../public/game/sites.js'

const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const own=(g,pid,type)=>g.entities.find(e=>e.p===pid&&e.type===type)
const issue=(g,pid,c)=>assert.equal(command(g,pid,c),undefined)
const until=(g,done,n=500)=>{
  for(let i=0;i<n&&!done();i++)tick(g)
  assert.ok(done(),'expected condition by tick '+g.tick)
}
function match(objectives=true,landmarks=false){
  const players=[1,2,1,2].map(team=>({team,faction:'husky'}))
  const g=createGame({format:'2v2',players,seed:42,objectives,landmarks})
  for(const p of g.players){
    Object.assign(p,{food:1000,gold:1000})
    issue(g,p.id,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)})
  }
  return g
}
function build(g,pid=0){
  const player=g.players[pid],worker=own(g,pid,'worker')
  const tc=own(g,pid,'keep')
  player.age=3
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
    g.players[0].age=3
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

test('a Monument is locked until Age III, costs resources once and must stand exactly two minutes after completion',()=>{
  const g=match(),p=g.players[0],worker=own(g,0,'worker')
  const cmd={kind:'build',type:'monument',x:17.5,y:12.5,ids:[worker.id]}
  p.age=2
  assert.match(command(g,0,cmd),/Age III/)
  p.age=3
  p.food=749
  assert.match(command(g,0,cmd),/resources/)
  p.food=750
  const m=build(g)
  assert.equal(m.maxHp,2200)
  assert.match(command(g,0,cmd),/Only one/)
  assert.deepEqual([p.food,p.gold],[0,400])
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

test('Bud Light relics produce gold only, even when allies bank all five in Open victory',()=>{
  const g=match()
  bank(g,0,2)
  bank(g,2,3)
  const gold=g.players[2].gold
  advance(g,1200)
  assert.equal(g.players[2].gold,gold+360)
  assert.deepEqual(objectivesStatus(g),[])
  assert.equal(g.winner,null)
  const tc=own(g,0,'keep'),[stored]=tc.stored
  tc.hp=0
  tick(g)
  assert.equal(g.winner,null)
  assert.equal(g.ids[stored.id].type,'relic')
  assert.deepEqual(objectivesStatus(g),[])
})

test('three public, reachable, non-overlapping Sacred Sites in every Open victory map',()=>{
  for(const map of ['valley','river','isles','campus','pond','woods']){
    for(const n of [2,3,4,5,6])for(const seed of [1,42,10007]){
      const g=createGame({map,objectives:true,seed,players:Array(n).fill({faction:'husky'})})
      const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
      const reachable=new Set([tile(own(g,0,'scout'))])
      for(const i of reachable)for(const j of [i-80,i+80,i-1,i+1]){
        if(j>=0&&j<6400&&Math.abs(j%80-i%80)<=1&&!g.blocked[j])reachable.add(j)
      }
      assert.equal(g.sites.length,3)
      for(const s of g.sites){
        assert.equal(s.owner,null)
        assert.equal(g.tiles[tile(s)],'grass')
        assert.ok(reachable.has(tile(s)))
        assert.ok(g.sites.every(t=>t===s||Math.hypot(t.x-s.x,t.y-s.y)>=15))
        assert.ok(g.starts.every(t=>Math.hypot(t.x-s.x,t.y-s.y)>=17))
        g.masks[0].fill(2)
        assert.equal(canBuild(g,0,'house',s.x,s.y),false)
      }
    }
  }
})

function occupy(g){
  const monks=g.sites.map(({x,y},i)=>place(g,'monk',i===0?0:2,x,y))
  advance(g,49)
  assert.equal(siteCount(g,g.players[0]),0)
  assert.deepEqual(objectivesStatus(g),[])
  tick(g)
  assert.equal(siteCount(g,g.players[0]),3)
  assert.deepEqual(objectivesStatus(g),[{pid:0,kind:'sites',remaining:120}])
  return monks
}

test('teammates hold all three Sacred Sites for exactly two minutes, leaving the circle keeps ownership',()=>{
  const g=match()
  const monks=occupy(g)
  assert.ok(g.sites.includes(objectiveTarget(g,g.players[1],[],[])))
  issue(g,0,{kind:'move',ids:[monks[0].id],x:14,y:18})
  advance(g,1199)
  assert.equal(g.winner,null)
  assert.equal(objectivesStatus(g)[0].remaining,1)
  tick(g)
  assert.equal(g.winner,0)
  assert.equal(g.victoryKind,'sites')
})

test('every Sacred Site pays its owner two gold per second, and nobody else',()=>{
  const g=match(),[a,b]=[g.players[0],g.players[2]]
  assert.equal(a.team,b.team)
  advance(g,(10-g.tick%10)%10)
  const start=g.players.map(p=>p.gold)
  advance(g,100)
  assert.deepEqual(g.players.map(p=>p.gold),start)
  g.sites[1].owner=0
  advance(g,100)
  assert.deepEqual(g.players.map((p,i)=>p.gold-start[i]),[20,0,0,0])
  g.sites[0].owner=2
  g.sites[1].owner=1
  advance(g,100)
  assert.deepEqual(g.players.map((p,i)=>p.gold-start[i]),[20,20,20,0])
  // Conquest matches have no sites and no such income.
  const plain=match(false),gold=plain.players[0].gold
  advance(plain,50)
  assert.equal(plain.players[0].gold,gold)
})

test('a surviving landmark keeps Sacred Sites active after a Town Center drops all its relics',()=>{
  const g=match(true,true),p=g.players[0],tc=own(g,0,'keep')
  bank(g,0,3)
  assert.deepEqual(objectivesStatus(g),[])
  place(g,'landmark2a',0,tc.x+4,tc.y)
  occupy(g)
  tc.hp=0
  tick(g)
  assert.deepEqual([p.dead,p.relics,g.winner],[false,0,null])
  assert.equal(g.entities.filter(e=>e.type==='relic').length,5)
  advance(g,1199)
  assert.equal(g.winner,0)
  assert.equal(g.victoryKind,'sites')
})

test('Monuments do not extend conquest survival and an ally cannot cover a lost last landmark',()=>{
  const g=match(true,true),tc=own(g,0,'keep')
  const monument=build(g)
  until(g,()=>monument.progress===1)
  const last=place(g,'landmark3a',0,tc.x-4,tc.y)
  tc.hp=0
  tick(g)
  assert.equal(objectivesStatus(g)[0].kind,'monument')
  assert.equal(objectiveTarget(g,g.players[1],g.entities,[]),last)
  last.hp=0
  tick(g)
  assert.deepEqual([g.players[0].dead,g.players[2].dead,g.winner],[true,false,null])
  assert.deepEqual(objectivesStatus(g),[])
  assert.equal(g.ids[monument.id],undefined)
  issue(g,2,{kind:'surrender'})
  assert.equal(g.winner,1)
})

test('uncontested enemy troops neutralize a site, a monk can recapture it and restarts the clock',()=>{
  const g=match()
  const [monk]=occupy(g)
  const s=g.sites[0]
  const rival=place(g,'scout',1,s.x+1,s.y)
  issue(g,1,{kind:'hold',ids:[rival.id]})
  advance(g,5)
  assert.equal(s.contested,true)
  assert.equal(s.ticks,0)
  monk.x+=6
  advance(g,49)
  assert.equal(s.owner,0)
  tick(g)
  assert.equal(s.owner,null)
  assert.deepEqual(objectivesStatus(g),[])
  advance(g,55)
  assert.equal(s.owner,null)
  rival.x+=8
  issue(g,0,{kind:'move',ids:[monk.id],x:s.x,y:s.y})
  until(g,()=>s.owner===0)
  assert.equal(objectivesStatus(g)[0].remaining,120)
})

test('retaining three sites after a teammate falls preserves elapsed time and gives a living winner',()=>{
  const g=match()
  occupy(g)
  const since=g.tick
  advance(g,200)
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
  occupy(g)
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
  g.tick=9500
  Object.assign(p,{age:3,food:6000,gold:6000,bot:true})
  let food,gold
  until(g,()=>{if(p.monument)return true;food=p.food;gold=p.gold;return false},2400)
  assert.ok(p.food<=food-TYPES.monument.food&&p.gold<=gold-TYPES.monument.gold)
  until(g,()=>g.ids[p.monument]?.progress===1,600)
  assert.ok(objectivesStatus(g).some(r=>r.kind==='monument'))
})

test('a bot can train a monk and claim a site without a scouted relic',()=>{
  const g=match(),p=g.players[0]
  g.tick=8150
  Object.assign(p,{age:2,bot:true})
  until(g,()=>siteCount(g,p)>0,1600)
  assert.ok(own(g,0,'monk'))
})
