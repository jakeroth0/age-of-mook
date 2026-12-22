// Local advice for one player. It reads their own economy and whatever their
// own fog shows, never a hidden rival, and changes nothing in the match. A
// suggestion can carry the ordinary orders that carry it out. Only a click or
// a tap ever sends them.
import {buildSite,cost,TYPES,POP_LIMIT} from './sim.js'
import {QUEUE_LIMIT} from './queue-limit.js'
import {isLandmark,landmarkType,landmarkInfo,conquestSite} from './landmarks.js'
import {RESEARCH} from './paths.js'
import {researchError} from './progression.js'
import {capacity} from './defenses.js'
import {monkSite,nearestRivalSite,siteRadius,siteGold} from './sites.js'
import {GATHER_RADIUS} from './economy.js'
import {split,villagerGoal,survey,roads,larder,farmPlan,armed,unsafe,agePrice,savings,canSpend,isIdle,harvestFor,putToWork,
  hire,buildPlan,resumePlan,isHousing,headroom,housing,strength,watched,apart,cell} from './town-plan.js'

const ages=['','I','II','III']
const source={food:'berries or deer',gold:'a gold vein'}
const tip=(id,resource,title,detail,action)=>({id,resource,title,detail,action})
const covers=(p,price)=>Object.entries(price).every(([key,n])=>p[key]>=n)

function workforce(own,p){
  const workers=own.filter(e=>e.type==='worker')
  const assigned={food:0,gold:0}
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
  const needed=split(available)
  const pending=own.filter(e=>e.progress<1)
  const house=pending.find(e=>e.type==='house'||(e.type==='mill'&&p.faction==='husky'))
  const houseCost=cost(p,'house').food
  const needsHouse=p.cap-p.pop-p.reserved<=headroom(own)&&p.cap<POP_LIMIT
  return {workers,assigned,builders,idle,available,needed,pending,house,houseCost,needsHouse}
}

const mine=(g,p)=>g.entities.filter(e=>e.p===p.id&&e.hp>0&&!e.sheltered)

// Every lesson that applies right now, most useful first. The orders for one
// come later, from the same state.
function* lessons(g,p){
  const own=mine(g,p)
  const town=own.find(e=>e.type==='keep'&&e.progress===1)
  if(!town)return
  const {workers,assigned,builders,idle,available,needed,pending,house,houseCost,needsHouse}=workforce(own,p)
  const room=p.cap-p.pop-p.reserved
  const worker=cost(p,'worker')
  const train=()=>tip('train-worker','home','Train a villager',
    'Choose Villager at the Town Center for '+worker.food+' food.','town')
  const canTrain=room>0&&!town.queue.length&&!town.stun&&covers(p,worker)
  if(!available){
    if(canTrain&&workers.length<8)yield train()
    return
  }

  // The same advice survives selecting an idle worker. Reassigning a
  // villager cannot move the target counts, only training and losses do.
  const gather=(res,n,why)=>{
    const count=Math.min(idle||available-assigned[res],Math.max(1,n))
    return {...tip('gather-'+res,res,'Send '+count+' more to '+res,
      'Right-click '+source[res]+'. '+why,idle?'idle':'gather'),count,why}
  }
  if(needsHouse){
    if(house&&!builders.has(house.id))yield tip('resume-house','pop','Finish housing',
      'Right-click the unfinished '+(house.type==='mill'?'mill':'house')+' with a villager.','build')
    if(!house){
      if(p.food>=houseCost)yield tip('house','pop',room<=0?'Population full':'Build a house',
        'Choose House for '+houseCost+' food. Place it on clear ground.','build')
      else if(assigned.food<Math.min(available,2))yield gather('food',2-assigned.food,
        'You need '+(houseCost-p.food)+' more food for a house.')
    }
  }

  // A second Davis landmark can be built alongside the next age. Match
  // each foundation by its destination age, not just by the clan.
  const projects=pending.filter(e=>isLandmark(e.type))
  const stalled=projects.find(e=>!builders.has(e.id))
  if(stalled)yield tip('resume-landmark','age','Finish your landmark',
    'Right-click the unfinished landmark with a villager to resume work.','build')
  const next=p.age+1,age='Age '+ages[next]
  const job=next===2?'age':'age'+next
  const advancing=projects.some(e=>landmarkInfo(p.faction,e.type).age===next)||
    town.queue.some(q=>q.type===job)
  const price=next<=3&&!advancing?cost(p,g.landmarks?landmarkType(next):job):null
  if(price&&covers(p,price)&&(g.landmarks||town.queue.length<QUEUE_LIMIT)){
    const spend=price.food+' food and '+price.gold+' gold.'
    yield tip('advance-'+next,'age','Ready for '+age,
      (g.landmarks?'Choose a landmark and place it. ':'Choose an age path at the Town Center. ')+spend,
      g.landmarks?'age':'town')
  }

  const shortage=res=>needed[res]-assigned[res]
  const reason=res=>{
    if(price&&price[res]>p[res])return (price[res]-p[res])+' more '+res+' for '+age+'.'
    return {food:'Keep villagers and troops in training.',
      gold:'Save gold for upgrades and troops.'}[res]
  }
  const priorities=['food','gold'].filter(r=>shortage(r)>0)
  // Emergency shortages first. Otherwise prefer an unstaffed resource,
  // then the biggest shortfall. Never send the only worker back and forth.
  const priority=r=>shortage(r)+(assigned[r]?0:10)+
    (r==='food'&&p.food<worker.food?20:0)
  priorities.sort((a,b)=>priority(b)-priority(a))
  const resource=priorities[0]
  if(idle&&resource)yield gather(resource,shortage(resource),reason(resource))
  if(idle)yield tip('idle','idle',idle+' idle villager'+(idle===1?'':'s'),
    'Right-click berries or a gold vein to start gathering.','idle')
  if(resource&&assigned[resource]===0)yield gather(resource,shortage(resource),reason(resource))
  if(canTrain&&workers.length+town.garrison.length<8)yield train()
  if(resource)yield gather(resource,shortage(resource),reason(resource))
  if(p.twins&&!projects.length){
    for(let n=2;n<=p.age;n++){
      if(p.paths[n]==null||p.twins[n]!=null)continue
      if(covers(p,cost(p,landmarkType(n,1-p.paths[n]))))yield tip('pair-'+n,'age',
        'Pair Age '+ages[n]+' landmarks','Build the other landmark for a Davis promotion.','age')
    }
  }
  if(canTrain&&workers.length+town.garrison.length<villagerGoal(p.age))yield train()
  if(workers.length>=8&&covers(p,cost(p,'barracks'))&&
    !own.some(e=>['barracks','range','stable','school'].includes(e.type)))
    yield tip('barracks','home','Start training troops',
      'Choose Military and place a Barracks to train spearmen.','build')
}

