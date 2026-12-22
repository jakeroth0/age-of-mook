// Terrain, visibility, scene composition and picking. The renderer is only an
// observer of the fixed-tick simulation. Distances in this module are in world
// tiles, CSS pixels or, for sprites, pixels at 1x zoom.
import { TYPES, powerFor, vision, schoolTime, plotMap } from './sim.js'
import { paintFarms, farmIcon, outlineFarms, plotIndex } from './farms.js'
import {placementInfo,selectionInfo} from './placement.js'
import {drawPlacementCard} from './placement-hud.js'
import {constructionGrid} from './build-grid.js'
import {shadePlots} from './build-shade.js'
import {isFence,heldUp} from './defenses.js'
import {drawFenceEnd} from './land-art.js'
import { drawSprite, drawEffect, spriteSize } from './sprites.js'
import { currency, drawResource, food } from './currency.js'

import { ARMIES } from './colors.js'
import { drawStandard } from './standards.js'
import { CARDS } from './cards.js'
import { spellTargets } from './spells.js'
import { drawSpell, drawWard, spellColor } from './spell-fx.js'
import { drawHaste } from './clanfx.js'
import { drawBoon, drawCombat, drawRubble } from './combatfx.js'
import { drawDucks } from './ducks.js'
import { isCampus } from './campus.js'
import { drawCampusTurf, paintCampus } from './grounds.js'
import { createWear } from './trails.js'
import { siteRadius } from './sites.js'
import { isometric, X, Y } from './camera.js'
import { createGround } from './ground.js'
import { chartColor, createRelief } from './relief.js'
import { createAftermath } from './aftermath.js'
import { createSky, drawBlaze, drawChips, drawThump, drawWorks, settle, SETTLE } from './liveliness.js'
import { setDensity, setOrigin, drawArt, zooming } from './density.js'

const N = 80
const TAU = 2 * Math.PI
const clamp = (x,a,b) => Math.max(a,Math.min(b,x))
const cell = (x,y) => Math.floor(y)*N + Math.floor(x)
const inside = (x,y) => x>=0 && y>=0 && x<N && y<N
const {sx,sy} = isometric()
const colorOf = (g,p) => g.players[p]?.color || '#f0d88e'
const allied=(g,pid,id)=>id>=0&&id!==pid&&g.players[pid]?.team!=null&&g.players[id]?.team===g.players[pid].team
const mint='#80ffce'
const fullVision = new Uint8Array(N*N).fill(2)

function buffer(w,h=w) {
  const c=document.createElement('canvas')
  c.width=w; c.height=h
  return c
}
function rng(seed) {
  let n = (seed ^ 0x7102f613) >>> 0
  return () => (n = (Math.imul(1664525,n)+1013904223)>>>0)/4294967296
}
function oval(ctx,x,y,a,b,c) {
  ctx.beginPath(); ctx.ellipse(x,y,a,b,0,0,TAU)
  if(c) {ctx.fillStyle=c; ctx.fill()}
}
function polygon(ctx,pts,c) {
  ctx.beginPath(); ctx.moveTo(pts[0],pts[1])
  for (let k=2;k<pts.length;k+=2) ctx.lineTo(pts[k],pts[k+1])
  ctx.closePath(); ctx.fillStyle=c; ctx.fill()
}

// A tile mask and a few octaves of smooth value noise are rasterized once
// per match. No terrain tessellation or per-pixel work runs in the frame loop.
function field(values,stride,x,y) {
  const a=x|0, b=y|0, i=b*stride+a
  const tx=x-a, ty=y-b
  return (values[i]*(1-tx)+values[i+1]*tx)*(1-ty)
       + (values[i+stride]*(1-tx)+values[i+stride+1]*tx)*ty
}
function paintGround(g,random,scale=25) {
  const w=N*scale
  const texture=buffer(w)
  const c=texture.getContext('2d',{willReadFrequently:true})
  const campus=isCampus(g.map)
  const image=c.createImageData(w,w), pixels=image.data
  const coast=campus?new Uint8Array(w*w):null
  const noise=Float32Array.from({length:256*256},()=>random()-.5)
  const stride=N+2
  const wet=new Float32Array(stride**2),sand=wet.slice(),groves=wet.slice()
  for(let y=-1;y<=N;y++) for(let x=-1;x<=N;x++) {
    const t=g.tiles[cell(clamp(x,0,N-1),clamp(y,0,N-1))]
    const i=(y+1)*stride+1+x
    wet[i]=+(t==='water'||t==='bridge')
    sand[i]=+(t==='sand')
  }
  for(const e of g.entities) if(e.type==='wood') {
    for(let y=-1;y<=1;y++) for(let x=-1;x<=1;x++) {
      const i=(Math.floor(e.y)+1+y)*stride + Math.floor(e.x)+1+x
      groves[i]=Math.min(1,groves[i]+((x || y) ? .19 : .5))
    }
  }
  const hasSand=g.tiles.includes('sand')
  for(let y=0,i=0;y<w;y++) for(let x=0;x<w;x++,i+=4) {
    const a=x/scale, b=y/scale
    const grain=random()-.5
    const hills=field(noise,256,a*.134,b*.134)
    const patch=field(noise,256,21+a*.46,21+b*.46)
    const tuft=field(noise,256,67+a*1.89,67+b*1.89)
    const brush=field(noise,256,a*3.1,b*3.1)
    const displacement=tuft*.31+brush*.11+grain*.12
    const lake=field(wet,stride,a+.5,b+.5)+displacement
    if(campus&&lake>.31)coast[i>>2]=1
    const beach=hasSand?field(sand,stride,a+.5,b+.5):0
    const light=hills*47+patch*36+tuft*24+brush*16+grain*31
    let r,gc,bl
    if(lake>.5) {
      const deep=clamp((lake-.58)*2.8,0,1)
      r=91-57*deep+light*.29; gc=180-62*deep+light*.5; bl=174-36*deep+light*.47
      if(lake<.565) { r+=88; gc+=43; bl+=40 }
    } else {
      const trees=field(groves,stride,a+.5,b+.5)
      // Warp the high-frequency layer across the noise lattice to break up
      // the straight isometric axes. Dry patches turn gold before the grass
      // under a canopy, which retains a dark, slightly cooler value.
      const fine=field(noise,256,3+((x+.33*y+brush*9)*.275%246),3+((y+patch*10)*.26%246))
      const dry=clamp((hills*.5+patch+tuft*.72+fine*.37)*2+.08,0,1)
      const straw=light+fine*44+brush*11+tuft*11+grain*13
      r=133 + straw + 32*dry - 65*trees
      gc=135 + straw*.78 + 14*dry - 46*trees
      bl=53 + straw*.52 + 8*dry - 14*trees
      if(campus){r-=9;bl+=6;if(g.map==='woods'){r-=8;gc-=5;bl+=4}}
      const dust=clamp(beach*.94+displacement*.57-.025,0,1)
      const grit=light*.69+grain*24+fine*30
      r+=(206+grit-r)*dust
      gc+=(169+grit*.92-gc)*dust
      bl+=(118+grit*.79-bl)*dust
      if(lake>.32) {
        const shade=lake>.444 ? -40 : 9
        r=184+shade+light; gc=157+shade+light; bl=96+shade*.75+light*.7
      }
    }
    pixels[i]=r;pixels[i+1]=gc;pixels[i+2]=bl;pixels[i+3]=255
  }
  c.putImageData(image,0,0)
  if(campus){
    paintCampus(c,g,scale,random)
    const edited=c.getImageData(0,0,w,w)
    const a=new Uint32Array(edited.data.buffer),b=new Uint32Array(image.data.buffer)
    for(let j=0;j<coast.length;j++)if(coast[j])a[j]=b[j]
    c.putImageData(edited,0,0)
  }
  return texture
}

// Draw timber decks in horizontal/vertical world coordinates.
function bridges(c,g) {
  const isBridge=(x,y)=>inside(x,y) && g.tiles[cell(x,y)]==='bridge'
  const visited=new Set()
  for (let i=0;i<N*N;i++) {
    if(g.tiles[i]!=='bridge'||visited.has(i))continue
    const cells=[i];visited.add(i)
    let x0=N,y0=N,x1=0,y1=0
    for(let j=0;j<cells.length;j++) {
      const p=cells[j], x=p%N, y=Math.floor(p/N)
      x0=Math.min(x0,x); x1=Math.max(x1,x+1)
      y0=Math.min(y0,y); y1=Math.max(y1,y+1)
      for(const k of [p-1,p+1,p-N,p+N]) {
        if(!visited.has(k) && Math.abs(k%N-x)<=1 && isBridge(k%N,Math.floor(k/N))) {
          visited.add(k);cells.push(k)
        }
      }
    }
    const horizontal=g.tiles[cell(x0-1,Math.floor((y1+y0)/2))]!=='water'
    c.save(); c.translate(sx(x0,y0),sy(x0,y0))
    const length=horizontal?x1-x0:y1-y0, width=horizontal?y1-y0:x1-x0
    const flip=horizontal?1:-1
    c.save(); c.transform(flip*X,Y,-flip*X,Y,0,0)
    c.fillStyle='rgba(23,51,50,.52)'; c.fillRect(-.15,.05,length+.5,width+.19)
    c.fillStyle='#523b2d';c.fillRect(-.18,0,length+.36,width)
    for(let p=-.16,k=0;p<length+.16;p+=.25,k++) {
      c.fillStyle=['#b68855','#bd905a','#c89b63','#aa7d50','#d3ab72'][k%5]
      c.fillRect(p,0,.221,width)
      c.fillStyle='#e5bc80';c.fillRect(p,0,.035,width)
      for(let j=0;j<4;j++) {
        c.fillStyle='rgba(70,41,28,.32)'; c.fillRect(p+.042+j*.049,((k+j*7)%5)*.13*width,.013,.3*width)
      }
    }
    for(const side of [.05,width-.13]) {
      c.fillStyle='#72502f';c.fillRect(-.2,side,length+.4,.11)
      c.fillStyle='#c6975d';c.fillRect(-.2,side,length+.4,.038)
    }
    c.restore()
    for(let p=0;p<=length;p++) for(const q of [0,width]) {
      const x=flip*(p-q)*X,y=(p+q)*Y
      c.fillStyle='#583a29'; c.fillRect(x-3,y-12,6,14)
      c.fillStyle='#96603b';c.fillRect(x-3,y-12,2,14)
      oval(c,x,y-12,3.8,2,'#efbf79')
    }
    c.restore()
  }
}

