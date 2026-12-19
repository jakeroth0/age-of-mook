// Age of Mook · painted miniatures. All coordinates are relative to the object's
// feet in a 66×34 isometric tile. Only the small animated parts are redrawn.
import { drawClanEffect } from './clanfx.js'
const sizes = {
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
export function spriteSize(e) { return skinFor(e) || sizes[e.type] || sizes.worker }

const black = '#211d27', wood = '#724328', pale = '#fff2c3', dark = '#422c27', gold = '#ffc953'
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
    palettes.set(color,[mix(.77),mix(.48),mix(.22),color,mix(.42,255,254,228),mix(.74,255,254,228)])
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
  ['#143b31','#17513c','#266c45','#41824b','#78a24a','#baca61'],
  ['#123833','#135248','#1d6850','#368359','#69a85c','#a7cc6f'],
  ['#17372f','#174e3b','#206442','#387747','#639752','#a1b85f']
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
  oak:    ['#153c2a','#215531','#326934','#478239','#649d3e','#8bb749','#bdd063','#e4e890'],
  elm:    ['#123a31','#195038','#246a40','#398543','#58a149','#83b95a','#b1d76a','#d9ed99'],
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

// Architecture. A cut stone drum with a ring of raised merlons can support a
// roof, a watch deck, or a gatehouse. The light is always from the upper left.
function flag(c,a,x,y,r,t) {
  const wave = sin(t*4+x)*.12
  c.save(); c.translate(x,y); c.scale(r,r)
  line(c,dark,1.8,0,0,0,-25)
  line(c,gold,.8,-.5,-4,-.5,-25)
  oval(c,gold,0,-25,1.8,1.8,dark,.6)
  poly(c,a[3],[1,-23,9,-24,17,-21+wave*9,27,-22+wave*17,21,-16+wave*15,26,-10+wave*17,16,-10+wave*8,9,-13,1,-12],a[0],1)
  poly(c,a[1],[9,-24,17,-21+wave*9,16,-10+wave*8,9,-13])
  line(c,a[4],1,1,-22,8,-23,16,-20+wave*9,25,-21+wave*17)
  poly(c,pale,[4,-18,7,-21,9,-18,7,-15])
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
function gate(c,a,y,r) {
  c.save(); c.translate(0,y); c.scale(r,r)
  poly(c,'#977850',[-11,-2,11,-2,17,7,13,8,-14,8,-17,7],dark,1)
  for (let i=0;i<5;i++) line(c,'#d9ac71',1,-11-i,1.4*i,11+i,1.4*i)
  portal(c,0,0,11.5,23,black,'#645140',4)
  portal(c,0,0,11.5,23,black,'#e3cf9e',2.6)
  portal(c,0,0,9,16,'#663720')
  for(let i=-8;i<=8;i+=3) line(c,'#a86936',1.4,i,-1,i,-15+Math.abs(i)*.5)
  line(c,'#2b2425',1.5,0,0,0,-17)
  line(c,black,2.3,-9,-4,9,-4)
  line(c,black,2.3,-9,-10,9,-10)
  for(let i=-6;i<=6;i+=3) line(c,'#746653',1.5,i,-14,i,-20+Math.abs(i)*.45)
  rect(c,gold,-3,-8,6,2)
  badge(c,a,0,-26,.48)
  c.restore()
}
function drum(c,a,x,y,r,h,roof,door=false) {
  c.save(); c.translate(x,y)
  const next=rng(Math.abs(x)*237+h*77)
  const rim=(w,v)=>[-w,v-w*.13,-w*.46,v+w*.28,w*.46,v+w*.28,w,v-w*.13]
  const back=(w,v)=>[w,v-w*.13,w*.46,v-w*.48,-w*.46,v-w*.48,-w,v-w*.13]
  oval(c,shade,3,0,r*1.2,r*.41)
  poly(c,'#706257',[...rim(r+2,1),...back(r+2,1)],dark,1.35)
  const sections = rim(r,0)
  for(let i=0;i<6;i+=2) {
    const x0 = sections[i], x1=sections[i+2], y0=sections[i+1], y1=sections[i+3]
    c.save(); c.transform(1,(y1-y0)/(x1-x0),0,1,x0,y0)
    const w=x1-x0
    rect(c,['#e4d1a4','#b9a786','#83746d'][i/2],0,-h,w+.5,h)
    for(let j=0;j<h/5;j++) {
      for(let u=(j%2? -4:0);u<w;u+=9) {
        const left=Math.max(0,u), right=Math.min(u+9,w)
        rect(c,next()<.48?'rgba(250,248,226,.16)':'rgba(59,42,30,.15)',left+.45,-j*5-4.6,right-left-.7,3.7)
      }
    }
    rect(c,'#57423860',0,-h,w,8)
    rect(c,'#523d3080',0,-5,w,5)
    rect(c,'#f4eac291',0,-6,w,1.6)
    if(h>35 || !door) {
      if(w>=21) { windowSlit(c,w*.27,-h+19); windowSlit(c,w*.73,-h+19) }
      else if (w>=8) windowSlit(c,w*.52,-h+19)
      if(h>=44) {
        rect(c,'#5f473f',0,-h+24,w,4)
        rect(c,'#f5d297',0,-h+23,w,2)
        if(i!==2 || !door) windowSlit(c,w*.5,-h+40,1.65,9)
      }
    }
    c.restore()
  }
  line(c,'#534337',1.6,-r,-h,-r,-r*.13)
  line(c,'#473534',1.6,r,-h,r,-r*.13)
  line(c,'#f5e5be',1.5,-r*.46,-h+r*.28,-r*.46,r*.28-3)
  if(door) gate(c,a,r*.28,Math.min(1.04,h/33,r/20))
  else if(h>37) badge(c,a,0,r*.28-h+27,.91)
  c.translate(0,-h)
  // Projecting cornice under the battlements.
  const w=r+2
  line(c,'#433030',7,...rim(w,2))
  line(c,'#b6a281',4,...rim(w,1))
  line(c,'#ffe6af',1.4,...rim(w,0))
  poly(c,'#50443f',[...rim(w,-2),...back(w,-2)],dark,1.25)
  if(roof) {
    const peak=-roof
    const edge=rim(w+1,-3)
    poly(c,a[0],[0,peak,...edge],black,1.8)
    for(let i=0;i<6;i+=2) {
      const [x0,y0,x1,y1]=edge.slice(i,i+4)
      poly(c,[a[3],a[2],a[1]][i/2],[0,peak,x0,y0,x1,y1])
      for(let j=.37;j<1;j+=.18) {
        const u0=x0*j, v0=peak*(1-j)+y0*j, u1=x1*j, v1=peak*(1-j)+y1*j
        line(c,a[0],1.35,u0,v0,u1,v1)
        line(c,[a[4],a[3],a[2]][i/2],.9,u0,v0+1,u1,v1+1)
      }
      line(c,i===0?a[5]:i===2?a[4]:a[2],1.25,0,peak,x0,y0)
    }
    line(c,gold,1.6,...edge)
    oval(c,gold,0,peak,2.8,2.8,dark,1)
  } else {
    for(let j=0;j<10;j++) {
      const i=[6,7,8,9,0,5,1,4,2,3][j]
      const theta=i*PI/5, u=cos(theta)*(w-3), v=sin(theta)*w*.4-w*.09
      rect(c,dark,u-4.5,v-8,9,10)
      rect(c,i<5?'#c6b694':'#897b69',u-3.6,v-7,7.2,8)
      rect(c,'#f3e3b8',u-4,v-7,8,2.5)
      rect(c,'#7e6c5a',u+2,v-5,2,6)
    }
  }
  c.restore()
}
function pad(c,r) {
  poly(c,shade2,[-r,1,0,-r*.46,r+14,3,9,r*.51,-5,r*.51])
  poly(c,'#857350',[-r,0,-1,-r*.47,r,0,0,r*.47],'#6b573c',1.6)
  poly(c,'#ad905d',[-r+5,-2,0,-r*.46,r-4,-2,0,r*.415])
  const next=rng(7543)
  for(let i=0;i<85;i++) {
    const x=(next()-.5)*r*1.9, y=(next()-.5)*(r-Math.abs(x))*.83-1
    oval(c,i%2?'#c1a575':'#917447',x,y,next()*2.4+.7,next()+.5)
  }
}
function castle(c,a) {
  pad(c,76)
  drum(c,a,0,-11,29,61,36)
  for(const sign of [-1,1]) {
    c.save(); c.scale(sign,1)
    poly(c,sign>0?'#938472':'#cdbe98',[11,27,51,4,51,-24,11,-2],dark,1.5)
    line(c,'#5f5346',3,11,23,51,1)
    line(c,'#ecd6a9',1.4,11,21,51,-1)
    for(let i=0;i<4;i++) {
      const x=18+i*8, y=-7-i*4.3
      rect(c,'#645647',x-3,y-6,7,8)
      rect(c,'#bba683',x-2.4,y-5,5.6,6)
      rect(c,'#fff1bb',x-3,y-6,7,2)
    }
    drum(c,a,49,0,17,44,26)
    c.restore()
  }
  drum(c,a,0,20,22,34,0,true)
}
function watch(c,a) {
  pad(c,31)
  drum(c,a,0,0,21,59,0,true)
  line(c,dark,2,0,-67,0,-57)
  for(const sign of [-1,1]) {
    c.save(); c.scale(sign,1); c.translate(14,-58)
    line(c,dark,2.5,-3,6,4,-5)
    oval(c,'#ff7930',4,-7,3.5,4.1,'#953d17',1)
    poly(c,'#ffed85',[2,-6,5,-12,6,-6,4,-4])
    c.restore()
  }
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
  rect(c,'#ac8258',0,-27,26,27)
  rect(c,'#644633',0,-6,26,6)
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
  poly(c,'#f2cf8c',[0,0,0,-26,15,-45,30,-26,30,0],dark,1.5)
  rect(c,'#9a8769',0,-5,30,5)
  for (const i of [0,6,22,28]) rect(c,'#623b27',i,-26,2.2,27)
  rect(c,'#623b27',0,-26,30,3.5)
  line(c,'#77412b',2,1,-12,11,-24,19,-24,29,-12)
  rect(c,'#623b27',13,-43,4,21)
  if (type==='house') {
    windowSlit(c,15,-27,2.3,7)
    portal(c,15,0,6.2,19,'#542e21','#f5e0a8',1.1)
    for(let i=0;i<4;i++) rect(c,'#a86937',10+i*2.7,-14,2,14)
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
  // Slate roof with a brass finial.
  poly(c,a[2],[-32,-27,-16,-50,15,-64,-13,-35],dark,1.6)
  poly(c,a[1],[-15,-50,15,-64,34,-23,4,-8],a[0],1.5)
  poly(c,a[3],[-14,-50,15,-64,31,-29,1,-15])
  for(let i=0;i<5;i++) {
    const u=14-i*3.75, v=-8-i*8.3
    line(c,a[0],1.4,u-10,v,u+20,v-15)
    line(c,a[4],.9,u-10,v-1,u+19,v-16)
    for(let j=0;j<4;j++) {
      const px=u-8+j*7+(i%2)*3, py=v-(px-u+10)*.5
      line(c,a[2],.8,px,py-1,px-2.8,py-7)
    }
  }
  line(c,dark,4.2,-32,-27,-15,-50,4,-9)
  line(c,'#d49553',2,-32,-28,-15,-51,4,-10)
  line(c,a[4],2,-15,-51,15,-65)
  line(c,'#ffce73',1.8,4,-10,34,-25)
  line(c,dark,1,4,-8.5,34,-23.5)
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
    poly(c,'#8e502c',[x-3,y,x-3,y-14,x,y-18,x+3,y-14,x+3,y],dark,1.3)
    line(c,'#dd9f56',1.8,x-1.7,y-2,x-1.7,y-14,x,y-17)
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
  // Canvas roof, scalloped team-color trim and arrow rack.
  poly(c,a[1],[-62,-31,-45,-52,26,-75,34,-48,-38,-14],black,1.9)
  poly(c,a[3],[-45,-52,26,-75,34,-52,-38,-19],a[0],1.3)
  for(let i=0;i<8;i++){
    const x=-38+9*i,y=-19-i*4.125
    line(c,a[4],1.4,x,y,-45+i*8.875,-52-i*2.875)
    poly(c,i%2?a[3]:a[1],[x,y,x+9,y-4.125,x+8,y+2,x+5,y+5,x,y+4],black,.8)
  }
  line(c,gold,2,-62,-31,-45,-52,26,-75)
  line(c,gold,1.5,-38,-19,34,-52)
  for(let i=0;i<3;i++){
    const x=-26+i*28,y=8-i*13
    oval(c,shade,x+4,y+1,16,5)
    for(const side of [-1,1]){
      line(c,black,4.6,x+side*10,y+2,x,y-25)
      line(c,'#d0904f',2.1,x+side*10,y+1,x,y-25)
    }
    c.save();c.translate(x,y-18);c.transform(.83,-.29,0,1,0,0)
    oval(c,'#995d29',-3,-1,15,15,black,1.8)
    for(const [r,f] of [[15,'#dfa342'],[12.6,pale],[10.3,'#ce4831'],[7.5,pale],[4.9,'#c52e2b'],[2.4,gold]])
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
  poly(c,'#a86439',[-53,-3,-53,-40,21,-40,21,13,-12,14],black,2)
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
  poly(c,a[1],[-60,-34,-51,-51,-32,-67,29,-67,52,-46,56,-34,16,-26],black,2)
  poly(c,a[3],[-51,-51,-32,-67,29,-67,48,-50,22,-37],black,1.6)
  poly(c,a[2],[-51,-51,22,-37,16,-26,-60,-34],black,1.2)
  for(let i=0;i<8;i++){
    const x=-32+8*i
    line(c,a[4],1.2,x,-66,-50+9*i,-51+i*1.75,-58+9.4*i,-35+i)
  }
  line(c,a[1],1.3,-43,-58,34,-45)
  line(c,'#ecae56',2.3,-59,-34,16,-26,55,-34)
  line(c,gold,2,-32,-67,29,-67)
  // A hanging brass horseshoe above the two stalls.
  c.save();c.translate(0,-6)
  oval(c,wood,-15,-37,13,13,dark,1.7)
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
    poly(c,a[3],[x-9,-48,x+9,-48,x+9,-17,x,-9,x-9,-17],black,1.5)
    poly(c,a[1],[x,-48,x+9,-48,x+9,-17,x,-9])
    line(c,gold,1.4,x-8,-21,x,-14,x+8,-21)
    star(c,x,-32,5.8,pale)
  }
  poly(c,'#e6c487',[-32,2,-32,-49,32,-49,32,2,13,14,-13,14],dark,2)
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
  poly(c,a[1],[-39,-48,-23,-65,-8,-77,8,-77,23,-65,39,-48,0,-37],black,2)
  poly(c,a[3],[-39,-48,-23,-65,-8,-77,1,-77,1,-37],a[0],1)
  for(let i=-2;i<=2;i++){
    const x=i*12
    line(c,a[4],1.5,x,-39-Math.abs(x)*.25,x*.56,-62-Math.abs(x)*.15,x*.23,-76)
  }
  line(c,gold,2.1,-39,-48,0,-37,39,-48)
  line(c,gold,2,-23,-65,0,-61,23,-65)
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
  poly(c,'#a76330',[-24,-18,0,-18,-2,-9,-21,-9],black,1.75)
  line(c,'#ffcc7c',2,-22,-16.5,-1,-16.5)
  wheel(c,-11,-6.5,7.1,angle)
  c.save();c.translate(12,0)
  tunic(c,a,pose)
  face(c,'#613a29')
  poly(c,a[3],[-9,-26,-5,-32,0,-34,7,-32,8,-27,10,-25,0,-26],black,1.4)
  line(c,gold,2,-7,-28,0,-29,8,-28)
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
    poly(c,a[2],[x-17,-49,x,-72,x+17,-49,x,-43],black,1.6)
    poly(c,a[3],[x-15,-49,x,-70,x-3,-46])
    line(c,'#ffc660',2,x-16,-49,x,-44,x+16,-49)
    line(c,dark,2.3,x,-70,x,-81)
    oval(c,gold,x,-77,3.1,3.1,dark,1.2)
  }
  oval(c,shade,0,12,37,14)
  poly(c,'#dfc398',[-32,5,-32,-61,32,-61,32,5,12,15,-12,15],dark,1.8)
  poly(c,'#9e7359',[12,-50,32,-60,32,5,12,15])
  for(const x of [-22,22])arch(x,6,.81)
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
  oval(c,a[1],0,-62,32,8,black,1.7)
  // Each quadrant is a tapered copper panel following the round dome.
  for(let i=0;i<6;i++){
    const x=i*10-30
    c.beginPath();c.moveTo(x,-62)
    c.bezierCurveTo(x,-82,x*.55,-88,0,-104)
    c.bezierCurveTo((x+10)*.55,-88,x+10,-82,x+10,-62)
    c.lineTo(x+5,-58+Math.abs(x+5)*-.12)
    c.closePath();paint(c,a[[2,3,4,3,2,1][i]],'#5a3931',1.1)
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
  poly(c,'#ffe1a1',[-21,1,-11,-51,11,-51,21,1,0,9],dark,1.7)
  poly(c,'#bc9269',[0,8,0,-48,11,-51,21,1])
  for(let i=0;i<3;i++){
    const y=-8-i*12,w=19-i*2
    line(c,wood,2.8,-w,y,0,y+4,w,y)
  }
  portal(c,0,8,5.7,16,wood,dark,2)
  windowSlit(c,12,-5,1.8,7)
  poly(c,a[2],[-18,-45,0,-66,18,-45,0,-41],black,1.6)
  poly(c,a[3],[-17,-45,0,-65,1,-42])
  line(c,gold,1.6,-17,-45,0,-41,17,-45)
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
    poly(c,a[3],[-2,-30,6,-30,5,-25,-2,-25])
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
  poly(c,a[1],[-30,-31,-13,-49,8,-54,28,-31,10,-24,-11,-28],black,1.7)
  poly(c,a[3],[-13,-48,8,-53,26,-33,10,-26])
  for(let i=0;i<4;i++)line(c,a[0],1.25,-10+i*5,-48-i*1.4,10+i*4,-27-i*1.4)
  line(c,'#e3a956',2.2,-29,-30,-13,-49,10,-25,28,-32)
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
  poly(c,a[3],[-22,-26,-19,-33,19,-33,22,-26],black,1.6)
  line(c,a[5],1.2,-18,-32,18,-32)
  badge(c,a,0,-29,.65)
  stone(c,2,-5,12,13,true)
  poly(c,'#56616d',[-13,-12,15,-12,12,1,-9,1],black,1.8)
  rect(c,'#b8c1c5',-11,-10,24,2.6)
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
  return {surface,w,h,left,top}
}
function structureDetails(c,e,a,t) {
  const type=e.type
  if (type==='keep') {
    flag(c,a,0,-107,1.06,t)
    if(e.age>=3){
      // A triple gold coronet on the keep makes the final age legible.
      poly(c,gold,[-15,-96,-7,-88,0,-101,7,-88,15,-96,11,-79,-11,-79],black,1.7)
      line(c,pale,1.6,-10,-82,10,-82)
      poly(c,a[2],[-3,-87,0,-93,3,-87,0,-84],a[0],1)
    }
  }
  if(type==='monastery'&&e.relics){
    const n=Math.min(5,e.relics)
    for(let j=0;j<n;j++)sacredCan(c,(j-(n-1)/2)*10,24,.39)
  }
  if(type==='market') flag(c,a,15,-76,.8,t)
  if(type==='mill')sails(c,a,t)
  if(e.upgraded){
    // Brass double chevrons mark the upgraded economy buildings.
    for(const y of [-8,-3]){
      line(c,black,5.6,15,y,21,y-4,27,y)
      line(c,gold,3.3,15,y,21,y-4,27,y)
    }
  }
  if (type==='tower') flag(c,a,0,-62,.99,t)
  if (type==='barracks') flag(c,a,-23,-64,.89,t)
  if (type==='range') flag(c,a,-44,-50,.96,t)
  if (type==='stable') flag(c,a,13,-66,.86,t)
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
  if (type==='workshop') flag(c,a,-19,-63,.86,t)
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
export function drawSprite(c,e,color='#429bfa',time=0,moving=false,tick=0) {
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
  const mane=armored?'#2b2529':'#4d2a21'
  const coat=armored?'#674038':'#b4652d'
  const light=armored?'#a06645':'#ed9a4c'
  poly(c,mane,[-10,-19,-17,-18,-23,-7+s,-16,-10,-12,-15],black)
  for (let i=0;i<4;i++) {
    const x=i<2?-10:8, u=x+((i%2)?s:-s)+((i%2)?-2:2)
    line(c,black,4.5,x,-13,u-1,-7,u,-1,u+1,-1)
    line(c,i%2?coat:mane,2.3,x,-13,u-1,-8,u,-3)
  }
  oval(c,coat,-2,-15,14,7.8,black,1.65)
  oval(c,light,-8,-18,5,2.4)
  poly(c,coat,[5,-10,4,-20,13,-29,17,-28,22,-20,20,-17,15,-19,11,-11],black,1.55)
  poly(c,mane,[3,-19,7,-27,10,-26,15,-32,15,-26,11,-24,7,-16])
  line(c,light,1.9,17,-25,20,-20)
  line(c,'#281f21',1.5,16,-26,13,-20,20,-19)
  line(c,black,1.7,2,-21,13,-16,18,-22)
  oval(c,black,16,-24,1.3,1.15)
  if(armored) {
    poly(c,a[2],[12,-29,17,-28,20,-24,15,-25,10,-16,6,-19],black,.9)
    line(c,gold,1.3,12,-29,16,-29,19,-25)
    line(c,a[4],1.1,8,-19,13,-27)
  }
  poly(c,a[2],[-11,-22,5,-23,7,-11,-1,-8,-12,-12],black,1.3)
  poly(c,a[3],[-9,-21,5,-21,6,-13,-3,-10,-10,-13])
  line(c,gold,1.3,-11,-12,-2,-9,6,-12)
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
  poly(c,'#cc8343',[-26,-16,-12,-24,20,-24,26,-16,19,-10,-24,-8],black,1.7)
  line(c,a[3],4,-24,-13,15,-14,23,-18)
  c.save();c.translate(pose===3?-4:0,-23);c.rotate(-.28)
  // Iron barrel, gold reinforcing hoops and an oversized flared muzzle.
  poly(c,'#354256',[-22,-8,-17,-11,19,-10,27,-13,27,13,19,10,-17,11,-22,7],black,2)
  poly(c,'#738495',[-21,-7,-16,-10,22,-9,21,-5,-19,-4])
  line(c,'#9bd7e0',1.5,-20,-6,23,-7)
  line(c,a[3],3,-20,1,21,1)
  for(const x of [-17,-7,14]){
    line(c,dark,5,x,-11,x,11)
    line(c,'#d98938',3.4,x,-11,x,11)
    line(c,pale,2.8,x,-10,x,-6)
  }
  oval(c,'#e99635',26,0,6.6,13,black,1.8)
  oval(c,black,27,0,4.3,9.2,pale,1)
  oval(c,pose===3?'#fff980':'#a8441b',28,0,2.2,6)
  if(pose===3) {
    star(c,35,0,11,'#ff941f');star(c,34,0,7,pale)
  }
  c.restore()
  wheel(c,-17,-8,9.5,angle);wheel(c,13,-9,10.5,angle)
  oval(c,a[1],-2,-21,10.4,10.4,black,1.5)
  sesame(c,-2,-21,8.7)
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
  badge(c,a,1,-19,.7)
}
// Clan-specific work clothes are baked into four poses once per owner tint.
// All six keep a player-coloured tunic and their existing tool animation.
function workClothes(c,faction,a){
  if(faction==='mooks'){
    // Bakery whites with a bagel hung on a sea-green apron.
    poly(c,'#157569',[-8,-18,-2,-15,-4,-7,-11,-9],black,1.4)
    oval(c,null,-9,-15,4.5,4.5,dark,4.7);oval(c,null,-9,-15,4.5,4.5,'#ef9a44',2.7)
    line(c,'#ffdb8a',1.5,-12,-18,-10,-19,-8,-19)
    for(const [x,y] of [[-5,-30],[0,-33],[5,-30]])oval(c,'#fff4e0',x,y,4.9,4.8,black,1.2)
    rect(c,'#fef7df',-6,-32,12,7)
    line(c,'#0a645f',3,-7,-26,7,-27)
  }else if(faction==='burd'){
    // Angler's broad brim, waders and a silver catch.
    poly(c,'#396b70',[-9,-25,-5,-33,3,-34,8,-26],black,1.5)
    line(c,'#f49235',2.5,-6,-29,5,-30)
    oval(c,'#609890',0,-26.1,10.2,1.9,black,1.45)
    poly(c,'#93d7e6',[-14,-21,-10,-24,-7,-19,-9,-14,-7,-10,-14,-10,-11,-14],black,1.35)
    line(c,'#fdf4d7',1.5,-12,-20,-11,-16)
    oval(c,black,-11,-21,1.1,1.1)
  }else if(faction==='mooch'){
    // A dark agent fedora and an orange cookie satchel.
    poly(c,'#3e3348',[-7,-24,-6,-32,-2,-31,4,-32,7,-26],black,1.5)
    line(c,'#f49747',2.5,-6,-28,6,-29)
    line(c,black,3.3,-10,-24,10,-26)
    line(c,black,4.5,1,-22,7,-22)
    line(c,'#78d5fb',1,2,-22,4,-23)
    oval(c,'#ce7632',-10,-14,5.6,5.5,black,1.65)
    for(const [x,y] of [[-12,-16],[-8,-15],[-11,-12]])oval(c,'#452229',x,y,1.3,1.3)
  }else if(faction==='salmon'){
    // Bard's beret, tiny piano satchel and tortilla-chip pin.
    oval(c,'#8847b3',0,-28,9.1,4.6,black,1.5)
    line(c,'#f4acfd',1.4,-6,-29,-2,-31,2,-31)
    poly(c,gold,[-9,-27,-2,-30,-4,-23],black,1)
    c.save();c.translate(-9,-14);c.rotate(-.24)
    rect(c,black,-5,-8,10,15)
    for(let i=0;i<4;i++)rect(c,pale,-3.5,-6.5+i*3.1,7,2.5)
    for(const y of [-5,1])rect(c,black,-3.5,y,4,2)
    c.restore()
  }else if(faction==='husky'){
    // Mountain mage's soft cap and climbing rope.
    poly(c,'#6241a2',[-10,-24,-5,-32,-13,-36,-7,-40,0,-38,8,-26],black,1.55)
    line(c,'#99c3f0',1.6,-12,-36,-7,-39,0,-37)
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
  const mounted=type==='rider'||type==='scout', armored=type==='rider'||type==='spear'
  const scout=type==='scout', archer=type==='archer', worker=type==='worker'
  const strike=pose===3
  if(mounted) {
    horse(c,a,pose,armored)
    c.translate(-2,-13)
  } else {
    const s=pose===1?2.2:pose===2?-2.1:0
    for(const dir of [-1,1]) {
      const x=(3+s)*dir
      line(c,black,5.3,dir*3,-10,x,-2,x+1,-1.7)
      line(c,'#965d3e',2.1,dir*3,-9,x,-4)
    }
  }
  if(worker) {
    // Forester's pack.
    poly(c,'#ae713b',[-9,-20,-4,-22,-4,-11,-11,-10],dark,1.6)
    line(c,'#d7a463',1.5,-9,-17,-6,-18)
  } else if(archer) {
    for(let i=0;i<3;i++) {
      line(c,wood,2,-7,-14,-13+i*2,-24-i*2)
      line(c,pale,1.4,-12+i*2,-21-i*2,-14+i*2,-25-i*2)
    }
    line(c,dark,5,-6,-12,-10,-20)
  } else if(mounted) {
    poly(c,a[2],[-4,-22,-16,-15,-10,-15,-15,-11,-6,-10],black)
  }
  const reach = strike ? 2 : 0
  line(c,black,5.5,2,-16,8+reach,-15)
  line(c,'#e9aa6b',3,3,-16,8+reach,-15)
  poly(c,a[2],[-6,-19,0,-21,5,-18,7,-8,1,-6,-7,-8],black,1.6)
  poly(c,a[3],[-5,-18,0,-20,3,-18,3,-8,-6,-9])
  line(c,a[4],1.8,-5,-16,-2,-18,1,-17)
  line(c,dark,2.8,-5,-10,5,-10)
  rect(c,gold,0,-11.5,3,2.7)
  if(mounted) {
    line(c,black,4.8,-2,-10,1,-8,0,-2,2,-2)
    line(c,'#9e693d',2,-2,-10,1,-8,0,-4)
    line(c,gold,1.2,0,-4,2,-4)
  }
  // Face, hair, and faction-coloured headgear.
  c.save(); c.translate(strike?1:0,0)
  oval(c,worker?'#e5a26b':scout?'#c07a44':'#f4b97b',.5,-22,6,5.9,black,1.65)
  oval(c,'#eead6c',5.4,-21,1.9,1.6)
  oval(c,black,4,-22,1,1.1)
  if(worker&&faction) workClothes(c,faction,a)
  else if(faction==='mooks') eagleHelm(c,a)
  else if(armored) {
    poly(c,'#838f9d',[-7,-20,-7,-26,-4,-30,1,-31,6,-28,8,-24,2,-23,-2,-18],black,1.5)
    poly(c,'#e9f0e7',[-6,-25,-3,-29,1,-30,4,-27,-1,-25])
    line(c,a[3],2.6,-3,-30,-6,-33,-10,-31)
    line(c,gold,1.5,-6,-22,6,-25)
    line(c,'#404352',1.7,2,-22,7,-23)
  } else if(archer) {
    poly(c,a[2],[-8,-16,-7,-24,-10,-28,-1,-31,4,-30,8,-25,2,-25,-1,-22,-1,-17],black,1.4)
    poly(c,a[3],[-7,-27,0,-30,5,-28,0,-25,-4,-21])
    line(c,a[4],1.5,-5,-20,-2,-25,5,-27)
  } else {
    poly(c,'#5c3324',[-7,-19,-6,-27,-1,-29,5,-27,7,-24,1,-25,-1,-19],black)
    poly(c,a[3],[-9,-21,-6,-29,-2,-31,4,-30,8,-25,-5,-23],black,1.5)
    line(c,a[4],1.6,-6,-26,-2,-29,3,-29)
    if(scout) line(c,pale,1.8,-3,-29,-10,-34)
    else line(c,'#f8ca72',1.6,-8,-22,7,-25)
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
    badge(c,a,-5,-13,.8)
    if(faction==='mooks' && mounted) {
      oval(c,a[0],-5,-14,4.3,4.3)
      star(c,-5,-14,4.5,mint)
    }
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
  line(c,black,5.8,...path)
  line(c,hue,3.2,...path)
}
function hand(c,x,y) { oval(c,skin,x,y,2.3,2.35,dark,1.2) }
function tunic(c,a,pose,mounted=false) {
  if(!mounted) {
    const stride=pose===1?2.3:pose===2?-2.25:0
    for(const d of [-1,1]){
      const x=d*(3.2+stride)
      limb(c,'#66463b',d*3,-10,x,-2.5)
      line(c,black,3.5,x,-1.8,x+2,-1.8)
    }
  }
  poly(c,a[2],[-6,-18,1,-21,6,-17,7,-8,1,-6,-7,-8],black,1.7)
  poly(c,a[3],[-5,-18,1,-20,3,-18,3,-8,-6,-9])
  line(c,a[4],1.8,-5,-16,-2,-18,2,-17)
  line(c,dark,2.6,-5,-10,5,-10)
  rect(c,gold,0,-11.5,3,2.7)
  if(mounted) {
    limb(c,wood,-3,-10,1,-8,-1,-2)
    line(c,black,3.7,-1,-2,2,-2)
    line(c,gold,1.3,-2,-4,.4,-4)
  }
}
function face(c,hair='#623a28',tone=skin) {
  oval(c,tone,.6,-22.8,6.7,6.5,black,1.6)
  oval(c,tone,6,-21.5,1.8,1.4)
  oval(c,black,4.4,-22.6,1.15,1.3)
  poly(c,hair,[-5,-19,-7,-25,-5,-29,1,-31,7,-28,7,-25,3,-26,-1,-24,-2,-20],black,1.25)
  oval(c,tone,-3.2,-21.5,1.6,1.8)
}
function eagleHelm(c,a) {
  poly(c,a[2],[-7,-21,-8,-26,-5,-31,0,-33,5,-31,8,-26,1,-25,-4,-20],black,1.7)
  poly(c,a[3],[-5,-29,-1,-32,4,-31,7,-27,0,-27])
  line(c,mint,1.5,-3,-23,1,-26,7,-26)
  poly(c,gold,[5,-26,10,-25,8,-21,6,-23,3,-24],dark,1)
  poly(c,ivory,[-3,-23,-9,-24,-14,-29,-11,-29,-15,-35,-8,-31,-3,-30,0,-27],black,1.45)
  line(c,steel,1.2,-10,-29,-4,-27)
  oval(c,gold,-3,-25,1.6,1.6,black,.9)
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
  poly(c,a[2],[-8,-17,-20,-22,-16,-16,-20,-14,-9,-12],black,1)
  line(c,mint,1.5,-17,-19,-10,-16)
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
  rect(c,a[2],-16,-12,9,6)
  rect(c,a[4],-16,-12,9,1.5)
  rect(c,gold,-12,-11,2,2)
  c.restore()
}
function pulseTech(c,a,pose) {
  const firing=pose===3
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
  troop(c,type,a,pose)
  if(!guard) {
    pride(c,-3,-35,15,10)
    oval(c,gold,-3,-29,2.4,2.4,black)
  } else {
    c.save(); c.translate(-5,-13); c.rotate(-.85)
    const colors=['#ff4548','#ff9228','#ffed36','#42e973','#4abfff','#b665ff']
    colors.forEach((f,i)=>rect(c,f,-3,-4.5+i*1.5,6,1.55))
    c.restore()
  }
}
function chevalier(c,a,pose) {
  horse(c,a,pose,true)
  const strike=pose===3
  c.translate(-3,-14)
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
  poly(c,a[3],[-14,-19,-1,-19,-2,-10,-7,-5,-13,-10],black,2.7)
  poly(c,null,[-14,-19,-1,-19,-2,-10,-7,-5,-13,-10],gold,1.4)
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
  poly(c,a[2],[-12,-23,8,-24,9,-14,2,-8,-11,-13],black,1.5)
  line(c,gold,1.6,-11,-15,2,-10,8,-15)
  for(let i=0;i<3;i++)oval(c,'#ed5b49',-10+i*6,-12+i*2,1.6,1.6)
  c.translate(1,-15)
  tunic(c,a,pose,true); face(c,'#69472d','#c78052')
  oval(c,a[2],0,-28,8,5.5,black,1.5)
  line(c,a[4],2.6,-7,-28,-1,-31,5,-30)
  line(c,ivory,2.6,-6,-25,7,-28)
  oval(c,gold,2,-27,2,2)
  c.save(); c.translate(7,-12); c.rotate(pose===3?1.6:.45)
  poly(c,ivory,[-2,-1,-1,-12,4,-18,3,-10,1,-1],black,1.4)
  line(c,gold,2,-4,-1,4,-1)
  c.restore()
  hand(c,7,-12);badge(c,a,-5,-12,.7)
}
function pianoBard(c,a,pose,evolved) {
  tunic(c,a,pose)
  poly(c,'#312747',[-6,-17,5,-17,2,-9,-6,-11],black)
  poly(c,ivory,[-3,-18,5,-18,2,-10])
  face(c,'#a34626')
  line(c,a[3],3,-6,-17,3,-17)
  poly(c,a[1],[-7,-26,-8,-35,6,-34,6,-26],black,1.5)
  line(c,a[3],3,-6,-29,6,-29)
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
  poly(c,a[3],[-13,-19,4,-21,6,-11,-2,-7,-12,-11],black,1.4)
  line(c,gold,1.55,-12,-12,-2,-9,5,-12)
  c.translate(pose===3?0:-4,evolved?-30:-27)
  if(evolved) {
    poly(c,'#91fdff',[-5,-2,-20,-10,-16,0,-19,0,-10,6,0,2],black,1.45)
    line(c,'#3ea9dd',2,-17,-6,-10,0)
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
  tunic(c,a,pose)
  face(c)
  oval(c,'#ee7521',.5,-28,7.8,5.7,black,1.4)
  line(c,'#ffcf61',2.2,-5,-30,-1,-32,2,-32)
  line(c,black,2.7,-6,-26,8,-26)
  oval(c,'#fffac9',6,-28,2.45,2.5,black,1.2)
  line(c,ivory,1.9,-5,-17,4,-10)
  line(c,a[3],2.2,1,-18,-3,-12)
  c.save(); c.translate(9,-13); c.rotate(pose===3?1.56:.2)
  line(c,black,4,0,9,0,-17)
  line(c,'#fc6229',2.2,0,8,0,-16)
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
  poly(c,a[3],[-12,-22,3,-21,5,-12,-4,-8,-14,-13],black,1.35)
  line(c,gold,1.55,-13,-14,-4,-10,4,-13)
  c.translate(-4,-14)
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
  hand(c,7,-13);badge(c,a,-7,-12,.71)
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
  poly(c,a[2],[-16,-13,-9,-19,3,-18,2,-11,-7,-7,-8,-10,-17,-9],black,1.35)
  poly(c,a[3],[-15,-12,-9,-18,1,-17,-5,-12,-8,-13])
  line(c,a[4],1.45,-14,-12,-8,-17,-4,-17)
  poly(c,saffron,[3,-16,-7,-19,-13,-21+step*2,-10,-17,-14,-16+step*2,-6,-15,1,-13],black,1.2)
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
  // Surveyor's roll on the back, and a hinged laptop facing the engineer.
  line(c,dark,7,-8,-10,-12,-26)
  line(c,'#3783ae',5,-8,-10,-12,-26)
  line(c,'#c3f3ff',1.3,-9,-11,-13,-25)
  oval(c,'#dbf6ff',-12,-26,3.2,1.9,black,1)
  oval(c,'#306997',-12,-26,1.3,.7)
  tunic(c,a,pose)
  face(c,iron)
  poly(c,iron,[-7,-25,-7,-29,-4,-33,1,-34,6,-32,7,-27,9,-25],black,1.5)
  line(c,saffron,3,-6,-26,8,-26)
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
  poly(c,a[2],[-7,-18,0,-10,-14,-4,-13,-12],black,1.5)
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
  poly(c,a[3],[-13,-18,-5,-20,0,-17,-2,-7,-7,-4,-13,-8],black,1.6)
  poly(c,iron,[-12,-16,-6,-18,-1,-16,-3,-9,-7,-6,-11,-9])
  line(c,saffron,2.1,-11,-11,-7,-15,-3,-11)
  line(c,saffron,1.6,-9,-9,-7,-11,-5,-9)
}
function ranger(c,a,pose) {
  const firing=pose===3
  poly(c,a[2],[-7,-18,0,-10,-16,-5,-13,-10,-17,-11],black,1.5)
  line(c,a[3],3,-7,-17,-13,-11)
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
  poly(c,'#80472e',[-6,-19,4,-20,7,-14,9,-4,3,-3,-2,-4,-9,-3,-6,-13],black,1.6)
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
  poly(c,'#81412c',[-9,-18,-8,-27,-10,-33,-3,-35,4,-34,8,-29,9,-22,6,-17,-3,-15],dark,1.8)
  poly(c,'#b77041',[-8,-31,-3,-34,3,-33,-2,-29,-7,-22])
  oval(c,'#4c2c29',2,-24,6.85,7.5)
  oval(c,'#e7a168',2.9,-23,5.15,5.4)
  line(c,'#dfba88',1.3,-3,-23,-1,-28,4,-29,7,-26)
  poly(c,ivory,[-1,-23,1,-21,5,-22,8,-21,7,-16,6,-17,3,-13,0,-17,-2,-17],dark,.9)
  line(c,'#bdbaba',1.2,0,-20,3,-16)
  for(const x of [1.8,6.3]) oval(c,black,x,-24,1,1.1)
  oval(c,skin,4.4,-21.9,1.6,1.3)
  line(c,a[2],3.5,-7,-26,-5,-31,0,-33,4,-32)
  line(c,a[4],1.4,-7,-26,-5,-31,0,-33,4,-32)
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
