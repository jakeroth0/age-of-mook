import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, vision, TYPES, POWERS, canBuild, cost } from '../public/game/sim.js'
import { campusResources, campusTile } from '../public/game/campus.js'

const campusMaps=['campus','pond','woods']

function match(map='valley', count=2, options={}) {
  const {seed=42,bot=false,difficulty='standard',first='mooks'}=options
  const players=Array.from({length:count},(_,id)=>({name:'Player '+id,faction:id===0?first:Object.keys(POWERS)[id%5],bot}))
  return createGame({map,seed,players,difficulty})
}
function advance(g,n) {for(let i=0;i<n && g.winner===null;i++) tick(g)}
const find=(g,type,p=0)=>g.entities.find(e=>e.p===p&&e.type===type)
const index=({x,y})=>Math.floor(y)*80+Math.floor(x)
function issue(g,c){assert.equal(command(g,0,c),undefined)}
function invariants(g) {
  assert.equal(g.tiles.length,6400)
  assert.equal(new Set(g.entities.map(e=>e.id)).size,g.entities.length)
  for(const e of g.entities){
    assert.ok(e.hp>0&&e.hp<=e.maxHp,e.type+' has inconsistent HP at '+g.tick)
    assert.ok(e.x>=0&&e.x<80&&e.y>=0&&e.y<80)
    assert.equal(e,g.ids[e.id])
    if(TYPES[e.type].kind==='unit'&&g.blocked[index(e)]){
      const gate=g.ids[g.fences?.[index(e)]]
      assert.ok(gate?.progress===1&&['gate','stonegate'].includes(gate.type)&&g.players[gate.p].team===g.players[e.p].team,e.type+' is on obstructed terrain')
    }
  }
  for (const p of g.players){
    const inside=Object.values(g.sheltered).filter(e=>e.p===p.id)
    assert.equal(inside.length,find(g,'keep',p.id)?.garrison.length??0)
    assert.equal(p.pop,g.entities.filter(e=>e.p===p.id&&TYPES[e.type].kind==='unit').length+inside.length)
    assert.equal(p.reserved,g.entities.filter(e=>e.p===p.id&&e.queue).reduce((n,e)=>n+e.queue.filter(q=>TYPES[q.type].kind==='unit').length,0))
    assert.ok(Math.min(p.food,p.gold)>=0&&!('wood' in p)&&!('stone' in p))
  }
}

test('every map and seat count has fair starts, fog, income, and a scout path across the map',()=>{
  for (const map of ['valley','river','isles',...campusMaps]) for(let n=2;n<=6;n++){
    const g=match(map,n)
    const scout=find(g,'scout')
    for(const e of g.entities.filter(e=>e.p===-1)){
      assert.notEqual(g.tiles[index(e)],'water')
      assert.equal(g.blocked[index(e)],e.solid?1:0,map+' '+n+' seats, blocked '+e.type+' at '+e.x+','+e.y)
    }
    for(const p of g.players){
      assert.equal(vision(g,p.id)[index(g.starts[p.id])],2)
      assert.equal(vision(g,p.id)[index(g.starts[(p.id+1)%n])],0)
      assert.equal(p.pop,6)
      assert.equal(g.entities.filter(e=>e.p===p.id&&e.order?.kind==='gather').length,5)
    }
    issue(g,{kind:'move',ids:[scout.id],x:69.5,y:56.5})
    advance(g,325)
    assert.ok(vision(g,0)[index({x:69.5,y:56.5})]>0,'map crossing failed on '+map)
    assert.ok(g.players.every(p=>p.food>280 && p.gold>150))
    invariants(g)
  }
})

// Independent flood fill using only cardinal neighbors. A diagonal gap
// between water cells should never be the only route out of a town.
function reachable(g) {
  const seen=new Set([index(find(g,'scout'))])
  for(const i of seen){
    for(const delta of [-80,80,-1,1]){
      if((i%80===0 && delta===-1) || (i%80===79 && delta===1))continue
      const j=i+delta
      if(j>=0 && j<6400 && !g.blocked[j])seen.add(j)
    }
  }
  return seen
}

