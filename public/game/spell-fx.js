// Cosmetic particles are indexed by card and animation phase, never match RNG.
import {CARDS} from './cards.js'
const TAU=2*Math.PI
const colors={Ember:'#ffae5e',Grove:'#89ffc1',Frost:'#94e6ff'}
export const spellColor=id=>colors[CARDS[id].school]

function trace(c,points){
  c.beginPath()
  for(let i=0;i<points.length;i+=2)c.lineTo(points[i],points[i+1])
  c.stroke()
}
function arc(c,x,y,w,h,a=0,b=TAU,tilt=0){
  c.beginPath();c.ellipse(x,y,w,h,tilt,a,b);c.stroke()
}

export function drawSpell(c,id,t,r,ratio,zoom){
  const tone=spellColor(id),fade=Math.sin(Math.PI*t)**.65,rise=1-(1-t)**4
  c.save()
  c.globalCompositeOperation='lighter'
  c.globalAlpha=fade*.66
  c.strokeStyle=tone
  c.lineWidth=2/zoom
  arc(c,0,0,r*rise,r*rise*ratio)
  c.globalAlpha=fade*.11
  c.fillStyle=tone;c.fill()
  c.globalAlpha=fade
  c.lineWidth=2.3
  if(id===0){
    // The airborne disc drops to the cast point, flinging off hot sparks.
    const lift=96*(1-rise),w=r*(.25+.48*rise)
    c.lineWidth=5
    arc(c,0,-lift,w,w*.42,0,TAU,-.26)
    c.strokeStyle='#fff6ce';c.lineWidth=2
    arc(c,0,-lift,w*.92,w*.38,t*13,t*13+4,-.26)
  }
  if(id===4){
    c.lineWidth=5
    for(let i=0;i<5;i++){
      const a=i*TAU/5
      c.save();c.scale(1,ratio);c.rotate(a)
      trace(c,[0,0,20,-6,33,6,49,-8,78*rise,-4]);c.restore()
    }
  }
  for(let i=0;i<26;i++){
    const a=i*TAU/26,phase=(t+(i*7%26)/26)%1
    const dist=(.25+(i*11%26)/35)*r*rise
    const x=Math.cos(a)*dist,y=Math.sin(a)*dist*ratio-42*phase
    const w=3.5*Math.sin(phase*Math.PI)
    c.strokeStyle=i%3?tone:'#fff3cf'
    c.lineWidth=Math.max(.8,w*.76)
    switch(id){
      case 1: trace(c,[x-w,y,x+w,y]);trace(c,[x,y-w,x,y+w]);break
      case 2: for(let j=0;j<3;j++){
        const u=w*Math.cos(j*Math.PI/3),v=w*Math.sin(j*Math.PI/3)
        trace(c,[x-u,y-v,x+u,y+v])
      }break
      case 3: trace(c,[x-w*4,y+w,x,y,x+w*2,y-w]);break
      case 5: trace(c,[x,y+w*2,x-w,y,x,y-w*2,x+w,y,x,y+w*2]);break
      default: trace(c,[x,y,x+w*Math.cos(a)*2,y-w*2]);break
    }
  }
  c.restore()
}

export function drawWard(c,e,t,height){
  c.save()
  c.globalAlpha=.61+.16*Math.sin(t*4+e.id)
  c.lineWidth=1.6;c.strokeStyle=colors.Frost
  arc(c,0,-height*.44,height*.47,height*.62)
  c.fillStyle='#78ccff21';c.fill()
  c.restore()
}
