import { test } from 'node:test'
import assert from 'node:assert/strict'
import { compareDuel } from '../public/game/duel.js'
import { createGame, statsFor, TYPES } from '../public/game/sim.js'

const spear = Object.freeze({ type:'spear', faction:'mooks' })
const rider = Object.freeze({ type:'rider', faction:'burd' })
const melee = Object.freeze({ left:spear, right:rider, age:2 })

test('the lab resolves repeatable counter fights in both seat orders', () => {
  for (const age of [1,2,3,4]) {
    const pairs = [
      [spear, rider],
      [rider, {type:'archer', faction:'salmon'}],
      [{type:'archer', faction:'husky'}, spear]
    ]
    if (age >= 2) pairs.push([rider, {type:'siege', faction:'mooks'}])
    for (const [a,b] of pairs) for (const [left,right] of [[a,b],[b,a]]) {
      const args = {left,right,age,values:{}}
      const {stock,tuned} = compareDuel(args)
      assert.deepEqual(tuned, stock)
      assert.deepEqual(compareDuel(args).stock, stock)
      assert.equal(stock.winner, left === a ? 'left' : 'right')
      assert.equal(stock.leftMax, statsFor({...left,age}).hp)
      assert.equal(stock.rightMax, statsFor({...right,age}).hp)
      assert.ok(stock.seconds > 0 && stock.seconds < 120)
      assert.equal(stock.leftHp === 0, stock.winner === 'right')
      assert.equal(stock.rightHp === 0, stock.winner === 'left')
    }
  }
})

test('a 25% spear health preset flips the duel without changing later stock duels or live games', () => {
  const match = createGame({players:[spear,rider],map:'campus',seed:42})
  const before = structuredClone(match)
  const defaults = structuredClone(TYPES)
  const original = compareDuel(melee)
  const values = Object.freeze({'spear.hp':25, 'rider.speed':125})
  const {stock,tuned} = compareDuel({...melee,values})
  assert.deepEqual(stock, original.stock)
  assert.equal(stock.winner, 'left')
  assert.equal(tuned.winner, 'right')
  assert.equal(tuned.leftHp, 0)
  assert.equal(tuned.leftMax, Math.round(stock.leftMax / 4))
  assert.equal(tuned.rightMax, stock.rightMax)
  assert.deepEqual(compareDuel({...melee,values}), {stock,tuned})
  assert.deepEqual(compareDuel(melee), original)
  assert.deepEqual(TYPES, defaults)
  assert.deepEqual(match, before)
})

test('slow, low damage scouts can draw at the two-minute safety limit', () => {
  const left = { type:'scout', faction:'mooch' }
  const right = { type:'scout', faction:'mooks' }
  const values = {'scout.hp':250, 'scout.damage':25, 'scout.delay':250}
  const {stock,tuned} = compareDuel({left,right,age:1,values})
  assert.ok(stock.seconds < 120)
  assert.equal(tuned.seconds, 120)
  assert.equal(tuned.winner, 'draw')
  assert.ok(tuned.leftHp > 0 && tuned.rightHp > 0)
})

test('unsupported units, clans and ages cannot enter the duel', () => {
  assert.throws(() => compareDuel({...melee,left:{...spear,type:'worker'}}), RangeError)
  assert.throws(() => compareDuel({...melee,right:{...rider,faction:'constructor'}}), RangeError)
  assert.throws(() => compareDuel({...melee,age:5}), RangeError)
})
