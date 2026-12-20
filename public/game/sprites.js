import {specialistSize,drawSpecialist} from './specialist-art.js'
import {drawQuakehorn} from './quake-art.js'
import {landSizes,drawLand} from './land-art.js'
import { farmIcon } from './farms.js'
import { paintMuster, frameFor } from './muster.js'
import { frames } from './frames.js'
// Age of Mook · painted miniatures. All coordinates are relative to the object's
// feet in a 66×34 isometric tile. Only the small animated parts are redrawn.
import { defaultColor } from './colors.js'
import { lightSprite } from './sunlight.js'
import { drawClanEffect } from './clanfx.js'
const sizes = {
  ...landSizes,
  farm:[132,36,60],
  keep: [146, 134, 76], barracks: [142, 90, 72], workshop: [135, 86, 70],
  range: [142, 82, 72], stable: [142, 90, 72], school: [144, 101, 73],
  house: [66, 59, 35], tower: [60, 89, 33],
  mill: [68, 83, 35], lumber: [66, 55, 34], mine: [66, 53, 34],
  monastery: [136, 117, 70], post: [70, 69, 35], market: [142, 97, 73], trader: [50, 37, 24],
  worker: [24, 32, 14], spear: [27, 39, 15], archer: [28, 34, 15],
  rider: [43, 46, 22], scout: [42, 47, 22], siege: [52, 34, 28],
  wood: [44, 64, 23], food: [50, 25, 25], gold: [52, 26, 26],
  monk: [34, 38, 15], relic: [44, 52, 22]
}
for (const [key,[width,height,radius]] of Object.entries(sizes)) sizes[key] = { width, height, radius }
// These dimensions fit the HUD portraits and pointer targets. Unit collision
// sizes are deliberately unchanged across clans.
const skins = {
  mooks:{worker:[34,38], scout:[42,41], archer:[39,36], spear:[33,41], rider:[46,48], siege:[68,45]},
  burd:{worker:[36,38], rider:[51,52], archer:[44,38]},
  mooch:{worker:[36,36], scout:[32,37], spear:[39,43], archer:[38,39], rider:[56,49], siege:[56,38]},
  salmon:{worker:[35,34], archer:[36,36], rider:[53,47]},
  husky:{worker:[36,41], archer:[38,41], spear:[38,37], rider:[57,48], siege:[54,39]},
  josh:{worker:[37,36], scout:[43,36], spear:[39,45], archer:[41,38], rider:[60,42], siege:[94,68]}
}
for(const group of Object.values(skins)) {
  for(const [key,[width,height]] of Object.entries(group)) group[key]={width,height,radius:sizes[key].radius}
}
function skinFor(e) {
  if(e.type==='siege' && e.faction==='mooks' && !(e.age>=3))return
  return skins[e.faction]?.[e.type]
}
const metrics = new Map()
const quakeSize={width:144,height:88,radius:38}
export function spriteSize(e) {
  if((e.variant||e.type)==='behemoth')return quakeSize
  const special=specialistSize(e)
  if(special)return special
  const key=frameFor(e)
  const frame=frames[key]
  if(!frame)return sizes[e.type]||sizes.worker
  if(!metrics.has(key))metrics.set(key,{width:frame[2]/3,height:frame[5]/3,radius:sizes[e.type].radius})
  return metrics.get(key)
}

const black = '#292329', wood = '#71462c', pale = '#fff1cb', dark = '#442e27', gold = '#e7b95d'
const shade = 'rgba(23,28,30,.27)', shade2 = 'rgba(21,26,29,.19)'
const tau = Math.PI*2, { sin, cos, PI } = Math
const palettes = new Map()
function colors(color) {
  if (!palettes.has(color)) {
    const n = parseInt(color.slice(1),16)
    const mix = (amount,r=23,g=28,b=47) => {
      const a = 1-amount
      return 'rgb('+[a*(n>>16)+amount*r,a*(n>>8&255)+amount*g,a*(n&255)+amount*b].map(Math.round)+')'
    }
    palettes.set(color,[mix(.81,12,16,26),mix(.51,11,17,30),mix(.19),color,mix(.34,255,250,218),mix(.69,255,252,226)])
  }
  return palettes.get(color)
}
function rng(seed) {
  return () => ((seed = Math.imul(seed,1664525)+1013904223 >>> 0)/4294967296)
}
function points(c,xy) {
  c.beginPath()
  c.moveTo(xy[0],xy[1])
  for (let i=2;i<xy.length;i+=2) c.lineTo(xy[i],xy[i+1])
}
function paint(c,f,s,w=1) {
  if (f) { c.fillStyle=f; c.fill() }
  if (s) { c.strokeStyle=s; c.lineWidth=w; c.stroke() }
}
function poly(c,f,xy,s,w) {
  points(c,xy); c.closePath(); paint(c,f,s,w)
}
function line(c,s,w,...xy) { points(c,xy); paint(c,null,s,w) }
function oval(c,f,x,y,rx,ry,s,w) {
  c.beginPath(); c.ellipse(x,y,rx,ry,0,0,tau); paint(c,f,s,w)
}
function rect(c,f,x,y,w,h) { c.fillStyle=f; c.fillRect(x,y,w,h) }
function star(c,x,y,r,f=pale) {
  c.save(); c.translate(x,y); c.scale(r,r)
  poly(c,f,[-1,0,-.18,-.16,0,-1.35,.16,-.16,1,0,.18,.17,0,1.35,-.16,.17])
  c.restore()
}

// A sawtooth skirt on each tier gives even a dense grove a legible silhouette.
const pines = [
  ['#182619','#223620','#364b27','#50622f','#829044','#b9a65a'],
  ['#162821','#1d392c','#2d4e35','#4c663e','#798e4b','#abb665'],
  ['#14261d','#1f3a26','#334e2c','#4b6431','#758444','#a4a453']
]
function tree(c,k,species) {
  if (species) return broadleaf(c,k,species)
  const next = rng(k*18853+12596), a=pines[k%3]
  oval(c,shade2,7,1,22,8)
  oval(c,shade,2,0,12,5)
  poly(c,'#4c3327',[-7,1,-3,-4,-2,-26,3,-26,3,-4,6,1,2,0,1,3,-4,0])
  line(c,'#b57943',1.45,-4,-1,-1,-6,-1,-17)
  c.scale(.86+next()*.31,.76+next()*.28)
  for (let i=0;i<5;i++) {
    const y=-13-i*10, w=23-i*3.65, h=20-i*.6, tipX=(next()-.5)*5
    let edge=[]
    for (let j=0;j<7;j++) {
      const x=w*(j/3-1), bottom=y+next()*4+4*(1-Math.abs(x/w))
      edge.push(x,bottom)
      if(j<6) edge.push(x+w/6,bottom-w*(.15+next()*.15))
    }
    poly(c,a[0],[tipX,y-h,...edge])
    c.save()
    c.clip()
    poly(c,a[2],[tipX,y-h-1,...edge.map((x,j)=>j%2 ? x-2 : x)])
    poly(c,a[1],[tipX,y-h,w+1,y-2,w,y+10,w*.18,y+10,w*.25,y,1,y-6])
    poly(c,a[3],[tipX+2,y-h-4,1,y-6,-w*.33,y,-w*.28,y-4,-w-1,y+2,-w-1,y-15])
    for(let j=0;j<11;j++) {
      const u=next()*1.7-.95, x=u*w, v=y-next()*h*.78
      poly(c,u<0 ? a[4+(i===4?1:0)] : a[3],[x,v,x+u*6-1.7,v+5,x+u*4+1,v+3])
    }
    c.restore()
  }
}

// A spreading oak and an upright, vase-shaped elm share a few paint strokes.
// The large shaded masses stay readable at tactical zoom. Little clusters of
// sunlit leaves and the bark are baked once per silhouette, never per frame.
const broadleafColors = {
  oak:    ['#252e1c','#35411d','#485522','#56682a','#748032','#8e9640','#b3ae53','#dac46e'],
  elm:    ['#202f1d','#2a4025','#3d542b','#4b6a38','#6a8036','#829948','#a5a854','#c8c56d'],
  autumn: ['#622f22','#8d3b20','#b8511c','#d96c20','#e98b22','#f7ad32','#ffce57','#ffec91']
}
function broadleaf(c,k,species) {
  const next=rng(50929+k*11573), a=broadleafColors[species]
  const elm=species==='elm' || (species==='autumn' && k%2===1)
  const lean=next()*5-2.5, sway=next()>.5?1:-1
  const width=.92+next()*.09, height=.89+next()*.14
  oval(c,shade2,7,1,24*width,8.4)
  oval(c,shade2,4,0,17*width,6.3)
  oval(c,shade,1,0,8,3)
  c.scale(width,height)
  for(let i=0;i<9;i++){
    const x=next()*42-20, y=next()*9-4
    oval(c,a[i%4+2],x,y,1.3,.6)
  }
  // Downward spreading roots, a split trunk and branches under the crown.
  const fork=elm?-21:-14
  const branch=(x0,y0,x1,y1,x2,y2,w)=>{
    line(c,'#392928',w+1.3,x0,y0,x1,y1,x2,y2)
    line(c,'#77462d',w,x0-.35,y0,x1-.35,y1,x2-.35,y2)
    line(c,'#b7834e',w*.3,x0-w*.35,y0,x1-w*.35,y1,x2-w*.35,y2)
  }
  for(const side of [-1,1]) {
    const bend=lean+side*(elm?7:11), end=lean+side*(elm?15:19)
    branch(lean,fork+2,bend,fork-(elm?10:5),end,elm?-45:-33,elm?2.5:3.3)
    branch(bend,fork-(elm?10:5),bend+side*2,-33,bend-side*2,-39,1.1)
    branch(bend,fork-(elm?10:5),end,fork-(elm?15:7),end+side*2,-32,1.3)
  }
  branch(0,-2,lean,fork,lean+sway*3,-42,elm?4.2:5.7)
  poly(c,'#503125',[-9,1,-4,-4,-2,-12,2,-11,4,-4,9,1,3,0,1,3,-2,.5])
  line(c,'#b47e47',1.6,-7,0,-3,-3,-1.7,-9)
  line(c,'#8a562d',1.6,1,2,0,-3)
  // Paint from the rear lobes forward. Offset each lobe's light towards
  // the upper left so that neighbouring trees have consistent illumination.
  function leaves(x,y,r,light) {
    x+=lean+(next()-.5)*3; y+=(next()-.5)*3
    const tint=v=>a[Math.max(0,Math.min(7,Math.round(v+light)))]
    const h=elm?r:r*.84
    oval(c,a[0],x,y+1,r,h)
    for(let j=0;j<12;j++){
      const angle=j*tau/12, dx=cos(angle), dy=sin(angle)
      const s=r*(.28+next()*.15)
      oval(c,tint(1.2-dx*.65-dy*1.2),x+dx*r*.74,y+dy*h*.74,s,s*.86)
    }
    for(let j=0;j<24;j++){
      const u=next()*tau, d=Math.sqrt(next())*.88, dx=cos(u)*d, dy=sin(u)*d
      const s=r*(.18+next()*.17)
      oval(c,tint(2.6-dx*1.4-dy*1.9+next()),x+dx*r,y+dy*h,s,s*.84)
    }
    for(let j=0;j<23;j++){
      const u=next()*tau, d=Math.sqrt(next()), dx=cos(u)*d, dy=sin(u)*d
      const px=x+dx*r, py=y+dy*h
      const hue=tint(3.7-dx*1.8-dy*1.9+next())
      poly(c,hue,[px-1.7,py+.4,px-.4,py-1.1,px+1.6,py-1.3,px+.5,py+.5])
    }
  }
  if(elm) {
    leaves(0,-37,10,-1)
    leaves(13,-40,8.6,-.4); leaves(-13,-39,8.8,0)
    leaves(10,-49,9.8,0); leaves(-10,-49,10,.5)
    leaves(-sway*3,-54,10,.7)
    leaves(sway*3,-44,9.4,.3)
  } else {
    leaves(1,-29,10,-1)
    leaves(15,-31,9.6,-.4); leaves(-15,-31,9.6,-.1)
    leaves(10,-40,11,.1); leaves(-10,-40,11,.35)
    leaves(sway*3,-47,12,.7)
    leaves(-sway*5,-35,10,.4)
  }
}
function berries(c,k) {
  const next=rng(13478+k*311)
  oval(c,shade,2,0,26,8)
  for(const [x,y,r] of [[-4,-14,10],[8,-12,10],[-14,-7,10],[15,-5,9],[1,-5,12]]) {
    oval(c,'#243e2a',x,y+1,r,r*.8)
    for(let i=0;i<22;i++){
      const angle=next()*tau, d=next()*r
      const u=x+cos(angle)*d, v=y+sin(angle)*d*.8
      const t=Math.min(3, Math.max(0, Math.floor((y-v+x-u)/r*1.7+1.85+next()*.7)))
      oval(c,['#315126','#4c742b','#76a239','#b2c74b'][t],u,v,2.1+next()*2,1.7+next())
    }
    for(let i=0;i<5;i++) {
      const u=x+(next()-.5)*r*1.38, v=y+(next()-.6)*r*1.05
      oval(c,'#912d33',u,v+1,2.55,2.5,'#542a22',.7)
      oval(c,i%2?'#fd4d42':'#f7322a',u-.2,v,2.15,1.9)
      oval(c,'#ffa892',u-.8,v-.6,.8,.7)
    }
  }
}
function stone(c,x,y,r,h,ore) {
  c.save(); c.translate(x,y); c.scale(r,h)
  const a = ore ? ['#694120','#bc651d','#ec9214','#ffd535','#fff2a3'] : ['#34323a','#53545d','#777880','#9ca2a0','#ccc8ad']
  poly(c,a[1],[-1,-.16,-.65,-.75,-.05,-1,.55,-.91,1,-.38,.86,0,.1,.16,-.7,.09],a[0],.14)
  poly(c,a[3],[-1,-.18,-.65,-.75,-.05,-1,.05,-.47,-.4,0])
  poly(c,a[4],[-.66,-.75,-.05,-1,.55,-.91,.38,-.61,-.23,-.57])
  poly(c,a[2],[-.24,-.57,.38,-.61,.58,-.09,.1,.16,-.4,.03])
  c.restore()
}
function mine(c,k) {
  oval(c,shade,2,1,27,8)
  stone(c,3,-3,16,23,false)
  stone(c,-12,-2,12,14,false)
  stone(c,17,-1,9,11,false)
  stone(c,-1,-6,8,14,true)
  stone(c,9,-6,6,11,true)
  stone(c,-9,-3,6,9,true)
  stone(c,2,3,10,9,false)
  stone(c,-15,1,6,7,true)
  stone(c,k%2?9:14,2,6,8,true)
  stone(c,-4,4,4,5,true)
  stone(c,18,4,3,4,false)
  stone(c,-21,4,3,3,true)
}

