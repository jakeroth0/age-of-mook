// Artwork is painted at three or more texels per map pixel so it stays crisp
// when zoomed in. At normal zoom every tree, tower and soldier then had to
// shrink a picture several times too large, every frame. Once the zoom rests,
// keep a copy of each picture at the exact size it has on screen and place it
// on whole pixels. While the zoom is moving, use halved copies instead.
let view=0,viewY=0,lastX=0,lastY=0,calm=0,age=0,left=NaN,top=NaN,budget=0
const halves=new WeakMap(),fitted=new WeakMap()
const REST=6,BUILDS=24

// Screen pixels per map pixel for the field being drawn. Zero, the default
// for portraits, menus and the offline art tools, always uses the original.
export function setDensity(x,y=x){
  if(!x){left=top=NaN;view=viewY=0;return}
  if(Math.abs(x-lastX)>1e-9||Math.abs(y-lastY)>1e-9){calm=0;age++;lastX=x;lastY=y}
  else calm++
  view=x;viewY=y
  budget=BUILDS
}
// Where the current figure's feet land on screen, in device pixels. Pass
// nothing while the canvas is turned, sheared or scaled for a special case.
export function setOrigin(x=NaN,y=NaN){left=x;top=y}

// A zoom gesture is under way, or has only just stopped.
export const zooming=()=>calm<REST

function half(sheet){
  let small=halves.get(sheet)
  if(small)return small
  small=document.createElement('canvas')
  // Round up and keep the exact ratio when blitting, or edges would creep.
  small.width=Math.max(1,Math.ceil(sheet.width/2));small.height=Math.max(1,Math.ceil(sheet.height/2))
  const c=small.getContext('2d')
  c.imageSmoothingQuality='high'
  c.drawImage(sheet,0,0,sheet.width/2,sheet.height/2)
  halves.set(sheet,small)
  return small
}
function fit(sheet,w,h){
  let set=fitted.get(sheet)
  if(!set||set.age!==age){
    if(set)for(const old of set.sizes.values())old.width=old.height=0
    fitted.set(sheet,set={age,sizes:new Map()})
  }
  const key=w*8192+h
  let art=set.sizes.get(key)
  if(!art){
    if(budget<=0)return
    budget--
    art=document.createElement('canvas')
    art.width=w;art.height=h
    const c=art.getContext('2d')
    c.imageSmoothingQuality='high'
    c.drawImage(sheet,0,0,w,h)
    set.sizes.set(key,art)
  }
  return art
}
// For a whole figure drawn straight from its feet, with nothing else applied
// to the canvas. Anything nested deeper goes through drawArt.
export function placeArt(c,sheet,x,y,w,h){
  if(view>0&&calm>=REST&&left===left&&w*view<=sheet.width&&h*viewY<=sheet.height){
    const art=fit(sheet,Math.max(1,Math.round(w*view)),Math.max(1,Math.round(h*viewY)))
    if(art){
      c.drawImage(art,(Math.round(left+x*view)-left)/view,(Math.round(top+y*viewY)-top)/viewY,art.width/view,art.height/viewY)
      return
    }
  }
  drawArt(c,sheet,x,y,w,h)
}
export function drawArt(c,sheet,x,y,w,h){
  if(view>0){
    let size=sheet.width/w,ratio=1
    // Never go below one texel per pixel. A slightly larger copy is sharper.
    if(size>=2*view){
      let art=half(sheet)
      ratio=2;size/=2
      if(size>=2*view){art=half(art);ratio=4}
      c.drawImage(art,0,0,sheet.width/ratio,sheet.height/ratio,x,y,w,h)
      return
    }
  }
  c.drawImage(sheet,x,y,w,h)
}
