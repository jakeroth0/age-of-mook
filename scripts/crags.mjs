// Sculpt the cliffs. Run after changing anything in here:
//   node scripts/crags.mjs
// Every rock is a pile of cut blocks, worn down by noise, lit from the upper
// left like the buildings and seen at the pitch of the battlefield. The result
// is one small sheet, public/crags.webp, laid out by public/game/crag-frames.js.
// Pass a list of frames and a file name to look at a few of them, for example
//   node scripts/crags.mjs high0,high1 /tmp/look.png
import {writeFileSync} from 'node:fs'
import {createCanvas} from '@napi-rs/canvas'
import {crags,SHEET,DENSITY} from '../public/game/crag-frames.js'

const [only,out]=process.argv.slice(2)
const SAMPLES=+process.env.SAMPLES||2
// One tile is 66 by 34 field pixels, so the ground is seen at this slope.
const SIN=17/33,COS=Math.sqrt(1-SIN*SIN)
const clamp=(v,a=0,b=1)=>v<a?a:v>b?b:v
const mix=(a,b,t)=>a+(b-a)*t
const ease=(a,b,v)=>{const t=clamp((v-a)/(b-a));return t*t*(3-2*t)}
function rng(seed){
  let n=Math.imul(seed+1,0x9e3779b1)>>>0
  return ()=>{n=(Math.imul(n^n>>>15,1|n)+0x6d2b79f5)>>>0;let t=Math.imul(n^n>>>7,61|n);t^=t+Math.imul(t^t>>>13,n|1);return ((t^t>>>14)>>>0)/4294967296}
}
// Smooth noise on a repeating lattice, 0..1.
const L=64,lattice=Float32Array.from({length:L*L*L},rng(71))
function noise(x,y,z){
  const a=Math.floor(x),b=Math.floor(y),c=Math.floor(z)
  let u=x-a,v=y-b,w=z-c
  u=u*u*(3-2*u);v=v*v*(3-2*v);w=w*w*(3-2*w)
  const x0=a&63,x1=x0+1&63,y0=(b&63)<<6,y1=(b+1&63)<<6,z0=(c&63)<<12,z1=(c+1&63)<<12
  const p=lattice[z0|y0|x0],q=lattice[z0|y0|x1],r=lattice[z0|y1|x0],s=lattice[z0|y1|x1]
  const P=lattice[z1|y0|x0],Q=lattice[z1|y0|x1],R=lattice[z1|y1|x0],S=lattice[z1|y1|x1]
  const f=p+(q-p)*u,g=r+(s-r)*u,F=P+(Q-P)*u,G=R+(S-R)*u
  const m=f+(g-f)*v,M=F+(G-F)*v
  return m+(M-m)*w
}

