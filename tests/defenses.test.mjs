import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,canBuild,buildSite,TYPES,applyTuning} from '../public/game/sim.js'
import {wallTiles,movementGrid} from '../public/game/defenses.js'

const tile=point=>Math.floor(point.x)+80*Math.floor(point.y)
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
function setup(teams=false){
  const players=(teams?[1,2,1,2]:[1,2]).map(team=>({team,faction:'husky'}))
  const g=createGame({players,seed:42,format:teams?'2v2':'ffa'})
  const p=g.players[0]
  const own=(type,pid=0)=>g.entities.filter(e=>e.type===type&&e.p===pid)
  const issue=(cmd,pid=0)=>assert.equal(command(g,pid,cmd),undefined)
  const tc=own('keep')[0],worker=own('worker').at(-1)
  const shelter=(people=own('worker'))=>issue({kind:'target',ids:people.map(e=>e.id),target:tc.id})
  const release=()=>issue({kind:'unload',id:tc.id})
  const build=(type,x,y,end={})=>issue({kind:'build',type,x,y,ids:[worker.id],...end})
  return {g,p,own,issue,tc,worker,shelter,release,build}
}

test('seven villagers can shelter, keep their slots and health, survive powers, and resume jobs',()=>{
  const {g,p,own,issue,tc,shelter,release}=setup()
  for(let i=0;i<3;i++)issue({kind:'train',id:tc.id,type:'worker'})
  advance(g,3*TYPES.worker.time+10)
  assert.equal(p.pop,9)
  const workers=own('worker')
  assert.equal(workers.length,8)
  for(const w of workers)w.hp=30
  shelter()
  assert.equal(workers.filter(w=>w.order?.kind==='shelter').length,7)
  advance(g,60)
  assert.equal(tc.garrison.length,7)
  assert.equal(own('worker').length,1)
  assert.match(command(g,0,{kind:'target',ids:[own('worker')[0].id],target:tc.id}),/full/)
  assert.equal(p.pop,9)
  assert.equal(p.cap,14)
  const occupants=tc.garrison.slice()
  for(const id of occupants){
    assert.ok(!g.ids[id])
    assert.equal(g.sheltered[id].sheltered,tc.id)
    assert.ok(command(g,0,{kind:'move',ids:[id],x:10,y:12}))
  }
  assert.ok(command(g,1,{kind:'unload',id:tc.id}))
  const scout=own('scout',1)[0]
  Object.assign(scout,{x:tc.x+3,y:tc.y,stun:20})
  advance(g,3)
  assert.equal(scout.maxHp-scout.hp,TYPES.keep.damage+2*7)
  assert.equal(g.fx.filter(f=>f.type==='arrow'&&f.sourceId===tc.id).length,8)
  g.players[1].faction='mooch'
  issue({kind:'power',x:tc.x,y:tc.y},1)
  assert.ok(tc.hp<tc.maxHp)
  release()
  assert.equal(tc.garrison.length,0)
  assert.equal(Object.keys(g.sheltered).length,0)
  assert.equal(p.pop,9)
  assert.ok(command(g,0,{kind:'unload',id:tc.id}))
  assert.ok(occupants.some(id=>g.ids[id].order?.kind==='gather'))
  for(const id of occupants){
    const w=g.ids[id]
    assert.equal(w.hp,30)
    assert.ok(!g.blocked[tile(w)])
    assert.equal(w.sheltered,undefined)
  }
})

test('no invisible jobs or phantom population after deployment, tuning or loss of the TC',()=>{
  const {g,p,worker,tc,shelter,release,issue}=setup()
  issue({kind:'stop',ids:[worker.id]})
  shelter([worker])
  release()
  assert.equal(worker.order,null)
  advance(g,30)
  assert.equal(tc.garrison.length,0)
  shelter()
  advance(g,60)
  assert.equal(tc.garrison.length,5)
  const gold=p.gold,food=p.food
  advance(g,80)
  assert.deepEqual([p.gold,p.food],[gold,food])
  applyTuning(g,{'worker.hp':200})
  assert.equal(g.sheltered[worker.id].maxHp,TYPES.worker.hp*2)
  issue({kind:'surrender'})
  assert.equal(p.pop,0)
  assert.equal(Object.keys(g.sheltered).length,0)
  assert.equal(tc.garrison.length,0)
})

