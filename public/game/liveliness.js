// Small movements that make a town and its battles feel alive. Each is a few
// painted frames copied into place. Nothing here is part of the simulation.
import {puff} from './combatfx.js'
import {drawArt,placeArt} from './density.js'
import {drawPennant} from './fabric.js'
import {workBeat} from './muster.js'

const {sin,cos,min,max,PI,floor}=Math
const hash=(n,k)=>{const v=sin(n*12.9898+k*78.233)*43758.5453;return v-floor(v)}
const film=(count,w,h,paint)=>Array.from({length:count},(_,i)=>{
  const sheet=document.createElement('canvas')
  sheet.width=Math.ceil(w*3);sheet.height=Math.ceil(h*3)
  const c=sheet.getContext('2d')
  c.scale(3,3);paint(c,i/count)
  return sheet
})

// Tumbling splinters and stones. Stepping through the shapes makes them spin.
let shards
export function drawShard(c,n,x,y,size,wood){
  shards??=[false,true].map(timber=>film(6,8,8,(c,f)=>{
    c.translate(4,4);c.rotate(f*PI*(timber?1:2))
    const w=timber?3.4:2.7,h=timber?1.1:2.2
    c.beginPath()
    for(const [u,v] of [[-w,-h*.4],[-w*.3,-h],[w*.7,-h*.8],[w,h*.3],[w*.2,h],[-w*.8,h*.7]])c.lineTo(u,v)
    c.closePath();c.fillStyle=timber?'#7a5535':'#a3927b';c.fill()
    c.beginPath();c.moveTo(-w,-h*.4);c.lineTo(-w*.3,-h);c.lineTo(w*.7,-h*.8);c.lineTo(-w*.1,0);c.closePath()
    c.fillStyle=timber?'#b78a5c':'#d9cbb2';c.fill()
  }))
  c.drawImage(shards[wood?1:0][n%6],x-size,y-size,2*size,2*size)
}

// Thick, lumpy dust lit from the upper left, in a few shapes of each kind.
const clouds=new Map()
const smokes={
  dust:['240,227,200','207,184,143','148,122,84'],ash:['206,199,190','143,135,126','84,77,71'],
  soot:['128,119,112','74,67,63','38,34,33']
}
export function billow(c,tone,n,x,y,r,alpha,flat=1){
  if(alpha<.02||r<1)return
  const key=tone+n%4
  let sheet=clouds.get(key)
  if(!sheet){
    sheet=document.createElement('canvas');sheet.width=sheet.height=132
    const ctx=sheet.getContext('2d'),seat=n%4*41+tone.length*7;let roll=0
    const random=()=>hash(seat,++roll)
    const [light,body,dark]=smokes[tone]
    ctx.translate(66,66)
    for(let i=0;i<26;i++){
      const a=random()*2*PI,d=Math.sqrt(random())*34,u=cos(a)*d,v=sin(a)*d*.86,q=13+random()*14
      const g=ctx.createRadialGradient(u-q*.32,v-q*.4,q*.05,u,v,q),shadow=max(0,min(1,(u+v)/52+.35))
      const mix=random()<.5?light:body
      g.addColorStop(0,'rgba('+(shadow>.7?body:mix)+',.5)');g.addColorStop(.5,'rgba('+(shadow>.62?dark:body)+',.3)');g.addColorStop(1,'rgba('+dark+',0)')
      ctx.fillStyle=g;ctx.fillRect(u-q,v-q,2*q,2*q)
    }
    clouds.set(key,sheet)
  }
  c.globalAlpha=min(1,alpha)
  c.drawImage(sheet,x-r,y-r*flat,2*r,2*r*flat)
}

// Fire. Tongues are born at the foot of the flame, narrow as they rise and
// tear off at the tip. The last frame leads back into the first.
const FLAMES=12
let fire
const flames=()=>fire??=film(FLAMES,30,46,(c,f)=>{
  c.translate(15,41)
  c.globalCompositeOperation='lighter'
  const tongue=(x,y,r,stops)=>{
    c.save();c.translate(x,y);c.scale(r*.78,r*1.35)
    const g=c.createRadialGradient(0,.25,0,0,0,1)
    stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s))
    c.fillStyle=g;c.fillRect(-1,-1,2,2);c.restore()
  }
  for(let i=0;i<20;i++){
    const p=(i*.618+f)%1,seat=hash(i,1)*2-1
    const x=seat*8.6*(1-p*.82)+sin(i*2.4+p*5.6)*(1+3.4*p),y=-1-35*p**1.12
    const r=(8.6-6.6*p)*(.72+.42*hash(i,2)),a=min(1,p*7)*(1-p)**.6
    tongue(x,y,r,['rgba(255,120,24,'+(.46*a)+')','rgba(232,64,12,'+(.3*a)+')','rgba(150,20,0,0)'])
    if(p<.62)tongue(x*.62,y*.78,r*.56,['rgba(255,240,170,'+(.62*a)+')','rgba(255,186,58,'+(.36*a)+')','rgba(255,120,20,0)'])
  }
})

