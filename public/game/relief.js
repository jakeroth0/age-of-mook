// Cliffs and deep forest. They never move, so they live in the stored squares
// of the landscape (see ground.js) and cost nothing while nothing changes. Each
// piece is one upright picture, painted from back to front. Nothing here can be
// selected, and no unit is ever sorted against it: a picture only grows as tall
// as the solid ground behind it, so it never hides a place somebody can stand.
import {crags,SHEET,copies} from './crag-frames.js'
import {thicket,treesHere} from './thicket.js'
import {musterReady} from './muster.js'
import {X,Y} from './camera.js'

const N=80
const solidTile=t=>t==='cliff'||t==='forest'

let sheet,rocksReady
// What a land still has to load before it can be drawn, or nothing when all of
// it is here. Only lands with cliffs ask for the rocks.
export function reliefReady(g){
  if(typeof Image==='undefined')return
  const rocks=!sheet&&g.tiles.includes('cliff'),trees=g.tiles.includes('forest')&&!treesHere()
  if(rocks||trees)return Promise.all([rocks&&(rocksReady??=fetchRocks()),trees&&musterReady])
}
const fetchRocks=()=>new Promise(resolve=>{
  const image=new Image()
  image.onload=()=>{installCrags(image);resolve()}
  // Plain boulders stand in when the picture cannot be loaded.
  image.onerror=()=>resolve()
  image.src='/crags.webp'
})
export function installCrags(image){
  if(image.width===SHEET[0]&&image.height===SHEET[1])sheet=copies(image)
}

// Repeatable per tile, in 0..1.
export function roll(i,k){
  let n=Math.imul(i+1,0x9e3779b1)^Math.imul(k+7,0x85ebca6b)
  n=Math.imul(n^n>>>15,0x2c1b3c6d);n=Math.imul(n^n>>>12,0x297a2d39)
  return ((n^n>>>15)>>>0)/4294967296
}

const rocks=Object.values(crags)
// How far up the screen to look for open ground, and at which columns.
const STEP=8.5,STEPS=17,LOOK=[0,-26,26]
// The ground at the edge of a forest, inside a forest and inside a mountain.
const floors=[[1],[2,'#1c2413'],[3,'#2a2720']]
// Distance between the pieces that lead, in tiles, for rock and for trees.
const APART=[0,1.75,1.3]

