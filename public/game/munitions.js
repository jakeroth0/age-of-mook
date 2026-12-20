// Reusable heraldic shapes and special ammunition shared with the roster.
const { PI, cos, sin, atan2 } = Math
const TAU=2*PI, ink='#202034', ivory='#fff7d8', gold='#ffd365'

export function oval(c,x,y,w,h,fill,outline,width=1.4) {
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
}
export function line(c,color,width,...v) {
  c.beginPath();c.moveTo(v[0],v[1])
  for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1])
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
export function shape(c,fill,outline,...v) {
  c.beginPath();c.moveTo(v[0],v[1])
  for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1])
  c.closePath();c.fillStyle=fill;c.fill()
  if(outline){c.strokeStyle=outline;c.lineWidth=1.5;c.stroke()}
}
export function glint(c,x,y,r,fill=ivory) {
  shape(c,fill,null,x-r,y,x-r*.2,y-r*.24,x,y-r*1.3,x+r*.2,y-r*.24,x+r,y,x+r*.2,y+r*.24,x,y+r*1.3,x-r*.2,y+r*.24)
}

export function note(c,fill) {
  line(c,ink,4.5,-3,5,-3,-5,6,-8,6,2)
  line(c,fill,2.1,-3,5,-3,-5,6,-8,6,2)
  line(c,fill,2,-3,-3.5,6,-6.5)
  oval(c,-5,5,3.5,2.6,fill,ink)
  oval(c,4,2,3.5,2.6,fill,ink)
}

function peanut(c) {
  oval(c,-2.4,0,3.6,3.5,'#e7ae51','#73442c')
  oval(c,2.4,0,3.6,3.5,'#e7ae51','#73442c')
  line(c,'#f7ca74',4,-2,0,2,0)
  for(let x=-3;x<=3;x+=3)line(c,'#ab6228',.9,x-.6,-1.5,x+.6,1.5)
  line(c,ivory,1,-4,-1.5,3,-1.5)
}
function golfBall(c,t) {
  // The dimples spin while the sunlit portion stays on the top left.
  oval(c,0,0,7.1,7.1,'#9b9b8e','#4c3c2a',1.15)
  oval(c,-.9,-1,6.25,6.1,'#ebe9d5')
  oval(c,-2.2,-2.3,4.3,4.1,'#fffdf2')
  c.rotate(t*TAU*1.35)
  for(let j=0;j<8;j++){
    c.rotate(TAU/8)
    oval(c,4.95,0,.63,.94,'#5c594e87')
    if(j%2===0)oval(c,2.12,1,.81,.83,'#645e5075')
  }
}
export function card(c,n) {
  shape(c,n%2?'#553c96':'#1b6384',gold,-5,-7,5,-7,5,7,-5,7)
  line(c,'#ffe2a0',.75,-3.2,-5,3.2,-5,3.2,5,-3.2,5,-3.2,-5)
  glint(c,0,0,2.9,n%2?'#f0a4ff':'#90ffff')
}
function disc(c,t) {
  c.rotate(-.36+.22*sin(TAU*t))
  c.scale(1,.69+.13*sin(TAU*t))
  oval(c,0,0,10.8,10.8,'#d4eaff','#493a88',2.2)
  c.rotate(TAU*t*2)
  const spectrum=['#65f4ff','#61a0ff','#b986ff','#ff91ca','#ffe36f','#a3ffb6']
  for(let j=0;j<6;j++) {
    c.beginPath();c.arc(0,0,6.6,0,.87)
    c.strokeStyle=spectrum[j];c.lineWidth=6.8;c.stroke()
    c.rotate(TAU/6)
  }
  line(c,'#ffffffe6',2.2,-8,-5,8,5)
  oval(c,0,0,3.2,3.2,'#284876','#fff',1.6)
  glint(c,7,-7,4,'#ffffff')
}
function boulder(c,t) {
  c.rotate(t*TAU*1.35)
  shape(c,'#565666',ink,-12,-2,-6,-10,4,-11,11,-5,12,4,5,11,-6,9,-11,4)
  shape(c,'#85889c',null,-10,-2,-5,-9,4,-10,8,-4,0,5,-6,4)
  shape(c,'#a7bd8e',null,-10,-2,-6,-10,5,-11,9,-6,5,-7,3,-4,-5,-6)
  line(c,'#d6d9ce',1.5,-9,-2,-5,-7,0,-6)
  line(c,'#363342',1.7,8,-2,5,3,2,4,4,8)
  // A bedroll tied across the rock with two leather straps.
  c.rotate(-.5)
  line(c,ink,8,-6,1,6,1)
  line(c,'#e39247',5.3,-6,1,6,1)
  for(const x of [-3,3])line(c,'#854123',2,x,-2,x,4)
  oval(c,6,1,1.9,2.5,'#f0c383','#884722',1)
}
function crag(c,t) {
  c.rotate(TAU*t*1.18)
  oval(c,0,0,17,17,'#ff9f3555')
  shape(c,'#403542',ink,-13,-5,-5,-12,5,-11,13,-5,12,6,4,12,-7,10,-12,3)
  shape(c,'#75606a',null,-11,-4,-4,-11,4,-10,8,-6,-3,1,-9,3)
  shape(c,'#261e2d',null,6,-5,12,-4,10,5,3,11,-5,9,1,4)
  for(const [col,w] of [['#eb561f',4],['#ffd84c',2],['#ffffce',.8]]) {
    line(c,col,w,-10,-6,-2,-4,-3,2,4,5,3,10)
    line(c,col,w,-3,2,6,-2,5,-6,10,-7)
    line(c,col,w,-3,2,-9,3,-8,8)
  }
  glint(c,-2,1,4+2*sin(t*21))
}