export function coachAdvice(g,p){
  if(!p||p.dead||g.winner!==null)return null
  return lessons(g,p).next().value||null
}

// What this player has seen so far. Fog hides a rival again, but anybody would
// remember their riders and where their barracks stood. Local to one battle.
export const createMemory=()=>({units:new Map(),sites:new Map(),wards:new Map(),danger:[]})
export function remember(memory,s){
  const {g,fog}=s
  // Losing a scout or a monk says the spot is dangerous, whoever did it.
  const wards=new Map([...s.scouts,...s.monks].map(e=>[e.id,{x:e.x,y:e.y,scout:e.type==='scout'}]))
  for(const [id,at] of memory.wards)if(!wards.has(id))memory.danger.push({...at,r:11,until:g.tick+1800})
  memory.wards=wards
  memory.danger=memory.danger.filter(a=>a.until>g.tick)
  for(const e of s.foes)memory.units.set(e.id,{type:e.variant||e.type,x:e.x,y:e.y,tick:g.tick})
  for(const [id,row] of memory.units)if(g.tick-row.tick>1200)memory.units.delete(id)
  const standing=new Set(s.foeSites.map(e=>e.id))
  for(const [id,row] of memory.sites)
    if(g.players[row.p].dead||!standing.has(id)&&fog[cell(row)]===2)memory.sites.delete(id)
  for(const e of s.foeSites)memory.sites.set(e.id,{type:e.type,x:e.x,y:e.y,p:e.p,done:e.progress===1})
  return memory
}

const names={spear:'spearmen',guard:'guards',archer:'archers',crossbow:'crossbows',rider:'riders',
  siege:'catapults',ram:'rams',behemoth:'Quakehorn',planeswalker:'Planeswalkers',monk:'monks'}
const one={spear:'spearman',guard:'guard',archer:'archer',crossbow:'crossbow',rider:'rider',siege:'catapult',ram:'ram'}
const icons={spear:'Sword',guard:'Shield',archer:'BowArrow',crossbow:'BowArrow',rider:'Swords',siege:'Target',ram:'Hammer'}
// Damage bonuses from the simulation, as a guide to who should fight whom.
const beats={
  spear:{rider:3.5},
  archer:{spear:2},
  rider:{archer:2,crossbow:2,planeswalker:2,siege:2,ram:2,behemoth:2},
  crossbow:{guard:2,behemoth:2},
  guard:{spear:1.4,archer:1.4},
  siege:{archer:2,crossbow:2,planeswalker:2}
}
const trainers={spear:'barracks',guard:'barracks',archer:'range',crossbow:'range',rider:'stable',siege:'workshop',ram:'workshop'}
const places={barracks:'a barracks',range:'an archery range',stable:'a stable',workshop:'a workshop',school:'a Military School'}
const title=type=>isLandmark(type)?'landmark':TYPES[type].name.toLowerCase().replace('town center','Town Center')
const many=(n,type)=>n+' '+(n===1?one[type]:names[type])
const capital=text=>text[0].toUpperCase()+text.slice(1)
const middle=list=>({x:list.reduce((n,e)=>n+e.x,0)/list.length,y:list.reduce((n,e)=>n+e.y,0)/list.length})
const canReach=(s,at)=>{
  const steps=roads(s),x=Math.floor(at.x),y=Math.floor(at.y)
  for(let r=0;r<4;r++)for(let dy=-r;dy<=r;dy++)for(let dx=-r;dx<=r;dx++)
    if(x+dx>=0&&y+dy>=0&&x+dx<80&&y+dy<80&&steps[x+dx+80*(y+dy)]>=0)return true
  return false
}

// Ticks before the same subject comes up again once it has been acted on.
// Orders need time to arrive and to show an effect.
const pauses={scout:300,gather:300,expand:400,monk:900,site:150,relic:200,attack:150,defend:40,shelter:80,release:50,
  house:80,idle:30,barracks:100,production:150,station:300,upgrade:100,contest:60}

// What all of it costs, so nobody has to guess before they tap.
function bill(p,orders){
  const sum={food:0,gold:0}
  for(const o of orders)if(o.kind==='build'||o.kind==='train')
    for(const [r,n] of Object.entries(cost(p,o.type)))if(r in sum)sum[r]+=n
  return sum
}