// A block is the inside of its planes: slanted sides, a flat top and a few
// broken corners.
function block(rand,{x,y,r,h,lean=.12,tip=.24,cut=3,long=1,turn=rand()*7}){
  const planes=[],sides=5+Math.floor(rand()*2.4)
  const add=(a,b,c,d)=>{const n=Math.hypot(a,b,c);planes.push(a/n,b/n,c/n,d/n)}
  for(let i=0;i<sides;i++){
    const a=turn+(i+.36*(rand()-.5))*2*Math.PI/sides
    const reach=r*(.84+rand()*.3)*mix(1,long,Math.abs(Math.cos(a-turn)))
    const slant=lean*(.35+rand()*1.3)
    // The side passes through its reach at two thirds of the height.
    add(Math.cos(a),Math.sin(a),slant,reach+slant*h*.62)
  }
  const top=rand()*2*Math.PI,tilt=tip*(.2+rand())
  add(Math.cos(top)*tilt,Math.sin(top)*tilt,1,h)
  for(let i=0;i<cut;i++){
    // Large facets, some steep and some nearly flat, like split stone.
    const a=rand()*2*Math.PI,s=.35+rand()*rand()*2.2
    add(Math.cos(a),Math.sin(a),s,r*(.5+rand()*.34)+s*h*(.78+rand()*.16))
  }
  return {x,y,h,planes:Float64Array.from(planes),reach:r*1.35*Math.max(1,long),tint:rand(),warm:rand()}
}
const MARGIN=12
function formation(kind,k,fit=1){
  const {w,h}=crags[kind],low=kind==='low',rand=rng(k*977+kind.length*131+h*17),list=[]
  const H=fit*(h-(low?7:9))/COS,rx=w/2-MARGIN-8,ry=low?20:24
  // Everything stays inside the picture, whatever the dice say.
  const put=(x,y,r,z,more)=>{
    const room=rx+7-Math.abs(x)
    list.push(block(rand,{x,y,r:Math.max(3,Math.min(r,room/1.12)),h:z,...more}))
  }
  const main=rand()<.5?-1:1
  if(low){
    for(let i=0;i<4;i++)put((i-1.5)*rx*.46+(rand()-.5)*7,-5+(rand()-.5)*12,13+rand()*5,H*(i===1||i===2?.8+rand()*.2:.46+rand()*.28),{lean:.18,long:1.15})
  }else{
    // One or two great blocks carry the shape. The rest lean against them.
    const wide=17+w*.075
    put(main*rx*.13,-7+rand()*4,wide+rand()*4,H,{lean:.08,tip:.17})
    put(-main*rx*.46,-6+(rand()-.5)*8,wide*.8+rand()*4,H*(.62+rand()*.2),{lean:.09,tip:.2})
    put(main*rx*.62,-3+(rand()-.5)*9,wide*.66+rand()*4,H*(.46+rand()*.22),{lean:.11})
    if(w>140){
      put(main*rx*.44,-13,wide*.9,H*(.76+rand()*.1),{lean:.09})
      put(-main*rx*.16,11,wide*.8,H*(.52+rand()*.12),{lean:.1})
      put(-main*rx*.78,2,wide*.55,H*(.3+rand()*.12),{lean:.14})
    }
    for(let i=0;i<3;i++)put((i-1)*rx*.56+(rand()-.5)*10,9+rand()*7,9+rand()*6,H*(.22+rand()*.24),{lean:.15})
  }
  // Fallen pieces around the foot.
  for(let i=0,n=low?7:10;i<n;i++){
    const a=mix(-1.3,1.3,(i+rand()*.8)/n),r=3+rand()*4.6
    put(Math.sin(a)*rx*(.92+rand()*.1),Math.cos(a)*ry*(.84+rand()*.24),r,r*(.8+rand()*.75),{lean:.3,tip:.5})
  }
  return list
}

