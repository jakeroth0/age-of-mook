// Read-only map hints. buildSite and statsFor are also used by the game,
// so a preview follows the real foundation, including a snapped resource site.
import {TYPES,statsFor,buildSite,buildRequirement,constructionMargin,canBuild,cost,DISTRICT_RADIUS,districtCount,districtBonus,inDistrict} from './sim.js'
import {currency,food} from './currency.js'
import {isFence,isGate,buildingSegment,wallTiles} from './defenses.js'
import {planWall,wallJoin} from './wall-plan.js'
import {wallAccess} from './wall-builders.js'
import {stationFor,pickFarmer} from './harvest.js'
import {GATHER_RADIUS,gatherPercent} from './economy.js'
import {landmarkInfo} from './landmarks.js'

const inside=(x,y)=>x>=0&&y>=0&&x<80&&y<80
const cell=(x,y)=>Math.floor(x)+80*Math.floor(y)
const tile=v=>Math.floor(v)+.5
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
const station=t=>t==='mill'||t==='mine'
const line=t=>t==='wall'||t==='palisade'
const defense=t=>t==='keep'||t==='tower'||t==='castle'
const label=(p,k)=>k==='gold'?currency(p.faction).ticker:k==='food'?food(p.faction).name:k

// Only explain a rejection using currently visible information. Check the
// whole foundation before looking for a blocker. An enemy's footprint might
// reach a visible cell while its center is still behind the fog.
function siteReason(g,p,type,{x,y,ring},mask) {
  if(ring)return 'No open plot beside this mill'
  const radius=TYPES[type].radius,r=Math.floor(radius)
  for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
    if(!inside(x+dx,y+dy))return 'Move inside the map'
    if(mask[cell(x+dx,y+dy)]!==2)return 'Scout the whole site first'
  }
  for(let dx=-r;dx<=r;dx++)for(let dy=-r;dy<=r;dy++){
    const t=g.tiles[cell(x+dx,y+dy)]
    if(t==='water')return 'Choose dry ground'
    if(t==='bridge')return 'Keep the bridge clear'
  }
  for(const e of g.entities){
    if(e.hp<=0||e.sheltered||mask[cell(e.x,e.y)]!==2)continue
    if(type==='farm'&&TYPES[e.type].kind==='unit')continue
    const margin=constructionMargin(type,e.type)
    if(Math.abs(x-e.x)>=margin||Math.abs(y-e.y)>=margin)continue
    if(isGate(type)&&isFence(e.type)){
      const base=type==='gate'?'palisade':'wall'
      if(g.ids[g.fences?.[cell(x,y)]]?.type===type)return 'A gate is already here'
      return 'Needs your '+TYPES[base].name.toLowerCase()+' or clear ground'
    }
    if(stationFor(e.type)===type&&cell(x,y)===cell(e.x,e.y))return 'No clear site beside this resource'
    return 'Blocked by '+(landmarkInfo(e.faction,e.type)?.name||TYPES[e.type].name)
  }
  return 'Choose open ground'
}

function gathering(g,p,point,mask) {
  const nodes=[]
  let gains=0
  const bonus=point.upgraded?30:15
  const planned=point.progress!==1
  for(const e of g.entities){
    if(e.hp<=0||stationFor(e.type)!==point.type||mask[cell(e.x,e.y)]!==2||
       (e.p>=0&&e.p!==p.id)||distance2(point,e)>GATHER_RADIUS**2)continue
    const existing=gatherPercent(g,p,e)-100
    // An upgrade at another mill supersedes a new one. The completed
    // station still shows its own coverage even when around a stronger one.
    const improved=planned ? bonus>existing : bonus>=existing
    if(improved)gains++
    nodes.push({e,improved})
  }
  return {nodes,gains,covered:nodes.length-gains,bonus,planned,radius:GATHER_RADIUS}
}

function coverage(g,p,point,mask) {
  const {type}=point
  const data={}
  if(defense(type))data.range=statsFor(p,type).range
  if(station(type))data.gather=gathering(g,p,point,mask)
  if(type==='farm')data.mill=gatherPercent(g,p,point)-100
  if(p.faction==='mooch'&&!isFence(type)){
    const home=g.starts[p.id]
    const count=districtCount(g,p.id)
    const qualifies=inDistrict(g,p.id,point)
    const projected=count+(qualifies&&point.progress!==1?1:0)
    data.district={home,count,qualifies,projected,bonus:districtBonus(projected),radius:DISTRICT_RADIUS}
  }
  return data
}