test('a surrounded Town Center retains its villagers until a real exit opens',()=>{
  const {g,tc,p,shelter,release,own}=setup()
  shelter()
  advance(g,60)
  assert.equal(tc.garrison.length,5)
  for(let dx=-2;dx<=2;dx++)for(let dy=-2;dy<=2;dy++){
    if(Math.max(Math.abs(dx),Math.abs(dy))===2)g.blocked[tile(tc)+dx+80*dy]=1
  }
  const before=structuredClone(g)
  assert.match(command(g,0,{kind:'unload',id:tc.id}),/open exit/)
  assert.deepEqual(g,before)
  const exit=tile(tc)+160
  g.blocked[exit]=0
  release()
  assert.equal(own('worker').length,5)
  assert.ok(own('worker').every(w=>tile(w)===exit))
  assert.equal(p.pop,6)
})

test('a damaged Town Center allows immediate repair or Shift repairs and still takes cover on ordinary target',()=>{
  const {g,worker,tc,issue,shelter}=setup()
  const target={kind:'target',ids:[worker.id],target:tc.id}
  for(const options of [{repair:true},{append:true}]){
    tc.hp-=3
    issue({...target,...options})
    assert.equal(worker.order.kind,'build')
    advance(g,20)
    assert.equal(tc.hp,tc.maxHp)
  }
  tc.hp-=10
  shelter([worker])
  advance(g,30)
  assert.deepEqual(tc.garrison,[worker.id])
  assert.equal(tc.hp,tc.maxHp-10)
})

test('a returned villager does not take an occupied farm',()=>{
  const {g,own,worker,shelter,release,issue,build}=setup()
  build('farm',14,20)
  advance(g,100)
  assert.equal(worker.order.source,'farm')
  const farm=own('farm')[0]
  shelter([worker])
  advance(g,50)
  issue({kind:'target',ids:[own('worker')[0].id],target:farm.id})
  release()
  assert.equal(worker.order,null)
  assert.equal(own('worker').filter(e=>e.order?.target===farm.id).length,1)
})

test('dragging walls preflights the entire line before placement, payment and scheduling',()=>{
  const {g,p,own,worker,issue}=setup()
  const cmd={kind:'build',type:'palisade',x:10,y:20,x2:18,y2:20,ids:[worker.id]}
  assert.deepEqual(wallTiles(16,13,14,15),[{x:16.5,y:13.5},{x:15.5,y:14.5},{x:14.5,y:15.5}])
  p.food=71
  for(const overrides of [{},{x2:NaN},{y2:80},{y2:undefined},{type:'house'},{x2:43},{x:14,y:13,x2:14,y2:15}]){
    const before=structuredClone(g)
    assert.ok(command(g,0,{...cmd,...overrides}))
    assert.deepEqual(g,before)
  }
  p.food=72
  issue(cmd)
  assert.equal(p.food,0)
  assert.equal(own('palisade').length,9)
  assert.equal(worker.pending.length,8)
  advance(g,360)
  assert.ok(own('palisade').every(w=>w.progress===1&&w.hp===w.maxHp))
  assert.equal(worker.pending.length,0)
  assert.equal(worker.order,null)
})

test('a Town Center joins both sides of a wall without charging for occupied tiles or a repeated drag',()=>{
  const {g,p,own,worker,issue}=setup()
  const cmd={kind:'build',type:'palisade',x:14,y:12,x2:14,y2:17,ids:[worker.id]}
  const food=p.food
  issue(cmd)
  assert.equal(p.food,food-24)
  assert.deepEqual(own('palisade').map(e=>e.y),[12.5,16.5,17.5])
  const before=structuredClone(g)
  assert.match(command(g,0,cmd),/already blocked/i)
  assert.deepEqual(g,before)
  advance(g,180)
  assert.ok(own('palisade').every(e=>e.progress===1))
})

test('leaving shelter resumes every paid wall section identically on a restored peer',()=>{
  const {g,p,worker,tc,build,shelter,release,own,issue}=setup()
  issue({kind:'stop',ids:own('worker').map(w=>w.id)})
  build('palisade',10,20,{x2:15,y2:20})
  const food=p.food
  shelter([worker])
  release()
  assert.equal(worker.order.kind,'build')
  assert.equal(worker.pending.length,5)
  shelter([worker])
  advance(g,40)
  assert.equal(tc.garrison.length,1)
  const peer=structuredClone(g)
  release()
  assert.equal(command(peer,0,{kind:'unload',id:tc.id}),undefined)
  assert.equal(worker.pending.length,5)
  assert.equal(p.food,food)
  advance(g,280)
  advance(peer,280)
  assert.equal(own('palisade').filter(w=>w.progress===1).length,6)
  assert.equal(p.food,food)
  assert.deepEqual(g,peer)
})

