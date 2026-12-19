import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, vision, TYPES, POWERS } from '../public/game/sim.js'

const formats={'2v2':[1,2,1,2],'3v3':[1,2,2,1,2,1],'2v2v2':[3,2,1,2,3,1]}
const get=(g,p,type='scout')=>g.entities.find(e=>e.p===p&&e.type===type)
const tile=e=>Math.floor(e.x)+80*Math.floor(e.y)
const point=({x,y})=>({x,y})
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const issue=(g,p,c)=>assert.equal(command(g,p,c),undefined)
function match(faction='mooch',format='2v2',sides=formats[format]){
  // Keep identical clans on both sides so faction equality cannot stand in for team identity.
  const players=sides.map((team,i)=>({team,name:'P'+i,faction,bot:false}))
  const g=createGame({format,players,seed:42,map:'campus'})
  for(const p of g.players){
    issue(g,p.id,{kind:'stop',ids:g.entities.filter(e=>e.p===p.id&&e.type==='worker').map(e=>e.id)})
  }
  return g
}

test('every team receives only its own side’s current sight and remembers allied exploration',()=>{
  for(const [format,sides] of Object.entries(formats)){
    const g=match('husky',format)
    assert.deepEqual(g.players.map(p=>p.team),sides)
    for(const p of g.players)for(const q of g.players){
      assert.equal(vision(g,p.id)[tile(g.starts[q.id])],p.team===q.team?2:0,format)
    }
    const buddy=sides.lastIndexOf(sides[0]),scout=get(g,buddy),start=point(scout),middle={x:40.5,y:40.5}
    issue(g,buddy,{kind:'move',ids:[scout.id],...middle})
    advance(g,140)
    for(const p of g.players)assert.equal(vision(g,p.id)[tile(middle)],p.team===sides[0]?2:0,format)
    issue(g,buddy,{kind:'move',ids:[scout.id],...start})
    advance(g,140)
    for(const p of g.players)assert.equal(vision(g,p.id)[tile(middle)],p.team===sides[0]?1:0,format)
  }
})

test('allied orders cannot take control, steal resources, or target friends immediately or in a queue',()=>{
  const g=match(),mine=get(g,0),ally=get(g,2),tc=get(g,2,'keep')
  assert.ok(command(g,0,{kind:'move',ids:[ally.id],x:40,y:40}))
  assert.ok(command(g,0,{kind:'train',id:tc.id,type:'worker'}))
  assert.ok(command(g,0,{kind:'rally',id:tc.id,x:43,y:32}))
  assert.ok(command(g,0,{kind:'stop',ids:[ally.id]}))
  const attack={kind:'target',ids:[mine.id],target:ally.id}
  assert.ok(command(g,0,attack))
  issue(g,0,{kind:'move',ids:[mine.id,ally.id],x:37,y:36})
  assert.ok(command(g,0,{...attack,append:true}))
  assert.equal(mine.pending.length,0)
  assert.equal(ally.order,null)
  assert.equal(tc.queue.length,0)
  assert.equal(tc.rally,undefined)
  Object.assign(mine,{x:35.5,y:39.5})
  Object.assign(ally,{x:36.5,y:39.5})
  const food=g.players.map(p=>p.food)
  for(const kind of ['stop','hold','patrol','attackMove']){
    issue(g,0,{kind,ids:[mine.id],x:37.5,y:39.5})
    advance(g,25)
    assert.equal(mine.hit,-100)
    assert.equal(ally.hit,-100)
    assert.equal(ally.hp,ally.maxHp)
  }
  assert.deepEqual(g.players.map(p=>p.food),food)
})

test('automated Town Center fire ignores a closer ally and still defends against an approaching rival',()=>{
  const g=match('husky'),tc=get(g,0,'keep'),ally=get(g,2),enemy=get(g,1)
  Object.assign(ally,{x:tc.x+3,y:tc.y,stun:90})
  Object.assign(enemy,{x:tc.x+6,y:tc.y,stun:90})
  advance(g,16)
  assert.equal(ally.hp,ally.maxHp)
  assert.ok(enemy.hp<enemy.maxHp)
})

