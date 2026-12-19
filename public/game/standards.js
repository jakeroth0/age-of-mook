// Small ornaments for completed buildings, painted at the same local origin
// as drawSprite. The central standard sits below the keep's roof and flag.
const ink='#211d27', brass='#ffc953', pale='#fff2c3', walnut='#48291e'
const cloth={mooks:'#114b50',burd:'#174576',mooch:'#651e45',salmon:'#562666',husky:'#302d57',josh:'#121119'}
const rainbow=['#f65e54','#f79232','#ffe15d','#48c26e','#4185df','#a45ada']
const cache=new Map()

function path(c,xy){
  c.beginPath()
  c.moveTo(xy[0],xy[1])
  for(let i=2;i<xy.length;i+=2)c.lineTo(xy[i],xy[i+1])
}
function line(c,col,w,...xy){
  path(c,xy)
  c.strokeStyle=col;c.lineWidth=w;c.stroke()
}
function shape(c,fill,border,...xy){
  path(c,xy);c.closePath()
  c.fillStyle=fill;c.fill()
  if(border){c.strokeStyle=border;c.lineWidth=1.25;c.stroke()}
}
function oval(c,x,y,rx,ry,fill,border){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  c.fillStyle=fill;c.fill()
  if(border){c.strokeStyle=border;c.lineWidth=1.25;c.stroke()}
}
function glint(c,x,y,r){
  shape(c,pale,null,x-r,y,x-r*.2,y-r*.24,x,y-1.25*r,x+r*.2,y-r*.24,x+r,y,x+r*.2,y+r*.24,x,y+1.25*r,x-r*.2,y+r*.24)
}

function bagel(c){
  oval(c,0,.6,6.6,6.1,'#aa4f1e',walnut)
  oval(c,-.4,-.7,5.85,5.2,'#ee983d')
  oval(c,-.5,-.6,2.25,1.95,ink,'#ffd16d')
  line(c,'#ffdf82',1.05,-5,-2.5,-3.7,-4,-1.7,-4.8)
  for(const [x,y] of [[-4,1],[1,-4],[3.5,.6],[-1,3.3],[3,-2.2]])line(c,pale,.95,x,y,x+.65,y+.46)
}
function crest(c,clan){
  shape(c,'#20162485',null,-10,-10,11.5,-10,11.5,8,1.5,14,-10,8)
  shape(c,brass,ink,-10,-10,10,-10,10,7,0,12,-10,7)
  shape(c,cloth[clan],null,-8.75,-9,8.75,-9,8.75,6.2,0,10.5,-8.75,6.2)
  if(clan==='mooks'){
    // Pin traces lead away from the oven's edible microcontroller.
    for(const sign of [-1,1]){
      line(c,'#67ebd9',1.2,sign*7,-7,sign*7,-5,sign*4,-2,sign*4,6.7)
      line(c,'#67ebd9',1.15,sign*8,1,sign*6.8,1,sign*6.8,4.5)
      oval(c,sign*4,6.9,1.1,1.1,'#bbffe5')
    }
    bagel(c)
  }else if(clan==='burd'){
    // Silver fish over a brass hook.
    line(c,brass,1.7,5,-8,5,3,3.5,6,0,7,-3,5,-3,2,-1,3.6)
    shape(c,'#e1f9ee',ink,-7.7,-2,-4,-5,.2,-5.5,4,-3.4,7.5,-5.8,7,.7,4,-1,0,1.5,-4,1)
    shape(c,'#6dd9dc',null,-6.5,-2.4,-4,-4.4,.2,-5,4,-3.2,1,-3.5,-3,-3.4)
    oval(c,-4,-2.5,1,1,ink)
  }else if(clan==='mooch'){
    for(let i=0;i<6;i++){
      const y=i*2.52-8.5
      shape(c,rainbow[i],null,-8.6,y,1,y+.65,8.6,y,8.6,y+2.9,1,y+3.55,-8.6,y+2.9)
    }
    shape(c,rainbow[5],null,-8.6,6,8.6,6,0,10.4)
  }else if(clan==='salmon'){
    shape(c,'#ffa830',walnut,-7,1,-2.5,-8,7,-1,6.1,1)
    shape(c,'#ffe180',null,-6,.1,-2.5,-7,5.6,-.8)
    oval(c,-2,-3,.8,.65,'#c57326')
    oval(c,.8,-1.75,.62,.5,'#bd621d')
    // A one-octave piano border below the tortilla chip.
    c.fillStyle=pale;c.fillRect(-7.7,1.75,15.4,4.85)
    for(let i=1;i<7;i++){
      const x=-7.7+i*2.2
      line(c,ink,.42,x,2,x,6.5)
      if(i!==3){c.fillStyle=ink;c.fillRect(x-.64,1.6,1.28,3)}
    }
  }else if(clan==='josh'){
    // A golden stone arch with a spiral rising inside the doorway.
    c.beginPath();c.moveTo(-6.3,5.1);c.lineTo(-6.3,-.8)
    c.arc(0,-.8,6.3,Math.PI,Math.PI*2);c.lineTo(6.3,5.1)
    c.strokeStyle=brass;c.lineWidth=1.6;c.stroke()
    c.beginPath()
    for(let j=0;j<=40;j++){
      const a=j*.244, r=.24+j*.109
      c.lineTo(r*Math.sin(a),1.2+r*Math.cos(a))
    }
    c.strokeStyle='#ffe593';c.lineWidth=1.35;c.stroke()
    line(c,brass,1.65,-7,5,-5,5)
    line(c,brass,1.65,5,5,7,5)
    glint(c,0,-7,1.9)
    glint(c,0,7,1.15)
  }else{
    line(c,'#426aa3',4,0,-6,-5.5,.2,0,6.5,5.5,.2,0,-6)
    line(c,'#81e8ff',1.7,0,-6,-5.5,.2,0,6.5,5.5,.2,0,-6)
    glint(c,0,.2,3.25)
  }
  shape(c,'#fff7c521',null,-8.7,-8.6,-5.8,-8.6,-6.3,7.2,-8.7,6)
  shape(c,'#15112642',null,5.5,-8.6,8.75,-8.6,8.75,6,6.3,7.3)
  line(c,walnut,3.2,-12,-10,12,-10)
  line(c,brass,1.2,-12,-10.35,12,-10.35)
  for(const x of [-12,12])oval(c,x,-10,1.65,1.65,brass,walnut)
}

