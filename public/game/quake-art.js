// The LAN client and native compiler paint the same exposures at 2×. All
// offsets are from the planted feet. Never animate the image's bounding box.
export const QUAKE_WIDTH = 328, QUAKE_HEIGHT = 244
export const QUAKE_X = 164, QUAKE_Y = 204
const cache = new Map()
let sheet, makeCanvas
export function installQuakehorn(image, factory) {
  if (!image.width || !image.height) throw Error('Empty Quakehorn texture')
  sheet = image
  makeCanvas = factory || ((w,h)=>{
    const el = document.createElement('canvas')
    el.width=w; el.height=h
    return el
  })
  cache.clear()
}

// Only Josh trains the beast. Fetch its sheet for his matches and roster.
let ready
export const loadQuake = () => ready ??= typeof Image === 'undefined' ? Promise.resolve() :
  new Promise(resolve=>{
    const image = new Image()
    image.onload = ()=>{ installQuakehorn(image); resolve() }
    image.onerror = ()=>resolve()
    image.src = '/quake.webp'
  })

// Source rectangle (texels, two-pixel gutter included), then the three
// points on the leather harness where the woven band turns over the hip.
const poses = [
  [   3,   5,434,280, 151,166,189,106,241,137],
  [ 446,   9,432,276, 151,166,188,106,241,138],
  [ 890,   4,432,281, 151,166,188,106,244,139],
  [1334,   0,431,285, 151,173,188,115,245,147],
  [   4, 296,437,285, 151,170,196,110,248,145],
  [ 447, 300,437,282, 163,158,202,104,253,123],
  [ 890, 300,438,282, 154,156,197,105,250,142],
  [1336, 294,435,288, 162,155,193,107,246,126],
  [   4, 597,403,286, 150,181,187,127,242,160],
  [ 446, 593,390,290, 151,183,184,132,237,154],
  [ 890, 622,437,261, 144,149,186,101,239,139],
  [1334, 613,428,270, 144,165,183,108,236,139]
]
const scale=.62, left=QUAKE_X-230*scale, sole=QUAKE_Y+10+2*scale

// 0–2 and 16 are a relaxed breath. The last exposure of the attack settles
// into this same stance. Alternate toe-off and dust settling while walking.
const idle = [0,2,16,16,2,0,1,1]
const contacts = [
  [-14,13], [-14,13], [-14,13], [-14,13], [-22,26], [9], [-23,27], [4],
  [-21,23], [-20,23], [-31,22], [-21,20]
]
const pictures = [0,1,2, 4,4,5,5,6,6,7,7, 8,9,10,10,11,3]
export const QUAKE_FRAMES = pictures.length
export function quakePose(e,moving,tick) {
  if(e.artPose!=null)return e.artPose
  const age=tick-e.hit, t=tick+(e.id||0)
  if(e.hit>0 && age>=0 && age<7.5)return 11+Math.floor(age*.8)
  if(moving)return 3+Math.floor(t*.8)%8
  return idle[Math.floor(t*.3)%idle.length]
}

// Read the cloth's blue key and the thin ribbon inside the existing leather
// straps. Preserve the brass studs, embroidered compass and painted folds.
// Sampling only the hip keeps other cool tones out of the dye mask.
function dyeCloth(c,color,pose) {
  const [, , ,h, x0,y0,x1,y1,x2,y2]=pose
  const top=sole-scale*h
  const x=Math.floor(left+130*scale), y=Math.floor(top+92*scale)
  const image=c.getImageData(x,y,84,84)
  const p=image.data, rgb=parseInt(color.slice(1),16)
  const swatch=[rgb>>16,rgb>>8&255,rgb&255]
  const clamp=v=>Math.min(1,Math.max(0,v))
  function stripe(u,v,ax,ay,bx,by) {
    const dx=bx-ax, dy=by-ay
    const t=clamp(((u-ax)*dx+(v-ay)*dy)/(dx*dx+dy*dy))
    const dist=Math.hypot(u-ax-t*dx,v-ay-t*dy)
    return clamp((3.9-dist)*.86)*(.68+.32*clamp(3.4-dist))
  }
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3])continue
    const r=p[i], g=p[i+1], b=p[i+2]
    const u=(x+(i/4)%image.width+.5-left)/scale-2
    const v=(y+Math.floor(i/(4*image.width))+.5-top)/scale-2
    const ribbon=Math.max(stripe(u,v,x0,y0,x1,y1),stripe(u,v,x1,y1,x2,y2))
    const cloth=clamp((b-r+1)/6)*clamp((b-g+3)/4)
    const coverage=Math.max(cloth,ribbon*clamp((146-r)/41))
    if(coverage<=0)continue
    const light=cloth>ribbon?b:g
    const value=Math.max(.36,Math.min(1.08,.872+(light-61)*.0086))
    for(let j=0;j<3;j++)p[i+j]+=coverage*(Math.min(255,swatch[j]*value*.925+light*.075)-p[i+j])
  }
  c.putImageData(image,x,y)
}