function meadow(c,x,y,n,random) {
  const bloom=n<.056
  const count=bloom?16:7
  const flower=n<.032?'#ffeecb':n<.05?'#ffcf49':'#b24d30'
  for(let k=0;k<count;k++) {
    const a=x+(random()-.5)*38,b=y+(random()-.5)*13
    const h=random()*3.3+.9
    const lean=(random()-.35)*h
    polygon(c,[a,b, a-h*.69,b-h*.86, a+.5,b-1, a+lean,b-h*1.4, a+1,b-1, a+h,b-h*.65, a+1.2,b],
      k%2?'#283b146e':'#59561b6b')
    polygon(c,[a+.7,b-.5,a+lean,b-h*1.5,a+lean+.87,b-h*.72],'#ffdf928c')
    if(bloom) {
      const r=random()*.9+.52
      oval(c,a+lean,b-h-1,r,r*.79,flower)
    }
  }
}
function pebbles(c,x,y,random) {
  for(let k=0;k<3;k++) {
    const a=x+(random()-.5)*17,b=y+(random()-.5)*8
    const w=1+random()*2.8
    oval(c,a+1,b+1,w*1.2,w*.55,'rgba(66,71,44,.54)')
    polygon(c,[a-w,b, a-.4*w,b-w, a+.6*w,b-.93*w, a+w,b, a,b+.36*w],'#948b6c')
    polygon(c,[a-w,b, a-.4*w,b-w, a+.6*w,b-.93*w, a,b-.39*w],'#e3cea4')
  }
}
function buildTerrain(g,handheld) {
  const random=rng(g.seed)
  // Keep the baked terrain under 4096 px wide on smaller devices. The
  // projection, world coordinates, simulation and source sprites stay intact.
  const floor=handheld?buffer(N*40,N*21):buffer(N*56,N*29)
  const c=floor.getContext('2d')
  const texture=paintGround(g,random,handheld?17:25)
  c.translate(floor.width/2,0)
  c.scale(floor.width/(2*N*X),floor.height/(2*N*Y))
  c.save();c.transform(X,Y,-X,Y,0,0)
  c.drawImage(texture,0,0,N,N)
  c.restore()
  texture.width=texture.height=1
  const water=[]
  const campus=isCampus(g.map)
  for(let i=0;i<N*N;i++) {
    const u=i%N,v=Math.floor(i/N), t=g.tiles[i]
    const x=sx(u+random(),v+random()), y=sy(u+random(),v+random())
    if (t==='water') {
      if(random()<.38) water.push({x:sx(u+.5,v+.5),y:sy(u+.5,v+.5),phase:random()*TAU,cell:i})
      continue
    }
    if(t==='bridge'||(campus && random()<.56))continue
    for(let k=0;k<14;k++) {
      const a=u+random(),b=v+random(),xx=sx(a,b),yy=sy(a,b)
      c.fillStyle=k%3?'#eed88752':'#343e1855'
      c.fillRect(xx,yy,random()*2.8+.6,random()*.68+.48)
    }
    const n=random()
    if(n<.085) pebbles(c,x,y,random)
    else if(t!=='sand' && n<.68) meadow(c,x,y,random(),random)
  }
  bridges(c,g)
  return {floor,water,wear:createWear(g,X,Y),relief:createRelief(g)}
}

// Glints move every frame, so they sit above the stored ground and dim
// themselves where the fog would have covered them.
function shimmer(ctx,water,time,mask,minX,minY,maxX,maxY) {
  for (const p of water) {
    if(p.x<minX-20 || p.y<minY-20 || p.x>maxX+20 || p.y>maxY+20) continue
    const level=mask[p.cell]
    if(!level)continue
    const f=Math.sin(time*1.45+p.phase)
    const x=p.x+8*Math.cos(time*.58+p.phase), y=p.y+f*3
    ctx.globalAlpha=(.34+f*.29)*(level===1?.49:1)
    ctx.fillStyle='#d4ffec'
    ctx.fillRect(x-3,y,7+6*f,1.5)
    ctx.fillRect(x-6,y+3,4,1.2)
    if(f>.9) oval(ctx,x+1,y,1.2,2.6,'#fffbe7')
  }
  ctx.globalAlpha=1
}

function fogTexture() {
  const canvas=buffer(N),ctx=canvas.getContext('2d')
  const image=ctx.createImageData(N,N)
  const noise=rng(1976)
  // Some sampling backends use nearest-neighbor filtering on tiny rotated
  // images. This intermediate surface also softens the edge of explored land.
  const smooth=buffer(N*4),s=smooth.getContext('2d')
  const patch=Float32Array.from({length:256},noise)
  for(let i=0;i<N*N;i++) {
    const v=12*field(patch,16,i%N*.18,Math.floor(i/N)*.18)
    image.data[i*4]=10+v*.45
    image.data[i*4+1]=24+v
    image.data[i*4+2]=36+v
  }
  let last=null,tick=-1,mode=null
  // With a building in hand, explored land out of sight brightens. It is as
  // good a site as any. The unexplored part is painted separately.
  return (mask,now,light,open)=>{
    if(last===mask&&now===tick&&mode===open) return smooth
    last=mask; tick=now; mode=open
    const a=image.data
    for(let i=0;i<N*N;i++) a[i*4+3]=mask[i]===2?0:open?52:mask[i]===1?130:light?202:231
    ctx.putImageData(image,0,0)
    s.clearRect(0,0,N*4,N*4);s.drawImage(canvas,0,0,N*4,N*4)
    return smooth
  }
}

