// Draw in local, projected world pixels. The world renderer supplies visibility,
// origin and destination. Return false to keep the shared power animation.
const { PI, cos, sin, atan2, hypot } = Math
const TAU=2*PI, ink='#202034', ivory='#fff7d8', gold='#ffd365'
const shots=new Set(['note','disc','boulder','cookie','round','rope','pulse','crag'])
const accents=new Set(['mooks','mooch','salmon','husky'])
export function drawClanEffect(c,fx,color,progress,dx=0,dy=0) {
  const shot=shots.has(fx.type)
  const handled=shot||fx.type==='josh'
  const charging=fx.type==='hit'&&fx.charge
  if(progress<0||progress>=1||(!handled&&!charging&&!accents.has(fx.type)))return handled
  c.save()
  c.lineJoin='round';c.lineCap='round'
  if(shot)projectile(c,fx,color,progress,dx,dy)
  else if(fx.type==='josh')coconutCharge(c,fx,color,progress)
  else if(charging) {
    // A rider's bonus strike leaves three streaks behind the shared hit.
    c.translate(dx,dy-14);c.rotate(atan2(dy,dx))
    c.globalAlpha*=1-progress
    for(let j=-1;j<=1;j++) {
      const x=progress*23
      line(c,color,4,x-38,j*7,x-6,j*4)
      line(c,ivory,1.6,x-32,j*7,x-3,j*4)
      glint(c,x+3,j*(7+progress*15),4,gold)
    }
  }
  else accent(c,fx,progress)
  c.restore()
  return handled
}

function oval(c,x,y,w,h,fill,outline,width=1.4) {
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU)
  if(fill){c.fillStyle=fill;c.fill()}
  if(outline){c.strokeStyle=outline;c.lineWidth=width;c.stroke()}
}
function line(c,color,width,...v) {
  c.beginPath();c.moveTo(v[0],v[1])
  for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1])
  c.strokeStyle=color;c.lineWidth=width;c.stroke()
}
function shape(c,fill,outline,...v) {
  c.beginPath();c.moveTo(v[0],v[1])
  for(let j=2;j<v.length;j+=2)c.lineTo(v[j],v[j+1])
  c.closePath();c.fillStyle=fill;c.fill()
  if(outline){c.strokeStyle=outline;c.lineWidth=1.5;c.stroke()}
}
function glint(c,x,y,r,fill=ivory) {
  shape(c,fill,null,x-r,y,x-r*.2,y-r*.24,x,y-r*1.3,x+r*.2,y-r*.24,x+r,y,x+r*.2,y+r*.24,x,y+r*1.3,x-r*.2,y+r*.24)
}

// Tiny sparks at the feet, leaving a longer pair of streaks while moving.
export function drawHaste(c,e,t) {
  const phase=t*1.5+(e.id||0)*.31
  const span=e.type==='siege'?26:e.type==='rider'||e.type==='scout'?17:11
  c.save()
  if(e.flip)c.scale(-1,1)
  for(let j=0;j<3;j++){
    const f=(phase+j/3)%1
    const x=e.moving?-span*(.67+f*1.25):cos(TAU*f)*span
    const y=-2-9*f+sin(phase*4+j)*3
    const pulse=sin(f*PI)
    if(e.moving)line(c,'#ffde7688',1.5,x,y,x+10*pulse,y)
    glint(c,x,y,3*pulse,j===1?'#94ffbe':'#fff2a0')
  }
  c.restore()
}

