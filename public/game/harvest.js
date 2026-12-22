// A gathering job records both the resource credited and its current source.
// Wild food can come from a herd or a food patch. Farms stay separate.
export const yields = type => type==='deer'||type==='farm' ? 'food' : type
export const stationFor = type => {
  switch(yields(type)){
    case 'food':return 'mill'
    case 'gold':return 'mine'
  }
}

// An assignment holds the plot as the farmer walks to it, and changing
// orders, sheltering in the TC or dying immediately frees it again.
export function farmer(g,plot){
  return g.entities.find(u=>u.type==='worker' && u.p===plot.p && u.hp>0 &&
    u.order?.kind==='gather' && u.order.target===plot.id)
}

export function gatherOrder(node){
  const job={kind:'gather',target:node.id,resource:yields(node.type)}
  if(job.resource!==node.type)job.source=node.type
  return job
}

const tile=e=>Math.floor(e.y)*80+Math.floor(e.x)
const distance2=(a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
const byDistance=origin=>(a,b)=>distance2(origin,a)-distance2(origin,b)||a.id-b.id

// Use the same passability field as movement. A vein across an unbridged
// river or behind a closed wall must not strand the whole mining party. A long
// walk into contested land is up to the player, so the search ends well before.
export const nearWork=26
export function nextHarvest(g,worker,job,paths){
  let best,range=Infinity
  for(const node of g.entities){
    if(node.hp<=0||paths[tile(node)]<0||paths[tile(node)]>nearWork)continue
    if(job.source==='farm'){
      if(node.type!=='farm'||node.p!==worker.p||node.progress<1||farmer(g,node))continue
    }else if(node.p!==-1||!node.amount||yields(node.type)!==job.resource||!g.masks[worker.p][tile(node)])continue
    const distance=distance2(node,worker)
    if(distance<range||distance===range&&node.id<best.id){best=node;range=distance}
  }
  return best
}

// Assign one villager per placement. Spread repeated Shift-clicks across
// the shortest queues, then prefer idle and nearby villagers deterministically.
export function pickFarmer(g,workers,site,append) {
  let best,rank=Infinity,distance=Infinity
  for(const u of workers){
    const target=g.ids[u.order?.target]
    const working=target?.type==='farm'&&target.hp>0
    const building=working&&u.order.kind==='build'&&target.progress<1
    // An immediate order should not strand a paid foundation. Appended
    // orders may follow construction, but not an endless harvest.
    if(building&&!append||working&&u.order.kind==='gather'&&append)continue
    const priority=(append?5*(u.pending?.length||0):0)+
      (!u.order?0:building?4:working?3:u.order.kind==='build'?2:1)
    const d=(u.x-site.x)**2+(u.y-site.y)**2
    if(priority<rank||priority===rank&&(d<distance||d===distance&&u.id<best.id)){
      best=u;rank=priority;distance=d
    }
  }
  return best
}

// Reserve a tight patch of clear ground beside the fields. Normal move
// orders end on arrival, so all of the spare workers are then idle together.
function waitingArea(g,plot,paths,plots,count){
  const width=Math.ceil(Math.sqrt(count))
  const radius=8+width,open=new Map()
  for(let y=Math.max(0,Math.floor(plot.y)-radius);y<=Math.min(79,Math.floor(plot.y)+radius);y++){
    for(let x=Math.max(0,Math.floor(plot.x)-radius);x<=Math.min(79,Math.floor(plot.x)+radius);x++){
      const id=y*80+x
      if(paths[id]<0||!g.masks[plot.p][id])continue
      const point={x:x+.5,y:y+.5,id}
      if(plots.every(f=>distance2(f,point)>=4))open.set(id,point)
    }
  }
  const cells=[...open.values()].sort(byDistance(plot))
  for(const cell of cells){
    if(cell.x+width>80.5)continue
    const patch=[]
    for(let i=0;i<count;i++){
      const point=open.get(cell.id+i%width+80*Math.floor(i/width))
      if(!point)break
      patch.push(point)
    }
    if(patch.length===count)return patch
  }
  // Coastlines or a cramped base may not fit a rectangle.
  return cells.length?cells.sort(byDistance(cells[0])).slice(0,count):[]
}

// Use the clicked farm first, then neighboring plots. Existing tenders,
// builders and queued orders reserve their plots even while walking there.
export function farmPlan(g,plot,workers,paths,append=false){
  const plots=g.entities.filter(e=>e.p===plot.p&&e.type==='farm'&&e.hp>0)
  const reserved=new Set(),busy=new Set()
  for(const u of g.entities){
    if(u.type!=='worker'||u.p!==plot.p||u.hp<=0)continue
    const job=u.order
    if((job?.kind==='gather'||job?.kind==='build')&&g.ids[job.target]?.type==='farm'){
      reserved.add(job.target)
      if(job.target===plot.id||workers.length>1||job.kind==='build'&&!append)busy.add(u)
    }
    for(const next of u.pending||[])if(next.kind==='target')reserved.add(next.target)
  }
  const available=workers.filter(w=>!busy.has(w)&&paths[tile(w)]>=0)
  const free=plots.filter(f=>!reserved.has(f.id)&&paths[tile(f)]>=0&&distance2(f,plot)<=8**2)
    .sort(byDistance(plot))
  const plan=[]
  for(const site of free){
    if(!available.length)break
    const hand=pickFarmer(g,available,site,append)
    if(!hand)break
    plan.push([hand,{kind:'target',target:site.id}])
    available.splice(available.indexOf(hand),1)
  }
  if(workers.length>1&&available.length){
    available.sort((a,b)=>a.id-b.id)
    const points=waitingArea(g,plot,paths,plots,available.length)
    for(const [i,pt] of points.entries())plan.push([available[i],{kind:'move',x:pt.x,y:pt.y}])
  }
  return plan
}

export function assignFarm(g,plot,workers,order,paths){
  const plan=farmPlan(g,plot,workers,paths)
  if(!plan.length&&!workers.some(w=>w.order?.target===plot.id))return 'No free farms nearby. Build another farm.'
  for(const [hand,item] of plan){
    const field=g.ids[item.target]
    order(hand,!field?item:field.progress===1?gatherOrder(field):{kind:'build',target:field.id})
  }
}

// Acquiring a deer is a short, visible hunt. Once downed, all approaching
// villagers can share the finite food, even if they belong to a rival team.
export function hunt(g,u,deer,effect){
  if(u.delay>0)return
  u.hit=g.tick
  u.delay=10
  const fx=effect(g,'arrow',u.p,u,deer,7)
  Object.assign(fx,{flight:2,sourceId:u.id,targetId:deer.id,targetType:'deer'})
  deer.shots=(deer.shots||0)+1
  if(deer.shots>=2)deer.hunted=true
}

export function takeHarvest(p,node,work){
  const resource=yields(node.type)
  const pct=p.tuning?.['economy.'+resource]
  if(pct===undefined)p.bank[resource]+=work
  else{
    // Keep fractional bank units so small adjustments accumulate exactly.
    const fractions=p.gatherFractions??={}
    const scaled=work*pct+(fractions[resource]||0)
    fractions[resource]=scaled%100
    p.bank[resource]+=Math.floor(scaled/100)
  }
  const available=Math.floor(p.bank[resource]/10000)
  const earned=node.type==='farm'?available:Math.min(node.amount,available)
  if(!earned)return
  p.bank[resource]-=earned*10000
  p[resource]+=earned
  if(node.type!=='farm'){
    node.amount-=earned
    node.hp=node.amount
  }
}

// Keep a flexible split between the two currencies. A stalled economy
// can move one worker at a time without interrupting a builder or farmer.
// "walk" holds the steps from town to every tile, so a vein behind a ridge
// counts for what it is. "spoiled" rules out places next to a rival.
export function assignGatherers(g,p,workers,order,{walk,home,spoiled=()=>false}) {
  const assigned={food:0,gold:0}
  for(const w of workers)if(w.order?.kind==='gather')assigned[w.order.resource]++
  // Sacred Sites and relics keep paying gold, so a computer that sits on a pile
  // of it sends nearly everyone for food.
  const flush=p.gold>600&&p.gold>p.food*3
  const weights={food:p.food<120?7:6,gold:flush?1:p.gold<120?5:4}
  const nodes={food:[],deer:[],gold:[],farm:[]}
  for(const e of g.entities){
    if(e.hp<=0)continue
    if(e.type==='farm'){
      if(e.p===p.id&&e.progress===1&&!farmer(g,e))nodes.farm.push(e)
    }else if(nodes[e.type]&&g.masks[p.id][tile(e)]>0&&walk[tile(e)]>=0&&!spoiled(e))nodes[e.type].push(e)
  }
  const detour=e=>Math.max(0,walk[tile(e)]-1.45*Math.sqrt(distance2(home,e)))
  function nearest(from,list,limit=Infinity){
    let best,low=limit
    for(const e of list){
      const score=Math.sqrt(distance2(from,e))+detour(e)
      if(score<low){best=e;low=score}
    }
    return best
  }
  const scarce=p.food<80&&p.gold>250?'food':p.gold<60&&p.food>350?'gold':null
  if(scarce&&assigned[scarce]<Math.ceil(workers.length*(flush?.85:.6))){
    const node=nearest(home,nodes[scarce])
    const hand=node&&nearest(node,workers.filter(w=>w.order?.kind==='gather'&&!w.pending.length&&
      w.order.source!=='farm'&&w.order.resource!==scarce&&assigned[w.order.resource]>1))
    if(hand){
      assigned[hand.order.resource]--
      order(hand,gatherOrder(node))
      assigned[scarce]++
    }
  }
  for(const w of workers){
    if(w.order || w.hp<=0)continue
    const kinds=Object.keys(weights).sort((a,b)=>(assigned[a]+.5)/weights[a]-(assigned[b]+.5)/weights[b])
    for(const type of kinds){
      let node
      if(type==='food'){
        node=nearest(w,nodes.farm)||nearest(w,nodes.deer,14)
        if(node?.type==='farm')nodes.farm.splice(nodes.farm.indexOf(node),1)
      }
      node??=nearest(w,nodes[type])
      if(!node)continue
      order(w,gatherOrder(node))
      assigned[type]++
      break
    }
  }
}
