import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {drawSpell,drawWard} from '../public/game/spell-fx.js'
import {CARDS} from '../public/game/cards.js'

test('every card has a distinct, repeatable on-field cue with no residual canvas state',()=>{
  const c=createCanvas(420,260).getContext('2d')
  c.translate(210,130)
  const draw=(id,t)=>{
    c.clearRect(-210,-130,420,260)
    drawSpell(c,id,t,CARDS[id].radius*Math.hypot(33,33),17/33,1)
    assert.equal(c.globalAlpha,1)
    assert.equal(c.globalCompositeOperation,'source-over')
    return c.canvas.toBuffer('image/png')
  }
  const frames=new Set()
  CARDS.forEach((card,id)=>{
    const frame=draw(id,.5)
    assert.deepEqual(draw(id,.5),frame)
    assert.notDeepEqual(draw(id,0),frame)
    assert.notDeepEqual(draw(id,.8),frame)
    frames.add(frame.toString('base64'))
  })
  assert.equal(frames.size,CARDS.length)
  drawWard(c,Object.freeze({id:7}),1.5,43)
  assert.equal(c.globalAlpha,1)
})
