// Paint one recorded attack. Positions are projected pixels at 1× zoom.
// Time is fractional simulation ticks, so slow motion, LAN replays and pauses
// use the same launch, contact and recovery phases. No game RNG or timers.
import { drawPayload, drawHook, bombardScale } from './munitions.js'
import { jaws } from './quake-art.js'
import { placeArt } from './density.js'
const {sin,cos,PI,max,min,hypot,atan2}=Math
const tau=2*PI
const white='#fffbdc', gold='#ffca68', amber='#ff8938'
const tint={pulse:'#8ffffa',note:'#ffbfda',disc:'#9ee3ff',rope:'#defaff',golf:'#fff9df'}
const clamp=x=>max(0,min(x,1))
const ease=x=>1-(1-clamp(x))**3
// Small pieces of a blow that keep their shape while they move. Hundreds can
// be in the air at once, so each is painted once and then stamped.
const stamps=new Map()
function stamp(key,w,h,paint){
  let sheet=stamps.get(key)
  if(!sheet){
    sheet=document.createElement('canvas')
    sheet.width=Math.ceil(w*3);sheet.height=Math.ceil(h*3)
    const ctx=sheet.getContext('2d')
    ctx.scale(3,3);ctx.lineCap='round';ctx.lineJoin='round'
    paint(ctx)
    stamps.set(key,sheet)
  }
  return sheet
}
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
export function puff(c,tone,x,y,rx,ry,alpha){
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
function star(c,x,y,r,col){
  c.beginPath()
  c.moveTo(x-r,y)
  c.lineTo(x-r*.14,y-r*.12);c.lineTo(x,y-r*.79)
  c.lineTo(x+r*.14,y-r*.12);c.lineTo(x+r,y)
  c.lineTo(x+r*.14,y+r*.12);c.lineTo(x,y+r*.79)
  c.lineTo(x-r*.14,y+r*.12)
  c.closePath();c.fillStyle=col;c.fill()
}
function glint(c,x,y,r,col){
  if(r<.3)return
  const sheet=stamp('star'+col,24,20,ctx=>star(ctx,12,10,11,col))
  c.drawImage(sheet,x-r*12/11,y-r*10/11,r*24/11,r*20/11)
}
// Fragments are projected individually. Horizontal speed decays while the
// vertical component falls back to the ground under a constant acceleration.
function spray(c,x,y,seed,t,span,count,hot,tone){
  if(t<0||t>=1)return
  const alpha=c.globalAlpha,start=max(0,t-.12)
  c.globalAlpha=alpha*(1-t*t)
  c.lineWidth=(hot?1.55:2.4)-t
  // One path for each of the two pigments, however many sparks fly.
  for(let pigment=0;pigment<2;pigment++){
    c.beginPath()
    for(let i=0;i<count;i++){
      if((hot?i%3===0:i%2===1)!==(pigment===0))continue
      const a=seed+i*2.4, speed=.58+.41*cos(a*7.7)
      const dx=span*speed*cos(a),dy=span*speed*sin(a)*.51
      const altitude=(hot?.9:.46)*span*(.5+.4*cos(a*5))
      c.moveTo(x+dx*start*(2-start),y+dy*start*(2-start)-altitude*4*start*(1-start))
      c.lineTo(x+dx*t*(2-t),y+dy*t*(2-t)-altitude*4*t*(1-t))
    }
    c.strokeStyle=hot?(pigment?tone:white):(pigment?'#af7040':'#563820')
    c.stroke()
  }
  c.globalAlpha=alpha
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
// In a crowd the flash, star and sparks of a contact share a few painted
// frames. A smaller skirmish still draws every spark on its own path.
const FRAMES=10,VARIANTS=4
function burst(c,melee,tone,r,k,seed,x,y){
  const step=min(FRAMES-1,Math.floor(k*FRAMES)),n=(seed>>>0)%VARIANTS
  const w=r*3.4,h=r*3.7,base=r*2.4
  const sheet=stamp((melee?'blow':'shot')+tone+r+':'+n+':'+step,w,h,ctx=>{
    ctx.translate(w/2,base)
    const at=(step+.5)/FRAMES,flash=clamp(1-at*2.2)
    puff(ctx,melee?'steel':'flame',0,0,r,r,flash)
    glint(ctx,0,0,r*flash,white)
    spray(ctx,0,0,n*1.7,at,r*1.32,5,true,tone)
  })
  placeArt(c,sheet,x-w/2,y-base,w,h)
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
      c.globalAlpha*=action
      if(fx.charge)for(const sign of [-1,1])
        line(c,'#ffdf8cba',2,-21,sign*9,u-3,sign)
      if(u>4){
        c.fillStyle='#523823';c.fillRect(4,-1,u-4,2.05)
        c.fillStyle='#d8af77';c.fillRect(4,-.88,u-4,.8)
      }
      const reach=19+(fx.charge?18:0)
      const tip=stamp(fx.charge?'couched':'lance',reach+8,10,ctx=>{
        ctx.translate(reach+2,5)
        line(ctx,fx.charge?gold:'#dfe8ff',1.2,-reach,-.55,0,-.55)
        line(ctx,white,2.45,-7,0,0,0)
        star(ctx,0,-.5,5,white)
      })
      // Trim the part of the reflection that would start behind the hand.
      const cut=max(0,2.5-(u-reach-2))
      if(cut<reach)c.drawImage(tip,cut*3,0,(reach+8-cut)*3,30,u-reach-2+cut,-5,reach+8-cut,10)
    }else{
      // The work axe sweeps down. A mounted scout cuts up from the saddle.
      c.scale(1,(horse?-1:1)*dir)
      const a=-1.16+1.16*min(t,1.8),r=min(horse?29:20,max(11,length))
      c.globalAlpha*=action
      // The blade and the arc behind it turn together about the shoulder.
      const R=horse?29:20
      const blade=stamp(horse?'saber':'axe',R+4,R+4,ctx=>{
        ctx.translate(2,R+1)
        line(ctx,'#785337',1.74,4,0,R,0)
        line(ctx,horse?'#dbecf8':'#dfba89',.84,4,-.62,R,-.62)
        for(let j=0;j<6;j++){
          const k=-j*.15
          ctx.beginPath();ctx.arc(0,0,R,k-.17,k)
          ctx.lineWidth=3-j*.47;ctx.strokeStyle=j<2?white:gold;ctx.stroke()
        }
      })
      const k=r/R
      c.rotate(a);c.drawImage(blade,-2*k,-(R+1)*k,(R+4)*k,(R+4)*k)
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
  if(!heavy){
    // An arrow's wake is nearly straight, so stretch one fading streak along it.
    const u=max(0,t-ttl)
    const px=ax+vx*u,py=ay+vy*u-4*arc*u*(1-u),length=hypot(x-px,y-py)
    if(length>1){
      const wake=stamp('wake'+tone,32,4,ctx=>{
        const g=ctx.createLinearGradient(0,0,32,0)
        g.addColorStop(0,tone+'00');g.addColorStop(1,tone)
        ctx.fillStyle=g;ctx.fillRect(0,1.25,32,1.5)
      })
      c.save();c.translate(x,y);c.rotate(atan2(y-py,x-px))
      c.globalAlpha*=.85
      c.drawImage(wake,-length,-2,length,4)
      c.restore()
    }
  }else for(let n=count;n>0;n--){
    const u=max(0,t-ttl*n/count),v=max(0,t-ttl*(n-1)/count)
    const px=ax+vx*u,py=ay+vy*u-4*arc*u*(1-u)
    if(u===v)continue
    puff(c,n%3?'ash':'powder',px,py-n*.65,5+n,4+n,.38-n*.04)
    const alpha=c.globalAlpha
    c.globalAlpha=alpha*(.97-.87*n/(count+1))
    line(c,tone,3,px,py,ax+vx*v,ay+vy*v-4*arc*v*(1-v))
    c.globalAlpha=alpha
  }
  c.save();c.translate(x,y)
  if(fx.type==='stone'){
    puff(c,'flame',0,0,10,10,.72)
    oval(c,'#282327',0,0,5.1,5.1)
    oval(c,'#68615b',-.6,-.9,3.4,3.6)
    oval(c,'#ffe9be',-1.7,-2.7,1.4,1.2)
  }else if(heavy||fx.type==='peanut'){
    puff(c,fx.type==='golf'?'steel':'flame',0,0,12,12,.74)
    // One hit, with two smaller rolls that spread out and meet again at impact.
    // Launch time and shooter identity keep the recipe stable throughout a shot.
    if(fx.type==='bagel'){
      const recipe=(fx.tick+fx.sourceId)&3
      if(!sparse)for(const sign of [-1,1]){
        const spread=sin(PI*t)
        c.save()
        c.rotate(angle);c.translate(-17*spread,sign*13*spread);c.rotate(-angle)
        c.scale(.56,.56)
        drawPayload(c,'bagel',1-t,recipe+sign)
        c.restore()
      }
      drawPayload(c,'bagel',t,recipe)
    }else drawPayload(c,fx.type,t)
  }else{
    // All bows visibly launch a fletched shaft, including special ammunition.
    c.rotate(angle)
    c.drawImage(stamp('arrow',20,8,ctx=>{
      ctx.translate(14,4)
      line(ctx,'#412922',2.2,-11,0,3,0);line(ctx,white,1,-11,-.48,4,-.48)
      line(ctx,'#d3edf2',1.5,-12,-2,-8,0);line(ctx,'#d3edf2',1.5,-12,2,-8,0)
      line(ctx,'#d3edf2',1.7,0,-1.6,4,0);line(ctx,'#d3edf2',1.7,0,1.6,4,0)
    }),-14,-4,20,8)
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

// Quakehorn exhales a short, turbulent plume. Sample a repeatable noise
// field in the frame of the travelling flame, with slower eddies at its
// cooler edges. Time comes entirely from the shot's simulation timestamp.
const coals=[
  [104,69,44,0],[156,80,47,42],[202,71,22,99],[190,64,16,188],
  [242,102,14,229],[255,156,23,243],[255,202,74,251],
  [255,226,128,254],[255,243,182,255],[255,250,227,255]
]
const coalRamp=new Uint8ClampedArray(256*4)
for(let i=0;i<256;i++){
  const u=i/255*(coals.length-1),lo=Math.floor(u),k=u-lo
  for(let j=0;j<4;j++)coalRamp[4*i+j]=(1-k)*coals[lo][j]+k*coals[Math.ceil(u)][j]
}
const smokeField=new Float32Array(4096)
let ashSeed=37
for(let i=0;i<smokeField.length;i++){
  ashSeed=(Math.imul(ashSeed,1664525)+1013904223)>>>0
  smokeField[i]=(ashSeed>>>16)/32768-1
}
function eddy(u,v){
  const x=Math.floor(u),y=Math.floor(v),dx=u-x,dy=v-y
  const fx=dx*dx*(3-2*dx),fy=dy*dy*(3-2*dy)
  const a=(y&63)*64,b=((y+1)&63)*64,l=x&63,r=(x+1)&63
  return (1-fy)*((1-fx)*smokeField[a+l]+fx*smokeField[a+r])+
    fy*((1-fx)*smokeField[b+l]+fx*smokeField[b+r])
}

// Reuse one small texture for the visible portion of each breath. The
// horizontal step grows for extreme modded weapon ranges, bounding work.
let plume
function breath(c,age,dx,dy,seed,sparse){
  const length=hypot(dx,dy)
  if(length<1)return
  const front=clamp((age-2.5)/1.5),rear=clamp((age-5)/.8)
  const a=rear*length,b=front*length
  const spread=min(1,.43+length/140),lift=dx/length
  const h=80,step=max(sparse?1.6:1,length/500)
  const first=Math.floor((a-18)/step)*step,w=Math.ceil((b+22-first)/step)
  if(!plume){
    const sheet=document.createElement('canvas');sheet.width=560;sheet.height=h
    const ctx=sheet.getContext('2d')
    plume={sheet,ctx,data:ctx.createImageData(sheet.width,h)}
  }
  const {sheet,ctx,data}=plume,rgba=data.data
  const phase=seed%61,flow=age*(14+min(length,200)*.06)
  for(let j=0;j<w;j++){
    const u=first+(j+.5)*step,t=clamp(u/length)
    const radius=3.2+16*t*spread
    const arc=-lift*19*t*(1-t)
    const end=max(0,a-u,u-b)/radius
    const center=arc+.23*radius*eddy((u-flow)*.047,phase)
    const flicker=.26*eddy((u-flow)*.068,phase+9)
    for(let row=0;row<h;row++){
      const i=(row*sheet.width+j)*4
      const v=row+.5-h/2,side=(v-center)/radius
      if(Math.abs(side)>1.95||end>1.6){rgba[i+3]=0;continue}
      const stream=u-flow*(1-.15*min(1,side*side))
      const billow=eddy(stream*.056,v*.105+phase)
      const detail=eddy((u-flow)*.175+phase,v*.24)
      const fine=eddy((u-1.2*flow)*.26,v*.53+phase)
      const edge=Math.abs(side)*.29
      const heat=1.02-.37*t-(side*side+.88*end*end)*.71+
        (.27+t*.65+edge)*(billow*.56+detail*.42+fine*.3+flicker)
      if(heat<=0){rgba[i+3]=0;continue}
      const n=min(255,Math.floor(heat*255))*4
      rgba[i]=coalRamp[n];rgba[i+1]=coalRamp[n+1];rgba[i+2]=coalRamp[n+2];rgba[i+3]=coalRamp[n+3]
    }
  }
  ctx.putImageData(data,0,0,0,0,w,h)
  c.save();c.rotate(atan2(dy,dx))
  c.drawImage(sheet,0,0,w,h,first,-h/2,w*step,h)
  for(let i=0;i<(sparse?10:27);i++){
    const t=(age*.39+i*.618)%1
    if(t<rear||t>front)continue
    const angle=seed+i*2.4,v=sin(angle)*(3+23*t*spread)-lift*19*t*(1-t)
    const u=t*length
    line(c,i%3?'#ffe397ce':'#ff8934cf',.8,max(a,u-3-3*cos(angle*7)),v*.94,u,v)
  }
  c.restore()
}
function faultfire(c,fx,age,x,y,z,sourceSeen,targetSeen,sparse){
  const left=fx.tx==null?x<0:fx.ty-fx.y>fx.tx-fx.x
  const sign=left?-1:1,seed=fx.sourceId*.33+fx.tick*.91
  if(sourceSeen&&targetSeen&&age<5.8){
    const windup=age<2.5
    const [offset,ay]=jaws[Math.floor(age*.8)],ax=sign*offset
    const heat=windup?.23+.77*age/2.5:clamp(5.5-age)
    puff(c,'flame',ax,ay,16*heat,14*heat,.8*heat)
    puff(c,'flame',ax,ay,6*heat,5*heat,heat)
    if(!windup){
      c.save();c.translate(ax,ay)
      breath(c,age,x-ax,y-z-ay,seed,sparse)
      c.restore()
    }
  }
  if(!targetSeen||age<fx.flight)return
  const k=(age-fx.flight)/(fx.duration-fx.flight),span=46.66*fx.radius
  c.save();c.translate(x,y)
  // Three staggered plumes of embers, ash and loosened soil. Hot gases
  // rise while the dust front follows the projection of the ground.
  puff(c,'ash',0,0,41,15,(1-k)*.85)
  dust(c,0,0,k,span*.76,seed,sparse?5:13)
  spray(c,0,0,seed+2,k*1.57,48,sparse?5:11,false,amber)
  for(let i=0;i<(sparse?9:25);i++){
    const t=clamp((k-i*.007)*1.22),a=seed+i*2.4
    if(!t||t>=1)continue
    const r=(5+t*18)*(1+.31*cos(a*5))
    const dx=cos(a)*(4+32*t)+10*t,dy=-z*(1-t)-t*(38+22*sin(a))
    puff(c,'ash',dx,dy,r*1.15,r*1.35,(1-t)*.92)
    puff(c,'mud',dx,dy-r*.32,r,r*.9,(1-t)*.28)
    if(t<.38)puff(c,'flame',dx,dy,r*.6,r*1.8,.9-t*2.34)
  }
  for(let i=0;i<(sparse?6:18);i++){
    const t=(k-(i%6)*.034)*1.46
    if(t<0||t>=1)continue
    const a=seed+i*2.4,d=span*(.53+.25*cos(a*3.7))*t*(2-t)
    const dx=cos(a)*d,dy=sin(a)*d*.515
    const u=dx+4*t,v=dy-4*t*(1-t)*(14+11*sin(a*7))
    puff(c,'flame',u,v,5*(1-t),9*(1-t),.92-t)
    line(c,i%2?'#ffb048ce':'#ffe493d1',.9,u-2*cos(a)*(1-t),v+3*(1-t),u,v)
  }
  const heat=clamp(1-k*3.75)
  puff(c,'flame',0,-z,31,27,heat*.83)
  puff(c,'flame',0,-z,12,10,heat)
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
  if(sparse&&!heavy&&fx.type!=='peanut'&&fx.type!=='faultfire'&&!(sourceSeen&&t<2.6)){
    if(targetSeen&&t>=1)burst(c,melee,tone,fx.charge?24:melee?16:11,(age-fx.flight)/(fx.duration-fx.flight),fx.tick+fx.targetId,dx,dy-z)
    return
  }
  const scale=fx.type==='bagel'?bombardScale:1
  const ax=dir*min(Math.abs(dx)*.43,fort?0:heavy?14*scale:6)
  const ay=fx.eType==='keep'?-72:fort?-55:fx.eType==='siege'?-24*scale:-15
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
    }else if(fx.type!=='peanut'&&sparse){
      burst(c,melee,tone,fx.charge?24:melee?16:11,k,fx.tick+fx.targetId,dx,dy-z)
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
