import {drawBagel} from './bagel-art.js'
import {drawArt} from './density.js'
// Each crest is fixed to a detail of the painted façade. Coordinates are
// relative to the ground anchor used by drawSprite and the building atlas.
const ink='#211d27', brass='#ffc953', pale='#fff2c3', walnut='#48291e'
const mounts={
  mooks:[-12,-37,.9],burd:[-2.2,-58.5,.85],mooch:[-16,-44,1.45],
  salmon:[-10,-40,1.4],husky:[-8.3,-35,.57],josh:[-13,-33,.81],davis:[-8.6,-55,1.01]
}
const rainbow=['#b32130','#e36422','#f6bf36','#39945b','#3175b3','#77418c']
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
  if(border){c.strokeStyle=border;c.lineWidth=.74;c.stroke()}
}
function oval(c,x,y,rx,ry,fill,border){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,Math.PI*2)
  c.fillStyle=fill;c.fill()
  if(border){c.strokeStyle=border;c.lineWidth=.74;c.stroke()}
}
function glint(c,x,y,r){
  shape(c,pale,null,x-r,y,x-r*.2,y-r*.24,x,y-1.25*r,x+r*.2,y-r*.24,x+r,y,x+r*.2,y+r*.24,x,y+1.25*r,x-r*.2,y+r*.24)
}

