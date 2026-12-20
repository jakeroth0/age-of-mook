// Specialist silhouettes share the standard ground anchor and five atlas poses.
// Paint once at the same density as the muster sheet, then blit on the field.
import {paintMuster,musterReady} from './muster.js'

const sizes={
  guard:{width:30,height:28,radius:15},
  crossbow:{width:33,height:26,radius:15},
  ram:{width:56,height:31,radius:26}
}
export function specialistSize(e){
  const type=e.variant||e.type
  if(Object.hasOwn(sizes,type))return sizes[type]
}

const ink='#30221d', ebony='#211920', gold='#c08a45', glint='#ffde93'
const iron='#514d51', steel='#a5a6a3', bright='#f8f1cd'
const tau=Math.PI*2
function path(c,coords) {
  c.beginPath()
  c.moveTo(coords[0],coords[1])
  for(let n=2;n<coords.length;n+=2)c.lineTo(coords[n],coords[n+1])
}
function poly(c,fill,...coords){
  path(c,coords);c.closePath();c.fillStyle=fill;c.fill()
}
function line(c,stroke,w,...coords){
  path(c,coords);c.strokeStyle=stroke;c.lineWidth=w;c.stroke()
}
function oval(c,color,x,y,rx,ry=rx){
  c.beginPath();c.ellipse(x,y,rx,ry,0,0,tau);c.fillStyle=color;c.fill()
}
function gradient(c,x1,y1,x2,y2,...stops){
  const g=c.createLinearGradient(x1,y1,x2,y2)
  stops.forEach((s,i)=>g.addColorStop(i/(stops.length-1),s))
  return g
}
function metal(c,x,y,w){
  return gradient(c,x,y,x+w,y,ink,'#817b71','#e1ded0','#87898a','#504547',ebony)
}
function shadow(c,r){
  c.save();c.translate(-2,0);c.scale(r,r*.36)
  const g=c.createRadialGradient(0,0,0,0,0,1)
  g.addColorStop(0,'#271907af');g.addColorStop(.52,'#21160876');g.addColorStop(1,'#150f0600')
  oval(c,g,0,0,1);c.restore()
}
function boss(c,x,y,r){
  oval(c,ink,x,y,r);oval(c,gold,x,y-.1,r*.78);oval(c,glint,x-r*.18,y-r*.32,r*.42)
}

// Clip out the longbow and its string. Keep the artist's boots, mail,
// travelling cloak and quiver on the marksman. Guards wear a closed helm.
function footman(c,color,pose,guard){
  const fighting=pose>=3
  c.save()
  path(c,[-17,4,14,4,14,-3,4.7,-5.8,3,-9,3.3,-15,3.1,-25,guard?-2:-15,-26,guard?-2:-15,-19,-17,-14])
  c.closePath();c.clip()
  const painted=paintMuster(c,{type:'archer',artPose:fighting?3:pose},color,0,false,0)
  c.restore()
  if(!painted){
    const stride=fighting?7:pose===1?2:5
    for(const d of [1,-1]){
      const x=d*stride
      line(c,ink,3.1,0,-10,x,-1,x+1,-1)
      line(c,'#986f4c',1.8,0,-10,x,-2)
    }
    poly(c,ink,-2,-20,-9,-8,-4,-6,4,-9,3,-18)
    poly(c,color,-2,-19,-8,-9,-4,-8,0,-14)
    oval(c,ink,1,-20,3.1,3.9);oval(c,color,0,-21,2.8,3.1)
    oval(c,'#e6ae7b',2,-20,1.2,1.8)
  }
}

