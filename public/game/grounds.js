// These same pedestrian networks are painted in plan view on the field map
// and in perspective on the battlefield. They are scenery, not collision data.
import { routes, isCampus } from './campus.js'

const tau=2*Math.PI
function face(ctx,points){
  ctx.beginPath()
  for(let i=0;i<points.length;i++){
    const [x,y]=points[i]
    if(!i)ctx.moveTo(x,y)
    else ctx.lineTo(x,y)
  }
}
function line(c,color,width,dash=[]){
  c.strokeStyle=color;c.lineWidth=width;c.setLineDash(dash);c.stroke();c.setLineDash([])
}
function fill(c,color){c.fillStyle=color;c.fill()}
function circle(c,x,y,r){c.beginPath();c.arc(x,y,r,0,tau)}
function diamond(c,x,y,r){
  face(c,[[x,y+r],[x-r,y],[x,y-r],[x+r,y],[x,y+r]])
}
function roundel(c,x,y,r){
  c.save();c.translate(x,y);c.scale(r,r)
  circle(c,0,0,1.05);fill(c,'#595642')
  circle(c,0,0,.98);fill(c,'#b5a188')
  circle(c,0,0,.87);fill(c,'#786553');line(c,'#ead49c',.055)
  circle(c,0,0,.78);fill(c,'#978767')
  for(let i=0;i<8;i++){
    c.rotate(tau/8)
    const len=i%2?.8:.6
    face(c,[[0,0],[-.17,-.21],[0,-len]]);fill(c,'#eadba7')
    face(c,[[0,0],[.17,-.21],[0,-len]]);fill(c,'#885345')
    diamond(c,0,-.91,.075);fill(c,'#ded4be')
  }
  circle(c,0,0,.18);fill(c,'#d7a965')
  circle(c,0,0,.09);fill(c,'#e8dfbb')
  c.restore()
}
function sports(c){
  // A pair of striped practice lawns with chalk lines, no arena or stands.
  c.save();c.translate(13,40);c.rotate(-.07)
  for(const off of [-4.2,4.2]){
    c.save();c.translate(0,off)
    c.fillStyle='#356d4047';c.fillRect(-6,-3.72,12,7.44)
    c.fillStyle='#eaffbb18'
    for(let i=-6;i<6;i+=2)c.fillRect(i,-3.72,1,7.44)
    c.beginPath();c.rect(-5.8,-3.55,11.6,7.1);c.moveTo(0,-3.55);c.lineTo(0,3.55)
    for(let side of [-1,1]){c.rect(side*5.8,-1.95,-1.75*side,3.9);c.rect(side*5.8,-.89,-.66*side,1.78)}
    c.moveTo(.98,0);c.arc(0,0,.98,0,tau);line(c,'#f6f6d887',.095)
    c.restore()
  }
  c.restore()
}
export function drawCampusPaths(c,map,small=false){
  if(!isCampus(map))return
  const {roads,trails}=routes[map]
  c.save()
  c.lineCap='round';c.lineJoin='round'
  if(map==='campus'){
    face(c,roads[0]);fill(c,'#4985483d')
    c.save();c.clip()
    c.translate(43,38);c.rotate(-.348)
    c.fillStyle='#aee38220'
    for(let i=-18;i<18;i+=3)c.fillRect(i,-12,1.5,24)
    c.restore()
  }
  if(map==='woods')sports(c)
  for(const r of roads){face(c,r);line(c,'#49382747',1.86)}
  for(const r of roads){
    face(c,r)
    line(c,'#d6c79c',1.6);line(c,'#7d624d',1.41)
    line(c,'#9d947c',1.15);line(c,'#c5b697',1.02)
    if(!small){
      line(c,'#71635270',1.08,[.04,.7])
      line(c,'#e2d3ad',.055)
    }
  }
  for(const t of trails){
    face(c,t);line(c,'#70604988',.76)
    line(c,'#cdbd94',.59);line(c,'#ebd6a64d',.39)
    if(!small)line(c,'#654a3542',.56,[.035,.45])
  }
  // Inlaid crossing bands and slim reflective studs on the campus walks.
  if(!small){
    for(const r of roads){
      for(let i=1;i<r.length;i++){
        const [x,y]=r[i-1],[u,v]=r[i],len=Math.hypot(u-x,v-y)
        if(len<3.9)continue
        c.save();c.translate(x,y);c.rotate(Math.atan2(v-y,u-x))
        for(let f=1.3;f<len-.6;f+=3.3)for(const side of [1,-1]){
          c.fillStyle='#53473a';c.fillRect(f-.19,side*.67-.06,.38,.12)
          c.fillStyle='#fff1bc';c.fillRect(f-.1,side*.67-.045,.2,.09)
        }
        if(i>1&&len>6){
          c.fillStyle='#fff2d3a1'
          for(let j=0;j<6;j++)c.fillRect(1.1+j*.18,-.56,.09,1.12)
        }
        c.restore()
      }
    }
    const disks=map==='campus'?[[18,16],[39,23],[63,25],[57,52],[32,65],[27,56],[16,52],[67,67]]:
      map==='pond'?[[15,24],[32,23],[40,34],[40,46],[74,53],[70,67],[43,59],[12,58]]:
      [[17,22],[47,18],[64,19],[18,56],[67,60],[42,39],[31,34]]
    for(const [x,y] of disks)roundel(c,x,y,1.15)
    if(map==='campus')roundel(c,43,38,1.48)
  }
  c.restore()
}
// Lay stone and turf before water, so banks always stay clean. Use a noise
// pass afterward for the same weathering as the rest of the terrain.
export function paintCampus(c,g,scale,random){
  c.save();c.scale(scale,scale)
  for(const s of g.starts){
    circle(c,s.x,s.y,2.75);fill(c,'#73573749')
    circle(c,s.x,s.y,2.43);fill(c,'#c8ae7f90')
    circle(c,s.x,s.y,2.24);line(c,'#78624d',.28)
    line(c,'#dabf92',.24,[.44,.06])
  }
  drawCampusPaths(c,g.map)
  c.restore()
  const w=c.canvas.width,p=c.getImageData(0,0,w,w)
  for(let i=0;i<p.data.length;i+=4){
    const v=(random()-.5)*12
    p.data[i]+=v;p.data[i+1]+=v;p.data[i+2]+=v
  }
  c.putImageData(p,0,0)
}