// Canvas backing sizes are independent of CSS pixels. Restrict the backing
// store on high-density screens so a match can fit on a mobile GPU.
// Reading an element's size makes the browser finish laying out the page, and
// the HUD changes it all the time. Remember the size until it really changes.
const sizes=new WeakMap()
function sizeOf(canvas) {
  if(typeof ResizeObserver!=='function')return canvas
  let size=sizes.get(canvas)
  if(!size) {
    size={clientWidth:canvas.clientWidth,clientHeight:canvas.clientHeight}
    sizes.set(canvas,size)
    new ResizeObserver(()=>{
      size.clientWidth=canvas.clientWidth;size.clientHeight=canvas.clientHeight
    }).observe(canvas)
  }
  // Not laid out yet, or hidden. Keep asking until there is a real answer.
  return size.clientWidth&&size.clientHeight?size:canvas
}
function resize(canvas,ctx,dpr) {
  const {clientWidth:w,clientHeight:h}=sizeOf(canvas)
  const width=Math.round(w*dpr),height=Math.round(h*dpr)
  if(canvas.width!==width || canvas.height!==height) {
    canvas.width=width;canvas.height=height
  }
  // The two backing-store ratios can differ slightly at fractional browser zoom.
  ctx.setTransform(w?width/w:dpr,0,0,h?height/h:dpr,0,0)
  return {w,h}
}
// Align the whole field once in backing-store pixels. At constant zoom the
// painted roof courses, foundations, gates and ground now move by exactly the
// same whole-pixel delta, even with fractional pan steps or browser scaling.
function fieldView(camera,w,h,dpr,{sx,sy}) {
  const rx=w?Math.round(w*dpr)/w:dpr,ry=h?Math.round(h*dpr)/h:dpr
  const left=Math.round((w/2-sx(camera.x,camera.y)*camera.zoom)*rx)
  const top=Math.round((h/2-sy(camera.x,camera.y)*camera.zoom)*ry)
  return {left,top,rx,ry}
}
const inset=5
function relicMarker(c,x,y,owner) {
  c.save()
  c.lineJoin='round'
  polygon(c,[x,y-5.6,x+4.3,y,x,y+5.6,x-4.3,y],'#51f2fa')
  c.strokeStyle='#162337';c.lineWidth=3.6;c.stroke()
  c.strokeStyle='#ffdb73';c.lineWidth=1.55;c.stroke()
  oval(c,x-.65,y-1.25,.92,1.22,'#efffff')
  if(owner){
    oval(c,x+3.7,y+3.2,2.75,2.75,owner)
    c.lineWidth=1.2;c.strokeStyle='#162337';c.stroke()
  }
  c.restore()
}
// A striped awning is distinct from the diamond used for TCs and relics.
export function tradeMarker(c,x,y,edge='#ffdc83',scale=1) {
  c.save();c.translate(x,y);c.scale(scale,scale)
  c.lineJoin='round'
  polygon(c,[-4,4,-4,0,-5,0,-3,-4,3,-4,5,0,4,0,4,4],'#35231c')
  c.lineWidth=3;c.strokeStyle='#101923';c.stroke()
  c.lineWidth=1.3;c.strokeStyle=edge;c.stroke()
  polygon(c,[-5,0,-3,-4,3,-4,5,0],'#e78b17')
  polygon(c,[-1.5,0,-1,-4,1,-4,1.5,0],'#fff4c3')
  c.restore()
}
function smallMap(canvas,camera) {
  const ctx=canvas.getContext('2d')
  const tile=buffer(N), c=tile.getContext('2d'), image=c.createImageData(N,N)
  const color={
    water:[44,122,151],grass:[116,145,79],sand:[194,174,116],bridge:[166,121,73]
  }
  const resourceColor={stone:'#e2e4ed',deer:'#eda673',wood:'#234731',food:'#ce7670',gold:'#f5ca4d'}
  // The background includes fog and turf. Markers move on discrete sim
  // ticks, while the camera frame responds immediately to pan and zoom.
  const base=buffer(1), markers=buffer(1), known=new Uint8Array(N*N)
  const wet=[]
  let match,lastMask,lastTick,lastEntities,lastCount,lastSelected=new Set()
  let w,h,dpr,aw,ah,lastX,lastY,lastCW,lastCH,lastAngle
  const px=(x,y)=>w*.5+(x-y)*aw,py=(x,y)=>inset+(x+y)*ah
  function miniPoint(x,y) {
    const a=(x-canvas.clientWidth/2)*N*2/(canvas.clientWidth-2*inset)
    const b=(y-inset)*N*2/(canvas.clientHeight-2*inset)
    return {x:(a+b)*.5,y:(b-a)*.5}
  }
  function diamond(c) {
    c.beginPath();c.moveTo(w/2,inset);c.lineTo(w-inset,h/2)
    c.lineTo(w/2,h-inset);c.lineTo(inset,h/2);c.closePath()
  }
  function updateFog(g,mask) {
    let changed=false
    const data=image.data
    for(let i=0;i<N*N;i++) {
      if(known[i]===mask[i])continue
      known[i]=mask[i];changed=true
      // Rock and woods stay a secret until somebody has seen them.
      const col=mask[i]&&chartColor(g,i)||color[g.tiles[i]]||color.grass
      const t=mask[i]===2?1:mask[i]===1 ? .55 : g.tiles[i]==='water' ? .34 : .12
      data[i*4]=32+(col[0]-32)*t
      data[i*4+1]=48+(col[1]-48)*t
      data[i*4+2]=58+(col[2]-58)*t
      data[i*4+3]=255
    }
    if(changed)c.putImageData(image,0,0)
    return changed
  }
  function background(g,mask) {
    const b=base.getContext('2d')
    b.save()
    b.clearRect(0,0,base.width,base.height)
    b.scale(dpr,dpr)
    diamond(b)
    b.strokeStyle='#8c794e';b.lineWidth=2.4;b.stroke()
    b.clip()
    b.transform(aw,ah,-aw,ah,w/2,inset)
    b.drawImage(tile,0,0)
    if(isCampus(g.map)){
      b.globalAlpha=.63
      drawCampusTurf(b,g.map)
      b.globalAlpha=1
      for(const i of wet) {
        b.fillStyle=g.tiles[i]==='bridge'?'#e3c696':mask[i]===2?'#498cad':'#225d77'
        b.fillRect(i%N,Math.floor(i/N),1.1,1.1)
      }
    }
    b.restore()
  }
  function plot(g,pid,mask,selected,objects) {
    const m=markers.getContext('2d')
    m.save()
    m.clearRect(0,0,markers.width,markers.height)
    m.drawImage(base,0,0)
    m.scale(dpr,dpr)
    const relics=[],posts=[]
    // Draw the market-to-partner connection only for a selected local unit.
    const links=new Set()
    for(const id of selected){
      const e=g.ids[id]
      if(!e||e.p!==pid)continue
      const market=e.type==='market'
      const route=market?e.rally:e.order?.kind==='trade'?e.order:null
      if(!route)continue
      const a=market?e:g.ids[route.home],b=g.ids[route.target]
      if(!a||!b||!mask[cell(b.x,b.y)]||!(b.type==='post'||(b.type==='market'&&allied(g,pid,b.p))))continue
      const pair=a.id+'-'+b.id
      if(links.has(pair))continue
      links.add(pair)
      m.setLineDash([3,2])
      m.beginPath();m.moveTo(px(a.x,a.y),py(a.x,a.y));m.lineTo(px(b.x,b.y),py(b.x,b.y))
      m.lineWidth=2.8;m.strokeStyle='#11202080';m.stroke()
      m.lineWidth=1.25;m.strokeStyle='#ffde89';m.stroke()
      m.setLineDash([])
    }
    for(const {e} of objects) {
      const x=px(e.x,e.y),y=py(e.x,e.y)
      if(e.type==='post'||(e.type==='market'&&e.progress===1&&(e.p===pid||allied(g,pid,e.p)))){
        posts.push({x,y,owner:e.type==='post'?null:e.p})
        continue
      }
      if(e.type==='relic'||(e.type==='monk'&&e.carrying)) {
        relics.push({x,y,owner:e.p<0?null:colorOf(g,e.p)})
        continue
      }
      if(e.plan){
        m.lineWidth=1.2;m.strokeStyle='#d6f6ff';m.strokeRect(x-1.8,y-1.8,3.6,3.6)
        continue
      }
      const r=e.p<0?1.2:TYPES[e.type].kind==='unit'?1.7:2.65
      if(e.p<0)m.fillStyle=resourceColor[e.type]
      else {
        const edge=colorOf(g,e.p)===ARMIES.burd?'#dbdcce':'#131e20'
        m.fillStyle=selected.has(e.id)?'#fff':allied(g,pid,e.p)?mint:edge
        m.fillRect(x-r-.6,y-r-.6,2*r+1.2,2*r+1.2)
        m.fillStyle=colorOf(g,e.p)
      }
      m.fillRect(x-r,y-r,2*r,2*r)
    }
    for(const player of g.players) {
      if(player.dead)continue
      const s=g.starts[player.id],x=px(s.x,s.y),y=py(s.x,s.y)
      const seen=mask[cell(s.x,s.y)]>0
      polygon(m,[x,y-5.5,x+5.5,y,x,y+5.5,x-5.5,y],seen?player.color:'#152633')
      const ally=allied(g,pid,player.id)
      m.lineWidth=ally?2.2:1.4;m.strokeStyle=ally?mint:seen?'#ffefbe':'#ae9261';m.stroke()
    }
    for(const {x,y,owner} of posts)tradeMarker(m,x,y,owner===null?'#ffdc83':owner===pid?'#fff':mint,owner===null?1:.82)
    // Keep relics legible even in a crowded army. An explored can stays
    // marked, but its carrier is revealed only by current vision.
    for(const relic of relics)relicMarker(m,relic.x,relic.y,relic.owner)
    g.sites?.forEach((s,i)=>siteMarker(m,g,s,i,px(s.x,s.y),py(s.x,s.y),6))
    m.restore()
  }
  function selectionChanged(selected) {
    if(selected.size!==lastSelected.size)return true
    for(const id of selected)if(!lastSelected.has(id))return true
    return false
  }
  function draw(g,pid,mask,sw,sh,selected,objects,point) {
    const ratio=Math.min(2,window.devicePixelRatio||1)
    const size=resize(canvas,ctx,ratio)
    if(size.w<=inset*2||size.h<=inset*2){w=0;return}
    const resized=size.w!==w || size.h!==h || dpr!==ratio
    if(resized) {
      w=size.w; h=size.h; dpr=ratio
      aw=(w-2*inset)/(2*N);ah=(h-2*inset)/(2*N)
      base.width=markers.width=canvas.width
      base.height=markers.height=canvas.height
    }
    if(g!==match) {
      match=g;lastMask=null;known.fill(255);wet.length=0
      if(isCampus(g.map))for(let i=0;i<N*N;i++) {
        if(g.tiles[i]==='water'||g.tiles[i]==='bridge')wet.push(i)
      }
    }
    const advanced=lastTick!==g.tick || lastMask!==mask
    const terrainChanged=advanced && updateFog(g,mask)
    if(terrainChanged||resized)background(g,mask)
    // Building placement appends to the current list. Powers, deaths and
    // surrender can replace it between ticks, even while the camera is still.
    const replot=resized || advanced || g.entities!==lastEntities ||
      g.entities.length!==lastCount || selectionChanged(selected)
    if(replot) {
      plot(g,pid,mask,selected,objects)
      lastTick=g.tick;lastMask=mask;lastSelected=selected
      lastEntities=g.entities;lastCount=g.entities.length
    }
    const cw=sw*aw/(camera.zoom*X),ch=sh*ah/(camera.zoom*Y)
    const x=px(camera.x,camera.y)-cw/2,y=py(camera.x,camera.y)-ch/2
    if(!replot&&x===lastX&&y===lastY&&cw===lastCW&&ch===lastCH&&camera.angle===lastAngle)return
    lastX=x;lastY=y;lastCW=cw;lastCH=ch;lastAngle=camera.angle
    ctx.save();ctx.resetTransform()
    ctx.clearRect(0,0,canvas.width,canvas.height)
    ctx.drawImage(markers,0,0)
    ctx.scale(dpr,dpr)
    diamond(ctx);ctx.clip()
    // Keep the map north-up. Only the outline of the visible ground turns.
    if(camera.angle){
      ctx.beginPath()
      for(const [u,v] of [[0,0],[sw,0],[sw,sh],[0,sh]]){
        const p=point(u,v)
        ctx.lineTo(px(p.x,p.y),py(p.x,p.y))
      }
      ctx.closePath()
    }
    const outline=()=>camera.angle?ctx.stroke():ctx.strokeRect(x,y,cw,ch)
    ctx.lineWidth=2.6;ctx.strokeStyle='#0a1822a0';outline()
    ctx.lineWidth=1.25;ctx.strokeStyle='#fff8de';outline()
    ctx.restore()
  }
  return {draw,miniPoint}
}

function siteMarker(c,g,s,index,x,y,r){
  c.save()
  c.translate(x,y)
  const banner=s.owner===null?'#374042':colorOf(g,s.owner)
  oval(c,0,0,r+1.5,r+1.5,'#071420')
  oval(c,0,0,r,r,banner)
  c.lineWidth=1.35;c.strokeStyle=s.contested?'#ff9b71':'#ffe6a0';c.stroke()
  c.font='bold '+Math.round(r*1.55)+'px sans-serif'
  c.textAlign='center';c.textBaseline='middle'
  c.lineWidth=2;c.strokeStyle='#111a26';c.strokeText(index+1,0,.6)
  c.fillStyle='#fff8df';c.fillText(index+1,0,.6)
  c.restore()
}

// Inset stone compass with team-colored inlay. The circle always matches the
// actual capture radius, even at maximum zoom. Its owner is public in fog.
function drawSites(c,g,zoom,mouse,{sx,sy,angle=0}){
  g.sites?.forEach((s,i)=>{
    const x=sx(s.x,s.y),y=sy(s.x,s.y),r=X*Math.SQRT2*siteRadius
    const color=s.owner===null?'#efd99e':colorOf(g,s.owner)
    c.save();c.translate(x,y);c.scale(1,Y/X)
    oval(c,0,0,r,r,'#1b202743')
    c.lineWidth=6;c.strokeStyle='#1d231f88';c.stroke()
    c.lineWidth=2.4;c.strokeStyle=color;c.stroke()
    c.setLineDash([9,10])
    oval(c,0,0,r-7,r-7);c.lineWidth=1.3;c.strokeStyle='#fff1b6a8';c.stroke()
    c.setLineDash([])
    // Shallow stone dais and alternating paving stones.
    badge(c,'dais'+color+angle.toFixed(2),pixels,-54,-54,108,114,c=>{
      c.translate(54,54)
      oval(c,0,6,51,51,'#302b25cb')
      oval(c,0,0,51,51,'#4f4d41')
      if(angle)c.rotate(angle)
      for(let k=0;k<16;k++){
        c.beginPath();c.arc(0,0,49,k*TAU/16+.018,(k+1)*TAU/16-.018)
        c.arc(0,0,39,(k+1)*TAU/16-.018,k*TAU/16+.018,true)
        c.closePath();c.fillStyle=['#aaa38c','#c3baa3','#968e7b','#afa896'][k%4];c.fill()
      }
      oval(c,0,0,36,36,'#27373c');c.strokeStyle='#dbc181';c.lineWidth=2;c.stroke()
      for(let k=0;k<8;k++){
        c.rotate(TAU/8)
        polygon(c,[0,-32,7,-7,0,0,-7,-7],color)
        polygon(c,[0,-32,7,-7,0,0],'#1e171e77')
      }
    })
    c.restore()
    const top=y-r*Y/X,size=13/zoom
    badge(c,'number'+i+color+!!s.contested,pixels,x-size,top-size,2*size,2*size,c=>siteMarker(c,g,s,i,size,size,10/zoom))
    if(s.progress>0)bar(c,x,top+15/zoom,68/zoom,5/zoom,s.progress,colorOf(g,s.claim))
    const hover=mouse&&Math.hypot(mouse.x-s.x,mouse.y-s.y)<=siteRadius
    if(hover||s.contested||s.claim!==null){
      const owner=g.players[s.owner]
      const title=s.contested?'Contested':s.claim!==null?(owner?'Neutralizing':'Capturing'):
        owner?owner.name:'Move a monk here'
      caption(c,'Sacred Site '+(i+1)+' · '+title,x,top-25/zoom,zoom)
    }
  })
}

