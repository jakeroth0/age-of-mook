// Local terrain detail. Never change pathfinding, visibility or match RNG.
// All coordinates before drawing are in map tiles.
import {TYPES} from './sim.js'
import {isFence} from './defenses.js'

const N=80,reach=8,TAU=Math.PI*2
const cell=(x,y)=>Math.floor(y)*N+Math.floor(x)
const dry=t=>t==='grass'||t==='sand'
const clamp=x=>Math.max(0,Math.min(1,x))
const bend=(t,v)=>Math.sin(t*Math.PI)*(.19*Math.sin(t*5.6+v)+.065*Math.sin(t*12+v*3))

// The survey and painted strip use the same centerline. No road may point
// into the fog, cross a river or cut through a wall. Gates remain passable.
function clear(g,mask,walls,a,b,length,pattern){
  const dx=b.x-a.x,dy=b.y-a.y,n=Math.ceil(length*5)
  for(let i=0;i<=n;i++){
    const t=i/n,offset=bend(t,pattern)/length
    const x=a.x+t*dx-offset*dy,y=a.y+t*dy+offset*dx
    const k=cell(x,y)
    if(mask[k]!==2||walls.has(k)||!dry(g.tiles[k]))return false
    const u=.4*dy/length,v=.4*dx/length
    if(x<Math.abs(u)||y<Math.abs(v)||x>=N-Math.abs(u)||y>=N-Math.abs(v))return false
    if(!dry(g.tiles[cell(x+u,y-v)])||!dry(g.tiles[cell(x-u,y+v)]))return false
  }
  return true
}

// Each new site links back to just one older, finished site. Later builds
// cannot cause an existing town to redraw its entire network.
export function settlement(g,mask){
  const sites=[],walls=new Set(),links=[]
  for(const e of g.entities){
    if(e.progress==null||e.plan||e.hp<=0||e.p<0||e.type==='farm')continue
    const k=cell(e.x,e.y)
    if(mask[k]!==2)continue
    if(e.type==='wall'||e.type==='palisade')walls.add(k)
    if(!isFence(e.type))sites.push(e)
  }
  sites.sort((a,b)=>a.id-b.id)
  const buckets=new Map()
  for(const b of sites){
    const bx=Math.floor(b.x/reach),by=Math.floor(b.y/reach)
    let best=null
    for(let y=by-1;y<=by+1;y++)for(let x=bx-1;x<=bx+1;x++){
      const near=buckets.get(y*N+x)
      if(!near)continue
      for(const a of near){
        if(a.p!==b.p)continue
        const d=(a.x-b.x)**2+(a.y-b.y)**2
        if(!d||d>reach**2||best&&(d>best.d||d===best.d&&a.id>best.a.id))continue
        const length=Math.sqrt(d),pattern=(b.id*3+a.id)&7
        if(clear(g,mask,walls,a,b,length,pattern))best={a,b,d,length,pattern}
      }
    }
    if(best)links.push(best)
    if(b.progress===1){
      const key=by*N+bx
      if(!buckets.has(key))buckets.set(key,[])
      buckets.get(key).push(b)
    }
  }
  return {sites,links}
}

// The simulation removes a depleted resource. Remember its initial position
// separately and only learn its remaining stock when that tile is in sight.
export function harvestMemory(g){
  const nodes=g.entities.filter(e=>e.type==='wood'||e.type==='gold'||e.type==='stone')
    .map(e=>({...e,wear:0}))
  return (mask,remembered=[])=>{
    const marks=[]
    for(const node of nodes){
      const level=mask[cell(node.x,node.y)]
      if(level===2){
        node.amount=g.ids[node.id]?.amount||0
        node.wear=clamp(1-node.amount/node.maxHp)
      }else if(level===1&&node.wear<1&&!g.ids[node.id]){
        // The visible map and minimap both retain the last sighting.
        // This art never re-enters the simulation or the click targets.
        remembered.push(node)
      }
      if(level&&node.wear)marks.push(node)
    }
    return marks
  }
}