export function createRelief(g){
  const kind=new Uint8Array(N*N),tiles=[]
  for(let i=0;i<N*N;i++)if(solidTile(g.tiles[i])){
    kind[i]=g.tiles[i]==='cliff'?1:2
    tiles.push(i)
  }
  if(!tiles.length)return null
  const at=(x,y)=>x>=0&&y>=0&&x<N&&y<N?kind[Math.floor(y)*N+Math.floor(x)]:0
  // Large pieces lead and keep their distance. Every other tile on the rim gets
  // a small one, so the outline is closed. The rest is only dark ground.
  const lead=new Uint8Array(N*N),rim=new Uint8Array(N*N),look=new Uint8Array(N*N)
  for(const i of tiles){
    const x=i%N,y=(i-x)/N
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(!at(x+dx,y+dy))rim[i]=1
  }
  for(const i of [...tiles].sort((a,b)=>roll(a,21)-roll(b,21))){
    const x=i%N,y=(i-x)/N,far=APART[kind[i]]
    let free=true
    for(let dy=-2;dy<=2&&free;dy++)for(let dx=-2;dx<=2;dx++){
      const j=(y+dy)*N+x+dx
      if(at(x+dx,y+dy)===kind[i]&&lead[j]&&dx*dx+dy*dy<far*far){free=false;break}
    }
    if(!free)continue
    lead[i]=1
    // Never the same picture twice in sight of itself.
    let used=0
    for(let dy=-4;dy<=4;dy++)for(let dx=-4;dx<=4;dx++){
      const j=(y+dy)*N+x+dx
      if(at(x+dx,y+dy)&&lead[j]&&j!==i&&dx*dx+dy*dy<18)used|=1<<look[j]
    }
    const first=Math.floor(roll(i,4)*7)
    look[i]=first
    for(let k=0;k<7;k++)if(!(used>>(first+k)%7&1)){look[i]=(first+k)%7;break}
    // Autumn has only reached a few of the crowns.
    if(kind[i]===2&&look[i]===6&&roll(i,13)>.4)look[i]=1
  }
  const count=tiles.length
  // Everything about one direction of view, rebuilt when the camera turns.
  const px=new Float32Array(count),py=new Float32Array(count),size=new Float32Array(count)
  const art=new Array(count),ground=new Uint8Array(count)
  const corner=new Float32Array(8)
  let order=null,angle=NaN
  const columns=LOOK.map(()=>new Float32Array(STEPS*2))
  function arrange(basis){
    angle=basis.angle
    for(const [k,u] of LOOK.entries())for(let s=0;s<STEPS;s++){
      const p=basis.inverse(u/X,-(s+1)*STEP/Y)
      columns[k][s*2]=p.x;columns[k][s*2+1]=p.y
    }
    const run=(x,y,k)=>{
      const path=columns[k]
      let s=0
      while(s<STEPS&&at(x+path[s*2],y+path[s*2+1]))s++
      return s*STEP
    }
    // The neighbors that stand in front of a tile, seen from here.
    const front=[]
    for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(basis.sy(dx,dy)>8&&Math.abs(basis.sx(dx,dy))<50)front.push(dx+dy*N)
    for(let n=0;n<count;n++){
      const i=tiles[n],x=i%N+.5,y=Math.floor(i/N)+.5,rock=kind[i]===1
      let mx=0,my=0
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++)if(at(x+dx,y+dy)){mx+=dx;my+=dy}
      // Pull a corner in toward the mass, so no staircase of tiles is left.
      const pull=rim[i]?.055:0,a=x+mx*pull+(roll(i,1)-.5)*.16,b=y+my*pull+(roll(i,2)-.5)*.16
      px[n]=basis.sx(a,b);py[n]=basis.sy(a,b)
      size[n]=.92+roll(i,5)*.18
      // Rocks bring their own shadow. Everything deeper inside shares one shape.
      ground[n]=rim[i]?rock?0:1:rock?3:2
      // Between the leaders a mountain would show a hole wherever none of them
      // stands in front.
      const plug=rock&&!lead[i]&&!rim[i]&&!front.some(o=>lead[i+o])
      if(!lead[i]&&!rim[i]&&!plug){art[n]=null;continue}
      const room=Math.min(run(x,y,0),run(x,y,1)+18,run(x,y,2)+18)+13
      const list=rock?rocks:thicket.kinds
      let pick=0
      for(let k=1;k<list.length;k++)if(list[k].h<=room)pick=k
      if(plug)pick=Math.min(pick,2)
      else if(!lead[i])pick=Math.min(pick,roll(i,3)<.45?1:0)
      else if(pick>2&&roll(i,3)<.25)pick--
      const set=list[pick]
      // The last picture of a set of trees is the autumn one, for the leaders only.
      const frame=lead[i]?look[i]%set.count:Math.floor(roll(i,4)*(set.count-!rock))
      art[n]={set,frame:set.frames[frame],rock}
    }
    for(const [k,[dx,dy]] of [[-.6,-.6],[.6,-.6],[.6,.6],[-.6,.6]].entries()){
      corner[k*2]=basis.sx(dx,dy);corner[k*2+1]=basis.sy(dx,dy)
    }
    order=Array.from({length:count},(_,n)=>n).sort((a,b)=>py[a]-py[b]||px[a]-px[b])
  }
  // Paint one rectangle, in field pixels of the turned view. Nothing shows in
  // land nobody has explored, and the fog comes on top of the rest.
  function paint(c,basis,l,t,r,b,mask,scale){
    if(basis.angle!==angle)arrange(basis)
    let low=0,high=count
    while(low<high){const mid=low+high>>1;if(py[order[mid]]<t-44)low=mid+1;else high=mid}
    const level=scale>1?0:scale>.5?1:scale>.25?2:scale>.125?3:4,shrink=1<<level
    // Dark ground first, wherever no picture covers it by itself.
    for(const [kind,ink] of floors){
      let any=false
      for(let k=low;k<count;k++){
        const n=order[k],x=px[n],y=py[n]
        if(y>b+40)break
        if(ground[n]!==kind||x<l-66||x>r+66||mask&&!mask[tiles[n]])continue
        if(!ink){apron(c,x,y);continue}
        if(!any){c.beginPath();any=true}
        plate(c,x,y)
      }
      if(any){c.fillStyle=ink;c.fill()}
    }
    for(let k=low;k<count;k++){
      const n=order[k],y=py[n]
      if(y>b+150)break
      if(!art[n]||mask&&!mask[tiles[n]])continue
      const {set,frame,rock}=art[n],q=size[n],w=set.w*q,x=px[n]-w/2,top=y-set.h*q
      if(top>b||x>r||x+w<l||y+set.below*q<t)continue
      const from=rock?sheet?.(level):thicket.sheet(level)
      if(from)c.drawImage(from,frame[0]/shrink,frame[1]/shrink,frame[2]/shrink,frame[3]/shrink,x,top,w,(set.h+set.below)*q)
      else if(rock)boulder(c,px[n],y,set.h,tiles[n])
    }
  }
  // The ground under one tile, a little wider than the tile itself.
  function plate(c,x,y,k=1){
    c.moveTo(x+corner[0]*k,y+corner[1]*k)
    for(let j=2;j<8;j+=2)c.lineTo(x+corner[j]*k,y+corner[j+1]*k)
    c.closePath()
  }
  // The footprint of the rocks alone, for very small pictures.
  function outline(c,basis,mask){
    if(basis.angle!==angle)arrange(basis)
    c.beginPath()
    for(let n=0;n<count;n++)if(kind[tiles[n]]===1&&(!mask||mask[tiles[n]]))plate(c,px[n],py[n],1.5)
    c.fillStyle='#332c22b8';c.fill()
  }
  return {paint,outline}
}
// The minimap has about one pixel per tile. Pale rock with a dark foot and deep
// green woods show the shape of the land at a glance.
const chart={cliff:[[226,216,197],[56,48,42]],forest:[[34,72,44],[20,46,30]]}
export function chartColor(g,i){
  const tile=g.tiles[i],shades=chart[tile]
  if(!shades)return
  const x=i%N,y=(i-x)/N,below=(dx,dy)=>x+dx<N&&y+dy<N&&g.tiles[i+dx+dy*N]===tile
  return shades[+!(below(1,1)&&below(1,0)&&below(0,1))]
}

