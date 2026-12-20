import { movementGrid } from './defenses.js'

const size=80
const cell=point=>Math.floor(point.y)*size+Math.floor(point.x)

// Every paid foundation blocks movement immediately. Label connected land
// after placing the whole line, including any gates the villagers can use.
// The preview treats unseen obstacles as open to avoid revealing the fog.
export function wallJobs(g,pid,workers,points,preview=false){
  const grid=movementGrid(g,g.players[pid].team)
  const land=new Uint16Array(grid)
  if(preview){
    const mask=g.masks[pid]
    for(let i=0;i<land.length;i++)if(mask[i]!==2)land[i]=0
  }
  for(const point of points)land[cell(point)]=1
  const queue=new Uint16Array(land.length)
  let region=1,end
  function visit(i){
    if(land[i]!==0)return
    land[i]=region
    queue[end++]=i
  }
  for(const worker of workers){
    if(land[cell(worker)]!==0)continue
    region++
    end=0
    visit(cell(worker))
    for(let n=0;n<end;n++){
      const i=queue[n]
      if(i%size)visit(i-1)
      if(i%size<size-1)visit(i+1)
      visit(i-size)
      visit(i+size)
    }
  }

  // Corner approaches count for construction, just as in workOn(). A
  // crossing through a blocked corner still isn't possible in the flood.
  const jobs=new Map()
  for(const [index,point] of points.entries()){
    const i=cell(point),x=i%size
    const approaches=new Set()
    for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++){
      if(x+dx<0||x+dx>=size)continue
      const area=land[i+dx+dy*size]
      if(area>1)approaches.add(area)
    }
    if(!approaches.size)return {reason:'Select villagers who can reach every wall section'}
    if(preview)continue
    for(const worker of workers){
      if(!approaches.has(land[cell(worker)]))continue
      if(!jobs.has(worker))jobs.set(worker,[])
      jobs.get(worker).push(index)
    }
  }
  return {jobs}
}

export function wallAccess(g,pid,workers,points){
  return wallJobs(g,pid,workers,points,true).reason
}