test('teammate scouting makes a spell legal without exposing teammates to damage, movement or stun',()=>{
  for(const faction of Object.keys(POWERS)){
    const g=match(faction),ally=get(g,2),enemy=get(g,1)
    const aim={kind:'power',x:40.5,y:40.5}
    assert.ok(command(g,0,aim))
    Object.assign(ally,{x:39.5,y:40.5,hp:70,stun:3})
    Object.assign(enemy,{x:41.5,y:40.5,hp:70,stun:3})
    advance(g,3)
    const before=structuredClone(ally)
    issue(g,0,aim)
    assert.deepEqual(ally,before,faction)
    if(faction==='josh'){
      assert.equal(enemy.hp,70)
      assert.equal(enemy.hasteUntil,undefined)
    }else{
      assert.ok(enemy.hp<70||enemy.stun>0,faction)
    }
  }
})

test('catapult splash hits two opponents in a mixed group but leaves the ally unscathed',()=>{
  const g=match('husky'),p=g.players[0],tc=get(g,0,'keep')
  Object.assign(p,{food:1200,gold:1200,wood:1200})
  issue(g,0,{kind:'train',id:tc.id,type:'age'})
  advance(g,TYPES.age.time)
  issue(g,0,{kind:'build',type:'workshop',ids:[get(g,0,'worker').id],x:tc.x-4,y:tc.y+7})
  advance(g,200)
  issue(g,0,{kind:'train',id:get(g,0,'workshop').id,type:'siege'})
  advance(g,TYPES.siege.time)
  const siege=get(g,0,'siege'),enemy=get(g,1),other=get(g,3),ally=get(g,2)
  Object.assign(siege,{x:33.5,y:40.5,stun:3})
  Object.assign(enemy,{x:40.5,y:40.5,stun:30})
  Object.assign(other,{x:40.5,y:41.5,stun:30})
  Object.assign(ally,{x:40.5,y:39.5,stun:30})
  advance(g,3)
  issue(g,0,{kind:'target',ids:[siege.id],target:enemy.id})
  tick(g)
  assert.ok(enemy.hp<enemy.maxHp)
  assert.ok(other.hp<other.maxHp)
  assert.equal(ally.hp,ally.maxHp)
})

test('a lost Town Center removes only one player, and the last surviving team wins even with several allies',()=>{
  for(const [format,sides] of Object.entries(formats)){
    const g=match('husky',format),ally=sides.lastIndexOf(sides[0])
    get(g,0,'keep').hp=0
    tick(g)
    assert.equal(g.winner,null)
    assert.equal(g.players[0].dead,true)
    assert.ok(!g.entities.some(e=>e.p===0))
    assert.equal(g.players[ally].dead,false)
    assert.ok(command(g,0,{kind:'surrender'}))
    issue(g,ally,{kind:'move',ids:[get(g,ally).id],x:38,y:38})
    const enemies=g.players.filter(p=>p.team!==sides[0])
    for(const p of enemies){
      assert.equal(g.winner,null,format+' ended too soon')
      issue(g,p.id,{kind:'surrender'})
    }
    assert.notEqual(g.winner,null)
    assert.equal(g.players[g.winner].team,sides[0])
    assert.equal(g.players.filter(p=>!p.dead).length,sides.filter(s=>s===sides[0]).length-1)
    const time=g.tick
    tick(g)
    assert.equal(g.tick,time)
  }
})

test('FFA ignores supplied team IDs and a total wipe remains a draw',()=>{
  const g=match('husky','ffa',[1,1,1,1])
  assert.equal(new Set(g.players.map(p=>p.team)).size,4)
  issue(g,0,{kind:'surrender'})
  issue(g,2,{kind:'surrender'})
  assert.equal(g.winner,null)
  issue(g,1,{kind:'surrender'})
  assert.equal(g.winner,3)
  const draw=match()
  for(const p of draw.players)get(draw,p.id,'keep').hp=0
  tick(draw)
  assert.equal(draw.winner,-1)
})