test('campus scenarios keep equal starting towns, connected resources and build space for every seat count',()=>{
  for(let n=2;n<=6;n++){
    const classic=match('valley',n)
    const lastStarter=classic.entities.findLastIndex(e=>e.type==='scout')
    for(const map of campusMaps)for(const seed of [1,42,2147483646]){
      const g=match(map,n,{seed})
      const context=map+' '+n+' seats, seed '+seed
      assert.deepEqual(g.starts,classic.starts)
      const starter=g.entities.slice(0,lastStarter+1)
      assert.deepEqual(starter.map(({tree,...other})=>other),classic.entities.slice(0,lastStarter+1),context)
      for(const tree of ['oak','elm','autumn'])assert.ok(starter.some(e=>e.tree===tree),context+' needs '+tree)
      const extra=g.entities.slice(lastStarter+1).filter(e=>e.type!=='relic'&&e.type!=='post')
      const resource=({type,x,y,amount,tree,solid})=>({type,x,y,amount,tree,solid:!!solid})
      assert.deepEqual(extra.map(resource),campusResources(map,seed,g.starts).map(resource),context)
      for(const type of ['gold','wood','food'])assert.ok(extra.some(e=>e.type===type),context+' needs '+type)
      const walkable=reachable(g)
      const isolated=g.blocked.findIndex((value,i)=>!value&&!walkable.has(i))
      assert.equal(isolated,-1,context+' inaccessible terrain at '+isolated%80+','+Math.floor(isolated/80))
      const occupied=new Set()
      for(const e of g.entities){
        const i=index(e), label=context+' '+e.type+' at '+e.x+','+e.y
        assert.ok(!occupied.has(i),label+' overlaps another start entity')
        occupied.add(i)
        if(e.type==='keep'){
          let space=false
          for(let dx=-6;dx<=6;dx++)for(let dy=-6;dy<=6;dy++){
            if(Math.abs(dx)<=1 && Math.abs(dy)<=1)assert.notEqual(g.tiles[i+dx+dy*80],'water',label)
            if(!space && canBuild(g,e.p,'barracks',e.x+dx,e.y+dy))space=true
          }
          assert.ok(space,label+' has no room for barracks')
        } else if(e.solid) {
          assert.equal(map,'woods')
          assert.equal(e.type,'wood')
          assert.ok(g.tiles[i]==='grass'||g.tiles[i]==='sand',label)
          assert.ok(g.blocked[i])
        } else assert.ok(walkable.has(i),label+' is unreachable')
      }
      invariants(g)
    }
  }
})

test('campus terrain applies the same beaches without losing bridges and replays a six-seat opening',()=>{
  for(const map of campusMaps){
    const options={seed:3949,bot:true}
    const a=match(map,6,options), b=match(map,6,options)
    for(let i=0;i<6400;i++){
      const x=i%80,y=Math.floor(i/80)
      let expected=campusTile(map,x,y)
      if(expected==='grass' && [[x+1,y],[x-1,y],[x,y+1],[x,y-1]].some(
        ([u,v])=>u>=0 && v>=0 && u<80 && v<80 && campusTile(map,u,v)==='water'))expected='sand'
      assert.equal(a.tiles[i],expected,map+' terrain at '+x+','+y)
    }
    advance(a,2700)
    advance(b,2700)
    invariants(a)
    assert.deepEqual(a.players,b.players)
    assert.deepEqual(a.entities,b.entities)
    assert.ok(a.players.some(p=>p.kills>0),map+' saw no combat')
  }
})

test('a forest wall tree blocks movement until a worker clears it from an adjacent tile',()=>{
  const g=match('woods')
  const workers=g.entities.filter(e=>e.p===0&&e.type==='worker')
  issue(g,{kind:'stop',ids:workers.map(e=>e.id)})
  const w=workers[0]
  let tree,adjacent
  for(const e of g.entities){
    if(!e.solid)continue
    adjacent=[[1,0],[-1,0],[0,1],[0,-1]].map(([dx,dy])=>({x:e.x+dx,y:e.y+dy})).find(a=>
      a.x>0 && a.x<80 && a.y>0 && a.y<80 && !g.blocked[index(a)] &&
      !g.entities.some(u=>u.p>=0 && (u.x-a.x)**2+(u.y-a.y)**2<100))
    if(adjacent){tree=e;break}
  }
  assert.ok(tree,'the Woods map needs at least one wall tree with an open side')
  Object.assign(w,adjacent)
  const tile=index(tree)
  const enter={kind:'move',ids:[w.id],x:tree.x,y:tree.y}
  issue(g,enter)
  advance(g,5)
  assert.equal(index(w),index(adjacent))
  assert.equal(g.blocked[tile],1)
  const before=g.players[0].gold
  const fullHarvest=tree.amount
  issue(g,{kind:'target',ids:[w.id],target:tree.id})
  for(let i=0;i<fullHarvest*10 && g.ids[tree.id];i++){
    assert.equal(g.blocked[tile],1)
    assert.equal(index(w),index(adjacent))
    tick(g)
  }
  assert.equal(g.players[0].gold,before)
  assert.equal('wood' in g.players[0],false)
  assert.equal(g.ids[tree.id],undefined)
  assert.equal(g.blocked[tile],0)
  issue(g,enter)
  advance(g,6)
  assert.equal(index(w),tile,'pathfinding must forget the old impassable tile')
})

