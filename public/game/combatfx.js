// Paint one recorded attack. Positions are projected pixels at 1× zoom.
// Time is fractional simulation ticks, so slow motion, LAN replays and pauses
// use the same launch, contact and recovery phases. No game RNG or timers.
import { drawPayload, drawHook } from './munitions.js'
const {sin,cos,PI,max,min,hypot,atan2}=Math
const tau=2*PI
const white='#fffbdc', gold='#ffca68', amber='#ff8938'
const tint={pulse:'#8ffffa',note:'#ffbfda',disc:'#9ee3ff',rope:'#defaff'}
const clamp=x=>max(0,min(x,1))
const ease=x=>1-(1-clamp(x))**3
const sheets=new Map()
const tones={
  flame:['#fffdea','#ffcc46b0','#fa5c2500'],
  ash:['#574538d9','#423e3c70','#373d4200'],
  powder:['#fff3d2de','#d5c6ab9a','#988b8000'],
  mud:['#c8a97ecf','#a1724578','#97623400'],
  steel:['#ffffff','#e1faffb0','#82b8ff00'],
  heal:['#eaffc7','#7ce597a0','#55efb000']
}
// Cache the translucent falloff once per pigment. No particle objects survive
// the draw call and there is no canvas allocation per soldier or per frame.
function puff(c,tone,x,y,rx,ry,alpha){
  if(alpha<.015||rx<=0||ry<=0)return
  let sheet=sheets.get(tone)
  if(!sheet) {
    sheet=document.createElement('canvas');sheet.width=sheet.height=72
    const ctx=sheet.getContext('2d')
    const g=ctx.createRadialGradient(36,36,0,36,36,36)
    const [core,edge,end]=tones[tone]
    g.addColorStop(0,core);g.addColorStop(.44,edge);g.addColorStop(1,end)
    ctx.fillStyle=g;ctx.fillRect(0,0,72,72)
    sheets.set(tone,sheet)
  }
  const a=c.globalAlpha
  c.globalAlpha=a*clamp(alpha)
  c.drawImage(sheet,x-rx,y-ry,2*rx,2*ry)
  c.globalAlpha=a
}
function line(c,col,w,x,y,u,v){
  c.beginPath();c.moveTo(x,y);c.lineTo(u,v)
  c.lineWidth=w;c.strokeStyle=col;c.stroke()
}
function oval(c,col,x,y,w,h){
  c.beginPath();c.ellipse(x,y,w,h,0,0,tau)
  c.fillStyle=col;c.fill()
}
function glint(c,x,y,r,col){
  if(r<.3)return
  c.beginPath()
  c.moveTo(x-r,y)
  c.lineTo(x-r*.14,y-r*.12);c.lineTo(x,y-r*.79)
  c.lineTo(x+r*.14,y-r*.12);c.lineTo(x+r,y)
  c.lineTo(x+r*.14,y+r*.12);c.lineTo(x,y+r*.79)
  c.lineTo(x-r*.14,y+r*.12)
  c.closePath();c.fillStyle=col;c.fill()
}
// Fragments are projected individually. Horizontal speed decays while the
// vertical component falls back to the ground under a constant acceleration.
function spray(c,x,y,seed,t,span,count,hot,tone){
  if(t<0||t>=1)return
  c.save();c.globalAlpha*=1-t*t
  for(let i=0;i<count;i++){
    const a=seed+i*2.4, speed=.58+.41*cos(a*7.7)
    const dx=span*speed*cos(a),dy=span*speed*sin(a)*.51
    const altitude=(hot?.9:.46)*span*(.5+.4*cos(a*5))
    const start=max(0,t-.12)
    const u=x+dx*t*(2-t), v=y+dy*t*(2-t)-altitude*4*t*(1-t)
    const prevY=y+dy*start*(2-start)-altitude*4*start*(1-start)
    line(c,hot?(i%3===0?white:tone):(i%2?'#563820':'#af7040'),
      (hot?1.55:2.4)-t,x+dx*start*(2-start),prevY,u,v)
  }
  c.restore()
}
function dust(c,x,y,t,span,seed,count) {
  if(t<0||t>1)return
  for(let i=0;i<count;i++){
    const a=i*2.4+seed,d=span*(.45+.4*cos(i*7+seed))*ease(t)
    const r=(4+span*.24)*(.48+t)
    puff(c,'mud',x+cos(a)*d,y+sin(a)*d*.5-6*t,r,r*.73,(1-t)*.78)
  }
}
function muzzle(c,x,y,dir,age,sparse){
  if(age>=9)return
  const flash=clamp(1-age/1.65)
  if(flash>0){
    puff(c,'flame',x+dir*5,y,34*flash,24*flash,.94)
    c.beginPath();c.moveTo(x,y-4*flash)
    c.lineTo(x+dir*22*flash,y-3);c.lineTo(x,y+4*flash)
    c.fillStyle=white;c.fill()
    glint(c,x,y,12*flash,white)
  }
  // Broad, overlapping wisps drift up after the bright short flash.
  for(let i=0;i<(sparse?3:7);i++){
    const t=(age-i*.067)/8.5
    if(t<0||t>1)continue
    const r=(6+12*t)*(1+.21*cos(i*3))
    puff(c,i%3===0?'ash':'powder',x+dir*((8+12*sin(i))*ease(t)+7)-7*t,
      y+cos(i*4)*5-24*t,r,r*.94,(1-t)*.73)
  }
}
function strike(c,fx,age,x,y,z,sparse){
  const t=age/fx.flight, kind=fx.eType
  const horse=kind==='rider'||kind==='scout', lance=kind==='rider'||kind==='spear'
  const rise=horse?21:13
  const angle=atan2(y-z+rise,x)
  const dir=x<0?-1:1
  if(horse)dust(c,0,0,age/5,fx.charge?40:24,fx.sourceId,sparse?2:5)
  if(fx.type==='rope') {
    c.save()
    drawHook(c,age/fx.duration,x,y+36-z)
    c.restore()
  } else if(t<2.6) {
    const action=t<1?ease(t):1-clamp((t-1)*.63)
    c.save();c.translate(0,-rise);c.rotate(angle)
    const length=hypot(x,y-z+rise)
    const u=min(length,8)+max(0,length-8)*action
    if(lance){
      // Polished steel tip rides a long, narrow gold reflection. The streak
      // starts at the hand and retracts as the combatant recovers.
      const tail=max(4,u-19-(fx.charge?18:0))
      c.globalAlpha*=action
      if(fx.charge)for(const sign of [-1,1])
        line(c,'#ffdf8cba',2,-21,sign*9,u-3,sign)
      line(c,'#523823',2.05,4,0,u,0)
      line(c,'#d8af77',.8,4,-.48,u,-.48)
      line(c,fx.charge?gold:'#dfe8ff',1.2,tail,-.55,u,-.55)
      line(c,white,2.45,max(tail,u-7),0,u,0)
      glint(c,u,-.5,5,white)
    }else{
      // The work axe sweeps down. A mounted scout cuts up from the saddle.
      c.scale(1,(horse?-1:1)*dir)
      const a=-1.16+1.16*min(t,1.8),r=min(horse?29:20,max(11,length))
      c.globalAlpha*=action
      const h=cos(a)*r,v=sin(a)*r
      line(c,'#785337',1.74,4,0,h,v)
      line(c,horse?'#dbecf8':'#dfba89',.84,4,-.62,h,v-.62)
      for(let j=0;j<6;j++){
        const k=a-j*.15
        c.beginPath();c.arc(0,0,r,k-.17,k)
        c.lineWidth=3-j*.47;c.strokeStyle=j<2?white:gold;c.stroke()
      }
    }
    c.restore()
  }
}
function shot(c,fx,t,ax,ay,tx,ty,tone,heavy,sparse){
  const vx=tx-ax,vy=ty-ay
  const arc=min(heavy?70:36,6+hypot(vx,vy)*(heavy?.19:.12))
  const x=ax+vx*t,y=ay+vy*t-4*arc*t*(1-t)
  const angle=atan2(vy+4*arc*(2*t-1),vx)
  const ttl=heavy?.22:.165
  const count=sparse?2:heavy?6:4
  for(let n=count;n>0;n--){
    const u=max(0,t-ttl*n/count),v=max(0,t-ttl*(n-1)/count)
    const px=ax+vx*u,py=ay+vy*u-4*arc*u*(1-u)
    if(u===v)continue
    if(heavy)puff(c,n%3?'ash':'powder',px,py-n*.65,5+n,4+n,.38-n*.04)
    c.save();c.globalAlpha*=.97-.87*n/(count+1)
    line(c,tone,heavy?3:1.5,px,py,ax+vx*v,ay+vy*v-4*arc*v*(1-v))
    c.restore()
  }
  c.save();c.translate(x,y)
  if(fx.type==='stone'){
    puff(c,'flame',0,0,10,10,.72)
    oval(c,'#282327',0,0,5.1,5.1)
    oval(c,'#68615b',-.6,-.9,3.4,3.6)
    oval(c,'#ffe9be',-1.7,-2.7,1.4,1.2)
  }else if(heavy||fx.type==='peanut'){
    puff(c,'flame',0,0,12,12,.74)
    drawPayload(c,fx.type,t)
  }else{
    // All bows visibly launch a fletched shaft, including special ammunition.
    c.rotate(angle)
    line(c,'#412922',2.2,-11,0,3,0);line(c,white,1,-11,-.48,4,-.48)
    line(c,'#d3edf2',1.5,-12,-2,-8,0);line(c,'#d3edf2',1.5,-12,2,-8,0)
    line(c,'#d3edf2',1.7,0,-1.6,4,0);line(c,'#d3edf2',1.7,0,1.6,4,0)
    if(fx.type==='round'){
      puff(c,'flame',3,0,7,7,.85)
      oval(c,'#443a39',3,0,2.65,2.65)
      oval(c,'#ffd98d',3.4,-1,1.4,.9)
    }else if(fx.type!=='arrow'){
      c.rotate(-angle);puff(c,'steel',0,0,9,9,.66)
      drawPayload(c,fx.type,t)
    }
  }
  c.restore()
}
function explosion(c,x,y,z,fx,k,sparse){
  const seed=fx.sourceId*.33+fx.tick*.91
  const span=(fx.radius||2.1)*46.66
  // Scorched center and an elliptical wave over the actual splash footprint.
  c.save();c.translate(x,y)
  oval(c,'#40261e52',0,-1,22,9)
  c.save();c.globalAlpha*=1-ease(k*.87)
  c.beginPath();c.ellipse(0,0,span*ease(k),span*ease(k)*.515,0,0,tau)
  c.strokeStyle='#e3ba76b5';c.lineWidth=3.2-k*2;c.stroke();c.restore()
  dust(c,0,0,k,span,seed,sparse?5:14)
  spray(c,0,-z*.5,seed,k*1.25,51,sparse?5:11,false,amber)
  // Delayed mushroom of pale dust, soot and small lit pockets.
  for(let i=0;i<(sparse?5:14);i++){
    const p=(k-i*.008)*1.13
    if(p<0||p>=1)continue
    const phase=seed+i*2.4
    const u=cos(phase)*(11+18*p)-p*12
    const v=-z+sin(phase)*6-(26+21*sin(phase*3))*p
    const r=(8+19*p)*(1+.21*sin(phase))
    puff(c,i%4?'ash':'powder',u,v,r,r*1.17,(1-p*p)*.86)
    if(i%2&&p<.56)puff(c,'flame',u,v,r*.84,r,(1-p/.56)*.9)
  }
  const flash=clamp(1-k*4)
  if(flash>0) {
    puff(c,'flame',0,-z,48,42,flash)
    glint(c,0,-z,21*flash,white)
  }
  spray(c,0,-z,seed+2,k*1.45,47,sparse?6:15,true,amber)
  c.restore()
}

