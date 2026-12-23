// Specialist silhouettes share the standard ground anchor and five atlas poses.
// Paint once at the same density as the muster sheet, then blit on the field.
import {paintMuster,musterReady} from './muster.js'
import {drawArt} from './density.js'

const sizes={
  guard:{width:30,height:28,radius:15},
  crossbow:{width:33,height:26,radius:15},
  ram:{width:56,height:31,radius:26}
}
export function specialistSize(e){
  const type=e.variant||e.type
  if(Object.hasOwn(sizes,type))return sizes[type]
}

const ink='#30221d', ebony='#211920', glint='#ffde93', iron='#514d51'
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
let falloff
function shadow(c,r){
  if(!falloff){
    falloff=document.createElement('canvas')
    falloff.width=falloff.height=96
    const ctx=falloff.getContext('2d')
    ctx.translate(48,48);ctx.scale(48,48)
    const g=ctx.createRadialGradient(0,0,0,0,0,1)
    g.addColorStop(0,'#271907af');g.addColorStop(.52,'#21160876');g.addColorStop(1,'#150f0600')
    oval(ctx,g,0,0,1)
  }
  c.drawImage(falloff,-2-r,-r*.36,2*r,r*.72)
}
function boss(c,x,y,r){
  const shine=c.createRadialGradient(x-r*.28,y-r*.4,0,x,y,r)
  for(const [p,color] of [[0,'#fff3c2'],[.22,'#edbd76'],[.56,'#996238'],[.79,'#613516'],[1,'#ebbb79']])shine.addColorStop(p,color)
  oval(c,ink,x,y+r*.09,r*1.1);oval(c,shine,x,y,r*.94)
}
function brass(c,x,y,u,v){
  return gradient(c,x,y,u,v,'#62351e','#d29353','#ffe19d','#a06831','#61361f','#d09c54')
}

// Clip out the longbow and its string. Keep the artist's boots, mail,
// travelling cloak and quiver on the marksman. Guards wear a closed helm.
function footman(c,color,pose,guard){
  const fighting=pose>=3
  c.save()
  path(c,[-17,4,14,4,14,-3,4.7,-5.8,3,-9,3.3,-15,3.1,-25,guard?-2:-15,-26,guard?-2:-15,-19,-17,-14])
  c.closePath();c.clip()
  const body=artPose=>paintMuster(c,{type:'archer',artPose},color,0,false,0)
  // Keep the braced legs, without the bowman's nocked drawing arm.
  if(fighting){
    c.save();c.beginPath();c.rect(-16,-9,30,14);c.clip()
    body(3);c.restore()
    c.beginPath();c.rect(-16,-27,30,18);c.clip()
  }
  const painted=body(fighting?0:pose)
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
  // The near face curves around the centre rib. The far rim shows a narrow
  // section of the timber core under the metal binding.
  function kite(s,x,y,paint){
    c.save();c.translate(x,y);c.scale(s,s)
    c.beginPath();c.moveTo(-5,-6.4)
    c.quadraticCurveTo(-3.4,-8.05,-1,-8.6)
    c.quadraticCurveTo(2,-8.25,4.8,-6.95)
    c.bezierCurveTo(5.3,-.3,4,3.7,.5,7.05)
    c.bezierCurveTo(-3.1,4.76,-5.6,1.7,-5,-6.4)
    c.closePath();c.fillStyle=paint;c.fill();c.restore()
  }
  kite(1.05,.46,.32,ebony)
  kite(1.02,.32,.17,'#805334')
  kite(1,0,0,brass(c,-5,-4,5,-1))
  kite(.91,0,-.14,ink)
  kite(.85,0,-.23,color)
  c.save();c.clip()
  for(let i=-4;i<=4;i+=1.45){
    line(c,'#30140973',.24,i-.42,-8,i+1.2,6)
    line(c,'#fff3c83d',.17,i-.15,-8,i+1.47,6)
  }
  poly(c,'#f0dcae',-4,-2,-.4,-5.8,4,-3.4,4,-1.6,-.2,-3.85,-4,.2)
  c.fillStyle=gradient(c,-4,-2,4,-3,'#130c0f95','#fed58527','#fff7df59','#56251a49','#271b1e8f','#190e15ca')
  c.fillRect(-6,-9,12,18)
  c.fillStyle=gradient(c,0,-8,0,7,'#38211263','#ffe4a11a','#21161d14','#13090e99')
  c.fillRect(-6,-9,12,18)
  line(c,'#402418',.91,-.82,-8,.62,6.3)
  line(c,brass(c,0,-7,0,6),.54,-.86,-8,.58,6.3)
  for(const [x,y] of [[-3,-1.1],[-1.2,2.1],[.8,-3.3],[1.9,.5],[-3.1,-4]]){
    line(c,'#220b0b9c',.29,x,y,x+.67,y-1.08)
    line(c,'#fff3d68a',.16,x+.15,y,x+.82,y-1.08)
  }
  c.restore()
  line(c,glint,.36,-4.78,-3.4,-4.7,-6.3,-3.4,-7.33,-1,-8.27,2.3,-7.6)
  oval(c,'#28130880',.08,-.31,2.25,2.04)
  oval(c,metal(c,-2,-1,4),-.08,-.72,1.95,1.85)
  boss(c,-.12,-.84,1.45)
  for(const [x,y] of [[-3.6,-5.7],[3.45,-5.98],[-3.42,-.34],[3.16,-.64],[-2.14,2.19],[2.26,2.41],[.45,5.38]])boss(c,x,y,.39)
}