test('repeated, malformed or unauthorized orders cannot charge resources or take control of other players',()=>{
  const g=match(),id=find(g,'keep').id,p=g.players[0],snapshot=JSON.stringify(g)
  for(const cmd of [null,{}, {kind:'train',id,type:'constructor'},{kind:'train',id:id+1,type:'worker'},
    {kind:'train',id:find(g,'keep',1).id,type:'worker'},{kind:'target',ids:[find(g,'scout').id],target:find(g,'keep',1).id},
    {kind:'move',ids:[find(g,'worker',1).id],x:15,y:12},{kind:'move',ids:[find(g,'worker').id],x:NaN,y:2},
    {kind:'power',x:65,y:65},{kind:'power',x:Infinity,y:2},{kind:'power',x:80,y:5},
    {kind:'build',ids:[find(g,'worker').id],x:14,y:14,type:'house'}
  ]) assert.equal(typeof command(g,0,cmd),'string')
  assert.equal(JSON.stringify(g),snapshot)
  p.food=2000
  for(let i=0;i<6;i++)issue(g,{kind:'train',id,type:'worker'})
  assert.ok(command(g,0,{kind:'train',id,type:'worker'}))
  advance(g,2*TYPES.worker.time)
  for(let i=0;i<2;i++)issue(g,{kind:'train',id,type:'worker'})
  advance(g,60)
  assert.ok(command(g,0,{kind:'train',id,type:'worker'}))
  assert.equal(p.pop+p.reserved,p.cap)
  invariants(g)
})

test('construction, house cap, recruitment, advancement, siege and repairs',()=>{
  const g=match(),p=g.players[0]
  Object.assign(p,{food:950,gold:500})
  const worker=find(g,'worker')
  const build=(type,x,y)=>{
    assert.ok(canBuild(g,0,type,x,y),type)
    issue(g,{kind:'build',x,y,type,ids:[worker.id]})
    assert.equal(canBuild(g,0,type,x,y),false)
    advance(g,180)
    const b=find(g,type)
    assert.equal(b.progress,1)
    assert.equal(b.hp,b.maxHp)
    return b
  }
  const house=build('house',15,19)
  assert.equal(p.cap,22)
  house.hp-=15
  issue(g,{kind:'target',ids:[worker.id],target:house.id})
  advance(g,20)
  assert.equal(house.hp,house.maxHp)
  const range=build('range',19,13)
  issue(g,{kind:'train',id:range.id,type:'archer'})
  assert.equal(canBuild(g,0,'workshop',10,21),false)
  issue(g,{kind:'train',id:find(g,'keep').id,type:'age'})
  advance(g,TYPES.age.time)
  assert.equal(p.age,2)
  assert.ok(find(g,'archer'))
  const workshop=build('workshop',10,21)
  issue(g,{kind:'train',id:workshop.id,type:'siege'})
  advance(g,TYPES.siege.time)
  assert.ok(find(g,'siege'))
  invariants(g)
})

