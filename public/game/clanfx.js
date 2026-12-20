// Draw in local, projected world pixels. The world renderer supplies visibility,
// origin and destination. Return false to keep the shared power animation.
import {drawCombat} from './combatfx.js'
import {note,card,glint,shape,oval,line,drawPayload} from './munitions.js'
const {PI,cos,sin}=Math
const TAU=2*PI,ivory='#fff7d8',gold='#ffd365'
const accents=new Set(['mooks','mooch','salmon','husky'])
export function drawClanEffect(c,fx,color,progress,dx=0,dy=0) {
  // The roster previews an attack in normalized time without running a
  // simulation. Use the same strokes, projectiles and impacts as the map.
  if(fx.eType&&fx.type!=='death'&&fx.type!=='build'){
    const melee=fx.type==='hit'||fx.type==='rope'
    const siege=fx.eType==='siege'
    const duration=siege?16:melee?5:7
    const shot={sourceId:1,targetId:5,tick:0,duration,flight:melee?.9:siege?4:3,...fx}
    drawCombat(c,shot,progress*duration,dx,dy,fx.type==='rope'?25:14,true,true)
    return true
  }
  const handled=fx.type==='josh'||fx.type==='davis'
  if(progress<0||progress>=1||(!handled&&!accents.has(fx.type)))return handled
  c.save()
  c.lineJoin='round';c.lineCap='round'
  if(fx.type==='davis')fore(c,fx,color,progress)
  else if(handled)coconutCharge(c,fx,color,progress)
  else accent(c,fx,progress)
  c.restore()
  return handled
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

// Eighteen drives. Every ball lands inside the marked radius, throws up
// a small divot, then skips forward. Replay time alone determines the shot.
function fore(c,fx,color,p) {
  const r=(fx.radius||5.5)*46.66
  c.globalAlpha*=Math.min(1,p*10,(1-p)*5)
  oval(c,0,0,r,r*.515,'#ffdf7321',color,2.5)
  oval(c,0,0,r*.985,r*.507,null,'#ffecae',1.25)
  oval(c,0,0,9,4,'#241b14bc',ivory,1.3)
  line(c,'#3e2a1c',3.8,0,0,0,-62)
  line(c,ivory,1.8,-.5,0,-.5,-62)
  const lift=3*sin(p*16)
  shape(c,color,'#432918',0,-61,12,-60,29,-54+lift,11,-48,0,-46)
  line(c,'#ffecad',1.3,1,-60,12,-59,27,-54+lift)
  oval(c,0,-63,2.4,2.4,gold,'#543719')
  for(let i=0;i<18;i++){
    const t=(p-(i%6)*.092)*2
    if(t<0||t>=1)continue
    const a=i*2.4,d=r*(.15+.73*((i*.47)%1))
    const x=d*cos(a),y=d*sin(a)*.515, fall=(.63-t)/.63, hop=(t-.63)/.37
    const h=.68*r*(1-(1-fall)**2), dx=fall*r*.21
    c.save();c.translate(x,y)
    oval(c,0,1,8,3,'#2b1b1766')
    if(fall>0){
      line(c,'#fff7c83d',5,-dx,-h,-dx-9,-h-32)
      line(c,'#fffff6d9',1.6,-dx,-h,-dx-7,-h-24)
      c.translate(-dx,-h)
    }else{
      c.globalAlpha*=1-hop
      oval(c,0,0,27*hop,14*hop,null,'#ffe4a8c9',2)
      for(let j=0;j<6;j++){
        const u=a+j*1.047, w=29*hop*cos(u),v=13*hop*sin(u)-54*hop*(1-hop)
        line(c,j%2?'#937731':'#c7cf67',2,w,v,w+4*cos(u),v-3)
      }
      glint(c,0,-4,14*(1-hop))
      c.translate(12*hop,-64*hop*(1-hop))
    }
    drawPayload(c,'golf',t)
    c.restore()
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