export function selectionInfo(g,pid,e,mask){
  if(!e||e.hp<=0||e.p!==pid||mask[cell(e.x,e.y)]!==2||TYPES[e.type].kind!=='building')return
  const info=coverage(g,g.players[pid],e,mask)
  // Keep the town's outer ring out of unrelated selections.
  if(e.type!=='keep')delete info.district
  if(!info.range&&!info.gather)return
  return {point:e,...info}
}

// Project the local player's unconfirmed purchases onto a read-only view.
// The real simulation still validates each command as it arrives. Pending
// foundations participate in ordinary footprint, farm and landmark checks.
function pendingView(g,p,orders){
  // The renderer inherits game and player data from the live simulation.
  // Spreading those views loses the players, terrain and current resources.
  const paid=Object.create(p),sites=[],jobs=new Map()
  const fences={...g.fences},ids=Object.create(g.ids)
  for(const cmd of orders){
    if(cmd.kind!=='build'&&cmd.kind!=='train')continue
    if(cmd.kind==='train'&&g.ids[cmd.id]?.type==='school')continue
    const count=cmd.kind==='build'?cmd.tiles?.length:1
    if(!count)continue
    for(const [key,value] of Object.entries(cost(p,cmd.type)))paid[key]-=count*value
    if(cmd.kind!=='build')continue
    const first=cmd.tiles[0]
    const base=isGate(cmd.type)&&first.replace?ids[fences[cell(first.x,first.y)]]:null
    for(const {x,y} of cmd.tiles){
      const site={type:cmd.type,p:p.id,x,y,hp:1,progress:0,id:g.next+sites.length,workers:cmd.ids}
      sites.push(site)
      if(isFence(site.type)){
        ids[site.id]=site
        fences[cell(x,y)]=site.id
      }
    }
    for(const id of cmd.ids||[]){
      // A fresh order replaces existing waypoints and starts the first
      // construction immediately. Each additional wall segment is queued.
      const prev=jobs.get(id)??g.ids[id]?.pending?.length??0
      if(base&&(base.workers?.includes(id)||buildingSegment(g.ids[id]||{},base.id)))continue
      jobs.set(id,cmd.append?prev+count:count-1)
    }
  }
  if(!sites.length)return {game:g,paid,jobs,sites}
  const blocked=g.blocked.slice()
  for(const site of sites){
    if(site.type==='farm')continue
    const r=Math.floor(TYPES[site.type].radius)
    for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)blocked[cell(site.x+x,site.y+y)]=1
  }
  const game=Object.assign(Object.create(g),{entities:g.entities.concat(sites),blocked,ids,fences})
  return {game,paid,jobs,sites}
}

// Repeated clicks can otherwise surround an earlier foundation with eight
// more houses and leave the first one permanently unfinished. Flood from
// the edge of the local patch using the same cardinal steps as pathfinding.
// Never inspect obstacles in the fog. Manually placed walls remain exact.
function accessCheck(g,pid,type,raw,mask){
  if(type==='farm')return ()=>true
  const nearby=g.entities.filter(e=>e.p===pid&&e.progress<1&&e.hp>0&&e.type!=='farm'&&
    Math.abs(e.x-raw.x)<=7&&Math.abs(e.y-raw.y)<=7)
  if(!nearby.length)return ()=>true
  const size=21,left=Math.floor(raw.x)-10,top=Math.floor(raw.y)-10
  const base=new Uint8Array(size*size),edges=[]
  for(let y=1;y<size-1;y++)for(let x=1;x<size-1;x++){
    if(!inside(x+left,y+top))continue
    const k=cell(x+left,y+top),i=y*size+x
    if(mask[k]===2&&g.blocked[k])continue
    base[i]=1
    if(x===1||x===size-2||y===1||y===size-2)edges.push(i)
  }
  const index=e=>(Math.floor(e.y)-top)*size+Math.floor(e.x)-left
  const steps=[1,-1,size,-size]
  function approaches(point){
    const land=base.slice(),front=[]
    if(point){
      const r=Math.floor(TYPES[point.type].radius),i=index(point)
      for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)land[i+y*size+x]=0
    }
    const visit=i=>{if(land[i]===1){land[i]=2;front.push(i)}}
    for(const i of edges)visit(i)
    while(front.length){
      const i=front.pop()
      for(const d of steps)visit(i+d)
    }
    return e=>{
      const r=Math.floor(TYPES[e.type].radius)+1,i=index(e)
      for(let x=-r;x<=r;x++)for(let y=-r;y<=r;y++)if(land[i+y*size+x]===2)return true
      return false
    }
  }
  const targets=nearby.filter(approaches())
  return site=>{
    const point={...site,type},reached=approaches(point)
    return reached(point)&&targets.every(reached)
  }
}

