import {drawArt} from './density.js'
// Shared by the game, the art review and the native landscape compiler.
// Frames have individual margins so antlers and beaks never sample a neighbor.
const frames={
  stag:[39,12,362,429],
  doe:[447,64,356,377],
  venison:[826,278,415,153],
  stagLow:[13,535,400,284],
  doeLow:[432,537,339,281],
  stone:[808,527,439,294],
  drake:[17,932,393,217],
  hen:[429,943,395,204],
  duckling:[883,966,323,180]
}
let sheet
const cuts=new Map()
export function installWildlife(image){
  if(image.width!==1254||image.height!==1254)throw Error('Unexpected wildlife sheet size.')
  sheet=image
  cuts.clear()
}

export function paintWildlife(c,name,x,y,width,height){
  if(!sheet)return false
  // Cut each animal and boulder out of the large sheet once, at the same
  // three texels per map pixel as the rest of the scenery.
  let small=cuts.get(name)
  if(!small){
    const [u,v,w,h]=frames[name]
    if(typeof document==='undefined'){
      c.drawImage(sheet,u,v,w,h,x-width/2,y-height,width,height)
      return true
    }
    small=document.createElement('canvas')
    small.width=Math.ceil(width*3);small.height=Math.ceil(height*3)
    const ctx=small.getContext('2d')
    ctx.imageSmoothingQuality='high'
    ctx.drawImage(sheet,u,v,w,h,0,0,small.width,small.height)
    cuts.set(name,small)
  }
  drawArt(c,small,x-width/2,y-height,width,height)
  return true
}

// The offline build embeds this file. Retain the vector painters on decode
// failure or when the caller has no image decoder (e.g. a simulation test).
export const wildlifeReady=typeof Image==='undefined'?Promise.resolve():
  new Promise(resolve=>{
    const image=new Image()
    image.onload=()=>{
      if(image.width===1254&&image.height===1254)installWildlife(image)
      resolve()
    }
    image.onerror=()=>resolve()
    image.src='/wildlife.webp'
  })
