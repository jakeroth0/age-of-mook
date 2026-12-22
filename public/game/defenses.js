import { farmer } from './harvest.js'

const N=80
const tile=a=>Math.floor(a.x)+N*Math.floor(a.y)
const inside=n=>Number.isFinite(n)&&n>=0&&n<N
const d2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
export const capacity=7
export const defenses={
  palisade:{name:'Palisade',kind:'building',food:8,time:20,radius:.48,hp:210,sight:2,trains:[],age:1},
  gate:{name:'Palisade Gate',kind:'building',food:25,time:35,radius:.48,hp:240,sight:4,trains:[],age:1},
  wall:{name:'Stone Wall',kind:'building',gold:12,time:30,radius:.48,hp:600,sight:2,trains:[],age:2},
  stonegate:{name:'Stone Gate',kind:'building',gold:32,time:50,radius:.48,hp:660,sight:4,trains:[],age:2},
  castle:{name:'Castle',kind:'building',gold:200,food:120,time:220,radius:1.5,hp:1650,sight:12,range:9,damage:26,delay:12,trains:[],age:3}
}
export const isGate=t=>t==='gate'||t==='stonegate'
export const isFence=t=>t==='palisade'||t==='wall'||isGate(t)
// Land that nobody can cross or build on. A wall can end against it.
const steep=new Set(['water','cliff','forest'])
export const solidGround=terrain=>steep.has(terrain)
// What a player knows about one tile, for the building in hand. It is open, a
// barrier that a wall can join, taken by something else, or unexplored.
export const plot=Object.freeze({free:0,solid:1,taken:2,unknown:3})

// One segment per tile of the long axis. Even diagonal walls close the gap
// because pathfinding requires both corner-adjacent cells to be walkable.
export function wallTiles(x,y,x2,y2,span=24){
  if(![x,y,x2,y2].every(inside))return []
  const [a,b,c,d]=[x,y,x2,y2].map(Math.floor)
  const n=Math.max(Math.abs(c-a),Math.abs(d-b))
  if(n>=span)return []
  const points=[]
  for(let i=0;i<=n;i++){
    const step=i/(n||1)
    points.push({x:Math.round(a+(c-a)*step)+.5,y:Math.round(b+(d-b)*step)+.5})
  }
  return points
}

// A Shift chain already paid for its previous corner. Share the next
// segment's start between the preview and command, including diagonals.
export function nextWallStart(anchor,end){
  const line=wallTiles(anchor.x,anchor.y,end.x,end.y)
  if(!line.length)return anchor // Preserve the normal out-of-range warning.
  return line[1]||null
}

// Why a villager stands beside a plan without starting on it, if one does.
export const heldUp=(g,b)=>{
  const wait=b.plan?.wait
  return wait&&g.tick-wait.last<3?wait.foe?'Enemy in the way':'No room to step aside':''
}

// The wall or gate on a tile, including one this player has only planned.
// Nobody else is told about a plan.
export function fenceAt(g,pid,i){
  return g.ids[g.fences?.[i]]||
    g.entities.find(e=>e.plan&&e.p===pid&&e.hp>0&&isFence(e.type)&&tile(e)===i)
}

export function gateUpgrade(g,pid,type,x,y){
  if(!isGate(type)||!inside(x)||!inside(y))return
  const wall=fenceAt(g,pid,tile({x,y}))
  if(wall?.type===(type==='gate'?'palisade':'wall')&&wall.p===pid&&wall.hp>0)return wall
}

// Construction and Shift queues refer to the foundation by ID. Converting
// it to a gate doesn't require a second trip or a second queue slot.
export function buildingSegment(worker,id){
  return worker.order?.kind==='build'&&worker.order.target===id||
    worker.pending?.some(job=>(job.kind==='target'||job.kind==='build')&&job.target===id)
}

// The two teams on opposite sides of a gate must never share a movement field.
// All grids here are derived from the authoritative state. Replays rebuild them.
const passageCache=new WeakMap()
export const forgetPassage=g=>passageCache.delete(g)
export function refreshPassage(g,b,placed){
  forgetPassage(g)
  if(!isFence(b.type))return
  const index=tile(b)
  if(placed)(g.fences??={})[index]=b.id
  else delete g.fences[index]
}

