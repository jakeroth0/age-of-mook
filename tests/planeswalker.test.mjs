import test from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,place,statsFor,tick,updateSight} from '../public/game/sim.js'
import {stateDigest} from '../public/game/network.js'

const battle=()=>createGame({map:'valley',seed:42,players:[{faction:'husky'},{faction:'burd'}]})
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}

test('only Husky can train a Planeswalker at a finished Age II monastery',()=>{
  const g=battle(),p=g.players[0]
  const monastery=place(g,'monastery',0,14.5,20.5)
  const other=place(g,'monastery',1,65.5,59.5)
  const train=b=>command(g,b.p,{kind:'train',id:b.id,type:'planeswalker'})
  assert.match(train(monastery),/Age II/)
  p.age=g.players[1].age=2
  assert.match(train(other),/Only Husky/)
  assert.match(train(place(g,'range',0,9.5,21.5)),/Cannot train/)
  const before=[p.food,p.gold,p.reserved]
  assert.equal(train(monastery),undefined)
  assert.deepEqual([p.food,p.gold,p.reserved],[before[0]-85,before[1]-90,1])
  assert.equal(command(g,0,{kind:'cancel',id:monastery.id,type:'planeswalker'}),undefined)
  assert.deepEqual([p.food,p.gold,p.reserved],before)
  assert.equal(train(monastery),undefined)
  advance(g,159)
  assert.equal(monastery.queue[0].left,1)
  tick(g)
  const recruit=g.entities.find(e=>e.variant==='planeswalker')
  const stats=statsFor(recruit)
  assert.deepEqual([recruit.type,recruit.hp,stats.range,stats.damage,stats.delay],['archer',85,6.2,18,20])
  assert.deepEqual([p.pop,p.reserved],[7,0])
})

function shot({x=25.5,y=14.5,dx=2,dy=0,kind='worker',unit='planeswalker',block}={}){
  const g=battle()
  g.players[0].age=2
  const caster=place(g,unit,0,x,y)
  const target=place(g,kind,1,x+dx,y+dy)
  target.hp=target.maxHp=600
  block?.(g)
  updateSight(g)
  assert.equal(command(g,0,{kind:'target',target:target.id,ids:[caster.id]}),undefined)
  tick(g)
  return {g,caster,target}
}

test('the pulse leaves from the original tile, then a two-tile blink waits twelve seconds to recharge',()=>{
  const {g,caster,target}=shot({dx:3})
  const pulse=g.fx.find(f=>f.sourceId===caster.id)
  assert.deepEqual([pulse.type,pulse.x,pulse.y,pulse.targetId],['pulse',25.5,14.5,target.id])
  assert.deepEqual([target.hp,caster.x,caster.y,caster.lastBlink],[582,23.5,14.5,1])
  target.x=25.5
  advance(g,119)
  assert.equal(caster.x,23.5)
  assert.equal(caster.lastBlink,1)
  tick(g)
  assert.equal(caster.x,21.5)
  assert.equal(caster.lastBlink,121)
  const digest=stateDigest(g)
  caster.lastBlink--
  assert.notEqual(stateDigest(g),digest)
})

test('a blink cannot cross a wall, water, a blocked diagonal corner or a map boundary',()=>{
  for(const setting of [
    {block:g=>place(g,'wall',1,24.5,14.5)},
    {block:g=>{g.blocked[14*80+23]=1;g.tiles[14*80+23]='water'}},
    {dx:1,dy:1,block:g=>place(g,'wall',1,24.5,14.5)},
    {x:1.5}
  ]){
    const {caster,target}=shot(setting)
    assert.equal(target.hp,582)
    assert.equal(caster.lastBlink,undefined)
    assert.deepEqual([caster.x,caster.y],[setting.x??25.5,14.5])
  }
})

test('only a close troop triggers a blink, ordinary Husky archers keep their disc attacks',()=>{
  for(const args of [{dx:3.01},{kind:'house'},{unit:'archer'}]){
    const {caster,g}=shot(args)
    assert.equal(caster.lastBlink,undefined)
    assert.equal(caster.x,25.5)
    assert.equal(g.fx.find(f=>f.sourceId===caster.id).type,args.unit?'disc':'pulse')
  }
})
