import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,place,tick} from '../public/game/sim.js'
import {wallAccess} from '../public/game/wall-builders.js'

const cell=(x,y)=>x+y*80
const spot=(x,y)=>({x:x+.5,y:y+.5})
const advance=g=>{for(let i=0;i<400;i++)tick(g)}

// A north-south obstacle divides the two halves of the proposed wall.
function crossing(){
  const g=createGame({players:[{faction:'husky'},{faction:'burd'}],seed:42})
  g.entities=g.entities.filter(e=>e.p>=0)
  g.ids=Object.fromEntries(g.entities.map(e=>[e.id,e]))
  g.tiles.fill('grass')
  g.blocked.fill(0)
  g.masks[0].fill(2)
  for(let y=0;y<80;y++){
    g.blocked[cell(40,y)]=1
    g.tiles[cell(40,y)]='water'
  }
  const [west,east]=g.entities.filter(e=>e.type==='worker'&&e.p===0)
  Object.assign(west,spot(34,36),{order:null})
  Object.assign(east,spot(46,36),{order:null})
  const line={kind:'build',type:'palisade',ids:[west.id],x:35,y:40,x2:45,y2:40}
  const built=()=>g.entities.filter(e=>e.type==='palisade')
  return {g,p:g.players[0],west,east,line,built}
}

test('a line that would seal the only crossing rejects unreachable paid work before mutating orders',()=>{
  const {g,line}=crossing()
  g.blocked[cell(40,40)]=0
  g.tiles[cell(40,40)]='grass'
  const before=structuredClone(g)
  assert.match(command(g,0,line),/reach/)
  assert.deepEqual(g,before)
})

test('builders on opposite banks finish their own sections and keep Shift waypoints on replay',()=>{
  const {g,p,west,east,line,built}=crossing()
  const before=p.food
  assert.equal(command(g,0,{kind:'move',ids:[west.id],...spot(35,37)}),undefined)
  const peer=structuredClone(g)
  const drag={...line,append:true,ids:[west.id,east.id]}
  for(const game of [g,peer])assert.equal(command(game,0,drag),undefined)
  assert.equal(built().length,10)
  assert.equal(p.food,before-80)
  assert.equal(west.order.kind,'move')
  assert.equal(west.pending.length,5)
  assert.ok(west.pending.every(job=>g.ids[job.target].x<40))
  assert.equal(east.order.kind,'build')
  assert.equal(east.pending.length,4)
  assert.ok([east.order,...east.pending].every(job=>g.ids[job.target].x>41))
  advance(g)
  advance(peer)
  assert.ok(built().every(e=>e.progress===1&&e.hp===e.maxHp))
  assert.ok([west,east].every(w=>!w.order&&!w.pending.length))
  assert.deepEqual(g,peer)
})

test('one villager goes through a friendly gate to finish the far side of a wall',()=>{
  const {g,line,built,west}=crossing()
  g.tiles[cell(40,37)]='grass'
  place(g,'gate',0,40.5,37.5)
  assert.equal(command(g,0,line),undefined)
  advance(g)
  assert.equal(built().length,10)
  assert.ok(built().every(e=>e.progress===1))
  assert.ok(west.x>41)
})

test('the wall preview does not use an unseen blockage to reveal a disconnected bank',()=>{
  const {g,west}=crossing()
  const points=[spot(42,40)]
  assert.match(wallAccess(g,0,[west],points),/reach/)
  g.masks[0][cell(40,30)]=0
  assert.equal(wallAccess(g,0,[west],points),undefined)
})
