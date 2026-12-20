// Reusable heraldic shapes and special ammunition shared with the roster.
import {drawBagel} from './bagel-art.js'
import {paintProjectile} from './projectile-sheet.js'
export const bombardScale=1.55
const flavors=['sesame','everything','plain','cinnamon']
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

// Polished, rough and baked surfaces all face the same warm key light.
// Color stops are local to each drawing, so no filters or textures are needed.
function shade(g,...colors){
  colors.forEach((col,i)=>g.addColorStop(i/(colors.length-1),col))
  return g
}
const sun=(c,r,...colors)=>shade(c.createRadialGradient(-r*.22,-r*.32,0,0,0,r),...colors)
const metal=(c,...colors)=>shade(c.createLinearGradient(-4,-6,4,6),...colors)
function pulse(c,t){
  oval(c,0,0,9,9,sun(c,9,'#fffbe3e6','#56ecfe96','#0dbdd500'))
  const bolt=[-7,1.8,1.4,-6.7,.4,-1.85,7.3,-1.85,-1.8,6.8,-.7,1.6]
  shape(c,metal(c,'#34b8ba','#f8fced','#b1fcff','#117b97'),null,...bolt)
  shape(c,'#fff4b7',null,-5,.9,.7,-5.2,-1,-.2,5,-.7,-1.4,4.6,-.1,.76)
  line(c,'#ffffff',.65,-4,.35,-.2,-3.9,-.9,.1,4.5,-.76)
  glint(c,2,-1.5,1.1+.4*sin(t*15))
}
function brassNotes(c){
  const brass=metal(c,'#bf6c29','#fff9c0','#ffc575','#965224','#ffe6ae')
  const enamel=metal(c,'#964580','#ffe0f9','#df90bb','#933d6a')
  c.lineCap='round'
  for(const [x,y] of [[-3,4],[6,1]]){
    line(c,brass,2.1,x,y,x,y-9.6)
    line(c,'#fff4d2',.55,x-.42,y-1,x-.42,y-9.4)
    oval(c,x-2,y+1,3.9,2.85,brass)
    oval(c,x-2,y+.81,3.25,2.18,enamel)
    oval(c,x-3,y+.15,1.55,.69,'#fce4ff')
  }
  shape(c,brass,null,-4,-5.8,7,-9.4,7,-5.2,-4,-1.7)
  shape(c,enamel,null,-3.5,-5.1,6.5,-8.7,6.5,-6.2,-3.5,-2.5)
  line(c,'#ffeff0',.64,-3,-5.4,6.7,-8.6)
}
function peanut(c){
  c.rotate(-.34)
  c.beginPath()
  c.moveTo(-7,0);c.bezierCurveTo(-6,-6,0,-2.5,1,-3);c.bezierCurveTo(8,-6,8,4,4,4)
  c.bezierCurveTo(0,4,1,2,-3,3.5);c.bezierCurveTo(-6,4,-7,2,-7,0)
  c.fillStyle=metal(c,'#ad5a22','#ffdf91','#d78d3f','#774023');c.fill()
  c.clip()
  for(let i=-7;i<=6;i+=1.65){
    line(c,'#95501997',.44,i,-4,i+2,4)
    line(c,'#fff2ab85',.35,i+3,-4,i,4)
  }
  line(c,'#ffe8ac',.55,-6,-1.4,-4,-2.4,-.8,-1.6,4,-2.55)
}
function golfBall(c,t){
  oval(c,0,0,7.3,7.3,sun(c,7.3,'#ffffff','#fdfaec','#d9ddd7','#9ea9ad','#465765'))
  c.rotate(t*TAU*1.35)
  for(const [r,n,w] of [[1.27,4,.58],[3.4,10,.64],[5.38,15,.56],[6.66,19,.34]]){
    for(let i=0;i<n;i++){
      c.rotate(TAU/n)
      oval(c,r,0,w,.64,'#34465855')
      oval(c,r-.03,.2,w*.82,.51,'#f5f6ef9c')
    }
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
  oval(c,0,.8,11.4,11.4,'#5e6099')
  oval(c,0,0,11.4,11.4,shade(c.createLinearGradient(-9,-8,8,10),'#86a4d1','#eeeaff','#a2e5ea','#5473cf','#f4dfff','#98acbf'))
  c.rotate(TAU*t*2)
  const spectrum=['#8bffff','#82aaff','#d8a6ff','#feaca3','#ffed89','#71ffbb']
  c.lineCap='butt'
  for(let j=0;j<6;j++) {
    const a=(j%3)*TAU/3+(j>=3?.45:0)
    c.beginPath();c.arc(0,0,7,a,a+.42)
    c.strokeStyle=spectrum[j]+'bc';c.lineWidth=7.2;c.stroke()
  }
  for(const r of [4,5,6,8,9,9.5,10.3]){
    oval(c,0,0,r,r,null,'#ffffff80',.17)
  }
  shape(c,'#ffffffa6',null,-10.6,-1,-9,-5,10.6,1,9,5)
  oval(c,0,0,3.9,3.9,'#d9ebf7','#fff6ef',.58)
  oval(c,0,0,2.3,2.3,'#28476e','#8da1ca',.6)
  glint(c,6.8,-7.4,2.3)
}
function rock(c,hot){
  const stone=hot?['#82776d','#53403e','#302535']:['#d5cab3','#918983','#44434a']
  const edges=[-12,-2,-9,-8,-5,-11,2,-12,8,-9,12,-4,11,5,5,11,-4,10,-11,5]
  shape(c,sun(c,12,...stone),null,...edges)
  shape(c,'#ffefd130',null,-12,-2,-5,-11,2,-12,8,-9,4,-7,2,-3,-5,-5)
  shape(c,'#1d182d52',null,8,-9,12,-4,11,5,5,11,-4,10,2,6,6,-1,4,-7)
  shape(c,'#47362c60',null,-12,-2,-3,1,-7,2,-1,9,-11,5)
  line(c,'#f2cf9b99',.78,-11,-3,-5,-10,0,-10)
  line(c,'#30282a95',.9,6,-5,4,2,0,4,2,7)
  for(let i=0;i<39;i++){
    const a=2.4*i,r=Math.sqrt(i)*1.65
    oval(c,r*cos(a),r*sin(a),.32+i%3*.29,.28,i%2?'#1815264f':'#fff0c93b')
  }
}
function boulder(c,t) {
  c.rotate(t*TAU*1.35)
  rock(c,false)
  shape(c,'#81945ebd',null,-10,-4,-7,-9,2,-12,4,-10,0,-8,-4,-9)
  c.rotate(-.5)
  c.lineCap='round'
  line(c,'#4c3529ab',7,-6,2,6,2)
  line(c,shade(c.createLinearGradient(0,-2,0,4),'#ad622e','#ffc16a','#bc6c2e','#693f2c'),6,-6,1,6,1)
  for(const x of [-3.8,3.2]){
    line(c,'#673a25',1.65,x,-1.7,x,3.8)
    line(c,'#ffe0a0',.6,x-.6,-.35,x+.5,-.35)
  }
  oval(c,6,1,1.95,2.8,'#d69855')
  oval(c,6,1,1.3,1.85,null,'#7c462b',.55)
  oval(c,6,1,.6,.8,'#8e5132')
}
function crag(c,t) {
  c.rotate(TAU*t*1.18)
  oval(c,0,0,17,17,sun(c,17,'#ffb93c','#f54b2788','#ff730000'))
  rock(c,true)
  for(const [col,w] of [['#eb3f1a6c',4.8],['#e44a19',2.7],['#ffad26',1.7],['#fff5a5',.72]]) {
    line(c,col,w,-9,-7,-5,-5,-2,-4,-3,2,4,5,3,10)
    line(c,col,w,-3,2,6,-2,5,-6,9,-7)
    line(c,col,w,-3,2,-9,3,-8,7)
  }
  for(let i=0;i<9;i++){
    const a=i*2.4,r=11+2*sin(t*12+i)
    oval(c,r*cos(a),r*sin(a),.5,.63,'#ffb837')
  }
  glint(c,-2,1,2+.8*sin(t*21))
}
function cookie(c,t) {
  const bite=.08+.49*(.5-.5*cos(t*TAU*3))
  c.beginPath();c.moveTo(0,0)
  for(let i=0;i<=36;i++) {
    const a=bite+(TAU-2*bite)*i/36
    const r=11.3+.58*sin(i*2.4)+.35*cos(i*1.2)
    c.lineTo(r*cos(a),r*sin(a))
  }
  c.closePath()
  c.fillStyle=sun(c,11.5,'#ffdf9b','#eeb461','#d68c36','#974722');c.fill()
  c.save();c.clip()
  for(let i=0;i<70;i++){
    const r=Math.sqrt(i)*1.39,a=i*2.4
    oval(c,r*cos(a),r*sin(a),.35+i%4*.1,.36,i%2?'#8c4c246e':'#ffe2959e')
  }
  for(const [x,y] of [[-3,-6],[-7,1],[-3,6],[3,6],[-1.9,-.7],[6.5,-3.4],[-7,-4],[7,4]]){
    oval(c,x,y,1.52,1.48,'#893f1e')
    shape(c,'#582c21',null,x-1.6,y,x-.65,y-1.75,x+1.5,y-.93,x+1.1,y+1.35,x-.5,y+1.5)
    oval(c,x-.22,y-.93,.7,.31,'#ce8863')
  }
  c.restore()
  oval(c,2.4,-5,2.45,2.7,'#fff4d9')
  oval(c,3,-4.8,1.39,1.77,'#4c2b1e')
  oval(c,3.5,-5.4,.51,.55,ivory)
  oval(c,13+6*bite,0,1.87,1.65,'#e2973d')
  oval(c,12.5+6*bite,-.35,.92,.8,'#ffe39a')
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
export function drawPayload(c,type,t,recipe=0) {
  c.save()
  if(type!=='bagel'&&paintProjectile(c,type,t)){
    c.restore()
    return
  }
  // The bakery's four approved recipes and a vector fallback for a failed
  // image decode share the same world-space placement as the painted atlas.
  if(type==='bagel') {
    c.rotate(t*TAU*1.5)
    c.scale(1,.91+.09*cos(t*TAU*2))
    drawBagel(c,0,0,11.5,flavors[recipe&3])
  } else if(type==='pulse') {
    pulse(c,t)
  } else if(type==='disc') {
    c.scale(.65,.65);disc(c,t)
  } else if(type==='note') {
    c.rotate(.21*sin(t*8));c.scale(.75,.75);brassNotes(c)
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
