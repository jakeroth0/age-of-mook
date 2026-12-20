// Read-only map hints. buildSite and statsFor are also used by the game,
// so a preview follows the real foundation, including a snapped resource site.
import {TYPES,statsFor,buildSite,buildRequirement,cost,DISTRICT_RADIUS,districtCount,districtBonus,inDistrict} from './sim.js'
import {currency,food} from './currency.js'
import {wallTiles,isFence,isGate} from './defenses.js'
import {stationFor,pickFarmer} from './harvest.js'
import {GATHER_RADIUS,gatherPercent} from './economy.js'
import {landmarkInfo} from './landmarks.js'

const inside=(x,y)=>x>=0&&y>=0&&x<80&&y<80
const cell=(x,y)=>Math.floor(x)+80*Math.floor(y)
const tile=v=>Math.floor(v)+.5
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
const station=t=>t==='mill'||t==='lumber'||t==='mine'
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
    if(isFence(type)&&e.type==='tower'||type==='tower'&&isFence(e.type))continue
    const margin=TYPES[e.type].radius+radius
    if(Math.abs(x-e.x)>=margin||Math.abs(y-e.y)>=margin)continue
    if(isGate(type)&&isFence(e.type)){
      const base=type==='gate'?'palisade':'wall'
      if(e.p===p.id&&e.type===base)return 'Finish the '+TYPES[base].name.toLowerCase()+' first'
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

export function placementInfo(g,pid,ui,mask) {
  const p=g.players[pid],type=ui.build,{x,y}=ui.mouse
  const drag=line(type)&&ui.wallStart
  const tiles=drag?wallTiles(drag.x,drag.y,x,y):[{x,y}]
  const tooLong=!tiles.length
  if(tooLong)tiles.push({x,y})
  const requirement=buildRequirement(g,p,type)
  const points=tiles.map(raw=>{
    const attempt={x:tile(raw.x),y:tile(raw.y)}
    const site=!tooLong&&!requirement&&buildSite(g,pid,type,raw.x,raw.y,attempt)
    const reason=tooLong?'Limit of 24 wall sections':requirement||
      (!site?siteReason(g,p,type,attempt,mask):null)
    return {...(site||attempt),type,p:pid,reason,ok:!reason}
  })
  const point=points.at(-1)
  const landmark=landmarkInfo(p.faction,type)
  if(landmark)point.name=landmark.name
  const blocked=points.find(pt=>!pt.ok)
  const price=Object.entries(cost(p,type)).filter(([,v])=>v>0)
    .map(([k,v])=>({name:label(p,k),total:v*points.length,need:Math.max(0,Math.ceil(v*points.length-p[k]))}))
  const short=price.filter(v=>v.need>0)
  let reason=blocked?.reason
  if(!reason&&short.length)reason='Need '+short.map(v=>v.need+' more '+v.name).join(' + ')
  if(!reason){
    const workers=ui.selected.map(i=>g.ids[i]).filter(w=>w?.type==='worker'&&w.p===pid&&w.hp>0&&!w.sheltered)
    if(!workers.length)reason='Select a villager first'
    else if(ui.append&&workers.some(w=>(w.pending?.length||0)+points.length>24))reason='Order queue full'
    else if(type==='farm'&&!pickFarmer(g,workers,point,ui.append))reason='Choose another villager'
  }
  // A blocked tile should stand out in an otherwise clear wall. A budget
  // or queue failure affects the entire line.
  if(reason&&!blocked)for(const pt of points)pt.ok=false
  const info=blocked?{}:coverage(g,p,point,mask)
  // Keep range geometry while crossing blocked ground, without showing
  // resources or promising bonuses at a rejected site.
  if(blocked&&!requirement){
    if(defense(type))info.range=statsFor(p,type).range
    if(station(type))info.blockedRadius=GATHER_RADIUS
    if(p.faction==='mooch'&&!isFence(type))info.district={home:g.starts[pid],radius:DISTRICT_RADIUS}
  }
  return {point,points,reason,price:tooLong?[]:price,...info}
}
