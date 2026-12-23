// Where villagers and buildings should go. The coach and Auto-help share these
// choices. Everything here reads what one player can see, changes nothing, and
// describes ordinary orders, so the match only ever receives commands that its
// owner could have given by hand.
import {TYPES,POP_LIMIT,buildSite,cost,statsFor} from './sim.js'
import {movementGrid,plannedGrid} from './defenses.js'
import {yields} from './harvest.js'
import {GATHER_RADIUS} from './economy.js'
import {isLandmark,landmarkInfo,landmarkType} from './landmarks.js'
import {armyRole} from './army-groups.js'

const N=80
export const cell=e=>Math.floor(e.x)+N*Math.floor(e.y)
export const apart=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)

// Five on food for every three on gold, in the order villagers arrive.
const opening=['food','gold','food','food','gold','food','gold','food']
export function split(count){
  const out={food:0,gold:0}
  for(let i=0;i<count;i++)out[opening[i%opening.length]]++
  return out
}
// Within one villager of what a Standard computer player settles on per age.
export const villagerGoal=age=>8+4*age

// One pass over the match keeps every later question cheap. Rivals only count
// while this player's own fog shows them. Resources need to be explored.
export function survey(g,p){
  const fog=g.masks[p.id]
  const s={g,p,fog,keep:null,home:null,workers:[],soldiers:[],monks:[],scouts:[],buildings:[],
    foes:[],foeSites:[],nodes:[],relics:[],farms:[],builders:new Set(),load:new Map(),
    gathering:{food:0,gold:0},avoid:[],steps:null}
  for(const e of g.entities){
    if(e.hp<=0||e.sheltered)continue
    if(e.p<0){
      if(!fog[cell(e)])continue
      if(e.type==='relic')s.relics.push(e)
      else if(e.amount>0&&(e.type==='gold'||yields(e.type)==='food'))s.nodes.push(e)
    }else if(e.p!==p.id){
      if(e.plan||g.players[e.p].team===p.team||fog[cell(e)]!==2)continue
      if(TYPES[e.type].kind==='building')s.foeSites.push(e)
      else s.foes.push(e)
    }else if(TYPES[e.type].kind==='building'){
      s.buildings.push(e)
      if(e.type==='keep')s.keep=e
      else if(e.type==='farm')s.farms.push(e)
    }else if(e.type==='worker'){
      s.workers.push(e)
      for(const job of [e.order,...e.pending||[]]){
        if(job?.target==null)continue
        if(job.kind==='gather')s.load.set(job.target,(s.load.get(job.target)||0)+1)
        else if(job.kind!=='shelter')s.builders.add(job.target)
      }
      if(e.order?.kind==='gather')s.gathering[e.order.resource]++
    }else if(e.type==='monk')s.monks.push(e)
    else if(e.type==='scout')s.scouts.push(e)
    else if(armyRole(e))s.soldiers.push(e)
  }
  s.home=s.keep||s.buildings.find(b=>isLandmark(b.type)&&b.progress===1)||g.starts[p.id]
  return s
}

// Steps on foot from town, or -1 across water and closed walls. Uses the same
// passability as the units, so nobody is sent to a vein they cannot reach.
const queue=new Uint16Array(N*N)
export function reach(g,team,from){
  const out=new Int16Array(N*N).fill(-1),blocked=movementGrid(g,g.fences?team:0)
  const x=Math.floor(from.x),y=Math.floor(from.y)
  let end=0
  const push=(i,d)=>{if(!blocked[i]&&out[i]<0){out[i]=d;queue[end++]=i}}
  for(let r=0;r<6&&!end;r++)
    for(let b=Math.max(0,y-r);b<=Math.min(N-1,y+r);b++)
      for(let a=Math.max(0,x-r);a<=Math.min(N-1,x+r);a++)push(b*N+a,0)
  for(let at=0;at<end;at++){
    const i=queue[at],d=out[i]+1
    if(i%N)push(i-1,d)
    if(i%N<N-1)push(i+1,d)
    if(i>=N)push(i-N,d)
    if(i<N*N-N)push(i+N,d)
  }
  return out
}
export const roads=s=>s.steps??=reach(s.g,s.p.team,s.home)

