// Unit command scheduling and production controls. Only public commands enter
// through issue(). A local symbol lets us reuse the simulator's target/build
// validation without ever treating a field from a network packet as trusted.
import { tradePartner, tradeOrigin, tradeGold } from './trade.js'
import { buildingSegment, gateUpgrade, isFence } from './defenses.js'
import { planWall } from './wall-plan.js'
import { wallJobs, wallAccess } from './wall-builders.js'
import { farmPlan } from './harvest.js'

const base = Symbol('execute now')
export const hiddenObstacle='Something is in the way out there. Scout it first.'
const commands = new Set(['move','attackMove','stop','hold','patrol','target','build','rally','cancel'])
const limit = 24
const validPoint = c=>Number.isFinite(c.x)&&Number.isFinite(c.y)&&c.x>=0&&c.x<80&&c.y>=0&&c.y<80
const dist2 = (a,b)=>(a.x-b.x)**2+(a.y-b.y)**2
const alive = e=>e && e.hp>0
const unarmed = e=>e.type==='monk'||e.type==='trader'
const allied = (g,pid,target)=>target.p>=0&&g.players[pid].team!=null&&g.players[target.p].team===g.players[pid].team

// A foundation can remember a destination before its training queue opens.
export function canRally(b,pid,types){
  return !!(alive(b)&&b.p===pid&&types[b.type].trains?.some(t=>types[t].kind==='unit'))
}

