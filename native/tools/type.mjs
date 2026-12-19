// Rasterize the same OFL faces as the web edition. This is a build step only.
import {createRequire} from 'node:module'
import {readFileSync,writeFileSync} from 'node:fs'
const {createCanvas,GlobalFonts}=createRequire(import.meta.url)('@napi-rs/canvas')
let data=[]
for (const [index,file] of ['DMSans_400Regular.ttf','DMSans_700Bold.ttf','Cinzel.woff2'].entries()){
 const face='Font'+index
 if(!GlobalFonts.register(readFileSync(new URL('../../public/fonts/'+file,import.meta.url)),face))throw Error(file)
 const canvas=createCanvas(100,100),ctx=canvas.getContext('2d')
 for(let c=32;c<127;c++){
   const char=String.fromCharCode(c)
   ctx.clearRect(0,0,100,100)
   ctx.font=(index===1?'bold ':'')+'48px '+face
   ctx.fillStyle='white';ctx.fillText(char,8,61)
   const advance=Math.round(ctx.measureText(char).width*16)
   const bytes=Buffer.alloc(2+80*80)
   bytes.writeUInt16LE(advance)
   const px=ctx.getImageData(0,0,80,80).data
   for(let i=0;i<6400;i++)bytes[2+i]=px[4*i+3]
   data.push(bytes)
 }
}
writeFileSync(new URL('../assets/fonts.bin',import.meta.url),Buffer.concat(data))