function guard(c,color,pose){
  const strike=pose===3,ready=pose===4
  footman(c,color,pose,true)
  c.save()
  c.translate(strike?1.6:pose===1?-1:0,pose===1||strike?1:0)
  // Burnished half-plate over a padded jack. The shoulder, elbow and
  // wrist pivot independently while the shield stays on the far arm.
  const plate=(x,y,w)=>gradient(c,x,y,x+w,y+.7,'#574f44','#a3957f','#ece3c7','#87898a','#554f4e','#342e29')
  const dome=(x,y,r,h)=>{
    const g=c.createRadialGradient(x-r*.35,y-h*.68,0,x,y,r)
    for(const [a,v] of [[0,'#faf2d6'],[.31,'#b4b1a4'],[.58,'#807971'],[.83,'#4b4947'],[1,'#3e312e']])g.addColorStop(a,v)
    oval(c,g,x,y,r,h)
  }
  // Backplate, gorget, rolled breast and hip lames.
  poly(c,'#473930',-4,-18,1,-20,4,-18,4,-14,2,-11,3.9,-8,-4,-8)
  dome(0,-15.8,4.4,4.25)
  for(let j=0;j<3;j++){
    const v=-14+j*1.1
    poly(c,plate(-3,v,7),-3.5,v,2,v+.5,4,v-.7,3.4,v+1,1.7,v+1.65,-3.2,v+1.3)
    line(c,'#fbebb467',.27,-2.4,v+1,.9,v+1.4,3.4,v+.85)
  }
  for(let j=0;j<4;j++){
    const v=-10.9+j*.94
    poly(c,plate(-3.6,v,8),-3.2-j*.38,v,2.9+j*.3,v-.65,3.6+j*.32,v+.42,-3.85-j*.36,v+1.27)
    line(c,'#352821bc',.28,-3.7-j*.35,v+1.2,3.6+j*.3,v+.4)
    boss(c,2.8+j*.24,v+.04,.19)
  }
  line(c,'#482b1f',1.17,-3.9,-10.9,1.7,-11.3,3.3,-12)
  line(c,'#bb8353',.31,-3,-11.35,2,-11.6)
  boss(c,1.7,-11.35,.57)
  // Close-fitting sallet, flared nape, hinged visor and vented bevor.
  oval(c,'#54433a',.6,-18.7,3,1.55)
  line(c,'#a4957b',.55,-1.8,-18.8,.7,-18.1,3,-18.9)
  dome(.8,-21.1,2.73,2.93)
  poly(c,plate(-2.6,-20.8,6),-1.6,-22,-3.1,-19.6,-.3,-19.9,1.5,-21.5)
  line(c,'#c8b799',.3,-2.9,-19.75,-.35,-20)
  poly(c,'#211d1d',.1,-21.6,3.48,-21.9,3.75,-20.97,.72,-20.42)
  poly(c,plate(.2,-21,3.9),.18,-21.04,3.8,-21.24,4.1,-20.35,3,-18.67,.98,-18.98)
  for(let i=0;i<3;i++)line(c,'#4d4135',.22,1.74+i*.61,-20.52,1.99+i*.61,-19.63)
  line(c,'#ead9b5',.29,-.3,-21.6,2.8,-21.93,3.74,-21.68)
  line(c,'#eed6a0',.28,-1.2,-23,.42,-24.13,2,-23.87)
  boss(c,.02,-21.16,.49)
  c.save();c.translate(strike?5:6,-13)
  c.transform(.6,-.12,.19,.83,0,0)
  shield(c,color);c.restore()
  // The cloak catches on the pauldron behind the articulated arm.
  const fold=[-5.2,-17.4,-1.9,-19.2,-.45,-18.6,-3.8,-16,-6.72,-12.3,-8.7,-11.74]
  poly(c,color,...fold)
  poly(c,gradient(c,-5,-17,-3,-15,'#e7cda33d','#3a1c1480','#fff6cb1c','#2617129c'),...fold)
  boss(c,-2.2,-18.24,.4)
  // Short articulated vambrace, leather straps, and ridged gauntlet.
  const elbow=strike?[-.4,-15.1]:ready?[-5,-15.1]:[-4.4,-12.65]
  const hand=strike?[4.1,-15.1]:ready?[-1.4,-17.3]:[-2.4,-9.55]
  line(c,'#45362f',3.1,-3.5,-16.6,...elbow,...hand)
  line(c,plate(-5,-14,4),2.45,-3.5,-16,...elbow,...hand)
  dome(-3.36,-16.35,2.54,2.37)
  for(let j=0;j<3;j++){
    const y=-16+j*.74
    line(c,'#483928',1.05,-5.67,y,-4.35,y-.52,-2.72,y-.46,-1.71,y+.04)
    line(c,plate(-5.8,y,4),.73,-5.67,y,-4.35,y-.52,-2.72,y-.46,-1.71,y+.04)
    boss(c,-5.26,y-.12,.2)
  }
  dome(...elbow,1.52,1.35)
  line(c,'#bcac8a',.37,elbow[0]-.62,elbow[1]+.6,hand[0]-.62,hand[1]+.6)
  c.save();c.translate(...hand);c.rotate(strike?1.53:ready?.7:pose===1?1.78:2.1)
  line(c,'#553922',1,0,1.95,0,-2.1)
  boss(c,0,2.19,.61)
  // Long flat-ground blade and brass quillons pick up different light.
  poly(c,gradient(c,0,-14,0,-2,'#b6c1c1','#736f6d','#c6c5b8','#777672','#534943'),-.76,-1.8,.82,-1.8,.57,-11.4,0,-14.2,-.57,-11.4)
  poly(c,gradient(c,0,-14,0,-2,'#fdf4cf','#b0ad9f','#e2dcc8','#898c8a'),-.72,-1.8,-.1,-1.8,0,-14,-.57,-11.4)
  line(c,'#ffeabe',.23,-.81,-2,-.6,-11.45,0,-14)
  line(c,brass(c,-2,-2,2,-2),.71,-2.18,-1.57,-.4,-1.94,2.11,-1.56)
  dome(0,0,1.2,1.2)
  for(let i=0;i<3;i++)line(c,'#604d42',.22,-.76,-.42+i*.44,.94,-.65+i*.44)
  c.restore();c.restore()
}