// With enemies in town, the errands can wait.
const pressing=new Set(['defend','shelter','contest','house','resume-house','idle','barracks','troops'])

// Enemy soldiers in sight, close to town or to something of ours just hit.
function raid(s){
  const hit=[...s.workers,...s.buildings].filter(e=>s.g.tick-e.hurt<40)
  const near=s.foes.filter(e=>armed(e)&&(apart(e,s.home)<13||hit.some(v=>apart(e,v)<9)))
  if(!near.length)return null
  near.sort((a,b)=>apart(a,s.home)-apart(b,s.home)||a.id-b.id)
  const group=near.filter(e=>apart(e,near[0])<8)
  return {group,...middle(group),villagers:hit.some(e=>e.type==='worker')}
}

// The best few suggestions, most urgent first, each with a short reason and the
// exact orders that carry it out. They cost no more than the player has, spend
// nothing that is nearly enough for the next age, and use only what is in
// sight. With `auto` on, they leave out the work that Auto-help already does.
// Pass a plan's `from` as `only` to work out that one again, right before it is
// carried out. `troop` is the soldier already on offer. It stays the answer for
// as long as it can be trained, so nobody taps archers and gets guards.
export function coachPlans(g,p,{limit=3,only,skip=()=>false,auto=false,memory=createMemory(),view,troop}={}){
  if(!p||p.dead||g.winner!==null)return []
  const s=view||survey(g,p),taught=new Map(),makers=[]
  s.avoid=memory.danger
  for(const t of lessons(g,p))if(!taught.has(t.id))taught.set(t.id,t)
  const lesson=(id,make)=>{if(taught.has(id))makers.push([id,()=>{const plan=make(taught.get(id));return plan&&{...taught.get(id),...plan}}])}
  const plan=(id,make)=>makers.push([id,make])
  const army=s.soldiers.filter(e=>!e.stun)
  const free=army.filter(e=>!e.order&&!e.pending?.length&&!e.foe&&!(g.tick-e.hurt<50))
  const attack=raid(s)
  const ready=b=>b.progress===1&&!b.stun

  // Trouble at home.
  if(attack){
    // Soldiers only pick a fight by themselves when it is right beside them.
    const there=e=>e.foe||apart(e,attack)<4.5||e.order?.kind==='attackMove'&&apart(e.order,attack)<9||
      e.order?.kind==='attack'&&attack.group.some(f=>f.id===e.order.target)
    const able=army.filter(e=>e.variant!=='ram'),away=able.filter(e=>!there(e))
    const threat=strength(attack.group),guard=s.keep&&apart(s.keep,attack)<8?36:0
    const strong=able.length>0&&strength(able)+guard>=.5*threat
    const n=attack.group.length,who=n+(n===1?' enemy ':' enemies ')
    const defend=()=>away.length&&(attack.villagers||strength(able.filter(there))+guard<1.5*threat)?{
      id:'defend',icon:'Swords',resource:'army',title:attack.villagers?'Defend your villagers':'Defend your town',
      why:who+'nearby',detail:who+'close to town. Send every free soldier to meet them.',
      label:'Send '+away.length,orders:[{kind:'attackMove',ids:away.map(e=>e.id),x:attack.x,y:attack.y}],
      point:attack,sound:'attack',done:away.length===1?'Soldier on the way':away.length+' soldiers on the way',urgent:true
    }:null
    const shelter=()=>{
      const tc=s.keep
      if(!tc||tc.progress<1)return null
      const beds=capacity-tc.garrison.length-s.workers.filter(w=>w.order?.kind==='shelter').length
      // Once they have run out of targets by the walls, they turn on the fields.
      const reach=apart(attack,tc)<8?15:10
      const exposed=s.workers.filter(w=>w.order?.kind!=='shelter'&&apart(w,tc)<12&&attack.group.some(e=>apart(e,w)<reach))
        .sort((a,b)=>apart(a,tc)-apart(b,tc)||a.id-b.id).slice(0,Math.max(0,beds))
      return exposed.length?{
        id:'shelter',icon:'Shield',resource:'home',title:'Shelter villagers',
        why:who+'nearby. '+exposed.length+' can hide',
        detail:who+'close to town. The Town Center protects '+capacity+' villagers and fires back harder.',
        label:'Take cover',orders:[{kind:'target',ids:exposed.map(w=>w.id),target:tc.id}],
        point:tc,done:'Villagers taking cover',urgent:true
      }:null
    }
    if(!strong)plan('shelter',shelter)
    plan('defend',defend)
  }else if(s.keep?.garrison.length&&g.tick-(s.keep.hurt??-99)>35)plan('release',()=>({
    id:'release',icon:'Pickaxe',resource:'home',title:'Back to work',why:'The coast is clear',
    detail:'No enemies in sight. Send '+s.keep.garrison.length+' sheltered villagers back to their jobs.',
    label:'All out',orders:[{kind:'unload',id:s.keep.id}],point:s.keep,sound:'tap',done:'Everybody back to work',urgent:true
  }))

  // A rival countdown ends the match. Site owners and clocks are public.
  const race=g.races?.find(r=>g.players[r.pid].team!==p.team)
  if(race&&army.length>=3)plan('contest',()=>{
    const target=race.kind==='sites'?nearestRivalSite(g,p,g.players[race.pid].team):
      [...memory.sites.values()].find(b=>b.type==='monument'&&b.p===race.pid)
    if(!target||!canReach(s,target))return null
    const going=army.filter(e=>!(apart(e,target)<8||e.order&&apart(e.order,target)<8))
    if(going.length<3)return null
    const left=Math.max(0,Math.ceil((1200+race.since-g.tick)/10))
    return {
      id:'contest',icon:'Trophy',resource:'army',title:race.kind==='sites'?'Break their hold':'Destroy the Monument',
      why:'They win in '+left+' seconds',detail:'They win in '+left+' seconds. '+(race.kind==='sites'?
        'Hold any one of their Sacred Sites for five seconds to stop it.':'Bring the whole army and any siege.'),
      label:'Send '+going.length,orders:[{kind:'attackMove',ids:going.map(e=>e.id),x:target.x,y:target.y}],
      point:target,sound:'attack',done:'Army on the way',urgent:true
    }
  })

  // With a first squad at home and enough villagers, the next age is worth
  // more than another recruit. Only spend what is left over beside its price.
  const age=!attack&&s.workers.length>=(p.age===1?10:14)&&army.length>=(p.age===1?5:9)?agePrice(s):null
  const spare=type=>canSpend(s,cost(p,type))
  const extra=(price,n=1)=>canSpend(s,price,n)&&(!age||['food','gold'].every(r=>!price[r]||p[r]-age[r]>=price[r]*n))

  // Housing, unfinished work, idle hands and an idle Town Center.
  const {room}=housing(s)
  const finish=(t,site,hands)=>{
    const made=site&&!unsafe(s,site,8)&&resumePlan(s,site,{hands})
    return made?{icon:'Hammer',title:'Finish the '+title(site.type),why:'Nobody is building it',
      detail:'Nobody is building it. '+(made.crew.length===1?'One villager can go back to it.':made.crew.length+' villagers can go back to it.'),
      label:'Send '+(made.crew.length===1?'one':made.crew.length),orders:made.orders,point:site,done:'Building again'}:null
  }
  const undone=auto?[]:s.buildings.filter(b=>b.progress<1&&!s.builders.has(b.id)&&watched(s,b))
  if(!auto){
    lesson('resume-house',t=>finish(t,undone.find(b=>isHousing(p,b)),1))
    lesson('house',()=>{
      const made=spare('house')&&buildPlan(s,'house')
      const why=room<=0?'Population is full':'Only '+room+(room===1?' slot left':' slots left')
      return made?{icon:'House',title:'Build a house',why,detail:why+'. Each house adds 8, up to 200.',
        label:'Build it',orders:made.orders,point:made.site,done:'House started'}:null
    })
  }
  lesson('resume-landmark',t=>finish(t,undone.find(b=>isLandmark(b.type)),3))
  for(const site of undone){
    if(isHousing(p,site)||isLandmark(site.type)||TYPES[site.type].radius<.6)continue
    const id='resume-'+site.type
    plan(id,()=>{
      const made=finish(null,site,site.type==='farm'?1:2)
      return made&&{id,resource:'idle',...made}
    })
  }
  const hands=s.workers.filter(isIdle)
  if(hands.length&&!auto)plan('idle',()=>{
    const {sent,orders}=putToWork({...s,load:new Map(s.load)},hands),n=sent.food+sent.gold
    if(!n)return null
    const where=['food','gold'].filter(r=>sent[r]).map(r=>sent[r]+' to '+r).join(', ')
    return {id:'idle',icon:'Pickaxe',resource:'idle',title:n===1?'Put a villager to work':'Put '+n+' villagers to work',
      why:where,detail:(n===1?'One villager is':n+' villagers are')+' standing idle. This sends '+where+'.',
      label:'Send '+(n===1?'one':n),orders,point:g.ids[orders[0].target],done:capital(where)}
  })
  if(!auto)lesson('train-worker',()=>{
    const price=cost(p,'worker'),kept=savings(s)
    const force=s.workers.length+s.keep.garrison.length
    const n=Math.min(3,room,Math.max(1,villagerGoal(p.age)-force),Math.floor((p.food-(kept?.food||0))/Math.max(1,price.food)))
    return n>0?{icon:'UserRound',title:n===1?'Train a villager':'Train '+n+' villagers',why:'Your Town Center is idle',
      detail:'Your Town Center is idle and there is room for more.',
      label:'Train',orders:Array.from({length:n},()=>({kind:'train',id:s.keep.id,type:'worker'})),
      sound:'train',done:n===1?'Villager on the way':n+' villagers on the way'}:null
  })
  for(const n of [2,3])lesson('advance-'+n,()=>({icon:'Castle',title:'Advance to Age '+ages[n],
    why:g.landmarks?'Pick a landmark to build':'Pick your clan path',
    detail:g.landmarks?'Pick a landmark and your villagers start it near home.':'Pick your clan path at the Town Center.',
    price:cost(p,g.landmarks?landmarkType(n):n===2?'age':'age3'),label:'Choose',open:'age',orders:[]}))

  // First soldiers, then eyes on the map.
  lesson('barracks',()=>{
    const made=spare('barracks')&&buildPlan(s,'barracks',{hands:2})
    return made?{icon:'Swords',title:'Build a barracks',why:'Start training spearmen',detail:'You need soldiers soon. A barracks trains spearmen.',
      label:'Build it',orders:made.orders,point:made.site,done:'Barracks started'}:null
  })
  const rider=s.scouts.find(e=>!e.order&&!e.pending?.length&&!e.foe)
  if(rider)plan('scout',()=>{
    const legs=patrolRoute(s,rider,memory)
    return legs.length?{id:'scout',icon:'Compass',resource:'army',title:'Scout the map',why:'Find gold, relics and enemies',
      detail:'Your scout is waiting. The next gold vein lies just outside your sight.',
      label:'Explore',orders:legs.map((at,i)=>({kind:'move',ids:[rider.id],x:at.x,y:at.y,...(i?{append:true}:{})})),
      point:legs[0],done:'Scout exploring'}:null
  })

  // The first vein is small. Move on before the miners stand idle.
  const veins=goldOutlook(s)
  if(veins.next)plan('expand',()=>expand(s,veins,spare('mine')))
  const lost=!memory.sites.size&&army.length>=4,dry=veins.low&&!veins.next
  if(!s.scouts.length&&(lost||dry)&&room>0)plan('new-scout',()=>{
    const tc=s.keep
    if(!tc||!ready(tc)||tc.queue.length>1||tc.queue.some(q=>q.type==='scout')||!extra(cost(p,'scout')))return null
    return {id:'new-scout',icon:'Compass',resource:'home',title:'Train a scout',why:dry?'Find your next gold vein':'You have not found the enemy yet',
      detail:dry?'Gold at home is running out and you know of no other vein. A scout finds one quickly.':
        'You lost your scout before finding the enemy. Train another at the Town Center.',
      label:'Train',orders:[{kind:'train',id:tc.id,type:'scout'}],point:tc,sound:'train',done:'Scout in training',rest:600}
  })

  // A strong army at rest with somewhere to go.
  const crowd=6+2*p.age
  if(free.length>=crowd&&!attack)plan('attack',()=>{
    const target=weakest(s,free,memory),fell=memory.danger.findLast(a=>a.scout)
    if(!target)return fell&&!memory.sites.size&&canReach(s,fell)?{id:'attack',icon:'Swords',resource:'army',title:'March with '+free.length+' soldiers',
      why:'Your scout was lost there',detail:'Your scout was lost there, so the enemy cannot be far.',
      label:'March',orders:[{kind:'attackMove',ids:free.map(e=>e.id),x:fell.x,y:fell.y}],point:fell,sound:'attack',done:'Army on the march'}:null
    return {id:'attack',icon:'Swords',resource:'army',title:'Attack with '+free.length+' soldiers',
      why:capital(title(target.type))+' in reach',
      detail:'You scouted their '+title(target.type)+' and outnumber what you saw there.',
      label:'Attack',orders:[{kind:'attackMove',ids:free.map(e=>e.id),x:target.x,y:target.y}],
      point:target,sound:'attack',done:'Attacking the '+title(target.type)}
  })

  // Shift villagers when one resource runs dry while the other piles up.
  // Small swings correct themselves as the next villagers arrive.
  for(const res of ['food','gold']){
    const other=res==='food'?'gold':'food',crew=s.gathering[other]
    if(crew<2||p[res]>=180||!(s.gathering[res]===0||p[other]>=250&&p[other]>=3*p[res]))continue
    plan('gather-'+res,()=>{
      const orders=reassign(s,res,Math.min(3,Math.floor(crew/2))),n=orders.reduce((sum,o)=>sum+o.ids.length,0)
      return n?{id:'gather-'+res,resource:res,icon:res==='food'?'Wheat':'Coins',title:'Move '+n+' to '+res,
        why:s.gathering[res]?'Low on '+res+', plenty of '+other:'Nobody gathers '+res,
        detail:s.gathering[res]?'You are low on '+res+' with '+Math.floor(p[other])+' '+other+' to spare.':'Nobody is gathering '+res+'.',
        label:'Move '+(n===1?'one':n),orders,point:g.ids[orders[0].target],done:n+' on the way to '+res}:null
    })
  }
  // Wild food runs out in the end. Fields are paid in gold and never do.
  if(s.farms.length<Math.min(16,Math.ceil(s.workers.length*.7)))plan('farm',()=>{
    const wild=larder(s),low=p.food<200&&p.gold>=250
    if(wild>300&&!(low&&s.workers.length>=12&&wild<900))return null
    const n=Math.min(3,Math.floor((p.gold-(savings(s)?.gold||0)-(age?.gold||0))/cost(p,'farm').gold))
    const spareGold=p.gold>=250||s.gathering.gold>split(s.workers.length).gold
    const made=n>0&&farmPlan(s,n,{from:w=>!w.order||w.order.source!=='farm'&&(w.order.resource==='food'||spareGold)})
    if(!made)return null
    const k=made.orders.length
    return {id:'farm',icon:'Wheat',resource:'food',title:k===1?'Plant a farm':'Plant '+k+' farms',
      why:wild>300?'Low on food, plenty of gold':wild?'Food near home is running out':'No wild food left near home',
      detail:(wild?'Food near home is running out.':'No wild food left near home.')+' A farm never does, and keeps one villager busy.',
      label:'Plant',orders:made.orders,point:made.site,done:k===1?'Farm started':k+' farms started',rest:100}
  })

  // Monks turn relics into gold and Sacred Sites into a win.
  const monk=s.monks.find(e=>!e.order&&!e.pending?.length&&!e.carrying)
  const relics=s.relics.filter(e=>canReach(s,e)&&!unsafe(s,e))
    .sort((a,b)=>apart(a,s.home)-apart(b,s.home)||a.id-b.id).slice(0,4)
  const shrine=g.objectives&&g.sites?monkSite(g,p,monk||s.home):null
  const site=shrine&&canReach(s,shrine)&&!unsafe(s,shrine)?shrine:null
  if(monk&&relics.length)plan('relic',()=>({id:'relic',icon:'Sparkles',resource:'army',
    title:relics.length===1?'Fetch the relic':'Fetch '+relics.length+' relics',why:'Each earns 1 gold a second',
    detail:'A relic earns 1 gold every second once a monk carries it home.',label:'Send a monk',
    orders:relics.map((e,i)=>({kind:'target',ids:[monk.id],target:e.id,...(i?{append:true}:{})})),point:relics[0],done:'Monk on the way'}))
  if(monk&&site&&apart(monk,site)>siteRadius*.6)plan('site',()=>({id:'site',icon:'Trophy',resource:'army',title:'Claim a Sacred Site',
    why:'It pays '+siteGold+' gold a second',detail:'A monk claims it in five seconds. It pays '+siteGold+' gold a second. Hold all three to win.',
    label:'Send a monk',orders:[{kind:'move',ids:[monk.id],x:site.x,y:site.y}],point:site,done:'Monk on the way'}))

  // Troops that answer what the enemy fields, then more places to train them.
  const seen={}
  for(const {type} of memory.units.values())if(armed({type}))seen[type]=(seen[type]||0)+1
  const own={}
  for(const e of army)own[e.variant||e.type]=(own[e.variant||e.type]||0)+1
  const answer=type=>Object.entries(beats[type]||{}).reduce((n,[foe,x])=>n+(seen[foe]||0)*x,0)
  const against=type=>Object.keys(beats[type]||{}).filter(foe=>seen[foe]).sort((a,b)=>seen[b]-seen[a])[0]
  const kinds=Object.keys(trainers).filter(type=>!(TYPES[type].minAge>p.age)&&(type!=='siege'||p.age>=2))
  const worth=type=>answer(type)*3-(own[type]||0)*(['siege','ram'].includes(type)?4:1)+(type==='siege'||type==='ram'?-3:0)
  plan('troops',()=>{
    const idleSites=s.buildings.filter(b=>ready(b)&&!b.queue.length&&Object.values(trainers).includes(b.type))
    if(!idleSites.length||room<=0)return null
    // One tap should be worth it. Wait for a proper batch unless there is a
    // fight on, or no room for more.
    const engine=type=>type==='siege'||type==='ram'
    const batch=type=>engine(type)||attack?1:Math.min(room,p.age===1?2:3)
    const type=kinds.filter(t=>idleSites.some(b=>b.type===trainers[t])&&extra(cost(p,t),batch(t)))
      .sort((a,b)=>(b===troop)-(a===troop)||worth(b)-worth(a)||kinds.indexOf(a)-kinds.indexOf(b))[0]
    if(!type)return null
    const sites=idleSites.filter(b=>b.type===trainers[type]),price=cost(p,type)
    let n=Math.min(room,engine(type)?1:p.age===1?4:6)
    while(n>1&&!extra(price,n))n--
    const foe=against(type)
    return {id:'troops',troop:type,icon:icons[type],resource:'army',title:'Train '+many(n,type),
      why:foe?'Good against '+names[foe]:'Your '+title(sites[0].type)+' is idle',
      detail:foe?capital(names[type])+' beat the '+names[foe]+' you have seen.':
        'Your '+title(sites[0].type)+' is idle and you can afford more soldiers.',
      label:'Train',orders:Array.from({length:n},(_,i)=>({kind:'train',id:sites[i%sites.length].id,type})),
      point:sites[0],sound:'train',done:many(n,type)+' in training'}
  })
  if(p.age>=2&&!s.monks.length&&(relics.length||site))plan('monk',()=>{
    const from=s.buildings.filter(b=>ready(b)&&b.queue.length<2&&['keep','monastery'].includes(b.type))
    const paid=s.buildings.some(b=>b.queue?.some(q=>q.type==='monk'))
    const host=from.sort((a,b)=>a.queue.length-b.queue.length||a.id-b.id)[0]
    return host&&!paid&&room>0&&spare('monk')?{id:'monk',icon:'Sparkles',resource:'home',title:'Train a monk',
      why:relics.length?'A relic is waiting for you':'Claim the Sacred Sites',
      detail:relics.length?'A monk can carry the relic you found home for 1 gold every second.':'Only a monk can claim a Sacred Site.',
      label:'Train',orders:[{kind:'train',id:host.id,type:'monk'}],point:host,sound:'train',done:'Monk in training'}:null
  })
  const military=s.buildings.filter(b=>Object.values(trainers).includes(b.type)||b.type==='school')
  if(military.length&&s.workers.length>=9)plan('production',()=>{
    if(military.length>=[0,2,4,7][p.age]||military.some(b=>b.progress<1))return null
    const busy=military.every(b=>b.type==='school'||b.queue.length)
    const has=type=>military.some(b=>b.type===type)
    const missing=[...new Set(kinds.slice().sort((a,b)=>answer(b)-answer(a)).map(type=>trainers[type]))].filter(type=>!has(type))
    const schools=p.faction==='mooks'&&military.filter(b=>b.type==='school').length<=p.age
    const type=schools&&!has('school')?'school':missing.find(type=>type!=='workshop'||p.age>=2)||(schools?'school':busy?military[0].type:null)
    if(!type||!extra(cost(p,type)))return null
    const price=cost(p,type)
    if(!busy&&!['food','gold'].every(r=>p[r]>=price[r]+150))return null
    const made=buildPlan(s,type,{hands:2})
    if(!made)return null
    const unit=kinds.find(t=>trainers[t]===type&&answer(t))||kinds.find(t=>trainers[t]===type),foe=unit&&against(unit)
    return {id:'build-'+type,icon:'Hammer',resource:'army',title:'Build '+places[type],short:'Build a '+(type==='range'||type==='school'?type:title(type)),
      why:type==='school'?'It trains free soldiers':foe?capital(names[unit])+' beat their '+names[foe]:has(type)?'Your army trains faster':'Adds '+names[unit]+' to your army',
      detail:type==='school'?'A Military School keeps training soldiers for free.':'More places to train means a bigger army sooner.',
      label:'Build it',orders:made.orders,point:made.site,done:capital(places[type].replace(/^an? /,''))+' started'}
  })
  for(const n of [2,3])lesson('pair-'+n,()=>({icon:'Castle',short:'Pair Age '+ages[n],why:'Pairs promote your army',
    price:cost(p,landmarkType(n,1-p.paths[n])),label:'Choose',open:'age',orders:[]}))

  // Put a pile of resources to use.
  plan('station',()=>station(s,type=>extra(cost(p,type))))
  if(p.food>=300&&p.gold>=200)plan('upgrade',()=>upgrade(s,own,type=>extra(cost(p,type))))

  const out=[],used=new Set()
  for(const [id,make] of makers){
    if(out.length>=limit)break
    if(only&&id!==only||attack&&!pressing.has(id)||skip(id))continue
    const made=make()
    // A maker can settle on a more specific subject, such as which building.
    if(!made||used.has(made.id)||skip(made.id))continue
    used.add(made.id)
    out.push({from:id,urgent:false,sound:'march',price:bill(p,made.orders),rest:pauses[id]??pauses[id.split('-')[0]]??60,...made})
  }
  return out
}