// Architecture is painted into the sprite cache. Limestone and fired clay
// keep their local colours. Only cloth and painted fittings use the army dye.
function wash(c,x0,y0,x1,y1,...stops) {
  const g=c.createLinearGradient(x0,y0,x1,y1)
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s))
  return g
}
function flag(c,a,x,y,r,t) {
  const wave=sin(t*3+x)*2
  c.save(); c.translate(x,y); c.scale(r,r)
  line(c,'#342119',2.3,0,0,0,-25)
  line(c,'#edc17a',.9,-.4,-3,-.4,-25)
  oval(c,'#d59443',0,-25,1.8,1.8,dark,.65)
  oval(c,'#fff7cb',-.55,-25.6,.84,.84)
  c.beginPath(); c.moveTo(1,-23)
  c.bezierCurveTo(11,-27,15,-18+wave,29,-22+wave)
  c.lineTo(24,-15+wave); c.lineTo(28,-8+wave)
  c.bezierCurveTo(15,-5+wave,10,-14,1,-10)
  c.closePath()
  paint(c,a[3],'#392720',1.9)
  paint(c,wash(c,1,0,28,0,'#1d141544','#ffe5bf32','#21182456','#1918280d','#ffeccb21'),'#f4d692',.72)
  line(c,'#ffefd469',.85,1.6,-21.8,6,-22.7,11,-21.8)
  c.restore()
}
// Natural folds over a full patch of team colour. The thin gold edge keeps
// navy readable against timber and the dark rim separates lime from grass.
function banner(c,a,x,y,w,h){
  c.save(); c.translate(x,y)
  const r=w*.5, cut=Math.min(h*.3,r*.85)
  const points=[-r,0,r,0,r-.2,h-cut,0,h,-r+.2,h-cut]
  poly(c,'#21151170',points.map((v,i)=>v+(i%2?2.5:1.5)),'#28181944',1.5)
  poly(c,a[3],points,'#38231e',1.9)
  poly(c,wash(c,-r,0,r,0,'#160e2252','#fffacc20','#32131c0c','#1b0d2749','#fff5d220'),points,'#e9b868',1)
  line(c,'#fff2c69c',.7,-r+1.5,1,-r+1.5,h-cut-1.3,0,h-2)
  line(c,'#24152578',1.6,-r,1,r,1)
  line(c,'#4a3123',2.2,-r-1.6,-.7,r+1.6,-.7)
  line(c,'#ffd79b',.85,-r-1.6,-1.5,r+1.6,-1.5)
  for(const i of [-r-1.5,r+1.5])oval(c,'#e9ae54',i,-.9,1.2,1.2,dark,.6)
  c.restore()
}
function badge(c,a,x,y,s) {
  c.save(); c.translate(x,y); c.scale(s,s)
  poly(c,a[1],[-7,-8,7,-8,6,3,0,9,-6,3],dark,2.9)
  poly(c,a[3],[0,-8,7,-8,6,3,0,9])
  poly(c,null,[-7,-8,7,-8,6,3,0,9,-6,3],gold,1.45)
  poly(c,pale,[-4,-2,0,-6,4,-2,0,3])
  c.restore()
}
function portal(c,x,y,w,h,f,s,stroke=1) {
  c.beginPath(); c.moveTo(x-w,y); c.lineTo(x-w,y-h+w)
  c.arc(x,y-h+w,w,PI,tau); c.lineTo(x+w,y); c.closePath()
  paint(c,f,s,stroke)
}
function windowSlit(c,x,y,w=1.8,h=8) {
  portal(c,x,y,w,h,black,'#ece0bb',1.1)
  rect(c,'#ffb240',x-.45,y-h+2,1,h-3)
}
// Staggered joints and a small bevel on each course give masonry some
// relief without noise in the dark side of the towers.
function blocks(c,x,y,w,h,seed=0) {
  const next=rng(w*173+h*733+seed)
  for(let row=0;row<h;row+=4.5){
    const v=y+row
    for(let col=((row/4.5)%2)*-4.3;col<w;col+=8.6){
      const u=x+Math.max(0,col), size=Math.min(col+8.6,w)-Math.max(col,0)
      if(size<1) continue
      rect(c,next()>.5?'#28182520':'#fffce629',u+.25,v+.35,size-.45,3.95)
      rect(c,'#53382659',u,v+4,size,.55)
      rect(c,'#35242752',u,v,.58,4.4)
      if(next()>.3)rect(c,'#fff3c85c',u+.7,v+.35,(size-1)*(.4+next()*.6),.65)
    }
  }
}
function archway(c,x,y,r) {
  c.save();c.translate(x,y);c.scale(r,r)
  portal(c,0,0,12.6,26,'#221d1a','#594737',5)
  portal(c,0,0,12.6,26,'#1d1816','#f0d6aa',3.4)
  for(const s of [-1,1]){
    for(let j=0;j<3;j++){
      rect(c,'#705344',s*12.6-1.9,-4.5*j,3.8,.75)
      rect(c,'#987652',s*12.6+.25,-4.5*j-4,1.5,3.8)
    }
  }
  for(let k=1;k<11;k++){
    const u=PI*k/11
    line(c,'#644f40',.82,10.7*cos(u),-13.4-10.7*sin(u),14.5*cos(u),-13.4-14.5*sin(u))
  }
  poly(c,'#ffe5af',[-2.5,-29,2.5,-29,1.4,-24,-1.4,-24],'#6a4b34',.65)
  portal(c,0,0,9.5,22,wash(c,-10,0,10,0,'#261912','#754527','#3a2116','#201512'))
  for(let j=-8;j<=8;j+=2.7)line(c,'#1c130fcf',.65,j,0,j,-21+Math.abs(j)*.55)
  line(c,'#130c0c',1.65,0,0,0,-21)
  for(const v of [-4,-12]){
    rect(c,'#19171a',-9,v,18,1.8)
    for(const u of [-8,-3,3,8])oval(c,'#bf8747',u,v+.55,.55,.55)
  }
  for(const s of [-1,1])oval(c,'#532c19',s*2,-7.5,1,1.2,'#fdbe46',.7)
  poly(c,'#8a7559',[-12,0,12,0,17,6,-17,6],'#38251d',.8)
  for(let j=0;j<3;j++)line(c,'#dfc9a2',1.25,-12.5-j*1.6,j*2,12.5+j*1.6,j*2)
  c.restore()
}
// Curved courses follow a conical roof. The tiles are all drawn in order
// from the eave up, so their lip casts a shadow over the next row.
function spire(c,x,y,r,h) {
  c.save(); c.translate(x,y)
  const next=rng(4673+r*751+h*9)
  const path=(j,f)=>[r*j*sin(f),-h*(1-j)+r*j*.28*cos(f)]
  const n=Math.round(h/4.6)
  for(let j=n;j>0;j--){
    const v=j/n,u=(j-1)/n,N=Math.max(5,Math.round(v*r*.73)),start=j%2?-.5:0
    for(let k=start;k<N;k++){
      const a=Math.max(k/N-.5,-.5)*PI,b=Math.min((k+1)/N-.5,.5)*PI
      const p=path(v,a),q=path(v,b),m=path(v,(a+b)*.5)
      const fill=['#a45232','#b15c35','#ab4f2e','#ba6645','#9d4728'][Math.floor(next()*5)]
      poly(c,fill,[...path(u,a),...p,...m,...q,...path(u,b)],'#52291e',.73)
      line(c,'#edac75',.66,p[0]+.32,p[1]-.77,m[0],m[1]-.77,q[0]-.32,q[1]-.77)
    }
  }
  c.beginPath();c.moveTo(0,-h);c.lineTo(-r,0)
  c.ellipse(0,0,r,.28*r,0,PI,0,true);c.closePath()
  paint(c,wash(c,-r,0,r,0,'#6a2d2124','#ffd79836','#280e1733','#1a0f1b98','#150d1e9c'),'#3f271b',.7)
  poly(c,'#a4662c',[-4,-h+h*4/r,0,-h-2,4,-h+h*4/r,0,-h+h*4/r+1],'#4e301c',.6)
  line(c,'#ffe69b',.92,-3.4,-h+h*4/r,-.4,-h-1)
  oval(c,'#ba7731',0,-h-1.4,2,2,'#4b321e',.6)
  oval(c,'#fff5bc',-.45,-h-2.15,.84,.84)
  c.restore()
}
function drum(c,a,x,y,r,h,roof,door=false) {
  c.save(); c.translate(x,y)
  const limestone=wash(c,-r,0,r,0,'#be9c79','#e4cba3','#c2a584','#816856','#473a34')
  const band=(w,y,col,lineW)=>{
    c.beginPath();c.ellipse(0,y,w,.28*w,0,0,PI)
    paint(c,null,col,lineW)
  }
  oval(c,'#21191970',4,3,r+6,r*.41)
  c.save();c.beginPath();c.moveTo(-r,-h);c.lineTo(r,-h)
  c.ellipse(0,0,r,r*.28,0,0,PI);c.closePath()
  paint(c,limestone,'#433328',1.3); c.clip()
  blocks(c,-r,-h,r*2,h+r*.4,x+235)
  rect(c,wash(c,0,-h,0,-h+13,'#1c1314aa','#37262300'),-r,-h,r*2,13)
  band(r,-.6,'#3e2c26a1',6); band(r,-3.7,'#e3c398',1.4)
  c.restore()
  band(r+1,0,'#554136',2.6)
  band(r+1,-.75,limestone,1.75)
  for(const j of [-.68,0,.68]){
    const v=-h+Math.min(21,h*.47)-Math.abs(j)*3
    windowSlit(c,r*j,v,1.65,h>48?10:8)
    rect(c,'#604633',r*j-2.5,v,5,1.1)
  }
  if(h>36){
    band(r,-h+19,'#4934299a',3.8)
    band(r,-h+18,limestone,2.1)
    band(r,-h+17,'#fff1c781',.8)
  }
  band(r,-h+1,'#2b1a19',6);band(r,-h,limestone,4.8);band(r,-h-.5,'#f1d7aa',1.1)
  if(roof){
    band(r+2,-h-1,'#3f271d',4)
    spire(c,0,-h-2,r+3,roof)
    if(x!==0)banner(c,a,-1,-h+28,12,18)
  }else{
    oval(c,'#695346',0,-h-1,r+2,(r+2)*.28,'#c4a47e',1.9)
    for(const j of [8,9,7,6,10,11,5,0,4,1,3,2]){
      const u=cos(j*PI/6)*(r-.7), v=sin(j*PI/6)*r*.28-h-1
      rect(c,'#524338',u-3.6,v-7.8,7.5,8.8)
      rect(c,j>5?'#84725e':'#d5b790',u-3.2,v-7,5.1,7.5)
      poly(c,'#f5e1b6',[u-4,v-7.2,u-2.5,v-9,u+3.7,v-9,u+2.3,v-7.2])
    }
    if(door){
      archway(c,0,r*.28,.82)
      for(const s of [-1,1])banner(c,a,s*14,-h+26,8,15)
    }
  }
  c.restore()
}
function pad(c,r) {
  // Broken edges and sparse stones blend the yard into irregular terrain.
  const next=rng(7543+r)
  const ring=(size,n)=>{
    const xy=[]
    for(let i=0;i<n;i++){
      const theta=tau*i/n,f=size*(.92+next()*.11)
      xy.push(cos(theta)*f,sin(theta)*.46*f)
    }
    return xy
  }
  poly(c,'#593c2350',ring(r*1.04,43))
  poly(c,'#90784dd9',ring(r*.98,46))
  poly(c,'#c3a375ae',ring(r*.94,36))
  for(let i=0;i<r*2.3;i++) {
    const theta=next()*tau,k=(.32+next()*.74)*r
    const x=k*cos(theta), y=sin(theta)*k*.44
    oval(c,i%2?'#efd5a560':'#66503280',x,y,next()*1.75+.35,next()*.85+.16)
  }
  poly(c,'#231d205b',[-.6*r,0,8,-r*.45,r+8,-r*.07,r+11,r*.15,r*.47,r*.39,0,r*.36])
}
function castle(c,a) {
  pad(c,76)
  drum(c,a,0,-9,27,60,36)
  for(const s of [-1,1]){
    c.save();c.transform(s,-.39,0,1,0,22)
    rect(c,s===1?'#87725b':'#cbb08a',10,-37,40,37)
    blocks(c,10,-37,40,35)
    rect(c,'#3924197e',10,-37,40,6)
    rect(c,'#71563f',10,-38,40,2.7)
    rect(c,'#e8cda6',10,-39,40,1.3)
    for(let i=0;i<5;i++){
      const x=15+i*7
      rect(c,'#705a46',x,-45,4.7,7)
      rect(c,'#c3a37c',x,-45,3.7,7)
      rect(c,'#f9dea9',x,-45,4.7,1.5)
    }
    windowSlit(c,27,-13,2.25,12)
    c.restore()
  }
  // A closer gatehouse in front of the central tower carries the clan crest.
  rect(c,'#524133',-23,-34,46,57)
  rect(c,wash(c,-23,0,23,0,'#e3cba8','#bc9b7a','#866956'),-22,-34,44,56)
  blocks(c,-22,-34,44,54)
  for(const s of [-1,1]){
    rect(c,'#4b392a',s*19-3.6,-38,7.2,60)
    rect(c,'#bda480',s*19-3.2,-38,5,59)
    blocks(c,s*19-3.2,-38,5,57)
    rect(c,'#f2d5a0',s*19-3.6,-39,7.2,2)
  }
  archway(c,0,22,1.18)
  banner(c,a,0,-56,28,39)
  for(const x of [-47,47])drum(c,a,x,2,17,48,24)
}
function watch(c,a) {
  pad(c,31)
  drum(c,a,0,0,21,59,0,true)
  for(const s of [-1,1]){
    line(c,dark,2.3,s*17,-53,s*20,-64)
    oval(c,'#cb5a22',s*20,-65,2.7,4.2,'#713c22',.85)
    oval(c,'#ffe08d',s*20,-64,1.25,3.1)
  }
}
// Bilinear interpolation keeps tile courses aligned with all four corners
// of the sloped roof, including the two separate faces of the gambrel.
function tiles(c,quad,cols,rows) {
  const [x0,y0,x1,y1,x2,y2,x3,y3]=quad
  const pos=(u,v)=>[
    (x0*(1-u)+x1*u)*(1-v)+(x3*(1-u)+x2*u)*v,
    (y0*(1-u)+y1*u)*(1-v)+(y3*(1-u)+y2*u)*v
  ]
  const next=rng(cols*347+rows*709)
  const hues=['#bd6d49','#994325','#a05137','#9d4828','#b75f3a','#974329','#a85331']
  poly(c,'#633523',quad,'#37201c',2.2)
  for(let j=0;j<rows;j++){
    const v=j/rows,t=(j+1)/rows
    for(let i=j%2?-.5:0;i<cols;i++){
      const u=Math.max(0,i/cols),r=Math.min(1,(i+1)/cols)
      const a=pos(u,v),b=pos(r,v),d=pos(u,t),e=pos(r,t)
      poly(c,hues[Math.floor(next()*hues.length)],[...a,...b,...e,...d],'#56271893',.58)
      line(c,'#ffd7a07d',.72,d[0],d[1]-.55,e[0],e[1]-.55)
      line(c,'#ffcd8c74',.54,a[0]+.6,a[1]+.55,d[0]+.6,d[1]-.8)
    }
  }
  poly(c,wash(c,x0,y0,x2,y2,'#f8bd713f','#82512904','#25162355'),quad)
  line(c,'#421f19',2.2,x3,y3+1,x2,y2+1)
  line(c,'#e6a274',.82,x3,y3,x2,y2)
  line(c,'#e5a578',1.15,x0,y0,x1,y1)
}
function chimney(c,x,y,h) {
  rect(c,dark,x-6,y-h,12,h)
  rect(c,'#b76d4a',x-5,y-h,9,h-1)
  rect(c,'#773e31',x+1,y-h,4,h)
  for(let v=0;v<h;v+=4) rect(c,'#462a2470',x-5,y-h+v,10,1)
  rect(c,dark,x-8,y-h-4,16,7)
  rect(c,'#cf875e',x-7,y-h-3,12,4)
  rect(c,'#f4c586',x-7,y-h-3,12,1.5)
}
function hut(c,a,x,y,r,type) {
  c.save(); c.translate(x,y); c.scale(r,r)
  oval(c,shade,3,1,34,12)
  if(type==='house') chimney(c,23,-23,35)
  if(type==='workshop') chimney(c,24,-21,39)
  // Plaster, stone foundations and timber braces.
  c.save(); c.transform(1,-.5,0,1,3,14)
  rect(c,wash(c,0,-22,0,0,'#553d2e','#ae8b67','#775542'),0,-27,26,27)
  rect(c,'#644633',0,-6,26,6)
  blocks(c,0,-8,26,5)
  for(let i=0;i<3;i++) {
    rect(c,'#4f3229',i*12,-25,2.8,24)
    rect(c,'#91623e',i*12,-25,.8,24)
  }
  line(c,'#4f3229',1.5,2,-6,13,-22,25,-6)
  line(c,'#472924',2,0,-6,26,-6)
  for (const i of [5,17]) {
    rect(c,dark,i,-19,6,10)
    rect(c,type==='workshop'?'#ff822e':'#ffca60',i+1,-18,4,8)
    rect(c,wood,i,-15,6,1.5)
    rect(c,wood,i+2.4,-18,1.3,9)
  }
  rect(c,'#341d2670',0,-25,27,6)
  c.restore()
  c.save(); c.transform(1,.5,0,1,-27,-1)
  poly(c,wash(c,0,-15,30,-26,'#b99872','#ead7b3','#b79b78'),[0,0,0,-26,15,-45,30,-26,30,0],dark,1)
  rect(c,'#897053',0,-6,30,6)
  blocks(c,0,-7,30,5)
  for(const i of [0,6,22,28]){
    rect(c,'#513727',i,-26,2.4,27)
    rect(c,'#a0754d',i+.1,-26,.65,27)
  }
  rect(c,'#533723',0,-27,30,3)
  line(c,'#be8b59',.83,0,-26.5,30,-26.5)
  line(c,'#77412b',2,1,-12,11,-24,19,-24,29,-12)
  rect(c,'#623b27',13,-43,4,21)
  if (type==='house') {
    windowSlit(c,15,-27,2.3,7)
    portal(c,15,0,6.2,19,'#542e21','#f5e0a8',1.1)
    for(let i=0;i<4;i++) rect(c,'#844a28',10+i*2.7,-14,2,14)
    oval(c,gold,18,-7,1,1)
    rect(c,wood,7,-1,16,2)
  } else {
    rect(c,'#44281e',6,-21,18,21)
    rect(c,type==='workshop'?'#c15120':'#261c1f',8,-18,14,18)
    if(type==='workshop') {
      poly(c,'#ffaf2b',[9,0,9,-8,12,-6,13,-12,17,-5,20,-9,21,0])
      rect(c,'#ffef80',11,-3,9,3)
    } else {
      for (let i=0;i<2;i++) rect(c,'#a36c3c',i?20:8,-18,2,18)
    }
  }
  c.restore()
  // Clay pantiles on two faces. A hanging standard leaves the door clear.
  poly(c,wash(c,-31,-32,-15,-41,'#a1573c','#773824'),[-32,-27,-16,-50,15,-64,-13,-35],dark,.9)
  tiles(c,[-15,-50,15,-64,34,-24,4,-9],6,7)
  line(c,dark,3.4,-32,-27,-15,-50,4,-9)
  line(c,'#a46f43',1.9,-32,-28,-15,-51,4,-10)
  line(c,'#ecc499',.86,-32,-29,-15,-52,4,-11)
  line(c,'#693728',3,-15,-51,15,-65)
  line(c,'#e09564',1.55,-15,-51.8,15,-65.8)
  c.save();c.translate(17,-11);c.transform(1,-.46,0,1,0,0)
  banner(c,a,0,0,13,17)
  c.restore()
  if(type==='barracks') {
    line(c,'#fbf3d5',2.4,-25,-33,-8,-15)
    line(c,'#fbf3d5',2.4,-9,-33,-25,-15)
    badge(c,a,-17,-24,1)
  }
  c.restore()
}
function wheel(c,x,y,r,angle=0) {
  c.save(); c.translate(x,y); c.scale(.82*r,r); c.rotate(angle)
  for(let i=0;i<4;i++) {
    c.rotate(PI/4)
    line(c,dark,.18,-.9,0,.9,0)
    line(c,'#be7c3d',.09,-.9,0,.9,0)
  }
  oval(c,null,0,0,.86,.86,black,.36)
  oval(c,null,0,0,.86,.86,'#ac662f',.22)
  oval(c,'#dfaa55',0,0,.26,.26,dark,.11)
  c.restore()
}
function fence(c,sign,offset=0) {
  c.save(); c.scale(sign,1); c.translate(0,offset)
  for(let i=0;i<5;i++) {
    const x=50-i*6.6, y=10+i*3.3
    poly(c,wash(c,x-3,0,x+3,0,'#b68853','#875032','#59341e'),[x-3,y,x-3,y-14,x,y-18,x+3,y-14,x+3,y],dark,.8)
    line(c,'#dbab76',.8,x-1.7,y-2,x-1.7,y-14,x,y-17)
  }
  line(c,dark,4,20,16,54,-1)
  line(c,'#b4743d',2,20,15,54,-2)
  c.restore()
}
function barracks(c,a) {
  pad(c,73)
  fence(c,-1,-20); fence(c,1,-20)
  hut(c,a,-4,-2,1.27,'barracks')
  fence(c,1)
  // Reserve bullseyes for the archery range. Here a practice dummy
  // stands guard beside the pikes and crossed swords.
  line(c,dark,5,48,3,48,-31)
  line(c,wood,4,35,-19,61,-22)
  oval(c,'#f5bc57',48,-28,6,6,black,1.6)
  line(c,'#9b6535',1,44,-31,48,-27,53,-31)
  badge(c,a,48,-15,1.18)
  for(const x of [-54,-49,-44]) {
    line(c,dark,2.8,x-3,6,x,-22)
    poly(c,'#e7eff2',[x-3,-17,x+1,-28,x+3,-17],black,1)
  }
  fence(c,-1)
  badge(c,a,34,9,.77)
}
function range(c,a) {
  pad(c,72)
  // The open-sided shelter follows the back edge of the practice yard.
  poly(c,shade,[-60,-6,-9,-33,54,-6,3,20])
  for(let i=0;i<9;i++){
    const x=-55+i*8,y=-5-i*4
    poly(c,i%2?'#985634':'#804326',[x,y,x,y-25,x+8,y-29,x+8,y-4],dark,.9)
    line(c,'#c8874a',1,x+1,y-3,x+1,y-24)
  }
  for(let i=0;i<2;i++){
    const x=-54+72*i,y=-34-i*36
    line(c,dark,5,x,y,x,y+32)
    line(c,'#efb066',2,x-1,y,x-1,y+31)
  }
  // Tiled gallery with a heavy canvas valance and stitched swallowtails.
  poly(c,'#5e3928',[-62,-31,-45,-52,26,-75,34,-48,-38,-14],dark,1.12)
  tiles(c,[-45,-52,26,-75,34,-52,-38,-19],12,6)
  for(let i=0;i<8;i++){
    const x=-38+9*i,y=-19-i*4.125
    poly(c,i%2?a[3]:a[2],[x,y,x+9,y-4.125,x+9,y+4,x+4.5,y+9,x,y+8],dark,.75)
    line(c,'#fed485',.97,x+.75,y+6,x+4.5,y+7,x+8.25,y+3)
  }
  line(c,'#dea276',1.35,-62,-31,-45,-52,26,-75)
  line(c,'#ffcc7e',1.4,-38,-19,34,-52)
  for(let i=0;i<3;i++){
    const x=-26+i*28,y=8-i*13
    oval(c,shade,x+4,y+1,16,5)
    for(const side of [-1,1]){
      line(c,black,4.6,x+side*10,y+2,x,y-25)
      line(c,'#d0904f',2.1,x+side*10,y+1,x,y-25)
    }
    c.save();c.translate(x,y-18);c.transform(.83,-.29,0,1,0,0)
    oval(c,'#995d29',-3,-1,15,15,black,1.8)
    for(const [r,f] of [[15,'#ca9048'],[12.6,'#dbc8a7'],[10.3,'#ac432b'],[7.5,'#eedaba'],[4.9,'#a93423'],[2.4,gold]])
      oval(c,f,0,0,r,r,dark,.8)
    c.restore()
    const offset=i===1?1:4
    line(c,black,2.4,x,y-18+offset,x+22,y-9+offset)
    line(c,'#f7c06a',1,x,y-18+offset,x+22,y-9+offset)
    poly(c,a[3],[x+15,y-12+offset,x+19,y-14+offset,x+26,y-11+offset,x+22,y-9+offset,x+24,y-5+offset,x+18,y-7+offset],black,1)
  }
  fence(c,1)
  for(const x of [-54,-50,-45,-42]){
    const y=-28+(x%3)*3
    line(c,black,2.6,-47,3,x,y);line(c,'#ebc270',1,-47,3,x,y)
    poly(c,a[4],[x-2,y-4,x,y-2,x+2,y-4,x+2,y+4,x,y+6,x-2,y+4],black,.9)
  }
  crate(c,-47,9)
  badge(c,a,35,8,.84)
}
function stable(c,a) {
  pad(c,72)
  fence(c,-1,-18);fence(c,1,-18)
  // Long timber stall with a gambrel roof, paired box doors and hayloft.
  poly(c,wash(c,0,-36,0,11,'#362624','#a06a3b','#704627'),[-53,-3,-53,-40,21,-40,21,13,-12,14],dark,1)
  poly(c,'#6c3c2a',[21,13,21,-40,50,-53,50,-3],black,2)
  for(let i=0;i<4;i++)line(c,'#bb7640',2,25+i*7,7-i*3.8,25+i*7,-38-i*3.4)
  for(let i=0;i<2;i++){
    const x=-33+i*34,y=i?9:2
    rect(c,black,x-14,y-36,29,36)
    // Two warm coats, both with a white blaze and leather bridle.
    c.save();c.translate(x,y+2);c.scale(i?-1:1,.95)
    poly(c,i?'#e0a660':'#965332',[-10,-5,-11,-22,-6,-29,-6,-36,-1,-31,6,-35,5,-29,12,-20,11,-16,4,-15,0,-18,1,-5],black,1.4)
    poly(c,pale,[3,-29,6,-28,11,-21,7,-20])
    line(c,black,3.2,-11,-13,-10,-24,-6,-29,-4,-29)
    line(c,'#401f20',1.6,7,-24,1,-19,7,-18,11,-21)
    oval(c,black,2,-25,1.4,1.4)
    oval(c,black,9,-18,1.3,.9)
    c.restore()
    rect(c,'#8a4c27',x-15,y-13,30,13)
    line(c,dark,4,x-14,y,x+13,y-12,x-14,y-12,x+14,y)
    line(c,'#e5ac62',2.5,x-14,y,x+13,y-12,x-14,y-12,x+14,y)
    line(c,wood,5,x-16,y,x-16,y-36)
  }
  poly(c,'#693c28',[-60,-34,-51,-51,-32,-67,29,-67,52,-46,56,-34,16,-26],dark,1.2)
  for(let i=0;i<4;i++)line(c,'#bd8b56',1,25+7*i,-34,30+i*6,-57+i*4)
  tiles(c,[-32,-67,29,-67,22,-37,-51,-51],11,5)
  tiles(c,[-51,-51,22,-37,16,-26,-60,-34],12,3)
  line(c,'#e8b171',1.4,16,-26,55,-34)
  line(c,'#472b24',1.8,22,-37,29,-66,51,-45,56,-34)
  line(c,'#d3905b',1.2,21,-37,28,-66,51,-45)
  for(const x of [-48,15])banner(c,a,x,-27+x*.1,10,20)
  // A hanging brass horseshoe above the two stalls.
  c.save();c.translate(0,-6)
  oval(c,'#41291d',-15,-37,10,10,dark,1)
  const shoe=[-21,-42,-22,-35,-19,-30,-14,-29,-10,-31,-8,-36,-9,-42]
  line(c,black,6,...shoe);line(c,gold,4,...shoe)
  for(const x of [-21,-9])oval(c,dark,x,-40,1,1)
  c.restore()
  for(const [x,y] of [[40,7],[26,13],[32,2]]){
    poly(c,'#e6a644',[x-10,y,x-10,y-10,x-3,y-14,x+11,y-13,x+11,y-4,x+5,y],dark,1.2)
    line(c,pale,1.7,x-9,y-10,x+5,y-10,x+10,y-13)
    line(c,wood,1.6,x-4,y,x-4,y-10,x+1,y-14)
  }
  fence(c,-1);badge(c,a,-35,9,.8)
}
function school(c,a) {
  pad(c,73)
  // An open drill court between raised sandstone wings. The copper
  // academy roof has a different silhouette from the monastery's dome.
  for(const side of [-1,1]){
    const x=side*42
    drum(c,a,x,-5,14,37,0)
    line(c,black,4,x,-42,x,-70)
    line(c,gold,2,x,-42,x,-70)
    oval(c,gold,x,-71,2.7,2.7,black,1)
    banner(c,a,x,-48,17,36)
    star(c,x,-32,5.8,pale)
  }
  poly(c,wash(c,0,-47,0,10,'#887358','#d6bd98','#b99e79'),[-32,2,-32,-49,32,-49,32,2,13,14,-13,14],dark,1)
  blocks(c,-32,-45,64,45)
  poly(c,'#9f7555',[13,-44,32,-51,32,2,13,14])
  for(const x of [-24,24])windowSlit(c,x,-8,2.8,18)
  for(const x of [-16,16]){
    line(c,wood,7,x,12,x,-42)
    line(c,'#ffdf98',4,x-1,12,x-1,-42)
    rect(c,wood,x-5,6,10,6)
  }
  portal(c,0,13,10.5,37,black,'#896235',2.8)
  for(const x of [-7,0,7])line(c,wood,2,x,-17,x,10)
  for(let i=0;i<4;i++){
    const y=12+i*3.7,x=14+i*2
    line(c,dark,5,-x,y,x,y);line(c,'#deb070',2,-x,y-1,x,y-1)
  }
  tiles(c,[-23,-65,23,-65,39,-48,-39,-48],10,4)
  tiles(c,[-8,-77,8,-77,23,-65,-23,-65],6,3)
  poly(c,'#593527',[-39,-47,39,-47,0,-37],dark,.86)
  line(c,'#d09c62',1.6,-39,-47,0,-37,39,-47)
  // Crossed sabres behind the crest and two brass parade drums.
  for(const s of [-1,1]){
    line(c,black,5,s*12,-21,-s*14,-44,-s*16,-49)
    line(c,'#f1f8ff',2.7,s*12,-21,-s*14,-44,-s*16,-49)
    line(c,gold,2.2,s*4,-22,s*12,-31)
    const x=s*35
    oval(c,shade,x,12,11,4)
    rect(c,a[1],x-9,-2,18,13)
    for(let i=-8;i<8;i+=8)line(c,gold,1.35,x+i,0,x+i+4,10,x+i+8,0)
    oval(c,pale,x,-2,9.5,4,dark,1.4)
    line(c,gold,2,x-9,11,x+9,11)
  }
  badge(c,a,0,-32,1.18)
}
function workshop(c,a) {
  pad(c,73)
  fence(c,-1,-18); fence(c,1,-18)
  hut(c,a,0,-1,1.25,'workshop')
  for(const x of [-53,-43,-33]) {
    const y=(55+x)*.55
    rect(c,wood,x-6,y-10,12,13)
    oval(c,'#a46738',x,y-9,6,3,dark)
    rect(c,'#352e2d',x-6,y-6,12,2)
    rect(c,'#352e2d',x-6,y,12,2)
  }
  line(c,dark,6,22,8,47,-5)
  wheel(c,35,0,17,.28)
  wheel(c,53,-9,10)
  line(c,black,4,8,23,20,23)
  poly(c,'#636673',[9,22,11,16,1,10,23,10,20,16,16,16,18,22],black,1.7)
  rect(c,'#d3dadd',2,10,21,2)
}
function house(c,a) {
  pad(c,34)
  hut(c,a,0,0,.92,'house')
}

