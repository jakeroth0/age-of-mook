import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {ARMIES,PALETTE} from '../public/game/colors.js'
import {drawStandard} from '../public/game/standards.js'

globalThis.document={createElement:()=>createCanvas(1,1)}

function workshop(faction,color,time=0,progress=1){
  const c=createCanvas(64,64).getContext('2d')
  c.scale(2,2);c.translate(-8,19)
  c.imageSmoothingQuality='high'
  drawStandard(c,{type:'mill',faction,progress},color,time)
  return Buffer.from(c.getImageData(0,0,64,64).data)
}

test('finished mill workshops keep distinct designs across time and palette swaps',()=>{
  const seen=[]
  for(const [i,faction] of Object.keys(ARMIES).entries()){
    const art=workshop(faction,PALETTE[i])
    assert.ok(art.some(v=>v!==0),faction)
    assert.ok(!seen.some(other=>other.equals(art)),faction)
    seen.push(art)
    assert.ok(workshop(faction,PALETTE[(i+1)%PALETTE.length],13.8).equals(art),faction)
    assert.ok(!workshop(faction,PALETTE[i],0,.99).some(Boolean))
  }
})

test('native mill slots follow the same clan and swatch order as LAN',()=>{
  const header=readFileSync(new URL('../native/assets/atlas/header.bin',import.meta.url))
  assert.equal(header.toString('ascii',0,4),'AOM4')
  assert.equal(header.length,4+4*PALETTE.length)
  const swatches=Object.keys(ARMIES).map((_,i)=>header.readUInt32LE(4+4*i))
  assert.deepEqual(swatches,PALETTE.map(hex=>parseInt(hex.slice(1),16)))
})

test('native mill ornaments use the LAN artwork and the same mill origin',()=>{
  const atlas=readFileSync(new URL('../native/assets/atlas/mills.bin',import.meta.url))
  const size=64*64*4
  assert.equal(atlas.length,PALETTE.length*(13+size))
  for(const [i,faction] of Object.keys(ARMIES).entries()){
    const at=i*(13+size)
    const header=Array.from({length:5},(_,k)=>atlas.readInt16LE(at+2*k))
    assert.deepEqual(header,[940+i,64,64,-16,38])
    assert.equal(atlas[at+10],255)
    const native=atlas.subarray(at+13,at+13+size)
    const lan=workshop(faction,ARMIES[faction])
    // Canvas antialiasing and color rounding can differ across platforms.
    const diff=lan.reduce((sum,x,j)=>sum+Math.abs(x-native[j]),0)
    assert.ok(diff/size<2,'Rebuild '+faction+' mill with node native/tools/farms.mjs')
  }
})
