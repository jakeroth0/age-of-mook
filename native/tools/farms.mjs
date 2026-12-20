// Bake the shared crop tiles and the six mill workshops. These never require a JavaScript runtime in Windows.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
import { farmArt } from '../../public/game/farms.js'
import { drawStandard } from '../../public/game/standards.js'
import { ARMIES } from '../../public/game/colors.js'
globalThis.document={createElement:()=>createCanvas(1,1)}
const parts=[]
for(let n=0;n<9;n++){
  const canvas=farmArt(n)
  const head=Buffer.alloc(13)
  ;[930+n,canvas.width,canvas.height,144,92].forEach((value,i)=>head.writeUInt16LE(value,i*2))
  head[10]=255
  const image=canvas.getContext('2d').getImageData(0,0,canvas.width,canvas.height)
  parts.push(head,Buffer.from(image.data))
}
writeFileSync(new URL('../assets/atlas/farms.bin',import.meta.url),Buffer.concat(parts))


// 940..945 sit at (+24, -3) relative to the mill. Retain the signed
// mill anchor so its ornament uses the same subpixel sampling as its walls.
const yards=[]
for(const [n,clan] of Object.keys(ARMIES).entries()){
  const canvas=createCanvas(64,64),c=canvas.getContext('2d')
  c.scale(2,2);c.translate(-8,19)
  c.imageSmoothingQuality='high'
  drawStandard(c,{type:'mill',faction:clan,progress:1},ARMIES[clan])
  const head=Buffer.alloc(13)
  ;[940+n,64,64,-16,38].forEach((value,i)=>head.writeInt16LE(value,i*2))
  head[10]=255
  yards.push(head,Buffer.from(c.getImageData(0,0,64,64).data))
}
writeFileSync(new URL('../assets/atlas/mills.bin',import.meta.url),Buffer.concat(yards))