// Keep static collision in g.blocked (used by construction and spawn checks).
// Opening a gate grants movement permission only. The optional siege field
// ignores hostile walls to guide an army to a breach if there is no safe path.
export function movementGrid(g,team,breach=false){
  if(!team||!g.fences)return g.blocked
  let grids=passageCache.get(g)
  if(!grids)passageCache.set(g,grids=new Map())
  const key=breach?-team:team
  if(grids.has(key))return grids.get(key)
  let grid=g.blocked
  for(const [cell,id] of Object.entries(g.fences)){
    const e=g.ids[id]
    if(!e)continue
    const friendly=g.players[e.p].team===team
    if(friendly?isGate(e.type)&&e.progress===1:breach){
      if(grid===g.blocked)grid=g.blocked.slice()
      grid[cell]=0
    }
  }
  grids.set(key,grid)
  return grid
}

// The same ground once everything a team has planned stands on it. Plans are
// open to walk through, so only builders of a wall go by this. They stay on
// their own side of a line that is still going up.
export function plannedGrid(g,team){
  const open=movementGrid(g,g.fences?team:0)
  let grids=passageCache.get(g)
  if(!grids)passageCache.set(g,grids=new Map())
  const key='plans'+team
  if(grids.has(key))return grids.get(key)
  let grid=open
  for(const e of g.entities){
    if(!e.plan||e.hp<=0||g.players[e.p].team!==team)continue
    const r=e.plan.size
    for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++){
      if(grid===open)grid=open.slice()
      grid[tile(e)+x+N*y]=1
    }
  }
  grids.set(key,grid)
  return grid
}

// Tiles within a few steps on foot, closest first. Nothing leads through a
// wall, a building or the corner between two of them.
export function stepsFrom(grid,starts,limit=5){
  const found=new Map(starts.map(i=>[i,0])),queue=[...starts]
  for(let k=0;k<queue.length;k++){
    const i=queue[k],steps=found.get(i)+1,x=i%N
    if(steps>limit)break
    for(const j of [x?i-1:-1,x<N-1?i+1:-1,i-N,i+N]){
      if(j<0||j>=N*N||grid[j]||found.has(j))continue
      found.set(j,steps)
      queue.push(j)
    }
  }
  for(const i of starts)found.delete(i)
  return found
}

// A physics or power displacement can be more than one tile long. Check each
// intermediate tile as well as both flanks of a diagonal crossing.
export function clearStep(grid,from,x,y){
  const count=Math.ceil(Math.max(Math.abs(x-from.x),Math.abs(y-from.y))*2)
  let a=Math.floor(from.x),b=Math.floor(from.y)
  for(let i=1;i<=count;i++){
    const c=Math.floor(from.x+(x-from.x)*i/count),d=Math.floor(from.y+(y-from.y)*i/count)
    if(grid[c+d*N]||grid[a+d*N]||grid[c+b*N])return false
    a=c;b=d
  }
  return true
}