// Bake a small, reusable set of dirt stamps. Sparse grass shows through the
// shoulders and between the wheel ruts. Noise stays fixed as the camera pans.
const textures=new Map()
function stamp(kind,v){
  const key=kind+v
  if(textures.has(key))return textures.get(key)
  const tile=document.createElement('canvas'),road=kind==='trail'
  const w=tile.width=road?320:144,h=tile.height=road?64:144
  const c=tile.getContext('2d'),image=c.createImageData(w,h),data=image.data
  let seed=(v+3)*719
  const rand=()=>((seed=(Math.imul(1664525,seed)+1013904223)>>>0)/4294967296)
  for(let i=0;i<w;i++){
    const t=i/w,curve=bend(t,v),width=.365+.035*Math.sin(25*t+v)+.028*Math.sin(52*t+3*v)
    for(let j=0;j<h;j++){
      const x=t*2-1,y=j/h*2-1,k=(i+j*w)*4
      const grain=rand()-.5
      const ripple=Math.sin(i*.13+v)*Math.sin(j*.17-v)+.52*Math.cos(i*.37+j*.32)
      const side=Math.abs(y*.8-curve)
      const edge=road?side/width:kind==='yard'?(x**4+y**4)**.25:Math.hypot(x,y)
      const rough=edge+ripple*.043+grain*.15
      const rut=road?clamp(1-Math.abs(side-.165+.015*ripple)*16):0
      const tone=ripple*8+grain*63-rut*32+(rand()<.045?42:0)
      const quarry=kind==='quarry'
      data[k]=(quarry?139:185)+tone
      data[k+1]=(quarry?126:137)+tone*.87
      data[k+2]=(quarry?103:83)+tone*.72
      const alpha=road?.79+rut*.11:kind==='yard'?.83:.88
      data[k+3]=255*clamp(alpha+grain*.29)*clamp((1-rough)*2.15)
    }
  }
  c.putImageData(image,0,0)
  textures.set(key,tile)
  return tile
}

function oval(c,x,y,w,h,color){
  c.beginPath();c.ellipse(x,y,w,h,0,0,TAU);c.fillStyle=color;c.fill()
}

// Upright details are stamped in projected pixels rather than flattened by
// the map transform. Four silhouettes keep clear-cut groves from repeating.
function debris(kind,v,spent){
  const key=kind+v+(spent?'spent':'working')
  if(textures.has(key))return textures.get(key)
  const tile=document.createElement('canvas')
  tile.width=92;tile.height=52
  const c=tile.getContext('2d')
  c.translate(46,26)
  const wood=kind==='wood'
  if(spent&&wood){
    oval(c,2,1,13,6,'#2a20178c')
    for(let i=0;i<7;i++){
      const a=TAU*i/7+v
      c.beginPath();c.moveTo(0,-4);c.lineTo(10*Math.cos(a),5*Math.sin(a))
      c.strokeStyle=i%2?'#5b351d':'#85502a';c.lineWidth=3;c.stroke()
    }
    const h=6+v
    c.fillStyle='#4c2d1c';c.fillRect(-6,-h,12,h+1)
    c.fillStyle='#865032';c.fillRect(-4,-h,4,h+1)
    oval(c,0,-h,6.8,3.6,'#4c2d1c')
    oval(c,0,-h-.6,5.7,2.8,'#e5b77b')
    oval(c,0,-h-.6,3.8,1.7,'#b07a44')
    oval(c,0,-h-.6,2.6,1.1,'#d9a66b')
  }else if(spent){
    oval(c,-1,0,17,8,'#49372799')
    oval(c,0,1,14,6,'#443428b0')
  }
  for(let i=0;i<26;i++){
    const a=i*2.4+v,dist=9+(i*13+v*7)%24
    const x=dist*Math.cos(a),y=dist*.5*Math.sin(a)
    if(wood){
      c.save();c.translate(x,y);c.rotate(a*3)
      c.fillStyle=i%3?'#ffe096c2':'#583923bd'
      c.fillRect(0,0,1+i%5,1.3);c.restore()
    }else{
      const r=1.5+(i%4)*.59
      oval(c,x+.6,y+.8,r*1.2,r*.63,'#2e221a88')
      oval(c,x,y,r,r*.75,i%2?'#72695d':'#8b7a63')
      oval(c,x-.45,y-.85,r*.84,r*.44,kind==='gold'&&i%6===0?'#e6b854':'#cdc3a5')
    }
  }
  textures.set(key,tile)
  return tile
}

