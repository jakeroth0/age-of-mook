import { movementGrid, plannedGrid, stepsFrom, plot, solidGround } from './defenses.js'

const size=80
const cell=point=>Math.floor(point.y)*size+Math.floor(point.x)

// Label connected land, one number per region. 0 is open and 1 is closed. The
// preview passes the plots its player knows and treats unseen obstacles as
// open, to avoid revealing the fog. Without a plot map at hand, terrain is all
// that is certain there.
const known=true
function regions(g,pid,plots){
  const land=new Uint16Array(plannedGrid(g,g.players[pid].team))
  if(plots){
    const mask=g.masks[pid]
    for(let i=0;i<land.length;i++){
      if(!land[i]||mask[i]===2)continue
      if(plots===known?!mask[i]||!solidGround(g.tiles[i]):plots[i]!==plot.solid)land[i]=0
    }
  }
  const queue=new Uint16Array(land.length)
  let region=1,end
  function visit(i){
    if(land[i]!==0)return
    land[i]=region
    queue[end++]=i
  }
  function flood(from){
    if(land[from]!==0)return
    region++
    end=0
    visit(from)
    for(let n=0;n<end;n++){
      const i=queue[n]
      if(i%size)visit(i-1)
      if(i%size<size-1)visit(i+1)
      visit(i-size)
      visit(i+size)
    }
  }
  return {land,flood}
}

// Villagers stay on one side of a wall while it goes up, so every section has
// to be in reach of somebody with the whole line in place, including anything
// else the team has planned and any gates the villagers can use.
export function wallJobs(g,pid,workers,points,plots){
  const {land,flood}=regions(g,pid,plots)
  for(const point of points)land[cell(point)]=1
  for(const worker of workers)flood(cell(worker))

  // Corner approaches count for construction, just as in workOn(). A
  // crossing through a blocked corner still isn't possible in the flood.
  const sides=points.map(point=>{
    const i=cell(point),x=i%size,open=[]
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      const j=i+dx+dy*size
      if(x+dx>=0&&x+dx<size&&j>=0&&j<land.length&&land[j]!==1)open.push(j)
    }
    return open
  })
  // The open ground right around the Town Center. It can touch both sides of
  // a wall that ends against it.
  let homes
  const home=g.entities.find(e=>e.p===pid&&e.type==='keep'&&e.hp>0)||g.starts[pid]
  function aroundHome(){
    const x=Math.floor(home.x),y=Math.floor(home.y),found=new Set()
    for(let r=0;r<6&&!found.size;r++)for(let b=y-r;b<=y+r;b++)for(let a=x-r;a<=x+r;a++){
      if(a<0||b<0||a>=size||b>=size||land[b*size+a]===1)continue
      flood(b*size+a)
      found.add(land[b*size+a])
    }
    return found
  }
  // A villager on the line itself steps off before starting. Prefer the side
  // that leads home, then the one with more of the work, then the closer one
  // to town. A short line has the same ground on both sides.
  const moves=new Map(),areas=new Map()
  function side(worker){
    const from=cell(worker)
    if(land[from]!==1)return land[from]
    const steps=stepsFrom(movementGrid(g,g.fences?g.players[pid].team:0),[from])
    const near=[...steps.keys()].filter(i=>land[i]!==1)
    if(!near.length)return 0
    for(const i of near)flood(i)
    homes??=aroundHome()
    const jobs=i=>sides.filter(open=>open.some(j=>land[j]===land[i])).length
    const gap=i=>(i%size+.5-home.x)**2+(Math.floor(i/size)+.5-home.y)**2
    const [best]=near.sort((a,b)=>homes.has(land[b])-homes.has(land[a])||jobs(b)-jobs(a)||steps.get(a)-steps.get(b)||gap(a)-gap(b)||a-b)
    moves.set(worker,{x:best%size+.5,y:Math.floor(best/size)+.5})
    return land[best]
  }
  for(const worker of workers)areas.set(worker,side(worker))
  const jobs=new Map()
  for(const [index,open] of sides.entries()){
    const crew=workers.filter(worker=>open.some(j=>land[j]>1&&land[j]===areas.get(worker)))
    if(!crew.length)return {reason:'Select villagers who can reach every wall section'}
    for(const worker of crew){
      if(!jobs.has(worker))jobs.set(worker,[])
      jobs.get(worker).push(index)
    }
  }
  return {jobs,moves}
}

export function wallAccess(g,pid,workers,points,plots=known){
  return wallJobs(g,pid,workers,points,plots).reason
}
// One building only needs one villager who can walk up to it. Nothing here
// tells a player about an obstacle they have not seen.
export function siteAccess(g,pid,workers,site,radius,plots=known){
  const {land,flood}=regions(g,pid,plots),reach=Math.floor(radius)+1
  const x=Math.floor(site.x),y=Math.floor(site.y),ring=[]
  for(let b=y-reach;b<=y+reach;b++)for(let a=x-reach;a<=x+reach;a++){
    if(a<0||b<0||a>=size||b>=size)continue
    if(Math.max(Math.abs(a-x),Math.abs(b-y))===reach&&land[b*size+a]===0)ring.push(b*size+a)
  }
  for(const worker of workers){
    const near=Math.max(Math.abs(Math.floor(worker.x)-x),Math.abs(Math.floor(worker.y)-y))<=reach
    if(near)return
    // Somebody on another planned site walks off it like anyone else.
    land[cell(worker)]=0
    flood(cell(worker))
    if(ring.some(i=>land[i]>1))return
  }
  return 'Your villagers cannot get there'
}