// Undergrowth and shade where the forest meets the grass.
let shade
function apron(c,x,y){
  if(typeof document==='undefined')return
  if(!shade){
    shade=document.createElement('canvas')
    shade.width=128;shade.height=68
    const a=shade.getContext('2d')
    a.save();a.translate(64,34);a.scale(1,.53)
    const g=a.createRadialGradient(0,0,14,0,0,64)
    g.addColorStop(0,'rgba(26,34,16,.86)');g.addColorStop(.55,'rgba(26,34,16,.56)');g.addColorStop(1,'rgba(26,34,16,0)')
    a.fillStyle=g;a.fillRect(-64,-64,128,128)
    a.restore()
    for(let i=0;i<60;i++){
      const d=roll(i,9)*50+8,t=roll(i,10)*6.283
      a.fillStyle=['#6b7a2f55','#1d2a1266','#8a7a3a44'][i%3]
      a.fillRect(64+Math.cos(t)*d,36+Math.sin(t)*d*.5,1+roll(i,11)*2.2,1+roll(i,12)*1.1)
    }
  }
  c.drawImage(shade,x-50,y-25,104,57)
}
// A plain stand-in while the painted rocks are missing.
function boulder(c,x,y,h,i){
  const w=36+roll(i,8)*8,top=-h*.92
  const shape=(ink,...p)=>{c.fillStyle=ink;c.beginPath();c.moveTo(x+p[0],y+p[1]);for(let k=2;k<p.length;k+=2)c.lineTo(x+p[k],y+p[k+1]);c.closePath();c.fill()}
  shape('#5c5348',-w,2,-w*.7,top*.62,-w*.2,top,w*.45,top*.92,w*.86,top*.5,w,4,w*.3,17,-w*.5,15)
  shape('#978a76',-w,2,-w*.7,top*.62,-w*.2,top,w*.06,top*.55,-w*.06,16,-w*.5,15)
  shape('#8b8f4c',-w*.7,top*.62,-w*.2,top,w*.45,top*.92,w*.06,top*.55)
}