test('workers retarget known nearby veins after depletion and can be stopped',()=>{
  const g=match()
  const w=g.entities.find(e=>e.p===0&&g.ids[e.order?.target]?.type==='gold')
  issue(g,{kind:'stop',ids:g.entities.filter(e=>e.p===0&&e!==w&&e.order?.resource==='gold').map(e=>e.id)})
  const vein=g.ids[w.order.target]
  vein.amount=vein.hp=1
  advance(g,35)
  assert.equal(g.ids[vein.id],undefined)
  assert.notEqual(w.order.target,vein.id)
  assert.equal(g.ids[w.order.target].type,'gold')
  issue(g,{kind:'stop',ids:[w.id]})
  const gold=g.players[0].gold
  advance(g,20)
  assert.equal(g.players[0].gold,gold)
  issue(g,{kind:'move',x:22,y:22,ids:[w.id]})
  advance(g,140)
  assert.ok(Math.abs(w.x-22)<.5&&Math.abs(w.y-22)<.5)
})

test('factions have unique effects, food and production bonuses, and real cooldowns',()=>{
  for(const faction of Object.keys(POWERS)){
    const g=match('valley',2,{first:faction})
    const target=find(g,'scout',1)
    target.x=20;target.y=20
    const friendly=find(g,'scout',0)
    if(faction==='josh')Object.assign(friendly,{x:20,y:22,hp:30})
    issue(g,{kind:'power',x:20,y:21})
    if(faction==='josh'){
      assert.equal(friendly.hp,60)
      assert.equal(friendly.hasteUntil,80)
      assert.equal(target.hp,target.maxHp)
      assert.equal(target.stun,0)
    } else assert.ok(target.hp<target.maxHp || target.stun>0)
    if(faction==='burd')assert.ok(target.y>20)
    if(faction==='husky')assert.equal(target.stun,20)
    if(faction==='salmon')assert.equal(cost(g.players[0],'worker').food,34)
    assert.equal(g.players[0].cooldown,POWERS[faction].cd)
    assert.ok(command(g,0,{kind:'power',x:20,y:20}))
  }
})

test('counter units win their duel, siege hits neighboring foes and Husky attacks fire peanuts',()=>{
  const swap=(g,id,type,x)=>{
    const u=find(g,'scout',id)
    Object.assign(u,{type,x,y:39.5,hp:TYPES[type].hp,maxHp:TYPES[type].hp})
    return u
  }
  for(const [a,b] of [['spear','rider'],['rider','archer'],['archer','spear']]){
    const g=match()
    const winner=swap(g,0,a,34),loser=swap(g,1,b,39.5)
    advance(g,150)
    assert.ok(winner.hp>0 && loser.hp===0,a+' should defeat '+b)
  }
  const g=match('valley',2,{first:'husky'})
  swap(g,0,'siege',33)
  const enemy=swap(g,1,'spear',40)
  const neighbor=find(g,'worker',1)
  neighbor.x=40;neighbor.y=39.3;neighbor.order=null
  advance(g,7)
  assert.ok(enemy.hp<enemy.maxHp && neighbor.hp<neighbor.maxHp)
  assert.ok(g.fx.some(f=>f.type==='peanut'))
})

test('surrender ends a two-player match and freezes the world',()=>{
  const g=match()
  issue(g,{kind:'surrender'})
  assert.equal(g.winner,1)
  assert.ok(g.players[0].dead)
  assert.equal(g.entities.filter(e=>e.p===0).length,0)
  advance(g,20)
  assert.equal(g.tick,0)
})

test('six-player deterministic replay produces identical worlds and a final winner',()=>{
  const options={seed:335,bot:true}
  const a=match('river',6,options), b=match('river',6,options)
  // Fortified Age III towns can survive the 15-minute mark. Still require
  // an actual elimination win and compare every 10 seconds for up to 25 min.
  for(let i=0;i<150&&a.winner===null;i++){
    advance(a,100);advance(b,100)
    invariants(a)
    assert.equal(JSON.stringify(a.players),JSON.stringify(b.players))
    assert.equal(JSON.stringify(a.entities),JSON.stringify(b.entities))
  }
  assert.ok(a.winner>=0 && a.winner!==null)
  assert.equal(a.winner,b.winner)
  assert.equal(a.players.filter(p=>!p.dead).length,1)
})

test('easy opponents give a beginner over five minutes before a limited opening attack',()=>{
  const g=match('valley',2,{difficulty:'easy'})
  g.players[1].bot=true
  const home=find(g,'keep')
  advance(g,3199)
  assert.equal(home.hp,home.maxHp)
  assert.equal(g.players[0].pop,6)
  assert.ok(!g.entities.some(e=>e.p===1&&e.order?.kind==='attackMove'))
  advance(g,40)
  assert.equal(g.entities.filter(e=>e.p===1&&e.order?.kind==='attackMove').length,3)
  advance(g,500)
  assert.ok(g.players[0].pop<6 || home.hp<home.maxHp)
})

