import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {ARMIES,PALETTE} from '../public/game/colors.js'
import {frames} from '../public/game/frames.js'
import {installMuster,frameFor,paintMuster} from '../public/game/muster.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
installMuster(await loadImage(readFileSync(new URL('../public/muster.webp',import.meta.url))))

// Sample the hairline through the cheek in each original tile. The second
// step uses the idle painting. Keep the clothing and sky out of these crops.
const face={worker:[24,4],worker1:[21,3],worker3:[40,5],worker4:[35,16]}

function worker(faction,artPose,color){
  const e={type:'worker',faction,artPose}
  const key=frameFor(e,artPose)
  const [,,w,h,ax,ay]=frames[key]
  const [x,y]=face[key]
  const c=createCanvas(w,h).getContext('2d')
  c.translate(ax,ay)
  c.scale(3,3)
  assert.ok(paintMuster(c,e,color,0,false,0))
  const sample=(...rect)=>Buffer.from(c.getImageData(...rect).data).toString('hex')
  return {head:sample(x,y,7,7),uniform:sample(0,Math.floor(h/2),w,10)}
}

test('a cached worker keeps the clan face through all poses and player colors',()=>{
  for(let pose=0;pose<=4;pose++){
    const faces=new Set()
    for(const clan of Object.keys(ARMIES)){
      const first=worker(clan,pose,PALETTE[0])
      faces.add(first.head)
      for(const dye of PALETTE.slice(1)){
        const other=worker(clan,pose,dye)
        assert.equal(other.head,first.head,clan+' face changed with dye on pose '+pose)
        assert.notEqual(other.uniform,first.uniform,clan+' uniform lost dye on pose '+pose)
      }
    }
    assert.equal(faces.size,6,'clans sharing one color must keep six faces on pose '+pose)
  }
})
