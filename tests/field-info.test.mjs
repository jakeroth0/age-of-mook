import test from 'node:test'
import assert from 'node:assert/strict'
import {gatherMeter,shortages} from '../public/game/field-info.js'
import {ageProgress} from '../public/game/battle-hud.js'

test('gathering uses elapsed match ticks and only the latest minute',()=>{
  const read=gatherMeter()
  assert.equal(read(0,{food:0,gold:0}),null)
  assert.equal(read(30,{food:10,gold:5}),null)
  assert.deepEqual(read(60,{food:12,gold:6}),{food:120,gold:60})
  assert.deepEqual(read(660,{food:42,gold:106}),{food:30,gold:100})
  assert.equal(read(20,{food:3,gold:0}),null)
})
test('the order tooltip and advancement dial report individual shortfalls',()=>{
  const price={food:350,gold:200}
  const player={age:1,food:420,gold:159}
  const result=ageProgress({entities:[]},player,()=>price)
  assert.deepEqual(result.missing,[['gold',41]])
  assert.deepEqual(shortages(price,player),result.missing)
  assert.deepEqual(shortages(price,{food:350,gold:200}),[])
})