// Restrict repeated clicks to the neighborhood the player can see. Search
// by distance to the cursor, with a stable tie break at exact tile centers.
const offsets=[]
for(let dx=-6;dx<=6;dx++)for(let dy=-6;dy<=6;dy++){
  if(dx*dx+dy*dy<=36&&(dx||dy))offsets.push({dx,dy})
}
function nearestPlot(g,pid,type,raw,mask){
  if(!inside(raw.x,raw.y)||mask[cell(raw.x,raw.y)]!==2)return
  const x=tile(raw.x),y=tile(raw.y)
  const accessible=accessCheck(g,pid,type,raw,mask)
  const distance=({dx,dy})=>(x+dx-raw.x)**2+(y+dy-raw.y)**2
  for(const {dx,dy} of offsets.slice().sort((a,b)=>distance(a)-distance(b))){
    const site=buildSite(g,pid,type,x+dx,y+dy)
    // A farm or station may have its own snap rules. Only accept a point
    // the simulation will place exactly where the ghost appears.
    if(site&&site.x===x+dx&&site.y===y+dy&&accessible(site))return site
  }
}

const sameTile=(a,b)=>cell(a.x,a.y)===cell(b.x,b.y)
function withoutUnits(g){
  return Object.assign(Object.create(g),{entities:g.entities.filter(e=>TYPES[e.type].kind!=='unit')})
}

// Villagers can queue a limited number of sections. Past that length keep the
// wall that fits along the same line, instead of dropping the whole plan.
function wallLine(view,pid,type,from,to){
  const plan=planWall(view,pid,type,from,to,canBuild)
  if(plan.points.length||plan.joins.length)return {plan,to}
  const tiles=wallTiles(from.x,from.y,to.x,to.y,80)
  let sections=0,last=0
  while(last<tiles.length&&sections<=24){
    if(!wallJoin(view,pid,tiles[last].x,tiles[last].y))sections++
    if(sections<=24)last++
  }
  if(sections<=24)return {plan,to}
  // A detour around an obstacle uses up sections of its own.
  for(const back of [1,2,3,4,6,8,11]){
    const end=tiles[last-back]
    if(!end)break
    const shorter=planWall(view,pid,type,from,end,canBuild)
    if(!shorter.reason)return {plan:shorter,to:end,limited:true}
  }
  return {plan,to}
}

