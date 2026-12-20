// Wildlife is cosmetic. Derive little swimming lanes from the actual pond
// outline once, without touching the simulation's random stream or entities.
import {paintWildlife} from './wildlife-sheet.js'
import {isometric} from './camera.js'
const ponds = {campus:[[13,43],[21,40]], pond:[[24,43],[53,37]]}
const routes = new WeakMap()
const tau = Math.PI*2
const tile = (x,y) => Math.floor(y)*80+Math.floor(x)

function lane(g, [x,y], side) {
  // The long axis runs across the isometric view; allow room on all sides
  // for the ducks, wakes, and irregular shoreline. Never cross bridge tiles.
  const wet = (a,b) => g.tiles[tile(a,b)]==='water'
  const clear = (a,b) => wet(a,b) && wet(a+.77,b) && wet(a-.77,b) &&
    wet(a,b+.77) && wet(a,b-.77)
  let best=null, score=0
  for(let i=-2;i<=2;i++) for(let j=-2;j<=2;j++) {
    const u=x+i+.5,v=y+j+.5
    if(!clear(u,v))continue
    let radius=0
    for(let r=.5;r<=(g.map==='campus'?2.7:5.5);r+=.25) {
      let safe=true
      for(let k=0;k<60;k++) {
        const a=Math.cos(k*tau/60)*r*.7071,b=Math.sin(k*tau/60)*r*.49
        if(!clear(u+a+b,v-a+b)){safe=false;break}
      }
      if(!safe)break
      radius=r
    }
    const quality=radius-.12*Math.hypot(i,j)
    if(quality>score) {
      score=quality
      best={u,v,radius,side,phase:side*2.7+(g.seed%53)*.11}
    }
  }
  return best
}

function oval(c,x,y,w,h,color) {
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau)
  c.fillStyle=color;c.fill()
}

function duck(c,x,y,dx,dy,time,kind) {
  const drake=kind===0,chick=kind===2
  const scale=chick ? .64 : 1
  const forward=dx/Math.hypot(dx,dy)
  const depth=dy/Math.hypot(dx,dy)
  const side=Math.abs(forward)
  c.save()
  c.translate(x,y); c.scale(scale,scale)
  // Receding rings trail the body. Their depth is foreshortened by the
  // same angle as the surface underneath them.
  for(let j=0;j<2;j++) {
    const age=(time*.73+j*.5)%1
    c.beginPath()
    c.ellipse(-forward*(3+age*11),-depth*(1.5+age*5.5),6+age*7,2.7+age*3,0,0,tau)
    c.strokeStyle='rgba(206,252,240,'+(.54*(1-age))+')'
    c.lineWidth=1;c.stroke()
  }
  oval(c,0,0,7,2.6,'rgba(10,40,56,.38)')
  oval(c,0,-.7,8,1.45,'#c8eeeaa6')
  const body=chick?'#ffd477':drake?'#d5cfba':'#b38c5f'
  const head=chick?'#ffe495':drake?'#095747':'#c9a16d'
  c.translate(0,-.5+.28*Math.sin(time*5))
  c.scale(forward<0?-1:1,1)
  // The waterline is at y=0. Keep the wake and reflection independent so
  // they follow the direction of travel even while the birds turn.
  const species=drake?'drake':chick?'duckling':'hen'
  if(paintWildlife(c,species,0,.4,19+side*2.5,chick?12.2:drake?12:11.4)){
    const glint=.48+.17*Math.cos(time*5)
    c.beginPath()
    c.ellipse(0,.2,7.7,1.65,0,.12,Math.PI-.27)
    c.lineWidth=.72
    c.strokeStyle='rgba(227,243,222,'+glint+')'
    c.stroke()
    c.restore()
    return
  }
  const hx=side*5,hy=-8+depth*1.5+Math.pow(Math.max(0,Math.cos(time*.79)),22)*2
  if(side>.2) {
    c.beginPath();c.moveTo(-3,-1);c.lineTo(-4-5*side,-6);c.lineTo(1,-3)
    c.fillStyle=chick?'#ad7437':drake?'#263c3d':'#675034';c.fill()
  }
  oval(c,0,-3,4.6+side*2.1,3.5,'#463e2f')
  oval(c,0,-3.2,4.1+side*2,3,body)
  oval(c,-1,-3.7,2.5+side*1.3,1.8,chick?'#e7a44c':drake?'#9f9989':'#705337')
  if(drake) {
    oval(c,-2,-3,2,.67,'#2e4e78')
    oval(c,hx*.8,-3.65,2.75,2.7,'#8d4a30')
    oval(c,hx,-5.55+depth,2.6,1.4,'#fff5dc')
  }
  oval(c,hx,hy,3.2,3.4,'#353d30')
  oval(c,hx,hy-.2,2.85,2.9,head)
  if(!drake)oval(c,hx-.25,hy-.1,2.9,.74,'#77502e')
  else oval(c,hx-.6,hy-2,1.8,.65,'#45946a')
  if(depth>-.83) {
    oval(c,hx+3.45*side,hy+1.16+depth,1.55+side*.74,1,drake?'#ffce47':'#e88734')
    oval(c,hx+1.14*side,hy-.45,.69,.78,'#101d21')
  }
  c.restore()
}

export function drawDucks(ctx,g,mask,time,zoom,view=isometric()) {
  if(!ponds[g.map] || zoom<.42)return
  if(!routes.has(g)) routes.set(g,ponds[g.map].map((p,i)=>lane(g,p,i)).filter(Boolean))
  for(const {u,v,radius:r,side,phase} of routes.get(g)) {
    const dir=side?-1:1
    const count=r<1?1:side&&r>=1.5?3:2
    for(let k=count-1;k>=0;k--) {
      const trail=(side ? .73 : 1.04)*k/r
      const t=phase+dir*(time*.5/r-trail)
      const cos=Math.cos(t),sin=Math.sin(t)
      const a=cos*r*.7071,b=sin*r*.49
      const x=u+a+b,y=v-a+b
      const i=tile(x,y)
      if(g.tiles[i]!=='water'||mask[i]!==2)continue
      const dx=-dir*sin,dy=dir*cos*.693
      duck(ctx,view.sx(x,y),view.sy(x,y),view.cos*dx-view.sin*dy,view.sin*dx+view.cos*dy,
        time+phase+k*1.5,side?(k?2:1):k)
    }
  }
}
