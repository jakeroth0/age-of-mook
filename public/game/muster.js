// Shared by the browser renderer and the offline Windows atlas compiler.
// Frames are independently painted poses. Keep art time separate from sim time.
import {frames} from './frames.js'
import {paintVillager} from './villagers.js'
import {paintCadet} from './cadet-art.js'
import {drawCan,storedRelics} from './relic-art.js'
import {drawPennant} from './fabric.js'
import {drawBagel} from './bagel-art.js'
import {bombardScale,line,shape,oval} from './munitions.js'

const units = new Set(['worker','scout','spear','archer','rider','siege','monk','trader'])
const neutral = new Set(['wood','post','gold','food'])
const cache = new Map()
let sheet
export function installMuster(image) {
  if (!image.width || !image.height) throw Error('The army texture is empty.')
  cache.clear()
  sheet = image
}
export const musterReady = typeof Image === 'undefined' ? Promise.resolve() :
  new Promise(resolve => {
    const image = new Image()
    image.onload = () => { installMuster(image); resolve() }
    // Keep the original vector set available if the download is interrupted.
    image.onerror = () => resolve()
    image.src = '/muster.webp'
  })

export function frameFor(e,pose=0) {
  const t=e.type
  if (t==='wood') return e.tree==='elm'||e.tree==='autumn'?'elm':e.tree==='oak'?'oak':'pine'
  if (t==='siege' && e.faction==='mooks' && !(e.age>=3)) return 'catapult'
  // Light and heavy horses follow through with their gathered gallop pose.
  if (pose===4 && (t==='rider'||t==='scout')) return t+'1'
  return frames[t+pose] ? t+pose : t
}

// Only saturated blue woven cloth and painted wood carry the player's color.
// The immutable alpha channel allows lossless reversible swatches in Rust.
function dye(ctx,color) {
  const {width:w,height:h}=ctx.canvas
  const im=ctx.getImageData(0,0,w,h), p=im.data
  const rgb=parseInt(color.slice(1),16), cr=rgb>>16, cg=rgb>>8&255, cb=rgb&255
  for(let i=0;i<p.length;i+=4) {
    if(!p[i+3])continue
    const r=p[i],g=p[i+1],b=p[i+2]
    const coverage=Math.min(1, (b-Math.max(r,g)-2)*.085)
    if(coverage<=0)continue
    const shade=Math.max(.43,Math.min(1.11,1+(b-100)*.0034))
    const glint=Math.max(0,Math.min(55,(b-145)*.45))
    for(let j=0;j<3;j++) {
      const target=(j===0?cr:j===1?cg:cb)*shade+glint
      p[i+j]+=coverage*(Math.min(255,target)-p[i+j])
    }
  }
  ctx.putImageData(im,0,0)
}
// The painted atlas includes a permanent stack of sacks in both walking poses.
// Replace only the bed, keeping the wheel, chassis, handles and merchant intact.
// u follows the long rail, v runs across it, z is height above the bed.
function tradeBed(c,moving,loaded){
  c.save()
  if(moving){c.translate(-1.45,-.8);c.scale(.89,.915)}
  const point=(u,v,z=0)=>[-15.35+u+v,-19.1+u*.35-v*.53-z]
  const path=(...points)=>points.flatMap(p=>point(...p))
  const face=(fill,...points)=>shape(c,fill,null,...path(...points))
  const edge=(paint,width,...points)=>line(c,paint,width,...path(...points))
  const dark='#382015',iron='#3f3630',sun='#efc589'
  c.lineJoin=c.lineCap='round'
  c.save()
  c.beginPath();c.moveTo(-18,-32);c.lineTo(-18,-18.8)
  c.lineTo(...point(0,0,-.18));c.lineTo(...point(14.5,0,-.18))
  c.lineTo(...point(20,0,5));c.lineTo(6.1,-19.6);c.lineTo(6.1,-32)
  c.closePath();c.clip();c.clearRect(-19,-33,26,22);c.restore()
  // A recessed, plank-lined tray with its far two sides in shade.
  face(dark,[0,0],[0,6.6,1.7],[14.5,6.6,1.7],[14.5,0])
  face('#674027',[0,0],[0,6.6,1.7],[0,6.6,-1.1],[0,0,-1.1])
  face('#64371e',[14.5,0],[14.5,6.6,1.7],[14.5,6.6,-.5],[14.5,0,-1.7])
  for(let i=0;i<5;i++){
    const v=i*1.32
    face(['#643a22','#805334','#8d5b35','#936339','#795133'][i],[0,v],[14.5,v],[14.5,v+1.32],[0,v+1.32])
    edge('#462818',.29,[0,v],[14.5,v])
    edge('#edb97788',.18,[1,v+.38],[13,v+.38])
    edge('#50281388',.13,[2+i%3,v+.89],[8+i,v+.8])
  }
  function rail(a,b,d){
    edge(dark,1.05,a,b,d);edge('#b8814c',.65,a,b,d)
    edge('#f7d39a',.21,a,b,d)
  }
  rail([0,0],[0,6.6,1.7],[14.5,6.6,1.7])
  if(loaded){
    // The metal bands wrap around each crate and catch light on the lid.
    function crate(u,v,z,w,d,h,oak,top){
      const x=u+w,y=v+d,t=z+h
      face('#53301b',[u,v,z],[x,v,z],[x,y,z],[x,y,t],[u,y,t],[u,v,t])
      face(oak,[u,v,z],[x,v,z],[x,v,t],[u,v,t])
      face(top,[u,v,t],[x,v,t],[x,y,t],[u,y,t])
      for(let j=1;j<=2;j++){
        const k=j/3
        edge('#361a12bb',.24,[u,v,z+k*h],[x,v,z+k*h],[x,y,z+k*h])
        edge('#87512f',.19,[u,v+k*d,t],[x,v+k*d,t])
      }
      edge(dark,.8,[u+.45,v,z+.48],[x-.45,v,t-.45])
      edge('#d89754',.48,[u+.45,v,z+.48],[x-.45,v,t-.45])
      edge(dark,.42,[u,v,z],[u,v,t],[u,y,t],[x,y,t],[x,y,z])
      edge(sun,.29,[u,v,t],[x,v,t],[x,y,t])
      for(const a of [u+.62,x-.68]){
        edge(iron,.76,[a,v,z],[a,v,t],[a,y,t])
        edge('#c1b097',.26,[a,v,t],[a,y,t])
        for(const b of [z+.6,t-.55])oval(c,...point(a,v,b),.17,.17,sun)
      }
    }
    crate(.45,.65,0,6.15,5.45,6.4,'#9b5830','#d79c5f')
    crate(6.95,.6,0,7.1,5.8,4.7,'#b17640','#edbd79')
    crate(7.48,1.35,4.7,5.55,4,3.35,'#885033','#d49956')
  }
  rail([0,0],[14.5,0],[14.5,6.6,1.7])
  for(const u of [.22,14.26]){
    edge(iron,.86,[u,0,.35],[u,0,-1.25])
    oval(c,...point(u,0,-.14),.19,.19,sun)
  }
  c.restore()
}