// Badges, rings and bars keep their size on screen while the camera zooms.
// Paint each at the current scale once, and again when the zoom moves on.
const badges=new Map()
function badge(ctx,key,scale,x,y,w,h,paint) {
  let art=badges.get(key)
  if(!art||outgrown(art.scale/scale)) {
    art??={sheet:buffer(1)}
    art.scale=scale;art.w=w
    art.sheet.width=Math.ceil(w*scale)+2;art.sheet.height=Math.ceil(h*scale)+2
    const c=art.sheet.getContext('2d')
    c.scale(scale,scale)
    paint(c)
    if(badges.size>240)badges.clear()
    badges.set(key,art)
  }
  const {sheet}=art
  // Marks of a fixed size on screen shrink on the map as the camera nears.
  const k=w/art.w/art.scale
  ctx.drawImage(sheet,whole(x),whole(y),sheet.width*k,sheet.height*k)
}
// Stretch small marks during a zoom and repaint them once it comes to rest.
const outgrown=ratio=>zooming()?ratio<.6||ratio>1.7:Math.abs(ratio-1)>.004
// The field itself always sits on whole screen pixels. Put small marks there
// too, so they are copied as painted instead of being smoothed again.
let pixels=1
const whole=v=>Math.round(v*pixels)/pixels
function footRing(ctx,x,y,r,color,width) {
  const a=r+width+3,b=r*Y/X+width+3
  badge(ctx,'ring'+color+r+':'+Math.round(width*pixels*4),pixels,x-a,y-b,2*a,2*b,c=>{c.translate(a,b);ring(c,0,0,r,color,width)})
}
// All fifty lengths of a soldier's health bar sit in one strip per color.
const strips=new Map()
function health(ctx,x,y,w,h,val,col) {
  const steps=50,tall=h+2,wide=w+2
  let strip=strips.get(col)
  if(!strip||outgrown(strip.scale/pixels)) {
    strip??={sheet:buffer(1)}
    strip.scale=pixels;strip.wide=wide;strip.tall=tall;strip.row=Math.ceil(tall*pixels)+1
    strip.sheet.width=strip.cell=Math.ceil(wide*pixels);strip.sheet.height=strip.row*(steps+1)
    const c=strip.sheet.getContext('2d')
    for(let i=0;i<=steps;i++) {
      c.setTransform(pixels,0,0,pixels,0,i*strip.row)
      bar(c,wide/2,1,w,h,i/steps,col)
    }
    strips.set(col,strip)
  }
  const i=Math.round(clamp(val,0,1)*steps),tw=strip.cell,th=strip.row-1
  ctx.drawImage(strip.sheet,0,i*strip.row,tw,th,whole(x-wide/2),whole(y-1),tw/strip.scale*wide/strip.wide,th/strip.scale*tall/strip.tall)
}
function ring(ctx,x,y,r,color,width) {
  oval(ctx,x,y,r,r*Y/X)
  ctx.lineWidth=width+2;ctx.strokeStyle='rgba(12,26,32,.52)';ctx.stroke()
  ctx.lineWidth=width;ctx.strokeStyle=color;ctx.stroke()
}
function bar(ctx,x,y,w,h,val,col) {
  ctx.fillStyle='rgba(10,23,28,.85)'
  ctx.fillRect(x-w/2-1,y-1,w+2,h+2)
  ctx.fillStyle=col
  ctx.fillRect(x-w/2,y,w*clamp(val,0,1),h)
  ctx.fillStyle='#ffffff5c'
  ctx.fillRect(x-w/2,y,w*clamp(val,0,1),h*.34)
}
const wordWidths=new Map()
function caption(c,label,x,y,zoom,fill='#ffdc83'){
  const font='700 13px "DM Sans",sans-serif'
  // Letters measured before the web font arrives do not fit it.
  const ready=document.fonts?.status??'',key=ready+label
  let w=wordWidths.get(key)
  if(!w){
    c.save();c.font=font
    w=c.measureText(label).width+14
    c.restore()
    if(wordWidths.size>200)wordWidths.clear()
    wordWidths.set(key,w)
  }
  const a=(w/2+2)/zoom,b=12/zoom
  badge(c,'caption'+fill+key,pixels,x-a,y-b,2*a,2*b,c=>{
    c.translate(a,b);c.scale(1/zoom,1/zoom)
    c.font=font;c.textAlign='center';c.textBaseline='middle'
    c.fillStyle='#101c28ef';c.beginPath();c.roundRect(-w/2,-10,w,20,5);c.fill()
    c.strokeStyle=fill;c.lineWidth=1;c.stroke()
    c.fillStyle=fill;c.fillText(label,0,.8)
  })
}
function status(ctx,item,g,ui,selected,scale,pid) {
  const {e,x,y}=item
  if(e.p<0){
    if(e.type==='relic'&&selected.has(e.id))caption(ctx,'Bud Light',x,y-16-15/scale,scale)
    if(selected.has(e.id)&&(e.type==='deer'||e.type==='stone')){
      caption(ctx,e.type==='deer'?(e.hunted?'Venison':'Hunt deer'):'Stone',x,y-36-15/scale,scale)
    }
    if(selected.has(e.id)&&pid>=0&&(e.type==='food'||e.type==='gold')){
      const f=g.players[pid].faction
      caption(ctx,e.type==='food'?food(f).name:currency(f).ticker,x,y-27-15/scale,scale)
    }
    return
  }
  if(e.plan){
    if(selected.has(e.id)||ui.hover===e.id)caption(ctx,heldUp(g,e)||'Planned',x,y-spriteSize(e).height*.6-12/scale,scale,'#d6f6ff')
    return
  }
  if(e.type==='keep'&&e.p===pid&&e.garrison?.length)
    caption(ctx,'Sheltered  '+e.garrison.length+' / 7',x,y+24+8/scale,scale)
  if(e.type==='monk'&&e.carrying) {
    ctx.save()
    ctx.translate(x,y-spriteSize(e).height-18/scale-(e.stun>0?7:0))
    ctx.scale(1/scale,1/scale)
    relicMarker(ctx,0,0)
    ctx.restore()
  }
  if((e.type==='worker'||e.type==='trader')&&e.p===pid&&!e.order&&!e.foe&&!e.stun&&!selected.has(e.id)) {
    // Keep the badge legible at tactical zoom and clear of the health bar.
    item.idleY=y-spriteSize(e).height-19/scale
    badge(ctx,'idle',pixels,x-9/scale,item.idleY-9/scale,18/scale,18/scale,c=>{
      c.scale(1/scale,1/scale);c.translate(9,9)
      oval(c,0,0,8,8,'#18242c')
      c.strokeStyle='#ffcf59';c.lineWidth=1.4;c.stroke()
      polygon(c,[-1.55,-5,1.55,-5,1,1,-1,1],'#ffda60')
      oval(c,0,3.65,1.35,1.35,'#ffda60')
    })
  }
  const unit=TYPES[e.type].kind==='unit'
  if(e.hp>=e.maxHp&&!(e.progress<1)&&ui.hover!==e.id&&!selected.has(e.id)&&!e.queue?.length&&!e.stun)return
  const h=spriteSize(e).height
  const w=(e.variant==='behemoth'?66:unit?25:e.type==='keep'?82:49)/Math.min(scale,1)
  const top=y-h-8/scale-(e.stun>0 ? 7 : 0)
  if(e.progress<1)bar(ctx,x,top,w,4/scale,e.progress,'#ffc957')
  else {
    const left=e.hp/e.maxHp,paint=unit&&!e.variant?health:bar
    paint(ctx,x,top,w,3.35/scale,left,left<.25?'#e3563c':colorOf(g,e.p))
    const q=e.queue?.[0]
    if(q && selected.has(e.id))bar(ctx,x,top+5/scale,w,2/scale,1-q.left/q.total,'#ffda78')
    if(e.type==='school' && selected.has(e.id))
      bar(ctx,x,top+5/scale,w,2/scale,1-e.autoLeft/schoolTime(e.autoType),e.paused?'#b6b6c2':'#ffda78')
  }
}
// Cached resource emblems keep the cost of dense groves and distant mines
// to one image per node, even when the player is zoomed all the way out.
const resourceArt=new Map()
function emblem(c,faction,type,zoom) {
  const key=faction+type
  let art=resourceArt.get(key)
  if(!art){
    art=buffer(96)
    const ctx=art.getContext('2d')
    oval(ctx,48,48,47,47,'#182229c9')
    drawResource(ctx,faction,type,48,48,95)
    resourceArt.set(key,art)
  }
  const size=clamp(23/zoom,19,28)
  drawArt(c,art,-size/2,-12-size/2,size,size)
}
// A projected one-tile displacement on each isometric axis is 33 x 17.
// Project the whole circle, not the bounding box of the building art.
function rangeRing(c,{x,y},radius,zoom,kind,{sx,sy}){
  const a=radius*Math.SQRT2*X,b=radius*Math.SQRT2*Y
  const cx=sx(x,y),cy=sy(x,y)
  const attack=kind==='attack'
  c.save()
  oval(c,cx,cy,a,b,attack?'#ffc14b16':kind==='district'?'#8ce8ef0a':kind==='blocked'?'#ff937819':'#e8ffba12')
  c.lineWidth=(attack?5:4)/zoom;c.strokeStyle='#14202888';c.stroke()
  if(attack){
    c.lineWidth=2.7/zoom;c.strokeStyle='#d19643';c.stroke()
    c.setLineDash([12/zoom,6/zoom])
    c.lineWidth=2/zoom;c.strokeStyle='#fff7d1';c.stroke()
    c.setLineDash([])
    for(const [dx,dy] of [[a,0],[-a,0],[0,b],[0,-b]]){
      const u=cx+dx,v=cy+dy
      for(const [size,col] of [[6,'#32261c'],[5,'#ffe4a1'],[3.5,'#c38937'],[1.5,'#fff7d1']]){
        const r=size/zoom
        polygon(c,[u-r,v,u,v-r,u+r,v,u,v+r],col)
      }
    }
  }else{
    c.setLineDash((kind==='district'?[3,5]:[8,5]).map(n=>n/zoom))
    c.lineWidth=1.75/zoom
    c.strokeStyle=kind==='district'?'#8ce8ef':kind==='upgraded'?'#ffda69':kind==='blocked'?'#ff9378':'#a3f3c5'
    c.stroke()
  }
  c.restore()
}

function coverage(c,info,zoom,view){
  const {point,range,gather,district}=info
  if(district)rangeRing(c,district.home,district.radius,zoom,'district',view)
  if(range)rangeRing(c,point,range,zoom,'attack',view)
  if(info.blockedRadius)rangeRing(c,point,info.blockedRadius,zoom,'blocked',view)
  if(!gather)return
  rangeRing(c,point,gather.radius,zoom,point.upgraded?'upgraded':'gather',view)
  c.save()
  for(const {e,improved} of gather.nodes){
    c.setLineDash(improved?[]:[3/zoom,4/zoom])
    const tone=improved?(point.upgraded?'#ffda69':'#a3f3c5'):'#dad0bb'
    const x=view.sx(e.x,e.y),y=view.sy(e.x,e.y)
    if(e.type==='farm'){
      c.save();c.translate(x,y);view.ground(c)
      c.beginPath();c.moveTo(-62,0);c.lineTo(0,32);c.lineTo(62,0);c.lineTo(0,-32);c.closePath()
      c.lineWidth=4/zoom;c.strokeStyle='#14202899';c.stroke()
      c.lineWidth=2/zoom;c.strokeStyle=tone;c.stroke()
      c.restore()
    }else ring(c,x,y,spriteSize(e).radius+1,tone,1.8/zoom)
  }
  c.restore()
}
// Match both cardinal neighbors and diagonal-only joins. Skip the diagonal
// across an ordinary right-angle turn so it doesn't fill in the entire corner.
function fenceLinks(barriers,{x,y}){
  const next=(u,v)=>inside(x+u,y+v)&&barriers.has(cell(x+u,y+v))
  const links=[]
  for(const s of [-1,1]){
    if(next(s,0))links.push([s,0])
    if(next(0,s))links.push([0,s])
    for(const t of [-1,1])if(!next(s,0)&&!next(0,t)&&next(s,t))links.push([s,t])
  }
  return links
}

