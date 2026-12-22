import {TYPES,cost} from './sim.js'
import {isFence} from './defenses.js'
import {isLandmark} from './landmarks.js'
import {survey,villagerGoal,canSpend,isIdle,isHousing,housing,putToWork,buildPlan,resumePlan,unsafe,watched,apart,cell} from './town-plan.js'

// Optional help with the routine work, for one player on their own device. It
// sends the ordinary orders its owner could have given, through the same path,
// so replays and other seats see nothing special. No state enters the match.
const every=5       // Look twice a second at most.
const budget=3      // Orders per look.
const patience=30   // Wait this long before repeating an unanswered order.
const breather=10   // A villager between two jobs is not idle yet.
const parked=150    // Leave a villager alone after its owner moved or stopped it.
const forgotten=100 // A foundation without a builder for this long needs one.

export function createAutoHelp(g,pid,send,{on=()=>true,busyKeep=()=>false,holding=()=>false}={}){
  const p=g.players[pid]
  const idleSince=new Map(),openSince=new Map(),asked=new Map(),keeps=new Map(),moved=new Map(),refused=new Map()
  let next=0,buildAt=0,lastSite=-1,scares=[]
  const prune=map=>{for(const [id,tick] of map)if(tick<=g.tick)map.delete(id)}

  // The owner's own orders come first. A villager told to walk somewhere or
  // stop is probably about to be used. One given a job is fair game after it.
  function manual(cmd){
    // Cancelling a villager means enough of them for a minute.
    if(cmd.kind==='cancel'){if((cmd.type??'worker')==='worker')keeps.set(cmd.id,g.tick+600);return}
    if(cmd.kind==='train'){keeps.delete(cmd.id);return}
    if(!Array.isArray(cmd.ids))return
    const stay=['move','attackMove','stop','patrol','hold'].includes(cmd.kind)
    for(const id of cmd.ids){
      asked.set(id,g.tick+patience)
      if(stay)moved.set(id,true)
      else moved.delete(id)
    }
  }
  // Idle long enough to mean it, and not one the owner is holding right now.
  function resting(s){
    const now=new Set()
    const free=s.workers.filter(w=>{
      if(!isIdle(w))return false
      now.add(w.id)
      if(!idleSince.has(w.id))idleSince.set(w.id,g.tick)
      const rest=g.tick-idleSince.get(w.id)
      return rest>=(moved.has(w.id)||holding(w.id)?parked:breather)&&!asked.has(w.id)&&!(g.tick-w.hurt<50)
    })
    for(const id of idleSince.keys())if(!now.has(id))idleSince.delete(id)
    return free
  }
  // Returns how many orders went out.
  function tick(){
    if(g.tick<next||!on()||p.bot||p.dead||g.winner!==null)return 0
    next=g.tick+every
    for(const map of [asked,keeps,refused])prune(map)
    const s=survey(g,p)
    if(!s.keep&&!s.workers.length)return 0
    // Stay away from places where villagers were just hit.
    for(const w of s.workers)if(g.tick-w.hurt<every)scares.push({x:w.x,y:w.y,r:8,until:g.tick+300})
    scares=scares.filter(a=>a.until>g.tick).slice(-12)
    s.avoid=scares
    let sent=0
    const give=orders=>{for(const cmd of orders){send(cmd);sent++;for(const id of cmd.ids||[])asked.set(id,g.tick+patience)}}
    const free=resting(s)
    if(g.tick>=buildAt)give(house(s))
    if(sent<budget)give(train(s,budget-sent))
    if(sent<budget)give(unfinished(s))
    if(sent<budget&&free.length){
      const hands=free.filter(w=>!asked.has(w.id))
      give(putToWork(s,hands).orders.slice(0,budget-sent))
    }
    return sent
  }
  const taken=()=>new Set([...asked.keys(),...moved.keys()])
  // Work that was paid for and then lost its builder. Walls are picked up again
  // a few sections at a time. Houses have their own, quicker rule.
  function unfinished(s){
    const open=s.buildings.filter(b=>b.progress<1&&!isHousing(p,b)&&!s.builders.has(b.id)&&watched(s,b))
    const ids=new Set(open.map(b=>b.id))
    for(const id of openSince.keys())if(!ids.has(id))openSince.delete(id)
    for(const id of ids)if(!openSince.has(id))openSince.set(id,g.tick)
    const due=open.filter(b=>g.tick-openSince.get(b.id)>=forgotten&&!unsafe(s,b,8))
    const site=due.find(b=>isLandmark(b.type))||due[0]
    if(!site)return []
    const plan=resumePlan(s,site,{hands:isLandmark(site.type)?3:isFence(site.type)||site.type==='farm'?1:2,busy:taken()})
    if(!plan)return []
    openSince.set(site.id,g.tick)
    if(!isFence(site.type))return plan.orders
    const [first,...after]=plan.orders
    const more=due.filter(b=>b!==site&&isFence(b.type)&&apart(b,site)<8).sort((a,b)=>apart(a,site)-apart(b,site)).slice(0,5)
    for(const b of more)openSince.set(b.id,g.tick)
    return [first,...more.map(b=>({...first,target:b.id,append:true})),...after]
  }
  function house(s){
    const {going,short}=housing(s),busy=taken()
    // A foundation whose builder was called away comes first. It is paid for.
    const left=going.find(b=>!s.builders.has(b.id)&&watched(s,b))
    if(left){
      const plan=resumePlan(s,left,{busy})
      if(plan){buildAt=g.tick+patience;return plan.orders}
    }
    if(!short||!canSpend(s,cost(p,'house')))return []
    // Nothing appeared at the last spot, so something is in the way there.
    if(lastSite>=0&&!s.buildings.some(b=>isHousing(p,b)&&cell(b)===lastSite))refused.set(lastSite,g.tick+300)
    const plan=buildPlan(s,'house',{avoid:refused,busy})
    lastSite=plan?cell(plan.site):-1
    buildAt=g.tick+(plan?patience:20)
    return plan?plan.orders:[]
  }
  function train(s,limit){
    const orders=[],price=cost(p,'worker')
    const queued=s.buildings.reduce((n,b)=>n+(b.queue?.filter(q=>q.type==='worker').length||0),0)
    const inside=s.buildings.reduce((n,b)=>n+(b.garrison?.length||0),0)
    let force=s.workers.length+queued+inside,room=p.cap-p.pop-p.reserved
    for(const b of s.buildings){
      if(orders.length>=limit)break
      if(b.type!=='keep'||b.progress<1||b.stun||busyKeep(b.id)||keeps.has(b.id))continue
      // Line up the next one just before this one is done, never two ahead.
      const job=b.queue[0]
      if(b.queue.length>1||job&&(TYPES[job.type].kind!=='unit'||job.left>12))continue
      if(force>=villagerGoal(p.age)||room<=0||!canSpend(s,price,orders.length+1))continue
      keeps.set(b.id,g.tick+patience)
      orders.push({kind:'train',id:b.id,type:'worker'})
      force++;room--
    }
    return orders
  }
  return {tick,manual}
}
