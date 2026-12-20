// Local advice reads only the player's own economy. No orders, mutable
// history, target searches through fog, or inputs to the lockstep simulation.
import {cost,POP_LIMIT} from './sim.js'
import {isLandmark,landmarkType,landmarkInfo} from './landmarks.js'

const ages=['','I','II','III','IV']
const source={food:'berries or deer',wood:'a tree',gold:'a gold vein',stone:'a stone outcrop'}
const tip=(id,resource,title,detail,action)=>({id,resource,title,detail,action})
const covers=(p,price)=>Object.entries(price).every(([key,n])=>p[key]>=n)
const opening=['food','wood','gold','food','food','wood','gold','food','wood','stone']

function workforce(own,p){
  const workers=own.filter(e=>e.type==='worker')
  const assigned={food:0,wood:0,gold:0,stone:0}
  const builders=new Set()
  let idle=0,available=0
  for(const w of workers){
    if(w.order?.kind==='build')builders.add(w.order.target)
    for(const job of w.pending||[])if(job.kind==='build')builders.add(job.target)
    if(w.pending?.length)continue
    if(!w.order){idle++;available++}
    else if(w.order.kind==='gather'){
      assigned[w.order.resource]++
      available++
    }
  }
  const needed={food:0,wood:0,gold:0,stone:0}
  const quarry=p.age>=2&&p.stone<cost(p,'castle').stone
  for(let i=0;i<available;i++){
    const resource=opening[i%opening.length]
    needed[resource==='stone'&&!quarry?'food':resource]++
  }
  const pending=own.filter(e=>e.progress<1)
  const house=pending.find(e=>e.type==='house'||(e.type==='mill'&&p.faction==='husky'))
  const houseCost=cost(p,'house').wood
  const needsHouse=p.cap-p.pop-p.reserved<=2&&p.cap<POP_LIMIT
  if(needsHouse&&!house&&p.wood<houseCost){
    while(needed.wood<Math.min(2,available)){
      if(needed.food>1||!needed.gold)needed.food--
      else needed.gold--
      needed.wood++
    }
  }
  return {workers,assigned,builders,idle,available,needed,pending,house,houseCost,needsHouse}
}

const mine=(g,p)=>g.entities.filter(e=>e.p===p.id&&e.hp>0&&!e.sheltered)

// Selecting from the largest group can strip a well-balanced food line.
// Pick an actual surplus instead, preserving queues, builders and soldiers.
export function coachVillager(g,p,advice){
  if(!p||p.dead||g.winner!==null||!advice)return
  const {workers,assigned,needed}=workforce(mine(g,p),p)
  let best,score=-Infinity
  for(const w of workers){
    if(w.pending?.length)continue
    if(!w.order)return w
    const res=w.order.resource
    if(w.order.kind!=='gather'||res===advice.resource)continue
    const surplus=assigned[res]-needed[res]
    if(advice.action==='gather'&&surplus<=0)continue
    if(surplus>score){best=w;score=surplus}
  }
  return best
}