test('stone defenses require Age II, a gate replaces an existing segment and a castle fires in Age III',()=>{
  const {g,p,own,issue,tc,build}=setup()
  issue({kind:'stop',ids:own('worker').map(w=>w.id)})
  Object.assign(p,{food:300,gold:280})
  assert.ok(!canBuild(g,0,'wall',14,20))
  p.age=2
  assert.ok(!canBuild(g,0,'castle',13,23))
  build('wall',12,20,{x2:15,y2:20})
  assert.equal(p.gold,232)
  assert.ok(!canBuild(g,0,'stonegate',14,20))
  advance(g,230)
  const wall=own('wall')[2]
  assert.equal(buildSite(g,0,'stonegate',14,20).replace,wall.id)
  assert.ok(!canBuild(g,0,'gate',14,20))
  assert.ok(!canBuild(g,1,'stonegate',14,20))
  build('stonegate',14,20)
  assert.equal(p.gold,200)
  assert.equal(g.ids[wall.id].type,'stonegate')
  assert.equal(movementGrid(g,p.team)[tile(wall)],1)
  advance(g,90)
  assert.equal(movementGrid(g,p.team)[tile(wall)],0)
  assert.equal(movementGrid(g,g.players[1].team)[tile(wall)],1)
  p.age=3
  const site=Array.from({length:11},(_,i)=>({x:9+i,y:23})).find(q=>canBuild(g,0,'castle',q.x,q.y))
  assert.ok(site)
  build('castle',site.x,site.y)
  assert.equal(p.gold,0)
  advance(g,400)
  const fort=own('castle')[0],enemy=own('scout',1)[0]
  assert.equal(fort.progress,1)
  Object.assign(enemy,{x:fort.x,y:fort.y+6,stun:20})
  advance(g,4)
  assert.equal(enemy.maxHp-enemy.hp,TYPES.castle.damage)
  assert.equal(tc.hp,tc.maxHp)
  issue({kind:'surrender'})
  assert.equal(g.blocked[tile(fort)],0)
  assert.equal(g.blocked[tile(wall)],0)
})

// An artificial ravine forces both teams to cross on the exact same tiles.
// It exposes incorrect cache sharing that an open map with a detour masks.
function ravine(){
  const ctx=setup(true)
  const {g,own,issue,build}=ctx
  for(const p of g.players)issue({kind:'stop',ids:own('worker',p.id).map(e=>e.id)},p.id)
  for(let x=0;x<80;x++)if(x<10||x>16)g.blocked[x+80*20]=1
  build('palisade',10,20,{x2:16,y2:20})
  advance(g,260)
  assert.equal(own('palisade').filter(e=>e.progress===1).length,7)
  return ctx
}

test('completed gates grant passage to a teammate, never a rival sharing the same destination',()=>{
  const {g,own,build,issue}=ravine()
  const goal={kind:'move',x:13.5,y:18.5}
  const ally=own('worker',2)[0],foe=own('worker',1)[0]
  Object.assign(ally,{x:13.5,y:23.5})
  Object.assign(foe,{x:13.5,y:24.5})
  issue({...goal,ids:[ally.id]},2)
  advance(g,15)
  assert.ok(ally.y>=21)
  build('gate',13,20)
  advance(g,70)
  const gate=own('gate')[0]
  assert.equal(gate.progress,1)
  issue({...goal,ids:[ally.id]},2)
  issue({...goal,ids:[foe.id]},1)
  advance(g,40)
  assert.ok(ally.y<20)
  assert.ok(foe.y>=21)
  gate.hp=0
  tick(g)
  issue({...goal,ids:[foe.id]},1)
  advance(g,40)
  assert.ok(foe.y<20)
})

test('an attack move against a sealed base breaks a wall, invalidates paths, and continues',()=>{
  const {g,own,issue}=ravine()
  const attacker=own('scout',1)[0]
  // Keep the fixture outside the Town Center's reach while testing a breach.
  Object.assign(attacker,{x:13.5,y:29.5,type:'rider',hp:1200,maxHp:1200})
  for(const e of g.entities)if(e.p===0&&e.type!=='palisade')e.stun=500
  issue({kind:'attackMove',ids:[attacker.id],x:13.5,y:16.5},1)
  for(let i=0;i<400&&attacker.y>=20;i++)tick(g)
  assert.ok(own('palisade').length<7)
  assert.ok(attacker.y<20)
})

test('an AI villager shelter is released once a raid ends',()=>{
  const {g,p,own,tc}=setup()
  p.bot=true
  const raider=own('scout',1)[0]
  Object.assign(raider,{type:'rider',x:tc.x+5,y:tc.y,hp:500,maxHp:500,stun:100})
  advance(g,70)
  assert.ok(tc.garrison.length>0)
  assert.equal(p.pop,own('worker').length+own('scout').length+tc.garrison.length)
  raider.hp=0
  advance(g,90)
  assert.equal(tc.garrison.length,0)
  assert.equal(Object.keys(g.sheltered).length,0)
  assert.ok(own('worker').some(w=>w.order?.kind==='gather'))
})