const SUN=(()=>{const v=[-.56,.4,.73],n=Math.hypot(...v);return v.map(c=>c/n)})()
function sculpt(kind,k,fit=1){
  const {w,h,below}=crags[kind],blocks=formation(kind,k,fit)
  const seed=k*37.7+h*5.3
  let hit=null,edge=0
  // Distance to the nearest block, before weathering.
  function solid(x,y,z){
    let best=1e9
    for(const b of blocks){
      const dx=x-b.x,dy=y-b.y
      const far=Math.max(Math.sqrt(dx*dx+dy*dy)-b.reach,z-b.h*1.06)
      if(far>best)continue
      const p=b.planes
      let a=-1e9,next=-1e9
      for(let i=0;i<p.length;i+=4){
        const d=dx*p[i]+dy*p[i+1]+z*p[i+2]-p[i+3]
        if(d>a){next=a;a=d}else if(d>next)next=d
      }
      if(a<best){best=a;hit=b;edge=a-next}
    }
    return best
  }
  function rock(x,y,z){
    const d=solid(x,y,z)
    if(d>5)return d-3.2
    // Beds of softer stone, long cracks and a rough skin.
    const bend=noise(x*.035+seed,y*.035,z*.05)*20
    const bed=Math.abs(((z+bend+x*.09)/13.5%1+1)%1-.5)*2
    const crack=1-Math.abs(2*noise((x+y*.6)*.11+seed,y*.05+9,z*.011)-1)
    return d+.75*ease(.62,1,bed)*ease(.42,.7,noise(x*.06,y*.06+seed,z*.09))+1.1*ease(.955,1,crack)*ease(.5,.75,noise(x*.05+7,y*.05,z*.05+seed))-1.7*(noise(x*.1,y*.1+seed,z*.1)-.5)-1.05*(noise(x*.31,y*.31,z*.22+seed)-.5)-.5*(noise(x*.8,y*.8+seed,z*.6)-.5)
  }
  const out=new Float32Array(4)
  function ray(u,v){
    // Start above the rock and walk away from the viewer, down to the ground.
    const Hz=h/COS+26
    let y=(v+Hz*COS)/SIN,z=Hz
    let t=0,d=0
    for(let i=0;i<110;i++){
      const Y=y-t*COS,Z=z-t*SIN
      if(Z<0){out[3]=0;return}
      d=rock(u,Y,Z)
      if(d<.12){y=Y;z=Z;break}
      t+=Math.max(.16,d*.72)
      if(i===109||t>Hz/SIN+40){out[3]=0;return}
    }
    const b=hit,worn=edge,e=.5
    const c=rock(u,y,z)
    let nx=rock(u+e,y,z)-c,ny=rock(u,y+e,z)-c,nz=rock(u,y,z+e)-c
    const n=Math.hypot(nx,ny,nz)||1
    nx/=n;ny/=n;nz/=n
    // Sunlight, softened near the edges of a shadow.
    let light=clamp(nx*SUN[0]+ny*SUN[1]+nz*SUN[2])
    if(light>0){
      let open=1
      for(let s=1.6,i=0;i<26&&s<70;i++){
        const r=rock(u+nx*.8+SUN[0]*s,y+ny*.8+SUN[1]*s,z+nz*.8+SUN[2]*s)
        open=Math.min(open,7*r/s)
        if(open<.02){open=0;break}
        s+=clamp(r*.8,.8,7)
      }
      light*=clamp(open)
    }
    let shut=0
    for(const s of [1.5,4,9,17]){
      const r=Math.min(rock(u+nx*s,y+ny*s,z+nz*s),z+nz*s)
      shut+=clamp((s-r)/s)*[.34,.3,.24,.2][[1.5,4,9,17].indexOf(s)]
    }
    const air=clamp(1-shut)
    // Pale stone with warmer beds, darker where water runs, chipped edges.
    const big=noise(u*.045+seed,y*.045,z*.045),fine=noise(u*.33,y*.33+seed,z*.33),grit=noise(u*1.3,y*1.3,z*1.3+seed)
    const bend=noise(u*.03+seed,y*.03,z*.03)*9,bed=noise(seed,((z+bend+u*.05)/5.2),.5)
    let r=mix(.52,.66,big)+(b.tint-.5)*.09,g=mix(.485,.61,big)+(b.tint-.5)*.085,l=mix(.44,.53,big)+(b.tint-.5)*.07
    const warm=ease(.52,.8,bed)*.5+b.warm*.22
    r=mix(r,.69,warm*.5);g=mix(g,.575,warm*.5);l=mix(l,.42,warm*.5)
    const stain=ease(.56,.8,noise(u*.16+seed,y*.16,z*.022))*(1-ease(.5,.9,nz))*.3
    // Thin streaks down the faces, like brush strokes.
    const streak=noise(u*.62+seed,y*.62,z*.09)-.5
    const shade=(.82+.24*fine+.3*(grit-.5)+.26*streak*(1-ease(.6,.95,nz)))*(1-stain)
    r*=shade;g*=shade;l*=shade
    const chip=ease(-2.2,-.2,-worn)*0+ease(2.6,.3,worn)*.2*air
    r+=chip;g+=chip*.95;l+=chip*.84
    // Grass settles on the ledges and hangs over the rim.
    const lawn=noise(u*.07+seed,y*.07+40,3.3),blade=noise(u*1.1,y*.8+z*.35,seed)
    const above=clamp((b.h-z)/(3.2+5*noise(u*.5,seed,y*.5)))
    let turf=ease(.56,.8,nz)*ease(.27,.44,lawn+.12*(blade-.5))
    turf=Math.max(turf,(1-above)*ease(.34,.48,lawn)*ease(.35,.6,blade)*(b.h>14?1:0))
    if(b.h<9)turf*=.35
    const lush=noise(u*.12,y*.12+seed,9)
    r=mix(r,mix(.31,.47,lush)*(.66+.68*blade),turf)
    g=mix(g,mix(.325,.445,lush)*(.66+.68*blade),turf)
    l=mix(l,mix(.12,.185,lush)*(.66+.68*blade),turf)
    const sky=(.5+.5*nz)*air,bounce=clamp(.6-nz*.5)*clamp(1-z/34)*air
    const deep=mix(.5,1,ease(0,8+h*.3,z))
    const sun=1.62*light*mix(.75,1,air)
    out[0]=r*(sun+.40*sky+.13*bounce+.035)*deep
    out[1]=g*(sun*.93+.46*sky+.13*bounce+.04)*deep
    out[2]=l*(sun*.76+.60*sky+.07*bounce+.06)*deep
    // The foot dissolves into the grass instead of ending in a line.
    out[3]=clamp(ease(-.4,3.2,z+3.4*(noise(u*.7,y*.45,seed+5)-.42)))
  }
  // A peak that would leave the picture starts over a little lower.
  for(let u=MARGIN-w/2;u<w/2-MARGIN;u+=1.5){
    ray(u,-h+1)
    if(out[3])return sculpt(kind,k,fit*.96)
  }
  const W=w*DENSITY,T=(h+below)*DENSITY,image=new Uint8ClampedArray(W*T*4),S=SAMPLES
  for(let j=0;j<T;j++)for(let i=0;i<W;i++){
    let r=0,g=0,l=0,a=0
    for(let q=0;q<S;q++)for(let p=0;p<S;p++){
      ray((i+(p+.5)/S)/DENSITY-w/2,(j+(q+.5)/S)/DENSITY-h)
      const k=out[3]
      if(k){r+=out[0]*k;g+=out[1]*k;l+=out[2]*k;a+=k}
    }
    if(!a)continue
    const o=(j*W+i)*4
    // A gentle shoulder keeps sunlit stone from burning out.
    const tone=v=>255*Math.pow(clamp(v/a/(1+.22*v/a)),.86)
    image[o]=tone(r);image[o+1]=tone(g);image[o+2]=tone(l);image[o+3]=255*a/(S*S)
  }
  return {image:shadow(image,W,T,h),W,T}
}
// A soft shadow around the foot sets a rock on the grass and lifts it off the
// rocks behind it. It is part of the picture, so it costs nothing to draw.
function shadow(image,W,T,h){
  let a=new Float32Array(W*T),b=new Float32Array(W*T)
  for(let i=0;i<W*T;i++)a[i]=image[i*4+3]/255
  const blur=(from,to,step,count,lines,jump,r)=>{
    for(let l=0;l<lines;l++){
      let sum=0
      const at=i=>i<0||i>=count?0:from[l*jump+i*step]
      for(let i=-r;i<=r;i++)sum+=at(i)
      for(let i=0;i<count;i++){to[l*jump+i*step]=sum/(2*r+1);sum+=at(i+r+1)-at(i-r)}
    }
  }
  for(let k=0;k<3;k++){blur(a,b,1,W,T,W,4*DENSITY);blur(b,a,W,T,W,1,2*DENSITY)}
  const out=new Uint8ClampedArray(image.length)
  for(let j=0;j<T;j++)for(let i=0;i<W;i++){
    const o=(j*W+i)*4,v=j/DENSITY-h
    const up=Math.max(0,j-2*DENSITY)*W+i
    const dark=.86*Math.min(1,a[up]*1.25)*ease(-h*.8,-h*.12,v),k=image[o+3]/255,all=k+dark*(1-k)
    if(!all)continue
    for(const [n,ink] of [34,30,18].entries())out[o+n]=(image[o+n]*k+ink*dark*(1-k))/all
    out[o+3]=255*all
  }
  return out
}

