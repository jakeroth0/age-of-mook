// Bake only the shared crop tiles. These never require a JavaScript runtime in Windows.
import { createCanvas } from '@napi-rs/canvas'
import { writeFileSync } from 'node:fs'
import { farmArt } from '../../public/game/farms.js'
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