// Shaded wood, metal and woven cloth share a light from the upper left.
function ramp(c,x,y,u,v,...stops){
  const g=c.createLinearGradient(x,y,u,v)
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s))
  return g
}
function shade(c,x,y,rx,ry,density=.76){
  c.save();c.translate(x,y);c.scale(rx,ry)
  const g=c.createRadialGradient(0,0,.1,0,0,1)
  g.addColorStop(0,'rgba(38,19,9,'+density+')')
  g.addColorStop(.6,'rgba(42,21,11,'+density*.55+')')
  g.addColorStop(1,'rgba(42,21,11,0)')
  c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
}
function brasswork(c,y=-7,h=13){
  return ramp(c,-3,y,2,y+h,'#896037','#f4ce79','#fff1ae','#cb9349','#73411f','#e1b061')
}
function medallion(c,r) {
  shade(c,.4,1,r+2,r+2)
  oval(c,.24,.6,r+.4,r+.3,'#5c3623')
  oval(c,0,0,r,r,brasswork(c),walnut)
  oval(c,0,0,r-1.1,r-1.1,ramp(c,-4,-6,4,6,'#211f1c','#375149','#172e27','#766141'))
}
function keyboard(c,x,y,w,h){
  // Ebony sharps cast short shadows over a row of ivory keys.
  c.save();c.translate(x,y)
  const step=w/7
  c.fillStyle=ramp(c,0,-.4,0,h+1,'#5f3422','#251910','#a5592a','#432116')
  c.fillRect(-.5,-.5,w+1,h+1.4)
  const ivory=ramp(c,0,0,0,h,'#9f8461','#f2e2b8','#ffffe7','#c4a474')
  for(let i=0;i<7;i++){
    c.fillStyle=ivory;c.fillRect(i*step,0,step-.13,h)
  }
  for(const i of [1,2,4,5,6]){
    const x=i*step-step*.3
    c.fillStyle='#42241277';c.fillRect(x+.18,.3,step*.69,h*.69)
    c.fillStyle=ramp(c,x,0,x+step*.5,0,'#514036','#241e1a','#15121a')
    c.fillRect(x,0,step*.55,h*.65)
  }
  c.restore()
}
function chip(c){
  shape(c,'#854012',null,-5,2.6,-1,-4.1,5.3,2.4,1,3.5)
  shape(c,ramp(c,-2,-4,1,3,'#fff0a5','#f2bd56','#c58224'),null,-5,2,-1,-4.2,1,-3,5.1,2,1,2.8)
  line(c,'#ffed9e',.48,-4.4,1.5,-1,-3.8,.4,-3.1)
  for(const [x,y] of [[-2,1],[-1,-1.7],[.5,-.1],[2.3,1.2]])oval(c,x,y,.34,.24,'#945223')
}
function piano(c){
  // A small rosewood spinet. A tilted fallboard sits behind the keyboard,
  // between the turned ends of its projecting key bed.
  const frame=ramp(c,-1,-8,1,8,'#8b4e2c','#45201b','#743a24','#2b1614')
  const veneer=ramp(c,-7,-5,7,-5,'#673620','#af6439','#8a482b','#4c2618')
  shade(c,0,7,12,3)
  shape(c,frame,walnut,-10,-6,7,-6,10,-4,10,7,-7,7,-10,5)
  shape(c,veneer,walnut,-10,-6,7,-6,10,-4,-7,-4)
  line(c,'#ebbc77',.64,-7,-4,10,-4)
  shape(c,veneer,'#2f160d',-6,-3,8,-3,9,.4,-5,.4)
  line(c,'#e1a851',.55,-4,-2,7,-2)
  oval(c,1.6,-1.1,.9,.39,'#f4cc78')
  keyboard(c,-5.6,.9,14.8,3.85)
  for(const x of [-6.7,9.85]){
    shape(c,veneer,walnut,x-1.2,-2.8,x,-2.6,x+.33,.43,x+1.6,3.8,x+1.55,5.1,x-.16,5.1,x-1.3,.2)
    line(c,'#daa766',.5,x-.2,-1.1,x+.18,.6,x+1,3.6)
    line(c,'#392016',1.25,x+.42,5,x+.42,8)
  }
  line(c,'#b4713f',.79,-6.2,5.5,11,5.5)
  for(const x of [.15,2.35])line(c,'#d2a151',.73,x,6.4,x+.15,7.4)
}
function crest(c,clan){
  c.transform(1,.09,0,1,0,0)
  const gold=brasswork(c)
  const silver=ramp(c,-3,-6,3,6,'#919ea2','#fff8da','#867b66','#f1e3ba')
  if(clan==='mooks'){
    // A cast circuit board in the arch between the two eagle banners.
    medallion(c,7.35)
    for(const s of [-1,1]){
      line(c,'#80b59a',.53,5.5*s,-2.7,4.8*s,-1.9,4.8*s,2,3.4*s,3.5,3.4*s,4.5)
      oval(c,s*3.4,4.5,.59,.59,gold)
    }
    shade(c,.2,.4,6.4,6.2)
    drawBagel(c,0,-.3,5.35,'sesame')
  }else if(clan==='burd'){
    // A silver fish and gilt hook pinned directly to the existing pennon.
    shade(c,0,1,9,7)
    c.beginPath();c.moveTo(4.8,-6);c.lineTo(4.8,3)
    c.bezierCurveTo(4.8,7.8,-2.5,8.1,-2.5,3.2)
    c.strokeStyle=gold;c.lineWidth=1.15;c.stroke()
    shape(c,gold,null,-2.7,1.1,-.7,4.3,-3.2,4.2)
    shape(c,silver,'#352819',-6.9,-1,-4.4,-3.2,-1,-4,3.4,-2.3,6.5,-4.3,6,-1.3,6.7,1.5,3.6,.1,.4,1.8,-3.4,1)
    shape(c,ramp(c,-2,-4,-2,1,'#385d69','#82a499','#e7ebce'),null,-6.4,-1.1,-4,-3,-1,-3.8,3.6,-2,3.8,-.7,0,.25,-3,.1)
    oval(c,-4.6,-1.55,.63,.63,ink)
    line(c,pale,.39,-2.3,-1.6,-1,-.9,2.8,-1.3)
  }else if(clan==='mooch'){
    // A stitched Pride valance draped along the tiled lintel.
    shade(c,0,1,11,3.9)
    for(let i=0;i<6;i++){
      const y=i*1.02-3.75
      c.beginPath();c.moveTo(-8.7,y);c.quadraticCurveTo(-2,y+2.65,8.7,y)
      c.lineTo(8.7,y+1.2);c.quadraticCurveTo(-2,y+3.85,-8.7,y+1.2)
      c.closePath();c.fillStyle=rainbow[i];c.fill()
    }
    shape(c,ramp(c,-8.5,0,8.5,0,'#29132268','#fff3ba42','#2c141452','#fff0c32b','#46202931','#fff6c855','#250c1059'),null,
      -8.6,-3.7,-2,-2.4,8.6,-3.7,8.6,2.4,0,3.8,-8.6,2.4)
    for(const x of [-8.8,8.8]){
      line(c,gold,.5,x,-3.9,x,3.9)
      oval(c,x,-3.8,.8,.84,gold,walnut)
      shape(c,gold,null,x,2.7,x-.77,5.3,x+.64,5.3)
    }
  }else if(clan==='salmon'){
    // Fit the keyboard into the existing pipe organ frieze, below its lyre.
    shade(c,0,-3.3,4,3.2)
    c.save();c.translate(0,-3.8);c.scale(.58,.58);chip(c);c.restore()
    keyboard(c,-8.5,1.2,8.5,3.15);keyboard(c,0,1.2,8.5,3.15)
    line(c,gold,.42,-9,.6,9,.6)
  }else if(clan==='davis'){
    // Polished grips, shafts and club heads follow the sewn irons.
    for(const s of [-1,1]){
      line(c,'#371b11b0',1.65,-4.9*s,-5.4,3.5*s,3)
      line(c,silver,.96,-4.9*s,-6,3.5*s,2.4)
      line(c,walnut,1.35,-4.9*s,-6,-3.2*s,-4.3)
      line(c,'#d5a264',.56,-4.9*s,-6.3,-3.2*s,-4.6)
      shape(c,gold,'#4a291a',3*s,2.1,5*s,.8,6*s,1.3,6*s,3,4*s,3.4)
    }
    for(const y of [5.6,8]){
      line(c,'#714325',1.8,-4.7,y+.4,0,y-2,4.7,y+.4)
      line(c,gold,1.28,-4.7,y,0,y-2.4,4.7,y)
    }
  }else if(clan==='josh'){
    // A recessed spiral within a weathered arch.
    medallion(c,7.25)
    c.beginPath();c.moveTo(-5,3.8);c.lineTo(-5,-.2)
    c.arc(0,-.2,5,Math.PI,2*Math.PI);c.lineTo(5,3.8)
    c.strokeStyle=gold;c.lineWidth=1.2;c.stroke()
    c.beginPath()
    for(let i=0;i<=40;i++){
      const a=i*.244,r=.13+i*.088
      c.lineTo(r*Math.sin(a),.42+r*Math.cos(a))
    }
    c.strokeStyle=gold;c.lineWidth=1.09;c.stroke()
    for(const s of [-1,1])line(c,gold,1.2,s*4.2,3.65,s*5.6,3.65)
  }else{
    medallion(c,7.9)
    shape(c,'#244673',gold,0,-6,-5.3,.2,0,6.5,5.3,.2)
    shape(c,'#78cfdd',null,0,-5.5,-4.8,.2,0,1)
    shape(c,'#4f95b8',null,0,-5.5,4.8,.2,0,1)
    shape(c,'#bae6de',null,0,1,4.8,.2,0,6)
    glint(c,-1.25,-1.2,1.4)
  }
}
function streamers(c,t){
  // Rival school sashes secured to the two painted parapets.
  for(const side of [-1,1]){
    const x=side<0?-32.3:8.4,y=side<0?-34:-30
    c.save();c.translate(x,y)
    const swish=.53*Math.sin(t*2.7+side)
    shade(c,.4,8,3.6,11)
    const folds=ramp(c,-2,1,2,1,'#392625',side<0?'#a14d57':'#455679',side<0?'#771d39':'#1b3552','#321721')
    shape(c,folds,null,-2,.2,2,.5,2+swish,15,swish,13.6,-2+swish,15)
    line(c,'#de7c39',.86,-.9,.6,-.9+swish,13.3)
    line(c,brasswork(c,-1,2),1,-2.7,0,2.7,.3)
    c.restore()
  }
}

