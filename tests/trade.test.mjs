import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, TYPES, canBuild, vision } from '../public/game/sim.js'
import { tradeGold } from '../public/game/trade.js'

const maps=['campus','pond','woods','valley','river','isles']
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)
const get=(g,type,pid=0)=>g.entities.find(e=>e.p===pid&&e.type===type)
const posts=g=>g.entities.filter(e=>e.type==='post')
const point=({x,y})=>({x,y})
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
function match(map='campus',count=2,seed=42,format='ffa'){
  const players=Array.from({length:count},(_,i)=>({name:'P'+i,faction:'husky',team:format==='ffa'?i+1:1+Math.floor(i/2)}))
  const g=createGame({players,map,seed,format})
  for(const p of g.players){
    Object.assign(p,{food:1500,gold:1500})
    issue(g,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)},p.id)
  }
  return g
}
function issue(g,c,p=0){assert.equal(command(g,p,c),undefined)}
function advance(g,n){for(let i=0;i<n;i++)tick(g)}
function until(g,check,max=1200){
  for(let n=0;n<max&&!check();n++)tick(g)
  assert.ok(check(),'Condition missed at tick '+g.tick)
}
function build(g,pid=0){
  const worker=get(g,'worker',pid),tc=get(g,'keep',pid)
  if(g.players[pid].age<2){
    // Take the Summit Dojo so passive income doesn't mask costs.
    issue(g,{kind:'train',type:'age',id:tc.id,branch:1},pid)
    advance(g,TYPES.age.time)
  }
  for(let y=-6;y<=6;y++)for(let x=-6;x<=6;x++){
    const site={x:tc.x+x,y:tc.y+y}
    if(!canBuild(g,pid,'market',site.x,site.y))continue
    const id=g.next
    issue(g,{kind:'build',type:'market',ids:[worker.id],...site},pid)
    until(g,()=>g.ids[id].progress===1)
    return g.ids[id]
  }
  assert.fail('No space for market')
}
function discover(g,target){
  issue(g,{kind:'move',...point(target),ids:[get(g,'scout').id]})
  until(g,()=>vision(g,0)[cell(target)]===2)
}
function train(g,market){
  const id=g.next
  issue(g,{kind:'train',type:'trader',id:market.id},market.p)
  advance(g,TYPES.trader.time)
  return g.ids[id]
}
const send=(e,target)=>({kind:'target',ids:[e.id],target:target.id})

test('three scouted trade destinations fit every map and seat count without obstacles or starting vision',()=>{
  for(const map of maps)for(let n=2;n<=6;n++)for(const seed of [1,42,2147483646]){
    const g=match(map,n,seed)
    const label=map+' '+n+' seats, seed '+seed
    assert.deepEqual(posts(g).map(e=>e.id),[1100001,1100002,1100003],label)
    const reachable=new Set([cell(get(g,'scout'))])
    for(const i of reachable)for(const j of [i+1,i-1,i+80,i-80]){
      if(j>=0&&j<6400&&Math.abs(i%80-j%80)<=1&&!g.blocked[j])reachable.add(j)
    }
    for(const t of posts(g)){
      assert.equal(t.p,-1)
      assert.equal(g.ids[t.id],t)
      assert.ok(g.masks.every(m=>m[cell(t)]===0),label)
      assert.ok(reachable.has(cell(t)),label)
      assert.equal(g.tiles[cell(t)],'grass')
      assert.ok(g.starts.every(s=>dist(t,s)>=16),label)
      assert.ok(posts(g).every(s=>s===t||dist(t,s)>=20),label)
      assert.ok(g.entities.every(e=>e===t||dist(t,e)>=2),label)
      assert.ok(Math.min(t.x,t.y,80-t.x,80-t.y)<11,label)
    }
    assert.ok(g.entities.filter(e=>e.type==='scout').every(s=>reachable.has(cell(s))),label)
  }
})

test('markets require Age II, train paid traders, and can rally them onto recurring post routes',()=>{
  for(const map of maps){
    const g=match(map),p=g.players[0],tc=get(g,'keep'),w=get(g,'worker')
    assert.ok(command(g,0,{kind:'build',type:'market',ids:[w.id],x:tc.x,y:tc.y+6}))
    assert.ok(command(g,0,{kind:'train',type:'trader',id:tc.id}))
    const market=build(g),partner=posts(g)[0]
    assert.deepEqual([p.food,p.gold],[1500-TYPES.age.food-90,1500-TYPES.age.gold-20])
    const rally={kind:'rally',id:market.id,...point(partner),target:partner.id}
    assert.ok(command(g,0,rally))
    discover(g,partner)
    issue(g,rally)
    assert.ok(command(g,0,send(w,partner)))
    const {food,gold:beforeTraining,pop}=p
    const trader=train(g,market)
    assert.equal(p.pop,pop+1)
    assert.equal(p.food,food-65)
    assert.equal(p.gold,beforeTraining-25)
    const gold=p.gold
    assert.equal(trader.home,market.id)
    assert.equal(trader.order.kind,'trade')
    const value=tradeGold(market,partner,p.age)
    assert.equal(trader.order.gold,value)
    until(g,()=>trader.order?.returning)
    assert.equal(p.gold,gold)
    issue(g,send(trader,partner))
    assert.ok(trader.order.returning)
    until(g,()=>p.gold>gold)
    assert.equal(p.gold,gold+value)
    assert.equal(trader.order.returning,false)
    until(g,()=>p.gold>gold+value)
    assert.equal(p.gold,gold+2*value)
    assert.equal(partner.amount,1)
  }
})