function streamers(c,t) {
  // Split school colours hang from the two outer ends of the crossbar.
  for(const side of [-1,1]){
    c.save();c.translate(side*10,-10);c.scale(side,1)
    const swish=1.25*Math.sin(t*3+side), lift=Math.sin(t*3.7+side)
    const base=side<0?'#861e41':'#17284c',orange=side<0?'#f48231':'#ee7626'
    shape(c,base,ink,0,0,9,-.6,10,8,13+swish,19+lift,7+swish,14,4+swish,18+lift,1,8)
    shape(c,orange,null,4.5,0,8.3,.1,9.3,8,11.9+swish,17+lift,7+swish,13.4,5.3,8)
    line(c,pale,.75,1.4,1.3,8.6,.9)
    line(c,walnut,3.1,-.5,-.6,9.4,-1)
    line(c,brass,1.15,0,-1,9.3,-1.4)
    oval(c,9.2,-1.3,1.55,1.55,brass,walnut)
    c.restore()
  }
}

function garden(c) {
  // A raised cedar bed, with two rows of leafy vegetables and red fruit.
  oval(c,1,3,14,6,'#221c2740')
  shape(c,'#8d4f2d',walnut,-14,-1,3,-8,14,-3,14,2,-3,9,-14,4)
  shape(c,'#492b20','#da9555',-14,-1,3,-8,14,-3,-3,4)
  line(c,'#e5a963',1.3,-13,0,-3,5,13,-2)
  for(const [x,y] of [[2,-6],[7,-3],[-4,-3],[1,0],[-9,-1],[-4,2]]) {
    shape(c,'#72bc4c','#285131',x,y,x-4,y-3,x-2,y-4,x,y-3,x+2,y-6,x+3,y-4,x+4,y-4,x+2,y-1)
    line(c,'#cadf6d',.85,x,y-.7,x+1.45,y-3.6)
    if(y>=-1)oval(c,x-1,y-1.3,1.75,1.65,'#ff5940','#713722')
  }
}

function laptop(c) {
  oval(c,1,5,14,3,'#25193255')
  shape(c,'#202338',ink,-10,2,-12,-12,9,-12,10,2)
  shape(c,'#102c3d','#93b0c0',-9,0,-10.3,-10.5,7.7,-10.5,8.5,0)
  line(c,'#61f2ac',1.4,-6.8,-7.8,-4,-5.8,-6.35,-4)
  line(c,'#8bfcee',1.4,-2,-4,1,-4)
  line(c,'#9c7cff',1,3,-8,5,-8)
  shape(c,'#534e6d',ink,-10,1,10,1,14,6,-7,6)
  line(c,'#add6ff',1.05,-7,2.8,9,2.8)
  for(let x=-5;x<11;x+=3)line(c,'#d894ff',.85,x,4,x+1,4)
  line(c,'#78f2d9',1,-6,6,13,6)
}

