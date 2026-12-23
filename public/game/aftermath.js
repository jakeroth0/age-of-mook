// A casualty leaves the simulation in a single tick. What happens to it next
// is drawn here, on this screen only, and never feeds back into the match:
// soldiers fall, buildings come down, trees topple and rubble stays a while.
import {TYPES} from './sim.js'
import {isFence} from './defenses.js'
import {spriteSize} from './sprites.js'
import {bareFigure} from './muster.js'
import {bareSpecialist} from './specialist-art.js'
import {drawArt,placeArt,setOrigin} from './density.js'
import {puff} from './combatfx.js'
import {billow,drawEmber,drawShard} from './liveliness.js'
import {quakeTile,QUAKE_WIDTH,QUAKE_HEIGHT,QUAKE_X,QUAKE_Y} from './quake-art.js'

const {sin,cos,abs,min,max,floor,round,PI}=Math
const clamp=x=>max(0,min(1,x))
const buffer=(w,h)=>{
  const sheet=document.createElement('canvas')
  sheet.width=max(1,Math.ceil(w));sheet.height=max(1,Math.ceil(h))
  return sheet
}
// Cosmetic variety comes from the casualty itself, so every replay of the same
// moment looks the same and the simulation's random stream is never touched.
function dice(seed){
  let n=(seed*2654435761+97)>>>0
  return ()=>((n=(Math.imul(1664525,n)+1013904223)>>>0)/4294967296)
}

// Ticks. A second is ten ticks.
const FALL=4.6,LIE=48,FADE=16
const TIMBER=9,LOG=9
const RUBBLE=170,CLEARED=30

// One picture of the figure on its side for each way it can come to rest.
const resting=new WeakMap()
function lying(figure,flip,dir,angle,squash){
  let views=resting.get(figure.img)
  if(!views)resting.set(figure.img,views=[])
  const key=(flip?1:0)+(dir>0?2:0)
  if(views[key])return views[key]
  const {img,x,y,w,h,body=figure}=figure
  const reach=Math.ceil(Math.hypot(w,h))+4,up=Math.ceil(w*.8)+6,down=Math.ceil(w*.55)+6
  const sheet=buffer(reach*6,(up+down)*3),c=sheet.getContext('2d')
  c.scale(3,3);c.translate(reach,up)
  // The shadow lies under the body, wherever the fall has left it.
  const long=(body.h*sin(angle)+body.w*cos(angle))*.58
  c.save();c.translate(dir*sin(angle)*body.h*.47,1.5);c.scale(long,max(3.4,long*.32))
  const shade=c.createRadialGradient(0,0,.1,0,0,1)
  shade.addColorStop(0,'#1d130a99');shade.addColorStop(.65,'#1d130a55');shade.addColorStop(1,'#1d130a00')
  c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore()
  c.save()
  c.scale(1,squash);c.rotate(dir*angle);if(flip)c.scale(-1,1)
  c.drawImage(img,x,y,w,h)
  c.restore()
  // Out of the light, and a little dusty.
  c.globalCompositeOperation='source-atop'
  c.fillStyle='#3a2a1c3d';c.fillRect(-reach,-up,reach*2,up+down)
  return views[key]={sheet,x:-reach,y:-up,w:reach*2,h:up+down}
}