// Scouts, villagers, monks and traders pass by. Soldiers and siege do not.
export const armed=e=>!!armyRole(e)
export function unsafe(s,point,margin=9){
  return s.foes.some(e=>armed(e)&&apart(e,point)<margin)||
    s.foeSites.some(b=>b.progress===1&&TYPES[b.type].range&&apart(b,point)<statsFor(b).range+3)||
    s.avoid.some(a=>apart(a,point)<a.r)
}

// The price on the age dial, once most of it is in the bank. Neither the coach
// nor Auto-help spends the last stretch of savings on anything else.
export function agePrice(s){
  const {g,p}=s,next=p.age+1
  if(next>3)return null
  const job=next===2?'age':'age3'
  const under=s.buildings.some(b=>b.progress<1&&landmarkInfo(p.faction,b.type)?.age===next||
    b.queue?.some(q=>q.type===job))
  return under?null:cost(p,g.landmarks?landmarkType(next):job)
}
export function funded(p,price){
  const short=Math.max(0,price.food-p.food)+Math.max(0,price.gold-p.gold)
  return 1-short/(price.food+price.gold)
}
export function savings(s){
  const price=agePrice(s)
  return price&&funded(s.p,price)>=.85?price:null
}
export function canSpend(s,price,times=1){
  const kept=savings(s)
  return ['food','gold'].every(r=>!price[r]||s.p[r]-(kept?.[r]||0)>=price[r]*times)
}

// A plan sees nothing around it. Out of sight, nobody can tell what became of
// its last builder, so only the player sends another one there.
export const watched=(s,b)=>!b.plan||s.fog[cell(b)]===2

// An idle villager with nothing queued. Stunned ones keep their old job.
export const isIdle=w=>!w.order&&!w.pending?.length&&!w.stun

// The coach's split first, then the bank. Troops cost far more food than gold,
// so a pile of either one pulls the next villager to the other.
function wanted(s,counts){
  const {p}=s,need=split(counts.food+counts.gold+1),price=agePrice(s)
  const heavy=Math.max(-3,Math.min(3,(p.gold-p.food/1.6)/120))
  const score={food:need.food-counts.food+Math.max(0,heavy),gold:need.gold-counts.gold+Math.max(0,-heavy)}
  if(price&&funded(p,price)>=.6){
    if(p.food>=price.food&&p.gold<price.gold)score.gold+=1.2
    if(p.gold>=price.gold&&p.food<price.food)score.food+=1.2
  }
  return score.gold>score.food?'gold':'food'
}

// Nearby, explored, safe and reachable, with room for one more pair of hands.
export function harvestFor(s,worker,resource,limit=32){
  const steps=roads(s)
  let best=null,rank=Infinity
  function consider(node,bonus){
    const far=steps[cell(node)]
    if(far<0||far>limit||unsafe(s,node))return
    // A short line across a river can hide a long walk around it.
    const score=apart(worker,node)+Math.max(0,far-1.5*apart(s.home,node))+
      1.5*Math.max(0,far-15)+.7*(s.load.get(node.id)||0)-bonus
    if(score<rank){best=node;rank=score}
  }
  for(const node of s.nodes){
    if(yields(node.type)!==resource)continue
    const station=resource==='food'?'mill':'mine'
    const near=s.buildings.some(b=>b.type===station&&b.progress===1&&apart(b,node)<=GATHER_RADIUS)
    consider(node,(node.type==='deer'?2:0)+(near?2.5:0))
  }
  if(resource==='food')for(const plot of s.farms)
    if(plot.progress===1&&!s.load.get(plot.id)&&!s.builders.has(plot.id))consider(plot,3)
  return best
}