function tile(key,color,clan,loaded) {
  const id=key+color+clan+(loaded?':cargo':'')
  if(cache.has(id))return cache.get(id)
  const [x,y,w,h]=frames[key]
  const out=document.createElement('canvas')
  out.width=w;out.height=h
  const c=out.getContext('2d')
  c.drawImage(sheet,x,y,w,h,0,0,w,h)
  if(color)dye(c,color)
  if(clan&&key.startsWith('worker'))paintVillager(c,key,clan)
  if(clan==='davis'||key.startsWith('trader')){
    c.save()
    c.translate(frames[key][4],frames[key][5]);c.scale(3,3)
    if(clan==='davis')paintCadet(c,key)
    if(key.startsWith('trader'))tradeBed(c,key==='trader1',loaded)
    c.restore()
  }
  cache.set(id,out)
  return out
}
function shadow(c,cx,y,w,h,opacity) {
  c.save();c.translate(cx,y);c.scale(w,h)
  const s=c.createRadialGradient(0,0,.15,0,0,1)
  s.addColorStop(0,'rgba(27,18,9,'+opacity+')')
  s.addColorStop(.64,'rgba(30,23,11,'+opacity*.76+')')
  s.addColorStop(1,'rgba(28,17,5,0)')
  c.fillStyle=s;c.fillRect(-1,-1,2,2);c.restore()
}

// The pennants have dozens of stitched seams. Bake one per team color.
function siegeFlag(c,color,cat){
  const key='pennant:'+color+':'+cat
  if(!cache.has(key)){
    const flag=document.createElement('canvas')
    flag.width=20*6;flag.height=32*6
    const ctx=flag.getContext('2d')
    ctx.scale(6,6)
    drawPennant(ctx,color,4,cat?28:21,12.3,7.7,cat?23:16,{lean:-.045,wind:.42})
    cache.set(key,flag)
  }
  c.drawImage(cache.get(key),cat?-19.7:-18.5,cat?-36:-40,20,32)
}