export function seekShelter(g,tc,workers,order){
  // Reserve beds on the way in, so excess workers keep their jobs.
  const coming=g.entities.filter(w=>w.order?.kind==='shelter'&&w.order.target===tc.id&&w.hp>0).length
  const seats=capacity-tc.garrison.length-coming
  if(seats<1)return 'Town Center full · 7 villagers'
  const available=workers.filter(w=>w.order?.kind!=='shelter')
    .sort((a,b)=>d2(a,tc)-d2(b,tc)||a.id-b.id)
  for(const w of available.slice(0,seats)){
    // A wall drag pays for all segments up front. Preserve the whole job
    // when a raid interrupts it, including its unstarted sections.
    const resume=w.order?.kind==='gather'||w.order?.kind==='build'?
      {job:w.order,queue:w.pending.slice()}:null
    order(w,{kind:'shelter',target:tc.id,resume})
  }
}
export function enterShelter(g,w,order,walk,contact){
  const tc=g.ids[w.order.target]
  if(!tc||tc.hp<=0||tc.p!==w.p||tc.garrison.length>=capacity)return order(w,null)
  if(!contact(w,tc,.5)){
    if(walk(g,w,tc))order(w,null)
    return
  }
  w.resume=w.order.resume
  order(w,null)
  tc.garrison.push(w.id)
  w.sheltered=tc.id
  g.sheltered[w.id]=w
  // Gone from command lookup immediately. clean() removes from the active
  // iteration after the tick. No death, loot or population change on entry.
  delete g.ids[w.id]
}
export function unload(g,pid,id,order){
  const tc=Number.isInteger(id)&&g.ids[id]
  if(!tc||tc.type!=='keep'||tc.hp<=0||tc.p!==pid)return 'Select your own Town Center'
  const coming=g.entities.filter(w=>w.order?.kind==='shelter'&&w.order.target===id&&w.hp>0)
  if(!tc.garrison.length&&!coming.length)return 'No villagers in shelter'
  const exits=[]
  // Only exit on the immediate perimeter. A surrounded town must never
  // teleport its inhabitants to the other side of an enemy wall.
  for(let y=-2;y<=2;y++)for(let x=-2;x<=2;x++){
    if(Math.max(Math.abs(x),Math.abs(y))!==2||Math.abs(x)+Math.abs(y)===4)continue
    const pt={x:tc.x+x,y:tc.y+y}
    if(inside(pt.x)&&inside(pt.y)&&!movementGrid(g,g.players[pid].team)[tile(pt)])exits.push(pt)
  }
  if(tc.garrison.length&&!exits.length)return 'No open exit beside the Town Center'
  const restore=(w,resume)=>{
    // Orders explicitly queued after taking cover override the older job.
    if(!resume||w.pending.length)return order(w,null)
    const {job,queue}=resume
    w.pending=queue
    if(job.source==='farm'){
      const plot=g.ids[job.target]
      if(!plot||farmer(g,plot))return order(w,null)
    }
    order(w,job)
  }
  for(const w of coming)restore(w,w.order.resume)
  let i=0
  for(const wid of tc.garrison){
    const w=g.sheltered[wid]
    delete g.sheltered[wid]
    delete w.sheltered
    Object.assign(w,exits[i++%exits.length],{age:g.players[pid].age})
    restore(w,w.resume)
    delete w.resume
    g.ids[wid]=w
    g.entities.push(w)
  }
  tc.garrison.length=0
}
export function fallOfTown(g,tc){
  for(const wid of tc.garrison){
    g.sheltered[wid].hp=0
    delete g.sheltered[wid]
    g.players[tc.p].pop--
  }
  tc.garrison.length=0
}

// Take cover during raids, then go back to work. Spare the builders, so a
// player can finish a tower while the exposed gathering crews are safe.
export function protectWorkers(g,p,tc,workers,threat,command){
  if(threat&&d2(threat,tc)<=8**2){
    tc.lastRaid=g.tick
    if(tc.garrison.length>=capacity)return
    const nearby=workers.filter(w=>!w.pending.length&&(!w.order||w.order.kind==='gather')&&d2(w,tc)<=10**2)
    if(nearby.length)command(g,p.id,{kind:'target',ids:nearby.map(w=>w.id),target:tc.id})
  }else if(tc.garrison.length&&g.tick-tc.lastRaid>=35){
    command(g,p.id,{kind:'unload',id:tc.id})
  }
}

// Late bot bases use a short wall with a friendly gate along the approach
// to town. No special placement rules or materials are granted to the AI.
export function guardApproach(g,p,tc,builder,command,canBuild){
  if(p.age<2||p.guarded||p.gold<80||g.difficulty==='easy')return
  const sign=tc.y>40?-1:1
  const ids=[builder.id]
  for(const depth of [8,9,7,10]){
    const y=tc.y+sign*depth
    for(const shift of [0,3,-3]){
      const x=tc.x+shift
      if(![-2,-1,0,1,2].every(dx=>canBuild(g,p.id,'wall',x+dx,y)))continue
      const build=(type,a,b)=>command(g,p.id,{kind:'build',type,ids,x:x+a,y,
        ...(b===undefined?{}:{x2:x+b,y2:y}),append:a!==0})
      if(build('stonegate',0))continue
      build('wall',-1,-2)
      build('wall',1,2)
      p.guarded=true
      return
    }
  }
}