// Move from the larger group only. Farmers and builders keep their places.
function reassign(s,resource,count){
  const other=resource==='food'?'gold':'food',view={...s,load:new Map(s.load)},groups=new Map()
  const crew=s.workers.filter(w=>w.order?.kind==='gather'&&w.order.resource===other&&!w.pending?.length&&w.order.source!=='farm')
  const options=crew.map(w=>({w,node:harvestFor(view,w,resource)})).filter(o=>o.node)
    .sort((a,b)=>apart(a.w,a.node)-apart(b.w,b.node)||a.w.id-b.w.id).slice(0,count)
  for(const {w,node} of options){
    if(!groups.has(node.id))groups.set(node.id,[])
    groups.get(node.id).push(w.id)
  }
  return [...groups].map(([target,ids])=>({kind:'target',ids,target}))
}

// A few legs through the darkest reachable parts of the map, nearest first.
// Walk around any town that has already been found.
function patrolRoute(s,scout,memory){
  const steps=roads(s),blocks=[]
  let known=0
  for(let i=0;i<6400;i++)if(s.fog[i])known++
  if(known>4500&&memory.sites.size)return []
  for(let by=0;by<8;by++)for(let bx=0;bx<8;bx++){
    let dark=0,at=null,best=Infinity
    for(let y=by*10;y<by*10+10;y++)for(let x=bx*10;x<bx*10+10;x++){
      const i=y*80+x
      if(!s.fog[i])dark++
      const d=Math.hypot(x+.5-bx*10-5,y+.5-by*10-5)
      if(steps[i]>=0&&d<best){best=d;at={x:x+.5,y:y+.5}}
    }
    if(at&&dark>45&&![...memory.sites.values()].some(e=>apart(e,at)<13)&&!s.avoid.some(a=>apart(a,at)<a.r))blocks.push(at)
  }
  // Each stop reveals a wide circle, so skip the blocks it already covers.
  const legs=[]
  let from=scout,left=blocks
  while(legs.length<8&&left.length){
    const at=left.reduce((a,b)=>apart(b,from)<apart(a,from)?b:a)
    legs.push(at)
    from=at
    left=left.filter(b=>apart(b,at)>11)
  }
  return legs
}