function shop(c,clan){
  // The bracket attaches to the left beam, leaving the door unobstructed.
  line(c,walnut,3.2,7,-5,7,-13,-6,-13)
  line(c,'#d18d40',1.4,7,-7,7,-13.4,-6,-13.4)
  for(const x of [-3.8,3.8])line(c,ink,1.45,x,-12.5,x,-2)
  if(clan==='mooks')return bagel(c)
  line(c,ink,2.8,2.5,-1,7,-8)
  line(c,pale,1.3,2.5,-1,7,-8)
  oval(c,0,-.8,7.6,3.1,'#d98c2e',ink)
  for(const i of [-4,-1,2])line(c,'#ffe292',1.8,i-1,-1.5,i,-3.5,i+1.5,-3.5,i+2,-1.6)
  shape(c,'#db5546',ink,-8,-.5,8,-.5,5,4,2,6,-3,6,-6,4)
  shape(c,'#fffae1',null,-7,0,7,0,5.8,2.1,-5.7,2.1)
  shape(c,'#fff2a0','#b7721f',-3,-2,-2.5,-5.9,2,-5,1.6,-1.7)
}
function tent(c){
  oval(c,1,3,12,3.1,'#211d2759')
  shape(c,'#be5629',walnut,-4,-9,5,-11,12,.5,3,5)
  shape(c,'#dc7531',null,-3.7,-8.6,4.4,-10.2,9.2,-1.4,1.2,1.8)
  shape(c,'#fbc36c',walnut,-11,2.5,-4,-9,3,5)
  shape(c,ink,null,-8.5,2.5,-4,-5.6,0,3.6)
  shape(c,'#ff8c36',null,-6.6,2.65,-4.2,-1.8,-2.5,3)
  line(c,pale,1.2,-10,1.5,-4,-9,5,-11)
  line(c,walnut,1.35,-3.4,-9.5,-5.4,-12)
  line(c,walnut,1.35,-5,-9,-3,-12)
}

// Bake static heraldry at 3× once per design. Stockpiling houses then adds
// a single blit per visible ornament rather than replaying every paint stroke.
function paint(c,key,artist,clan){
  if(typeof document==='undefined')return artist(c,clan)
  let surface=cache.get(key)
  if(!surface){
    surface=document.createElement('canvas')
    surface.width=surface.height=96
    const ctx=surface.getContext('2d')
    ctx.scale(3,3);ctx.translate(16,16)
    ctx.lineCap='round';ctx.lineJoin='round'
    artist(ctx,clan)
    cache.set(key,surface)
  }
  c.drawImage(surface,-16,-16,32,32)
}

// A small four-bar linkage. The pitman arm stays the same length throughout
// the cycle, with the pump rod following the nose of the walking beam.
function pumpjack(c,t,color){
  const a=t*1.72, dx=10+3.4*Math.cos(a), dy=15+3.4*Math.sin(a)
  const d=Math.hypot(dx,dy)
  const tilt=Math.atan2(dy,dx)-Math.acos((d*d+100-225)/(20*d))
  const x=10*Math.cos(tilt),y=10*Math.sin(tilt)
  oval(c,1,0,18,3,'#211d2770')
  line(c,ink,5,-15,-1,15,-1)
  line(c,'#8e6f50',2,-14,-1.7,14,-1.7)
  line(c,ink,5.3,-6,-2,0,-24,6,-2)
  line(c,'#b5bec4',2,-6,-2,0,-24,6,-2)
  line(c,ink,2.4,-4,-8,3,-12,-2,-15)
  line(c,ink,3.7,-15,-2,-15,-24-y)
  line(c,'#f5d383',1.55,-15,-2,-15,-24-y)
  oval(c,10,-9,6,6,ink)
  oval(c,10,-9,4.4,4.4,color)
  line(c,ink,3.6,x,y-24,dx,dy-24)
  line(c,'#ffcb75',1.6,x,y-24,dx,dy-24)
  oval(c,dx,dy-24,1.65,1.65,brass,ink)
  c.save()
  c.translate(0,-24);c.rotate(tilt)
  line(c,ink,5.6,-13,0,11,0)
  line(c,'#ed782e',3.2,-13,0,11,0)
  line(c,'#ffda77',.95,-13,-1.1,10,-1.1)
  shape(c,'#e1672c',ink,-10,-3,-14,-7,-16,-4,-16,3,-14,7,-10,2)
  line(c,brass,1.2,-14,-5,-15,-3,-15,3)
  oval(c,0,0,2.3,2.3,brass,ink)
  c.restore()
}

export function drawStandard(c,e,color,time=0){
  if(e.progress!==1 || !Object.hasOwn(cloth,e.faction))return
  const clan=e.faction, t=time+(e.id||0)*.53
  if(e.type==='keep'){
    c.save();c.lineCap='round';c.lineJoin='round'
    c.translate(0,-37)
    paint(c,clan,crest,clan)
    if(clan==='josh')streamers(c,t)
    if(clan==='husky'){
      const glow=(Math.sin(t*2.6)+1)*.5
      oval(c,0,.2,6,6,'rgba(131,237,255,'+(.08+.18*glow)+')')
      glint(c,0,.2,2+2*glow)
    }
    if(clan==='burd' && e.age>=2){
      c.translate(42,49)
      pumpjack(c,t,color)
    }
    c.restore()
  }else if(clan==='josh'&&(e.type==='house'||e.type==='workshop')){
    c.save()
    if(e.type==='house'){
      c.translate(16,10)
      paint(c,'garden',garden,clan)
    }else{
      c.translate(-42,-5)
      paint(c,'laptop',laptop,clan)
    }
    c.restore()
  }else if(e.type==='house' && (clan==='mooks'||clan==='mooch'||clan==='husky')){
    c.save();c.lineCap='round';c.lineJoin='round'
    if(clan==='husky'){
      c.translate(16,5)
      paint(c,'tent',tent,clan)
    }else{
      c.translate(-25,-9)
      c.rotate(.035*Math.sin(t*2))
      paint(c,clan+'shop',shop,clan)
    }
    c.restore()
  }
}
