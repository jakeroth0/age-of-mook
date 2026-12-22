import {$,maps,showModal,hideModal,dialog,I,sfx} from './common.js'
import {createGame} from './sim.js'
import {isCampus,places} from './campus.js'
import {drawCampusTurf} from './grounds.js'
import {tradeMarker} from './world.js'
import {isLand,lands} from './lands.js'

const info={
  ...lands,...places,
  valley:{tag:'Open ground',desc:'Scout between the four pools. Send your riders wide to raid workers on the flanks.'},
  river:{tag:'River defense',desc:'Fortify a bridge with towers. Send your siege engines across under cover of spears.'},
  isles:{tag:'Island control',desc:'Move from island to island. Guard the closest bridges and keep a second route open.'}
}
const regions=[['Natural walls',isLand],['Virginia Tech',isCampus],['Classic',id=>!isLand(id)&&!isCampus(id)]]
const region=id=>regions.find(([,has])=>has(id))[0]
export const mapControl=id=>'<button class="field map-choice" id="map" aria-haspopup="dialog" aria-label="Choose map, '+region(id)+', '+maps[id]+'"><canvas width="308" height="182" aria-hidden="true"></canvas><span>'+ region(id)+'</span><b>'+maps[id]+'</b>'+I('ChevronRight')+'</button>'
const panel='<canvas class="chart" width="1760" height="1040" role="img"></canvas>'
const W=880,H=520,dx=5.14,dy=3,top=20
const project=(x,y)=>[W/2+(x-y)*dx,top+(x+y)*dy]
function point(X,Y){
  const a=(X-W/2)/dx,b=(Y-top)/dy
  return [(a+b)*.5,(b-a)*.5]
}
function circle(c,x,y,r,color){
  c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,2*Math.PI);c.fill()
}
function rose(c){
  c.save()
  c.translate(64,63)
  for(const r of [33,36]){
    c.strokeStyle='#ddbd7e99';c.lineWidth=1;c.beginPath();c.arc(0,0,r,0,2*Math.PI);c.stroke()
  }
  for(let i=0;i<8;i++){
    const len=i%2?25:47
    for(let sign of [-1,1]){
      c.beginPath();c.moveTo(0,0);c.lineTo(sign*7,-7);c.lineTo(0,-len)
      c.fillStyle=sign<0?'#e2cb90':'#806335';c.fill()
    }
    c.rotate(Math.PI/4)
  }
  circle(c,0,0,5,'#16252e');circle(c,0,0,3,'#ffe8ab');c.restore()
}
// Render scenery from a fixed example. Live markers are limited to team
// starts, friendly markets, visible supplies and discovered trade posts.
export function previewMap(canvas,id){
  if(canvas?.getContext)paint(canvas,id,null,true)
}
function paint(canvas,id,live,thumbnail=false){
  const g=createGame({map:id,seed:1972,players:Array.from({length:6},()=>({faction:'mooks'}))})
  const c=canvas.getContext('2d')
  c.setTransform(canvas.width/W,0,0,canvas.height/H,0,0)
  const bg=c.createRadialGradient(440,224,32,440,225,510)
  bg.addColorStop(0,'#274250');bg.addColorStop(1,'#06111d')
  c.fillStyle=bg;c.fillRect(0,0,W,H)
  c.strokeStyle='#87bdd710';c.lineWidth=1
  for(let i=-W;i<W*2;i+=48){
    c.beginPath();c.moveTo(i,0);c.lineTo(i+H*dx/dy,H);c.moveTo(i,0);c.lineTo(i-H*dx/dy,H);c.stroke()
  }
  if(!thumbnail)rose(c)
  c.save();c.transform(dx,dy,-dx,dy,W/2,top)
  c.strokeStyle='#c6ab70';c.lineWidth=.24;c.strokeRect(-.98,-.98,81.96,81.96)
  c.strokeStyle='#ebd294';c.lineWidth=.57;c.strokeRect(0,0,80,80)
  c.beginPath();c.rect(0,0,80,80);c.clip()
  let n=23
  const rand=()=>((n=(Math.imul(n,1664525)+1013904223)>>>0)/4294967296)
  const turf=c.createRadialGradient(39,38,2,40,40,58)
  turf.addColorStop(0,'#9faf69');turf.addColorStop(.66,'#748f50');turf.addColorStop(1,'#3c653e')
  c.fillStyle=turf;c.fillRect(0,0,80,80)
  for(let i=0;i<2200;i++)circle(c,rand()*80,rand()*80,rand()*2.6,i%2?'#bec66d15':'#22462611')
  const tiles=live?.tiles||g.tiles
  for(let i=0;i<6400;i++)if(tiles[i]==='sand'){
    c.fillStyle='#c2b178'
    c.fillRect(i%80,Math.floor(i/80),1.12,1.12)
  }
  drawCampusTurf(c,id)
  for(let i=0;i<6400;i++){
    const tile=tiles[i],x=i%80,y=Math.floor(i/80)
    if(tile==='water'){
      c.fillStyle=['#337d92','#328499','#327f96'][Math.floor(rand()*3)]
      c.fillRect(x-.07,y-.07,1.14,1.14)
      if(rand()<.12){c.fillStyle='#bcf0ff6e';c.fillRect(x+.14,y+.3,.6,.09)}
    }
    if(tile==='cliff'){c.fillStyle='#5c5148';c.fillRect(x-.05,y-.05,1.1,1.1)}
    if(tile==='forest'){c.fillStyle='#24452c';c.fillRect(x-.05,y-.05,1.1,1.1)}
    if(tile==='bridge'){
      c.fillStyle='#8d6439';c.fillRect(x-.05,y-.05,1.1,1.1)
      c.fillStyle='#f5d595';c.fillRect(x+.04,y+.04,.92,.92)
    }
  }
  c.restore()
  for(const tree of g.entities.filter(e=>e.type==='wood').sort((a,b)=>a.x+a.y-b.x-b.y)){
    const [x,y]=project(tree.x,tree.y),r=tree.solid?6.8:4+rand()*3.5,amber=tree.tree==='autumn'
    circle(c,x+1,y+2,r,'#172e2688')
    circle(c,x,y-2,r,amber?'#a35321':'#20422a')
    circle(c,x,y-4,r*.8,amber?'#de8c2a':tree.solid?'#326238':'#41743f')
    circle(c,x-1.4,y-5,r*.46,amber?'#eebf4f':'#6f9941')
  }
  if(thumbnail)return
  const labels=info[id].labels||[]
  c.font='700 23px "DM Sans", sans-serif';c.textAlign='center';c.textBaseline='middle'
  const tags=[]
  const anchors={
    campus:[[594,53],[113,136],[752,125],[720,451]],
    pond:[[227,63],[678,73],[707,452]],
    woods:[[694,452],[148,135],[776,128]]
  }
  for(const [text,a,b] of labels){
    const [px,py]=project(a,b),[x,y]=anchors[id][tags.length],w=c.measureText(text).width+28
    c.beginPath();c.moveTo(x,y);c.lineTo(px,py)
    c.lineWidth=4;c.strokeStyle='#14212aa6';c.stroke()
    c.lineWidth=1.8;c.strokeStyle='#f3da97';c.stroke()
    circle(c,px,py,7,'#14212a');circle(c,px,py,5,'#ffe3a2')
    c.fillStyle='#0b1821';c.fillRect(x-w/2,y-17,w,34)
    c.strokeStyle='#e0c491bb';c.strokeRect(x-w/2,y-17,w,34)
    c.fillStyle='#fff5d7';c.fillText(text,x,y+1)
    tags.push({x,y,w,a,b})
  }
  canvas.setAttribute('aria-label',maps[id]+' terrain. '+labels.map(a=>a[0]).join(', '))
  if(!live)return
  const [X,Y]=project(live.cam.x,live.cam.y),[hx,hy]=project(live.home.x,live.home.y)
  for(const node of live.supplies){
    const [x,y]=project(node.x,node.y)
    c.save()
    c.translate(x,y)
    c.lineWidth=1.9;c.lineCap='round'
    circle(c,0,0,8,'#11212e')
    if(node.type==='stone'){
      c.strokeStyle='#dbefff';c.fillStyle='#63859c'
      c.beginPath();c.moveTo(-5,3);c.lineTo(0,-5);c.lineTo(5,3);c.closePath();c.fill();c.stroke()
    }else{
      c.strokeStyle='#ffcd86'
      for(const sign of [-1,1]){
        c.beginPath();c.moveTo(0,5);c.lineTo(0,1);c.lineTo(sign*4,-2);c.lineTo(sign*4,-4);c.stroke()
        c.beginPath();c.moveTo(sign*2,-.5);c.lineTo(sign*2,-4);c.stroke()
      }
    }
    c.restore()
  }
  for(const ally of live.allies){
    const [x,y]=project(ally.x,ally.y)
    circle(c,x,y,10,'#14222d');circle(c,x,y,8,'#80ffce');circle(c,x,y,5,ally.color)
  }
  for(const {x,y,type,p} of live.stalls){
    const [a,b]=project(x,y)
    tradeMarker(c,a,b,type==='post'?'#ffdc83':p===live.pid?'#fff':'#80ffce',type==='post'?1.95:1.5)
  }
  circle(c,hx,hy,11,'#14222d');circle(c,hx,hy,8,'#fff0b4');circle(c,hx,hy,6,live.color)
  c.strokeStyle='#14222d';c.lineWidth=6;c.strokeRect(X-28,Y-16,56,32)
  c.strokeStyle='white';c.lineWidth=3;c.strokeRect(X-28,Y-16,56,32)
  canvas.onclick=e=>{
    const r=canvas.getBoundingClientRect(),x=(e.clientX-r.left)*W/r.width,y=(e.clientY-r.top)*H/r.height
    const tag=tags.find(t=>Math.abs(t.x-x)<=t.w/2&&Math.abs(t.y-y)<=18)
    const [a,b]=tag?[tag.a,tag.b]:point(x,y)
    if(a>=0&&b>=0&&a<=80&&b<=80)live.jump(a,b)
  }
}
export function pickMap(id,choose){
  let choice=id
  const list=([name,has])=>'<section><small>'+name+'</small>'+
    Object.keys(maps).filter(has).map(k=>'<button data-map="'+k+'">'+maps[k]+I('Check')+'</button>').join('')+'</section>'
  showModal('<div class="atlas"><h2>Choose a map</h2><div class="atlas-layout"><div class="regions">'+regions.map(list).join('')+'</div><div class="chart-frame">'+panel+'</div></div><div class="atlas-caption"><div id="map-text"></div><button class="action gold" id="pick-map">'+I('Check')+'Select map</button></div></div>',hideModal)
  const buttons=dialog.querySelectorAll('[data-map]')
  function update(){
    for(const b of buttons)b.setAttribute('aria-pressed',String(b.dataset.map===choice))
    const d=info[choice]
    $('#map-text').innerHTML='<h3>'+maps[choice]+' <small>'+d.tag+'</small></h3><p>'+d.desc+'</p>'
    paint($('.chart'),choice)
  }
  for(const b of buttons)b.onclick=()=>{choice=b.dataset.map;sfx();update()}
  $('#pick-map').onclick=()=>{sfx('select');hideModal();choose(choice)}
  update()
}
export function fieldGuide(g,pid,cam,center,close,running){
  const id=g.map,d=info[id],home=g.starts[pid]
  const anchors=[['Your TC',home.x,home.y],...(d.labels||[['Center',40,40]])]
  const supplies=g.entities.filter(e=>(e.type==='deer'||e.type==='stone')&&e.amount>0&&
    g.masks[pid][Math.floor(e.x)+80*Math.floor(e.y)]===2)
  const distance=e=>(e.x-cam.x)**2+(e.y-cam.y)**2
  for(const type of ['deer','stone']){
    const nearest=supplies.filter(e=>e.type===type).sort((a,b)=>distance(a)-distance(b))[0]
    if(nearest)anchors.push(['Nearest '+type,nearest.x,nearest.y])
  }
  const jump=(a,b)=>{center(a,b);close()}
  showModal('<div class="atlas in-battle"><h2>'+maps[id]+'</h2>'+panel+
    '<div class="map-jumps">'+anchors.map(([name],i)=>'<button data-jump="'+i+'">'+name+'</button>').join('')+'</div>'+
    '<p>'+d.desc+'</p><p class="chart-note">Tap to move your view. Gold awnings mark trade posts. Antlers show deer and peaks show stone within sight.</p>'+
    (running?'<p class="alert">The online battle continues.</p>':'')+'</div>',close)
  for(const b of dialog.querySelectorAll('[data-jump]')){
    const [,x,y]=anchors[b.dataset.jump]
    b.onclick=()=>jump(x,y)
  }
  const ally=p=>p.id!==pid&&p.team!=null&&p.team===g.players[pid].team&&!p.dead
  const allies=g.players.filter(ally).map(p=>({...g.starts[p.id],color:p.color}))
  const stalls=g.entities.filter(e=>e.type==='post'
    ? g.masks[pid][Math.floor(e.x)+80*Math.floor(e.y)]>0
    : e.type==='market'&&e.progress===1&&(e.p===pid||ally(g.players[e.p])))
  paint($('.chart'),id,{tiles:g.tiles,cam,home,color:g.players[pid].color,jump,pid,allies,stalls,supplies})
}