// Share several villagers out at once. One order per resource node, and one
// farmer per field.
export function putToWork(s,villagers){
  const counts={...s.gathering},sent={food:0,gold:0},groups=new Map()
  for(const w of villagers){
    const first=wanted(s,counts)
    const node=harvestFor(s,w,first)||harvestFor(s,w,first==='food'?'gold':'food')
    if(!node)continue
    const resource=yields(node.type)
    counts[resource]++;sent[resource]++
    s.load.set(node.id,(s.load.get(node.id)||0)+1)
    if(!groups.has(node.id))groups.set(node.id,[])
    groups.get(node.id).push(w.id)
  }
  return {sent,orders:[...groups].map(([target,ids])=>({kind:'target',ids,target}))}
}

// Two separate openings beside a foundation mean it would plug the passage
// between them. Keep looking instead of walling villagers in.
function plugs(blocked,x,y,r){
  const ring=[],k=r+1
  for(let i=-k;i<k;i++)ring.push([i,-k])
  for(let i=-k;i<k;i++)ring.push([k,i])
  for(let i=k;i>-k;i--)ring.push([i,k])
  for(let i=k;i>-k;i--)ring.push([-k,i])
  const shut=ring.map(([dx,dy])=>{
    const a=x+dx,b=y+dy
    return a<0||b<0||a>=N||b>=N||!!blocked[b*N+a]
  })
  let openings=0,walls=0
  shut.forEach((v,i)=>{
    if(v)walls++
    else if(shut.at(i-1))openings++
  })
  return {tight:openings>1,walls}
}

// Houses go behind the Town Center and military buildings in front of it, on
// clear ground a few steps out and off the resources people work at.
const spacing={house:5.5,mill:6,farm:5,tower:8}
export function homeSite(s,type,avoid){
  const {g,p,home,fog}=s,steps=roads(s),r=Math.floor(TYPES[type].radius)
  // Count what is already planned as built, or two plans could close a passage.
  const taken=plannedGrid(g,p.team)
  const hx=Math.floor(home.x),hy=Math.floor(home.y),toward=Math.hypot(40-home.x,40-home.y)||1
  const ideal=spacing[type]||7,front=type==='house'||type==='farm'?1.4:-1.1
  const around=s.nodes.filter(n=>apart(n,home)<15),spots=[]
  for(let y=Math.max(r,hy-11);y<=Math.min(N-1-r,hy+11);y++)for(let x=Math.max(r,hx-11);x<=Math.min(N-1-r,hx+11);x++){
    const i=y*N+x
    if(taken[i]||fog[i]!==2||steps[i]<0||avoid?.has(i))continue
    const at={x:x+.5,y:y+.5},d=apart(at,home)
    if(d<2.6+r||d>11)continue
    const {tight,walls}=plugs(taken,x,y,r)
    if(tight)continue
    let score=Math.abs(d-ideal)+.35*walls+
      front*((at.x-home.x)*(40-home.x)+(at.y-home.y)*(40-home.y))/(d*toward)
    for(const node of around){
      const gap=apart(node,at)-r
      if(gap<3)score+=2*(3-gap)
    }
    spots.push({...at,score})
  }
  spots.sort((a,b)=>a.score-b.score||a.y-b.y||a.x-b.x)
  let tries=0
  for(const spot of spots){
    if(tries++>60)return null
    if(unsafe(s,spot,8))continue
    const site=buildSite(g,p.id,type,spot.x,spot.y)
    if(site)return {x:site.x,y:site.y}
  }
  return null
}

// Prefer an idle villager nearby, then somebody from the larger group. Leave
// builders, farmers, queued routes and anybody under fire where they are.
export function hire(s,site,count=1,{busy,from}={}){
  const need=split(s.gathering.food+s.gathering.gold),steps=roads(s)
  const rank=w=>apart(w,site)+(!w.order?-6:0)+(w.order?.source==='farm'?9:0)+
    (w.order&&s.gathering[w.order.resource]>need[w.order.resource]?-2:0)
  return s.workers.filter(w=>!busy?.has(w.id)&&(!from||from(w))&&!w.pending?.length&&!w.stun&&
      (!w.order||w.order.kind==='gather')&&steps[cell(w)]>=0&&!(s.g.tick-w.hurt<50))
    .map(w=>({w,score:rank(w)})).sort((a,b)=>a.score-b.score||a.w.id-b.w.id)
    .slice(0,count).map(({w})=>w)
}