// Paint the building as it last stood. Its rubble is made of its own walls,
// so brick, slate and timber always belong to the right clan.
function ruin(w,density){
  const {size,random}=w
  const half=Math.ceil(size.width*.62+18),tall=Math.ceil(size.height+34),apron=Math.ceil(w.foot+14)
  const sheet=buffer(2*half*density,(tall+apron)*density),c=sheet.getContext('2d')
  c.scale(density,density);c.translate(half,tall)
  c.lineCap=c.lineJoin='round'
  w.paint(c)
  w.art={sheet,half,tall,apron,density}

  const {wide,foot,heap}=w,deep=foot*1.2,over=Math.ceil(deep+heap+size.height*.24+6),under=Math.ceil(foot+13)
  const pile=buffer((2*wide+30)*density,(over+under)*density),p=pile.getContext('2d')
  p.scale(density,density);p.translate(wide+15,over)
  p.save();p.scale(wide*1.16,deep*1.36)
  const scorch=p.createRadialGradient(0,0,.05,0,0,1)
  scorch.addColorStop(0,'#241a13d4');scorch.addColorStop(.6,'#33251a94');scorch.addColorStop(1,'#3a2a1c00')
  p.fillStyle=scorch;p.fillRect(-1,-1,2,2);p.restore()

  function stone(x,y,r){
    const sides=4+floor(random()*3),turn=random()*PI
    const points=Array.from({length:sides},(_,i)=>{
      const a=turn+i*2*PI/sides,d=r*(.74+random()*.46)
      return [cos(a)*d,sin(a)*d*.78]
    })
    const outline=()=>{p.beginPath();points.forEach(([x,y])=>p.lineTo(x,y));p.closePath()}
    p.save();p.translate(x,y)
    p.fillStyle='#140d0866';p.beginPath();p.ellipse(r*.22,r*.44,r*1.12,r*.5,0,0,2*PI);p.fill()
    outline();p.save();p.clip();p.rotate((random()-.5)*1.7)
    // Any patch near the middle of the facade is certain to be masonry.
    const u=(random()-.5)*size.width*.46,v=-size.height*(.08+random()*.5),k=r*1.45
    p.drawImage(sheet,(half+u-k)*density,(tall+v-k)*density,2*k*density,2*k*density,-k,-k,2*k,2*k)
    p.restore()
    // Light catches the upper edges and the undersides fall away.
    const g=p.createLinearGradient(-r*.5,-r,r*.5,r)
    g.addColorStop(0,'#fff0cf3d');g.addColorStop(.45,'#fff0cf00');g.addColorStop(1,'#1a100a8c')
    outline();p.fillStyle=g;p.fill()
    p.strokeStyle='#2a1c1266';p.lineWidth=.45;p.stroke()
    p.restore()
  }
  function beam(x,y){
    const n=(5+random()*8)*w.timber,a=(random()-.5)*1.5
    p.save();p.translate(x,y);p.rotate(a)
    p.fillStyle='#160e0870';p.fillRect(-n+.8,.9,2*n,2)
    const g=p.createLinearGradient(0,-1.3,0,1.4)
    g.addColorStop(0,'#a57a4e');g.addColorStop(.4,'#7a5636');g.addColorStop(1,'#412b1b')
    p.fillStyle=g;p.fillRect(-n,-1.3,2*n,2.6)
    p.fillStyle='#d2a873';p.fillRect(-n,-1.2,1.1,2.3)
    p.restore()
  }
  // Heap the middle, scatter the rim, and work from the back to the front.
  const load=[]
  for(let i=0;i<w.stones;i++){
    const a=random()*2*PI,r=Math.sqrt(random())*(i<w.stones*.6?.6:1.02)
    // Stones thrown behind the heap would seem to hang in the air.
    load.push({x:cos(a)*r*wide*.95,y:sin(a)*r*deep*(a>PI?.5:1),r:(1.12-r*.6)*(2.4+random()*w.chunk),lift:max(0,1-r)*heap*(.4+.6*random())})
  }
  for(let i=0;i<w.beams;i++)load.push({beam:true,x:(random()-.5)*wide*1.15,y:(random()-.35)*deep*1.1,lift:random()*heap*.7})
  load.sort((a,b)=>a.y-b.y)
  const lay=({beam:log,x,y,r,lift})=>log?beam(x,y-lift):stone(x,y-lift,r)
  load.filter(o=>o.y<foot*.3).forEach(lay)
  if(w.stub){
    // The foot of the front walls stays up, broken off at random heights.
    const W=size.width*.485,line=x=>foot*(1-abs(x)/W)
    p.save()
    for(let x=-W;x<W;){
      const run=3+random()*7,h=random()<.22?1.5:4+random()*size.height*w.stub*(.35+.65*abs(x)/W)
      for(let n=0;n<run&&x<W;n+=1,x+=1){
        const up=h+random()*1.6,y=line(x)
        p.drawImage(sheet,(half+x)*density,(tall+y-up)*density,density+.6,up*density,x,y-up,1.12,up)
      }
    }
    p.restore()
  }
  load.filter(o=>o.y>=foot*.3).forEach(lay)
  // Soot and settled dust pull all of it together.
  p.globalCompositeOperation='source-atop'
  const film=p.createLinearGradient(0,-over,0,under)
  film.addColorStop(0,'#2b20175c');film.addColorStop(.6,'#8d785733');film.addColorStop(1,'#2b201724')
  p.fillStyle=film;p.fillRect(-wide-15,-over,2*wide+30,over+under)
  w.pile={sheet:pile,x:-wide-15,y:-over,w:pile.width/density,h:pile.height/density}
}