function paste(c,{image,W,T},x,y){
  const data=c.createImageData(W,T)
  data.data.set(image)
  c.putImageData(data,x,y)
}
const wanted=only?only.split(','):null
if(wanted){
  const looks=wanted.map(id=>{const [,kind,k]=id.match(/^([a-z]+)(\d+)$/);return sculpt(kind,+k)})
  const canvas=createCanvas(looks.reduce((n,l)=>n+l.W+12,12),Math.max(...looks.map(l=>l.T))+24),c=canvas.getContext('2d')
  c.fillStyle='#7f8a45';c.fillRect(0,0,canvas.width,canvas.height)
  let x=12
  for(const look of looks){
    const one=createCanvas(look.W,look.T)
    paste(one.getContext('2d'),look,0,0)
    c.drawImage(one,x,canvas.height-look.T-12);x+=look.W+12
  }
  writeFileSync(out||'/tmp/crags.png',canvas.toBuffer('image/png'))
}else{
  const canvas=createCanvas(...SHEET),c=canvas.getContext('2d')
  for(const [kind,{count,frames}] of Object.entries(crags))for(let k=0;k<count;k++){
    paste(c,sculpt(kind,k),frames[k][0],frames[k][1])
    console.log(kind+k)
  }
  const bytes=await canvas.encode('webp',72)
  writeFileSync(new URL('../public/crags.webp',import.meta.url),bytes)
  console.log(SHEET.join('x'),bytes.length)
}