// A brass coin with a diamond cutout marks both ends of a trade route.
function coin(c,x,y,r) {
  c.save(); c.translate(x,y); c.scale(r/10,r/10)
  oval(c,'#ba601d',0,0,10,10,black,2)
  oval(c,'#ffcb53',0,-1,9,8.8,'#ffec97',1)
  oval(c,'#f9a325',0,-1,6.8,6.8,'#ae541d',1.2)
  poly(c,'#73412b',[-4,-1,0,-6,4,-1,0,4],pale,1)
  line(c,'#ffffd6',1.7,-7,-5,-4,-8,-1,-9)
  c.restore()
}
function crate(c,x,y) {
  c.save(); c.translate(x,y)
  poly(c,'#89502d',[-8,-2,-8,-13,1,-18,9,-14,9,-3,0,2],black,1.4)
  poly(c,'#efb861',[-8,-13,1,-18,9,-14,0,-9])
  poly(c,'#b4743c',[-8,-13,0,-9,0,2,-8,-2])
  line(c,'#f2bb6b',1.3,-7,-3,-7,-12,-1,-2,-1,-8)
  line(c,wood,1,-4,-15,4,-11)
  line(c,dark,1,0,2,0,-9,9,-14)
  c.restore()
}
function stall(c,a,x,y,s,flip=false) {
  c.save(); c.translate(x,y); c.scale(flip?-s:s,s)
  oval(c,shade,1,0,31,10)
  // Timber uprights and triangular braces behind the hanging valance.
  poly(c,dark,[-21,-31,21,-31,21,0,-21,0])
  for(const u of [-21,21]){
    line(c,black,5,u,2,u,-30,u*.45,-38)
    line(c,'#d68e4c',2.5,u-.4,2,u-.4,-30)
    line(c,'#f3bc7b',1,u-1.4,0,u-1.4,-30)
  }
  for(let i=0;i<3;i++){
    const u=i*14-14
    const fill=['#d55436','#89b735','#edb230'][i]
    for(const [dx,dy] of [[0,-15],[-3,-12],[3,-12]])
      oval(c,fill,u+dx,dy,3.6,3.6,dark,.95)
    rect(c,'#fff9b3',u-1.3,-17.5,1.65,1.6)
    rect(c,'#8a4f2a',u-6.6,-10,13.2,10)
    rect(c,'#deb061',u-6.6,-10,13.2,2)
    rect(c,'#c88243',u-5.7,-6,11.4,3)
  }
  line(c,dark,4,-23,1,23,1);line(c,'#c7813c',1.5,-22,.4,22,.4)
  poly(c,a[1],[-25,-28,-13,-46,19,-46,30,-29,25,-24],dark,1.6)
  for(let i=0;i<7;i++){
    const u=-26+i*7.4,top=-14+i*5,drop=-23+Math.abs(i-3)*.7
    poly(c,i%2?'#d2a570':a[1],[u,-28,u+7.4,-28,u+7.4,drop-2,u+4,drop,u,drop-2],dark,.95)
    poly(c,i%2?pale:a[3],[top,-46,top+5,-46,u+7.4,-28,u,-28],dark,.8)
    line(c,i%2?'#fffcec':a[4],1.5,top+.8,-45,u+1,-29)
  }
  line(c,dark,3.8,-15,-46,21,-46)
  line(c,'#ffdf8b',1.7,-15,-47,21,-47)
  c.restore()
}
function post(c) {
  pad(c,34)
  const a=colors('#f59c21')
  stall(c,a,0,5,1.05)
  line(c,wood,4,1,-45,1,-57)
  coin(c,1,-56,11)
  crate(c,-23,5)
}
function market(c,a) {
  pad(c,72)
  hut(c,a,0,-11,1.05,'market')
  for(const u of [-49,49]) {
    crate(c,u,-3)
    crate(c,u-8*Math.sign(u),4)
  }
  stall(c,a,-26,8,.98)
  stall(c,a,26,8,.98,true)
  stall(c,a,0,23,.84)
  coin(c,0,-32,11.5)
  for(const u of [-29,29])crate(c,u,14)
  badge(c,a,0,20,.83)
}
function trader(c,a,pose,returning) {
  // The handcart carries a tied bolt of cloth out and gold on the way home.
  const angle=pose===1?.35:pose===2?.74:0
  wheel(c,-19,-7,5.8,angle)
  line(c,black,4,-20,-9,11,-14)
  line(c,'#d99b52',2,-20,-9,11,-14)
  if(returning) {
    for(const [x,y] of [[-17,-19],[-10,-22],[-5,-18]])coin(c,x,y,5.9)
  } else {
    crate(c,-13,-11)
    line(c,a[0],8,-18,-21,-4,-24)
    line(c,a[3],5,-18,-21,-4,-24)
    for(const x of [-14,-8])line(c,pale,1.8,x,-25,x+1,-20)
  }
  poly(c,clothShade(c,0,-18,0,-9,'#b78149','#684024'),[-24,-18,0,-18,-2,-9,-21,-9],hide,1.25)
  line(c,'#d6a76a',1,-22,-16.5,-1,-16.5)
  line(c,'#412e22',1,-22,-13,-2,-13)
  // Livery panel remains visible on the return journey, even with a full cart.
  poly(c,a[3],[-7,-17,0,-17,-1,-8,-5,-6,-8,-10],hide,.75)
  line(c,oldGold,1,-7,-10,-5,-7,-1,-9)
  wheel(c,-11,-6.5,7.1,angle)
  c.save();c.translate(12,0)
  mantle(c,a,pose,1,-4,.77)
  tunic(c,a,pose)
  face(c,'#613a29')
  poly(c,clothShade(c,-6,-33,4,-24,a[4],a[3],a[2],a[0]),[-8,-27,-5,-33,1,-34,6,-32,7,-28,9,-26,0,-27],hide,1)
  line(c,oldGold,1.5,-6,-28,0,-29,7,-28)
  limb(c,a[1],-4,-16,-6,-12,-10,-13)
  hand(c,-10,-13)
  c.restore()
}
// Sandstone arcade, ribbed central dome and lanterns. The front terrace
// doubles as a shelf for the actual relics held by this particular building.
function monastery(c,a){
  pad(c,69)
  const arch=(x,y,size)=>{
    c.save();c.translate(x,y);c.scale(size,size)
    poly(c,'#f8dfa2',[-11,0,-11,-28,0,-37,11,-28,11,0],dark,1.65)
    poly(c,a[0],[-7,0,-7,-22,0,-30,7,-22,7,0],'#a76b33',1.75)
    for(const u of [-4,0,4]){
      const h=u?19:24
      line(c,u?'#7ddafa':gold,2.2,u,-4,u,-h)
    }
    rect(c,wood,-7,-14,14,2)
    line(c,'#996535',2.5,-11,-26,11,-26)
    c.restore()
  }
  for(const sign of [-1,1]){
    const x=sign*41
    oval(c,shade,x,0,18,8)
    rect(c,'#a87c54',x-15,-50,30,48)
    rect(c,'#fbdfaa',x-14,-48,20,46)
    arch(x-2,0,1.12)
    spire(c,x,-49,17,23)
    line(c,dark,2.3,x,-70,x,-81)
    oval(c,gold,x,-77,3.1,3.1,dark,1.2)
  }
  oval(c,shade,0,12,37,14)
  poly(c,wash(c,-32,-51,32,-17,'#f0d5a0','#c7aa81','#8c725b'),[-32,5,-32,-61,32,-61,32,5,12,15,-12,15],dark,1)
  blocks(c,-32,-60,64,65)
  poly(c,'#9e7359',[12,-50,32,-60,32,5,12,15])
  for(const x of [-22,22]){arch(x,6,.81);banner(c,a,x,-50,11,24)}
  for(const x of [-31,-13,13,31]){
    const y=Math.abs(x)>15?5:15
    line(c,'#6c4a3e',5,x,y,x,-60)
    line(c,'#f4daa5',3,x-.5,y,x-.5,-60)
    rect(c,'#896549',x-4,y-5,8,6)
    rect(c,pale,x-4,y-6,8,2)
  }
  arch(0,14,1.14)
  portal(c,0,14,8,28,'#462b27','#ecbc76',2)
  line(c,'#825239',1,0,14,0,-12)
  for(const x of [-2,2])oval(c,gold,x,2,1.2,1.2)
  oval(c,'#432831',0,-36,11,11,gold,2)
  for(let i=0;i<8;i++){
    const angle=PI*i/4
    oval(c,i%2?'#82ecdc':'#ffbc52',6*cos(angle),-36+6*sin(angle),1.9,1.9)
  }
  oval(c,'#fffbbd',0,-36,3.2,3.2)
  for(const [y,w,color] of [[-53,7,dark],[-54,5,'#eac486'],[-55,1,pale]]){
    line(c,color,w,-35,y-7,-13,y,13,y,35,y-7)
  }
  oval(c,'#433731',0,-62,32,8,dark,1.45)
  // Tapered copper panels follow the curvature of the dome.
  const copper=['#51615c','#869277','#acaf85','#788574','#485d59','#334641']
  for(let i=0;i<6;i++){
    const x=i*10-30
    c.beginPath();c.moveTo(x,-62)
    c.bezierCurveTo(x,-82,x*.55,-88,0,-104)
    c.bezierCurveTo((x+10)*.55,-88,x+10,-82,x+10,-62)
    c.lineTo(x+5,-58+Math.abs(x+5)*-.12)
    c.closePath()
    paint(c,wash(c,0,-98,0,-56,'#d8b26c',copper[i],copper[i],'#574532'),'#563f2b',.84)
    c.save(); c.clip()
    for(let y=-91;y<-64;y+=6)line(c,'#332c2964',.74,-30,y,0,y+4,30,y)
    c.restore()
  }
  line(c,dark,3.2,0,-98,0,-114)
  line(c,gold,1.6,0,-98,0,-114)
  oval(c,gold,0,-104,4,4,dark,1.3)
  star(c,0,-112,4.7,pale)
  for(const side of [-1,1]){
    const x=side*44
    line(c,dark,3.4,x,6,x,-7)
    oval(c,'#ed8136',x,-7,4.5,6,dark,1.25)
    oval(c,pale,x,-7,2.2,4.7)
  }
  for(let i=0;i<3;i++){
    const y=13+i*4
    line(c,dark,5,-13-i*4,y,13+i*4,y)
    line(c,'#dfb177',2.4,-13-i*4,y-1,13+i*4,y-1)
  }
}
function mill(c,a){
  pad(c,33)
  poly(c,wash(c,0,-51,0,0,'#574037','#ddc9a3','#ae8f68'),[-21,1,-11,-51,11,-51,21,1,0,9],dark,1.1)
  poly(c,'#bc9269',[0,8,0,-48,11,-51,21,1])
  for(let i=0;i<3;i++){
    const y=-8-i*12,w=19-i*2
    line(c,wood,2.8,-w,y,0,y+4,w,y)
  }
  portal(c,0,8,5.7,16,wood,dark,2)
  windowSlit(c,12,-5,1.8,7)
  spire(c,0,-45,17,21)
  banner(c,a,-10,-29,9,17)
  for(const x of [-20,-25,20]){
    oval(c,'#e7ba64',x,2,4.4,6.5,dark,1.3)
    line(c,wood,1.7,x-3,-3,x+3,-3)
  }
}
function sails(c,a,t){
  c.save();c.translate(0,-50);c.rotate(t*.68)
  for(let i=0;i<4;i++){
    c.rotate(PI*.5)
    poly(c,pale,[-3,-11,-2,-31,7,-31,4,-11],dark,1.35)
    poly(c,a[3],[-2,-30,6,-30,5,-23,-2,-23])
    for(const y of [-14,-19,-24])line(c,'#ba8e4e',1,-2,y,4,y)
    line(c,dark,3,-1,-32,-1,0);line(c,'#c08242',1.5,-1,-32,-1,0)
  }
  oval(c,gold,0,0,4.2,4.2,black,1.5)
  c.restore()
}
function lumber(c,a){
  pad(c,33)
  for(const x of [-18,7,18]){
    line(c,dark,5,x,0,x,-28);line(c,'#df9d58',2.5,x-1,0,x-1,-28)
  }
  poly(c,'#61341f',[-30,-31,-13,-49,8,-54,28,-31,10,-24,-11,-28],dark,1)
  tiles(c,[-13,-49,8,-54,28,-31,10,-24],5,5)
  line(c,'#d99e61',1.5,-29,-30,-13,-49,10,-25,28,-32)
  banner(c,a,-17,-34,14,17)
  for(const [x,y] of [[-23,-6],[-14,-3],[-5,0],[4,4],[-18,-13],[-9,-10],[0,-7]]){
    line(c,black,10,x,y,x+18,y-8)
    line(c,wood,8,x,y,x+18,y-8)
    line(c,'#b97542',2,x,y-2,x+18,y-10)
    oval(c,'#fcc975',x,y,4.4,4.5,dark,1.1)
    oval(c,null,x,y,2.4,2.5,'#a36a31',.85)
  }
  line(c,dark,4,24,3,12,-22)
  line(c,'#d29751',2.2,24,3,12,-22)
  poly(c,'#a8acb8',[11,-23,20,-27,25,-18,13,-17],black,1.35)
  line(c,ivory,1.6,21,-26,24,-19)
}
function miningCamp(c,a){
  pad(c,33)
  stone(c,0,-7,27,43,false)
  for(const x of [-21,21])stone(c,x,-1,10,24,false)
  stone(c,11,-33,6,11,true)
  poly(c,'#191520',[-16,-2,-15,-29,15,-29,16,-2],black,1.3)
  for(const u of [-1,1]){
    line(c,dark,6,u*17,0,u*15,-30)
    line(c,'#c9844a',3,u*17,0,u*15,-30)
    line(c,wood,4,u*15,-16,u*6,-29)
    line(c,silver,1.4,u*10,-8,u*12,8)
  }
  poly(c,a[3],[-22,-24,-19,-33,19,-33,22,-24],dark,1.2)
  line(c,'#f5ca7c',1.22,-21,-25,21,-25)
  line(c,a[5],1.2,-18,-32,18,-32)
  badge(c,a,0,-29,.65)
  stone(c,2,-5,12,13,true)
  poly(c,wash(c,0,-12,0,1,'#958a77','#604c38','#382918'),[-13,-12,15,-12,12,1,-9,1],black,1.15)
  rect(c,'#b8afa2',-11,-10,24,1.5)
  rect(c,a[3],-8,-7,18,3.9)
  for(const x of [-6,10])wheel(c,x,3,4.5)
}
const structures={keep:castle,house,barracks,range,stable,school,tower:watch,workshop,market,monastery,mill,lumber,mine:miningCamp}
const resources={wood:tree,food:berries,gold:mine,relic,post}
const images = new Map()
function bake(type,color,pose,species,faction,evolved,carrying) {
  const resource=resources[type], building=structures[type]
  const {width,height,radius}=skins[faction]?.[type] || sizes[type]
  const left=Math.ceil(width*.5)+(resource?13:type==='spear'?25:20), top=height+16
  const w=left*2,h=top+Math.ceil(radius*.56)+6
  const surface=document.createElement('canvas')
  surface.width=w*2; surface.height=h*2
  const ctx=surface.getContext('2d')
  ctx.scale(2,2); ctx.translate(left,top)
  ctx.lineJoin='round'; ctx.lineCap='round'
  if(resource) resource(ctx,pose,species)
  else if(building) building(ctx,colors(color))
  else if(type==='trader') trader(ctx,colors(color),pose,carrying)
  else if(type==='monk') monk(ctx,colors(color),pose,carrying)
  else troop(ctx,type,colors(color),pose,faction,evolved)
  lightSprite(surface,left,top,!!building,type==='wood')
  return {surface,w,h,left,top}
}
function structureDetails(c,e,a,t) {
  const type=e.type
  if (type==='keep') {
    flag(c,a,0,-107,1.06,t)
    if(e.age>=3){
      // A gilded fitting over the top courses marks the final age.
      poly(c,'#8e5725',[-10,-97,-5,-93,0,-100,5,-93,10,-97,8,-87,0,-85,-8,-87],dark,.9)
      line(c,'#ffdf92',1.5,-9,-96,-5,-91,0,-98,5,-91,9,-96)
      line(c,'#eebe62',1.5,-8,-87,0,-85,8,-87)
      poly(c,a[3],[-2.6,-91,0,-94.5,2.6,-91,0,-87.5],'#ffe4ac',.8)
    }
  }
  if(type==='monastery'&&e.relics){
    const n=Math.min(5,e.relics)
    for(let j=0;j<n;j++)sacredCan(c,(j-(n-1)/2)*10,24,.39)
  }
  if(type==='market') flag(c,a,15,-76,.98,t)
  if(type==='house')flag(c,a,13,-57,.69,t)
  if(type==='lumber')flag(c,a,7,-53,.7,t)
  if(type==='mine')flag(c,a,-9,-44,.81,t)
  if(type==='mill')sails(c,a,t)
  if(e.upgraded){
    // Brass double chevrons mark the upgraded economy buildings.
    for(const y of [-8,-3]){
      line(c,black,5.6,15,y,21,y-4,27,y)
      line(c,gold,3.3,15,y,21,y-4,27,y)
    }
  }
  if (type==='tower') flag(c,a,0,-62,.99,t)
  if (type==='barracks') flag(c,a,-23,-64,1.04,t)
  if (type==='range') flag(c,a,-44,-50,1.1,t)
  if (type==='stable') flag(c,a,13,-66,1.01,t)
  if (type==='school') {
    flag(c,a,0,-77,.86,t)
    if(e.paused){
      for(const x of [-5,2])rect(c,gold,x,-10,3.5,12)
    } else {
      const light=.8+.15*sin(t*5)
      for(const x of [-6,6]){
        oval(c,'#ff892866',x,-4,4.5,7*light)
        oval(c,gold,x,-4,2.5,4*light)
      }
    }
  }
  if (type==='workshop') flag(c,a,-19,-63,1.02,t)
  const burning=e.hp<e.maxHp*.45
  if(type==='workshop' || burning) {
    const x=burning?-13:31, y=burning?(type==='keep'?-50:-28):-82
    c.save()
    for(let i=0;i<6;i++) {
      const k=(i/6+t*.57)%1
      c.save(); c.globalAlpha*=.46*(1-k)
      oval(c,burning?'#362b30':'#e8d3bc',x+10*k+2*sin(t*3+i),y-24*k,3+6*k,3+5*k)
      c.restore()
    }
    if(burning) {
      for(let i=0;i<3;i++) {
        const h=14+6*sin(i*5+t*10)
        c.save(); c.translate(x+i*7,y+(i%2)*3)
        poly(c,'#d3471b',[-6,0,4,-h,6,-3,2,3,-3,3])
        poly(c,'#ffcb43',[-4,-1,1,-h*.63,3,0,0,2])
        c.restore()
      }
    }
    c.restore()
  }
}
// Quakehorn has its own gait and a six-frame bellow. Keep his jaw on the
// same simulation clock as the fire, including fractional ticks and pauses.
function quakeSprite(c,e,color,moving,tick){
  const age=tick-e.hit, clock=tick+(e.id||0)
  const pose=e.artPose??(e.hit>0&&age>=0&&age<7.5?11+Math.floor(age*.8):
    moving?3+Math.floor(clock*.8)%8:[0,1,2,1][Math.floor(clock*.3)%4])
  const key='behemoth'+color+':'+pose
  let art=images.get(key)
  if(!art){
    art=document.createElement('canvas')
    art.width=328;art.height=244
    const ctx=art.getContext('2d')
    ctx.setTransform(2,0,0,2,164,204)
    drawQuakehorn(ctx,color,pose)
    images.set(key,art)
  }
  c.save()
  if(e.flip)c.scale(-1,1)
  c.drawImage(art,-82,-102,164,122)
  if(e.hp*2<e.maxHp){
    for(let i=0;i<5;i++){
      const u=(clock+i*2.4)%12/12
      c.save()
      c.globalAlpha*=1-u*u
      const x=-24+i*6+sin(clock*.5+i)*3,y=-53-31*u-3*i
      oval(c,'#ff692ba6',x,y,2,2.8)
      oval(c,'#ffef90',x,y,1,1.3)
      c.restore()
    }
  }
  c.restore()
}
export function drawSprite(c,e,color=defaultColor(e.faction),time=0,moving=false,tick=0) {
  if((e.variant||e.type)==='behemoth')return quakeSprite(c,e,color,moving,tick)
  if(e.type==='farm'&&e.artPose==null)return farmIcon(c,color)
  if(drawSpecialist(c,e,color,time,moving,tick))return
  if(drawLand(c,e,color,time))return
  if(paintMuster(c,e,color,time,moving,tick)) return
  const {type}=e, id=e.id||0
  const resource=resources[type], building=structures[type]
  if(!sizes[type]) return
  const t=time+id*.53
  let pose=0
  const species=type==='wood' && Object.hasOwn(broadleafColors,e.tree) ? e.tree : ''
  if(resource) pose=type==='relic'||type==='post'?0:id%(species?6:type==='wood'?12:4)
  else if(!building) {
    if(tick-e.hit<3) pose=3
    else if(moving) pose=Math.floor(t*7)%2+1
  }
  const faction=skinFor(e) ? e.faction : ''
  const evolved=faction==='salmon' && e.age>=2
  const carrying=type==='trader'?!!e.order?.returning:type==='monk' && !!e.carrying
  const key=type+(resource?species:color)+pose+faction+(evolved?'2':'')+(carrying?'carry':'')
  let img=images.get(key)
  if(!img) { img=bake(type,color,pose,species,faction,evolved,carrying); images.set(key,img) }
  const {surface,left,top,w,h}=img
  c.save()
  c.lineJoin='round'; c.lineCap='round'
  if(!resource&&!building) {
    if(e.flip) c.scale(-1,1)
    oval(c,shade,2,.5,sizes[type].radius*.97,sizes[type].radius*.36)
    if(moving && type!=='siege') c.translate(0,-Math.abs(sin(t*7*PI))*1.5)
    else if(pose===3) c.translate(1.7,0)
  }
  if(building && e.progress<1) {
    c.save(); c.globalAlpha*=.29
    c.drawImage(surface,-left,-top,w,h); c.restore()
    const y=-e.progress*sizes[type].height*.95
    c.save(); c.beginPath(); c.rect(-left,y,w,h); c.clip()
    c.drawImage(surface,-left,-top,w,h); c.restore()
    const r=sizes[type].radius*.68
    for(const s of [-1,1]) {
      const x=s*r
      line(c,dark,4,x,10,x,y-8,x*.44,y+8,x*.44,18)
      line(c,'#d0a15d',2,x,10,x,y-8,x*.44,y+8,x*.44,18)
      line(c,dark,3,x,9,x*.44,y+8)
    }
    line(c,'#dcaa5e',2,-r,y+4,r,y+4)
  } else if(type==='relic'){
    oval(c,'#47351870',0,1,14,5)
    oval(c,null,0,.5,15,5,'#ffe783',1.5)
    c.translate(0,-1.5-1.3*sin(t*2.7))
    c.drawImage(surface,-left,-top,w,h)
    for(let i=0;i<4;i++){
      const theta=i*1.63+t*.9
      star(c,17*cos(theta),-25+18*sin(theta),2.5+1.9*sin(t*4+i*2))
    }
  } else {
    c.drawImage(surface,-left,-top,w,h)
    if(building) structureDetails(c,e,colors(color),t)
    else if(faction==='husky' && type==='archer') floatingCards(c,t)
    else if(faction==='josh' && type==='siege') embers(c,t,pose)
    else if(type==='post'||(type==='trader'&&carrying)) {
      const glint=sin(t*3)
      if(glint>.3)star(c,type==='post'?-5:-13,type==='post'?-63:-26,(glint-.3)*7)
    }
    else if(type==='gold') {
      const strength=sin(t*3)
      if(strength>.68) star(c,-3,-16,(strength-.68)*16)
    }
  }
  if (e.stun>0) {
    for(let j=0;j<3;j++) {
      const angle=t*4+j*tau/3, x=cos(angle)*13, y=-spriteSize(e).height+sin(angle)*3+2
      star(c,x,y,5,'#9f590e')
      star(c,x,y,3.3,'#ffef75')
    }
  }
  c.restore()
}
export function drawEffect(c,fx,color,progress,dx=0,dy=0) {
  if(progress<0 || progress>=1) return
  if(drawClanEffect(c,fx,color,progress,dx,dy)) return
  c.save()
  c.lineJoin='round'; c.lineCap='round'
  const type=fx.type
  if(type==='hit' || type==='arrow' || type==='peanut' || type==='stone' || type==='bagel')
    projectile(c,fx,progress,dx,dy)
  else if(type==='death'||type==='build') {
    const r=sizes[fx.eType]?.radius||18
    if(type==='death') dust(c,progress,r,structures[fx.eType]?12:6)
    else {
      for(let i=0;i<8;i++) {
        const a=i*tau/8
        star(c,cos(a)*r,sin(a)*r*.45-progress*56,6*sin(PI*progress))
      }
    }
  } else powerFx(c,fx,color,progress)
  c.restore()
}