// Queue the trip back to the same resource, so finishing a building never
// leaves its crew standing around.
function backToWork(s,crew,site){
  const groups=new Map()
  for(const w of crew){
    const old=w.order?.kind==='gather'&&s.g.ids[w.order.target]
    const node=old||harvestFor(s,site||w,wanted(s,s.gathering))
    if(!node)continue
    if(!old)s.load.set(node.id,(s.load.get(node.id)||0)+1)
    if(!groups.has(node.id))groups.set(node.id,[])
    groups.get(node.id).push(w.id)
  }
  return [...groups].map(([target,ids])=>({kind:'target',ids,target,append:true}))
}

export function buildPlan(s,type,{hands=1,avoid,busy}={}){
  const site=homeSite(s,type,avoid)
  const crew=site?hire(s,site,hands,{busy}):[]
  if(!crew.length)return null
  return {site,crew,orders:[{kind:'build',ids:crew.map(w=>w.id),type,x:site.x,y:site.y},...backToWork(s,crew,site)]}
}

// Wild food within a short walk of town that nobody is fighting over.
export const larder=s=>s.nodes.reduce((sum,n)=>{
  const far=roads(s)[cell(n)]
  return sum+(yields(n.type)==='food'&&far>=0&&far<16&&!unsafe(s,n)?n.amount:0)
},0)
// Fields share edges and gather around a mill when there is one. Whoever
// plants one stays to work it.
export function farmPlan(s,count,{busy,from}={}){
  const {g,p}=s,mill=s.buildings.find(b=>b.type==='mill'&&b.progress===1&&apart(b,s.home)<13)
  const first=mill&&buildSite(g,p.id,'farm',mill.x,mill.y)||homeSite(s,'farm')
  if(!first)return null
  const sites=[],open=[first],seen=new Set()
  while(open.length&&sites.length<count){
    const at=open.shift(),key=at.x+','+at.y
    if(seen.has(key))continue
    seen.add(key)
    if(apart(at,s.home)>13)continue
    const site=buildSite(g,p.id,'farm',at.x,at.y)
    if(site&&site.x===at.x&&site.y===at.y&&!unsafe(s,at,8))sites.push(site)
    for(const [dx,dy] of [[2,0],[0,2],[-2,0],[0,-2]])open.push({x:at.x+dx,y:at.y+dy})
  }
  const taken=new Set(busy||[]),orders=[]
  for(const site of sites){
    const [hand]=hire(s,site,1,{busy:taken,from})
    if(!hand)break
    taken.add(hand.id)
    orders.push({kind:'build',ids:[hand.id],type:'farm',x:site.x,y:site.y})
  }
  return orders.length?{site:first,orders}:null
}
export function resumePlan(s,site,{hands=1,busy}={}){
  const crew=hire(s,site,hands,{busy})
  if(!crew.length)return null
  return {site,crew,orders:[{kind:'target',ids:crew.map(w=>w.id),target:site.id},
    ...(site.type==='farm'?[]:backToWork(s,crew,site))]}
}

// Eight more slots per house. Count the ones already going up, and leave a
// little more room when several buildings are training at once.
export const isHousing=(p,b)=>b.type==='house'||b.type==='mill'&&p.faction==='husky'
export function headroom(buildings){
  const busy=buildings.filter(b=>b.progress===1&&b.queue?.some(q=>TYPES[q.type].kind==='unit')).length
  return Math.min(8,Math.max(2,1+2*busy))
}
export function housing(s){
  const {p}=s,going=s.buildings.filter(b=>b.progress<1&&isHousing(p,b)&&(watched(s,b)||s.builders.has(b.id)))
  const room=p.cap-p.pop-p.reserved
  return {room,going,short:p.cap<POP_LIMIT&&room+8*going.length<=headroom(s.buildings)}
}

export function strength(list){
  let hits=0,health=0
  for(const e of list){
    const {damage,delay}=statsFor(e)
    health+=e.hp
    if(delay)hits+=damage/delay
  }
  return Math.sqrt(hits*health)
}
