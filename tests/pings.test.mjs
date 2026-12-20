import test from 'node:test'
import assert from 'node:assert/strict'
import { direction, miniPercent, onMap } from '../public/game/pings.js'

test('quick pings tolerate small movements, then choose the dominant direction',()=>{
  assert.equal(direction(12,12),'attention')
  assert.equal(direction(20,-4),'attack')
  assert.equal(direction(-85,40),'defend')
  assert.equal(direction(-8,54),'gather')
  assert.equal(direction(1,-60),'attention')
})

test('a map ping must land within the battlefield',()=>{
  for(const [x,y] of [[0,0],[79.999,79.999],[40.25,10]])assert.ok(onMap({x,y}))
  for(const [x,y] of [[0,-1],[80,0],[50,80],[NaN,0],[0,Infinity],['5',5]])assert.ok(!onMap({x,y}))
})

test('minimap pins line up with the inverse world.miniPoint projection at different sizes',()=>{
  for(const [w,h] of [[288,134],[200,108]])for(const [x,y] of [[0,0],[29.75,4],[40,40],[79,0],[0,79],[79,79]]){
    const {left,top}=miniPercent({x,y})
    const a=(5+(w-10)*parseFloat(left)/100-w/2)*160/(w-10)
    const b=(h-10)*parseFloat(top)/100*160/(h-10)
    assert.ok(Math.abs((a+b)/2-x)<1e-8)
    assert.ok(Math.abs((b-a)/2-y)<1e-8)
  }
})
