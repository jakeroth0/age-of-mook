// Gathering jobs use the resource credited to the player. The source itself
// stays distinct, so hunters follow their herd and never turn into farmers.
export const yields = type => type==='deer'||type==='farm' ? 'food' : type
export const stationFor = type => {
  switch(yields(type)){
    case 'food':return 'mill'
    case 'wood':return 'lumber'
    case 'stone':case 'gold':return 'mine'
  }
}

// These mirrored sites are within the protected starting radius on all maps.
// Every seat can quarry without scouting and can see one herd from the TC.
export function starterHarvest(add) {
  add('stone',-8,-3,1200)
  add('deer',7,-4,350)
  add('deer',8,-3,350)
  add('deer',6,-6,350)
}

// Contested sites are generated after terrain, forests and ore. Let the map
// reject occupied or unsuitable tiles and don't perturb its random stream.
export function wildHarvest(put) {
  for(const [x,y] of [[20,31],[49,20],[59,48],[30,59]]){
    for(const [dx,dy] of [[0,0],[1,1],[-1,1],[1,-1],[-1,-1]]){
      if(put('stone',x+dx,y+dy,1200))break
    }
    for(const [dx,dy] of [[3,1],[5,1],[4,3]])put('deer',x+dx,y+dy,350)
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

export function assignFarm(g,plot,workers,order) {
  const current=plot.progress===1?farmer(g,plot):g.entities.find(u=>
    u.p===plot.p&&u.hp>0&&u.order?.kind==='build'&&u.order.target===plot.id)
  if(current && !workers.includes(current))return 'Farm occupied. Build another farm.'
  const hand=current||pickFarmer(g,workers,plot,false)
  if(!hand)return 'Select another villager for this farm'
  order(hand,plot.progress===1?gatherOrder(plot):{kind:'build',target:plot.id})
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

// Give one miner a reasonable stock of stone, then send them back to the
// core economy. Each AI sees only its own fields and explored deposits.
export function assignGatherers(g,p,workers,keep,order,closest) {
  const assigned={food:0,wood:0,gold:0,stone:0}
  const quarry=workers.length>=8 && p.stone<300
  for(const w of workers)if(w.order?.kind==='gather'){
    const resource=w.order.resource
    if(resource==='stone'&&!quarry)order(w,null)
    else assigned[resource]++
  }
  const weights={wood:p.wood<180?4:3,food:p.food<120?5:4,gold:p.gold<200?2.5:1.5}
  const known=e=>e.hp>0 && g.masks[p.id][Math.floor(e.x)+80*Math.floor(e.y)]>0
  if(quarry && !assigned.stone){
    const stone=closest(keep,g.entities,e=>e.type==='stone'&&known(e))
    if(stone){
      const miner=closest(stone,workers,w=>!w.order) || closest(stone,workers,w=>
        w.order?.kind==='gather' && w.order.source!=='farm' && assigned[w.order.resource]>1)
      if(miner){
        if(miner.order)assigned[miner.order.resource]--
        order(miner,gatherOrder(stone))
      }
    }
  }
  for(const w of workers){
    if(w.order || w.hp<=0)continue
    const kinds=Object.keys(weights).sort((a,b)=>(assigned[a]+.5)/weights[a]-(assigned[b]+.5)/weights[b])
    for(const type of kinds){
      let node
      if(type==='food'){
        node=closest(w,g.entities,e=>e.type==='farm'&&e.p===p.id&&e.hp>0&&e.progress===1&&!farmer(g,e)) ||
          closest(w,g.entities,e=>e.type==='deer'&&known(e),12*12)
      }
      node??=closest(w,g.entities,e=>e.type===type&&known(e))
      if(!node)continue
      order(w,gatherOrder(node))
      assigned[type]++
      break
    }
  }
}