// First two poses draw heat into the throat. Frames 13/14 hold the open
// jaw at (51,-52) as the jet lands and then pulls away from the mouth.
function faultfire(c,fx,age,x,y,z,sourceSeen,targetSeen,sparse){
  const left=fx.tx==null?x<0:fx.ty-fx.y>fx.tx-fx.x
  const sign=left?-1:1,seed=fx.sourceId*.33+fx.tick*.91
  if(sourceSeen&&targetSeen&&age<5.8){
    const windup=age<2.5
    const ax=sign*(windup?45:51),ay=windup?(age<1.25?-56:-57):-52
    const heat=windup?.23+.77*age/2.5:clamp(5.2-age)
    puff(c,'flame',ax,ay,22*heat,19*heat,.94)
    glint(c,ax,ay,9*heat,white)
    if(!windup){
      const front=clamp((age-2.5)/(fx.flight-2.5)),rear=clamp((age-5)/.8)
      const width=x-ax,height=y-z-ay,length=hypot(width,height)
      c.save();c.translate(ax,ay);c.rotate(atan2(height,width))
      const a=length*rear,b=length*front
      line(c,'#ed380442',22,a,0,b,0)
      line(c,'#ff6516cc',10,a,0,b,0)
      for(let i=0;i<(sparse?10:22);i++){
        const t=(age*.42+i*.618)%1
        if(t<rear||t>front)continue
        const phase=seed+i*2.4
        const side=sin(phase)*(3+t*8),r=5+4*t+2*cos(phase)
        puff(c,'flame',length*t,side,2*r,r,.75)
        line(c,i%2?'#ffbe40':white,1.3,max(a,length*t-9),side*.73,length*t,side)
      }
      line(c,'#ffca47',6.2,a,0,b,0)
      line(c,white,3.1,a,0,b,0)
      puff(c,'flame',b,0,19,17,1)
      c.restore()
    }
  }
  if(!targetSeen||age<fx.flight)return
  const k=(age-fx.flight)/(fx.duration-fx.flight),span=46.66*fx.radius
  c.save();c.translate(x,y)
  c.globalAlpha*=clamp(2.6*(1-k))
  const wave=span*ease(k*1.6)
  c.save();c.globalAlpha*=clamp(1.4-k*1.95)
  c.beginPath();c.ellipse(0,0,wave,wave*.515,0,0,tau)
  c.strokeStyle='#ff9c34b5';c.lineWidth=4;c.stroke()
  c.strokeStyle='#ffecb2';c.lineWidth=1.2;c.stroke()
  c.restore()
  // The ground splits along fixed fault lines. Reuse each seed so the
  // cracks spread outwards without crawling when the frame rate changes.
  for(let i=0;i<(sparse?6:10);i++){
    const a=seed+i*2.4,r=wave*(.65+.21*sin(i*3.7))
    c.beginPath();c.moveTo(0,0)
    for(let j=1;j<=4;j++){
      const b=a+.15*sin(i*7+j*17)
      c.lineTo(cos(b)*r*j/4,sin(b)*r*j/4*.515)
    }
    c.strokeStyle='#442215bc';c.lineWidth=3.6;c.stroke()
    c.strokeStyle=k<.3?'#ffe677':'#ff8122';c.lineWidth=1.5;c.stroke()
  }
  dust(c,0,0,k,span,seed,sparse?4:12)
  spray(c,0,-z,seed,k*1.28,64,sparse?8:20,true,amber)
  spray(c,0,0,seed+2,k*1.15,52,sparse?4:10,false,amber)
  for(let i=0;i<(sparse?6:16);i++){
    const t=(k-i*.014)*1.34
    if(t<0||t>1)continue
    const a=seed+i*2.4,r=10+13*t,dx=cos(a)*(9+26*t),dy=-z*(1-t)-t*(45+29*sin(a))
    puff(c,'ash',dx,dy,r,r*1.3,(1-t)*.83)
    puff(c,'flame',dx,dy,r,r*1.45,1-t*1.65)
  }
  const flash=clamp(1-k*3)
  puff(c,'flame',0,-z,44,40,flash)
  glint(c,0,-z,24*flash,white)
  c.restore()
}

