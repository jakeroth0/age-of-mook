import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {createCanvas,loadImage,Path2D} from '@napi-rs/canvas'
import {ARMIES,PALETTE} from '../public/game/colors.js'
import {realmFrames} from '../public/game/realm-frames.js'
import {installRealms} from '../public/game/realms.js'
import {drawSprite} from '../public/game/sprites.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.Path2D=Path2D
installRealms(await loadImage(new URL('../public/realms.webp',import.meta.url)))
const clans=Object.keys(ARMIES)
const c=createCanvas(220,220).getContext('2d')
function pixels(type,faction,color,progress=1){
  c.resetTransform();c.clearRect(0,0,220,220);c.translate(110,170)
  drawSprite(c,{type,faction,progress,id:12,age:4,hit:-100,queue:[]},color,0,false,0)
  return c.getImageData(0,0,220,220).data
}
const digest=p=>createHash('sha256').update(p).digest('hex')
test('all 16 building types and four barriers retain distinct clan art with identical cloth',()=>{
  assert.deepEqual(Object.keys(realmFrames),clans)
  const kinds=Object.keys(realmFrames.mooks)
  assert.equal(kinds.length,16)
  for(const type of [...kinds,'wall','palisade','gate','stonegate']){
    for(const clan of clans)assert.deepEqual(Object.keys(realmFrames[clan]),kinds)
    const set=new Set(clans.map(f=>digest(pixels(type,f,PALETTE[2]))))
    assert.equal(set.size,clans.length,type)
  }
})
test('switching sides restores the exact local colors, including in construction previews',()=>{
  for(const type of ['school','castle','monastery','keep','house','wall']){
    for(const progress of [.48,1]){
      const dyes=PALETTE.map(color=>pixels(type,'mooks',color,progress))
      assert.equal(new Set(dyes.map(digest)).size,PALETTE.length,type)
      assert.equal(digest(pixels(type,'mooks',PALETTE[0],progress)),digest(dyes[0]))
      for(let i=3;i<dyes[0].length;i+=4){
        if(dyes[0][i]!==dyes[3][i])assert.fail(type+' changed its outline')
      }
    }
  }
})