export function paintMuster(c,e,color,time,moving,tick) {
  if(!sheet)return false
  const t=e.type, unit=units.has(t), structure=!unit&&!neutral.has(t)
  let dt=tick-e.hit
  if(t==='worker' && e.order && ['build','gather'].includes(e.order.kind) && dt<5) dt=(tick+(e.id||0))%10
  const hit=dt>=0 && dt<5
  const pose=e.artPose??(hit?(dt<2?3:4):moving?1+(Math.floor((time+(e.id||0)*.53)*5)%2):0)
  const key=frameFor(e,pose)
  if(!Object.hasOwn(frames,key))return false
  const personal=t==='worker'||(unit&&e.faction==='davis')
  const img=tile(key,neutral.has(t)?'':color,personal ? e.faction : '',t==='trader'&&e.order?.returning)
  const [,,sw,sh,ax,ay]=frames[key]
  const w=sw/3,h=sh/3
  const bombard=key==='siege'&&e.faction==='mooks'
  const size=t==='wood'?(.89+((e.id||0)*13%9)*.028):bombard?bombardScale:1
  c.save()
  c.scale(size,size)
  // Anchor both shadows to the ground. Never mirror the light source.
  const radius=unit?(t==='scout'||t==='rider'||t==='siege'||t==='trader'?16:8):w*.55
  shadow(c,-.19*h,-.4,radius*1.15,Math.max(3,radius*.46),.34)
  shadow(c,0,-1,radius,radius*.31,.49)
  if(unit&&e.flip)c.scale(-1,1)
  if(unit&&e.artPose===undefined) {
    if(hit) {
      const push=dt<1?dt:1-(dt-1)/4
      const lunge={rider:6,scout:4,spear:3.5,worker:2,archer:-1.1}
      // Siege motion is applied by the field renderer.
      c.translate((lunge[t]||0)*push,0)
    } else if(moving&&t!=='siege') {
      c.translate(0,-.9*Math.abs(Math.sin((time+(e.id||0)*.53)*5*Math.PI)))
    }
  }
  // The front and back wheels meet the ground at different depths.
  if(t==='siege'){
    const cat=key==='catapult'
    shadow(c,1,-5.1,19,7,.47)
    shadow(c,cat?-.8:-.3,-.3,7.5,1.9,.88)
    shadow(c,cat?15:11,cat?-4.8:-7.1,6.6,1.75,.84)
    if(cat)shadow(c,-15,-5.5,5,1.7,.79)
    siegeFlag(c,color,cat)
  }else if(t==='trader'){
    shadow(c,-9.2,-3.8,6.8,1.7,.78)
  }
  const blit=()=>c.drawImage(img,-ax/3,-ay/3,w,h)
  if(structure && e.progress<1) {
    // Trestles are fixed to the foundation. Reveal their existing timbers as
    // work advances, rather than stretching the same two diagonals to the roof.
    const roof=ay/3, y=-roof*e.progress
    c.save();c.globalAlpha*=.26;blit();c.restore()
    c.save();c.beginPath();c.rect(-w,y,w*2,h);c.clip();blit()
    c.strokeStyle='#604326';c.lineWidth=1.9;c.beginPath()
    for(const dir of [-1,1]) {
      const edge=dir*w*.35, inner=edge-dir*Math.min(w*.15,16)
      c.moveTo(edge,1);c.lineTo(edge,-roof)
      c.moveTo(inner,1);c.lineTo(inner,-roof)
      for(let j=0;j<roof;j+=15) {
        c.moveTo(edge,-j);c.lineTo(inner,-j-15);c.lineTo(edge,-j-15)
      }
    }
    c.stroke();c.restore()
    c.fillStyle='#bd8b55';c.fillRect(-w*.39,y,w*.78,2.3)
  } else blit()
  if(t==='monk'&&e.carrying)drawCan(c,pose===3?6.5:-2.4,pose===3?-17:-8.5,7,e.flip)
  if(t==='monastery'&&e.relics&&e.progress===1)storedRelics(c,e.relics)
  if(bombard){
    // Four ready rounds rest in a brass-edged cradle on the gun carriage.
    shadow(c,-10.9,-19.5,7.3,1.9,.87)
    for(const [x,y,flavor] of [[-14.3,-22.1,'everything'],[-10.4,-22.9,'plain'],[-7.6,-21.1,'cinnamon'],[-11.8,-20.6,'sesame']]){
      drawBagel(c,x,y,2.64,flavor)
    }
    line(c,'#422319',1.38,-16.7,-20.4,-16.5,-19.6,-5.5,-18,-5.3,-18.9)
    line(c,'#bb783c',.76,-16.7,-20.5,-16.5,-19.7,-5.5,-18.1,-5.3,-19)
    line(c,'#f7d696',.25,-16.5,-20,-5.6,-18.4)
  }
  if (e.stun>0) {
    c.fillStyle='#ffdf7d'
    for(let i=0;i<3;i++) {
      const a=time*5+i*2.0944
      c.beginPath();c.arc(Math.cos(a)*9,1-ay/3+Math.sin(a)*2.8,1.65,0,Math.PI*2);c.fill()
    }
  }
  const sparkle=t==='gold'||t==='post'
  if(sparkle && Math.cos(time*3)>.67){
    c.fillStyle='#fff1b0';c.fillRect(-5,-h*.55,7,.8);c.fillRect(-2,-h*.55-3,.8,7)
  }
  c.restore()
  return true
}