function garden(c) {
  // A raised cedar bed, with two rows of leafy vegetables and red fruit.
  shade(c,1,5,14,7)
  shape(c,'#8d4f2d',walnut,-14,-1,3,-8,14,-3,14,2,-3,9,-14,4)
  shape(c,'#492b20','#da9555',-14,-1,3,-8,14,-3,-3,4)
  line(c,'#e5a963',1.3,-13,0,-3,5,13,-2)
  for(const [x,y] of [[2,-6],[7,-3],[-4,-3],[1,0],[-9,-1],[-4,2]]) {
    shape(c,ramp(c,x-1,y-5,x,y,'#b4cd73','#63873b','#304923'),'#2b441f',x,y,x-4,y-3,x-2,y-4,x,y-3,x+2,y-6,x+3,y-4,x+4,y-4,x+2,y-1)
    line(c,'#cadf6d',.85,x,y-.7,x+1.45,y-3.6)
    if(y>=-1)oval(c,x-1,y-1.3,1.75,1.65,'#ff5940','#713722')
  }
}

function rationCrate(c) {
  // Mortised field chest. The lid and boards share an isometric projection.
  shade(c,1,5,15,6)
  const iron=ramp(c,0,-10,1,8,'#d2c49d','#555748','#c8bc86','#6c6754','#443b32')
  const pine=ramp(c,-11,-5,8,6,'#747744','#575d3a','#8c8c52','#484c2e')
  shape(c,pine,null,-12,-5,1,-10,12,-5,-1,1)
  for(let i=1;i<5;i++){
    const x=i*2.2
    line(c,'#39382a88',.29,-12+x,-5+x*.49,1+x,-10+x*.49)
    line(c,'#d5bb754f',.19,-12+x,-5.3+x*.49,1+x,-10.3+x*.49)
  }
  for(const side of [-1,1]){
    c.save();c.transform(side,side<0?-.46:-.42,0,1,-.4,.15)
    const w=side<0?11.6:12.4
    const oak=side<0?ramp(c,0,0,11,4,'#777549','#a09761','#7c7849'):ramp(c,0,0,13,4,'#41432c','#66643c','#44442b')
    c.fillStyle=oak;c.fillRect(0,0,w,9)
    for(let j=0;j<27;j++){
      const x=j*2.81%7.3,y=(j*2.29)%8.65
      line(c,j%3?'#352b1940':'#fde5ab42',.11,x,y,x+3.4,y+.08)
    }
    for(const y of [0,2,5.2,8.8]){
      line(c,'#3833229e',.43,0,y,w,y)
      line(c,'#ddd39f75',.19,0,y+.26,w,y+.26)
    }
    for(const x of [.64,w-1.4]){
      c.fillStyle=iron;c.fillRect(x,0,1.1,9)
      for(const y of [.7,3,8.1])oval(c,x+.51,y,.24,.29,'#e7d6aa')
    }
    c.fillStyle=iron;c.fillRect(w*.5-1.1,.1,2.2,3)
    line(c,'#55472f',.5,w*.5,1.6,w*.5,2.52)
    if(side===1){
      c.translate(6.1,5.9)
      const points=[]
      for(let j=0;j<10;j++){const a=Math.PI*j/5,r=j%2?1.12:2.6;points.push(r*Math.sin(a),-r*Math.cos(a))}
      shape(c,'#e8d9b2be',null,...points)
    }else{
      for(const y of [4,4.7,6])line(c,'#e8dfbc9c',.34,3.4,y,8,y)
    }
    c.restore()
  }
  for(const d of [1,9.83])line(c,iron,.83,-12+d,-5+d*.46,1+d,-10+d*.46)
}

