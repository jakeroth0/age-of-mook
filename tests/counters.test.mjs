import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, vision, POWERS, statsFor } from '../public/game/sim.js'

const clans=Object.keys(POWERS)
assert.equal(clans.length,7)
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)

// Use the two starting scouts as clean unit records, rebuilding each one's
// type, age and full health from the live clan stats. Keep both Town Centers
// intact at their original corners. Only the duelists are on the Drillfield.
const arena=createGame({
  seed:42,map:'campus',
  players:[0,1].map(id=>({name:'Player '+id,faction:'mooks',bot:false}))
})
arena.entities=arena.entities.filter(e=>e.type==='scout'||e.type==='keep')
arena.ids=Object.fromEntries(arena.entities.map(e=>[e.id,e]))
for(const p of arena.players)p.pop=1

function duel(side0,side1,age,gap){
  const g=structuredClone(arena)
  const units=[side0,side1].map(([faction,type],p)=>{
    Object.assign(g.players[p],{faction,age})
    const e=g.entities.find(e=>e.p===p&&e.type==='scout')
    const stats=statsFor(g.players[p],type)
    assert.equal(stats.kind,'unit')
    const x=40.5+(p===0?-1:1)*gap/2
    Object.assign(e,{faction,type,age,hp:stats.hp,maxHp:stats.hp,x,y:40.5,stun:3})
    assert.equal(g.blocked[cell(e)],0)
    return e
  })
  // Hold both until vision refreshes. Issue reciprocal attacks at the same
  // game tick so neither side receives an uncontested opening due to fog.
  for(let i=0;i<3;i++)tick(g)
  for(const e of units){
    const other=units[1-e.p]
    assert.equal(vision(g,e.p)[cell(other)],2)
    assert.equal(command(g,e.p,{kind:'target',ids:[e.id],target:other.id}),undefined)
  }
  for(let i=0;i<300&&units.every(e=>e.hp>0);i++)tick(g)
  for(const b of g.entities.filter(e=>e.type==='keep'))assert.equal(b.hit,-100)
  return units.map(e=>e.hp)
}

function verifyCounter(counter,opponent,age,gap){
  test('Age '+age+': '+counter+' defeats '+opponent+' across '+clans.length**2+' clan pairs in both seat orders',()=>{
    const failures=[]
    for(const a of clans)for(const b of clans){
      const left=[a,counter],right=[b,opponent]
      // Reverse unit processing order and approach direction together.
      for(const reversed of [false,true]){
        const hp=reversed?duel(right,left,age,gap).reverse():duel(left,right,age,gap)
        if(!(hp[0]>0&&hp[1]===0)){
          failures.push(a+' vs '+b+' ('+(reversed?'second':'first')+' seat), final HP '+hp.join(' / '))
        }
      }
    }
    assert.equal(failures.length,0,failures.join('\n'))
  })
}

for(const age of [1,2,3]){
  verifyCounter('spear','rider',age,6)
  verifyCounter('rider','archer',age,6)
  verifyCounter('archer','spear',age,6)
  if(age>=2)verifyCounter('rider','siege',age,8)
}