// Called once with the origin at the shooter's feet. A hidden endpoint
// suppresses the path and direction cues; local impacts can still be seen.
export function drawCombat(c,fx,age,dx,dy,z,sourceSeen,targetSeen,sparse=false){
  if(age<0||age>=fx.duration||!(sourceSeen||targetSeen))return
  const melee=fx.type==='hit'||fx.type==='rope'
  const heavy=fx.eType==='siege'&&fx.type!=='peanut'
  const tone=tint[fx.type]||gold
  const dir=dx<0?-1:1
  const fort=fx.eType==='keep'||fx.eType==='tower'
  const t=age/fx.flight
  const ax=dir*min(Math.abs(dx)*.43,fort?0:heavy?14:6)
  const ay=fx.eType==='keep'?-72:fort?-55:fx.eType==='siege'?-24:-15
  c.save();c.lineCap='round';c.lineJoin='round'
  if(fx.type==='faultfire'){
    faultfire(c,fx,age,dx,dy,z,sourceSeen,targetSeen,sparse)
    c.restore()
    return
  }
  if(sourceSeen&&targetSeen){
    if(melee)strike(c,fx,age,dx,dy,z,sparse)
    else{
      if(heavy)muzzle(c,ax,ay,dir,age,sparse)
      if(t<1)shot(c,fx,t,ax,ay,dx,dy-z,tone,heavy,sparse)
    }
  }
  if(targetSeen&&age>=fx.flight) {
    const k=(age-fx.flight)/(fx.duration-fx.flight)
    if(heavy){
      c.save();c.globalAlpha*=clamp((1-k)*3)
      explosion(c,dx,dy,z,fx,k,sparse);c.restore()
    }else if(fx.type!=='peanut'){
      c.save()
      const r=fx.charge?24:melee?16:11
      const flash=clamp(1-k*2.2)
      puff(c,melee?'steel':'flame',dx,dy-z,r,r,flash)
      glint(c,dx,dy-z,r*flash,white)
      spray(c,dx,dy-z,fx.tick*.91+fx.targetId,k,r*1.32,sparse?3:7,true,tone)
      c.restore()
    }
  }
  c.restore()
}

