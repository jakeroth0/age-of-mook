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
export function installWildlife(image){
  if(image.width!==1254||image.height!==1254)throw Error('Unexpected wildlife sheet size.')
  sheet=image
}

export function paintWildlife(c,name,x,y,width,height){
  if(!sheet)return false
  const [u,v,w,h]=frames[name]
  c.drawImage(sheet,u,v,w,h,x-width/2,y-height,width,height)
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