function shield(c,color){
  // Convex kite, brass edging, raised central boss and a split chevron.
  poly(c,ebony,-5,-6.5,-1.3,-8.8,5,-7,5.2,-1,3.6,3.5,.6,7.7,-3.6,4,-5.2,.2)
  poly(c,gold,-4.5,-6,-.9,-8,4.5,-6.5,4.5,-1,3,3,.6,6.5,-3,3.3,-4.5,.2)
  poly(c,color,-3.9,-5.6,-.8,-7.2,3.9,-6.1,3.8,-1,2.4,2.6,.6,5.4,-2.4,2.8,-3.9,0)
  poly(c,bright,-3.7,-2,-.4,-5.9,3.8,-3.4,3.8,-1.6,-.2,-3.5,-3.7,.2)
  poly(c,'#2e131357',-.8,-7.3,3.9,-6.1,3.8,-1,2.4,2.6,.6,5.5)
  line(c,glint,.55,-4.4,-.4,-4.4,-6,-1,-8,4,-6.6)
  line(c,'#ffebb38a',.6,-.8,-6.8,.5,5)
  boss(c,-.1,-.6,1.6)
  for(const x of [-3,3])boss(c,x,-5,.45)
}

function guard(c,color,pose){
  const strike=pose===3, ready=pose===4
  footman(c,color,pose,true)
  const x=pose>=3?0:1.2
  c.save();c.translate(x,pose>=3?1:0)
  // Plated breast and a layered shoulder under the helmet rim.
  poly(c,ink,-4,-17,.4,-20,4,-16,3,-10,-3,-10)
  poly(c,metal(c,-4,-16,8),-3,-17,1,-19,3.7,-16,2,-12,-2,-11)
  for(let y=-15;y<-10;y+=1.5)line(c,'#463936a6',.55,-3,y,2,y-1)
  oval(c,ink,-2.8,-16,3.2,2.3)
  oval(c,metal(c,-5.8,-16,6),-2.8,-16.4,3,2)
  line(c,glint,.46,-5.4,-16.8,-4,-18,-2,-18.3)
  // Crest and slit visor with turned cheek pieces.
  poly(c,ink,1,-24,-2,-27.5,-5,-27,-7,-24,-4,-25,-2,-23)
  poly(c,color,.6,-24,-2,-27,-5,-26.6,-6.4,-24.6,-4,-25.7,-1,-23)
  poly(c,ebony,-3,-20,-2.6,-23,-1,-25,2,-25,3.6,-23,4.2,-19,2,-17,-2,-18)
  oval(c,metal(c,-3,-22,7),.35,-21.9,3.35,3)
  line(c,ebony,1.35,-2,-21.6,3.7,-22)
  line(c,glint,.52,-2.9,-22,-1,-22.7,3.5,-22.7)
  poly(c,metal(c,-1,-19,5),-.8,-20.9,4,-21.2,3.2,-18.3,1,-17.5,-.4,-18.6)
  line(c,bright,.4,.4,-21,3.7,-21.2)
  for(const d of [1,2,3])line(c,iron,.38,d,-20.3,d-.2,-19)
  boss(c,-1.6,-21,.65)
  // Wrist rotates independently of the blocking arm.
  const sx=strike?7:ready?4.8:4.3, sy=strike?-14:ready?-17:-12.8
  line(c,ebony,3.5,2,-16,3.8,-13,sx,sy)
  line(c,steel,2,2,-16,3.8,-13,sx,sy)
  c.save();c.translate(sx,sy);c.rotate(strike?1.49:ready?-.14:pose===1?.2:pose===2?.59:.42)
  line(c,ink,1.5,0,1.9,0,-2.8)
  boss(c,0,1.9,.87)
  poly(c,ebony,-1.35,-2,1.35,-2,1,-11,0,-14,-1.2,-11)
  poly(c,steel,-.9,-2,.8,-2,.6,-11,0,-13,-.8,-11)
  poly(c,bright,-.9,-2,0,-2,0,-12.9,-.8,-11)
  line(c,ink,1.5,-2.2,-2,2.3,-2)
  line(c,gold,.85,-2.2,-2,2.3,-2)
  line(c,glint,.36,-2,-2.3,1,-2.3)
  oval(c,iron,0,0,1.3,1.3);line(c,steel,.65,-.8,-.55,.9,-.65)
  c.restore()
  c.translate(strike?-2.6:ready?.8:-1.3,ready?-13:-11.1)
  c.rotate(strike?-.21:ready?.12:-.05)
  shield(c,color);c.restore()
}

