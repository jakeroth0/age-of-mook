import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {drawPennant} from '../public/game/fabric.js'
import {drawPayload} from '../public/game/munitions.js'
import {installMuster,paintMuster} from '../public/game/muster.js'
import {spriteSize} from '../public/game/sprites.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
installMuster(await loadImage(new URL('../public/muster.webp',import.meta.url)))

function render(paint){
  const c=createCanvas(256,256).getContext('2d')
  c.translate(128,160)
  c.scale(3,3)
  const before=c.getTransform()
  paint(c)
  assert.deepEqual(c.getTransform(),before)
  const pixels=Buffer.from(c.getImageData(0,0,256,256).data)
  assert.ok(pixels.some(Boolean))
  return pixels
}
test('Pride stripes stay constant while the standard cloth takes the player dye',()=>{
  const flag=(dye,pride)=>render(c=>drawPennant(c,dye,-14,0,27,13,20,{pride}))
  const a='#1543c9',b='#b33b0c'
  assert.deepEqual(flag(a,true),flag(b,true))
  assert.ok(!flag(a,false).equals(flag(b,false)))
  assert.ok(!flag(a,false).equals(flag(a,true)))
})
test('Only the Age III and IV Heron bombard uses the large cannon silhouette',()=>{
  const cannon=(faction,age)=>spriteSize({type:'siege',faction,age})
  const early=cannon('mooks',2),large=cannon('mooks',3)
  assert.ok(large.width>=1.5*early.width&&large.height>=1.5*early.height)
  assert.deepEqual(cannon('mooks',4),large)
  assert.deepEqual(cannon('mooch',4),early)
})
test('All four bagel recipes are distinct and repeatable',()=>{
  const bake=index=>render(c=>drawPayload(c,'bagel',.2,index))
  const batches=[0,1,2,3].map(bake)
  for(const [index,art] of batches.entries()){
    assert.ok(art.equals(bake(index+4)))
    assert.equal(art[4*(160*256+128)+3],0)
    assert.equal(batches.filter(other=>art.equals(other)).length,1)
  }
})
test('Trader cargo follows the return leg and never leaks into an empty cart',()=>{
  for(const artPose of [0,1]){
    const cart=returning=>render(c=>paintMuster(c,{type:'trader',faction:'mooks',
      hit:-10,artPose,order:{returning}},'#a3e635',0,false,0))
    const empty=cart(false)
    assert.ok(!empty.equals(cart(true)))
    assert.ok(empty.equals(cart(false)))
  }
})
