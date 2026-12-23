import {wallTiles,plot} from './defenses.js'

const width=80,limit=24
const inside=(x,y)=>x>=0&&x<width&&y>=0&&y<width
const cell=(x,y)=>Math.floor(x)+width*Math.floor(y)
const center=i=>({x:i%width+.5,y:Math.floor(i/width)+.5})
const {solid,unknown}=plot
const tooLong='Draw up to 24 wall sections inside the map'
const noRoute='No way through here for a wall. Move one end.'
export const unexplored='Not explored yet. Send a scout.'

// Use the same collision cells enemies face, including water, dense forest,
// allied gates and existing foundations. A farm or decorative tree is walkable.
// Never use another team's gate as part of our barrier: it opens for them.
export const wallJoin=(plots,x,y)=>inside(x,y)&&plots[cell(x,y)]===solid

// The client and simulation share this planner. Only endpoints travel over
// the network. Tie breaks depend on tile indices, never timing or game RNG.
// "plots" is what the owner knows about the map, so a preview never hints at
// anything the fog still hides.
export function planWall(from,to,plots){
  const fail=reason=>({points:[],joins:[],reason})
  if(![from.x,from.y,to.x,to.y].every(Number.isFinite))return fail(tooLong)
  const line=wallTiles(from.x,from.y,to.x,to.y,width)
  if(!line.length)return fail(tooLong)
  const kind=i=>plots[i]
  let raw=line.map(p=>cell(p.x,p.y))
  // A wall goes as far as the land has been explored.
  const edge=raw.findIndex(i=>kind(i)===unknown)
  if(edge===0)return fail(unexplored)
  if(edge>0)raw=raw.slice(0,edge)
  const detour=raw.some(i=>kind(i)>solid)
  const path=detour?around(raw[0],raw.at(-1),kind):raw
  if(!path)return fail(noRoute)
  const points=[],joins=[]
  for(const i of path)(kind(i)===solid?joins:points).push(center(i))
  if(points.length>limit)return fail(tooLong)
  return {points,joins,end:center(path.at(-1)),detour,...(edge>0?{edge:true}:{}),
    reason:points.length?undefined:'This stretch is already blocked'}
}

// Bounded A* with eight neighbors. Diagonal joins are solid because movement
// requires both adjacent cells clear. Prefer the drawn line on equal-cost
// routes. Leave bridges, sacred ground and resources untouched.
function around(a,b,kind){
  if(a===b)return
  const avoid=i=>kind(i)>solid
  const ax=a%width,ay=Math.floor(a/width),bx=b%width,by=Math.floor(b/width)
  const dx=bx-ax,dy=by-ay,span=Math.max(Math.abs(dx),Math.abs(dy))
  const deviation=(x,y)=>Math.abs((x-ax)*dy-(y-ay)*dx)
  // When the cursor lands on a walkable blocker, snap outwards or sideways.
  // Never silently shorten the requested span and expose the end of the wall.
  function endpoint(x,y,sign){
    if(!avoid(cell(x,y)))return cell(x,y)
    let best,score=Infinity
    for(let u=-3;u<=3;u++)for(let v=-3;v<=3;v++){
      if((dx*u+dy*v)*sign<0||!inside(x+u,y+v))continue
      const cost=(u*u+v*v)*span*2+Math.abs(u*dy-v*dx)
      if(cost>=score||avoid(cell(x+u,y+v)))continue
      best=cell(x+u,y+v);score=cost
    }
    return best
  }
  const start=endpoint(ax,ay,-1),goal=endpoint(bx,by,1)
  if(start===undefined||goal===undefined||start===goal)return
  const goalX=goal%width,goalY=Math.floor(goal/width)
  const costs=new Int32Array(width*width).fill(2147483647)
  const prev=new Int16Array(width*width)
  const open=[{i:start,estimate:0,spent:0}]
  costs[start]=0
  while(open.length){
    let pick=0
    for(let j=1;j<open.length;j++){
      const p=open[j],q=open[pick]
      if(p.estimate<q.estimate||p.estimate===q.estimate&&p.i<q.i)pick=j
    }
    const {i,spent}=open[pick]
    open[pick]=open[open.length-1];open.pop()
    if(costs[i]!==spent)continue
    if(i===goal){
      const result=[i]
      while(result.at(-1)!==start)result.push(prev[result.at(-1)])
      return result.reverse()
    }
    for(let u=-1;u<=1;u++)for(let v=-1;v<=1;v++){
      const x=i%width+u,y=Math.floor(i/width)+v
      if(!inside(x,y)||x<Math.min(ax,bx)-5||x>Math.max(ax,bx)+5||
        y<Math.min(ay,by)-5||y>Math.max(ay,by)+5)continue
      const next=cell(x,y),offset=deviation(x,y)
      if(offset>6*span||spent+90>=costs[next]||avoid(next))continue
      const travel=spent+(kind(next)===solid?90:100)+Math.floor(9*offset/span)
      if(travel>=costs[next])continue
      costs[next]=travel
      prev[next]=i
      const remaining=Math.max(Math.abs(goalX-x),Math.abs(goalY-y))
      open.push({i:next,spent:travel,estimate:travel+90*remaining})
    }
  }
}
