import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createCanvas} from '@napi-rs/canvas'
import {farmArt,paintFarms} from '../public/game/farms.js'

globalThis.document={createElement:()=>createCanvas(1,1)}
const rails=[5,6,7,8].map(farmArt)
function plot(x,y,type='farm',p=0){
  return {e:{type,x,y,p,progress:1},x:33*(x-y),y:17*(x+y)}
}
function fences(plots){
  const entries=[]
  const c={
    drawImage(img,...args){
      const edge=rails.indexOf(img)
      if(edge>=0)entries.push({edge,args})
    },
    fillRect(){}
  }
  paintFarms(c,plots,new Set(),null,1,()=>'#974be3')
  return entries
}

test('each side of a staggered farm keeps only its exposed half beside a mill',()=>{
  const farm=plot(20.5,20.5)
  const sides=[[0,-2,1,0],[2,0,0,1],[0,2,-1,0],[-2,0,0,-1]]
  for(const [edge,[dx,dy,tx,ty]] of sides.entries()){
    const mill=t=>plot(20.5+dx+tx*t,20.5+dy+ty*t,'mill')
    const segment=(...mills)=>fences([farm,...mills]).find(row=>row.edge===edge)
    assert.equal(segment(mill(0)),undefined)
    assert.equal(segment(mill(-1),mill(1)),undefined)
    const mid=edge<2?33:-33
    for(const offset of [-1,1]){
      const {args}=segment(mill(offset))
      const left=(offset===1)===(edge===0||edge===3)
      const start=left?-72:mid,end=left?mid:72
      assert.deepEqual(args,[2*(72+start),0,2*(end-start),176,
        farm.x+start,farm.y-46,end-start,88])
    }
  }
})

test('staggered rows keep both outer boundaries but no fence through the crops',()=>{
  const a=plot(40.5,40.5),b=plot(42.5,41.5),c=plot(42.5,39.5)
  const length=plots=>fences(plots).reduce((n,{args})=>n+(args.length===4?1:.5),0)
  assert.equal(length([a,b]),7)
  assert.equal(length([a,b,c]),8)
  assert.equal(length([b,c,a]),8)
  assert.equal(length([a,plot(42.5,41.5,'farm',1)]),8)
  assert.equal(length([a,plot(42.6,40.5)]),8)
  const square=[plot(37.5,46.5),plot(39.5,46.5),plot(37.5,48.5),plot(39.5,48.5)]
  assert.equal(length(square),8)
})