function note(c,fill) {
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
function card(c,n) {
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
function rope(c,p,dx,dy) {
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
function impact(c,type,p,heavy,r,color) {
  c.globalAlpha*=1-p*p
  const hue=type==='disc'||type==='pulse'?'#77f6ff':type==='note'?'#ffa7f2':gold
  if(heavy) {
    oval(c,0,0,r*p,r*p*.515,'#ffd97020',hue,2.6)
    for(let j=0;j<8;j++) {
      const a=j*TAU/8+.15,d=(.14+p*.62)*r
      const x=cos(a)*d,y=sin(a)*d*.515
      oval(c,x*.71,y*.71-5*p,4+8*p,3+5*p,type==='crag'?'#633e3c92':'#ead2a571')
      c.save();c.translate(x,y-4-(j%2?18:25)*sin(PI*p));c.rotate(a+p*6)
      if(type==='boulder')peanut(c)
      else if(type==='crag') {
        shape(c,'#4d3944','#ff8b2e',-4,-2,2,-5,5,2,-2,4)
        line(c,gold,1.5,-3,-1,1,0,1,3)
      }
      else oval(c,0,0,2.4+j%2,2,j%2?'#b15b31':'#ffbe56','#683624',1)
      c.restore()
    }
  } else if(type==='disc') {
    c.save();c.translate(-13*p,-14-18*p);c.rotate(p*4);peanut(c);c.restore()
  } else if(type==='note') {
    c.save();c.translate(11*p,-14-16*p);c.scale(.7,.7);note(c,color);c.restore()
  }
  const radius=(heavy?24:14)*(1-p)
  glint(c,0,-13,radius,hue);glint(c,0,-13,radius*.56,ivory)
}

function projectile(c,fx,color,p,dx,dy) {
  const type=fx.type
  if(type==='rope'){rope(c,p,dx,dy);return}
  const heavy=type==='boulder'||type==='cookie'||type==='crag'
  const flight=heavy ? .67 : type==='round' ? .59 : .77
  if(type==='round'&&p<.74) {
    c.save();c.globalAlpha*=1-p/.74
    for(let i=0;i<4;i++)oval(c,(i-1.5)*p*8,-17-(12+5*i)*p,3+6*p,3+5*p,'#e3d9caaf')
    glint(c,0,-17,11*Math.max(0,1-4*p),'#fff2a6');c.restore()
  }
  if(p>=flight) {
    c.translate(dx,dy)
    impact(c,type,(p-flight)/(1-flight),heavy,(fx.radius||1.5)*46.66,color)
    return
  }
  const t=p/flight
  const height=type==='crag'?46:heavy?31:18
  const arc=heavy?74:type==='round'?2:type==='pulse'?7:24
  const z=height+(12-height)*t+4*arc*t*(1-t)
  const angle=atan2(dy+height-12+4*arc*(2*t-1),dx)
  oval(c,dx*t,dy*t,heavy?9:4,heavy?3.8:1.8,'#1e283749')
  if(type==='crag') {
    // Each puff starts on the rock's earlier trajectory, then drifts up.
    for(let i=7;i>0;i--) {
      const k=t-i*.028
      if(k<0)continue
      const x=dx*k+sin(i*2+t*17)*2
      const y=dy*k-height-(12-height)*k-4*arc*k*(1-k)-i*1.4
      oval(c,x,y,10-i*.5,9-i*.32,i<=2?'#ff883581':i<5?'#52334891':'#41384359')
      glint(c,x+cos(i*4)*7,y-4,3-.24*i,i%2?gold:'#ff812c')
    }
    c.translate(dx*t,dy*t-z)
    crag(c,t)
    return
  }
  c.translate(dx*t,dy*t-z)
  c.save();c.rotate(angle)
  // Short tails follow the tangent to the projectile's ballistic arc.
  const tail=Math.min(27,hypot(dx,dy)*t)
  if(type==='pulse') {
    line(c,'#116686',5,-tail,0,-tail*.71,0,-tail*.55,-5,-tail*.32,-5,-tail*.24,0,0,0)
    line(c,'#8bfbff',2,-tail,0,-tail*.71,0,-tail*.55,-5,-tail*.32,-5,-tail*.24,0,0,0)
    oval(c,-tail,0,2.5,2.5,'#c2ffff')
    shape(c,'#ffee5f',ink,-7,1,1,-6,0,-2,9,-2,-1,6,0,1)
    glint(c,7,-2,3+sin(t*19))
  } else if(type==='round') {
    line(c,'#ffb34f87',4,-tail,0,0,0);line(c,ivory,1,-tail,0,0,0)
    oval(c,0,0,3.7,3.7,'#484859','#2c1e25')
    oval(c,1,-1,1.5,1.3,'#ffdc8f')
  } else if(type==='note') {
    for(let j=-1;j<=1;j++)line(c,'#fff1b4b0',1.2,-tail,j*3+2*sin(t*9),-tail/2,j*3-2*sin(t*9),0,j*3)
  } else if(type==='disc') {
    c.save();c.translate(-tail*.95,4*sin(t*TAU));c.rotate(t*8);c.scale(.7,.7)
    card(c,1);c.restore()
    c.save();c.translate(-tail*.55,-6*cos(t*TAU));c.rotate(t*9);c.scale(.8,.8)
    peanut(c);c.restore()
  } else {
    for(let i=1;i<=3;i++)oval(c,-tail*i*.52,sin(i+t*8)*3,4-i*.62,3-i*.5,type==='cookie'?'#efb46e':'#988873aa')
    if(type==='cookie')cookie(c,t)
  }
  c.restore()
  if(type==='disc')disc(c,t)
  if(type==='boulder')boulder(c,t)
  if(type==='note'){c.rotate(.25*sin(t*8));note(c,'#ffb8ee')}
}

// Additional motion sits underneath the larger shared spell illustration.
function accent(c,fx,p) {
  const r=46.66*(fx.radius||4)
  c.globalAlpha*=Math.min(1,p*9,(1-p)*4)
  if(fx.type==='mooks') {
    // Three expanding pressure fronts behind the electrical discharge.
    for(let i=0;i<3;i++) {
      const f=(p-i*.105)/.79
      if(f<=0||f>=1)continue
      const d=r*(.09+.89*f)
      c.save();c.globalAlpha*=1-f
      oval(c,0,-12*(1-f),d,d*.515,null,i%2?'#65ffcb':ivory,3.5)
      c.restore()
    }
    for(let i=0;i<6;i++) {
      const f=(p*1.25+i*.157)%1
      const x=sin(i*5+f)*r*.3,y=-20-f*r*.45
      oval(c,x,y,3+5*f,3+5*f,'#8afbc230','#a3ffda',1.2)
      oval(c,x-2,y-2,1.4,1.4,ivory)
    }
  } else if(fx.type==='mooch') {
    const rainbow=['#ff666a','#ffac53','#ffec7c','#6df8bf','#65b8ff','#ce93ff']
    c.scale(1,.64)
    for(let i=0;i<rainbow.length;i++) {
      c.beginPath()
      c.arc(0,0,r*.94-i*4,PI+.08,PI+.08+(PI-.16)*Math.min(1,p*3))
      c.strokeStyle=rainbow[i];c.lineWidth=4.5;c.stroke()
    }
  } else {
    const cards=fx.type==='husky'
    for(let i=0;i<8;i++) {
      const a=TAU*i/8+p*(cards?2.85:1.35)
      const d=r*(cards ? .78 : .88)*Math.min(1,.45+p*3)
      c.save()
      c.translate(d*cos(a),d*sin(a)*.515-10-6*sin(a+p*12))
      c.rotate(cards?a+PI/2:sin(a*2)*.32)
      if(cards) { c.scale(1.3,1.3);card(c,i) }
      else note(c,i%2?ivory:'#ffb6ee')
      c.restore()
    }
  }
}

function coconut(c) {
  // Open shell with a white flesh rim, golden straw and two palm leaves.
  oval(c,0,0,12,10.5,'#713821','#382124',1.9)
  oval(c,-2,1,9,8,'#a25d31')
  line(c,'#cd864e',1.5,-8,0,-6,4,-3,6)
  line(c,'#73391f',1.35,6,0,5,5,2,8)
  oval(c,0,-4,11.6,5.5,'#fffde0','#552c25')
  oval(c,0,-4,8.7,3.25,'#80e0cb')
  line(c,ivory,1.5,-5,-4,-2,-5,2,-5)
  line(c,'#864430',3.5,3,-5,7,-16,13,-17)
  line(c,gold,1.75,3,-5,7,-16,13,-17)
  shape(c,'#93d347','#24513d',-4,-7,-10,-18,-5,-16,-2,-13,-2,-8)
  shape(c,'#58ae54','#24513d',-3,-7,-13,-8,-17,-13,-10,-13,-6,-11)
  line(c,'#dbef74',1.2,-5,-8,-12,-11)
}

function coconutCharge(c,fx,color,p) {
  const r=(fx.radius||4)*46.66, strength=Math.min(1,p*8,(1-p)*4)
  c.globalAlpha*=strength
  oval(c,0,0,r,r*.515,'#ffda5f24',color,2.4)
  oval(c,0,0,r*.98,r*.505,null,'#fbec9e',1.5)
  for(let j=0;j<2;j++) {
    const t=(p*1.24+j*.5)%1
    c.save();c.globalAlpha*=1-t
    oval(c,0,0,t*r,t*r*.515,null,'#c4ffa4',4)
    c.restore()
  }
  // Stagger the healing signs so they drift upward in small groups.
  for(let i=0;i<15;i++) {
    const a=i*2.4, f=(p*1.7+i*.31)%1, d=r*(.25+.66*((i*.43)%1))
    const x=cos(a)*d,y=sin(a)*d*.515-34*f
    const s=sin(f*PI)
    c.save();c.globalAlpha*=s
    line(c,'#f6ffd67a',1.8,x,y+7,x,y+26*s)
    c.translate(x,y);c.scale(.55+s*.6,.55+s*.6)
    for(const [col,w] of [['#38724b',5.6],['#dcffb5',3]]) {
      line(c,col,w,-4,0,4,0);line(c,col,w,0,-4,0,4)
    }
    c.restore()
  }
  for(let i=0;i<5;i++) {
    const a=i*TAU/5+2*p
    const x=cos(a)*r*.78,y=sin(a)*r*.4
    oval(c,x,y,10,4,'#49301b42')
    c.save();c.translate(x,y-15-7*sin(2*a+p*6))
    c.rotate(.32*cos(a+p*4));c.scale(.83,.83);coconut(c);c.restore()
  }
  const scale=1.52+.23*sin(PI*p)
  c.translate(0,-17-9*sin(p*PI));c.scale(scale,scale)
  coconut(c)
  glint(c,12,-6,3+2*sin(p*14))
}