// The closest known enemy building the free soldiers can expect to beat.
function weakest(s,troops,memory){
  const ours=strength(troops),options=[]
  for(const b of memory.sites.values()){
    if(TYPES[b.type].radius<.6||!canReach(s,b))continue
    const guards=[...memory.units.values()].filter(u=>s.g.tick-u.tick<900&&armed(u)&&apart(u,b)<14)
    const theirs=guards.reduce((n,u)=>{const t=TYPES[u.type];return n+Math.sqrt(t.hp*t.damage/t.delay)*1.1},0)+
      [...memory.sites.values()].filter(t=>TYPES[t.type].range&&t.done&&apart(t,b)<9)
        .reduce((n,t)=>{const {hp,damage,delay}=TYPES[t.type];return n+Math.sqrt(hp*damage/delay)},0)
    if(ours<1.25*theirs)continue
    options.push({b,score:apart(b,s.home)-(b.done&&conquestSite(s.g,{type:b.type,progress:1})?9:0)})
  }
  return options.sort((a,b)=>a.score-b.score||a.b.y-b.b.y||a.b.x-b.b.x)[0]?.b
}

// What is left within reach of town, and the best vein to move to. Everything
// comes from explored ground, so a player who never scouted hears about that
// first.
const nearby=11
function goldOutlook(s){
  const steps=roads(s),gold=s.nodes.filter(n=>n.type==='gold'&&steps[cell(n)]>=0)
  const camps=s.buildings.filter(b=>b.type==='mine')
  const served=n=>steps[cell(n)]<nearby||camps.some(b=>apart(b,n)<=GATHER_RADIUS)
  const left=gold.reduce((sum,n)=>sum+(served(n)?n.amount:0),0),low=left<900
  if(!low)return {left,low,next:null}
  let next=null,rank=Infinity
  for(const n of gold){
    if(served(n)||unsafe(s,n)||[...s.g.starts].some((at,i)=>s.g.players[i].team!==s.p.team&&!s.g.players[i].dead&&apart(at,n)<16))continue
    const amount=gold.reduce((sum,o)=>sum+(apart(o,n)<3?o.amount:0),0)
    const score=steps[cell(n)]-Math.min(8,amount/500)
    if(amount>=600&&score<rank){rank=score;next=n}
  }
  return {left,low,next}
}
function expand(s,{left,next},camp){
  const {g,p}=s,miners=s.workers.filter(w=>w.order?.kind==='gather'&&w.order.resource==='gold').length
  const crew=hire(s,next,Math.max(3,Math.min(6,miners)),{from:w=>!w.order||w.order.source!=='farm'})
  if(crew.length<2)return null
  const ids=crew.map(w=>w.id),site=camp&&buildSite(g,p.id,'mine',next.x,next.y)
  return {id:'expand',icon:'Pickaxe',resource:'gold',title:'Mine the next vein',
    why:left?'Gold at home is running out':'No gold left at home',
    detail:(left?'Gold at home is running out.':'There is no gold left at home.')+' Send '+ids.length+' to the next vein'+
      (site?' and set up a camp there.':' before the enemy takes it.'),
    label:'Send '+ids.length,orders:[site?{kind:'build',ids,type:'mine',x:next.x,y:next.y}:{kind:'target',ids,target:next.id}],
    point:next,done:'Off to the next vein'}
}