export function coachAdvice(g,p){
  if(!p||p.dead||g.winner!==null)return null
  const own=mine(g,p)
  const town=own.find(e=>e.type==='keep'&&e.progress===1)
  if(!town)return null
  const {workers,assigned,builders,idle,available,needed,pending,house,houseCost,needsHouse}=workforce(own,p)
  const room=p.cap-p.pop-p.reserved
  const worker=cost(p,'worker')
  const train=()=>tip('train-worker','home','Train a villager',
    'Choose Villager at the Town Center for '+worker.food+' food.','town')
  const canTrain=room>0&&!town.queue.length&&!town.stun&&covers(p,worker)
  if(!available)return canTrain&&workers.length<8?train():null

  // The same advice survives selecting an idle worker. Reassigning a
  // villager cannot move the target counts, only training and losses do.
  const gather=(res,n,why)=>{
    const count=Math.min(idle||available-assigned[res],Math.max(1,n))
    return tip('gather-'+res,res,'Send '+count+' more to '+res,
      'Right-click '+source[res]+'. '+why,idle?'idle':'gather')
  }
  if(needsHouse){
    if(house&&!builders.has(house.id))return tip('resume-house','pop','Finish housing',
      'Right-click the unfinished '+(house.type==='mill'?'mill':'house')+' with a villager.','build')
    if(!house){
      if(p.wood>=houseCost)return tip('house','pop',room<=0?'Population full':'Build a house',
        'Choose House for '+houseCost+' wood. Place it on clear ground.','build')
      if(assigned.wood<Math.min(available,2))return gather('wood',2-assigned.wood,
        'You need '+(houseCost-p.wood)+' more wood for a house.')
    }
  }

  // A second Davis landmark can be built alongside the next age. Match
  // each foundation by its destination age, not just by the clan.
  const projects=pending.filter(e=>isLandmark(e.type))
  const stalled=projects.find(e=>!builders.has(e.id))
  if(stalled)return tip('resume-landmark','age','Finish your landmark',
    'Right-click the unfinished landmark with a villager to resume work.','build')
  const next=p.age+1,age='Age '+ages[next]
  const job=next===2?'age':'age'+next
  const advancing=projects.some(e=>landmarkInfo(p.faction,e.type).age===next)||
    town.queue.some(q=>q.type===job)
  const price=next<=4&&!advancing?cost(p,g.landmarks?landmarkType(next):job):null
  if(price&&covers(p,price)&&(g.landmarks||town.queue.length<6)){
    const spend=price.food+' food and '+price.gold+' gold.'
    return tip('advance-'+next,'age','Ready for '+age,
      (g.landmarks?'Choose a landmark and place it. ':'Choose an age path at the Town Center. ')+spend,
      g.landmarks?'age':'town')
  }

  const shortage=res=>needed[res]-assigned[res]
  const reason=res=>{
    if(price&&price[res]>p[res])return (price[res]-p[res])+' more '+res+' for '+age+'.'
    return {food:'Keep villagers and troops in training.',wood:'Save wood for houses and troops.',
      gold:'Save gold for upgrades and troops.',stone:'Save stone for walls or a castle.'}[res]
  }
  const priorities=['food','wood','gold','stone'].filter(r=>shortage(r)>0)
  // Emergency shortages first. Otherwise prefer an unstaffed resource,
  // then the biggest shortfall. Never send the only worker back and forth.
  const priority=r=>shortage(r)+(assigned[r]?0:10)+
    (r==='food'&&p.food<worker.food||r==='wood'&&p.wood<houseCost?20:0)
  priorities.sort((a,b)=>priority(b)-priority(a))
  const resource=priorities[0]
  if(idle&&resource)return gather(resource,shortage(resource),reason(resource))
  if(idle)return tip('idle','idle',idle+' idle villager'+(idle===1?'':'s'),
    'Right-click berries or a tree to start gathering.','idle')
  if(resource&&assigned[resource]===0)return gather(resource,shortage(resource),reason(resource))
  if(canTrain&&workers.length+town.garrison.length<8)return train()
  if(resource)return gather(resource,shortage(resource),reason(resource))
  if(p.twins&&!projects.length){
    for(let n=2;n<=p.age;n++){
      if(p.paths[n]==null||p.twins[n]!=null)continue
      if(covers(p,cost(p,landmarkType(n,1-p.paths[n]))))return tip('pair-'+n,'age',
        'Pair Age '+ages[n]+' landmarks','Build the other landmark for a Davis promotion.','age')
    }
  }
  if(canTrain&&workers.length+town.garrison.length<8+4*p.age)return train()
  if(workers.length>=8&&p.wood>=cost(p,'barracks').wood&&
    !own.some(e=>['barracks','range','stable','school'].includes(e.type)))
    return tip('barracks','home','Start training troops',
      'Choose Military and place a Barracks to train spearmen.','build')
  return null
}
