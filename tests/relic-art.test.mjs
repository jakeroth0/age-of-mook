import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {createGame} from '../public/game/sim.js'
import {createWorld} from '../public/game/world.js'
import {installMuster} from '../public/game/muster.js'
import {installRelic} from '../public/game/relic-art.js'
import {drawSprite,spriteSize} from '../public/game/sprites.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.window={devicePixelRatio:1}
const asset=name=>readFileSync(new URL('../'+name,import.meta.url))
installMuster(await loadImage(asset('public/muster.webp')))
installRelic(await loadImage(asset('public/relic.webp')))

test('the pickup is anchored below monk height and matches the native layer across time and dyes',()=>{
  const actor={type:'relic',id:42}
  const art=(time,color)=>{
    const c=createCanvas(48,46).getContext('2d')
    c.setTransform(2,0,0,2,24,33)
    drawSprite(c,actor,color,time)
    return Buffer.from(c.getImageData(0,0,48,46).data)
  }
  const map=art(0,'#974be3')
  assert.deepEqual(map,art(1.5,'#73aa43'))
  assert.ok(spriteSize(actor).height<spriteSize({type:'monk'}).height*.7)
  const file=asset('native/assets/atlas/relic.bin')
  assert.deepEqual([0,2,4,6,8].map(i=>file.readUInt16LE(i)),[970,48,46,24,33])
  const diff=map.reduce((sum,v,i)=>sum+Math.abs(file[i+13]-v),0)
  assert.ok(diff/map.length<2,'Rebuild with node native/tools/relic.mjs')
})

test('ground relics stay easy to click without the tall halo at every zoom',()=>{
  const display=(w,h)=>Object.assign(createCanvas(w,h),{clientWidth:w,clientHeight:h})
  const world=createWorld(display(640,360),display(144,98))
  const g=createGame({seed:4,map:'valley',players:[{faction:'josh'},{faction:'burd'}]})
  const can=g.entities.find(e=>e.type==='relic')
  g.entities=[can]
  g.winner=0
  for(const zoom of [.35,1,2.6]){
    Object.assign(world.camera,{x:can.x,y:can.y,zoom})
    world.draw(g,0,{selected:[can.id],alpha:1})
    const {x,y}=world.screen(can.x,can.y)
    assert.equal(world.hit(x+12,y-7.5*zoom),can)
    assert.equal(world.hit(x,y),can)
    assert.equal(world.hit(x,y-52*zoom-10),null)
  }
})

test('a carried or stored can appears only on the corresponding monk or monastery',()=>{
  function paint(e){
    const c=createCanvas(300,300).getContext('2d')
    c.translate(150,250);c.scale(2,2)
    drawSprite(c,{...e,progress:1,id:1,hit:-100},'#974be3')
    return Buffer.from(c.getImageData(0,0,300,300).data)
  }
  for(const flip of [false,true]){
    const monk={type:'monk',flip}
    assert.notDeepEqual(paint(monk),paint({...monk,carrying:true}))
  }
  const home={type:'monastery'}
  assert.notDeepEqual(paint(home),paint({...home,relics:1}))
  assert.notDeepEqual(paint({...home,relics:1}),paint({...home,relics:3}))
})