// Fifteen percent more from every villager around a busy vein or patch.
function station(s,spare){
  const {g,p}=s
  for(const [type,res] of [['mill','food'],['mine','gold']]){
    if(!spare(type)||p.food<cost(p,type).food+60||p[res]>500)continue
    const crowd=n=>s.workers.filter(w=>w.order?.kind==='gather'&&w.order.resource===res&&w.order.source!=='farm'&&
      g.ids[w.order.target]&&apart(g.ids[w.order.target],n)<=GATHER_RADIUS).length
    const covered=n=>s.buildings.some(b=>b.type===type&&apart(b,n)<=GATHER_RADIUS)
    const node=s.nodes.filter(n=>n.type===res&&n.amount>250&&!covered(n)&&!unsafe(s,n))
      .map(n=>({n,crew:crowd(n)})).filter(o=>o.crew>=3).sort((a,b)=>b.crew-a.crew||a.n.id-b.n.id)
      .find(o=>buildSite(g,p.id,type,o.n.x,o.n.y))
    if(!node)continue
    const crew=hire(s,node.n,1)
    if(!crew.length)continue
    return {id:'station-'+type,icon:type==='mill'?'Wheat':'Pickaxe',resource:res,
      title:type==='mill'?'Build a mill':'Build a mining camp',why:'15% more '+res+' from '+node.crew+' villagers',
      detail:'Villagers gather 15% more '+res+' within seven tiles of '+(type==='mill'?'a mill.':'a mining camp.'),
      label:'Build it',orders:[{kind:'build',ids:[crew[0].id],type,x:node.n.x,y:node.n.y}],point:node.n,
      done:type==='mill'?'Mill started':'Mining camp started'}
  }
  return null
}

