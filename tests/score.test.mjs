import test from 'node:test'
import assert from 'node:assert/strict'
import {playerScore} from '../public/game/score.js'
import {counters} from '../public/game/results-data.js'

test('live scores include all income, combat, research, population and age, and ignore spending',()=>{
 const p={age:1,buildings:0,kills:0,pop:6,food:500},r=counters(p)
 assert.equal(playerScore(p,r),30)
 Object.assign(r,{food:205,wood:20,gold:60,stone:15,trade:50,bonus:40,stolen:25})
 assert.equal(playerScore(p,r),71)
 Object.assign(p,{food:0,kills:3,buildings:1,age:2,pop:4})
 Object.assign(r,{upgrades:1,completed:2})
 assert.equal(playerScore(p,r),206)
 assert.equal(playerScore({age:2,buildings:1},{earned:415,pop:4,kills:3,upgrades:1,completed:2}),206)
})
