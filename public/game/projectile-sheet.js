import {drawArt} from './density.js'
// The same atlas feeds the LAN client, the single HTML build and the local art
// panel. Frames use pixels from the 1774 × 887 source in scripts/art. The public
// copy is a third of that size. Rebuild it with scripts/web-art.mjs.
// Each last value is the longest side in field coordinates at normal zoom.
const frames={
  pulse:  [96, 9,290,430,16],
  cookie: [454,15,412,409,15.6],
  note:   [908,13,388,408,14.5],
  disc:   [1348,18,406,407,15.6],
  peanut: [32,470,379,383,8.7],
  boulder:[450,448,420,419,18],
  crag:   [898,453,420,412,18],
  golf:   [1352,458,396,405,15.2]
}
const SHRINK=3
let atlas,ready
export function projectileReady(){
  if(typeof Image==='undefined')return Promise.resolve()
  return ready??=new Promise(resolve=>{
    const image=new Image()
    image.onload=()=>{
      if(image.width===592&&image.height===296)atlas=image
      resolve()
    }
    image.onerror=()=>resolve()
    image.src='/projectiles.webp'
  })
}

// The painted frames are some twenty times larger than a shot in flight.
const cuts=new Map()
function cut(type){
  let small=cuts.get(type)
  if(small)return small
  const [x,y,w,h,size]=frames[type],scale=4*size/Math.max(w,h)
  small=document.createElement('canvas')
  small.width=Math.ceil(w*scale);small.height=Math.ceil(h*scale)
  const ctx=small.getContext('2d')
  ctx.imageSmoothingQuality='high'
  ctx.drawImage(atlas,x/SHRINK,y/SHRINK,w/SHRINK,h/SHRINK,0,0,w*scale,h*scale)
  cuts.set(type,small)
  return small
}
export function paintProjectile(c,type,t){
  if(!atlas||!Object.hasOwn(frames,type))return false
  const [,,w,h,size]=frames[type]
  const turn=t*2*Math.PI
  // Match the movements of the individual shots to simulation time so
  // pauses, spectator mode and replays all show the same frame.
  switch(type){
    case 'pulse': {
      const scale=1+.055*Math.sin(t*15)
      c.scale(scale,scale)
      break
    }
    case 'disc':
      c.rotate(-.36+.22*Math.sin(turn))
      c.scale(1,.69+.13*Math.sin(turn))
      c.rotate(turn*2)
      break
    case 'note': c.rotate(.21*Math.sin(t*8));break
    case 'cookie':
      c.rotate(turn*1.5)
      c.scale(1,.91+.09*Math.cos(turn*3))
      break
    case 'golf': c.rotate(.18*Math.sin(turn*3));break
    case 'peanut': c.rotate(turn*2);break
    case 'boulder': c.rotate(turn*1.35);break
    case 'crag': c.rotate(turn*1.18);break
  }
  const scale=size/Math.max(w,h)
  c.imageSmoothingEnabled=true
  drawArt(c,cut(type),-w*scale/2,-h*scale/2,w*scale,h*scale)
  return true
}