// Healing follows a real increase in health. Monks collect and deposit relics;
// they never heal, attack or add a combat event to the audio queue.
export function drawBoon(c,e,tick,height){
  const healed=tick-e.healedTick,ceremony=tick-e.ceremonyTick
  const holy=ceremony>=0&&ceremony<10
  const k=(holy?ceremony:healed)/10
  if(!(k>=0&&k<1))return
  const light=sin(PI*k),color=holy?'#ffd171':'#bbffbe'
  c.save();c.globalAlpha*=light
  const w=height*.4
  puff(c,holy?'flame':'heal',0,-height*.38,w*1.8,height*.82,.68)
  for(let j=0;j<5;j++){
    const angle=e.id+j*2.4+k*1.2
    const x=w*cos(angle),y=-height*(k+.07+.08*sin(angle))
    line(c,color,1,x,y+4*light,x,y)
    glint(c,x,y,3.5*light,white)
  }
  c.restore()
}

export function drawRubble(c,fx,t,structure,sparse){
  if(t<0||t>=1)return
  const seed=fx.x*2.7+fx.y*.3
  const r=structure?max(22,fx.radius*46.66):fx.eType==='siege'?28:15
  c.save()
  c.globalAlpha*=1-t
  oval(c,'#3c271d66',0,0,r*.8,r*.32)
  dust(c,0,0,t,r*1.22,seed,sparse?4:structure?14:7)
  if(structure||fx.eType==='siege'){
    for(let i=0;i<(sparse?4:10);i++){
      const a=i*2.4+seed
      const x=r*.59*cos(a)+7*t,y=r*.32*sin(a)-r*(.35+t)*.68
      const span=r*(.28+t*.41)
      puff(c,'ash',x,y,span,span,.8)
      if(i%2)puff(c,'flame',x,y+span*.5,span*.7,span,.9-1.3*t)
    }
    spray(c,0,-r*.24,seed,t,r*.77,sparse?6:14,false,amber)
    spray(c,0,0,seed+1,t,r*.58,sparse?4:10,true,gold)
  }
  c.restore()
}
