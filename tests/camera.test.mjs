import {test} from 'node:test'
import assert from 'node:assert/strict'
import {isometric,X,Y} from '../public/game/camera.js'

const angles=[0,Math.PI/4,Math.PI/2,Math.PI,-Math.PI/3,2*Math.PI,8.12]
const close=(actual,expected)=>assert.ok(Math.abs(actual-expected)<1e-9,actual+' != '+expected)

test('default axes are unchanged and positive rotation turns screen right toward the bottom',()=>{
  const original=isometric(),turn=isometric(Math.PI/2)
  assert.equal(original.sx(41,39),66)
  assert.equal(original.sy(41,39),1360)
  assert.equal(turn.sx(41,39)-turn.sx(40,40),0)
  assert.equal(turn.sy(41,39)-turn.sy(40,40),34)
  assert.equal(isometric(2*Math.PI).rotated,false)
})

test('cached ground, upright entities and click coordinates agree at every bearing',()=>{
  const base=isometric()
  for(const angle of angles){
    const view=isometric(angle)
    let matrix=[1,0,0,1]
    view.ground({transform:(...m)=>{matrix=m}})
    const [a,b,c,d]=matrix
    for(const [x,y] of [[0,0],[.4,79.6],[55,7],[24.3,61.25],[-11.2,4.9]]){
      const px=view.sx(x,y),py=view.sy(x,y)
      close(a*base.sx(x,y)+c*base.sy(x,y),px)
      close(b*base.sx(x,y)+d*base.sy(x,y),py)
      const tile=view.inverse(px/X,py/Y)
      close(tile.x,x)
      close(tile.y,y)
    }
  }
})

test('rotated terrain culling keeps all four corners of a non-square viewport',()=>{
  const base=isometric(),rect=[-835,18,141,600]
  for(const angle of angles){
    const view=isometric(angle)
    const [left,top,right,bottom]=view.bounds(...rect)
    const corners=[[rect[0],rect[1]],[rect[0],rect[3]],[rect[2],rect[1]],[rect[2],rect[3]]]
      .map(([x,y])=>view.inverse(x/X,y/Y))
    const xs=corners.map(({x,y})=>base.sx(x,y)),ys=corners.map(({x,y})=>base.sy(x,y))
    close(left,Math.min(...xs))
    close(right,Math.max(...xs))
    close(top,Math.min(...ys))
    close(bottom,Math.max(...ys))
  }
})