test('economic passives add income and transfer actual food on hit',()=>{
  const basic=match('valley',2,{first:'husky'})
  const baker=match('valley',2,{first:'mooks'})
  const angler=match('valley',2,{first:'burd'})
  for(const g of [basic,baker,angler]) advance(g,300)
  assert.equal(baker.players[0].food-basic.players[0].food,45)
  for(const r of ['food','gold'])assert.ok(angler.players[0][r]>basic.players[0][r])
  const thief=match('valley',2,{first:'mooch'})
  for (const p of thief.players) command(thief,p.id,{kind:'stop',ids:thief.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)})
  Object.assign(find(thief,'scout',0),{x:40.5,y:40.5})
  Object.assign(find(thief,'scout',1),{x:41.2,y:40.5})
  advance(thief,8)
  assert.equal(thief.players[0].food,283)
  assert.equal(thief.players[1].food,277)
})

test('a catapult can break a keep from beyond arrow range and end the match',()=>{
  const g=match()
  const siege=find(g,'scout')
  const target=find(g,'keep',1)
  Object.assign(siege,{x:target.x-9.5,y:target.y,type:'siege',hp:TYPES.siege.hp,maxHp:TYPES.siege.hp})
  const enemy=find(g,'scout',1)
  Object.assign(enemy,{x:13,y:67})
  advance(g,4)
  issue(g,{kind:'target',ids:[siege.id],target:target.id})
  advance(g,25*TYPES.siege.delay)
  assert.equal(target.hp,0)
  assert.equal(siege.hp,siege.maxHp)
  assert.equal(g.winner,0)
  invariants(g)
})

test('clan powers are available from the start but cannot eliminate healthy workers in one cast',()=>{
  const damage={mooks:46,burd:32,mooch:72,salmon:43,husky:0,josh:0,davis:43}
  for(const faction of Object.keys(POWERS)){
    const g=match('valley',2,{first:faction})
    const workers=g.entities.filter(e=>e.type==='worker'&&e.p===1)
    const enemy=find(g,'scout',1)
    for(const e of [...workers,enemy])Object.assign(e,{x:20,y:20})
    issue(g,{kind:'power',x:20,y:20})
    for(const worker of workers){
      assert.ok(worker.hp>0)
      assert.equal(worker.maxHp-worker.hp,Math.round(damage[faction]*.55))
    }
    assert.equal(enemy.maxHp-enemy.hp,damage[faction])
  }
  const g=match()
  const worker=find(g,'worker',1)
  Object.assign(worker,{x:18.5,y:14.5,order:null})
  advance(g,1)
  assert.equal(worker.maxHp-worker.hp,TYPES.keep.damage)
})

test('standard and hard bots wait until 45 seconds to use a clan power',()=>{
  for(const difficulty of ['standard','hard']){
    const g=match('valley',2,{difficulty})
    g.players[0].bot=true
    g.tick=410
    for(const e of g.entities.filter(e=>e.p===1&&e.type==='worker')) Object.assign(e,{x:6.5,y:6.5,order:null})
    advance(g,39)
    assert.equal(g.tick,449)
    assert.equal(g.players[0].cooldown,0)
    advance(g,22)
    assert.ok(g.players[0].cooldown>0)
  }
})

test('bagel income remains whole food that can be spent and stolen',()=>{
  const g=match('valley',2,{first:'mooch'})
  g.players[1].faction='mooks'
  for(const p of g.players)command(g,p.id,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)})
  const baker=g.players[1]
  baker.food=37
  advance(g,10)
  assert.equal(baker.food,38)
  advance(g,10)
  assert.equal(baker.food,40)
  assert.equal(command(g,1,{kind:'train',id:find(g,'keep',1).id,type:'worker'}),undefined)
  assert.equal(baker.food,0)
  advance(g,10)
  Object.assign(find(g,'scout',0),{x:40.5,y:40.5})
  Object.assign(find(g,'scout',1),{x:41.2,y:40.5})
  advance(g,8)
  assert.equal(g.players[0].food,281)
  assert.equal(baker.food,0)
})