// Keep gate art whole. At bends, draw only the connected half of the fence
// in each direction. Diagonal neighbors meet at the shared tile corner.
function barrier(c,art,color,time,tick,links,view){
  const gate=art.type==='gate'||art.type==='stonegate'
  const list=links?.length?links:[[1,0]]
  const straight=list.length===2&&list[0][0]===-list[1][0]&&list[0][1]===-list[1][1]
  const whole=gate||list.length===1||straight
  const arms=whole?[list[0]]:list
  for(const [u,v] of arms){
    const dx=view.sx(u,v),dy=view.sy(u,v)
    if(!gate&&Math.abs(dx)<7){
      drawFenceEnd(c,art,color,dx,dy,whole)
      continue
    }
    const reverse=dx*dy<0
    const axis=reverse?'y':'x'
    if(whole&&!view.rotated&&(!u||!v)){
      drawSprite(c,{...art,axis},color,time,false,tick)
      continue
    }
    c.save()
    // Undo the painted slope and shear the upright posts onto the current baseline.
    c.transform(Math.max(.31,Math.abs(dx)/X),((dx<0?-dy:dy)-(reverse?-Y:Y))/X,0,1,0,0)
    if(!whole){
      c.beginPath();c.rect(dx<0?-29:-2,-80,31,112);c.clip()
    }
    drawSprite(c,{...art,axis},color,time,false,tick)
    c.restore()
  }
}
function buildGhost(c,g,pid,ui,time,zoom,{x,y,ok,links,join},view) {
  const r=Math.floor(TYPES[ui.build].radius)
  const fill=join?'#50e7ff42':ok?'#6afa8c5e':'#f131356b'
  const line=join?'#89f4ff':ok?'#c6ffb8':'#ffbeab'
  c.save()
  c.translate(view.sx(x,y),view.sy(x,y))
  if(ui.build==='farm'){
    view.ground(c)
    c.globalAlpha=ok?.76:.52
    farmIcon(c,colorOf(g,pid))
    c.globalAlpha=1
    polygon(c,[-66,0,0,-34,66,0,0,34],fill)
    c.strokeStyle=line;c.lineWidth=1.8/zoom;c.stroke()
    c.restore()
    return
  }
  if(view.rotated){c.save();view.ground(c)}
  for(let u=-r;u<=r;u++) for(let v=-r;v<=r;v++) {
    const a=sx(u,v),b=sy(u,v)
    polygon(c,[a-X,b,a,b-Y,a+X,b,a,b+Y],fill)
    c.strokeStyle=line;c.lineWidth=1/zoom;c.stroke()
  }
  if(view.rotated)c.restore()
  if(join){
    oval(c,0,0,4/zoom,4/zoom,'#84f2ff')
    c.restore()
    return
  }
  c.globalAlpha=ok ? .72 : .45
  const art={x,y,id:0,p:pid,faction:g.players[pid].faction,age:g.players[pid].age,type:ui.build,progress:1,queue:[],hit:-100}
  if(isFence(ui.build))barrier(c,art,colorOf(g,pid),time,g.tick,links,view)
  else drawSprite(c,art,colorOf(g,pid),time,false,g.tick)
  c.restore()
}
// A plan stands like a pale drawing on the ground until the first villager
// arrives. Only the team that made it can see it.
function planGhost(c,e,color,time,zoom,links,view) {
  const r=e.type==='farm'?1:Math.floor(TYPES[e.type].radius)+.5
  c.save()
  c.translate(view.sx(e.x,e.y),view.sy(e.x,e.y))
  if(view.rotated){c.save();view.ground(c)}
  polygon(c,[0,-2*r*Y,2*r*X,0,0,2*r*Y,-2*r*X,0],'#9fe6ff3d')
  c.setLineDash([5/zoom,4/zoom])
  c.lineWidth=1.6/zoom;c.strokeStyle='#d6f6ffd9';c.stroke()
  c.setLineDash([])
  if(e.type==='farm'){c.globalAlpha=.4;farmIcon(c,color)}
  if(view.rotated)c.restore()
  if(e.type!=='farm'){
    const art={...e,plan:null,progress:1,hp:e.maxHp,queue:[]}
    c.globalAlpha=.5
    if(links)barrier(c,art,color,time,0,links,view)
    else drawSprite(c,art,color,time,false,0)
  }
  c.restore()
}
function spellGhost(c,g,pid,{mouse,spell},mask,zoom,scene,{sx,sy}) {
  const id=spell.card,card=CARDS[id],x=sx(mouse.x,mouse.y),y=sy(mouse.x,mouse.y)
  const range=card.radius*Math.hypot(X,X)
  const targets=spellTargets(g,g.players[pid],id,mouse.x,mouse.y)
  const color=targets.length?spellColor(id):'#ff896f'
  c.save()
  oval(c,x,y,range,range*Y/X,color+'2b')
  c.strokeStyle=color;c.lineWidth=2/zoom;c.setLineDash([9,4]);c.stroke()
  c.setLineDash([])
  for(const {e,x:u,y:v} of scene){
    if(targets.includes(e))ring(c,u,v,spriteSize(e).radius+4,color,2.6/zoom)
  }
  const label=mask[cell(mouse.x,mouse.y)]!==2?'Scout this area':!targets.length?'No valid targets':
    card.name+' · '+targets.length+' / '+card.limit
  caption(c,label,x,y-32/zoom,zoom,color)
  c.restore()
}
function powerGhost(c,g,pid,mouse,mask,zoom,{sx,sy}) {
  const x=sx(mouse.x,mouse.y), y=sy(mouse.x,mouse.y)
  const radius=powerFor(g.players[pid]).radius*Math.hypot(X,X)
  const valid=inside(mouse.x,mouse.y)&&mask[cell(mouse.x,mouse.y)]===2
  c.save()
  oval(c,x,y,radius,radius*Y/X,valid?'#fff38230':'#ec674833')
  c.setLineDash([8,5]);c.lineWidth=2.4/zoom;c.strokeStyle=valid?'#ffee84':'#ff8064';c.stroke()
  c.restore()
}
function pulse(c,mark,time,zoom,{sx,sy}) {
  const age=(time-mark.time)/820
  if(age<0||age>1)return
  const x=sx(mark.x,mark.y),y=sy(mark.x,mark.y)
  c.save()
  c.globalAlpha=1-age**2
  const color=mark.color||'#fdf7a8'
  ring(c,x,y,10+age*26,color,2.35/zoom)
  c.translate(x,y)
  for(let i=0;i<4;i++){
    c.rotate(Math.PI*.5)
    const offset=11+7*(1-age)
    polygon(c,[-5,offset+6,0,offset,5,offset+6],color)
  }
  c.restore()
}

// Keep previous positions locally for interpolation. Replays may advance by
// more than one tick in a frame, and large jumps should not smear across the map.
function motion() {
  let match=null,tick=-1
  const positions=new Map()
  return (g,alpha=1,view)=>{
    if(match!==g){match=g;tick=-1;positions.clear()}
    if(tick!==g.tick) {
      const contiguous=tick+1===g.tick
      tick=g.tick
      for(const e of g.entities) {
        // Only the scaffolding advances. Keep the base at its exact map position.
        if(e.progress<1) {
          const old=contiguous?positions.get(e.id)?.progress:null
          positions.set(e.id,{before:old??e.progress,progress:e.progress})
          continue
        }
        if(TYPES[e.type].kind!=='unit')continue
        const prev=positions.get(e.id)
        const smooth=contiguous&&prev&&(prev.x-e.x)**2+(prev.y-e.y)**2<1.3
        positions.set(e.id,{ax:smooth?prev.x:e.x,ay:smooth?prev.y:e.y,x:e.x,y:e.y})
      }
      for(const id of positions.keys())if(!g.ids[id]||g.ids[id].progress===1)positions.delete(id)
    }
    return e=>{
      const m=positions.get(e.id)
      if(!m)return e
      if(m.progress!=null)return {...e,progress:m.before+(m.progress-m.before)*alpha}
      const p={x:m.ax+(m.x-m.ax)*alpha,y:m.ay+(m.y-m.ay)*alpha}
      if(view?.rotated&&e.moving&&(m.x!==m.ax||m.y!==m.ay))p.flip=view.sx(m.x-m.ax,m.y-m.ay)<0
      return p
    }
  }
}