function haze(c,x,y,w,h,colors) {
  c.save(); c.translate(x,y); c.scale(w,h)
  const grad=c.createRadialGradient(0,0,0,0,0,1)
  colors.forEach((color,i)=>grad.addColorStop(i/(colors.length-1),color))
  c.fillStyle=grad; c.fillRect(-1,-1,2,2)
  c.restore()
}

// Two heavy contacts per stride. The toe stamps dust, the motes arc out and
// settle on the same world plane. No particle simulation or game RNG needed.
function footfall(c,frame) {
  const t=((frame-3)%4+.5)/4
  const x=frame<7?18:-21
  const w=7+12*t
  c.save()
  c.globalAlpha=.76*(1-t)
  haze(c,x,1-4*t,w,3+t*4,['#bd905e9a','#bfa06c49','#987b4300'])
  for(let i=0;i<20;i++){
    const vx=Math.sin(5.1*i)*18, vy=9+Math.cos(13*i)*6
    const px=x+(t+.4)*vx, py=1-4*vy*t*(1-t)+(i%5)
    c.fillStyle=['#c8af80','#604734','#94754f'][i%3]
    const size=.5+(i%4)*.26
    c.fillRect(px,py,size,size*.83)
  }
  c.restore()
}

export const jaws=[[43,-71],[36,-69],[53,-56],[53,-56],[51,-52]]
function embers(c,frame) {
  const heat=[.16,.50,.87,.72,.21][frame-11]
  const [x,y]=jaws[frame-11]
  c.save()
  c.globalAlpha=heat
  haze(c,x,y,17,14,['#ffedab','#ff942d75','#e72f0800'])
  haze(c,x,y,7,6,['#fff8c9','#ffd8599e','#ff5f0000'])
  c.restore()
}

// Each cached tile is already aligned and colored. Readback and paint happen
// once per pose/color pair, never on the game canvas.
export function quakeTile(color,frame) {
  if(!sheet){loadQuake();return}
  const key=color+':'+frame
  if(cache.has(key))return cache.get(key)
  const pose=poses[pictures[frame]]
  const [x,y,w,h]=pose
  const tile=makeCanvas(QUAKE_WIDTH,QUAKE_HEIGHT)
  const c=tile.getContext('2d')
  c.imageSmoothingQuality='high'
  c.drawImage(sheet,x,y,w,h,left,sole-h*scale,w*scale,h*scale)
  dyeCloth(c,color,pose)
  c.setTransform(2,0,0,2,QUAKE_X,QUAKE_Y)
  c.globalCompositeOperation='destination-over'
  for(const x of contacts[pictures[frame]]){
    haze(c,x,4,15,3.2,['#1c1109dd','#2013079e','#1e100700'])
  }
  haze(c,0,0,41,10,['#1a1008a9','#2118107c','#20160f00'])
  c.globalCompositeOperation='source-over'
  if(frame>=3 && frame<=10)footfall(c,frame)
  if(frame>=11 && frame<=15)embers(c,frame)
  cache.set(key,tile)
  return tile
}