// Three gait frames plus a strike pose, mirrored by the renderer as needed.
function horse(c,a,pose,armored) {
  const s=pose===1?3:pose===2?-3:0
  const mane=armored?'#292625':'#4d2c1f'
  const coat=armored?'#634032':'#a56132'
  const light=armored?'#a46f4e':'#d89a57'
  const flank=clothShade(c,-8,-23,-5,-9,light,coat,mane)
  poly(c,mane,[-11,-20,-17,-18,-22,-9+s,-24,-6+s,-19,-8+s,-15,-12,-13,-16],black,.75)
  line(c,coat,.95,-13,-19,-17,-16,-20,-10+s)
  for (let i=0;i<4;i++) {
    const x=i<2?-10:8, u=x+((i%2)?s:-s)+((i%2)?-2:2)
    line(c,mane,3.7,x,-13,u-1,-7,u,-1.6)
    line(c,i%2?coat:mane,2.4,x,-13,u-1,-8,u,-3)
    line(c,black,2.7,u,-1.9,u+1.8,-1.6)
    if(i%2)line(c,light,.75,x-.75,-12,u-1.75,-8)
  }
  oval(c,flank,-2,-15,14,7.5,mane,.9)
  line(c,light,.95,-15,-18,-12,-20.5,-8,-21.5)
  poly(c,clothShade(c,8,-25,18,-18,light,coat,mane),
    [4,-11,3,-20,8,-27,14,-30,14,-33,16,-30,18,-31,17,-28,22.5,-21,22,-18,19,-17.5,14,-21,11,-12,8,-10],mane,.85)
  poly(c,mane,[3,-19,4,-24,7,-24,7,-27,11,-30,14,-30,12,-28,9,-25,6,-18])
  line(c,light,1.1,17,-26,20.5,-21)
  line(c,'#281f21',1.35,16,-27,13,-21,20,-19)
  line(c,black,1.15,2,-21,13,-17,18,-22)
  oval(c,black,16,-24,.95,1)
  oval(c,'#cab292',14,-21,.9,.9)
  if(armored) {
    poly(c,clothShade(c,10,-29,16,-21,ivory,steel,'#343945'),[12,-29,17,-28,20,-24,15,-25,10,-16,6,-19],black,.9)
    line(c,oldGold,1,12,-29,16,-29,19,-25)
    for(let i=0;i<3;i++)line(c,'#51483c',.75,8+i*1.35,-20-i*2,11+i*1.35,-18-i*2)
  }
  saddle(c,a)
}

