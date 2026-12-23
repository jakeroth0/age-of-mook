// Build the browser copies of two large sheets. Run after changing either source.
//   node scripts/web-art.mjs
// public/realms.webp stays whole for the LAN, Windows and native builds. The
// browser edition downloads one row per clan in the match. Projectiles are at
// most 18 field pixels wide, so their public sheet is a third of the source.
import {mkdirSync,readFileSync,writeFileSync} from 'node:fs'
import {createCanvas,loadImage} from '@napi-rs/canvas'
import {realmFrames,REALM_ROW} from '../public/game/realm-frames.js'

const file=path=>new URL('../'+path,import.meta.url)
const realms=await loadImage(readFileSync(file('public/realms.webp')))
const clans=Object.keys(realmFrames)
if(realms.height!==REALM_ROW*clans.length)throw Error('Each clan needs one row of the realms sheet.')
mkdirSync(file('public/realms/'),{recursive:true})
for(const [i,clan] of clans.entries()){
  for(const [,y,,h] of Object.values(realmFrames[clan])){
    if(y<i*REALM_ROW||y+h>(i+1)*REALM_ROW)throw Error(clan+' art leaves its row')
  }
  const row=createCanvas(realms.width,REALM_ROW)
  row.getContext('2d').drawImage(realms,0,-i*REALM_ROW)
  const bytes=await row.encode('webp',92)
  writeFileSync(file('public/realms/'+clan+'.webp'),bytes)
  console.log(clan,bytes.length)
}

// Average whole 3 × 3 blocks of premultiplied color. No fringe, no ringing.
const shots=await loadImage(readFileSync(file('scripts/art/projectiles.webp')))
const w=Math.ceil(shots.width/3),h=Math.ceil(shots.height/3)
const large=createCanvas(w*3,h*3).getContext('2d')
large.drawImage(shots,0,0)
const from=large.getImageData(0,0,w*3,h*3).data
const small=createCanvas(w,h),c=small.getContext('2d'),image=c.createImageData(w,h)
for(let y=0;y<h;y++)for(let x=0;x<w;x++){
  let r=0,g=0,b=0,a=0
  for(let j=0;j<9;j++){
    const i=((y*3+Math.floor(j/3))*w*3+x*3+j%3)*4,k=from[i+3]
    r+=from[i]*k;g+=from[i+1]*k;b+=from[i+2]*k;a+=k
  }
  if(a)image.data.set([r/a,g/a,b/a,a/9],(y*w+x)*4)
}
c.putImageData(image,0,0)
const bytes=await small.encode('webp',94)
writeFileSync(file('public/projectiles.webp'),bytes)
console.log('projectiles',w+'x'+h,bytes.length)