// Use only paid tiles for pending orders and prices. The cursor may sit on
// impassable terrain or a structure that already closes the line.
export function placementInfo(g,pid,ui,mask) {
  const p=g.players[pid],type=ui.build,{x,y}=ui.mouse
  // With no pointer on the field, the start of a wall is only a marker.
  if(ui.mouse.rest){
    const point={x,y,type,p:pid,ok:true},solid=wallJoin(g,pid,x,y)
    return {point,points:solid?[]:[point],joins:solid?[{x,y}]:[],step:'rest',touch:ui.touch,chained:ui.append}
  }
  const pending=ui.pendingOrders?.length?pendingView(g,p,ui.pendingOrders):null
  const view=pending?.game||g,paid=pending?.paid||p
  const requirement=buildRequirement(view,p,type)||
    (type==='monument'&&pending?.sites.some(e=>e.type===type)?'Only one Monument per player':null)
  // The next click on a wall picks its first post, or the end of the line.
  const step=!line(type)||requirement?undefined:!ui.wallStart?'start':sameTile(ui.wallStart,ui.mouse)?'rest':'end'
  let point,points,joins,anchor,detour,count,blocked,busy,snapped=false
  let end=ui.mouse,limited
  const attempt={x:tile(x),y:tile(y)}
  if(step==='start'||step==='rest'){
    // The start is only a mark. Whoever stands on it can walk away before
    // the line is drawn, and an existing barrier holds that end for free.
    anchor=wallJoin(view,pid,x,y)
    count=anchor?0:1
    if(!anchor&&!canBuild(view,pid,type,x,y)){
      const why=siteReason(view,p,type,attempt,mask)
      if(canBuild(withoutUnits(view),pid,type,x,y))busy=why
      else blocked=why
    }
    point={...attempt,type,p:pid,reason:blocked,ok:!blocked}
    points=anchor?[]:[point]
    joins=anchor?[attempt]:[]
  }else if(step==='end'){
    const drawn=wallLine(view,pid,type,ui.wallStart,ui.mouse),{plan}=drawn
    end=drawn.to;limited=drawn.limited
    joins=plan.joins
    detour=plan.detour
    count=plan.points.length
    // Clicking an existing barrier sets a free starting point for the next leg.
    anchor=!count&&joins.length>0
    blocked=anchor?undefined:plan.reason
    point={...(plan.end||attempt),type,p:pid,ok:!blocked}
    points=plan.points.map(pt=>({...pt,type,p:pid,ok:true}))
    if(blocked)points.push(point)
  }else{
    let site=!requirement&&buildSite(view,pid,type,x,y,attempt)
    if(!site&&ui.append&&!requirement&&!isFence(type)){
      site=nearestPlot(view,pid,type,ui.mouse,mask)
      snapped=!!site
    }
    blocked=requirement||(!site?siteReason(view,p,type,attempt,mask):undefined)
    point={...(site||attempt),type,p:pid,reason:blocked,ok:!blocked}
    const landmark=landmarkInfo(p.faction,type)
    if(landmark)point.name=landmark.name
    count=1
    points=[point]
  }
  const price=Object.entries(cost(p,type)).filter(([,v])=>count&&v>0)
    .map(([k,v])=>({name:label(p,k),total:v*count,need:Math.max(0,Math.ceil(v*count-paid[k]))}))
  const short=price.filter(v=>v.need>0)
  let reason=blocked
  if(!reason&&short.length)reason='Need '+short.map(v=>v.need+' more '+v.name).join(' + ')
  if(!reason){
    const workers=ui.selected.map(i=>g.ids[i]).filter(w=>w?.type==='worker'&&w.p===pid&&w.hp>0&&!w.sheltered)
    if(!workers.length)reason='Select a villager first'
    else if(workers.some(w=>{
      if(point.replace&&(buildingSegment(w,point.replace)||view.ids[point.replace]?.workers?.includes(w.id)))return false
      const preserve=point.replace&&w.order?.kind==='build'&&isFence(g.ids[w.order.target]?.type)
      return (ui.append||preserve)&&(pending?.jobs.get(w.id)??w.pending?.length??0)+count>24
    }))reason='Order queue full'
    else if(type==='farm'&&!pickFarmer(g,workers,point,ui.append))reason='Choose another villager'
    else if(count&&!busy&&(step==='rest'||step==='end'))reason=wallAccess(view,pid,workers,points)
  }
  if(reason){
    point.ok=false
    for(const pt of points)pt.ok=false
  }
  const info=blocked?{}:coverage(g,p,point,mask)
  // Keep range geometry while crossing blocked ground, without showing
  // resources or promising bonuses at a rejected site.
  if(blocked&&!requirement){
    if(defense(type))info.range=statsFor(p,type).range
    if(station(type))info.blockedRadius=GATHER_RADIUS
    if(p.faction==='mooch'&&!isFence(type))info.district={home:g.starts[pid],radius:DISTRICT_RADIUS}
  }
  return {point,points,snapped,reason,price,joins,anchor,detour,step,end,limited,busy,touch:ui.touch,from:step==='end'?ui.wallFrom:null,...info}
}