// The worn gilt edge and the folds use the same direction of light on all
// player colours. Only the cloth and enamel respond to a change of livery.
const oldGold='#d5a35c', giltLight='#ffedbd', hide='#4c3126'
function clothShade(c,x,y,u,v,...stops) {
  const shade=c.createLinearGradient(x,y,u,v)
  stops.forEach((color,i)=>shade.addColorStop(i/(stops.length-1),color))
  return shade
}
function saddle(c,a) {
  poly(c,clothShade(c,-12,-21,7,-15,a[2],a[3],a[2],a[3],a[1]),
    [-13,-21,3,-23,7,-20,7,-11,-1,-7,-13,-11],hide,.95)
  line(c,oldGold,1,-12,-12,-1,-8.5,6,-12)
  line(c,a[4],.85,-11,-20,-8,-12.5)
  for(const x of [-10,-1,5])oval(c,giltLight,x,x===-1?-8.5:-11.5,.65,.75)
  line(c,hide,2.2,-12,-21,-4,-22,6,-21)
}
function mantle(c,a,pose,x=0,y=0,scale=1) {
  // Long folds behind the weapon silhouette, with a lifted hem in motion.
  c.save();c.translate(x,y);c.scale(scale,scale)
  const d=pose===1?-1.6:pose===2?1.1:pose===3?-2.1:0
  c.beginPath();c.moveTo(2,-21)
  c.bezierCurveTo(-10,-25,-12,-16,-23,-13+d)
  c.lineTo(-19,-12+d);c.lineTo(-21,-8+d)
  c.quadraticCurveTo(-18,-9+d,-15,-6+d)
  c.lineTo(-9,-8+d);c.lineTo(-6,-6);c.lineTo(-1,-12);c.closePath()
  paint(c,clothShade(c,-14,-20,-8,-7,a[4],a[3],a[3],a[1]),'#302a24',.85)
  poly(c,a[2],[-3,-21,-14,-12+d,-19,-11+d,-15,-14+d])
  poly(c,a[1],[-6,-19,-11,-9+d,-16,-7+d,-13,-10+d])
  line(c,a[4],.85,-21,-13+d,-15,-15+d,-9,-19,-5,-20)
  line(c,oldGold,.8,-20,-9+d,-15,-7+d,-10,-9+d,-7,-8)
  c.restore()
}
function heater(c,a,x,y,scale=1,eagle=false){
  c.save();c.translate(x,y);c.scale(scale,scale)
  const outline=[-7,-8,0,-9,7,-8,6,1,3,6,0,9,-5,5,-7,0]
  poly(c,clothShade(c,-7,-7,7,-5,a[2],a[3],a[3],a[1]),outline,'#3a2820',2.3)
  poly(c,null,outline,oldGold,1.1)
  line(c,giltLight,.75,-6,-3,-6.5,-7,0,-8.5,5,-7.5)
  if(eagle) {
    for(const d of [-1,1]) {
      c.save();c.scale(d,1)
      poly(c,giltLight,[0,-2,5,-5,4,-3,1,-1,5,-2,3,0,1,0,3,1,1,2,0,1])
      c.restore()
    }
    poly(c,ivory,[-1,-3,0,-5,2,-4,1,-3,0,5,-1,1])
  } else {
    line(c,giltLight,1.2,-4,-1,0,-5,4,-1)
    poly(c,giltLight,[-2,0,0,-2,2,0,0,4])
  }
  c.restore()
}
function boots(c,pose) {
  const stride=pose===1?2.5:pose===2?-1.7:pose===3?1.3:0
  for(const d of [1,-1]){
    const x=d*(3.6+stride)
    line(c,'#2e2321',4.25,d*3,-12,x+.4,-6,x,-2)
    line(c,d>0?'#635241':'#8c6548',2.5,d*3,-11,x+.4,-7,x,-3)
    line(c,hide,3.6,x,-2.5,x+1.8,-1.6)
    line(c,'#2b211e',1.4,x-1.5,-.5,x+3.4,-.5)
    line(c,'#c3905c',.85,x-1,-7,x+1.4,-7.5)
  }
}
function sesame(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r/10,r/10)
  oval(c,null,0,.8,6.6,6.6,black,9)
  oval(c,null,0,.5,6.6,6.6,'#ac4e1e',6.6)
  oval(c,null,0,-.6,6.8,6.8,'#f89439',5.7)
  line(c,'#ffd77c',2.1,-7,-4,-5,-7,-1,-8)
  for(const [u,v] of [[-6,-4],[-2,5],[5,4],[5,-6],[-6,2],[6,0],[1,-8]])
    line(c,pale,1.3,u,v,u+.8,v+.7)
  c.restore()
}
function bombard(c,a,pose){
  const angle=pose===1?.43:pose===2?-.43:0
  wheel(c,-12,-14,9,angle);wheel(c,17,-14,9,angle)
  poly(c,'#734223',[-26,-16,-12,-24,20,-24,26,-16,19,-10,-24,-8],hide,1.3)
  line(c,'#c39355',1.5,-24,-13,15,-14,23,-18)
  c.save();c.translate(pose===3?-4:0,-23);c.rotate(-.28)
  // Cast iron with a warm reflection on top, brass ribs and dark bore.
  const brass=clothShade(c,0,-11,0,10,'#ae773e',giltLight,oldGold,'#a16a32','#693c23')
  const metal=clothShade(c,0,-11,0,10,'#353331','#b8af98','#716e65','#41413e','#201e1c','#3b3028')
  poly(c,metal,[-22,-8,-17,-11,19,-10,27,-13,27,13,19,10,-17,11,-22,7],black,1.3)
  line(c,'#e5d6b5',.8,-20,-6,23,-7)
  for(const x of [-17,-8,11,16]){
    line(c,'#332418',4.8,x,-10,x,10)
    line(c,brass,3.1,x,-10,x,10)
    line(c,giltLight,1.05,x-.6,-8,x-.6,-5)
    for(const y of [-3,3,8])oval(c,'#51331e',x,y,.65,.65)
  }
  oval(c,brass,26,0,6.6,13,hide,1.1)
  oval(c,'#221c17',27,0,4.3,9.2,oldGold,1.1)
  oval(c,pose===3?'#fff980':'#120f0d',28,0,2.6,7)
  if(pose===3) {
    star(c,35,0,11,'#ff941f');star(c,34,0,7,pale)
  }
  c.restore()
  // Dyed mantlet on the carriage, between the two brass-bound wheels.
  poly(c,clothShade(c,-12,-27,8,-23,a[2],a[3],a[3],a[2],a[1]),[-13,-26,10,-26,10,-11,-2,-5,-13,-10],hide,1.1)
  line(c,oldGold,1,-12,-11,-2,-6,9,-12)
  for(const [x,y,r] of [[-17,-8,9.5],[13,-9,10.5]]) {
    wheel(c,x,y,r,angle)
    oval(c,null,x,y,r*.78,r*.95,'#51473b',1.45)
    line(c,'#e0cda2',.85,x-r*.75,y-2,x-r*.5,y-r*.72,x,y-r*.94)
    oval(c,oldGold,x,y,2.5,2.8,hide,.7)
    oval(c,hide,x+.25,y+.25,1.2,1.4)
  }
  sesame(c,-2,-18,6.5)
}
function catapult(c,a,pose,faction) {
  if(faction==='mooks')return bombard(c,a,pose)
  const angle=pose===1?.36:pose===2?-.36:0
  wheel(c,17,-12,8,angle); wheel(c,-10,-12,8,angle)
  poly(c,'#b47739',[-23,-14,-11,-20,22,-20,11,-12],dark,1.5)
  poly(c,wood,[-23,-14,11,-12,22,-20,22,-14,11,-7,-23,-9],black,1.5)
  line(c,a[3],3,-21,-12,11,-10,21,-17)
  line(c,dark,5,-10,-13,3,-26,13,-14)
  line(c,'#dca35b',2.8,-10,-13,3,-26,13,-14)
  c.save(); c.translate(2,-21)
  if(pose===3) c.rotate(1.53)
  line(c,dark,6,9,6,-20,-6)
  line(c,'#ba7832',3.4,9,6,-20,-6)
  if(faction==='mooch'){
    oval(c,'#d58a36',-19,-10,7.6,7.6,dark,1.6)
    oval(c,'#ffc86b',-20,-11,6.5,6.1)
    for(const [x,y] of [[-22,-14],[-16,-12],[-20,-10],[-23,-8],[-17,-6]])oval(c,dark,x,y,1.35,1.35)
  } else if(faction==='husky'){
    poly(c,'#747d93',[-27,-9,-25,-16,-17,-19,-11,-13,-12,-6,-22,-3],black,1.7)
    poly(c,'#a3b3c2',[-27,-9,-25,-16,-17,-19,-15,-12,-23,-8])
    line(c,ivory,2.3,-25,-14,-21,-16,-17,-17,-13,-14)
  } else {
    oval(c,'#a6a2a0',-19,-9,5.6,5.6,black,1.4)
    oval(c,'#d5dddf',-21,-11,2.7,1.7)
  }
  line(c,wood,3,-25,-7,-19,-3,-14,-5)
  c.restore()
  wheel(c,-16,-7,8,angle); wheel(c,9,-7,8,angle)
  heater(c,a,1,-18,.97)
  // A trailing pennon stays above the frame when the throwing arm fires.
  line(c,hide,2,9,-16,7,-36)
  poly(c,a[3],[7,-35,-1,-36,-8,-34,-5,-31,-8,-27,6,-29],hide,.8)
  line(c,a[4],1,-7,-34,0,-35,6,-34)
  line(c,a[1],.95,-7,-28,6,-30)
  oval(c,oldGold,7,-36,1.2,1.3)
}
// Clan-specific work clothes are baked into four poses once per owner tint.
// All six keep a player-coloured tunic and their existing tool animation.
function workClothes(c,faction,a){
  if(faction==='mooks'){
    // Bakery whites with a bagel hung on the dyed apron.
    poly(c,a[3],[-8,-18,-2,-15,-4,-7,-11,-9],hide,.9)
    oval(c,null,-9,-15,4.5,4.5,dark,4.7);oval(c,null,-9,-15,4.5,4.5,'#ef9a44',2.7)
    line(c,'#ffdb8a',1.5,-12,-18,-10,-19,-8,-19)
    const linen=clothShade(c,-6,-36,6,-28,'#fff6dc','#f7eed4','#baaa8f')
    for(const [x,y] of [[-4,-30],[0,-33],[4,-30]])oval(c,linen,x,y,4.4,4.1,hide,.9)
    rect(c,linen,-6,-31,12,5)
    line(c,a[3],3.2,-6,-26,6,-27)
    line(c,a[1],.75,-6,-25,6,-26)
  }else if(faction==='burd'){
    // Angler's broad brim, waders and a silver catch.
    poly(c,clothShade(c,-6,-31,5,-25,a[4],a[3],a[2]),[-8,-26,-5,-32,3,-33,7,-27],hide,.95)
    line(c,oldGold,1.65,-6,-29,5,-30)
    oval(c,a[3],0,-27,9.6,1.55,hide,.9)
    line(c,a[4],.8,-9,-27,-2,-28,4,-28)
    poly(c,'#93d7e6',[-14,-21,-10,-24,-7,-19,-9,-14,-7,-10,-14,-10,-11,-14],black,1.35)
    line(c,'#fdf4d7',1.5,-12,-20,-11,-16)
    oval(c,black,-11,-21,1.1,1.1)
  }else if(faction==='mooch'){
    // A dark agent fedora and an orange cookie satchel.
    poly(c,'#3e3348',[-7,-24,-6,-32,-2,-31,4,-32,7,-26],black,1.5)
    line(c,a[3],3.3,-6,-28,6,-29)
    line(c,black,3.3,-10,-24,10,-26)
    line(c,black,4.5,1,-22,7,-22)
    line(c,'#78d5fb',1,2,-22,4,-23)
    oval(c,'#ce7632',-10,-14,5.6,5.5,black,1.65)
    for(const [x,y] of [[-12,-16],[-8,-15],[-11,-12]])oval(c,'#452229',x,y,1.3,1.3)
  }else if(faction==='salmon'){
    // Bard's beret, tiny piano satchel and tortilla-chip pin.
    oval(c,clothShade(c,-5,-32,2,-24,a[4],a[3],a[1]),0,-28,8,4.1,hide,.9)
    line(c,a[4],1,-6,-29,-2,-31,2,-31)
    poly(c,gold,[-9,-27,-2,-30,-4,-23],black,1)
    c.save();c.translate(-9,-14);c.rotate(-.24)
    rect(c,black,-5,-8,10,15)
    for(let i=0;i<4;i++)rect(c,pale,-3.5,-6.5+i*3.1,7,2.5)
    for(const y of [-5,1])rect(c,black,-3.5,y,4,2)
    c.restore()
  }else if(faction==='husky'){
    // Mountain mage's soft cap and climbing rope.
    poly(c,clothShade(c,-6,-38,4,-28,a[4],a[3],a[2],a[1]),[-9,-25,-5,-32,-13,-36,-7,-40,0,-38,7,-26],hide,1.05)
    line(c,a[4],1.15,-12,-36,-7,-39,0,-37)
    line(c,a[3],1.7,-6,-27,-3,-33)
    line(c,'#edb356',2.6,-9,-25,8,-27)
    star(c,0,-32,3.3,pale)
    oval(c,null,-10,-14,5.1,6.6,black,3.9)
    oval(c,null,-10,-14,5.1,6.6,'#f9a35c',2.1)
    line(c,'#a8f1f7',2,-14,-18,-12,-20,-10,-18)
  }
}
function troop(c,type,a,pose,faction,evolved) {
  if(faction==='josh') return highlands(c,type,a,pose)
  if(type==='siege') return catapult(c,a,pose,faction)
  if(faction==='mooks'){
    if(type==='scout') return pennyScout(c,a,pose)
    if(type==='archer') return pulseTech(c,a,pose)
  } else if(faction==='burd'){
    if(type==='archer') return marksman(c,a,pose)
    if(type==='rider') return chevalier(c,a,pose)
  } else if(faction==='mooch'){
    if(type==='scout') return agentScout(c,a,pose)
    if(type==='rider') return camel(c,a,pose)
    if(type!=='worker')return prideTroop(c,type,a,pose)
  } else if(faction==='salmon'){
    if(type==='archer') return pianoBard(c,a,pose,evolved)
    if(type==='rider') return chipRider(c,a,pose,evolved)
  } else if(faction==='husky'){
    if(type==='archer') return cardWizard(c,a,pose)
    if(type==='spear') return climber(c,a,pose)
    if(type==='rider') return frostRider(c,a,pose)
  }
  footOrHorse(c,type,a,pose,faction)
}
function footOrHorse(c,type,a,pose,faction) {
  const mounted=type==='rider'||type==='scout', armored=type==='rider'||type==='spear'
  const scout=type==='scout', archer=type==='archer', worker=type==='worker'
  const strike=pose===3
  if(mounted) {
    horse(c,a,pose,armored)
    c.translate(-2,-13)
  }
  if(worker) {
    // Work coat, slit at the hem to leave the tool and the pack visible.
    mantle(c,a,pose,-2,-2,.82)
    poly(c,'#89542d',[-8,-20,-4,-22,-4,-11,-11,-10],dark,1.1)
    line(c,'#d7a463',1.3,-9,-17,-6,-18)
  } else {
    mantle(c,a,pose,0,0,mounted?1.03:.98)
    if(archer) {
      for(let i=0;i<3;i++) {
        line(c,wood,1.5,-7,-14,-13+i*2,-24-i*2)
        line(c,giltLight,1.45,-12+i*2,-21-i*2,-14+i*2,-25-i*2)
      }
      line(c,hide,4.2,-6,-12,-10,-20)
      line(c,oldGold,1,-9,-19,-12,-18)
    }
  }
  const reach = strike ? 2 : 0
  line(c,hide,4.8,2,-17,8+reach,-15)
  line(c,'#cb9669',2.8,3,-17,8+reach,-15)
  tunic(c,a,pose,mounted)
  if(armored) {
    // Shoulders and skirt of mail under a coloured tabard.
    poly(c,clothShade(c,-6,-21,2,-14,giltLight,'#858887','#404347'),
      [-8,-16,-6,-21,0,-23,6,-20,8,-16,5,-15,1,-18,-1,-16],hide,.8)
    line(c,oldGold,.85,-7,-17,-1,-17,1,-19,6,-16)
    for(let i=0;i<3;i++)line(c,'#b2aa8e',.65,2,-10+i,5,-10+i)
  }
  c.save(); c.translate(strike?1:0,0)
  face(c,'#673b25',worker?'#e5a26b':scout?'#c07a44':'#f4b97b')
  if(worker&&faction) workClothes(c,faction,a)
  else if(faction==='mooks') eagleHelm(c,a)
  else if(faction==='mooch') bearHelm(c)
  else if(armored) {
    poly(c,clothShade(c,-5,-31,5,-19,'#e7dfcc','#a6acae','#5f6569','#393539'),
      [-7,-20,-6,-27,-3,-30,1,-31,6,-28,7,-24,3,-23,1,-18],black,1)
    line(c,ivory,1,-5,-26,-3,-29,1,-30)
    line(c,a[3],3,-2,-30,-6,-33,-10,-31,-13,-28)
    line(c,a[4],.9,-3,-31,-6,-34,-10,-32)
    line(c,oldGold,1.15,-6,-22,6,-25)
    line(c,'#25272a',1.45,1,-22,6,-23)
  } else if(archer) {
    poly(c,a[2],[-8,-16,-7,-24,-10,-28,-1,-31,4,-30,8,-25,2,-25,-1,-22,-1,-17],black,.95)
    poly(c,a[3],[-7,-27,0,-30,5,-28,0,-25,-4,-21])
    line(c,a[4],1.15,-5,-20,-2,-25,5,-27)
  } else {
    poly(c,clothShade(c,-4,-31,0,-23,a[4],a[3],a[1]),[-8,-23,-6,-29,-2,-31,4,-30,8,-26,-5,-24],hide,.8)
    if(scout) line(c,pale,1.6,-3,-29,-10,-34)
    else line(c,oldGold,1.25,-8,-23,7,-25)
  }
  c.restore()
  // Each troop type has its own silhouette at tactical zoom.
  c.save(); c.translate(8+reach,-15)
  if(worker) {
    c.rotate(strike?1.45:-.2)
    line(c,dark,3.5,-3,6,3,-10)
    line(c,'#c48a46',1.7,-3,6,3,-10)
    poly(c,'#9aa9b2',[0,-11,8,-12,10,-6,0,-8],black,1.4)
    line(c,'#edf9fa',1.7,8,-11,9,-7)
  } else if(archer) {
    c.beginPath(); c.moveTo(0,-11); c.quadraticCurveTo(14,0,0,11)
    paint(c,null,black,3.4); paint(c,null,'#e7a049',1.7)
    line(c,pale,1,0,-11,strike?-8:0,0,0,11)
    if(strike) line(c,'#f1d38d',1.75,-8,0,10,0)
  } else if(type==='spear') {
    c.rotate(strike?1.5:.24)
    line(c,black,3.3,0,13,0,-20)
    line(c,'#b98547',1.75,0,13,0,-19)
    poly(c,'#dfebed',[0,-27,3,-19,0,-16,-3,-19],black,1.3)
    poly(c,'#8897ad',[0,-25,2,-19,0,-17])
    line(c,gold,2,-1,-15,1,-15)
  } else if(armored) {
    c.rotate(strike?1.7:.65)
    poly(c,'#c9deea',[-2,0,-2,-13,1,-18,2,-12,2,0],black,1.35)
    line(c,gold,2.5,-4,-1,4,-1)
  }
  oval(c,'#efb875',0,0,2.35,2.35,dark,1)
  c.restore()
  if(armored) {
    if(faction==='mooch') {
      oval(c,clothShade(c,-12,-16,2,-8,a[4],a[3],a[2],a[1]),-5,-13,7.8,8.8,hide,2.25)
      oval(c,null,-5,-13,7.8,8.8,oldGold,1.1)
      oval(c,giltLight,-5,-11,3.35,2.6)
      for(const [x,y] of [[-9,-14],[-7,-16.5],[-4,-17],[-1.5,-15]])oval(c,giltLight,x,y,.9,1.4)
    } else heater(c,a,-5,-13,.95,faction==='mooks')
  }
  else {
    line(c,black,5,-4,-15,-3,-12,archer?3:1,-13)
    line(c,a[3],3.5,-4,-16,-3,-12)
    oval(c,'#ffd290',archer?3:0,-12,2,2)
  }
}