export function createAftermath(handheld=false) {
  const bodies=[],wrecks=[],trunks=[]
  const most=handheld?34:64
  let match=null,lurch=null
  function clear(){bodies.length=wrecks.length=trunks.length=0;lurch=null}

  function fell(e,color,tick,paint){
    const random=dice(e.id||1)
    if(e.p<0){
      const figure=bareFigure(e,'')
      if(!figure)return
      const k=.89+((e.id||0)*13%9)*.028
      trunks.push({x:e.x,y:e.y,tick,dir:random()<.5?-1:1,figure:{...figure,x:figure.x*k,y:figure.y*k,w:figure.w*k,h:figure.h*k}})
      if(trunks.length>12)trunks.shift()
      return
    }
    const unit=TYPES[e.type].kind==='unit',beast=e.variant==='behemoth'
    if(beast){
      // Quakehorn's legs give way and he settles nose first.
      const img=quakeTile(color,0)
      if(!img)return
      bodies.push({x:e.x,y:e.y,tick,flip:!!e.flip,dir:e.flip?-1:1,angle:.26,squash:.5,slide:0,slow:2.1,
        figure:{img,x:-QUAKE_X/2,y:-QUAKE_Y/2,w:QUAKE_WIDTH/2,h:QUAKE_HEIGHT/2}})
      return
    }
    if(unit&&(e.type!=='siege')){
      const soldier=e.variant==='planeswalker'?{...e,type:'monk',variant:undefined}:e
      const figure=bareSpecialist(soldier,color)||bareFigure(soldier,color)
      if(!figure)return
      const mounted=e.type==='rider'||e.type==='scout'||e.type==='trader'
      // Most people go over backward, away from the way they were facing.
      const back=e.flip?1:-1
      bodies.push({x:e.x,y:e.y,tick,flip:!!e.flip,dir:random()<.78?back:-back,angle:mounted?1.16:1.42,squash:.86,slide:.36,figure})
      if(bodies.length>most)bodies.shift()
      return
    }
    // Buildings, walls and guns come apart where they stand.
    const fence=isFence(e.type),size=spriteSize(e)
    const grand=['keep','castle','monument','university'].includes(e.type)||e.type.startsWith('landmark')
    const timber=e.type==='palisade'||e.type==='gate'
    wrecks.push({x:e.x,y:e.y,id:e.id,tick,size,random,paint,unit,fence,grand,burnt:!unit&&!fence,
      // Half the width of the footprint and how far its front corner reaches.
      wide:unit?size.width*.4:fence?24:size.width*.5,foot:unit?5:fence?8:size.radius*.25,
      stones:unit?13:fence?timber?8:20:grand?104:56,chunk:unit?2.4:fence?3.4:grand?6.6:4.8,
      heap:unit?4:fence?6:size.height*.13,beams:unit?6:fence?timber?9:2:grand?11:9,timber:unit?.6:fence?.7:1,
      stub:unit||fence?0:.17,
      // How long the walls take to come down, in seconds.
      span:unit?.42:fence?.46:.6+size.height*.0062})
    if(wrecks.length>14)wrecks.shift()
    if(grand)lurch={x:e.x,y:e.y,tick}
  }

  // Compare what this seat could see one tick ago with what is left now.
  // Garrisoned villagers, cancelled foundations and collected relics also
  // vanish from the list, but nobody hurt them.
  function observe(g,before,objects,colorOf,painter){
    if(match!==g){match=g;clear();return}
    if(!before||g.tick<=before.tick||g.tick-before.tick>4)return
    for(const {e,level} of before.objects){
      if(level<2||e.hp>0||g.ids[e.id]===e||e.sheltered)continue
      if(e.p<0){if(e.type==='wood')fell(e,'',g.tick);continue}
      if(!(e.hurt>=g.tick-4)&&!g.players[e.p].dead)continue
      if(e.progress<.35||e.type==='farm')continue
      fell(e,colorOf(e),g.tick,painter(e))
    }
    // A new foundation clears the ground it stands on.
    if(wrecks.length)for(const {e} of objects){
      if(!(e.progress<1)||e.plan)continue
      for(const w of wrecks){
        if(w.tick>g.tick-RUBBLE&&Math.hypot(w.x-e.x,w.y-e.y)<TYPES[e.type].radius+.6)w.tick=min(w.tick,g.tick-RUBBLE)
      }
    }
  }

  const near=(v,x,y,r)=>x>v.minX-r&&x<v.maxX+r&&y>v.minY-r&&y<v.maxY+r*1.4
  const lit=(v,o)=>v.mask[Math.floor(o.y)*80+Math.floor(o.x)]===2
  function stand(c,v,x,y){
    const px=v.left+x*v.ax,py=v.top+y*v.ay
    c.setTransform(v.ax,0,0,v.ay,px,py)
    setOrigin(px,py)
  }

  // Everything already on the ground, under the living.
  function ground(c,v){
    let room=handheld?1:2
    for(let i=wrecks.length-1;i>=0;i--){
      const w=wrecks[i],age=v.now-w.tick
      if(age>RUBBLE+CLEARED||age<-1){wrecks.splice(i,1);continue}
      const x=v.sx(w.x,w.y),y=v.sy(w.x,w.y)
      w.shown=lit(v,w)&&near(v,x,y,130)
      if(!w.shown)continue
      if(!w.art){
        // A whole town can fall in one tick. Spread the painting out.
        if(!room){w.tick=max(w.tick,v.now);continue}
        room--
        ruin(w,min(3,max(1,v.ax)))
      }
      const settle=clamp((age/10-w.span*.55)/.4),fade=clamp((RUBBLE+CLEARED-age)/CLEARED)
      if(!settle)continue
      stand(c,v,x,y)
      c.globalAlpha=settle*fade
      placeArt(c,w.pile.sheet,w.pile.x,w.pile.y,w.pile.w,w.pile.h)
      if(age>w.span*10+8)w.art.sheet=null
    }
    for(let i=0;i<bodies.length;i++){
      const b=bodies[i],age=v.now-b.tick
      if(age>FALL+LIE+FADE||age<-1){bodies.splice(i--,1);continue}
      if(age<FALL*(b.slow||1)||!lit(v,b))continue
      const x=v.sx(b.x,b.y),y=v.sy(b.x,b.y)
      if(!near(v,x,y,50))continue
      const art=lying(b.figure,b.flip,b.dir,b.angle,b.squash)
      stand(c,v,x,y)
      c.globalAlpha=clamp((FALL+LIE+FADE-age)/FADE)
      placeArt(c,art.sheet,art.x-b.dir*(b.figure.body||b.figure).h*b.slide,art.y,art.w,art.h)
    }
    c.globalAlpha=1
    setOrigin()
  }

  // Turn a figure about its feet. Drawn in depth order with the living.
  function tip(c,v,o,x,y,lean,slide,flip,squash=1){
    const s=sin(lean),k=cos(lean),f=flip?-1:1,tall=v.ay*squash
    setOrigin()
    c.setTransform(v.ax*k*f,tall*s*f,-v.ax*s,tall*k,v.left+(x-slide)*v.ax,v.top+y*v.ay)
    const {img,x:u,y:t,w,h}=o.figure
    drawArt(c,img,u,t,w,h)
  }
  function tumble(c,v,w,x,y){
    // Still waiting its turn, so it stands a moment longer.
    if(!w.art){stand(c,v,x,y);setOrigin();w.paint(c);return}
    const {sheet,half,tall,density}=w.art,t=(v.now-w.tick)/10
    if(!sheet||t>w.span+.4)return
    if(!w.cuts){
      // One end gives way first and the rest follows it down.
      const columns=w.fence||w.unit?6:round(8+w.size.width/17),step=Math.ceil(sheet.width/columns)
      w.from=w.random()<.5?-1:1
      w.cuts={step,rows:Array.from({length:columns},(_,k)=>({
        cut:.36+w.random()*.28,wait:.05+(1+w.from*((k+.5)/columns*2-1))*.13*w.span+w.random()*.07,turn:w.random()*6
      }))}
    }
    const {step,rows}=w.cuts,k=v.ax/density,W=w.fence?half:w.size.width*.52
    const ox=round(v.left+(x-half)*v.ax),oy=round(v.top+(y-tall)*v.ay)
    c.save()
    // Everything sinks behind the front edges of the footprint. Lean the
    // whole mass toward the end that went first.
    const lean=w.from*.13*clamp(t/w.span)**2,feet=oy+tall*v.ay
    const line=(w.foot+12*(1-clamp(t*4)))*v.ay,mid=ox+half*v.ax,side=W*v.ax
    c.setTransform(1,0,0,1,0,0)
    c.beginPath();c.moveTo(mid-side*1.5,oy-60);c.lineTo(mid+side*1.5,oy-60)
    c.lineTo(mid+side*1.5,feet-line*.5);c.lineTo(mid,feet+line);c.lineTo(mid-side*1.5,feet-line*.5);c.closePath()
    if(t>.04)c.clip()
    c.setTransform(1,0,-lean,1,lean*feet,0)
    const whole=sheet.height,floorAt=(tall+w.foot)*density
    for(let i=0;i<rows.length;i++){
      const {cut,wait,turn}=rows[i],across=(i+.5)/rows.length*2-1
      const u=clamp((t-wait)/w.span)
      // What still stands trembles in one piece. Falling masonry overlaps its
      // neighbors, so no daylight shows between them.
      const shiver=v.calm?0:round(sin(t*58+(u?turn:0))*(1-u)*v.dpr*.8),lap=u?2:0
      const slide=ox+shiver+round(across*u*u*6*v.ax)
      const block=(from,to,drop)=>{
        if(from+drop>=floorAt+8)return
        const near=max(0,i*step-lap),far=min(sheet.width,(i+1)*step+lap),at=round(near*k)
        c.drawImage(sheet,near,from,far-near,to-from,slide+at,oy+round((from+drop)*k),round(far*k)-at,(to-from)*k)
      }
      // The upper floors outrun the walls and land on top of them.
      const break_=round(floorAt*cut)
      block(break_,whole,round(max(0,u-.2)**2*1.62*floorAt))
      block(0,break_,round(u*u*(floorAt+12)))
    }
    c.restore()
  }
  let queue=[],cursor=0
  function begin(v){
    queue.length=0;cursor=0
    for(const w of wrecks)if(w.shown)queue.push({w,x:v.sx(w.x,w.y),y:v.sy(w.x,w.y)})
    for(const b of bodies)if(v.now-b.tick<FALL*(b.slow||1)&&lit(v,b))queue.push({b,x:v.sx(b.x,b.y),y:v.sy(b.x,b.y)})
    for(let i=0;i<trunks.length;i++){
      const o=trunks[i],age=v.now-o.tick
      if(age>TIMBER+LOG+FADE||age<-1){trunks.splice(i--,1);continue}
      if(lit(v,o))queue.push({o,age,x:v.sx(o.x,o.y),y:v.sy(o.x,o.y)})
    }
    queue=queue.filter(q=>near(v,q.x,q.y,90)).sort((a,b)=>a.y-b.y)
  }
  function upright(c,v,limit){
    let drew=false
    while(cursor<queue.length&&queue[cursor].y<=limit){
      const {w,b,o,age,x,y}=queue[cursor++]
      drew=true
      if(w)tumble(c,v,w,x,y)
      else if(b){
        const k=clamp((v.now-b.tick)/FALL/(b.slow||1)),ease=k*k
        tip(c,v,b,x,y,b.dir*b.angle*ease,b.dir*(b.figure.body||b.figure).h*b.slide*ease,b.flip,1-(1-b.squash)*ease)
      }else{
        // A trunk creaks, goes over faster and faster, then settles.
        const k=clamp(age/TIMBER),land=clamp((age-TIMBER)/4)
        const lean=1.46*(k<1?k**3:1-.05*sin(land*PI)*(1-land))
        c.globalAlpha=clamp((TIMBER+LOG+FADE-age)/FADE)
        tip(c,v,o,x,y,o.dir*lean,0,false)
        c.globalAlpha=1
      }
    }
    if(drew)setOrigin()
  }

  // Dust hangs in front of whatever it came from.
  function dust(c,v){
    for(const w of wrecks){
      if(!w.shown)continue
      const t=(v.now-w.tick)/10,x=v.sx(w.x,w.y),y=v.sy(w.x,w.y)
      const smoky=w.burnt&&t<9,life=w.span+1.9
      if(t<0||t>life&&!smoky)continue
      c.setTransform(v.ax,0,0,v.ay,v.left+x*v.ax,v.top+y*v.ay)
      const R=w.wide,H=w.size.height,F=w.foot
      if(t<life){
        const n=v.sparse?7:w.unit||w.fence?8:w.grand?26:18
        for(let i=0;i<n;i++){
          // A skirt rolls outward along the ground while columns boil up.
          const low=i%3!==0,begins=low?.1+(i%6)*.075*w.span:.16+(i%5)*.13*w.span
          const p=clamp((t-begins)/(low?1.5:1.25))
          if(!p||p>=1)continue
          const a=i*2.4+w.id,ease=p*(2-p),out=(low?.62+.62*ease:.2+.34*((i*7)%5)/5)*R
          const rise=low?F*.2+(6+H*.05)*p:H*(.12+.5*ease)
          const r=(low?.2+.24*ease:.17+.23*ease)*R+5
          const fade=min(1,p*7)*(1-p)**1.15
          billow(c,low||i%2?'dust':'ash',i+w.id,cos(a)*out+10*p,sin(a)*(low?F*1.15+4*ease:F)-rise,r,fade*(low?.95:.82),low?.72:1)
        }
        c.globalAlpha=1
        // Splinters and stones leap clear and drop back to the ground.
        const m=v.sparse?4:w.unit||w.fence?8:18
        for(let i=0;i<m;i++){
          const p=(t-.1-(i%5)*.11*w.span)/(.6+.05*(i%5))
          if(p<=0||p>=1)continue
          const a=i*2.4+w.id*1.7,far=R*(.62+.62*((i*37)%11)/11),up=H*(.2+.3*((i*53)%7)/7)
          drawShard(c,i+floor(p*11),cos(a)*far*p,sin(a)*(F*1.6)*p-H*.22*(1-p)-4*up*p*(1-p),1.5+(i%4)*.75,i%3===0)
        }
      }
      if(smoky){
        const thin=clamp((9-t)/4)*clamp((t-w.span*.5)*1.4)
        for(let i=0;i<(v.sparse?2:4);i++){
          const p=(v.time*.3+i/4+w.id*.17)%1
          billow(c,'ash',i,sin(i*3+w.id)*R*.34+17*p,-1-50*p,8+13*p,sin(p*PI)*(1-p*.5)*.6*thin)
        }
        c.globalAlpha=1
        // A few timbers go on burning among the stones.
        if(t<8)for(let i=0;i<(w.grand?3:2);i++)drawEmber(c,sin(i*4.1+w.id)*R*.46,F*.35-w.heap*.4+cos(i*2.7+w.id)*F*.4,v.time+i*.37+w.id,.7*clamp((8-t)/5)*clamp((t-w.span*.6)*2))
      }
    }
    for(const o of trunks){
      const p=clamp((v.now-o.tick-TIMBER+.5)/7)
      if(!p||p>=1||!lit(v,o))continue
      c.setTransform(v.ax,0,0,v.ay,v.left+v.sx(o.x,o.y)*v.ax,v.top+v.sy(o.x,o.y)*v.ay)
      for(let i=0;i<6;i++){
        const r=4+11*p
        puff(c,i%2?'mud':'powder',o.dir*(12+i*8)+6*p*cos(i*2.4),-3-9*p+sin(i*2.4)*4,r,r*.66,(1-p)*.62)
      }
    }
  }

  // A Town Center or a castle coming down can be felt nearby.
  function shake(v){
    if(!lurch||v.calm)return
    const t=(v.now-lurch.tick)/10
    if(t>.75||t<0){if(t>.75)lurch=null;return}
    const x=v.sx(lurch.x,lurch.y),y=v.sy(lurch.x,lurch.y)
    if(!near(v,x,y,0))return
    const force=2.6*v.dpr*(1-t/.75)*min(1,t*9)
    return {x:Math.round(sin(t*61)*force),y:Math.round(cos(t*47)*force*.7)}
  }
  return {observe,ground,begin,upright,dust,shake,clear,counts:()=>({bodies:bodies.length,wrecks:wrecks.length,trunks:trunks.length})}
}