// Follow a target only while it is known. Otherwise use the player's ordered
// coordinates or last sighting, never an enemy's hidden live position.
function destination(g,order,mask) {
  if(!order)return null
  const target=g.ids[order.target]
  if(target&&(target.plan||mask[cell(target.x,target.y)]>=(target.p<0?1:2)))return target
  if(Number.isFinite(order.x)&&Number.isFinite(order.y)&&inside(order.x,order.y))return order
  return null
}
// Show both endpoints but animate only the active leg. Do not infer a
// navigable road from the connector; units still follow the terrain.
function tradeLeg(c,x,y,terminal,active,zoom,{sx,sy}) {
  const a=sx(terminal.x,terminal.y),b=sy(terminal.x,terminal.y)
  c.save()
  c.beginPath();c.moveTo(x,y);c.lineTo(a,b)
  if(!active)c.lineDashOffset=0
  c.setLineDash([2/zoom,7/zoom])
  c.lineWidth=4.3/zoom;c.strokeStyle=active?'#211b26c9':'#211b266e';c.stroke()
  c.lineWidth=2.5/zoom;c.strokeStyle=active?'#ffe586':'#fbefc87a';c.stroke()
  c.setLineDash([])
  ring(c,a,b,spriteSize(terminal).radius+3,active?'#ffdc75':'#f9e4bb90',1.7/zoom)
  c.restore()
}
// Formation slots spread around the command point. Collapse nearby slots
// into one actual route per order, preserving up to four independent squads.
// Only use destinations the player can see or has explicitly ordered.
export function representativeTrails(g,selected,pid,mask){
  const groups=[]
  const span=Math.ceil(Math.sqrt(selected.size))
  for(const id of selected){
    const e=g.ids[id]
    if(!e||e.p!==pid)continue
    // Hold has no point, and a target may have disappeared into fog.
    // Keep earlier known waypoints visible in both cases.
    let last,end
    for(let i=(e.pending?.length||0)-1;i>=-1&&!end;i--){
      last=i<0?e.order:e.pending[i]
      end=destination(g,last,mask)
    }
    if(!end)continue
    const first=destination(g,e.order,mask)||end
    const near=(a,b)=>Math.abs(a.x-b.x)<span&&Math.abs(a.y-b.y)<span
    let group=groups.find(k=>k.kind===last.kind&&near(k.end,end)&&near(k.first,first))
    if(!group){
      if(groups.length>=4)continue
      group={first,end,kind:last.kind,items:[],x:0,y:0}
      groups.push(group)
    }
    group.items.push({id,end});group.x+=end.x;group.y+=end.y
  }
  return new Set(groups.map(k=>{
    const x=k.x/k.items.length,y=k.y/k.items.length
    const d=a=>(a.end.x-x)**2+(a.end.y-y)**2
    return k.items.reduce((a,b)=>d(b)<d(a)?b:a).id
  }))
}
function hostileOrder(g,pid,order,spot){
  return order.kind==='attack'||order.kind==='attackMove'||
    (order.kind==='target'&&spot.p>=0&&spot.p!==pid&&!allied(g,pid,spot.p))
}
// One numbered route per squad, even if twenty villagers share a build
// queue. Use only visible targets, never an enemy's location behind fog.
export function queuedWaypoints(g,queued,pid,mask){
  const points=[]
  for(const id of representativeTrails(g,queued,pid,mask)){
    const e=g.ids[id]
    if(!e.pending?.length)continue
    let step=0
    for(let i=-1;i<e.pending.length;i++){
      const order=i<0?e.order:e.pending[i]
      const point=destination(g,order,mask)
      if(!point)continue
      points.push({x:point.x,y:point.y,step:++step,hostile:hostileOrder(g,pid,order,point)})
    }
  }
  return points
}
function drawWaypoints(c,points,zoom,{sx,sy}){
  c.save()
  c.scale(1/zoom,1/zoom)
  c.font='700 12px "DM Sans",sans-serif'
  c.textAlign='center';c.textBaseline='middle';c.lineWidth=1.5
  const drawn=[]
  for(const point of points){
    const x=sx(point.x,point.y)*zoom,y=sy(point.x,point.y)*zoom
    // Keep dense wall lines and return trips readable at low zoom.
    if(drawn.some(p=>(x-p.x)**2+(y-p.y)**2<22**2))continue
    drawn.push({x,y})
    const ink=point.hostile?'#ffad8a':point.step===1?'#ffe197':'#b0f4ff'
    c.strokeStyle=ink
    oval(c,x,y+12,10,10,'#091528f0');c.stroke()
    c.fillStyle=ink;c.fillText(String(point.step),x,y+12)
  }
  c.restore()
}
function orders(c,g,selected,pid,mask,now,zoom,position,view) {
  const {sx,sy}=view
  const flags=[],queued=new Set()
  if(!selected.size)return {flags,queued}
  c.save();c.lineCap='round'
  c.lineDashOffset=-now*.019/zoom
  const trails=selected.size>20?representativeTrails(g,selected,pid,mask):null
  for(const id of selected) {
    const e=g.ids[id]
    if(!e||e.p!==pid)continue
    const from=position(e)
    let x=sx(from.x,from.y),y=sy(from.x,from.y)
    if(e.rally&&TYPES[e.type]?.kind==='building') {
      const to=destination(g,e.rally,mask)
      if(!to)continue
      const a=sx(to.x,to.y),b=sy(to.x,to.y)
      c.setLineDash([1/zoom,7/zoom])
      c.beginPath();c.moveTo(x,y);c.lineTo(a,b)
      c.lineWidth=4.3/zoom;c.strokeStyle='#163047a1';c.stroke()
      c.lineWidth=2.45/zoom;c.strokeStyle='#fff5bb';c.stroke()
      flags.push({x:a,y:b})
      continue
    }
    const n=e.pending?.length||0
    if(!e.order&&!n)continue
    if(trails&&!trails.has(id))continue
    if(n)queued.add(id)
    if(e.order?.kind==='trade'){
      const home=g.ids[e.order.home],target=destination(g,e.order,mask)
      if(!home||!target)continue
      const back=e.order.returning
      tradeLeg(c,x,y,back?target:home,false,zoom,view)
      tradeLeg(c,x,y,back?home:target,true,zoom,view)
      x=sx(home.x,home.y);y=sy(home.x,home.y)
    }
    for(let j=e.order?.kind==='trade'?0:-1;j<n;j++) {
      const order=j<0?e.order:e.pending[j]
      const spot=destination(g,order,mask)
      if(!spot)continue
      const a=sx(spot.x,spot.y),b=sy(spot.x,spot.y)
      const hostile=hostileOrder(g,pid,order,spot)
      c.strokeStyle=hostile?'#ff927cce':j<0?'#fffaccaa':'#bcf7ffe5'
      c.lineWidth=1.4/zoom
      c.setLineDash(j<0?[4/zoom,7/zoom]:[2/zoom,6/zoom])
      c.beginPath();c.moveTo(x,y);c.lineTo(a,b);c.stroke()
      if(n) {
        c.setLineDash([])
        oval(c,a,b,3.45/zoom,3.45/zoom,hostile?'#ff9475':j<0?'#ffe697':'#9ee9f8')
        c.strokeStyle='#152639';c.lineWidth=1.3/zoom;c.stroke()
      }
      x=a;y=b
    }
  }
  c.restore()
  return {flags,queued}
}
function rallyFlag(c,spot,color,now,zoom) {
  c.save();c.translate(spot.x,spot.y);c.scale(1/zoom,1/zoom)
  c.lineJoin='round';c.lineCap='round'
  ring(c,0,0,9,'#ffec9e',1.6)
  c.beginPath();c.moveTo(0,0);c.lineTo(0,-30)
  c.lineWidth=4;c.strokeStyle='#202839';c.stroke()
  c.lineWidth=1.6;c.strokeStyle='#ffe4a1';c.stroke()
  const sway=Math.sin(now*.006)*1.8
  polygon(c,[0,-28,7,-29,19,-26+sway,14,-21+sway,19,-16+sway,7,-18,0,-17],color)
  c.strokeStyle='#1d2b39';c.lineWidth=2;c.stroke()
  c.strokeStyle='#fff1c1';c.lineWidth=.85;c.stroke()
  oval(c,0,-30,2.2,2.2,'#ffd667')
  c.restore()
}

// A roof, tower or canopy can completely hide a unit just behind it. Fade
// only the foreground prop while the two silhouettes overlap. Picking still
// uses the unit's actual interpolated position, even when it's under a tree.
function sceneryOpacity(scene,i) {
  const {e,x,y}=scene[i]
  if(e.type!=='wood' && e.type!=='post' && TYPES[e.type].kind!=='building')return 1
  const {height,width}=spriteSize(e)
  let fade=0
  for(let j=i-1;j>=0;j--) {
    const other=scene[j]
    const depth=y-other.y
    if(depth>height)break
    if(TYPES[other.e.type].kind!=='unit')continue
    // Soften the overlap boundary. Workers skimming a wall used to toggle
    // the entire building between solid and half transparent every crossing.
    const over=(depth+spriteSize(other.e).height*.4)/height
    const side=width*(.46-.34*over**2)-Math.abs(other.x-x)
    const margin=Math.min(depth,(.94-over)*height,side)
    fade=Math.max(fade,margin/Math.min(9,.24*height))
    if(fade>=1)return .53
  }
  return 1-.47*fade*fade*(3-2*fade)
}
// The dark corners never change, so let the browser keep them as their own
// layer above the canvas. Without a page (tests, tools) paint them directly.
function vignette(canvas) {
  if(typeof canvas.after!=='function')return shade
  const layer=document.createElement('div')
  layer.setAttribute('aria-hidden','true')
  layer.className='field-shade'
  canvas.after(layer)
  let size=0
  return (c,w,h)=>{
    const inner=Math.round(Math.min(w,h)*.29)
    if(inner===size)return
    size=inner
    layer.style.background='radial-gradient(circle farthest-corner,rgba(9,22,38,0) '+inner+'px,rgba(9,22,38,.24) 100%)'
  }
}
function shade(c,w,h) {
  const outer=Math.hypot(w,h)/2
  const fade=c.createRadialGradient(w/2,h/2,Math.min(w,h)*.29,w/2,h/2,outer)
  fade.addColorStop(0,'rgba(9,22,38,0)')
  fade.addColorStop(1,'rgba(9,22,38,.24)')
  c.fillStyle=fade;c.fillRect(0,0,w,h)
}

const NOTHING=new Set()
function unitArt(g,e,p,mask,view){
  let flip=p.flip
  if(flip===undefined){
    const aim=g.ids[e.foe]||g.ids[e.order?.target]
    if(aim&&mask[cell(aim.x,aim.y)]===2)flip=view.sx(aim.x-e.x,aim.y-e.y)<0
    else flip=view.cos<0?!e.flip:e.flip
  }
  return flip===e.flip?e:{...e,flip}
}