// Impact debris, projectile arcs, and a separate visual language for each clan.
function dust(c,p,r,n) {
  c.save()
  c.globalAlpha*=(1-p)*.82
  for(let i=0;i<n;i++) {
    const a=i*tau/n, d=(.35+.65*p)*r
    const x=cos(a)*d, y=sin(a)*d*.52-12*p
    const s=3+Math.sqrt(r)*(.35+1.1*p)
    oval(c,i%2?'#cbae7c':'#dec99a',x,y,s,s*.82)
    if(p<.8) rect(c,dark,x*1.2,y-18*sin(p*PI),3,3)
  }
  c.restore()
}
function projectile(c,fx,p,dx,dy) {
  const melee=fx.type==='hit', heavy=fx.eType==='siege'
  const flight=melee?0:heavy?.67:.78
  if(p<flight) {
    const k=p/flight
    const startZ=structures[fx.eType]?54:heavy?31:15
    const arch=heavy?69:22
    const x=dx*k,y=dy*k,z=startZ*(1-k)+k*12+arch*sin(k*PI)
    oval(c,shade2,x,y,heavy?8:4,heavy?3:1.5)
    c.translate(x,y-z)
    c.rotate(Math.atan2(dy+startZ-12-arch*PI*cos(k*PI),dx))
    if(fx.type==='bagel'){
      line(c,'#ffe19d91',4,-29,0,-9,0)
      line(c,'#ffbb56',2,-20,-6,-10,-5)
      line(c,pale,1.6,-15,6,-9,5)
      c.rotate(k*tau*2)
      sesame(c,0,0,10)
    } else if(fx.type==='peanut') {
      c.rotate(k*tau*2)
      if(heavy) c.scale(1.55,1.55)
      for(const j of [-1,1]) oval(c,'#f6c875',j*4,0,5.5,5,dark,1.4)
      rect(c,'#f6c875',-2,-3,4,6)
      for(let i=-5;i<6;i+=3) line(c,'#b37636',1.1,i-1,-2,i+1,1.8)
      line(c,pale,.9,-6,-2.5,5,-2.5)
    } else if(heavy) {
      line(c,'#ffe49a88',3,-22,2,-4,0)
      oval(c,'#6d7078',0,0,6,6,black,2)
      oval(c,'#c1c5bf',-2,-2,3,2)
    } else {
      line(c,black,2,-10,0,7,0)
      line(c,pale,1,-9,-.45,6,-.45)
      poly(c,'#e5eef2',[4,-3,11,0,4,3],black,1)
      line(c,pale,1.8,-11,-2,-7,0,-11,2)
    }
    return
  }
  const k=(p-flight)/(1-flight)
  c.translate(dx,dy)
  if(heavy) {
    const r=(fx.radius||1.5)*46.66
    c.globalAlpha*=1-k
    oval(c,'#ffb74840',0,0,r*k,r*.51*k,'#ffcc79',3)
    dust(c,k,r*.6,12)
    if(fx.type==='bagel')for(let i=0;i<12;i++) {
      const a=i*tau/12
      oval(c,i%2?pale:'#e98927',cos(a)*r*k*.7,sin(a)*r*k*.4-34*sin(PI*k),2.6,1.8,wood,.8)
    }
  }
  c.translate(0,-14); c.rotate(-.7)
  const size=(heavy?22:12)*(1-k)
  star(c,0,0,size,'#ff9936'); star(c,0,0,size*.67,'#fff7d1')
  if(melee) line(c,'#fff2b6',Math.max(.1,3*(1-k)),0,-15+k*22,0,2+k*14)
}
function powerFx(c,fx,color,p) {
  const r=(fx.radius||4)*46.66, wave=Math.sin(PI*p)
  const type=fx.type, next=rng(723)
  c.globalAlpha*=Math.min(1,(1-p)*3.5)
  oval(c,null,0,0,r,r*.515,color,2)
  if(type==='mooks') {
    for(let i=0;i<11;i++) {
      const a=i*tau/11+twitch(p), d=r*(.45+next()*.5)
      const u=cos(a)*d, v=sin(a)*d*.515
      const path=[0,-24,u*.38,v*.38-12,u*.42+sin(i+p*19)*16,v*.45-21,u*.66,v*.66-5,u*.72+cos(i+p*20)*17,v*.72-14,u,v]
      line(c,'#1caeffb0',6,...path)
      line(c,'#d2fbff',2,...path)
      oval(c,'#cff8ff',u,v,3,3)
    }
    c.translate(0,-26)
    for(let i=-12;i<=12;i+=6) {
      rect(c,gold,i-1.5,-22,3,44)
      rect(c,gold,-22,i-1.5,44,3)
    }
    rect(c,black,-17,-17,34,34)
    rect(c,'#398c7f',-15,-15,30,30)
    rect(c,'#1d3042',-11,-11,22,22)
    poly(c,'#ffe968',[4,-10,-8,1,-2,1,-5,10,8,-2,1,-2])
  } else if(type==='burd') {
    oval(c,'#35bfeb31',0,0,r*(1-p),r*.515*(1-p),'#c4f3ff',2)
    for(let i=0;i<7;i++) {
      const a=i*tau/7+1, d=r*(.94-.8*p)
      c.save(); c.translate(cos(a)*d,sin(a)*d*.515)
      c.rotate(Math.atan2(sin(a)*.515,cos(a)))
      line(c,'#e1ffff',1.35,-Math.hypot(cos(a)*d,sin(a)*d*.515),0,-9,0)
      c.beginPath(); c.moveTo(-10,0); c.lineTo(4,0); c.arc(4,6,6,-PI/2,PI/2)
      paint(c,null,'#315269',5); paint(c,null,'#fffef4',3)
      poly(c,'#fffef4',[-4,12,5,8,6,15],'#315269',1)
      c.restore()
    }
  } else if(type==='salmon') {
    for(let i=0;i<46;i++) {
      const a=next()*tau, d=Math.sqrt(next())*r*.94
      const q=(p*1.65+next())%1
      const x=cos(a)*d, y=sin(a)*d*.515
      oval(c,shade2,x,y,9*q,4*q)
      c.save(); c.globalAlpha*=Math.min(1,q*5)
      c.translate(x,y-145*(1-q)**2); c.rotate(q*7+a)
      poly(c,'#ffdd62',[-8,5,1,-9,9,5],wood,1.5)
      line(c,'#e58f21',2,-6,4,7,4)
      oval(c,'#be7424',-2,1,1,1); oval(c,'#be7424',2,-3,.85,.85)
      c.restore()
    }
  } else if(type==='mooch') {
    const k=Math.min(1,p*3)
    oval(c,'#dc6a2445',0,0,r*k,r*.515*k,'#ffb13d',4)
    for(let i=-1;i<=1;i++) {
      const x=i*26+r*(.48-k*.96)
      poly(c,'#fff3b9',[x+37,-44,x+7,0,x-45,50,x-5,-7],'#e16f2b',2.4)
    }
    c.scale(1+wave*.48,1+wave*.48)
    oval(c,'#1c2849',0,0,17,13,'#ff9b31',2.4)
    for(let i=0;i<4;i++) oval(c,'#1c2849',(i-1.5)*11,(i===0||i===3)?-14:-21,5,7,'#ff9b31',2)
  } else if(type==='husky') {
    const light=Math.max(0,1-Math.abs(p-.3)*4)
    c.save(); c.globalAlpha*=light*.75
    oval(c,'#ffffec',0,0,r,r*.515)
    c.restore()
    c.translate(0,-24)
    rect(c,'#24324c',-24,-14,48,29)
    rect(c,'#bccbd4',-23,-12,46,7)
    rect(c,'#142633',-10,-19,20,8)
    rect(c,'#fffacd',-7,-18,14,5)
    oval(c,'#236477',0,1,12,12,'#ddebf2',3)
    oval(c,'#162036',0,1,7,7)
    star(c,0,-15,5+light*61,'#fffef8')
    for(let i=0;i<13;i++) {
      const a=next()*tau, d=(.35+next()*.61)*r
      star(c,cos(a)*d,sin(a)*d*.515,8*wave)
    }
  }
}
function twitch(p) { return .045*sin(p*35) }

// Clan miniatures. They share a camera angle, a team-coloured tabard and the
// same gait clock, but gear and mounts supply the silhouettes at small scales.
const mint='#70ffd1', ivory='#f5f7ea', steel='#a1b3c5', skin='#ffbc7b'
function limb(c,hue,...path) {
  line(c,'#322822',4.95,...path)
  line(c,hue,3.35,...path)
}
function hand(c,x,y) {
  oval(c,'#d79962',x,y,1.95,2.1,hide,.85)
  line(c,'#ffd79d',.85,x-1,y-.85,x+.4,y-1.35)
}
function tunic(c,a,pose,mounted=false) {
  if(!mounted) boots(c,pose)
  const dye=clothShade(c,-7,-17,7,-16,a[2],a[3],a[3],a[2],a[1])
  poly(c,dye,[-6,-20,1,-23,6,-19,5,-12,7,-8,1,-7,-7,-8,-5,-13],hide,.9)
  line(c,a[4],1,-5,-17,-3,-20,2,-20)
  line(c,a[1],.8,-3,-14,-4,-9)
  line(c,hide,2.5,-5,-12,5,-12)
  rect(c,oldGold,.5,-13.1,2.6,2.3)
  rect(c,hide,1.2,-12.5,1.2,1.1)
  line(c,oldGold,.7,-6,-8.5,1,-7.7,6,-8.8)
  if(mounted) {
    limb(c,wood,-3,-11,1,-9,-1,-3)
    line(c,hide,3.7,-1,-2,2,-2)
    line(c,oldGold,1.3,-2,-4,.4,-4)
  }
}
function face(c,hair='#623a28',tone=skin) {
  // Three-quarter profile with a recessed eye, cheek plane and shaded jaw.
  const cheek=clothShade(c,3,-28,-2,-18,'#ffdfac',tone,'#9f5b39')
  poly(c,cheek,[-5,-24,-3,-28,3,-28,5,-26,5,-24,7,-22,5.5,-21.5,5,-19,3,-18,-2,-19,-5,-22],hide,.85)
  poly(c,hair,[-5,-20,-6,-25,-5,-28,0,-30,5,-28,6,-26,3,-26,1,-24,-1,-25,-2,-20],hide,.8)
  line(c,'#b18054',.8,-5,-26,-3,-28,0,-29)
  oval(c,tone,-2,-22,1,1.3)
  line(c,'#3e2a24',.85,2,-24,4.25,-23.8)
  oval(c,'#251f1a',3.7,-23.2,.67,.78)
  line(c,'#85442e',.7,3.25,-20.3,5,-20.3)
}
function eagleHelm(c,a) {
  // Swept ivory feathers and a brass hooked beak on a dark sallet.
  poly(c,clothShade(c,-3,-31,3,-20,'#dedeca','#777979','#272a2f'),
    [-6,-20,-7,-27,-3,-31,2,-32,6,-29,7,-25,3,-23,1,-18],hide,1)
  poly(c,a[3],[-6,-25,-6,-28,0,-32,5,-30,6,-27,-2,-25],hide,.7)
  poly(c,ivory,[-5,-24,-11,-26,-8,-27,-15,-30,-11,-30,-15,-35,-6,-32,-3,-34,4,-32,7,-29,7,-26,2,-27,-2,-25,-4,-21],hide,.95)
  line(c,'#afafa4',1,-11,-32,-5,-29,3,-30)
  line(c,'#919796',.85,-10,-29,-5,-27,1,-29)
  poly(c,oldGold,[5,-27,10,-26,11,-24,9,-21,8,-24,3,-24],hide,.7)
  line(c,giltLight,.85,6,-26,9,-25.5)
  poly(c,'#222426',[1,-29,6,-28,4,-26])
  oval(c,'#efad44',4,-27.4,.77,.55)
  oval(c,oldGold,-3,-24,1.45,1.45,hide,.6)
}
function bearHelm(c) {
  const fur=clothShade(c,-6,-30,4,-19,'#d0a16b','#9e5c32','#563425','#2d211e')
  for(const x of [-5,2]) {
    oval(c,'#945933',x,-31,2.6,2.5,hide,.9)
    oval(c,'#5b321e',x,-30.7,1.6,1.45)
  }
  poly(c,fur,[-9,-21,-7,-22,-9,-24,-7,-29,-3,-31,3,-31,6,-28,7,-26,11,-25,10,-22,5,-22,1,-24,0,-20,-4,-18,-5,-20,-8,-18],hide,1)
  line(c,'#e9ba7f',1,-5,-29,-1,-30,3,-30,5,-28)
  line(c,'#241d18',1.2,2,-27,5,-26)
  line(c,'#e0ac70',1,6,-25,9,-24.5)
  oval(c,'#221c18',10,-24.8,1.45,1)
  line(c,'#c18454',.8,-6,-25,-7,-23)
  line(c,'#c18454',.8,-4,-24,-5,-21)
}
function pennyScout(c,a,pose) {
  const push=pose===1, hit=pose===3
  // Waffled mint deck and the four little coral urethane wheels.
  for(const x of [-11,10]){
    oval(c,'#d04335',x+3,-3.4,2.7,2.6,black)
    oval(c,'#ff8864',x,-2.2,2.95,2.9,black,1.35)
    oval(c,pale,x,-2.2,1.1,1.1)
  }
  poly(c,'#22a999',[-18,-9,-12,-8,12,-8,18,-10,16,-6,10,-4,-12,-4,-18,-6],black,1.6)
  line(c,mint,2.3,-17,-8,-11,-7,11,-7,17,-9)
  if(push) limb(c,a[0],-5,-16,-9,-9,-17,-7)
  else limb(c,a[0],-4,-15,-6,-12,-9,-8)
  limb(c,a[0],1,-15,7,-13,6,-9)
  line(c,ivory,2.6,5,-8,10,-8)
  line(c,ivory,2.6,push?-18:-10,push?-6:-8,push?-14:-6,push?-6:-8)
  c.save(); c.translate(hit?2:-1,-6); c.rotate(push?.21:.1)
  mantle(c,a,pose,-2,-2,.95)
  limb(c,a[3],3,-15,8,-12,hit?15:12,hit?-20:-13)
  hand(c,hit?15:13,hit?-20:-13)
  poly(c,a[3],[-7,-9,-6,-19,3,-20,5,-15,3,-8],black,1.6)
  line(c,mint,2.3,-5,-11,2,-10)
  limb(c,a[2],-4,-16,-9,-14,-14,-12)
  hand(c,-15,-12)
  face(c); eagleHelm(c,a)
  c.restore()
}
function agentScout(c,a,pose) {
  const step=pose===1?3.5:pose===2?-2.8:0
  for(const d of [-1,1]){
    const x=d*(step+4)
    limb(c,'#303445',d*3,-13,x,-2)
    line(c,black,3.5,x,-1.8,x+2,-1.8)
  }
  c.save(); c.translate(0,-2)
  if(step)c.rotate(.12)
  mantle(c,a,pose)
  limb(c,'#242939',5,-15,9,-12,pose===3?17:11,pose===3?-16:-17)
  hand(c,pose===3?17:11,pose===3?-16:-17)
  poly(c,'#303342',[-6,-18,0,-21,5,-18,6,-8,2,-7,0,-9,-2,-7,-8,-8],black,1.65)
  poly(c,ivory,[-3,-19,5,-18,2,-10])
  line(c,a[3],2.6,1,-18,2,-12)
  line(c,a[3],2.5,-5,-18,-2,-17)
  face(c,'#291e29','#d09063')
  line(c,black,1.7,-3,-23,7,-23)
  for(const x of [1.8,6.5]){
    oval(c,'#131d2d',x,-22.7,2.35,2.05,black)
    line(c,'#91d5df',1,x-1,-22.6,x,-23.6)
  }
  oval(c,steel,-4,-21,1.45,1.75,black)
  line(c,'#cec5a4',1,-5,-21,-6,-18,-5,-16)
  limb(c,'#393b49',-5,-15,-9,-11,-12,-14)
  hand(c,-12,-14)
  rect(c,black,-17,-13,11,9)
  rect(c,a[3],-16,-12,9,6)
  rect(c,a[4],-16,-12,9,1.5)
  rect(c,gold,-12,-11,2,2)
  c.restore()
}
function pulseTech(c,a,pose) {
  const firing=pose===3
  mantle(c,a,pose,-4,0)
  line(c,black,2,-9,-19,-13,-33)
  oval(c,mint,-13,-33,2,2,black)
  poly(c,'#283745',[-13,-22,-6,-24,-4,-11,-13,-10],black,1.6)
  for(let i=0;i<3;i++) rect(c,mint,-12,-20+i*3,4,1.5)
  tunic(c,a,pose); face(c); eagleHelm(c,a)
  poly(c,'#142f3e',[-1,-25,7,-25,7,-21,-1,-21],black,1)
  line(c,mint,1.6,1,-22,5,-23)
  c.save(); c.translate(firing?-2:0,-14)
  if(!firing)c.rotate(-.18)
  line(c,black,3.8,10,-11,15,-6,15,4,10,9)
  line(c,mint,2,10,-11,15,-6,15,4,10,9)
  line(c,ivory,1,10,-11,firing?1:9,-1,10,9)
  poly(c,'#273748',[-4,-3,3,-4,7,-5,14,-4,16,-2,16,2,7,3,5,2,-4,3],black,1.25)
  rect(c,steel,1,-3,8,3)
  for(let i=0;i<3;i++)rect(c,mint,6+i*3,-4,1.55,6)
  oval(c,a[2],15,-1,3.2,5.1,black,1.4)
  oval(c,mint,16,-1,1.6,3.5)
  if(firing) star(c,19,-1,5,mint)
  hand(c,7,2.5)
  c.restore()
  limb(c,a[3],-5,-15,-3,-12,1,-13)
  hand(c,2,-13)
}
function marksman(c,a,pose) {
  mantle(c,a,pose)
  tunic(c,a,pose)
  line(c,ivory,2.4,-5,-18,5,-10)
  line(c,ivory,2.4,5,-18,-5,-10)
  line(c,gold,2,-7,-17,-4,-18)
  face(c)
  // High shako, brass plate and tricolour cockade.
  poly(c,a[1],[-6,-24,-8,-35,6,-34,7,-25],black,1.55)
  poly(c,a[3],[-7,-34,2,-34,2,-27,-5,-27])
  line(c,gold,1.45,-6,-27,7,-27)
  line(c,black,2.8,-3,-25,9,-25)
  oval(c,gold,3,-30,2.2,2.4)
  for(const [x,y,f] of [[-8,-36,'#fc5551'],[-7,-34,ivory],[-6,-32,'#3c77e2']]) oval(c,f,x,y,2,2.5)
  c.save(); c.translate(pose===3?-2:0,-15); c.rotate(pose===3?.035:-.32)
  poly(c,'#9d542e',[-9,-1,1,-2,17,-2,17,.5,1,.6,-7,4,-10,4],black,1.4)
  line(c,black,3.25,0,-2,21,-2)
  line(c,steel,1.1,2,-2.6,20,-2.6)
  line(c,gold,1.6,14,-3,14,0)
  line(c,black,2,2,-2,1,-5,3,-5)
  oval(c,gold,3,-1,1.5,1.5)
  hand(c,10,1)
  if(pose===3)star(c,23,-2,5.3,gold)
  c.restore()
  limb(c,a[3],-6,-15,-5,-12,-1,-14)
  hand(c,0,-14)
}
function pride(c,x,y,w,h) {
  const rainbow=['#ff3646','#ff8529','#ffed36','#42e973','#4abfff','#b665ff']
  c.save(); c.translate(x,y); c.scale(w/18,h/12)
  poly(c,black,[-1,-1,-10,-2,-19,0,-17,5,-19,13,-10,11,0,13],black,1)
  for(let i=0;i<6;i++) {
    const v=i*2
    poly(c,rainbow[i],[0,v,-10,v-1.25,-18,v+1,-17,v+3,-10,v+1.1,0,v+2.3])
  }
  c.restore()
}
function prideTroop(c,type,a,pose) {
  const guard=type==='spear'
  if(guard) {
    line(c,dark,2.5,-4,-11,-7,-41)
    pride(c,-7,-40,12,12)
    oval(c,gold,-7,-41,1.5,1.5)
  } else {
    line(c,wood,5.5,-7,-11,-11,-23)
    line(c,ivory,2,-11,-20,-14,-27)
  }
  // The painted bear helm and paw shield identify the guard. Keep the
  // rainbow high on the standard to leave the player's enamel unobscured.
  footOrHorse(c,type,a,pose,'mooch')
  if(!guard) {
    pride(c,-8,-35,13,9)
    oval(c,oldGold,-8,-29,1.5,1.5,hide,.7)
  }
}
function chevalier(c,a,pose) {
  horse(c,a,pose,true)
  const strike=pose===3
  c.translate(-3,-14)
  mantle(c,a,pose)
  tunic(c,a,pose,true)
  poly(c,steel,[-7,-18,-2,-21,6,-17,3,-10,-5,-10],black,1.5)
  line(c,ivory,2,-6,-17,1,-18,4,-16)
  poly(c,'#748ba7',[-7,-22,-6,-29,1,-32,6,-28,8,-21,3,-17,-4,-18],black,1.6)
  poly(c,'#deeafa',[-6,-26,0,-31,4,-28,5,-25,-1,-25,-3,-21])
  poly(c,black,[-2,-25,8,-26,8,-24,0,-22])
  for(let x=2;x<7;x+=2)line(c,'#303e5c',1,x,-22,x,-20)
  line(c,gold,1.6,-6,-27,6,-28)
  // Silk plumes and a lance pennant in the French tricolour.
  line(c,black,7.6,-1,-30,-6,-35,-12,-34,-15,-30)
  for(const [i,f] of ['#194da3',ivory,'#ef3c3a'].entries()){
    line(c,f,2.2,-1,-30,-6,-33-i*2,-12,-32-i*2,-15,-28-i*2)
  }
  c.save();c.translate(8,-14); c.rotate(strike?1.5:.62)
  line(c,black,4,0,10,0,-24)
  line(c,'#e9b060',2,0,10,0,-24)
  poly(c,ivory,[0,-29,-2.3,-21,0,-19,2.3,-21],black,1.3)
  poly(c,'#194da3',[0,-19,-7,-19,-11,-15,-5,-15,0,-13],black,.7)
  line(c,ivory,1.8,-4,-18,-5,-15.5)
  line(c,'#fc4141',1.8,-7,-18,-8,-15.5)
  line(c,gold,2.4,-3,-3,3,-3)
  c.restore()
  hand(c,8,-14)
  // A Florida sunset and palm on the heater shield.
  poly(c,clothShade(c,-14,-17,1,-10,a[4],a[3],a[3],a[1]),[-15,-21,0,-21,-1,-10,-7,-4,-14,-10],hide,2.3)
  poly(c,null,[-15,-21,0,-21,-1,-10,-7,-4,-14,-10],oldGold,1.1)
  oval(c,'#ff9b2d',-7,-14,4.4,4)
  line(c,'#233e36',1.45,-8,-9,-7,-15,-11,-13)
  line(c,'#233e36',1.45,-4,-12,-7,-15,-10,-17)
  line(c,'#233e36',1.35,-7,-15,-4,-17)
}
function camel(c,a,pose) {
  const sand='#e2a65c', step=pose===1?3.3:pose===2?-3:0
  line(c,dark,2.8,-17,-19,-22,-14,-23,-7+step)
  for (let i=0;i<4;i++) {
    const x=i<2?-12:6, u=x+(i%2?1:-1)*(step+2)
    line(c,dark,4,x,-16,u-2,-8,u,-2,u+2,-1.5)
    line(c,i%2?sand:'#b07440',2.1,x,-16,u-2,-8,u,-2)
  }
  // Single hump, long sweeping neck, split upper lip and padded feet.
  c.beginPath();c.moveTo(-19,-16)
  c.bezierCurveTo(-20,-22,-18,-22,-17,-29)
  c.bezierCurveTo(-14,-37,-8,-33,-5,-25)
  c.bezierCurveTo(0,-20,5,-23,10,-20)
  c.bezierCurveTo(16,-18,10,-32,17,-36)
  c.lineTo(16,-39);c.lineTo(21,-36);c.lineTo(27,-32)
  c.quadraticCurveTo(31,-26,21,-29)
  c.bezierCurveTo(17,-26,23,-10,9,-12)
  c.bezierCurveTo(2,-8,-17,-8,-19,-16)
  paint(c,sand,dark,1.8)
  line(c,'#fdd58a',2.4,-17,-21,-15,-29,-12,-32,-10,-32)
  line(c,'#ffde96',2,14,-18,16,-31,18,-34)
  line(c,'#894f33',2,-13,-13,4,-13,13,-14)
  oval(c,black,21,-33,1.25,1.2)
  line(c,dark,1,24,-30,27,-29)
  line(c,'#733025',1.5,23,-34,22,-29,11,-25,4,-26)
  poly(c,clothShade(c,-12,-23,10,-14,a[4],a[3],a[2],a[3],a[1]),[-12,-23,8,-24,9,-14,2,-8,-11,-13],hide,1)
  line(c,gold,1.6,-11,-15,2,-10,8,-15)
  for(let i=0;i<3;i++)oval(c,'#ed5b49',-10+i*6,-12+i*2,1.6,1.6)
  c.translate(1,-15)
  mantle(c,a,pose)
  tunic(c,a,pose,true); face(c,'#69472d','#c78052')
  oval(c,a[2],0,-28,8,5.5,black,1.5)
  line(c,a[4],2.6,-7,-28,-1,-31,5,-30)
  line(c,ivory,2.6,-6,-25,7,-28)
  oval(c,gold,2,-27,2,2)
  c.save(); c.translate(7,-12); c.rotate(pose===3?1.6:.45)
  poly(c,ivory,[-2,-1,-1,-12,4,-18,3,-10,1,-1],black,1.4)
  line(c,gold,2,-4,-1,4,-1)
  c.restore()
  hand(c,7,-12);heater(c,a,-5,-12,.85)
}
function pianoBard(c,a,pose,evolved) {
  mantle(c,a,pose,-2,0)
  tunic(c,a,pose)
  poly(c,'#312747',[-6,-17,5,-17,2,-9,-6,-11],black)
  poly(c,ivory,[-3,-18,5,-18,2,-10])
  face(c,'#a34626')
  line(c,a[3],3,-6,-17,3,-17)
  poly(c,a[1],[-7,-26,-8,-35,6,-34,6,-26],black,1.5)
  line(c,a[3],4,-6,-30,5,-30)
  line(c,pale,1.4,-6,-28,6,-28)
  line(c,black,3.4,-9,-26,9,-26)
  if(evolved){
    for (const x of [0,6]){
      oval(c,'#c8f6ff',x,-22,2.65,2.65,black,1.6)
      line(c,'white',1,x-1,-22,x,-23)
    }
    line(c,black,1.2,-2,-22,-5,-23)
  }
  limb(c,a[2],-5,-16,-9,-13,-6,-11)
  limb(c,a[3],5,-16,10,-14,9,-13)
  c.save(); c.translate(1,-11); c.rotate(pose===3?-.42:-.2)
  poly(c,'#232336',[-14,-5,14,-5,14,5,-14,5],black,1.4)
  for(let i=0;i<10;i++) {
    rect(c,'#fffffa',-12.7+i*2.55,-3,2.27,6.4)
    if(i%7!==0&&i%7!==3)rect(c,black,-13.4+i*2.55,-3,1.3,3.6)
  }
  line(c,gold,1,-13,4,13,4)
  hand(c,-6,pose===2?-5:-3); hand(c,6,pose===3?-6:-3)
  c.restore()
  line(c,gold,1.7,-10,-21,-10,-28,-15,-26)
  oval(c,gold,-12,-21,2.5,1.7)
}
function chipRider(c,a,pose,evolved) {
  const step=pose===1?3:pose===2?-3:0
  // Grey donkey, long soft ears, short bristled mane and pale muzzle.
  line(c,black,2,-11,-17,-19,-14,-22,-6+step)
  oval(c,'#422e31',-22,-6+step,2.4,3.5)
  for(let i=0;i<4;i++) {
    const x=i<2?-10:8, u=x+(i%2?1:-1)*(2+step)
    line(c,black,4.3,x,-12,u,-1,u+1,-1)
    line(c,i%2?'#a39891':'#6a656a',2.2,x,-12,u,-3)
  }
  oval(c,'#99897f',-2,-14,14,7.5,black,1.6)
  poly(c,'#af9f94',[5,-9,3,-18,9,-26,16,-27,21,-20,17,-16,14,-18,10,-10],black,1.5)
  poly(c,'#4b4045',[5,-17,5,-24,7,-23,7,-28,11,-26],black)
  for(const [x,r] of [[12,-.27],[16,.26]]) {
    c.save(); c.translate(x,-25);c.rotate(r)
    oval(c,'#aa9e97',0,-5,2.8,6.4,black,1.35);oval(c,'#df9c87',0,-6,1.1,4)
    c.restore()
  }
  oval(c,ivory,19,-19,4.5,3.8,black,1)
  oval(c,black,21,-20,1,.8); oval(c,black,16,-24,1.3,1.3)
  line(c,'#653f33',1.4,20,-23,15,-19,1,-22)
  saddle(c,a)
  mantle(c,a,pose,-6,-9,.95)
  c.translate(pose===3?0:-4,evolved?-30:-27)
  if(evolved) {
    poly(c,a[3],[-5,-2,-20,-10,-16,0,-19,0,-10,6,0,2],hide,1)
    line(c,a[4],1.45,-17,-6,-10,0)
    poly(c,gold,[-5,-8,-6,-16,-2,-13,0,-18,2,-13,7,-16,5,-8],dark,1.35)
    c.scale(1.25,1.25)
  }
  for(const s of [-1,1])oval(c,a[2],s*4,8,3.3,2.7,black,1.3)
  poly(c,'#ffb125',[-9,5,-1,-9,2,-9,10,5,8,7,-7,7],dark,1.8)
  poly(c,'#ffe16c',[-8,4,0,-8,3,-5,7,4])
  for(const x of [-2.5,4]) {
    oval(c,black,x,.2,1.4,1.8)
    oval(c,ivory,x-.25,-.4,.55,.65)
  }
  line(c,'#8a351e',1.3,-.7,3,1,4,2.7,3)
  for(const [x,y] of [[-5,3],[6,3],[2,-5],[-2,-4]])oval(c,'#cb741e',x,y,.65,.65)
  line(c,black,5,-8,6,-14,2)
  line(c,a[2],3,-8,6,-14,2)
  line(c,a[3],2,-8,6,7,6)
  if(evolved)star(c,8,-9,3.8,ivory)
}
function cardWizard(c,a,pose) {
  mantle(c,a,pose,-1,0,.95)
  tunic(c,a,pose)
  poly(c,a[3],[-5,-17,4,-17,8,-5,1,-7,-9,-4],black,1.45)
  line(c,gold,1.5,-8,-6,-1,-8,6,-6)
  face(c,'#c5d6eb')
  poly(c,ivory,[-6,-23,-2,-20,5,-20,4,-13,1,-15,-3,-10,-4,-16,-7,-16],black,1.1)
  line(c,'#b4c9dc',1.3,-4,-19,-2,-14)
  poly(c,a[1],[-11,-24,-7,-28,-2,-38,-8,-39,0,-41,6,-37,6,-30,10,-26,7,-24],black,1.6)
  poly(c,a[3],[-6,-29,0,-38,4,-37,3,-29])
  line(c,gold,1.8,-6,-28,5,-29)
  star(c,1,-34,2.7)
  c.save(); c.translate(10,-13); c.rotate(pose===3?1.04:.13)
  line(c,dark,4,0,12,0,-14)
  line(c,'#be7940',1.7,-.6,11,-.6,-15)
  poly(c,'#6749ac',[0,-23,-4,-17,0,-11,4,-17],black,1.6)
  poly(c,'#c1f7ff',[0,-22,-3,-17,0,-14,1,-18])
  line(c,gold,1.8,-4,-15,0,-12,4,-15)
  c.restore()
  hand(c,10,-13)
  limb(c,a[2],-4,-15,-7,-12,-11,-14)
  hand(c,-11,-14)
}
function floatingCards(c,t) {
  for(let i=0;i<3;i++) {
    const a=i*tau/3+t*2.3
    c.save(); c.translate(-13+cos(a)*4,-23+sin(a)*4); c.rotate(cos(a)*.52)
    poly(c,ivory,[-2.6,-3.7,2.6,-3.7,2.6,3.7,-2.6,3.7],black,.95)
    poly(c,i%2?black:'#db3857',[0,-2,1.5,0,0,2,-1.5,0])
    c.restore()
  }
}
function climber(c,a,pose) {
  mantle(c,a,pose,-4,0)
  tunic(c,a,pose)
  face(c)
  oval(c,clothShade(c,-5,-33,3,-24,a[4],a[3],a[2],a[1]),.5,-28,7.3,5.5,hide,1)
  line(c,giltLight,1.35,-5,-30,-1,-32,2,-32)
  line(c,black,2.7,-6,-26,8,-26)
  oval(c,'#fffac9',6,-28,2.45,2.5,black,1.2)
  line(c,ivory,1.9,-5,-17,4,-10)
  line(c,a[3],2.2,1,-18,-3,-12)
  c.save(); c.translate(9,-13); c.rotate(pose===3?1.56:.2)
  line(c,black,4,0,9,0,-17)
  line(c,'#ae7640',2.2,0,8,0,-16)
  poly(c,steel,[-5,-18,-1,-20,6,-18,9,-12,4,-15,0,-16,-5,-14],black,1.5)
  line(c,ivory,1.2,-3,-18,1,-19,6,-17)
  c.restore(); hand(c,9,-13)
  for(let i=0;i<3;i++) {
    oval(c,null,-9+i*1.8,-13-i*.8,4.8,7.5,dark,3.4)
    oval(c,null,-9+i*1.8,-13-i*.8,4.8,7.5,gold,1.8)
  }
  line(c,black,2,-13,-15,-10,-11)
  hand(c,-5,-10)
}
function frostRider(c,a,pose) {
  const s=pose===1?3.5:pose===2?-3:0
  // Snow drake with icy spines, crystal horns and a white ruff.
  poly(c,steel,[-9,-11,-22,-9+s,-29,-16+s,-28,-23+s,-20,-17,-16,-19,-10,-18],black,1.6)
  poly(c,ivory,[-27,-21+s,-19,-14,-24,-13+s])
  for(let i=0;i<4;i++) {
    const x=i<2?-11:9, u=x+(i%2?1:-1)*(s+3)
    line(c,black,5.3,x,-14,u-2,-7,u,-2,u+2,-2)
    line(c,i%2?ivory:'#8292ab',3,x,-14,u-2,-7,u,-2)
  }
  oval(c,'#8896b7',-1,-15,16,8,black,1.6)
  poly(c,ivory,[3,-21,6,-28,8,-26,12,-33,19,-28,23,-27,23,-24,28,-21,26,-17,20,-17,15,-13,14,-16,11,-10,5,-16],black,1.6)
  poly(c,'#677b99',[9,-22,14,-28,21,-25,23,-22,19,-21,15,-17])
  line(c,'#02dffe',1.9,17,-24,21,-23)
  for(let i=0;i<2;i++) {
    const x=11+i*7
    poly(c,'#64daff',[x,-27,x-4,-38,x+4,-30,x+2,-26],black,1.2)
    line(c,ivory,1,x-2,-34,x+1,-29)
  }
  oval(c,black,26,-21,1.6,1.6)
  saddle(c,a)
  c.translate(-4,-14)
  mantle(c,a,pose)
  tunic(c,a,pose,true)
  face(c)
  poly(c,a[2],[-7,-17,-9,-26,-10,-33,-5,-30,-1,-33,6,-31,8,-26,1,-26,-3,-23,-2,-18],black,1.4)
  line(c,a[4],2,-5,-26,0,-29,5,-28)
  line(c,ivory,3.4,-6,-18,-1,-15,5,-17)
  c.save(); c.translate(7,-13); c.rotate(pose===3?1.48:.45)
  poly(c,'#62dffd',[-2,-1,-2,-14,1,-19,3,-13,2,-1],black,1.4)
  line(c,ivory,1.25,-.5,-4,.5,-16)
  line(c,gold,2,-4,-1,4,-1)
  c.restore()
  hand(c,7,-13);heater(c,a,-7,-12,.8)
}