export function createWear(g,X,Y){
  const observe=harvestMemory(g)
  const remembered=[]
  let tick=-1,vision,town,marks,count=-1
  // Only shore-adjacent patches need clipping. Reuse each location's dry
  // cells, keeping earth, wood chips and rubble off water and bridge decks.
  const shores=new Map()
  function clipLand(c,e,rad,project){
    const k=cell(e.x,e.y)+Math.ceil(rad)*N*N
    if(!shores.has(k)){
      const land=[]
      let clipped=false
      for(let y=Math.floor(e.y-rad);y<=e.y+rad;y++)for(let x=Math.floor(e.x-rad);x<=e.x+rad;x++){
        if(x>=0&&x<N&&y>=0&&y<N&&dry(g.tiles[y*N+x]))land.push([x,y])
        else clipped=true
      }
      shores.set(k,clipped?land:null)
    }
    const land=shores.get(k)
    if(!land)return false
    c.save()
    c.beginPath()
    if(project){c.save();c.transform(X,Y,-X,Y,0,0)}
    for(const [x,y] of land)c.rect(x,y,1,1)
    if(project)c.restore()
    c.clip()
    return true
  }
  function update(mask){
    if(g.tick!==tick||vision!==mask||count!==g.entities.length){
      tick=g.tick;vision=mask
      town=settlement(g,mask)
      count=g.entities.length
      remembered.length=0
      marks=observe(mask,remembered)
    }
    return remembered
  }
  function draw(c,mask,left,top,right,bottom){
    update(mask)
    const onScreen=(x,y,r)=>x>left-r&&y>top-r&&x<right+r&&y<bottom+r
    c.save()
    for(const e of marks){
      const x=(e.x-e.y)*X,y=(e.x+e.y)*Y
      if(!onScreen(x,y,52))continue
      const v=e.id&3,clipped=clipLand(c,e,1.48,true)
      c.globalAlpha=.32+.68*Math.sqrt(e.wear)
      c.drawImage(stamp(e.type==='wood'?'cut':'quarry',v),x-45,y-23,90,46)
      c.drawImage(debris(e.type,v,e.wear===1),x-46,y-26)
      if(clipped)c.restore()
    }
    c.globalAlpha=1
    c.transform(X,Y,-X,Y,0,0)
    for(const {a,b,length,pattern} of town.links){
      const x=(a.x+b.x)*.5,y=(a.y+b.y)*.5
      if(!onScreen((x-y)*X,(x+y)*Y,230))continue
      c.save()
      c.translate(a.x,a.y);c.rotate(Math.atan2(b.y-a.y,b.x-a.x))
      c.globalAlpha=.18+.82*b.progress
      c.drawImage(stamp('trail',pattern),0,-.8,length,1.6)
      c.restore()
    }
    for(const e of town.sites){
      if(!onScreen((e.x-e.y)*X,(e.x+e.y)*Y,160))continue
      const r=TYPES[e.type].radius+.7,clipped=clipLand(c,e,r,false)
      c.globalAlpha=.46+.54*e.progress
      c.drawImage(stamp('yard',e.id&3),e.x-r,e.y-r,r*2,r*2)
      if(clipped)c.restore()
    }
    c.restore()
  }
  // Report each painted mark with a coarse stage and its reach in projected
  // pixels, so a stored picture of the ground knows what has to be redone.
  function report(visit){
    for(const e of marks)visit('w',e,e.wear===1?'spent':Math.ceil(e.wear*20),70)
    for(const e of town.sites)visit('s',e,Math.ceil(e.progress*20),(TYPES[e.type].radius+.7)*2*X)
    for(const {a,b,length} of town.links)visit('l',b,a.id+':'+Math.ceil(b.progress*20),(length+1)*2*X)
  }
  return {draw,update,marks:report}
}