function crossbow(c,color,pose){
  const shot=pose===3, reload=pose===4
  footman(c,color,pose,false)
  const y=shot?-16.6:reload?-12:-13.9
  // The stock sits across the forward hand. Its far limb runs behind it.
  line(c,ink,3.1,1,-16,3,-12.5,6,y+1)
  line(c,'#886140',2.1,1,-16,3,-12.5,6,y+1)
  c.save();c.translate(shot?-1:-.5,y)
  c.rotate(shot?-.05:reload?.56:pose===1?.05:pose===2?.3:.19)
  const brace=shot?11:reload?6:2
  line(c,ink,.65,6,-6.8,brace,-1.3,12.8,5.5)
  line(c,'#ecdbab',.36,6,-6.8,brace,-1.3,12.8,5.5)
  poly(c,ebony,-4,-.8,1,-2.2,12,-2.1,12,.2,3,.6,.6,1.6,-3,1)
  poly(c,'#9b542d',-3,-.2,1,-1.8,11,-1.7,11,-.1,3,.1,-1,.8)
  line(c,'#edbb71',.56,-2,-.4,2,-1.4,11,-1.5)
  line(c,ink,1.1,3,-1.4,3,.7,4,1.5)
  const limb=[6,-6.8,9.7,-5.5,12,-2.9,13.6,.1,14,3.7,12.8,5.5]
  line(c,ebony,2.3,...limb)
  line(c,steel,1.25,...limb)
  line(c,bright,.49,6,-7,9.7,-5.9,12,-3.3,13.7,-.2,14.3,3.5)
  line(c,ink,1.25,10,-.3,10,-2.5)
  boss(c,10.5,-1,1)
  if(!shot){
    line(c,ebony,.97,1,-2.3,15,-2.3)
    line(c,bright,.44,1,-2.5,15,-2.5)
    poly(c,steel,14,-3.5,17,-2.5,14,-1.6)
    line(c,bright,.46,14,-3.4,16.7,-2.5)
    poly(c,color,.3,-3.5,2,-3.5,3,-2.5,1,-2.4)
  }
  oval(c,ink,6,.5,1.7,1.2);oval(c,'#d99a69',6,.4,1.2,.8)
  c.restore()
  const hand=reload?4:1
  line(c,ink,3.7,-3,-15,-3.6,y+2,hand,y)
  line(c,'#765137',2.8,-3,-15,-3.6,y+2,hand,y)
  line(c,'#c18954',.56,-3,-16,-3.8,y+1,hand,y-.75)
  oval(c,metal(c,-6,-16,5),-3.6,-15.5,2.5,2.1)
  line(c,glint,.46,-5.5,-15,-4,-16.7,-2,-16.5)
  oval(c,'#c17f4f',hand,y,1.35,1)
}

