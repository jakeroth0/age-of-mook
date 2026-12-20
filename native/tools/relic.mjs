// Standalone relic layer. Refresh with node native/tools/relic.mjs.
import assert from 'node:assert/strict'
import {writeFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {drawCan,drawRelic,installRelic} from '../../public/game/relic-art.js'

const source=await loadImage(fileURLToPath(new URL('../../public/relic.webp',import.meta.url)))
installRelic(source)
const records=[]
function record(id,w,h,x,y,draw){
  const c=createCanvas(w,h).getContext('2d')
  c.setTransform(2,0,0,2,x,y)
  draw(c)
  const pixels=c.getImageData(0,0,w,h).data
  const header=Buffer.alloc(13)
  for(const [i,value] of [id,w,h,x,y].entries())header.writeUInt16LE(value,2*i)
  header[10]=255 // neutral metal and print. No army dye patches.
  assert.ok(pixels.some((v,i)=>i%4===3&&v>200))
  records.push(header,Buffer.from(pixels))
}
record(970,48,46,24,33,drawRelic)
record(971,12,16,6,15,c=>drawCan(c,0,0,7))
const width=2*Math.ceil(40*source.width/source.height)
record(972,width,80,width/2,80,c=>drawCan(c,0,0,40))
const atlas=Buffer.concat(records)
writeFileSync(new URL('../assets/atlas/relic.bin',import.meta.url),atlas)
console.log('Relic ground, carried and HUD sprites',atlas.length,'bytes')
