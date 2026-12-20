import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {createGame} from '../public/game/sim.js'
import {createWear,harvestMemory,settlement} from '../public/game/trails.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const building=(id,x,y,type='house',p=0,progress=1)=>({id,x:x+.5,y:y+.5,hp:90,progress,type,p})
const tile=(x,y)=>80*y+x
function field(...entities){
  return {
    g:{tick:0,entities,ids:Object.fromEntries(entities.map(e=>[e.id,e])),tiles:Array(6400).fill('grass')},
    mask:new Uint8Array(6400).fill(2)
  }
}
const pairs=(g,mask)=>settlement(g,mask).links.map(({a,b})=>[a.id,b.id])

test('no starting roads, even with all bases visible on every map',()=>{
  for(const map of ['campus','woods','pond','valley','river','isles']){
    const players=['josh','husky','salmon','mooch','mooks','burd'].map(faction=>({faction}))
    const g=createGame({map,players,seed:12}),mask=new Uint8Array(6400).fill(2)
    assert.deepEqual(pairs(g,mask),[],map)
    assert.deepEqual(harvestMemory(g)(mask),[],map)
  }
})

test('each foundation links once to the nearest older completed settlement, independent of order',()=>{
  const {g,mask}=field(building(4,14,17),building(1,10,10,'keep'),building(2,18,10),building(3,14,15,'mill',0,.18),
    building(5,14,19,'farm'),building(6,20,19,'gate'),building(7,20,17,'tower',1),building(8,29,17))
  const old=structuredClone(g)
  assert.deepEqual(pairs(g,mask),[[1,2],[1,3]])
  assert.deepEqual(g,old)
  g.entities.reverse()
  assert.deepEqual(pairs(g,mask),[[1,2],[1,3]])
  g.ids[3].progress=1
  assert.deepEqual(pairs(g,mask),[[1,2],[1,3],[3,4]])
})

test('roads never lead into unseen towns or across blocked ground',()=>{
  const {g,mask}=field(building(1,15,15,'keep'),building(2,22,15,'house'))
  assert.deepEqual(pairs(g,mask),[[1,2]])
  for(const i of [15,18,22]){
    mask[tile(i,15)]=1
    assert.deepEqual(pairs(g,mask),[])
    mask[tile(i,15)]=2
  }
  for(const t of ['water','bridge']){
    g.tiles[tile(18,15)]=t
    assert.deepEqual(pairs(g,mask),[])
  }
  g.tiles[tile(18,15)]='grass'
  const barrier=building(3,18,15,'palisade')
  g.entities.push(barrier)
  assert.deepEqual(pairs(g,mask),[])
  barrier.type='gate'
  assert.deepEqual(pairs(g,mask),[[1,2]])
  g.ids[1].hp=0
  assert.deepEqual(pairs(g,mask),[])
})

test('trees and mines record only observed harvesting, persisting after the node leaves the sim',()=>{
  for(const type of ['wood','gold','stone']){
    const e={id:1,type,x:11.5,y:11.5,amount:200,maxHp:200}
    const {g,mask}=field(e),marks=harvestMemory(g)
    assert.equal(marks(mask).length,0)
    e.amount=120
    assert.equal(marks(mask)[0].wear,.4)
    mask.fill(1)
    g.entities=[];delete g.ids[1]
    assert.equal(marks(mask)[0].wear,.4)
    mask.fill(0)
    assert.equal(marks(mask).length,0)
    mask.fill(2)
    assert.equal(marks(mask)[0].wear,1)
  }
})

test('a dirt track darkens with the build, stays fixed across frames and restores canvas state',()=>{
  const {g,mask}=field(building(1,10,10,'keep'),building(2,17,10,'house',0,0))
  const wear=createWear(g,33,17),c=createCanvas(440,260).getContext('2d')
  c.translate(100,-270)
  const render=()=>{
    c.clearRect(-100,270,440,260)
    wear.draw(c,mask,-100,270,340,530)
    assert.equal(c.globalAlpha,1)
    assert.equal(c.getTransform().e,100)
    return c.getImageData(190,95,42,72).data
  }
  const alpha=data=>data.reduce((n,b,i)=>i%4===3?n+b:n,0)
  const start=alpha(render());assert.ok(start>0)
  g.ids[2].progress=1;g.tick++
  const ready=render()
  assert.ok(alpha(ready)>start*3)
  g.tick++
  assert.deepEqual(render(),ready)
  mask.fill(1);g.tick++
  assert.equal(alpha(render()),0)
})

test('yards and mining scars stop at the shoreline',()=>{
  for(const e of [building(1,10,10),{type:'gold',id:2,maxHp:450,amount:0,x:10.5,y:10.5}]){
    const {g,mask}=field(e)
    g.tiles[tile(11,10)]='water'
    const c=createCanvas(200,160).getContext('2d')
    c.translate(100,80-21*17)
    createWear(g,33,17).draw(c,mask,-100,277,100,437)
    assert.ok(c.getImageData(100,80,1,1).data[3])
    assert.equal(c.getImageData(123,92,1,1).data[3],0)
  }
})

test('fogged depletion preserves the last seen sprite until a return visit',()=>{
  for(const type of ['wood','gold','stone']){
    const e={id:1,p:-1,type,x:11.5,y:11.5,amount:130,maxHp:200}
    const {g,mask}=field(e),wear=createWear(g,33,17)
    assert.deepEqual(wear.update(mask),[])
    mask.fill(1)
    e.amount=0;delete g.ids[1];g.entities=[];g.tick++
    const [old]=wear.update(mask)
    assert.equal(old.amount,130)
    assert.equal(old.type,type)
    assert.equal(g.ids[1],undefined)
    mask.fill(2);g.tick++
    assert.deepEqual(wear.update(mask),[])
    mask.fill(1);g.tick++
    assert.deepEqual(wear.update(mask),[])
  }
})