function crossbow(c,color,pose){
  const shot=pose===3,reload=pose===4
  footman(c,color,pose,false)
  const y=shot?-16.7:reload?-12.1:-14.3
  const inclination=shot?-.08:reload?.44:pose===1?.12:pose===2?.28:.18
  // A sleeved arm supports the walnut tiller behind the stirrup.
  const cuff=[6.55*Math.cos(inclination),y+6.55*Math.sin(inclination)+.68]
  line(c,gradient(c,2,-17,3,-11,'#b39165','#77503b','#503626'),1.97,1.7,-16.1,3,-12.9,...cuff)
  c.save();c.translate(-.6,y);c.rotate(inclination)
  const latch=shot?10.1:reload?6:1.38
  const tips=shot?[7.84,12.3]:[6,10.83]
  // Thin linen string and a bent spring-steel prod tapering at the ears.
  line(c,'#d4c19b',.24,tips[0],-5.83,latch,-1.3,tips[1],4.37)
  c.beginPath();c.moveTo(tips[0],-5.83)
  c.bezierCurveTo(10,-5.25,11.9,-3.65,12.21,-.43)
  c.bezierCurveTo(12.46,1.38,11.93,3.58,tips[1],4.37)
  c.bezierCurveTo(11.88,2.96,11.33,.28,10.58,-1.51)
  c.bezierCurveTo(9.56,-3.78,8.1,-4.74,tips[0],-5.83)
  c.fillStyle=gradient(c,8,-5,12,4,'#b7a78b','#776c61','#c4c1b5','#68615b','#827667','#604b3a')
  c.fill()
  line(c,'#ecdfc2',.24,tips[0],-5.83,8.5,-5,10.18,-4.01,11.41,-2.45)
  line(c,'#bfb199',.32,12.1,-.71,12.05,1.42,tips[1],4.37)
  for(const [x,z] of [[tips[0],-5.83],[tips[1],4.37]])oval(c,'#c19963',x,z,.36,.27)
  line(c,gradient(c,11,-2,14,.5,'#675c4f','#bcb59c','#62564e'),.45,11.2,-1.1,13.39,-1.18,14,-.22,13.2,.33,11,.1)
  poly(c,gradient(c,1,-1.68,1,.58,'#e3ab65','#b17546','#805237','#60402d','#4b3427'),-3.54,-.25,.8,-1.8,11.68,-1.59,11.88,.09,3,.18,-2.76,1)
  line(c,'#5e321fc0',.21,-2.72,.25,2,-.63,6.9,-.54,10,-.8)
  line(c,'#f5ca86',.19,1.12,-1.72,10.72,-1.55)
  for(const x of [2.7,9.28,10.04,10.68])line(c,x<4?'#9e9b8b':'#d6ad76',.37,x,-.02,x-.3,-1.54)
  oval(c,'#aa8e60',2.4,-1,.64,.57)
  if(!shot){
    line(c,'#dda969',.4,1,-1.95,14.8,-1.89)
    poly(c,'#736c60',13.28,-2.42,15.64,-1.89,13.28,-1.29)
    line(c,'#d8d5be',.24,13.28,-2.42,15.64,-1.89)
    poly(c,'#b6a986',.8,-2.66,2.2,-2.66,3,-1.85,1,-1.96)
  }
  const grip=gradient(c,7,-.28,7,1.24,'#e7bb8a','#bc865e','#714833')
  for(let i=-1;i<=1;i++)oval(c,grip,7+i*.55,.3,.3,.76)
  c.restore()
  const hand=reload?3.04:.73
  const d=shot?-14.63:y+2.2
  line(c,gradient(c,-3,-16,-2,d,'#6f563d','#96775b','#52372a'),2.33,-2.81,-15,-3.91,d,hand,y)
  line(c,'#b69971',.37,-3.7,-15,-4.7,d-.2,hand-.8,y-.49)
  line(c,'#4a3025',.44,-4,d+.95,hand-.46,y+1.03)
  oval(c,gradient(c,-3.9,-16.8,-2.75,-13.55,'#cda471','#915d3e','#583922'),-3.39,-15.3,1.23,1.56)
  for(let i=0;i<3;i++){
    const x=-2.97+i*.71
    line(c,gradient(c,x,y,x,y+2.37,'#c4a47a','#865837','#553626'),.52,x,y+.18,x+.65,y+2.05)
    oval(c,gradient(c,hand,y-.91,hand,y+1,'#dba576','#af704c','#69422f'),hand-.53+i*.6,y,.35,.86)
  }
}