function laptop(c) {
  shade(c,1,8,15,5)
  for(const x of [-6,11])line(c,walnut,2.8,x,4,x,10)
  shape(c,ramp(c,0,2,0,8,'#c08f51','#864322','#432819'),walnut,-14,1,10,0,15,6,15,8,-10,8,-14,3)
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
  // Fixed iron right-angle bracket and mortised brace at the corner post.
  const iron=ramp(c,-4,-12,5,-3,'#201b15','#705439','#372419','#9b7953')
  line(c,iron,1.48,6,-4,6,-12.2,-3,-12.7)
  line(c,'#c39453',.46,6,-12.7,-3,-13.2)
  line(c,iron,.93,5.9,-7.4,.8,-12.25)
  oval(c,-3.25,-12.65,.89,.96,brasswork(c,-13.4,2),walnut)
  for(const x of [-1.7,1.8]){
    line(c,'#332a20',.75,x,-12.6,x,-4.3)
    for(let i=0;i<5;i++)line(c,'#bd955c',.38,x-.15,-12+i*1.55,x+.15,-11.5+i*1.55)
  }
  shade(c,.8,1.25,6.8,7,.53)
  if(clan==='mooks'){
    c.save();c.transform(.91,.07,0,1,0,0)
    drawBagel(c,0,-.35,5.65,'sesame');c.restore()
    for(const x of [-1.7,1.8])oval(c,x,-4.68,.43,.67,'#debe7f',walnut)
  }else{
    const bronze=ramp(c,-6,-1,6,1,'#53301e','#c58a4d','#eab75d','#704322','#3c2319')
    for(const x of [-1.7,1.8])line(c,iron,.64,x,-5,x*2.7,-.4)
    shape(c,bronze,walnut,-6,-1,6,-1,4,3.7,2,4.5,-2,4.5,-4,3.6)
    oval(c,0,-1,6,2.65,'#844321','#f0cb86')
    for(let j=0;j<5;j++){
      const x=Math.sin(j*4)*2.35
      c.beginPath();c.ellipse(x,-1.4-.22*j,2.7,1.2,j*.17,0,Math.PI*2)
      c.strokeStyle=j%2?'#f8d49a':'#d18a38';c.lineWidth=.9;c.stroke()
    }
    line(c,'#f3c986',.61,-5.5,.1,-3,1.37,1,1.7,4.4,.75)
    line(c,'#5f311b',1.25,1,-2,5.3,-7.3)
    line(c,'#e9be7c',.43,1,-2.3,5.2,-7.6)
  }
}
function tent(c){
  shade(c,1,3,15,5.8)
  shape(c,'#be5629',walnut,-4,-9,5,-11,12,.5,3,5)
  shape(c,ramp(c,-1,-9,4,2,'#e6ac6a','#ba652d','#8e4625'),null,-3.7,-8.6,4.4,-10.2,11.7,.3,3,4.9)
  for(const x of [-3,0,3])line(c,'#83452485',.6,x,-9,x+6,2.5-x*.42)
  shape(c,'#fbc36c',walnut,-11,2.5,-4,-9,3,5)
  shape(c,ink,null,-8.5,2.5,-4,-5.6,0,3.6)
  shape(c,'#ff8c36',null,-6.6,2.65,-4.2,-1.8,-2.5,3)
  line(c,pale,1.2,-10,1.5,-4,-9,5,-11)
  line(c,walnut,1.35,-3.4,-9.5,-5.4,-12)
  line(c,walnut,1.35,-5,-9,-3,-12)
}