function wheel(c,x,y,phase){
  c.save();c.translate(x,y);c.transform(.83,-.2,0,1,0,0)
  oval(c,ebony,-1,0,5.1)
  oval(c,'#603c24',0,0,5)
  oval(c,ink,0,0,3.8)
  for(let j=0;j<8;j++){
    c.save();c.rotate(phase+j*tau/8)
    line(c,'#a77245',.82,0,0,0,4)
    line(c,'#d19d65',.27,-.2,.5,-.2,3.4)
    oval(c,'#3e3028',0,4.52,.28)
    c.restore()
  }
  c.beginPath();c.arc(0,0,4.95,0,tau);c.lineWidth=.65
  c.strokeStyle=gradient(c,0,-5,0,5,bright,'#887260',ink);c.stroke()
  oval(c,iron,.15,0,1.9);boss(c,.5,0,1.5)
  c.restore()
}
function beam(c,x,y,u,v,w=2){
  line(c,ink,w+1,x,y,u,v)
  line(c,'#89532f',w,x,y,u,v)
  line(c,'#d69958',w*.29,x,y-w*.3,u,v-w*.3)
}
function ram(c,color,pose){
  const strike=pose===3, windup=pose===4
  const phase=pose===1?.26:pose===2?.5:0
  const dx=strike?4.8:windup?-2:0
  // The open gable exposes the slung log, its chains and iron-bound tip.
  wheel(c,12,-10,phase)
  poly(c,ebony,-18,-8,-15,-20,12,-26,18,-17,17,-9,-8,-1)
  beam(c,-8,-8,17,-14,3)
  beam(c,8,-8,17,-13,2.3)
  beam(c,17,-11,17,-21)
  for(const x of [10,15]){
    line(c,ebony,1.2,x,-22,x+dx,-14)
    line(c,steel,.45,x-.2,-22,x+dx-.2,-14)
  }
  c.save();c.translate(dx,-dx*.22)
  const timber=gradient(c,0,-17,1,-11,'#faaf5c','#995630','#3d261b')
  poly(c,ink,0,-12,20,-18,21,-11,1,-5)
  poly(c,timber,2,-12,20,-17.4,20,-11.4,2,-6.5)
  line(c,'#e3a961',.63,8,-12.1,20,-15.9)
  line(c,'#592d1b',.5,10,-10.2,20,-13.3)
  for(const x of [15.2,18,20.3]){
    const y=-13.4-(x-15)*.29
    oval(c,ebony,x,y,2.4,3.8)
    oval(c,metal(c,x-2.2,y,4.4),x+.34,y-.1,2.2,3.55)
  }
  oval(c,iron,21.2,-14.9,2.1,3.3)
  oval(c,steel,21.7,-15,1.8,2.8)
  poly(c,iron,21.5,-17.4,24,-15.6,24,-14.2,21.5,-12.6)
  line(c,bright,.6,20.8,-16.7,21.4,-17.5,23.9,-15.6)
  c.restore()

  // Timber truss, side boarding and the near pair of spoked wheels.
  poly(c,ink,-19,-16,9,-22,9,-7,-19,-1)
  for(let j=0;j<4;j++){
    const y=-14+j*2.5
    line(c,j%2?'#82502c':'#945e37',2.2,-18,y,8,y-6)
    line(c,'#ffdc8b5e',.5,-18,y-.7,8,y-6.7)
    line(c,'#3c1d154f',.42,-16+j,y+.1,6-j,y-4.9+j*.4)
  }
  beam(c,-18,-3,8,-9,2.7)
  for(const x of [-17,-5,7]){
    const y=-4-(x+17)*.23
    beam(c,x,y,x,y-11)
    boss(c,x,y-8.3,.74)
  }
  beam(c,-16,-12,-6,-7,1.45);beam(c,-4,-7,6,-17,1.45)
  wheel(c,-13,-3.2,phase);wheel(c,4,-7,phase)
  // Staggered planks converge on a ridge. Three iron straps cap the eaves.
  poly(c,ink,-20,-14,-12,-25,12,-30.6,20,-22,7,-20)
  poly(c,'#6b4228',8,-20,12.4,-29,18.8,-22)
  beam(c,12,-29,19,-21,1.6)
  poly(c,ink,-21,-14,6,-20,13,-31,-13.5,-25)
  const tones=['#ad7544','#ba8150','#966038','#a0683d']
  for(let i=0;i<12;i++){
    const x=-20+i*2.16,y=-15-i*.48
    poly(c,tones[i%4],x,y,x+1.94,y-.43,x+8.1,y-9.82,x+6.15,y-9.39)
    line(c,'#fbd18877',.51,x+.15,y-.24,x+6.21,y-9.12)
    line(c,'#693e297d',.33,x+1.5,y-1.42,x+4.2,y-5.37)
  }
  for(const x of [-18.5,-7.6,3.5]){
    const y=-14.5-(x+19)*.222
    line(c,ink,2.6,x,y,x+6.4,y-10)
    line(c,iron,1.95,x,y,x+6.4,y-10)
    line(c,steel,.61,x-.55,y,x+5.85,y-10)
    for(const d of [1,5,9])oval(c,'#d4b483',x+d*.64,y-d,.38)
  }
  beam(c,-13,-24.8,12,-30.4,1.3)
  line(c,'#f3bb76',.7,-20,-14.5,5,-20)
  // Clan cloth hangs over the central bay and across the pitched roof.
  poly(c,ink,-13,-16,-6.5,-26.2,4,-28.6,-2.5,-18,-2.5,-11,-7.3,-6.3,-13,-8.4)
  poly(c,color,-12.2,-16,-6,-25.7,3,-27.7,-3.1,-18,-3.1,-11.4,-7.5,-7.2,-12.2,-9)
  poly(c,'#fff2be42',-12.2,-16,-6,-25.7,3,-27.7,-3.1,-18)
  poly(c,'#24170c49',-12.2,-16,-3.1,-18,-3.1,-16.8,-12.2,-14.9)
  line(c,bright,.7,-11.3,-11,-7.7,-13.9,-4.3,-12.3)
  line(c,glint,.7,-11.9,-9.5,-7.5,-7.8,-3.5,-11.8)
  line(c,'#ffe3ab',.54,-11.6,-16.2,-5.9,-25.2,2.6,-27.1)
  boss(c,-7.6,-11.6,1.33)
}