// A building smokes once it has lost a third of its strength and burns when
// it is close to falling. Repairs put the fire out again.
// A whole town on fire shares its smoke out, so no fire goes missing.
let burning=0,alight=0,instant=0
export function drawBlaze(c,e,time,{width,height},sparse){
  const health=e.hp/e.maxHp
  if(health>=.66||e.progress<1)return
  if(instant!==time){instant=time;alight=burning;burning=0}
  burning++
  const id=e.id||0,heavy=health<.4,dire=health<.2
  const seats=width>90?(dire?4:heavy?3:1):dire?2:1
  for(let i=0;i<seats;i++){
    const x=(hash(id,i*3)-.5)*width*.5,y=-height*(.16+.38*hash(id,i*3+1))
    const n=sparse||alight>9?2:alight>4?3:heavy?6:3
    for(let j=0;j<n;j++){
      const p=(time*(.27+.04*i)+j/n+hash(id,i))%1,r=5+(heavy?20:12)*p
      billow(c,heavy?'soot':'ash',i+j,x+(heavy?21:14)*p+2*sin(time*1.4+j*2+i),y-10-(heavy?max(58,height*.7):38)*p,r,min(1,p*7)*(1-p)**1.2*(heavy?.9:.6))
    }
    c.globalAlpha=1
    if(!heavy)continue
    const sheet=flames()[floor(time*13+i*5+id)%FLAMES],s=(dire?1.05:.8)*(width>90?1:.72)*(.86+.3*hash(id,i+9))
    // Three sizes are plenty, and each keeps an exact copy for the screen.
    const k=s<.72?.62:s<.92?.82:1.04
    puff(c,'flame',x,y-9*k,21*k,17*k,.3+.09*sin(time*17+i*3+id))
    placeArt(c,sheet,x-15*k,y-41*k+5,30*k,46*k)
  }
}

export function drawEmber(c,x,y,phase,size){
  if(size<.12)return
  c.drawImage(flames()[floor(phase*13)%FLAMES],x-15*size,y-41*size,30*size,46*size)
}

// Hearths and forges. One looped picture of a rising wisp per chimney.
const WISPS=20
let wisp
const wisps=()=>wisp??=film(WISPS,26,40,(c,f)=>{
  c.translate(6,37)
  for(let i=0;i<6;i++){
    const p=(i/6+f)%1,r=1.7+5*p
    const x=p*11+sin(p*5+i)*1.1,y=-31*p,a=min(1,p*7)*(1-p)*.5
    const g=c.createRadialGradient(x,y,0,x,y,r)
    g.addColorStop(0,'rgba(236,228,214,'+a+')');g.addColorStop(.5,'rgba(214,205,190,'+a*.6+')');g.addColorStop(1,'rgba(200,190,176,0)')
    c.fillStyle=g;c.fillRect(x-r,y-r,2*r,2*r)
  }
})
export function drawWisp(c,x,y,time,id,scale=1){
  const sheet=wisps()[floor(time*9+id*7)%WISPS]
  placeArt(c,sheet,x-6*scale,y-37*scale,26*scale,40*scale)
}

// Cloth. The ripple travels from the pole to the fly in ten steps.
const FLUTTER=10,cloths=new Map()
export function drawFlutter(c,color,x,y,w,h,pole,pride,time,id,tilt=0){
  const key=(pride?'pride':color)+w+':'+h
  let frames=cloths.get(key)
  const wide=w*1.35+8,tall=Math.max(pole,h*1.5)+14,ox=5,oy=pole+7
  if(!frames){
    frames=film(FLUTTER,wide,tall,(c,f)=>drawPennant(c,color,ox,oy,w,h,pole,{pride,wind:tilt-f*2*PI}))
    if(cloths.size>40)cloths.clear()
    cloths.set(key,frames)
  }
  const sheet=frames[floor(time*10+id*3)%FLUTTER]
  placeArt(c,sheet,x-ox,y-oy,sheet.width/3,sheet.height/3)
}