// The windmill's right-hand bay sits inside the central yard, leaving the
// entrance and all eight neighboring plots open. Each miniature is anchored
// to the building, independently of the cloth color selected in the lobby.
function millYard(c,clan){
  shade(c,1,9,14.5,5.3,.57)
  shade(c,-1,8.8,11,3.5,.75)
  c.transform(.68,-.095,0,.68,-1.25,2.55)
  // A low timber stand on the apron, with pegged rails and short feet.
  const wood=ramp(c,-8,3,1,12,'#78502d','#bc8b53','#916038','#54321f')
  for(const x of [-11,9]){
    line(c,walnut,2.6,x,7,x,12)
    line(c,'#a67342',.7,x-.8,7,x-.8,11.8)
  }
  shape(c,wood,walnut,-14,4,10,4,14,8,14,10,-10,10,-14,7)
  shape(c,'#9d7145',null,-14,4,10,4,14,8,-10,8)
  for(const x of [-8,-3,2,7])line(c,'#59301c',.43,x,4,x+4,8)
  line(c,'#e2ae71',.7,-10,8,14,8)
  for(const x of [-8,12])oval(c,x,9,.5,.5,'#d1af70')
  const post=(x,y)=>{
    line(c,walnut,2.7,x,y,x,8)
    line(c,'#b88351',1.36,x-.3,y,x-.3,7)
    oval(c,x,y,1.3,.78,'#f1cf93',walnut)
  }
  if(clan==='mooks'){
    // A small batch cools on slatted shelves beside a brass thermostat.
    post(-11,-9);post(9,-10)
    for(const y of [-1,6]){
      for(const x of [-10,-6,-2,2,6])line(c,'#3c2516',.73,x,y-2,x+2,y)
      line(c,walnut,1.89,-12,y,10,y)
      line(c,'#c4915c',.65,-12,y-.58,10,y-.58)
      for(let i=0;i<3;i++){
        const x=i*6.1-8.2
        shade(c,x,y-.7,4,1.22)
        drawBagel(c,x,y-2.86,3.46,['plain','sesame','everything'][i])
      }
    }
    line(c,walnut,1.85,-12,-9.3,10,-10.3)
    line(c,'#e0b578',.65,-12,-9.92,10,-10.92)
    line(c,'#4d8776',.95,7,6,11,5,11,-6)
    oval(c,10,-6,3.6,3.8,brasswork(c,-9,7),walnut)
    oval(c,10,-6,2.69,2.7,'#e0d1a8','#644521')
    line(c,'#904225',.94,9.43,-5,11.3,-7.4)
  }else if(clan==='burd'){
    // The cast net sags between wet pilings behind a hanging silver tuna.
    shape(c,'#183941d6',ink,-11,-9,0,-6,11,-11,11,2,4,7,-6,7,-11,4)
    for(let i=-10;i<=6;i+=4){
      line(c,'#8cb7b4',.8,i,-6,i+4,5)
      line(c,'#e0d4a4',.8,i+4,-6,i,5)
    }
    post(-11,-10);post(11,-12)
    line(c,'#ebce8c',1.5,-11,-9,-1,-6,11,-10)
    shade(c,.66,2,12,6)
    shape(c,ramp(c,0,-4,0,4,'#536d72','#99b8ad','#fff3ce','#7f8271'),ink,-10,0,-6,-4,1,-4,6,-1,10,-5,9,0,10,4,6,1,1,5,-4,4)
    shape(c,'#4a7d89',null,-9,0,-5,-3,1,-3,6,0,0,1)
    shape(c,'#519cc4',ink,-3,-4,1,-7,2,-4)
    oval(c,-5,-.3,1.25,1.25,ink)
  }else if(clan==='mooch'){
    // A wide porcelain bowl with the pasta heaped above its blue rim.
    c.save();c.translate(0,1);c.scale(1.06,1.08)
    shade(c,.8,6.9,13,2.7)
    const china=ramp(c,-12,-1,11,5,'#b2a682','#fff2d2','#fffbee','#c6bb9c','#826d52','#d7c5a3')
    oval(c,0,6,6.5,1.58,china)
    c.beginPath();c.moveTo(-12,-2);c.bezierCurveTo(-10,10,10,10,12,-2);c.closePath()
    c.fillStyle=china;c.fill()
    c.beginPath();c.moveTo(-11,1);c.bezierCurveTo(-7,6,7,6,11,1);c.strokeStyle='#365878';c.lineWidth=.81;c.stroke()
    oval(c,0,-2,12.2,4.55,china)
    oval(c,0,-2.25,11,3.83,'#98421a')
    for(let j=0;j<21;j++){
      const a=Math.sin(j*4.1),x=a*(7-j*.21),y=-1.8-j*.24
      c.beginPath();c.ellipse(x,y,3.35,1.45,a*.57,0,Math.PI*2)
      c.lineWidth=1.46;c.strokeStyle='#9a4817';c.stroke()
      c.lineWidth=1.06;c.strokeStyle=ramp(c,x-2,y-1,x+2,y+1,'#fff6b2','#efad37','#ffdc70');c.stroke()
    }
    for(const [x,y] of [[-4,-5.3],[2.1,-6.8],[5,-3.5],[-.6,-3.6]]){
      const sauce=c.createRadialGradient(x-.6,y-.6,.15,x,y,2.2)
      sauce.addColorStop(0,'#ffaf59');sauce.addColorStop(.38,'#cc3915');sauce.addColorStop(1,'#681f12')
      oval(c,x,y,2.2,1.85,sauce)
    }
    for(const a of [-.55,.72]){
      c.save();c.translate(.6,-7.6);c.rotate(a)
      oval(c,0,-1.5,1.1,2.3,'#527632')
      line(c,'#b1bc66',.31,0,0,0,-3.3);c.restore()
    }
    for(const x of [-8,-6.7]){
      c.beginPath();c.moveTo(x,-3);c.bezierCurveTo(x+3,0,x-1,1,x+2.8,4.5)
      c.lineWidth=1;c.strokeStyle='#c7852d';c.stroke();c.lineWidth=.62;c.strokeStyle='#ffdc75';c.stroke()
    }
    c.restore()
  }else if(clan==='salmon'){
    // A sack of fresh chips tucked behind the mill's miniature piano.
    c.save();c.translate(-4,-2.2);c.scale(.79,.81)
    const linen=ramp(c,-9,1,8,0,'#8f6335','#c6a16e','#efcd97','#cd9c5c','#906538','#674123')
    c.beginPath();c.moveTo(-5,-7);c.lineTo(5,-7)
    c.bezierCurveTo(3,-4,12,-2,9.7,6)
    c.bezierCurveTo(7,9,-6,9,-9,6)
    c.bezierCurveTo(-10,-2,-3,-3,-5,-7)
    c.fillStyle=linen;c.fill();c.strokeStyle=walnut;c.lineWidth=.69;c.stroke()
    for(const x of [-3,-1,2,3])line(c,'#8a532949',.7,x,-5,x*1.73,.1)
    line(c,'#51361c',1.9,-4.6,-5.2,0,-4.8,5.2,-5.1)
    line(c,'#ebc996',.72,-4.6,-5.66,0,-5.3,5.2,-5.52)
    oval(c,0,-7.6,6.25,2.4,'#673414','#c59663')
    for(const [x,y,a] of [[-2.8,-9,-.39],[2.5,-8.9,.45],[.6,-7.75,-.26]]){
      c.save();c.translate(x,y);c.rotate(a);c.scale(.73,.67);chip(c);c.restore()
    }
    c.restore()
    c.save();c.translate(2,1);piano(c);c.restore()
  }else if(clan==='husky'){
    // A fan of illustrated spell cards in a low walnut stand.
    shade(c,0,6,14,3.7)
    for(const [x,y,a,edge] of [[-6,-1,-.46,'#285440'],[6,-.8,.45,'#903a23'],[0,-2.35,-.04,'#275577']]){
      c.save();c.translate(x,y);c.rotate(a)
      const gilt=brasswork(c,-9,17)
      c.fillStyle='#412921';c.fillRect(-5.55,-8.9,11.55,17.45)
      c.fillStyle=gilt;c.fillRect(-5.8,-9,11.25,16.6)
      c.fillStyle=edge;c.fillRect(-5.25,-8.45,10.15,15.43)
      c.fillStyle='#ecd499';c.fillRect(-4.5,-7.9,8.65,1.08)
      c.fillStyle=ramp(c,0,-6,0,2,'#253055','#bf7570','#f7c685','#406276')
      c.fillRect(-4.45,-6.3,8.55,7.45)
      oval(c,1.14,-4.4,1.19,1.19,'#fff4cf')
      shape(c,'#34324a',null,-4.45,.85,-4.45,-1.2,-2.2,-4.2,.3,-1.65,2,-2.7,4.1,-.38,4.1,.85)
      shape(c,'#fff0d5',null,-3.6,-2.3,-2.2,-4.2,-.55,-2.55,-1.74,-2.9,-2.37,-2.51)
      c.fillStyle='#ecdcb5';c.fillRect(-4.45,1.68,8.55,4.14)
      for(let n=0;n<3;n++)line(c,'#725739',.36,-3.85,2.6+n*.97,3.4-n*.8,2.6+n*.97)
      oval(c,3.7,-7.38,.64,.64,'#fff6bd');c.restore()
    }
    shape(c,brasswork(c,5,5),null,-12,5,12,5,11,8,-11,8)
    line(c,'#6c3e25',1.1,-11.7,6.85,11.65,6.85)
  }else if(clan==='davis'){
    // A leather golf bag with three steel clubs and a dimpled ball on the turf.
    shade(c,0,6.8,14.5,3.6)
    oval(c,0,5,13.5,3.2,ramp(c,-9,3,7,6,'#bac384','#7c8b4c','#506132'))
    c.save();c.translate(-3,-.6);c.rotate(.24)
    const leather=ramp(c,-5,0,5,0,'#452519','#a55a2b','#d8975b','#854621','#3e2418')
    const steel=ramp(c,-3,-12,4,-9,'#5c6768','#f6f5e6','#92826e','#eee6ca')
    c.fillStyle=leather;c.fillRect(-4,-5,8,12)
    oval(c,0,-5,4.25,1.67,'#3e241b',leather)
    for(const [x,y] of [[-2,-12],[1,-14],[2.1,-10]]){
      line(c,'#584531',.95,x,-4,x*1.65,y)
      line(c,'#e5e1c5',.47,x-.28,-4,x*1.65-.28,y)
      oval(c,x*1.65-1.18,y,2.19,1.12,steel)
    }
    for(const y of [-3.2,4,6.4])line(c,brasswork(c,y,1.7),1,-4,y,0,y+.52,4,y)
    c.restore()
    shade(c,6,6.1,5,1.39)
    const ball=c.createRadialGradient(4,1.3,.1,5.6,2.8,3.8)
    ball.addColorStop(0,'#fffef2');ball.addColorStop(.58,'#eee9d4');ball.addColorStop(1,'#848277')
    oval(c,5.6,2.8,3.8,3.8,ball)
    for(let j=0;j<24;j++){
      const a=j*2.4,r=Math.sqrt(j)*.68
      oval(c,5.6+Math.cos(a)*r,2.8+Math.sin(a)*r,.26,.21,'#5e5b5b56')
    }
  }else{
    // A muddy little surveyor has just crossed the chalked property line.
    shape(c,'#bc772d',ink,-13,-8,7,-12,13,6,-7,11)
    shape(c,'#223c4b',walnut,-11,-7,6,-10,11,5,-6,9)
    line(c,'#72aaba',.9,-8,-1,4,-4,6,4)
    line(c,'#f1f8dc',1.45,-7,6,8,-6)
    line(c,'#f1f8dc',1.1,-9,4,-5,8)
    for(const [x,y] of [[-4,-3],[4,2]]){
      oval(c,x,y+1.8,3.1,2.4,brass,walnut)
      for(const [dx,dy] of [[-3,-1.2],[0,-2.7],[3,-1.2]])oval(c,x+dx,y+dy,1.65,1.85,pale,walnut)
    }
  }
  // Patina and grain are baked once. No game clock or simulation RNG.
  if(typeof document==='undefined')return
  c.globalCompositeOperation='source-atop'
  const finish=c.createLinearGradient(0,-12,6,9)
  finish.addColorStop(0,'#ffda8b40')
  finish.addColorStop(.55,'#96511514')
  finish.addColorStop(1,'#32151257')
  c.fillStyle=finish;c.fillRect(-16,-15,32,30)
  for(let i=1;i<=260;i++){
    const u=((i*377)%503)/16-15.5,v=((i*i*173)%431)/16-13
    c.fillStyle=i%2?'#fff9dd45':'#412d1966'
    c.fillRect(u,v,.96,.66)
  }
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
  drawArt(c,surface,-16,-16,32,32)
}