// The research that helps the most soldiers or villagers already at work.
function upgrade(s,own,spare){
  const {g,p}=s,count=(...types)=>types.reduce((n,t)=>n+(own[t]||0),0)
  const helps={spear:count('spear','guard'),archer:count('archer','crossbow','planeswalker'),rider:count('rider'),
    siege:count('siege','ram','behemoth')*2,melee:count('spear','guard','rider'),ranged:count('archer','crossbow','planeswalker'),
    armor:s.soldiers.length*.7,plates:s.soldiers.length*.7,speed:6,food:5,gold:5,tower:2}
  let best=null,rank=2.9
  const offer=(score,b,type,name,why)=>{if(score>rank&&spare(type)){rank=score;best={b,type,name,why}}}
  for(const b of s.buildings){
    if(b.progress<1||b.stun||!b.queue||b.queue.length)continue
    for(const type of TYPES[b.type].trains){
      if(type==='tools'&&!b.upgraded){
        const res=b.type==='mill'?'food':'gold'
        const near=s.workers.filter(w=>w.order?.kind==='gather'&&w.order.resource===res&&apart(w,b)<=GATHER_RADIUS+1).length
        offer(near*1.5,b,type,'Improved Tools','Another 15% more '+res)
      }else if(RESEARCH[type]&&!researchError(g,p,type))
        offer(helps[RESEARCH[type].effect]??0,b,type,RESEARCH[type].name,RESEARCH[type].desc)
    }
  }
  if(!best){
    if(p.age<2||s.soldiers.length<6||!spare('blacksmith')||s.buildings.some(b=>b.type==='blacksmith'))return null
    const made=buildPlan(s,'blacksmith',{hands:2})
    return made&&{id:'build-blacksmith',icon:'Anvil',resource:'army',title:'Build a blacksmith',why:'Better weapons and armor',
      detail:'A blacksmith researches better weapons and armor for the whole army.',
      label:'Build it',orders:made.orders,point:made.site,done:'Blacksmith started'}
  }
  const {b,type,name,why}=best
  return {id:'research-'+type,icon:'Anvil',resource:'home',title:name,why,
    detail:why+'. Research it at your '+title(b.type)+'.',label:'Research',
    orders:[{kind:'train',id:b.id,type}],point:b,sound:'train',done:name+' started'}
}

// The crew and ground for an age landmark the player just picked.
export function landmarkPlan(g,p,type){
  return buildPlan(survey(g,p),type,{hands:3})
}