// The frame, wheel axles, chains and ram use one oblique projection.
// U runs forward along the chassis, V across it, Z up from the road.
function ram(c,color,pose){
  const point=([u,v,z])=>[-6+.9*u+.69*v,-3+.36*u-.47*v-z]
  const path3=(...pts)=>pts.flatMap(point)
  const edge=(color,w,...pts)=>line(c,color,w,...path3(...pts))
  const face=(fill,...pts)=>poly(c,fill,...path3(...pts))
  const grain=(a,b,...stops)=>gradient(c,...point(a),...point(b),...stops)
  const plank=(a,b,w=1.8)=>{
    const [x,y]=point(a),[u,v]=point(b)
    const n=Math.hypot(u-x,v-y),dx=(y-v)*w/n,dy=(u-x)*w/n
    line(c,gradient(c,x-dx/2,y-dy/2,x+dx/2,y+dy/2,'#d2a472','#936344','#67412a','#4b3223'),w,x,y,u,v)
    line(c,'#49271487',.23,x+.12,y,u-dx*.16,v-dy*.16)
  }
  const shift=pose===3?4.6:pose===4?-3:0
  const phase=pose===1?.23:pose===2?.48:0
  function axle(u,v){
    c.save()
    c.translate(...point([u,v,4.45]))
    c.transform(.9,.36,0,1,0,0)
    oval(c,'#463226',1,-.97,4.49)
    oval(c,gradient(c,-2,-4,3,4,'#a78a69','#775034','#553a27','#825336'),0,0,4.5)
    oval(c,'#3c2c22',0,0,3.51)
    for(let j=0;j<8;j++){
      c.save();c.rotate(phase+j*tau/8)
      line(c,gradient(c,-.53,1,.53,1,'#63452e','#c59967','#774828','#452c20'),.93,0,0,0,3.77)
      oval(c,'#b69673',0,4,.19)
      c.restore()
    }
    c.beginPath();c.arc(0,0,4.4,0,tau)
    c.lineWidth=.54;c.strokeStyle=gradient(c,0,-4,0,5,'#dcc599','#736c65','#524339');c.stroke()
    oval(c,iron,0,0,1.62)
    boss(c,-.18,.19,1.14)
    c.restore()
  }
  for(const u of [-10,10])axle(u,6.8)
  face('#493222',[-14,6,4],[14,6,4],[14,6,15],[-14,6,15])
  face('#2b211c',[-14,-6,4],[14,-6,4],[14,6,4],[-14,6,4])
  face('#392b22',[-14,-6,15],[14,-6,15],[14,6,15],[-14,6,15])
  for(const u of [-12,0,13])plank([u,6,4],[u,6,15])
  plank([14,-6,4],[14,6,4],2.3)
  // The suspended log and forged head are cylinders, shaded by facet.
  for(const u of [-6,13])for(const v of [-1.7,1.7]){
    for(let j=0;j<6;j++){
      const pt=point([u+shift*j/6,v,15.8-j*.9])
      oval(c,'#332c29',...pt,.51,.82)
      oval(c,'#b0a28a',...pt,j%2?.36:.21,.61)
      if(j%2)oval(c,'#4d433a',...pt,.17,.4)
    }
  }
  const cyl=(u,d,r,t,iron)=>{
    const rim=(s,r,a)=>[s+shift,r*Math.cos(a),8.65+r*Math.sin(a)]
    const wood=['#462d20','#835838','#c9965b','#b17a43','#845735','#664129','#4e301f','#40281c']
    const steel=['#534b45','#948c7b','#ebd9b8','#aba590','#766f65','#58504b','#40393a','#352e2b']
    for(let i=0;i<8;i++){
      const a=i*tau/12,b=a+tau/12
      face((iron?steel:wood)[i],rim(u,r,a),rim(u+d,t,a),rim(u+d,t,b),rim(u,r,b))
      edge((iron?'#f8edcb40':'#39200e60'),.19,rim(u,r,a),rim(u+d,t,a))
    }
    face(iron?'#736758':'#674936',...Array.from({length:12},(_,i)=>rim(u+d,t,i*tau/12)))
  }
  cyl(-9,35,2.56,2.63,false)
  for(const u of [17,21,24.6]){
    cyl(u,1.65,3,3,true)
    for(const z of [8.3,9.8])boss(c,...point([u+.8+shift,-2.9,z]),.31)
  }
  cyl(26,1.7,3.18,3.45,true)
  cyl(27.7,1.65,3.45,3.08,true)
  const cap=29.35+shift
  const nose=Array.from({length:12},(_,j)=>[cap,3.05*Math.cos(j*tau/12),8.65+3.05*Math.sin(j*tau/12)])
  face(grain(nose[3],nose[9],'#bbb29d','#72675b','#453b32'),...nose)
  edge('#dbcfb8',.25,...nose.slice(1,6))
  for(const v of [-1.84,0,1.84]){
    edge('#473e38',.31,[cap,v,7.37],[cap,v,10.19])
    edge('#cfc29c',.19,[cap,v+.28,7.37],[cap,v+.28,10.19])
  }
  // Side wall, mortised braces and wheels on the near axle ends.
  face('#573924',[-14,-6,4],[14,-6,4],[14,-6,15],[-14,-6,15])
  for(let k=0;k<4;k++){
    const z=4.92+k*2.48
    plank([-14,-6,z],[14,-6,z],2.54)
    edge('#3e261979',.23,[-12+k,-6,z-.21],[4+k,-6,z+.2])
  }
  for(const u of [-13,0,13]){
    plank([u,-6,14.6],[u,-6,4],2)
    boss(c,...point([u,-6,13]),.33)
  }
  plank([-13,-6,13],[0,-6,4.9])
  plank([0,-6,4.9],[13,-6,13])
  plank([-14,-6,4],[14,-6,4],2.7)
  for(const u of [-10,10])axle(u,-7.7)
  // A gable end facing the viewer and two distinct pitches. Thin,
  // offset highlights separate planks without a drawn outer contour.
  face('#795137',[14,-7,15],[14,7,15],[14,0,21.3])
  for(let j=0;j<4;j++){
    const v=6.65-j*1.68
    edge('#53331e',.24,[14,-v,15+j*1.49],[14,v,15+j*1.49])
  }
  plank([14,-7,14.9],[14,7,14.9],1.45)
  const roof=(u,v)=>[u,v,21.2-.86*Math.abs(v)]
  face('#926543',roof(-15,0),roof(-15,7),roof(15,7),roof(15,0))
  face('#66422a',roof(-15,0),roof(-15,-7),roof(15,-7),roof(15,0))
  const tones=['#b28251','#ba8855','#a37344','#a27246','#ae7e51']
  for(let i=0;i<15;i++){
    const u=-15+i*2,a=roof(u,0),b=roof(u,-7)
    face(grain(a,b,'#735032',tones[i%5],'#d6a767',tones[(i+2)%5],'#805638'),a,roof(u+1.93,0),roof(u+1.93,-7),b)
    edge('#f6cd8e89',.32,roof(u+.15,-.25),roof(u+.15,-6.9))
    edge('#3620106b',.19,roof(u+.7,-.7-i%4*.6),roof(u+1.1,-4.2),roof(u+.85,-6.4))
  }
  for(const u of [-13,12]){
    face(grain(roof(u,0),roof(u,-7),'#514942','#bab09b','#62594e','#9d9584','#433a31'),
      roof(u,0),roof(u+1.6,0),roof(u+1.6,-7),roof(u,-7))
    edge('#5e4b3e',.38,roof(u,0),roof(u,-7))
    edge('#403937',.45,roof(u+1.62,0),roof(u+1.62,-7))
    for(const v of [-1,-4,-6.2])boss(c,...point(roof(u+.8,v)),.31)
  }
  plank(roof(15,-7),roof(15,0),1.28)
  plank(roof(15,0),roof(15,7),1.28)
  plank(roof(-15,-7),roof(15,-7),1.2)
  const cloth=[roof(-6,0),roof(4,0),roof(4,-7),roof(-6,-7)]
  const drape=[roof(-6,-7),roof(4,-7),[4,-7,9],[-1,-7,6],[-6,-7,9]]
  for(const pts of [cloth,drape]){
    face(color,...pts)
    face(grain(pts[0],pts[1],'#2913098c','#ffe3ab6b','#5d2f2356','#fffbd838','#75391c5f','#260e1680'),...pts)
    face(grain(pts[0],pts.at(-1),'#39140f92','#efb5731e','#50271678'),...pts)
    edge('#f7ce87',.37,...pts,pts[0])
  }
  boss(c,...point([-1,-7,10.75]),1.22)
  plank(roof(-15,0),roof(15,0),1.59)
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
export function bareSpecialist(e,color,pose=0){
  const type=e.variant||e.type
  if(Object.hasOwn(sizes,type))return {img:bake(type,color,pose),x:-32,y:-36,w:64,h:48,
    body:{w:sizes[type].width,h:sizes[type].height}}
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
  if(type==='ram'){
    for(const [x,y] of [[-20,-3],[4,4],[7,-3]]){
      c.save();c.translate(x+2,y);shadow(c,5.8);c.restore()
    }
  }
  if(e.artPose===undefined&&type!=='ram'){
    if(hit)c.translate((type==='guard'?3:-1)*(age<1?age:1-(age-1)/4),0)
    else if(moving)c.translate(0,-.9*Math.abs(Math.sin(t*Math.PI)))
  }
  drawArt(c,img,-32,-36,64,48)
  if(e.stun>0)for(let i=0;i<3;i++){
    const a=time*5+i*tau/3
    oval(c,'#ffdf7d',Math.cos(a)*9,-sizes[type].height+Math.sin(a)*2.8,1.65)
  }
  c.restore()
  return true
}