// A small four-bar linkage. The pitman arm stays the same length throughout
// the cycle, with the pump rod following the nose of the walking beam.
function pumpjack(c,t,color){
  const a=t*1.72, dx=10+3.4*Math.cos(a), dy=15+3.4*Math.sin(a)
  const d=Math.hypot(dx,dy)
  const tilt=Math.atan2(dy,dx)-Math.acos((d*d+100-225)/(20*d))
  const x=10*Math.cos(tilt),y=10*Math.sin(tilt)
  const iron=ramp(c,-4,-23,1,-2,'#c9bba0','#575751','#cab694','#463f32')
  const copper=ramp(c,-7,-4,-7,5,'#6a351c','#c88145','#9b5227','#482414')
  const bolt=(x,y,r)=>{
    oval(c,x,y,r,r,'#735537','#3a2319')
    oval(c,x-.13*r,y-.19*r,r*.7,r*.73,'#bc9259')
    line(c,'#f8dda3',.55,x-r*.46,y-r*.35,x+.1*r,y-r*.5)
  }
  shade(c,0,-.4,22,5,.81)
  shape(c,'#53311e','#362218',-17,-3,14,-3.7,18,-1,18,1,-14,2,-17,.5)
  shape(c,'#af7848',null,-17,-3,14,-3.7,18,-1,-14,.2)
  line(c,'#d3ac78',.64,-14,.2,18,-1)
  for(const i of [-12,-7,-2,3,8,13])line(c,'#734228',.44,i,-.4,i-2.4,-2.8)
  line(c,'#41382e',3.8,-6,-1,0,-24,6,-1)
  line(c,iron,2.3,-6,-1,0,-24,6,-1)
  line(c,'#503322',1.63,-4,-7,3,-13,-2,-16)
  line(c,'#d7a66d',.61,-4,-7.5,3,-13.4,-2,-16.5)
  line(c,'#49311e',1.85,-15,-2,-15,-24-y)
  line(c,'#ccb682',.85,-15.25,-2,-15.25,-24-y)
  line(c,'#714225',3.4,-15,-2,-15,-6)
  line(c,'#cca167',1.35,-15.6,-2,-15.6,-6)
  oval(c,10,-9,6,6,iron,walnut)
  oval(c,10,-9,4.7,4.7,color,'#b38351')
  oval(c,10,-9,4.35,4.35,'#382916c7')
  for(let i=0;i<6;i++){
    const angle=a+i*Math.PI/3
    line(c,'#bcb39b',.99,10,-9,10+4.5*Math.cos(angle),-9+4.5*Math.sin(angle))
  }
  bolt(10,-9,1.65)
  line(c,'#483728',2.9,x,y-24,dx,dy-24)
  line(c,iron,1.7,x-.22,y-24,dx-.22,dy-24)
  bolt(dx,dy-24,1.45)
  c.save()
  c.translate(0,-24);c.rotate(tilt)
  shape(c,copper,walnut,-14,-2.2,11,-1.9,11,1.9,-14,2.2)
  line(c,'#e9b96c',.75,-13,-1.54,10.6,-1.38)
  line(c,'#603818',.64,-11,.9,9,.84)
  shape(c,copper,walnut,-10,-2.4,-14,-7,-16,-4,-16,3,-14,7,-10,2)
  line(c,'#d4aa66',.8,-13.6,-5.6,-15,-3.8,-15,3,-13.8,5.7)
  bolt(-12.45,0,1);bolt(9.84,0,1.2);bolt(0,0,2.2)
  c.restore()
}