// Black and gold identify the clan. Each miniature also carries the actual
// player colour on a mantle, saddle blanket or standard for mirror matches.
const saffron='#ffca18', iron='#30313e', slate='#525769', silver='#bac3ce'
function highlands(c,type,a,pose) {
  if(type==='siege') return cragTitan(c,a,pose)
  if(type==='scout') return terrier(c,a,pose,false,false)
  if(type==='rider'){
    // One cavalry footprint, three little sets of teeth. Offset the strides
    // of the two dogs behind Tony so that they bound as a pack.
    for(const [x,y,s,phase] of [[-8,-15,.71,pose===1?2:pose===2?1:pose],[-15,4,.69,pose],[10,1,.91,pose]]) {
      c.save()
      c.translate(x,y); c.scale(s,s)
      if(s<.8) oval(c,shade,0,.25,16,4)
      terrier(c,a,phase,true,s>.8)
      c.restore()
    }
    return
  }
  if(type==='worker')return architect(c,a,pose)
  if(type==='spear')return halberdier(c,a,pose)
  ranger(c,a,pose)
}

function terrier(c,a,pose,feral,lead) {
  const tan='#d99142', honey='#f4c277', fur='#352b28', step=pose===1?1:pose===2?-1:0
  const bite=pose===3
  // Feathered tail and four running paws.
  c.save(); c.translate(-12,-13); c.rotate(step*.32)
  poly(c,iron,[0,5,-7,1,-10,-7,-7,-5,-6,-11,-1,-7,-2,-2,3,0],black,1.4)
  line(c,tan,1.9,-8,-5,-6,-9,-3,-7)
  c.restore()
  for(const side of [-1,1]) for(const dir of [-1,1]) {
    const x=dir*7-3+side*1.8, y=side===1?-1.8:-3.1
    const stride=x+side*3.1*step*dir
    line(c,black,4.8,x,-10,stride,y,stride+2,y)
    line(c,side===1?tan:'#99502a',2.9,x,-10,stride,y,stride+2,y)
    if(side===1) oval(c,honey,stride+1,y,1.8,1.15)
  }
  oval(c,iron,-4,-12,12.5,6.7,black,1.7)
  poly(c,tan,[1,-16,10,-17,8,-8,6,-10,5,-6,1,-9])
  // Team cape, striped scarf, and a round brass tag.
  poly(c,clothShade(c,-14,-18,-9,-6,a[4],a[3],a[3],a[1]),[-18,-14,-10,-20,3,-18,2,-11,-7,-6,-10,-8,-19,-8],hide,1.05)
  line(c,a[4],1.05,-17,-14,-11,-18,-4,-18)
  line(c,oldGold,.85,-18,-9,-10,-9,-7,-7,0,-11)
  poly(c,saffron,[3,-16,-7,-19,-13,-21+step*2,-10,-17,-14,-16+step*2,-6,-16,1,-14],hide,.9)
  line(c,iron,2.5,-7,-18,-8,-16)
  line(c,black,5,-1,-17,3,-14,10,-13)
  line(c,saffron,2.5,0,-17,3,-15,10,-14)
  oval(c,saffron,6,-11.5,2.2,2.2,black,1)
  c.save(); c.translate(bite?10:7,bite?-19:-21+step*.5)
  if(bite)c.rotate(.14)
  // V ears, tousled black forelock and the gold whiskers of a Yorkshire terrier.
  poly(c,iron,[-7,-2,-10,-13,-6,-12,-1,-7,3,-7,8,-14,9,-7,8,-2],black,1.6)
  poly(c,'#bd7036',[-8,-11,-4,-7,-7,-4])
  poly(c,'#bd7036',[5,-6,7.5,-11,7.5,-5])
  poly(c,tan,[-8,-6,-4,-8,4,-8,8,-5,9,-1,12,3,10,3,10,6,3,5,-1,8,-4,6,-9,6,-8,3,-11,3,-8,0],fur,1.5)
  poly(c,iron,[-8,-6,-9,-8,-4,-7,-5,-10,-1,-8,2,-10,3,-8,6,-8,5,-5,3,-2,1,-5,-2,-3,-6,-4,-7,1,-9,2],black,1.1)
  line(c,slate,1.5,-7,-5,-4,-6,-1,-6)
  if(lead) {
    poly(c,saffron,[-5,-7,-8,-13,-3,-11,-1,-15,1,-11,5,-14,4,-8],black,1.25)
    line(c,pale,1,-4,-9,3,-9)
  }
  for(const x of [-1,6]){
    oval(c,black,x,-1.7,2.1,2.25)
    oval(c,ivory,x-.55,-2.45,.8,.85)
  }
  if(feral) {
    line(c,black,1.7,-4,-5,1,-3,3,-3,8,-5)
    poly(c,black,[2,3,10,2,9,bite?9:6,3,6])
    poly(c,ivory,[3,3,6,3,5,6])
    poly(c,ivory,[7,3,10,3,8.6,6])
  } else {
    oval(c,black,5,4,3,2.8)
    oval(c,'#ff7280',5.5,5.7,1.7,2.35)
  }
  poly(c,honey,[-5,0,-1,1,3,0,8,0,11,3,6,3,3,5,1,3,-4,5,-3,3,-7,3])
  oval(c,black,6,.6,2.8,1.95)
  oval(c,'#aaabb6',5.3,.1,1,.45)
  c.restore()
}
function architect(c,a,pose) {
  const tap=pose===3
  mantle(c,a,pose,-3,0)
  // Surveyor's roll on the back, and a hinged laptop facing the engineer.
  line(c,dark,7,-8,-10,-12,-26)
  line(c,'#3783ae',5,-8,-10,-12,-26)
  line(c,'#c3f3ff',1.3,-9,-11,-13,-25)
  oval(c,'#dbf6ff',-12,-26,3.2,1.9,black,1)
  oval(c,'#306997',-12,-26,1.3,.7)
  tunic(c,a,pose)
  face(c,iron)
  poly(c,clothShade(c,-5,-34,3,-25,a[4],a[3],a[1]),[-7,-25,-7,-29,-4,-33,1,-34,6,-32,7,-27,9,-25],iron,1.1)
  line(c,saffron,2,-6,-26,8,-26)
  line(c,saffron,1.8,-2,-32,-1,-29)
  for(const x of [1,6]) {
    oval(c,'#80e0fc',x,-22.4,2.35,2.1,black,1.4)
    line(c,ivory,1,x-.9,-22,x,-23)
  }
  // A glowing keyboard tilted up just enough to show the keys.
  c.save(); c.translate(0,tap?1:0)
  poly(c,iron,[-4,-10,3,-15,16,-14,10,-8,-4,-8],black,1.3)
  for(let i=0;i<4;i++)line(c,['#ed83ed','#8ea7ff',mint,saffron][i],1.3,0+i*2.1,-10,3+i*2.1,-13)
  limb(c,a[3],-5,-16,-5,-13,0,-12)
  hand(c,tap?3:0,tap?-12:-13)
  poly(c,iron,[7,-10,9,-21,19,-23,17,-12],black,1.6)
  poly(c,slate,[9,-13,10,-20,18,-22])
  line(c,saffron,1.6,11.5,-17,13,-15,16.5,-19)
  line(c,silver,1.3,-3,-8,9,-8,17,-11)
  c.restore()
}
function halberdier(c,a,pose) {
  const strike=pose===3
  mantle(c,a,pose)
  tunic(c,a,pose)
  poly(c,iron,[-7,-23,-7,-29,0,-35,7,-31,8,-22,4,-17,-4,-19],black,1.7)
  poly(c,slate,[-6,-25,-6,-29,0,-34,2,-28,-2,-26])
  line(c,saffron,2.5,-6,-25,2,-27,7,-25)
  line(c,saffron,2.2,2,-26,3,-19)
  line(c,ivory,1.4,-4,-24,0,-24)
  line(c,ivory,1.4,5,-24,7,-24)
  poly(c,a[3],[0,-34,-5,-38,-13,-37,-16,-30,-10,-33,-6,-32],black,1.5)
  line(c,a[4],1.55,-12,-36,-6,-37,-2,-35)
  c.save(); c.translate(10,-14); c.rotate(strike?1.36:.2)
  line(c,black,3.9,0,-21,0,13)
  line(c,'#ac7644',1.8,0,-22,0,13)
  poly(c,silver,[0,-30,3,-22,6,-24,5,-20,8,-15,2,-18,-3,-17,-5,-14,-5,-22,-2,-21],black,1.45)
  line(c,ivory,1.3,0,-28,-1,-23)
  line(c,saffron,2.5,-1,-16,1,-16)
  c.restore()
  hand(c,10,-14)
  poly(c,clothShade(c,-13,-18,1,-11,a[4],a[3],a[3],a[1]),[-14,-18,-6,-21,0,-18,-2,-7,-7,-4,-13,-8],iron,1.4)
  line(c,oldGold,.8,-13,-17,-6,-20,-1,-17)
  line(c,saffron,2.1,-11,-11,-7,-15,-3,-11)
  line(c,saffron,1.6,-9,-9,-7,-11,-5,-9)
}
function ranger(c,a,pose) {
  const firing=pose===3
  mantle(c,a,pose,-1,0)
  tunic(c,a,pose)
  face(c,iron,'#d08c58')
  poly(c,iron,[-7,-16,-9,-22,-7,-28,-12,-32,-5,-31,1,-35,8,-29,10,-25,3,-26,-2,-22,-3,-17],black,1.5)
  poly(c,slate,[-7,-23,-6,-29,0,-33,4,-30,-4,-26])
  line(c,saffron,1.8,-4,-22,2,-28,8,-26)
  line(c,saffron,3,-6,-18,0,-16,6,-18)
  poly(c,saffron,[-6,-18,-15,-21,-12,-18,-16,-17,-6,-15],black,1)
  c.save();c.translate(firing?1:0,-14);c.rotate(firing?.03:-.27)
  line(c,black,4,-5,0,15,0)
  line(c,'#b0743e',1.8,-5,0,15,0)
  line(c,black,3.6,8,-9,13,-5,14,0,13,5,8,9)
  line(c,saffron,1.7,8,-9,13,-5,14,0,13,5,8,9)
  line(c,ivory,1,8,-9,firing?8:0,0,8,9)
  if(!firing)poly(c,silver,[13,-2.6,20,0,13,2.6],black,1)
  hand(c,7,2)
  c.restore()
  limb(c,a[3],-5,-15,-5,-12,0,-13); hand(c,0,-13)
}