test('farther markets pay more, adjacent stalls cannot farm credit, Age III increases the actual delivery',()=>{
  const home={x:10,y:10}
  assert.equal(tradeGold(home,{x:12,y:12},2),0)
  assert.ok(tradeGold(home,{x:65,y:12},2)>tradeGold(home,{x:20,y:12},2))
  const g=match(),p=g.players[0],market=build(g),trader=train(g,market),[post]=posts(g)
  assert.ok(command(g,0,send(trader,post)))
  discover(g,post)
  const amount=tradeGold(market,post,2)
  issue(g,{kind:'train',type:'age3',id:get(g,'keep').id})
  advance(g,TYPES.age3.time)
  const gold=p.gold
  issue(g,{...send(trader,post),gold:9999999,home:post.id,returning:true})
  assert.equal(trader.order.gold,amount*1.5)
  assert.equal(trader.order.returning,false)
  until(g,()=>p.gold>gold)
  assert.equal(p.gold,gold+amount*1.5)
})

test('queued moves wait for one complete round trip, cancellation and destroyed markets do not pay',()=>{
  const g=match(),p=g.players[0],market=build(g),trader=train(g,market),[post]=posts(g)
  discover(g,post)
  const value=tradeGold(market,post,2),gold=p.gold
  issue(g,send(trader,post))
  issue(g,{kind:'move',ids:[trader.id],x:15,y:22,append:true})
  until(g,()=>trader.order?.kind==='move')
  assert.equal(p.gold,gold+value)
  issue(g,send(trader,post))
  until(g,()=>trader.order?.returning)
  issue(g,{kind:'stop',ids:[trader.id]})
  advance(g,400)
  assert.equal(p.gold,gold+value)
  issue(g,send(trader,post))
  until(g,()=>trader.order?.returning)
  market.hp=0
  advance(g,3)
  assert.equal(trader.order,null)
  assert.equal(p.gold,gold+value)
  assert.ok(command(g,0,send(trader,post)))
  const next=build(g)
  const afterRebuild=gold+value-20
  assert.equal(p.gold,afterRebuild)
  issue(g,send(trader,post))
  assert.equal(trader.home,next.id)
  until(g,()=>p.gold>afterRebuild)
  assert.equal(p.gold,afterRebuild+tradeGold(next,post,2))
})

test('completed teammate markets support a round trip, enemy markets and your own market do not',()=>{
  const g=match('valley',4,42,'2v2'),p=g.players[0]
  const home=build(g),partner=build(g,1),enemy=build(g,2)
  const trader=train(g,home)
  assert.equal(g.players[1].team,p.team)
  assert.notEqual(g.players[2].team,p.team)
  assert.ok(command(g,0,send(trader,home)))
  g.masks[0][cell(enemy)]=2
  assert.ok(command(g,0,send(trader,enemy)))
  partner.progress=.5
  assert.ok(command(g,0,send(trader,partner)))
  partner.progress=1
  const gold=p.gold
  issue(g,send(trader,partner))
  until(g,()=>trader.order?.returning)
  assert.equal(p.gold,gold)
  until(g,()=>p.gold>gold)
  assert.equal(p.gold,gold+tradeGold(home,partner,p.age))
  partner.hp=0
  advance(g,3)
  assert.equal(trader.order,null)
})

test('a queued trade follows a waypoint, starts on a mixed selection, and can be replaced safely',()=>{
  const g=match(),market=build(g),t=train(g,market),w=get(g,'worker'),[post]=posts(g)
  discover(g,post)
  issue(g,{kind:'move',ids:[t.id],x:15,y:22})
  issue(g,{...send(t,post),ids:[t.id,w.id],append:true})
  assert.equal(t.pending.length,1)
  assert.equal(w.pending.length,0)
  until(g,()=>t.order?.kind==='trade')
  assert.equal(t.order.target,post.id)
  issue(g,{kind:'stop',ids:Array(200).fill(t.id)})
  assert.equal(t.order,null)
  assert.ok(command(g,0,{kind:'stop',ids:Array(201).fill(t.id)}))
})

test('traders cannot fight or rally to an enemy and stay home when a partner falls during training',()=>{
  const g=match('valley',4,42,'2v2'),market=build(g),ally=build(g,1),foe=build(g,2)
  g.masks[0][cell(foe)]=2
  const rally=t=>({kind:'rally',id:market.id,...point(t),target:t.id})
  assert.ok(command(g,0,rally(foe)))
  issue(g,rally(ally))
  ally.hp=0
  const trader=train(g,market)
  assert.equal(trader.order,null)
  const enemy=get(g,'worker',2)
  Object.assign(trader,{x:35.5,y:38.5})
  Object.assign(enemy,{x:36,y:38.5,order:null,stun:200})
  advance(g,3)
  assert.ok(command(g,0,send(trader,enemy)))
  assert.ok(command(g,0,{...send(trader,enemy),append:true}))
  for(const kind of ['hold','patrol','attackMove']){
    issue(g,{kind,ids:[trader.id],x:37,y:38})
    advance(g,24)
    assert.equal(trader.hit,-100)
    assert.equal(enemy.hp,enemy.maxHp)
  }
  const tc=get(g,'keep'),p=g.players[0],{reserved,food,gold}=p
  issue(g,{kind:'train',id:tc.id,type:'age3'})
  issue(g,{kind:'cancel',id:tc.id})
  assert.deepEqual([p.food,p.gold,p.reserved],[food,gold,reserved])
})