export function drawStandard(c,e,color,time=0){
  if(e.progress!==1 || !Object.hasOwn(mounts,e.faction))return
  const clan=e.faction, t=time+(e.id||0)*.53
  if(e.type==='mill'){
    c.save();c.translate(24,-3)
    paint(c,clan+'mill',millYard,clan)
    c.restore()
  }else if(e.type==='keep'){
    c.save();c.lineCap='round';c.lineJoin='round'
    const tower=e.standardMount==='landmark'
    const [x,y,s]=tower?[0,-37,1]:mounts[clan]
    c.save();c.translate(x,y);c.scale(s,s)
    paint(c,clan,crest,clan)
    if(clan==='husky'){
      const glow=(Math.sin(t*2.6)+1)*.5
      oval(c,0,.2,5.7,5.7,'rgba(131,237,255,'+(.03+.12*glow)+')')
      glint(c,-.75,-.5,1.2+1.4*glow)
    }
    c.restore()
    if(!tower&&clan==='josh')streamers(c,t)
    if(!tower&&clan==='burd' && e.age>=2){
      c.translate(47,10);c.transform(.83,-.07,0,.83,0,0)
      pumpjack(c,t,color)
    }
    c.restore()
  }else if(clan==='davis'&&e.type==='house'){
    c.save();c.translate(19,4);c.scale(.69,.69)
    paint(c,'ration',rationCrate,clan)
    c.restore()
  }else if(clan==='josh'&&(e.type==='house'||e.type==='workshop')){
    c.save()
    if(e.type==='house'){
      c.translate(16,6);c.scale(.74,.74)
      paint(c,'garden',garden,clan)
    }else{
      c.translate(-45,1);c.scale(.58,.58)
      paint(c,'laptop',laptop,clan)
    }
    c.restore()
  }else if(e.type==='house' && (clan==='mooks'||clan==='mooch'||clan==='husky')){
    c.save();c.lineCap='round';c.lineJoin='round'
    if(clan==='husky'){
      c.translate(17,5);c.scale(.71,.71)
      paint(c,'tent',tent,clan)
    }else{
      c.translate(clan==='mooks'?-27:-24,-11)
      paint(c,clan+'shop',shop,clan)
    }
    c.restore()
  }
}