// The Titan is a living stone fortress. Its four pillars take alternate
// strides and the central basalt vent opens for the launch pose.
function cragTitan(c,a,pose) {
  const stride=pose===1?3.8:pose===2?-3.8:0, fire=pose===3
  const coal='#242331', basalt='#424354', rock='#646778', seam='#fb772a'
  oval(c,shade2,0,0,37,9)
  function crystal(x,y,r,tilt,h) {
    c.save(); c.translate(x,y); c.rotate(tilt)
    poly(c,seam,[-r,0,-r,-h*.58,0,-h,r,-h*.6,r,0,0,3],coal,2)
    poly(c,'#ffcd2d',[-r+.5,0,-r+.7,-h*.56,0,-h+1,1,-2])
    line(c,'#fff7aa',1.8,-r+2,-h*.47,0,-h+4)
    c.restore()
  }
  function leg(x,y,d,near) {
    c.save(); c.translate(x,y)
    const f=d*stride
    poly(c,near?basalt:coal,[-6,-25,6,-25,f+7,-6,f+10,0,f-6,0,f-6,-5,-7,-16],black,2.2)
    if(near) {
      poly(c,rock,[-7,-18,-1,-22,f-1,-8,f-6,-7])
      poly(c,iron,[f-7,-11,f+6,-12,f+6,-6,f-6,-5],black,1.6)
      line(c,saffron,2.2,f-5,-8,f+5,-9)
      for(let i=0;i<3;i++) {
        const u=f-4+i*4
        poly(c,i===2?steel:silver,[u,-1,u+1,-5,u+4,-1],black,.9)
      }
    }
    c.restore()
  }
  leg(-12,-5,-1,false); leg(20,-5,1,false)
  poly(c,basalt,[-38,-23,-32,-30,-28,-29,-30,-38,-21,-31,-13,-14,-29,-19,-36,-15],black,2)
  line(c,rock,2.6,-36,-22,-31,-25,-24,-23)
  // Tall clan colours over the flank, separate from the magma crystals.
  line(c,black,3,-18,-31,-23,-64)
  line(c,gold,1.2,-19,-32,-24,-63)
  oval(c,gold,-23,-64,2.7,2.7,black,1)
  poly(c,a[2],[-23,-61,-34,-62,-46,-59,-40,-53,-44,-46,-33,-49,-21,-47],black,2)
  poly(c,a[3],[-24,-60,-34,-61,-42,-59,-38,-54,-41,-48,-33,-50,-22,-48])
  line(c,a[4],1.65,-24,-60,-33,-61,-43,-59)
  star(c,-32,-55,4)
  crystal(-20,-39,5,-.42,13)
  crystal(-9,-42,5.5,-.2,17)
  crystal(9,-40,6,.45,17)
  crystal(17,-34,5,.58,12)
  poly(c,coal,[-31,-29,-25,-41,-13,-44,-8,-50,8,-50,16,-42,22,-37,25,-23,14,-12,-13,-12,-27,-17],black,2.4)
  // A split volcanic crater on its back.
  const lift=fire?5:0
  oval(c,'#fa4b1f',0,-47-lift,11,5,coal,2)
  oval(c,saffron,0,-48-lift,8,3.3)
  oval(c,'#fff8c2',0,-48-lift,5.6,1.6)
  poly(c,basalt,[-27,-30,-18,-44,-8,-41,-9,-45-lift,6,-44-lift,12,-39,17,-33,3,-14,-15,-14],black,1.5)
  poly(c,rock,[-27,-30,-18,-44,-8,-41,-14,-32])
  line(c,seam,3,-6,-43,-2,-39,-5,-33,2,-30,3,-23)
  line(c,saffron,1.5,-6,-43,-2,-39,-5,-33,2,-30,3,-23)
  line(c,gold,1.8,3,-42,2,-37,6,-35)
  line(c,silver,1.6,-23,-36,-18,-43,-11,-41)
  leg(-22,2,1,true);leg(9,3,-1,true)
  // Interlocking armoured plates and a team-coloured caparison.
  poly(c,a[2],[-20,-34,-6,-31,1,-34,1,-18,-11,-11,-22,-17],black,2.3)
  poly(c,a[3],[-19,-33,-5,-30,0,-32,-1,-20,-11,-14,-20,-18])
  line(c,gold,2,-20,-19,-11,-14,0,-20)
  poly(c,coal,[-17,-23,-11,-29,-5,-23,-11,-18],black,1)
  star(c,-11,-23,4.5,saffron)
  for(const x of [-24,9]) {
    c.save(); c.translate(x,x<0?-25:-29)
    poly(c,iron,[-9,-5,-3,-12,7,-10,11,-4,6,7,-4,9,-10,5],black,2.2)
    poly(c,rock,[-8,-5,-3,-10,6,-9,8,-5,-4,1,-8,3])
    line(c,steel,1.45,-7,-5,-2,-10,4,-9)
    line(c,gold,1.7,-8,4,-2,6,5,4)
    poly(c,seam,[-2,-5,2,-1,-2,4,-6,-1],coal,1.3)
    star(c,-2,-1,3,pale)
    c.restore()
  }
  // Horned, blunt granite head with a hanging jaw and paired upward tusks.
  c.save(); c.translate(23,fire?-28:-24); c.rotate(fire?-.25:0)
  poly(c,'#dbc89c',[8,-5,19,-5,23,-14,23,-2,18,4,8,6],black,1.8)
  poly(c,basalt,[-10,-10,0,-17,12,-12,15,-4,19,0,17,8,8,13,-4,10,-11,3],black,2.3)
  poly(c,coal,[0,-1,10,-5,18,0,18,8,10,9,1,6],black,1.4)
  line(c,seam,2.4,8,8,17,6)
  poly(c,rock,[-11,-10,-4,-19,5,-19,15,-10,12,-6,1,-4,-8,-6],black,2)
  poly(c,silver,[-9,-11,-4,-17,3,-17,1,-14,-7,-11])
  line(c,saffron,1.7,-7,-8,2,-6,12,-10)
  poly(c,'#fff7a4',[-1,-4,10,-6,7,-2,3,-1],coal,1.6)
  poly(c,coal,[1,-20,-5,-28,5,-24,8,-15,7,-10,2,-9],black,1.8)
  line(c,gold,1.7,-2,-25,3,-21,5,-13)
  poly(c,ivory,[-5,1,0,7,9,11,19,10,24,3,24,-1,20,2,18,5,11,6,1,0,-5,-3],black,1.8)
  line(c,'#c4a876',1.6,-2,2,6,7,14,9)
  oval(c,black,15,1,1.4,1.8)
  c.restore()
}
function embers(c,t,pose) {
  c.save()
  c.translate(0,pose===3?-54:-49)
  const glow=c.createRadialGradient(0,0,0,0,0,13+sin(t*6)*1.7)
  glow.addColorStop(0,'#fff799aa')
  glow.addColorStop(1,'#ff841400')
  rect(c,glow,-15,-15,30,30)
  for(let i=0;i<5;i++){
    const k=(i/5+t*.91)%1
    const x=sin(i*5+t*2)*7+k*4
    oval(c,i%2?saffron:'#ff9b2a',x,-k*16,1.3-k,1.9-k)
  }
  c.restore()
}

// Hand-lettered paths keep the label sharp in the HUD and on tiny replicas.
function relicLabel(c) {
  // Hand-letter the item name in two lines of plain block capitals.
  c.save(); c.translate(-7,-23)
  const stroke=(...xy)=>line(c,'#f7fcff',1.2,...xy)
  stroke(0,6,0,0,2.7,0,3.6,.9,3.6,2.1,2.6,3,0,3)
  stroke(2.6,3,3.8,4,3.8,5,2.8,6,0,6)
  stroke(5.6,0,5.6,5,6.6,6,8.3,6,9.2,5,9.2,0)
  stroke(11,6,11,0,13,0,14.5,1.5,14.5,4.5,13,6,11,6)
  c.translate(-2,8)
  stroke(0,0,0,5,2.2,5)
  stroke(3.7,0,3.7,5)
  stroke(8.6,0,6.4,0,5.6,1,5.6,4,6.4,5,8.6,5,8.6,2.7,7.6,2.7)
  stroke(10.6,0,10.6,5)
  stroke(13.5,0,13.5,5)
  stroke(10.6,2.4,13.5,2.4)
  stroke(15,0,18,0)
  stroke(16.5,0,16.5,5)
  c.restore()
}
function sacredCan(c,x,y,s) {
  c.save(); c.translate(x,y); c.scale(s,s)
  const coat=c.createLinearGradient(-11,0,11,0)
  for(const [stop,tint] of [[0,'#2178bf'],[.15,'#69cdff'],[.26,'#cef8ff'],[.42,'#7cd9ff'],[.75,'#359ce0'],[1,'#075196']])coat.addColorStop(stop,tint)
  poly(c,coat,[-9,-35,-11,-31,-11,-5,-9,-1,-5,0,6,0,9,-1,11,-5,11,-31,9,-35],'#203866',1.6)
  poly(c,'#154693',[-11,-25,-4,-24,11,-27,11,-10,6,-7,-3,-6,-11,-7])
  poly(c,'#133577',[-11,-17,-1,-18,11,-23,11,-10,6,-7,-3,-6,-11,-7])
  // A pair of frosted peaks on a cobalt band.
  poly(c,ivory,[-10,-24,-5,-30,-2,-28,2,-32,9,-26,2,-29,0,-26,-3,-26,-5,-28])
  line(c,'#e8fbff',1,-10,-24,0,-24,10,-26)
  line(c,'#ecfbff',1.2,-10,-7,-3,-6,4,-7,10,-9)
  relicLabel(c)
  line(c,'#adc0d4',2,-10,-4,-7,-2,6,-2,10,-4)
  line(c,'#f5faff',1.2,-9,-3,-4,-2,4,-2)
  oval(c,'#b7ccdc',0,-35,10,2.6,'#1d3f5a',1.2)
  oval(c,null,0,-35,9.7,2.15,'#f8ffff',1.1)
  oval(c,'#435677',3.6,-35.2,2.9,1.1)
  oval(c,'#a7c4d9',-.4,-35.15,3.1,1,'#f8ffff',.85)
  c.restore()
}
function relic(c) {
  const radiance=c.createRadialGradient(0,-23,7,0,-23,32)
  radiance.addColorStop(0,'#fffdd8')
  radiance.addColorStop(.44,'#ffdf59d9')
  radiance.addColorStop(1,'#ffa00000')
  rect(c,radiance,-32,-55,64,64)
  c.save(); c.translate(0,-22)
  for(let i=0;i<14;i++){
    c.rotate(tau/14)
    poly(c,i%2?'#ffed86c9':'#fffbd592',[-2.3,-10,0,i%2?-28:-23,2.3,-10])
  }
  c.restore()
  sacredCan(c,0,-3,1)
  oval(c,null,0,-46,12.5,3.15,'#d98209',4.2)
  oval(c,null,0,-46,12.5,3.15,'#ffe458',3.15)
  oval(c,null,0,-46.7,12.3,2.85,'#fffddc',1.4)
  star(c,-10,-48,3.1,'#fff')
  star(c,10,-30,3,'#fff')
}
function monk(c,a,pose,carrying) {
  const d=pose===1?2:pose===2?-2:0
  for(const s of [-1,1]) {
    const x=(3.2+d)*s
    oval(c,'#89482b',x,-2,3.75,2.1,black,1.25)
    line(c,'#e4af80',1.4,x,-2.4,x+2,-2.4)
  }
  // Sandals, homespun habit, knotted cord and a small coloured shoulder sash.
  poly(c,clothShade(c,-9,-11,9,-10,'#744634','#a46743','#60311f','#79513c','#352420'),
    [-6,-19,4,-20,7,-14,9,-4,3,-3,-2,-4,-9,-3,-6,-13],hide,.95)
  poly(c,'#ac6239',[-5,-13,-2,-9,-5,-4,-8,-5])
  poly(c,'#5c3329',[4,-13,8,-5,4,-4,2,-9])
  poly(c,a[3],[5,-19,-6,-9,-8,-9,-7,-15,2,-21],black,1.2)
  line(c,a[4],1.4,-6,-13,2,-19)
  line(c,'#ebd498',1.6,-6,-10,2,-9,7,-10)
  line(c,pale,1.25,3,-10,1,-5)
  poly(c,a[3],[-5,-9,-.5,-8,-3,-3,-5,-5,-8,-4],dark,.8)
  // Smooth round-ended crook, held vertically even on the move.
  c.save(); c.translate(12+d*.45,-15+d*.32)
  const crook=(ink,w)=>{
    c.beginPath(); c.moveTo(0,14); c.lineTo(0,-13)
    c.bezierCurveTo(0,-18,6,-18,5,-13)
    paint(c,null,ink,w)
  }
  crook(dark,3.9);crook('#c68a54',1.8)
  line(c,gold,2,-1,-11,1,-11)
  c.restore()
  limb(c,'#84482f',4,-16,7,-12,10,-14)
  hand(c,11+d*.45,-14)
  // Hood and a long white beard.
  poly(c,clothShade(c,-9,-29,7,-23,a[4],a[3],a[3],a[1]),
    [-10,-17,-9,-27,-11,-33,-3,-35,4,-34,8,-29,9,-22,6,-17,-3,-15],hide,1.1)
  poly(c,a[2],[-9,-31,-3,-34,3,-33,-2,-29,-7,-22])
  oval(c,'#4c2c29',2,-24,6.85,7.5)
  oval(c,'#e7a168',2.9,-23,5.15,5.4)
  line(c,'#dfba88',1.3,-3,-23,-1,-28,4,-29,7,-26)
  poly(c,ivory,[-1,-23,1,-21,5,-22,8,-21,7,-16,6,-17,3,-13,0,-17,-2,-17],dark,.9)
  line(c,'#bdbaba',1.2,0,-20,3,-16)
  for(const x of [1.8,6.3]) oval(c,black,x,-24,1,1.1)
  oval(c,skin,4.4,-21.9,1.6,1.3)
  line(c,a[3],3.5,-7,-26,-5,-31,0,-33,4,-32)
  line(c,a[4],1,-7,-26,-5,-31,0,-33,4,-32)
  line(c,oldGold,1.1,-4,-23,-2,-29,2,-31,6,-28)
  if(carrying){
    const light=c.createRadialGradient(-9,-17,3,-9,-17,12)
    light.addColorStop(0,'#fff28bc9')
    light.addColorStop(1,'#ffd84b00')
    rect(c,light,-21,-29,24,24)
    sacredCan(c,-9,-10,.405)
    oval(c,null,-9,-27.5,5.2,1.55,saffron,1.7)
    star(c,-13,-26,2)
    limb(c,'#985132',-6,-12,-3,-9,-7,-10)
    hand(c,-7,-11)
  } else {
    limb(c,'#99583a',-6,-17,-6,-12,-3,-12)
    hand(c,-2,-12)
  }
  line(c,a[3],2.8,-5,-19,-1,-14,2,-12)
  line(c,a[4],1,-5,-18,-2,-14)
}
