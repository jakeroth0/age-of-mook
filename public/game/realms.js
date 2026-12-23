// Each clan owns its rooflines and masonry. Only the cobalt cloth mask and
// the standard use the player's dye, even in mirrors and shared-team games.
import {realmFrames,REALM_ROW} from './realm-frames.js'
import {storedRelics} from './relic-art.js'
import {drawFlutter,drawWisp} from './liveliness.js'
import {placeArt} from './density.js'

let sheet
const tiles = new Map(), rows = new Map(), requested = new Map()
export function installRealms(source) {
  for (const frames of Object.values(realmFrames)) {
    for (const [x,y,w,h] of Object.values(frames)) {
      if (!(source.width>=x+w && source.height>=y+h)) throw Error('Incomplete architecture sheet')
    }
  }
  sheet=source
  tiles.clear()
}
const fetchArt=(src,install)=>new Promise(resolve=>{
  const image=new Image()
  image.onload=()=>{install(image);resolve(true)}
  image.onerror=()=>resolve(false) // retain the original muster artwork offline
  image.src=src
})
const wholeSheet=()=>{
  if(!requested.has('all'))requested.set('all',fetchArt('/realms.webp',installRealms))
  return requested.get('all')
}
// The browser edition downloads only the clans in the match. The LAN and
// single-file builds already carry the whole sheet, so they keep using it.
export function loadRealm(faction){
  if(typeof Image==='undefined'||sheet||!Object.hasOwn(realmFrames,faction))return Promise.resolve()
  if(!globalThis.mookBrowser)return wholeSheet()
  if(!requested.has(faction)){
    requested.set(faction,fetchArt('/realms/'+faction+'.webp',image=>rows.set(faction,image))
      .then(ok=>ok||wholeSheet()))
  }
  return requested.get(faction)
}
if(!globalThis.mookBrowser)loadRealm('mooks')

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

// Individual sockets measured on the painted ridge, cupola or battlement.
// Leave the atlas flags alone where they already identify the army.
const sockets={
  mooks:{house:[-2,-41],university:[-30,-69],monastery:[-5,-94]},
  burd:{house:[-9,-40],university:[-37,-66],monastery:[24,-90]},
  mooch:{house:[-6,-41]},
  salmon:{stable:[4,-78],blacksmith:[-2.5,-66]},
  husky:{house:[-10,-37],barracks:[-8,-72],stable:[-18,-63],range:[-18,-65],
    workshop:[-14,-69],blacksmith:[-3,-53],university:[-37,-51],market:[-8,-57]},
  josh:{house:[-11,-34],barracks:[-39,-64],stable:[-31,-64],range:[-26,-68],
    workshop:[-32,-73],blacksmith:[-26,-61],university:[-34,-53],market:[-26,-60]},
  davis:{house:[-8,-40],university:[-38,-60],monastery:[-20,-70]}
}
// Mooch's ceremonial flags stay rainbow under every army dye. The painted
// wall hangings and awnings still identify the owner in a mirror match.
const pride={
  keep:[[-37,-95,24,14],[46,-104,28,13]],
  castle:[[-50,-114,30,16],[44,-111,31,16]],
  university:[[-39,-75,21],[40,-76,26]],
  monument:[[30,-89,29]],market:[[4.5,-82,26]],monastery:[[36.5,-110,24]],
  barracks:[[-41,-64,22]],stable:[[13,-74,23]],range:[[5,-73,23]],
  workshop:[[26,-85,23]],blacksmith:[[-5.5,-75,18]]
}
// Flags go up when the work is finished, and then keep moving.
function banners(c,faction,type,color,time,id){
  const site=type==='school'?'barracks':type
  if(faction==='mooch'&&pride[site]){
    for(const [x,y,w,pole=w*.64] of pride[site])drawFlutter(c,color,x,y,w,w*.5,pole,true,time,id+(x<0?0:4))
    return
  }
  const anchor=sockets[faction]?.[site]
  if(!anchor)return
  const [x,y]=anchor
  const w=site==='house'?14:site==='university'?21:18
  drawFlutter(c,color,x,y,w,w*.42,w*.68,false,time,id)
}

function cutout(c,faction,[x,y,w,h]){
  const row=sheet?null:rows.get(faction)
  c.drawImage(row||sheet,x,row?y%REALM_ROW:y,w,h,0,0,w,h)
}
function bake(faction,type,color){
  const [w,h,apron]=profile[type], school=type==='school'
  const frame=realmFrames[faction][school?'barracks':type],[,,sw,sh]=frame
  const out=document.createElement('canvas')
  out.width=sw;out.height=sh
  const ctx=out.getContext('2d')
  cutout(ctx,faction,frame)
  fabric(ctx,color)
  const tile=document.createElement('canvas')
  const left=Math.ceil(w*.70),top=h+16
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
    const guard=realmFrames[faction].tower,[,,a,b]=guard
    const tower=document.createElement('canvas');tower.width=a;tower.height=b
    const t=tower.getContext('2d');cutout(t,faction,guard);fabric(t,color)
    c.drawImage(tower,-66,-97,49,114)
  }
  return {tile,left,top}
}

// Anchored to each painted chimney mouth. The atlas captures only the masonry.
const hearths={mooks:[13,-49],burd:[7.7,-48.5],salmon:[-10.5,-44],josh:[13.6,-48.5],davis:[14,-48.5]}
const forge={mooks:[-8,-83],burd:[19,-83],mooch:[23,-83],salmon:[23,-83],husky:[-11,-71],josh:[13,-83],davis:[18,-83]}
export function drawRealm(c,e,color,time){
  if(!Object.hasOwn(profile,e.type) || !Object.hasOwn(realmFrames,e.faction))return false
  if(!sheet && !rows.has(e.faction)){loadRealm(e.faction);return false}
  const key=e.faction+':'+e.type+':'+color
  let art=tiles.get(key)
  if(!art){
    art=bake(e.faction,e.type,color)
    // Bound the high-resolution cache when players repeatedly switch sides.
    if(tiles.size>=128)tiles.delete(tiles.keys().next().value)
    tiles.set(key,art)
  }
  const {tile,left,top}=art
  const blit=()=>placeArt(c,tile,-left,-top,tile.width/3,tile.height/3)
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
    banners(c,e.faction,e.type,color,time,e.id||0)
    if(e.artPose==null){
      const smoke=e.type==='blacksmith'?forge[e.faction]:e.type==='house'?hearths[e.faction]:null
      if(smoke)drawWisp(c,smoke[0],smoke[1],time,e.id||0,e.type==='house'?.72:1.15)
    }
    if(e.type==='monastery'&&e.relics)storedRelics(c,e.relics,e.faction)
  }
  return true
}