// Dust kicked up by builders, and the thump when the last beam goes in.
export function drawWorks(c,e,time,{radius}){
  for(let i=0;i<5;i++){
    const p=(time*.8+i*.2)%1,a=floor(time*.8+i*.2)*2.4+i*1.9+(e.id||0)
    billow(c,'dust',i,cos(a)*radius*.8,sin(a)*radius*.36-13*p,5+radius*.13*(1+p),min(1,p*8)*(1-p)*.85,.8)
  }
  c.globalAlpha=1
}
export const SETTLE=5
export function settle(age){
  const t=age/SETTLE
  return 1+.075*sin(t*PI*2.2)*(1-t)**1.6
}
export function drawThump(c,age,{radius}){
  const p=age/SETTLE
  for(let i=0;i<9;i++){
    const a=i*2*PI/9+.3,d=radius*(.72+.5*p*(2-p)),r=5+radius*.17*p
    puff(c,'mud',cos(a)*d,sin(a)*d*.46-2*p,r,r*.6,(1-p)*.7)
  }
}

// Chips fly from the pick, the scythe and the hammer on the beat of the blow.
const inks={gold:['#ffe28a','#d99a2b','#fff6d2'],food:['#d8b24a','#f2d98a','#8c9a3e'],wood:['#c79055','#8a5a30','#ecc88e'],build:['#c8a06a','#8d7a63','#ffe2a0']}
const sprays=new Map()
export function drawChips(c,e,tick,kind){
  const beat=workBeat(e,tick)
  if(!(beat<3.6)||!inks[kind])return
  let frames=sprays.get(kind)
  if(!frames)sprays.set(kind,frames=film(6,26,24,(c,f)=>{
    c.translate(6,17)
    const t=(f+.08)
    for(let i=0;i<8;i++){
      const a=-.35-1.6*hash(i,4),v=11+11*hash(i,5),s=(1.9-.9*t)*(.7+.6*hash(i,6))
      const x=cos(a)*v*t,y=sin(a)*v*t+15*t*t
      c.globalAlpha=1-t**2
      c.fillStyle=inks[kind][i%3];c.fillRect(x-s/2,y-s/2,s,s*.8)
    }
  }))
  const sheet=frames[min(5,floor(beat/.6))],side=e.flip?-1:1
  if(side<0){c.save();c.scale(-1,1)}
  drawArt(c,sheet,6,-20,26,24)
  if(side<0)c.restore()
}

// Once in a while a few birds cross the view and their shadows cross the
// ground. They live in the landscape, so they stay put when the camera moves.
const WINGS=8
let birds
const flock=()=>birds??=film(WINGS,20,14,(c,f)=>{
  c.translate(10,7);c.lineCap='round'
  const beat=sin(f*2*PI),tip=-4.6*beat
  for(const side of [-1,1]){
    c.beginPath();c.moveTo(0,0)
    c.quadraticCurveTo(side*3.4,-1.8-beat*2.2,side*8.2,tip)
    c.quadraticCurveTo(side*4,.6-beat*1.1,0,1.5)
    c.closePath();c.fillStyle=side<0?'#e9ece9':'#c9d0d2';c.fill()
    c.beginPath();c.moveTo(side*6.2,tip*.66);c.lineTo(side*8.2,tip);c.strokeStyle='#30363c';c.lineWidth=1.1;c.stroke()
  }
  c.beginPath();c.ellipse(0,.5,1.5,3,0,0,2*PI);c.fillStyle='#f6f5ee';c.fill()
  c.beginPath();c.ellipse(0,-2.2,.7,1.1,0,0,2*PI);c.fillStyle='#d98c2f';c.fill()
})
export function createSky(){
  let party=null,next=0
  return (c,v)=>{
    if(v.calm)return
    if(!next)next=v.time+9+Math.random()*14
    if(!party){
      if(v.time<next)return
      const side=Math.random()<.5?-1:1,w=v.maxX-v.minX,h=v.maxY-v.minY
      party={born:v.time,side,count:3+floor(Math.random()*4),speed:88+Math.random()*30,
        x:side>0?v.minX-90:v.maxX+90,y:v.minY+h*(.15+.55*Math.random()),drop:(Math.random()-.5)*.3,far:w+420}
    }
    const {born,side,count,speed,x,y,drop,far}=party,gone=(v.time-born)*speed
    if(gone>far){party=null;next=v.time+22+Math.random()*34;return}
    for(let i=0;i<count;i++){
      const rank=Math.ceil(i/2),wing=i%2?1:-1
      const u=x+side*(gone-rank*17)+sin(v.time*.7+i)*3,w=y+gone*drop+wing*rank*10+cos(v.time*.9+i*2)*2
      if(u<v.minX-30||u>v.maxX+30)continue
      c.globalAlpha=.2
      c.fillStyle='#10180f';c.beginPath();c.ellipse(u+16,w+74,6.4,2.4,0,0,2*PI);c.fill()
      c.globalAlpha=1
      // Beat a few times, then glide.
      const glide=(v.time*.42+i*.13)%1>.62
      drawArt(c,flock()[glide?1:floor(v.time*11+i*3)%WINGS],u-10,w-7,20,14)
    }
  }
}