function cookie(c,t) {
  const bite=.08+.49*(.5-.5*cos(t*TAU*3))
  c.beginPath();c.moveTo(0,0)
  for(let i=0;i<=20;i++) {
    const a=bite+(TAU-2*bite)*i/20
    const r=10.8+.67*sin(i*2.4)+.42*cos(i*1.2)
    c.lineTo(r*cos(a),r*sin(a))
  }
  c.closePath()
  c.fillStyle='#f3af4e';c.fill();c.strokeStyle='#532e28';c.lineWidth=2;c.stroke()
  line(c,'#ffda87',2,-8,-2,-6,-6,-1,-8)
  for(const [x,y] of [[-3,-5],[-7,1],[-3,6],[3,6]])oval(c,x,y,1.7,1.45,'#63312b')
  oval(c,3,-5,2.6,2.8,ivory,'#753724',1)
  oval(c,4,-5,1.45,1.75,ink)
  oval(c,13+6*bite,0,1.9,1.6,'#ffe591','#6e4028',.9)
}
export function drawHook(c,p,dx,dy) {
  const t=Math.min(1,p/.43,(1-p)/.26)
  const x=t*dx,y=t*(dy-36)-15*(1-t)-32*t*(1-t)
  const lift=sin(PI*t)*16
  const slack=10*(1-t)+5*cos(p*TAU*2)
  c.beginPath();c.moveTo(0,-15)
  c.quadraticCurveTo(x*.5,(y-15)*.5+slack-lift,x,y)
  c.strokeStyle='#4c2d24';c.lineWidth=3.8;c.stroke()
  c.strokeStyle='#f4b85a';c.lineWidth=2;c.stroke()
  c.translate(x,y);c.rotate(atan2(dy-20,dx)-.4)
  c.beginPath();c.moveTo(-2,-5);c.lineTo(4,-5)
  c.bezierCurveTo(12,-5,11,5,5,5);c.lineTo(-5,3)
  c.bezierCurveTo(-10,2,-9,-5,-5,-5);c.lineTo(-2,-5)
  c.strokeStyle=ink;c.lineWidth=4.2;c.stroke()
  c.strokeStyle='#c9ebff';c.lineWidth=2.1;c.stroke()
  line(c,'#cc6236',3.8,0,4,4,5)
  if(t===1)glint(c,8,0,6*sin((p-.43)*PI/.31),ivory)
}
// The flight path, depth, muzzle, trail and contact are shared by all clans.
// Preserve the little clan-specific payload at the heart of each shot.
export function drawPayload(c,type,t) {
  c.save()
  if(type==='bagel') {
    c.rotate(t*TAU*1.5)
    const dough=c.createLinearGradient(-6,-7,6,6)
    dough.addColorStop(0,'#fff0be');dough.addColorStop(.35,'#ecaa4a')
    dough.addColorStop(1,'#874221')
    for(const [width,color] of [[7,'#633422'],[5.5,dough]]) {
      c.beginPath();c.arc(0,0,5.7,0,TAU)
      c.lineWidth=width;c.strokeStyle=color;c.stroke()
    }
    for(let i=0;i<15;i++){
      c.rotate(2.4);oval(c,5.8+sin(i*2)*1.2,0,.86,.49,ivory)
    }
  } else if(type==='pulse') {
    shape(c,'#fff4ab','#196f80',-5,1,1,-5,0,-1,7,-1,-1,5,0,1)
  } else if(type==='disc') {
    c.scale(.65,.65);disc(c,t)
  } else if(type==='note') {
    c.rotate(.21*sin(t*8));c.scale(.63,.63);note(c,'#ffb8ee')
  } else if(type==='cookie') {
    c.scale(.65,.65);cookie(c,t)
  } else if(type==='golf') {
    golfBall(c,t)
  } else if(type==='boulder') {
    c.scale(.73,.73);boulder(c,t)
  } else if(type==='crag') {
    c.scale(.72,.72);crag(c,t)
  } else if(type==='peanut'){
    c.rotate(t*TAU*2);c.scale(.66,.66);peanut(c)
  }
  c.restore()
}