const cache=new Map()
// Replace any temporary boot-time silhouettes once the painted sheet arrives.
musterReady.then(()=>cache.clear())
function bake(type,color,pose){
  const id=type+color+pose
  if(cache.has(id))return cache.get(id)
  const canvas=document.createElement('canvas')
  canvas.width=192;canvas.height=144
  const c=canvas.getContext('2d')
  c.scale(3,3);c.translate(32,36)
  c.lineJoin=c.lineCap='round'
  if(type==='ram')ram(c,color,pose)
  else if(type==='guard')guard(c,color,pose)
  else crossbow(c,color,pose)
  // Add a soft directional wash and a little grain to match the painted
  // sheet. Leave the alpha mask identical under every palette swap.
  const pixels=c.getImageData(0,0,canvas.width,canvas.height)
  const rgba=pixels.data
  let seed=193
  for(let i=0;i<rgba.length;i+=4){
    if(!rgba[i+3])continue
    seed=Math.imul(seed,16807)>>>0
    const wash=1.06-.0022*Math.floor(i/4/canvas.width)+(seed/4294967296-.5)*.19
    for(let j=i;j<i+3;j++)rgba[j]*=wash
  }
  c.resetTransform()
  c.clearRect(0,0,canvas.width,canvas.height)
  c.putImageData(pixels,0,0)
  cache.set(id,canvas)
  return canvas
}
export function drawSpecialist(c,e,color,time,moving,tick){
  const type=e.variant||e.type
  if(!Object.hasOwn(sizes,type))return false
  const age=tick-e.hit, hit=age>=0&&age<5, t=(time+(e.id||0)*.53)*5
  const pose=e.artPose??(hit?(age<2?3:4):moving?1+Math.floor(t)%2:0)
  const img=bake(type,color,pose)
  c.save()
  shadow(c,type==='ram'?23:11)
  if(e.flip)c.scale(-1,1)
  if(e.artPose===undefined&&type!=='ram'){
    if(hit)c.translate((type==='guard'?3:-1)*(age<1?age:1-(age-1)/4),0)
    else if(moving)c.translate(0,-.9*Math.abs(Math.sin(t*Math.PI)))
  }
  c.drawImage(img,-32,-36,64,48)
  if(e.stun>0)for(let i=0;i<3;i++){
    const a=time*5+i*tau/3
    oval(c,'#ffdf7d',Math.cos(a)*9,-sizes[type].height+Math.sin(a)*2.8,1.65)
  }
  c.restore()
  return true
}