export function createWorld(canvas,mini,handheld=false) {
  const c=canvas.getContext('2d',{alpha:false})
  const camera={x:40,y:40,zoom:1,angle:0}
  const map=smallMap(mini,camera), fog=fogTexture()
  let current=null,terrain=null
  const interpolate=motion(),corners=vignette(canvas)
  let axes=isometric()
  // What this seat can see only changes on a simulation tick, or when a
  // building, power or surrender edits the list between two ticks.
  let seen=null
  const shown=new Uint8Array(N*N),marked=new Map(),plots=[]
  let fogAge=0
  const after=createAftermath(handheld),sky=createSky()
  const still=globalThis.matchMedia?.('(prefers-reduced-motion: reduce)')
  // What the falling pieces of a building or a joined wall are cut from.
  const portrait=(g,before)=>e=>{
    const color=colorOf(g,e.p),art={...e,hp:e.maxHp,stun:0,hit:-100}
    const links=isFence(e.type)&&fenceLinks(before.barriers,e)
    return ctx=>{
      setOrigin()
      if(links)barrier(ctx,art,color,0,0,links,projection())
      else{drawSprite(ctx,art,color,0,false,0);drawStandard(ctx,art,color,0)}
    }
  }
  function survey(g,mask,pid,tool){
    if(seen&&seen.tick===g.tick&&seen.mask===mask&&seen.list===g.entities&&seen.count===g.entities.length&&seen.tool===tool)return seen
    const objects=[],barriers=new Set()
    const remembered=terrain.wear.update(mask)
    plots.length=0
    const add=e=>{
      // A plan is only for the team that made it, wherever on the map it is.
      const level=!e.plan?mask[cell(e.x,e.y)]:mask===fullVision||e.p===pid||allied(g,pid,e.p)?2:0
      if(!level||level<2&&e.p>=0)return
      if(isFence(e.type))barriers.add(cell(e.x,e.y))
      if((e.type==='farm'||e.type==='mill')&&!e.plan)plots.push({e,x:sx(e.x,e.y),y:sy(e.x,e.y)})
      objects.push({e,level})
    }
    for(const e of g.entities)add(e)
    for(const e of remembered)add(e)
    after.observe(g,seen,objects,e=>colorOf(g,e.p),portrait(g,seen))
    const shade=tool?plotMap(g,pid,tool):null,look=!tool?'':layer.wall?'wall':'site'
    if(layer.look!==look){layer.look=look;ground.renew()}
    seen={tick:g.tick,mask,list:g.entities,count:g.entities.length,tool,objects,barriers}
    changes(g,mask,shade)
    layer.shade=shade
    return seen
  }
  // Repaint only the stored squares under new fog, tracks and farms.
  function changes(g,mask,shade){
    const {sx,sy}=projection(),before=shade&&layer.shade
    if(before)for(let i=0;i<N*N;i++)if(shade[i]!==before[i]){
      const x=sx(i%N+.5,Math.floor(i/N)+.5),y=sy(i%N+.5,Math.floor(i/N)+.5)
      ground.touch(x-52,y-52,x+52,y+52)
    }
    for(let i=0;i<N*N;i++)if(shown[i]!==mask[i]){
      // Rock and trees reach further up at the moment they come to light.
      const rise=terrain.relief&&!shown[i]?150:90
      shown[i]=mask[i];fogAge++
      const x=sx(i%N+.5,Math.floor(i/N)+.5),y=sy(i%N+.5,Math.floor(i/N)+.5)
      ground.touch(x-130,y-rise,x+130,y+90)
    }
    const kept=new Set()
    const mark=(key,value,x,y,w,h)=>{
      kept.add(key)
      const old=marked.get(key)
      if(old?.value===value)return
      const u=sx(x,y),v=sy(x,y)
      if(old)ground.touch(...old.area)
      const area=[u-w,v-h,u+w,v+h]
      marked.set(key,{value,area})
      ground.touch(...area)
    }
    terrain.wear.marks((kind,e,value,reach)=>mark(kind+e.id,value,e.x,e.y,reach,reach))
    for(const {e} of plots)mark('p'+e.id,e.type+plotIndex(e)+colorOf(g,e.p),e.x,e.y,212,212)
    for(const [key,{area}] of marked)if(!kept.has(key)){marked.delete(key);ground.touch(...area)}
  }
  const layer={g:null,mask:null,basis:null,zoom:1,dpr:1,fogged:null,shade:null,wall:false,look:''}
  const ground=createGround((c,l,t,r,b)=>{
    const {g,mask,basis,zoom,fogged,shade}=layer
    c.save()
    c.save();c.resetTransform();c.fillStyle='#0c1a26';c.fillRect(0,0,c.canvas.width,c.canvas.height);c.restore()
    const half=N*X,end=N*Y
    const [x0,y0,x1,y1]=basis.bounds(l,t,r,b)
    if(basis.rotated)basis.ground(c)
    c.drawImage(terrain.floor,-half,0,half*2,end*2)
    terrain.wear.draw(c,mask,x0,y0,x1,y1)
    paintFarms(c,plots.filter(({x,y})=>x>x0-260&&x<x1+260&&y>y0-170&&y<y1+170),NOTHING,null,zoom,p=>colorOf(g,p))
    if(terrain.relief){
      // Rock and forest stand upright however the ground is turned.
      c.restore();c.save()
      terrain.relief.paint(c,basis,l,t,r,b,fogged?mask:null,c.getTransform().a)
      if(basis.rotated)basis.ground(c)
    }
    if(fogged) {
      c.save();c.transform(X,Y,-X,Y,0,0)
      c.drawImage(fog(mask,fogAge,isCampus(g.map),!!shade),0,0,N,N)
      c.restore()
    }
    if(shade)shadePlots(c,shade,{l:x0,t:y0,r:x1,b:y1},zoom,layer.dpr,layer.wall)
    c.strokeStyle='#a98b54';c.lineWidth=1.5/zoom
    c.beginPath();c.moveTo(0,0);c.lineTo(half,end);c.lineTo(0,end*2)
    c.lineTo(-half,end);c.closePath();c.stroke()
    c.restore()
  })
  function projection(){
    if(axes.angle!==camera.angle)axes=isometric(camera.angle)
    return axes
  }
  const view=()=>{
    const {clientWidth,clientHeight}=sizeOf(canvas)
    return fieldView(camera,clientWidth,clientHeight,Math.min(2,window.devicePixelRatio||1),projection())
  }
  const scene=[],pool=[],field={}
  // Follow a visible, moving target up to contact. Once struck, ground dust
  // should stay where the projectile landed, even if the rider keeps moving.
  const impacts=new WeakMap()
  // Pan and zoom accumulate subpixel input between frames. Picking and screen
  // labels use the aligned view so both agree with the rendered foundation.
  function cameraPoint(x,y) {
    const {clientWidth,clientHeight}=sizeOf(canvas)
    const u=(x-clientWidth/2)/(camera.zoom*X)
    const v=(y-clientHeight/2)/(camera.zoom*Y)
    const offset=projection().inverse(u,v)
    return {x:camera.x+offset.x,y:camera.y+offset.y}
  }
  function point(x,y) {
    const {left,top,rx,ry}=view()
    const u=(x-left/rx)/(camera.zoom*X)
    const v=(y-top/ry)/(camera.zoom*Y)
    return projection().inverse(u,v)
  }
  function screen(x,y) {
    const {left,top,rx,ry}=view()
    const {sx,sy}=projection()
    return {
      x:left/rx+sx(x,y)*camera.zoom,
      y:top/ry+sy(x,y)*camera.zoom
    }
  }
  function hit(clientX,clientY) {
    const u=point(clientX,clientY)
    const {sx,sy}=projection()
    const xx=sx(u.x,u.y),yy=sy(u.x,u.y)
    const pad=clamp(5/camera.zoom,3,10)
    let best=null,cost=Infinity,ground=null
    // Give small troops priority over a tree canopy or the keep behind them.
    // In overlapping groups, prefer the sprite closest to the click.
    for(let i=scene.length-1;i>=0;i--) {
      const {e,x,y,idleY,level}=scene[i]
      if(level===1&&(e.type==='wood'||e.type==='gold'||e.type==='stone'))continue
      if(e.type==='farm'){
        if(Math.abs(u.x-e.x)<=1&&Math.abs(u.y-e.y)<=1)ground=e
        continue
      }
      if(idleY!=null && Math.hypot(xx-x,yy-idleY)*camera.zoom<10)return e
      const {width,height,radius}=spriteSize(e)
      const unit=TYPES[e.type].kind==='unit'
      const dx=Math.abs(xx-x)
      const under=unit?5:radius*.39
      const dy=yy-y
      if(e.type==='relic'){
        // A small grounded object still needs a usable pointer target at
        // tactical zoom. Prefer the can to overlapping neutral scenery.
        const reach=Math.max(14,14/camera.zoom)
        const score=(dx/reach)**2+((dy+7.5)/(reach+2))**2
        if(score<=1&&score<cost){cost=score;best=e}
        continue
      }
      if(dx>width/2+pad||dy < -height-pad||dy>under+pad)continue
      const score=(dx/(width/2+pad))**2+((dy+height*.36)/(.64*height+pad))**2
      if(score>1.31 && dx>width*.31)continue
      const d=score+(unit?0:2)+i*-.0003
      if(d<cost){cost=d;best=e}
    }
    return best||ground
  }
  function draw(g,pid,ui) {
    if(current!==g) {
      current=g;terrain=buildTerrain(g,handheld)
      seen=null;marked.clear();shown.fill(255);ground.clear();after.clear()
      layer.shade=null
    }
    const now=performance.now(),time=now/1000
    const dpr=Math.min(2,window.devicePixelRatio||1)
    const {w,h}=resize(canvas,c,dpr)
    if(w<=0||h<=0)return
    const zoom=camera.zoom
    const basis=projection(),{sx,sy}=basis
    const frame=fieldView(camera,w,h,dpr,basis),{rx,ry}=frame
    let {left,top}=frame
    const minX=-left/(rx*zoom),minY=-top/(ry*zoom)
    const maxX=minX+w/zoom,maxY=minY+h/zoom
    const active=g.winner==null&&!g.players[pid]?.dead
    const teammateAlive=g.players.some(other=>!other.dead&&allied(g,pid,other.id))
    const restricted=active||(g.winner==null&&teammateAlive)
    const mask=restricted?vision(g,pid):fullVision
    const alpha=clamp(ui.alpha??1,0,1)
    const selected=new Set(ui.selected)
    const base=interpolate(g,alpha,basis)
    const position=ui.predictions?ui.predictions.frame(base,now):base
    // Everything the ground shows about a building in hand is painted once,
    // and again only where the fog or the plots around it change.
    const tool=active&&ui.build||null
    layer.g=g;layer.mask=mask;layer.basis=basis;layer.zoom=zoom;layer.dpr=dpr
    layer.wall=tool==='palisade'||tool==='wall'
    const {objects,barriers}=survey(g,mask,pid,tool)
    scene.length=0
    for(const {e,level} of objects) {
      // Units drift by less than two tiles between ticks. Leave everything
      // far outside the window alone before working out its exact pose.
      const x0=sx(e.x,e.y),y0=sy(e.x,e.y)
      if(x0<minX-220||x0>maxX+220||y0<minY-170||y0>maxY+250)continue
      const p=position(e),x=p===e?x0:sx(p.x,p.y),y=p===e?y0:sy(p.x,p.y)
      if(x<minX-120||x>maxX+120||y<minY-102||y>maxY+180)continue
      const art=basis.rotated&&TYPES[e.type].kind==='unit'?unitArt(g,e,p,mask,basis):e.progress<1?p:e
      const item=pool[scene.length]??={e,x,y,level,art,idleY:null}
      item.e=e;item.x=x;item.y=y;item.level=level;item.art=art;item.idleY=null
      scene.push(item)
    }
    scene.sort((a,b)=>a.y-b.y || a.x-b.x)

    const ax=rx*zoom,ay=ry*zoom,sparse=g.fx.length>85||zoom<.63
    const v=Object.assign(field,{g,mask,now:g.tick+alpha,left,top,ax,ay,minX,maxX,minY,maxY,sx,sy,time,sparse,dpr,calm:!!still?.matches})
    const jolt=after.shake(v)
    if(jolt){v.left=left+=jolt.x;v.top=top+=jolt.y}
    if(layer.fogged!==restricted){layer.fogged=restricted;ground.clear()}
    c.save()
    ground.draw(c,{left,top,sx:ax,sy:ay,turn:basis.angle,width:canvas.width,height:canvas.height})
    c.setTransform(ax,0,0,ay,left,top)
    const bounds=basis.bounds(minX,minY,maxX,maxY)
    if(basis.rotated){c.save();basis.ground(c)}
    shimmer(c,terrain.water,time,mask,...bounds)
    outlineFarms(c,plots,selected,ui.hover,zoom)
    if(basis.rotated)c.restore()
    drawDucks(c,g,mask,time,zoom,basis)
    pixels=Math.max(ax,ay)
    drawSites(c,g,zoom,ui.mouse,basis)
    setDensity(ax,ay)
    after.ground(c,v)
    after.begin(v)
    c.setTransform(ax,0,0,ay,left,top)
    // A matching resource can move a station's foundation to an open tile.
    // Use the same snapped point for its production radius and its ghost.
    const aiming=active&&ui.mouse&&inside(ui.mouse.x,ui.mouse.y)
    const preview=aiming&&ui.build?placementInfo(g,pid,ui,mask,layer.shade):null
    const info=preview||(active&&!ui.build&&!ui.power&&!ui.spell&&selected.size===1?
      selectionInfo(g,pid,g.ids[ui.selected[0]],mask):null)
    if(preview)constructionGrid(c,preview.point,mask,zoom,sx,sy)
    if(info)coverage(c,info,zoom,basis)
    const {flags,queued}=orders(c,g,selected,pid,mask,now,zoom,position,basis)
    for(let i=0;i<scene.length;i++) {
      const {e,x,y,level}=scene[i]
      if(e.type==='farm'&&!e.plan)continue
      after.upright(c,v,y)
      const color=colorOf(g,e.p),focus=selected.has(e.id),hover=e.id===ui.hover
      if(focus||hover) {
        c.setTransform(ax,0,0,ay,left,top)
        const r=spriteSize(e).radius
        const fill=allied(g,pid,e.p)?mint:e.p>=0&&e.p!==pid?'#ff9478':focus?'#fff6ac':'#faffee'
        footRing(c,x,y,r+2,fill,(focus?2.25:1.5)/zoom)
      }
      if(e.plan){
        c.setTransform(ax,0,0,ay,left,top)
        setOrigin()
        planGhost(c,e,color,time,zoom,isFence(e.type)?fenceLinks(barriers,e):null,basis)
        continue
      }
      // Set the pose outright. Saving and restoring the whole canvas state
      // for every figure cost more than drawing it.
      let px=left+x*ax
      const py=top+y*ay
      if(TYPES[e.type].kind!=='unit'){
        c.globalAlpha=Math.min(level===1?.54:1,sceneryOpacity(scene,i))
      }
      const recoil=g.tick+alpha-e.hit
      if(e.type==='siege'&&e.variant!=='behemoth'&&recoil>=0&&recoil<3) {
        const kick=1-recoil/3
        px+=(scene[i].art.flip?1:-1)*4*kick*kick*ax
      }
      let art=scene[i].art
      const works=TYPES[e.type].kind==='building'&&!isFence(e.type)
      const fresh=works&&e.completedTick>0?g.tick+alpha-e.completedTick:SETTLE
      if(fresh<SETTLE&&!v.calm){
        // The finished building drops onto its foundation.
        const s=settle(fresh)
        c.setTransform(ax*(1.5-.5*s),0,0,ay*s,px,py)
        setOrigin()
      }else{
        c.setTransform(ax,0,0,ay,px,py)
        setOrigin(px,py)
      }
      // A lethal hit can trigger a new target or move order before the
      // bellow finishes. Keep the head pointed along the recorded shot.
      if(e.variant==='behemoth'&&recoil>=0&&recoil<6.25){
        const shot=g.fx.find(f=>f.type==='faultfire'&&f.sourceId===e.id&&f.tick===e.hit)
        if(shot)art={...art,flip:sx(shot.tx,shot.ty)<sx(shot.x,shot.y)}
      }
      if(isFence(e.type)){
        // Joined walls are sheared to meet their neighbors.
        setOrigin()
        barrier(c,art,color,time,g.tick+alpha,fenceLinks(barriers,e),basis)
      }else drawSprite(c,art,color,time,e.moving,g.tick+alpha)
      setOrigin()
      if(e.ceremonyTick!=null||e.healedTick!=null)drawBoon(c,e,g.tick+alpha,spriteSize(e).height)
      if(e.type==='gold'||e.type==='food')emblem(c,g.players[pid].faction,e.type,zoom)
      if(e.progress===1)drawStandard(c,e,color,time)
      if(e.hasteUntil>=g.tick||e.trailUntil>=g.tick)drawHaste(c,e,time)
      if(e.shield>0&&e.shieldUntil>=g.tick)drawWard(c,e,time,spriteSize(e).height)
      if(c.globalAlpha!==1)c.globalAlpha=1
      if(works){
        if(e.hp<e.maxHp*.66&&e.progress===1){
          setOrigin(px,py)
          drawBlaze(c,e,time,spriteSize(e),sparse)
          setOrigin()
        }else if(art.progress<e.progress)drawWorks(c,e,time,spriteSize(e))
        else if(fresh<SETTLE)drawThump(c,fresh,spriteSize(e))
      }else if(e.type==='worker'&&e.order&&!e.moving&&!sparse){
        const {kind,resource,source}=e.order
        drawChips(c,e,g.tick+alpha,kind==='gather'?source==='deer'?'':resource:kind==='clear'?'wood':kind)
      }
    }
    after.upright(c,v,Infinity)
    c.setTransform(ax,0,0,ay,left,top)
    setOrigin()
    for(const point of flags)rallyFlag(c,point,colorOf(g,pid),now,zoom)
    for(const fx of g.fx) {
      const shooter=fx.type==='faultfire'&&g.ids[fx.sourceId]
      const origin=shooter&&shooter.hp>0&&mask[cell(shooter.x,shooter.y)]===2?position(shooter):fx
      const x=sx(origin.x,origin.y),y=sy(origin.x,origin.y)
      const tx=fx.tx??fx.x,ty=fx.ty??fx.y
      const visible=mask[cell(fx.x,fx.y)]===2
      const age=g.tick+alpha-fx.tick
      const progress=age/fx.duration
      if(progress<0||progress>1)continue
      if(fx.type==='notice'){
        // Money back rises from the spot, even out of sight. Nobody else knows.
        if(fx.p===pid&&fx.paid){
          const {faction}=g.players[pid],back=[['food',food(faction).name],['gold',currency(faction).ticker]]
          c.save()
          c.globalAlpha=Math.min(1,(1-progress)*3)
          caption(c,back.filter(([r])=>fx.paid[r]).map(([r,name])=>'+'+fx.paid[r]+' '+name).join('  '),x,y-(24+progress*26)/zoom,zoom)
          c.restore()
        }
        continue
      }
      if(fx.flight!=null){
        const target=g.ids[fx.targetId]
        let point=impacts.get(fx)
        if(!point){
          const track=fx.type!=='faultfire'&&target&&mask[cell(tx,ty)]===2&&mask[cell(target.x,target.y)]===2
          point=track?position(target):{x:tx,y:ty}
          if(age>=fx.flight)impacts.set(fx,point)
        }
        const seen=mask[cell(point.x,point.y)]===2
        if(!seen)continue
        const u=sx(point.x,point.y),q=sy(point.x,point.y)
        if(Math.min(x,u)>maxX+110||Math.max(x,u)<minX-110||
          Math.min(y,q)>maxY+188||Math.max(y,q)<minY-80)continue
        const size=spriteSize({type:fx.targetType})
        const wall=TYPES[fx.targetType].kind==='building'
        const close=wall&&fx.type==='hit'
        // Short weapons meet the nearer facade, never stretch through a keep.
        const edge=close?1-Math.min(.75,size.width*.42/Math.max(1,Math.hypot(u-x,2*(q-y)))):1
        const z=size.height*(close?.14:wall?.32:.48)
        c.setTransform(ax,0,0,ay,left+x*ax,top+y*ay)
        setOrigin(left+x*ax,top+y*ay)
        drawCombat(c,fx,age,(u-x)*edge,(q-y)*edge,z,visible,seen,sparse)
        c.setTransform(ax,0,0,ay,left,top)
        setOrigin()
        continue
      }
      if(!visible)continue
      if(fx.type==='death'){
        // Buildings and guns make their own dust as they come down.
        if(x<minX-125||x>maxX+125||y<minY-83||y>maxY+160||TYPES[fx.eType]?.kind==='building'||fx.eType==='siege')continue
        c.save();c.translate(x,y)
        drawRubble(c,fx,progress,false,sparse)
        c.restore()
        continue
      }
      if(fx.type==='trade'){
        if(fx.p===pid){
          c.save()
          c.globalAlpha=Math.min(1,(1-progress)*4)
          caption(c,'+'+fx.gold+' '+currency(g.players[pid].faction).ticker,x,y-97-(20+progress*30)/zoom,zoom)
          c.restore()
        }
        continue
      }
      c.save();c.translate(x,y)
      if(fx.type==='spell')drawSpell(c,fx.card,progress,fx.radius*Math.hypot(X,X),Y/X,zoom)
      else drawEffect(c,fx,colorOf(g,fx.p),progress,sx(tx,ty)-x,sy(tx,ty)-y)
      c.restore()
    }
    after.dust(c,v)
    c.setTransform(ax,0,0,ay,left,top)
    sky(c,v)
    for(const item of scene)status(c,item,g,ui,selected,zoom,active?pid:-1)
    // Planned walls join the real ones without being remembered as built.
    const planned=preview||ui.pendingOrders?.length?new Set(barriers):barriers
    if(ui.pendingOrders?.length)for(const order of ui.pendingOrders){
      if(order.kind!=='build'||!order.tiles)continue
      const ghost={build:order.type}
      const fence=isFence(order.type)
      if(fence)for(const pt of order.tiles)planned.add(cell(pt.x,pt.y))
      for(const tile of order.tiles)buildGhost(c,g,pid,ghost,time,zoom,
        fence?{...tile,links:fenceLinks(planned,tile)}:tile,basis)
    }
    if(queued.size)drawWaypoints(c,queuedWaypoints(g,queued,pid,mask),zoom,basis)
    if(ui.marker)pulse(c,ui.marker,now,zoom,basis)
    if(preview){
      // Use exactly the same neighbor rule for a drag and its finished wall.
      for(const pt of preview.joins||[]){
        planned.add(cell(pt.x,pt.y))
        buildGhost(c,g,pid,ui,time,zoom,{...pt,join:true},basis)
      }
      if(isFence(ui.build))for(const pt of preview.points)planned.add(cell(pt.x,pt.y))
      for(const pt of preview.points){
        buildGhost(c,g,pid,ui,time,zoom,{...pt,links:fenceLinks(planned,pt)},basis)
      }
    }else if(aiming&&ui.spell)spellGhost(c,g,pid,ui,mask,zoom,scene,basis)
    else if(aiming&&ui.power)powerGhost(c,g,pid,ui.mouse,mask,zoom,basis)
    c.restore()
    corners(c,w,h)
    if(info)drawPlacementCard(c,info,screen(info.point.x,info.point.y),w,h,zoom,
      preview?screen(ui.mouse.x,ui.mouse.y):null)
    setDensity(0)
    map.draw(g,pid,mask,w,h,selected,objects,point)
  }
  return {camera,draw,size:()=>sizeOf(canvas),point,cameraPoint,screen,hit,interpolate,miniPoint:map.miniPoint}
}