export function createOrders({TYPES,order,cost,plotMap,obscured,tell,foundation,command,march,visibleFoe,canStrike,contact,nearby,statsFor,face,fire,walk,acquire,workPaths}){
  const handles = c=>!c[base]&&commands.has(c.kind)
  const direct = (g,pid,c)=>command(g,pid,{...c,[base]:true})
  const unit = e=>TYPES[e.type].kind==='unit'
  function visible(g,pid,e){
    if(!alive(e)||e.plan&&e.p!==pid&&!allied(g,pid,e))return false
    return e.p===pid || g.masks[pid][Math.floor(e.x)+80*Math.floor(e.y)]>=(e.p<0?1:2)
  }
  function production(g,pid,c){
    const b=Number.isInteger(c.id)&&g.ids[c.id]
    if(c.kind==='cancel'){
      if(!alive(b)||b.p!==pid||b.progress!==1||!TYPES[b.type].trains?.length)return 'Select your own production building'
      if(!b.queue.length)return 'Nothing in the training queue'
      // A type targets the newest matching job even if the queue advanced
      // during transit. An ordinary cancel still undoes the last purchase.
      let index=b.queue.length-1
      if(c.type!==undefined){
        if(typeof c.type!=='string'||!TYPES[b.type].trains.includes(c.type))return 'Invalid production type'
        index=b.queue.findLastIndex(job=>job.type===c.type)
        if(index<0)return 'That item is no longer queued'
      }
      const [job]=b.queue.splice(index,1)
      const p=g.players[pid],paid=job.paid??cost(p,job.type)
      for(const key of ['food','gold'])p[key]+=paid[key]||0
      if(TYPES[job.type].kind!=='upgrade')p.reserved--
      return
    }
    if(!canRally(b,pid,TYPES))return 'Select your own unit production building'
    if(!validPoint(c))return 'Choose a rally point on the map'
    const point={x:c.x,y:c.y}
    if(c.target!==undefined){
      const target=Number.isInteger(c.target)&&g.ids[c.target]
      if(!visible(g,pid,target))return 'Select a visible rally target'
      if(b.type==='market'){
        const p=g.players[pid]
        if(!tradePartner(g,p,target))return 'Choose a trading post or a completed allied market'
        if(!tradeGold(b,target,p.age))return 'Choose a trading partner at least 6 tiles from your market'
      }
      point.target=target.id
      point.x=target.x
      point.y=target.y
    }
    b.rally=point
  }
  function rally(g,b,recruit){
    const point=b.rally
    if(!point||recruit.p!==b.p||!unit(recruit))return
    const target=g.ids[point.target]
    if(visible(g,b.p,target)){
      const error=direct(g,b.p,{kind:'target',target:target.id,ids:[recruit.id]})
      if(!error&&recruit.order)return
    }
    // If an ally lost the market, avoid sending unarmed traders into the ruins.
    if(recruit.type==='trader'&&point.target!=null)return
    // Lost vision, a depleted node, or a task this unit cannot do. Only
    // move to the position recorded when the rally order was issued.
    order(recruit,{kind:'move',x:point.x,y:point.y})
  }
  function begin(g,e,item){
    if(item.kind==='target'){
      if(!visible(g,e.p,g.ids[item.target]))return false
      return !direct(g,e.p,{...item,ids:[e.id]})&&!!e.order
    }
    if(item.kind==='patrol')order(e,{...item,fromX:e.x,fromY:e.y})
    else if(item.kind==='attackMove'&&unarmed(e))order(e,{...item,kind:'move'})
    else order(e,item)
    return true
  }
  function clear(e){if(e.pending?.length)e.pending.length=0}
  function append(e,item){
    e.pending??=[]
    e.pending.push(item)
  }
  const busyBuilder=e=>e.pending?.length||(e.order&&e.order.kind!=='gather')
  function queueBuild(g,pid,c,units,wall){
    const workers=units.filter(e=>e.type==='worker')
    const assigned=e=>wall&&buildingSegment(e,wall.id)
    // A lone harvest can run indefinitely on a farm. Start paid construction
    // immediately in that case, keeping explicit waypoint sequences intact.
    // A gate conversion edits an existing line even without Shift.
    const busy=workers.filter(e=>c.append?busyBuilder(e):
      assigned(e)||e.order?.kind==='build'&&isFence(g.ids[e.order.target]?.type))
      .map(e=>({e,previous:e.order,foe:e.foe,moving:e.moving,scheduled:assigned(e)}))
    if(busy.some(({e,scheduled})=>!scheduled&&e.pending?.length>=limit))return 'Order queue full'
    // Placement, validation and payment all happen exactly once. Idle
    // workers start now. Busy workers resume their interrupted task and
    // later target the foundation as an ordinary construction order.
    const error=direct(g,pid,c)
    if(error)return error
    if(!c.append)for(const e of workers)if(!busy.some(job=>job.e===e))clear(e)
    for(const {e,previous,foe,moving,scheduled} of busy){
      if(e.order===previous)continue // Unchosen villagers keep their queues.
      if(!scheduled)append(e,{kind:'target',target:e.order.target})
      Object.assign(e,{order:previous,foe,moving})
    }
  }
  function issue(g,pid,c){
    if(c.append!==undefined&&typeof c.append!=='boolean')return 'Invalid queue option'
    if(c.repair!==undefined&&(typeof c.repair!=='boolean'||c.kind!=='target'))return 'Invalid repair option'
    if(c.kind==='cancel'||c.kind==='rally')return production(g,pid,c)
    if(!Array.isArray(c.ids)||!c.ids.length||c.ids.length>200)return 'Select units first'
    let units=[...new Set(c.ids)].filter(Number.isInteger).map(id=>g.ids[id]).filter(e=>alive(e)&&e.p===pid&&unit(e))
    if(!units.length)return 'Select units first'
    if(c.kind==='build'&&(c.x2!==undefined||c.y2!==undefined)){
      if(c.type!=='wall'&&c.type!=='palisade')return 'Only walls can be dragged'
      const workers=units.filter(u=>u.type==='worker')
      if(!workers.length)return 'Select a villager first'
      const p=g.players[pid]
      if(p.age<TYPES[c.type].age)return 'Advance to Age II first'
      const plots=plotMap(g,pid,c.type)
      const drawn=planWall({x:c.x,y:c.y},{x:c.x2,y:c.y2},plots)
      if(drawn.reason)return drawn.reason
      // The line follows what its owner knows. Leave out the sections that
      // would run into something unseen, and charge only for the others.
      const points=drawn.points.filter(site=>!obscured(g,pid,c.type,site))
      if(!points.length)return hiddenObstacle
      if(c.append&&workers.some(w=>w.pending.length+points.length>limit))return 'Order queue full'
      if(Object.entries(cost(p,c.type)).some(([k,v])=>v*points.length>p[k]))return 'Need more resources for the whole wall'
      const plan=wallJobs(g,pid,workers,points)
      if(plan.reason)return wallAccess(g,pid,workers,points,plots)||hiddenObstacle
      const walls=points.map(site=>foundation(g,p,c.type,site))
      for(const wall of walls)wall.plan.line=walls[0].id
      const missing=drawn.points.length-points.length
      if(missing)tell(g,p,walls[0],'gap',{count:missing})
      for(const [worker,sections] of plan.jobs){
        if(!c.append)clear(worker)
        const queued=c.append&&busyBuilder(worker)
        // Somebody standing on the line first steps off on the right side.
        const step=!queued&&plan.moves.get(worker)
        if(step)order(worker,{kind:'move',...step})
        for(const [i,index] of sections.entries()){
          const target=walls[index].id
          if(i||queued||step)append(worker,{kind:'target',target})
          else order(worker,{kind:'build',target})
        }
      }
      return
    }
    if(c.kind==='stop'){
      for(const e of units){clear(e);order(e,null)}
      return
    }
    if(c.kind==='build'||(c.kind==='target'&&!c.append)){
      if(c.kind==='build'){
        const wall=gateUpgrade(g,pid,c.type,c.x,c.y)
        if(c.append||wall)return queueBuild(g,pid,c,units,wall)
      }
      const before=units.map(e=>e.order)
      const error=direct(g,pid,c)
      // A mixed selection can leave some units doing their previous tasks.
      if(!error)units.forEach((e,i)=>{if(e.order!==before[i])clear(e)})
      return error
    }
    if(c.kind==='target'){
      const t=Number.isInteger(c.target)&&g.ids[c.target]
      if(!visible(g,pid,t))return 'Select a visible target'
      if(t.type==='relic'){
        const monks=units.filter(e=>e.type==='monk'&&(!e.carrying||e.order?.kind==='deposit'))
        units=monks.sort((a,b)=>dist2(a,t)-dist2(b,t)).slice(0,1)
      }
      else if(tradePartner(g,g.players[pid],t)){
        const p=g.players[pid]
        units=units.filter(e=>{
          if(e.type!=='trader')return false
          const home=tradeOrigin(g,p,e)
          return home&&tradeGold(home,t,p.age)>0
        })
      }
      else if(t.p<0)units=units.filter(e=>e.type==='worker')
      else if(t.p===pid&&t.type==='farm'&&(t.progress<1||t.hp===t.maxHp)){
        const workers=units.filter(e=>e.type==='worker')
        if(!workers.length)return 'Select a villager first'
        const plan=farmPlan(g,t,workers,workPaths(g,t),true)
        if(!plan.length)return 'No free farms nearby. Build another farm.'
        if(plan.some(([e])=>e.pending?.length>=limit))return 'Order queue full'
        for(const [e,item] of plan)schedule(e,item)
        return
      }
      else if(t.p===pid)units=units.filter(e=>
        (e.type==='worker'&&TYPES[t.type].kind==='building'&&(t.hp<t.maxHp||t.type==='farm'||t.type==='keep'))||
        (e.type==='monk'&&e.carrying&&(t.type==='keep'||(t.type==='monastery'&&t.progress===1))))
      else if(allied(g,pid,t))return 'Cannot attack an ally'
      else units=units.filter(e=>!unarmed(e)&&canStrike(e,t))
      if(!units.length)return 'No selected unit can do that'
    }else if(c.kind!=='hold'&&!validPoint(c))return 'Choose a point on the map'
    // Validate the whole selection before committing a partial formation.
    if(c.append&&units.some(e=>e.pending?.length>=limit))return 'Order queue full'
    function schedule(e,item){
      if(c.append&&(e.order||e.pending?.length)){
        append(e,item)
      }else{
        if(!c.append)clear(e)
        begin(g,e,item)
      }
    }
    if(c.kind==='hold'||c.kind==='target'){
      for(const e of units){
        // Right-click shelters villagers. Shift-targeting a damaged Town
        // Center remains a way to schedule repairs without garrisoning.
        const b=c.kind==='target'&&g.ids[c.target]
        const repair=e.type==='worker'&&b?.p===pid&&b.type==='keep'&&b.hp<b.maxHp
        schedule(e,c.kind==='hold'?{kind:'hold'}:{kind:repair?'build':'target',target:c.target})
      }
      return
    }
    // Use the same deterministic spacing as ordinary movement, but on
    // temporary points so a queued route cannot interrupt its current leg.
    const formation=units.map(e=>({id:e.id,x:e.x,y:e.y}))
    march(formation,c)
    for(const point of formation)schedule(g.ids[point.id],point.order)
  }
  function hold(g,space,e){
    if(unarmed(e)||e.delay>0)return
    const range=statsFor(e).range
    let target=null,best=Infinity
    nearby(space,e,range+3,b=>{
      if(!visibleFoe(g,e,b)||!contact(e,b,range))return
      const d=dist2(e,b)
      if(d<best){target=b;best=d}
    })
    e.foe=target?.id||0
    if(target){face(e,target);fire(g,g.players[e.p],e,target,space)}
  }
  function patrol(g,space,e){
    const leg=e.order,stats=statsFor(e)
    if(!unarmed(e)){
      let b=g.ids[e.foe]
      if(!visibleFoe(g,e,b)||dist2(e,b)>(stats.sight+2)**2)b=null
      if(!b&&(g.tick+e.id)%3===0)b=acquire(g,space,e)
      if(b){
        e.foe=b.id
        if(contact(e,b,stats.range)){face(e,b);fire(g,g.players[e.p],e,b,space)}
        else if(walk(g,e,b))e.foe=0
        return
      }
      e.foe=0
    }
    if(dist2(e,leg)<.16||walk(g,e,leg)){
      if(e.pending?.length)order(e,null)
      else order(e,{kind:'patrol',x:leg.fromX,y:leg.fromY,fromX:leg.x,fromY:leg.y})
    }
  }
  function act(g,space,e){
    if(e.pending?.length){
      // A queued gather switches when that node is depleted, before the
      // normal automatic search for another nearby vein or berry patch.
      if(e.order?.kind==='hold'||(e.order?.kind==='gather'&&!alive(g.ids[e.order.target])))order(e,null)
      while(!e.order&&e.pending.length)begin(g,e,e.pending.shift())
    }
    if(e.order?.kind==='hold'){hold(g,space,e);return true}
    if(e.order?.kind==='patrol'){patrol(g,space,e);return true}
    return false
  }
  return {handles,issue,rally,act}
}
