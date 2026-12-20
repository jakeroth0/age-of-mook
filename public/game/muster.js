// Shared by the browser renderer and the offline Windows atlas compiler.
// Frames are independently painted poses. Keep art time separate from sim time.
import {frames} from './frames.js'
import {paintVillager} from './villagers.js'
import {paintCadet} from './cadet-art.js'
import {drawCan,storedRelics} from './relic-art.js'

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
function tile(key,color,clan) {
  const id=key+color+clan
  if(cache.has(id))return cache.get(id)
  const [x,y,w,h]=frames[key]
  const out=document.createElement('canvas')
  out.width=w;out.height=h
  const c=out.getContext('2d')
  c.drawImage(sheet,x,y,w,h,0,0,w,h)
  if(color)dye(c,color)
  if(clan&&key.startsWith('worker'))paintVillager(c,key,clan)
  if(clan==='davis'){
    c.save()
    c.translate(frames[key][4],frames[key][5]);c.scale(3,3)
    paintCadet(c,key)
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
  const img=tile(key,neutral.has(t)?'':color,personal ? e.faction : '')
  const [,,sw,sh,ax,ay]=frames[key]
  const w=sw/3,h=sh/3
  const size=t==='wood'?(.89+((e.id||0)*13%9)*.028):1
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
  // The gun carriage and the worker's leather apron otherwise hide most
  // of the team fabric, especially at normal tactical zoom.
  if(t==='siege'){
    c.fillStyle='#553a22';c.fillRect(-15,-32,1.15,16)
    c.fillStyle='#ecc983';c.fillRect(-14.8,-33,1.05,2)
    c.beginPath();c.moveTo(-14,-31.6);c.lineTo(-4,-30.6);c.lineTo(-6.5,-27.5)
    c.lineTo(-4,-25);c.lineTo(-14,-25.8);c.closePath()
    c.fillStyle=color;c.fill()
    c.strokeStyle='#3e2e20';c.lineWidth=.44;c.stroke()
    c.fillStyle='#fff9dc55';c.fillRect(-14,-31,1.3,5)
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
  if(t==='worker') {
    c.save()
    c.translate(pose===3?-.4:pose===4?-.4:-.6,pose===3?-8.5:-10.5)
    c.fillStyle=color
    c.beginPath();c.moveTo(-3,-.7);c.lineTo(.4,0);c.lineTo(-1,4.9);c.lineTo(-4.2,4.2);c.closePath();c.fill()
    c.fillStyle='#563a2b';c.fillRect(-3,-1,4,.85)
    c.fillStyle='#ead699';c.fillRect(-1.65,-1,1,.9);c.restore()
  }
  if (e.stun>0) {
    c.fillStyle='#ffdf7d'
    for(let i=0;i<3;i++) {
      const a=time*5+i*2.0944
      c.beginPath();c.arc(Math.cos(a)*9,1-ay/3+Math.sin(a)*2.8,1.65,0,Math.PI*2);c.fill()
    }
  }
  const sparkle=t==='gold'||t==='post'||(t==='trader'&&e.order?.returning)
  if(sparkle && Math.cos(time*3)>.67){
    c.fillStyle='#fff1b0';c.fillRect(-5,-h*.55,7,.8);c.fillRect(-2,-h*.55-3,.8,7)
  }
  c.restore()
  return true
}
