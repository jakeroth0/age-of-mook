// Each clan owns its rooflines and masonry. Only the cobalt cloth mask and
// the standard use the player's dye, even in mirrors and shared-team games.
import {realmFrames} from './realm-frames.js'
import {storedRelics} from './relic-art.js'

let sheet
const tiles = new Map()
export function installRealms(source) {
  for (const frames of Object.values(realmFrames)) {
    for (const [x,y,w,h] of Object.values(frames)) {
      if (!(source.width>=x+w && source.height>=y+h)) throw Error('Incomplete architecture sheet')
    }
  }
  sheet=source
  tiles.clear()
}
export const realmsReady=typeof Image==='undefined' ? Promise.resolve() :
  new Promise(resolve=>{
    const image=new Image()
    image.onload=()=>{installRealms(image);resolve()}
    image.onerror=()=>resolve() // retain the original muster artwork offline
    image.src='/realms.webp'
  })

// Width, roof height and apron below the ground anchor in field coordinates.
// Footprints, order ranges and selection radii do not depend on this artwork.
const profile={
  keep:[147,126,20],house:[57,51,9],tower:[46,85,7],monastery:[104,116,16],
  barracks:[124,87,14],range:[115,85,14],stable:[120,86,15],workshop:[120,94,14],
  market:[110,89,15],blacksmith:[101,86,13],university:[124,111,17],castle:[157,131,22],
  mill:[56,62,8],mine:[60,46,9],lumber:[60,46,9],monument:[121,141,22],school:[118,99,17]
}

function fabric(c,color){
  const im=c.getImageData(0,0,c.canvas.width,c.canvas.height),p=im.data
  const rgb=parseInt(color.slice(1),16), dye=[rgb>>16,rgb>>8&255,rgb&255]
  for(let i=0;i<p.length;i+=4){
    if(!p[i+3])continue
    const b=p[i+2], coverage=Math.min(1,(b-Math.max(p[i],p[i+1])-29)/29)
    if(coverage<=0)continue
    const value=Math.max(.70,Math.min(1.09,1+(b-163)*.0025))
    for(let j=0;j<3;j++)p[i+j]+=coverage*(Math.min(255,dye[j]*value+Math.max(0,b-196)*.49)-p[i+j])
  }
  c.putImageData(im,0,0)
}

function pennant(c,x,y,s,color) {
  c.save();c.translate(x,y);c.scale(s,s)
  c.fillStyle='#4f3920';c.fillRect(-.85,-3,1.7,29)
  c.fillStyle='#edbc6a';c.fillRect(-.65,-3,.6,26)
  c.beginPath();c.arc(0,-2.75,1.55,0,2*Math.PI);c.fill()
  c.beginPath();c.moveTo(0,0);c.bezierCurveTo(8,-2,14,3,22,1)
  c.lineTo(18.5,6.25);c.lineTo(22,11.5);c.bezierCurveTo(14,13,8,8,0,10.5);c.closePath()
  c.lineWidth=.85;c.strokeStyle='#392318';c.stroke();c.fillStyle=color;c.fill()
  c.strokeStyle='#ffe8b0';c.lineWidth=.75;c.beginPath();c.moveTo(.5,.7);c.bezierCurveTo(8,-1,14,4,21,1.8);c.stroke()
  c.fillStyle='#160d2136';c.fillRect(1,1,1,8.6)
  c.restore()
}

function bake(faction,type,color){
  const [w,h,apron]=profile[type], school=type==='school'
  const [x,y,sw,sh]=realmFrames[faction][school?'barracks':type]
  const out=document.createElement('canvas')
  out.width=sw;out.height=sh
  const ctx=out.getContext('2d')
  ctx.drawImage(sheet,x,y,sw,sh,0,0,sw,sh)
  fabric(ctx,color)
  const tile=document.createElement('canvas')
  const left=Math.ceil(w*.70),top=h+8
  tile.width=6*left;tile.height=3*(top+apron+16)
  const c=tile.getContext('2d')
  c.scale(3,3);c.translate(left,top)
  c.save();c.translate(-w*.06,0);c.scale(w*.65,w*.17)
  const shade=c.createRadialGradient(0,0,.08,0,0,1)
  shade.addColorStop(0,'#26160bcc');shade.addColorStop(.6,'#28160970');shade.addColorStop(1,'#24120600')
  c.fillStyle=shade;c.fillRect(-1,-1,2,2);c.restore()
  c.imageSmoothingQuality='high'
  c.drawImage(out,-w/2,-h,w,h+apron)
  // A muster school is a drill hall with its own flanking guard tower.
  if(school){
    const [u,v,a,b]=realmFrames[faction].tower
    const tower=document.createElement('canvas');tower.width=a;tower.height=b
    const t=tower.getContext('2d');t.drawImage(sheet,u,v,a,b,0,0,a,b);fabric(t,color)
    c.drawImage(tower,-66,-97,49,114)
  }
  // A short independent herald's pole keeps the swatch legible on dark
  // roofs and on the open work yards with little fabric of their own.
  if(type!=='tower'){
    const side=type==='mill'||type==='monastery'||type==='market'?-1:1
    const s=w<70?.59:w>=135?1.15:1
    pennant(c,side*w*.29,-h*.72,s,color)
  }
  return {tile,left,top}
}

// Anchored to each painted chimney mouth. The atlas captures only the masonry.
const forge={mooks:[-8,-83],burd:[19,-83],mooch:[23,-83],salmon:[23,-83],husky:[-11,-71],josh:[13,-83],davis:[18,-83]}
export function drawRealm(c,e,color,time){
  if(!sheet || !Object.hasOwn(profile,e.type) || !Object.hasOwn(realmFrames,e.faction))return false
  const key=e.faction+':'+e.type+':'+color
  let art=tiles.get(key)
  if(!art){
    art=bake(e.faction,e.type,color)
    // Bound the high-resolution cache when players repeatedly switch sides.
    if(tiles.size>=128)tiles.delete(tiles.keys().next().value)
    tiles.set(key,art)
  }
  const {tile,left,top}=art
  const blit=()=>c.drawImage(tile,-left,-top,tile.width/3,tile.height/3)
  if(e.progress<1){
    const [w,h]=profile[e.type],edge=-e.progress*h,post=w*.37
    c.save();c.globalAlpha*=.25;blit();c.restore()
    c.save();c.beginPath();c.rect(-left,edge,2*left,tile.height/3);c.clip();blit()
    c.beginPath()
    for(const side of [-1,1]){
      const x=side*post,inset=side*(post-Math.min(15,w*.18))
      for(const u of [x,inset]){c.moveTo(u,3);c.lineTo(u,-h)}
      for(let j=0;j<h;j+=15){c.moveTo(x,-j);c.lineTo(inset,-j-15);c.lineTo(x,-j-15)}
    }
    c.strokeStyle='#693f22';c.lineWidth=1.8;c.stroke();c.restore()
    c.save();c.fillStyle='#c99050';c.fillRect(-post-2,edge,post*2+4,2);c.restore()
  }else{
    blit()
    if(e.type==='blacksmith'&&e.artPose==null){
      const [x,y]=forge[e.faction]
      c.save()
      for(let i=0;i<4;i++){
        const u=(time*.125+i*.25)%1
        c.fillStyle='rgba(255,221,178,'+(.35*(1-u))+')';c.beginPath()
        c.arc(x+u*7,y-u*23,2+u*5,0,2*Math.PI);c.fill()
      }
      c.restore()
    }
    if(e.type==='monastery'&&e.relics)storedRelics(c,e.relics)
  }
  return true
}
