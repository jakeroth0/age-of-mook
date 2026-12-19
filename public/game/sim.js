// Age of Mook. World state is advanced in fixed tenths of a second. No timers,
// network, DOM, or external random source can influence the outcome of a tick.
import { isCampus, campusTile, campusResources } from './campus.js'
import { scatterPosts, startTrade, runTrade } from './trade.js'
import { gatherPercent } from './economy.js'
import { normalizeTuning, counters as stockCounters } from './tuning.js'
import { resolveColors } from './colors.js'
import { createOrders } from './orders.js'

export const POP_LIMIT = 200
// Hundredths per simulation tick, before station upgrades and clan bonuses.
export const GATHER_RATES = Object.freeze({food:19,wood:17,gold:14})
const N = 80, CELLS = N * N, HZ = 10
const clamp = (x, a, b) => Math.max(a, Math.min(b, x))
const sq = x => x*x
const d2 = (a, b) => sq(a.x-b.x) + sq(a.y-b.y)
const dist = (a,b) => Math.sqrt(d2(a,b))
const cell = (x,y) => Math.floor(x) + Math.floor(y)*N
const at = a => cell(a.x,a.y)
const inside = (x,y) => x >= 0 && y >= 0 && x < N && y < N
const center = i => ({x:i%N+.5, y:Math.floor(i/N)+.5})
const snap = x => Math.round(x * 10000)/10000
const rand = s => (s.rng = (Math.imul(s.rng,1664525) + 1013904223) >>> 0)/4294967296
function closest(a, list, predicate, limit=Infinity) {
  let best
  for (const item of list) {
    const d = d2(a,item)
    if (d < limit && predicate(item)) { best=item; limit=d }
  }
  return best
}

// Reverse distance fields let a whole army route around water and structures
// together. Skip diagonally only when both orthogonal neighbors are clear.
const routeCache = new WeakMap()
const work = new Uint16Array(CELLS)
function field(s, goal) {
  let fields = routeCache.get(s)
  if (!fields) routeCache.set(s, fields = new Map())
  if (fields.has(goal)) return fields.get(goal)
  if (fields.size >= 768) fields.delete(fields.keys().next().value)
  const out = new Int16Array(CELLS).fill(-1)
  const blocked = s.blocked
  let start=0, end=0
  function push(i, distance) {
    if (!blocked[i] && out[i] === -1) { work[end++] = i; out[i] = distance }
  }
  const gx=goal%N, gy=Math.floor(goal/N)
  for (let r=0;r<N && end===0;r++) {
    for (let y=Math.max(0,gy-r);y<=Math.min(N-1,gy+r);y++) {
      for (let x=Math.max(0,gx-r);x<=Math.min(N-1,gx+r);x++) push(y*N+x,0)
    }
  }
  while(start<end) {
    const i=work[start++], d=out[i]+1
    if (i%N) push(i-1,d)
    if (i%N<N-1) push(i+1,d)
    if (i>=N) push(i-N,d)
    if (i<CELLS-N) push(i+N,d)
  }
  fields.set(goal,out)
  return out
}
function waypoint(s,u,point) {
  const here=at(u), goal=at(point)
  if (goal===here) return point
  // A short unobstructed chase has a direct shortest path. Check it before
  // allocating a full distance map for every tile a moving target visits.
  const tx=Math.floor(point.x),ty=Math.floor(point.y)
  let cx=Math.floor(u.x),cy=Math.floor(u.y)
  if(Math.abs(tx-cx)<=12 && Math.abs(ty-cy)<=12 && !s.blocked[goal]){
    let first
    while(cx!==tx || cy!==ty){
      const dx=Math.sign(tx-cx),dy=Math.sign(ty-cy),i=cy*N+cx
      if(s.blocked[i+dx+dy*N] || (dx&&dy&&(s.blocked[i+dx]||s.blocked[i+dy*N])))break
      cx+=dx;cy+=dy
      first??=cy*N+cx
    }
    if(cx===tx&&cy===ty)return first===goal?point:center(first)
  }
  const grid=field(s,goal)
  let best=here, length=grid[here], tie=Infinity
  if (length===0) return center(here)
  const x=Math.floor(u.x),y=Math.floor(u.y)
  for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++) {
    if (!inside(x+dx,y+dy)) continue
    const to=here+dx+dy*N
    if (grid[to]<0 || grid[to]>=grid[here] || grid[to]>length) continue
    if (dx && dy && (s.blocked[here+dx] || s.blocked[here+dy*N])) continue
    const score=sq(x+dx+.5-point.x) + sq(y+dy+.5-point.y)
    if (grid[to]<length || score<tie) { best=to; length=grid[to]; tie=score }
  }
  if (best===here) return null
  return best===goal ? point : center(best)
}

export const TYPES = {
  worker: {name:'Villager',kind:'unit',food:40,time:50,radius:.3,hp:45,sight:6,speed:2.35,range:.55,damage:5,delay:12},
  trader:{name:'Trader',kind:'unit',wood:60,food:30,time:90,radius:.4,hp:65,sight:7,speed:3.25,range:0,damage:0,delay:0},
  post:{name:'Trade Post',kind:'resource',radius:.85,hp:1},
  school:{name:'Military School',kind:'building',wood:150,gold:50,time:120,radius:1.5,hp:680,sight:6,trains:['spear','archer','rider','siege']},
  market:{name:'Market',kind:'building',wood:100,time:100,radius:1.5,hp:650,sight:7,trains:['trader']},
  monastery:{name:'Monastery',kind:'building',wood:140,time:110,radius:1.5,hp:725,sight:8,trains:['monk']},
  mill:{name:'Mill',kind:'building',wood:50,time:65,radius:.65,hp:380,sight:6,trains:['tools']},
  lumber:{name:'Lumber Camp',kind:'building',wood:50,time:65,radius:.65,hp:380,sight:6,trains:['tools']},
  mine:{name:'Mining Camp',kind:'building',wood:50,time:65,radius:.65,hp:380,sight:6,trains:['tools']},
  tools:{name:'Improved Tools',kind:'upgrade',food:50,gold:25,time:120,radius:0},
  age3:{name:'Age III',kind:'upgrade',food:400,gold:250,time:300,radius:0},
  monk: {name:'Monk',kind:'unit',gold:50,time:80,radius:.3,hp:65,sight:8,speed:3,range:0,damage:0,delay:0},
  scout: {name:'Scout',kind:'unit',food:55,time:70,radius:.4,hp:85,sight:14,speed:4.8,range:.6,damage:6,delay:10},
  spear: {name:'Spearman',kind:'unit',food:45,wood:15,time:55,radius:.3,hp:92,sight:7,speed:2.5,range:1.05,damage:11,delay:10},
  archer: {name:'Archer',kind:'unit',food:35,wood:30,time:60,radius:.3,hp:60,sight:8,speed:2.5,range:5.6,damage:9,delay:12},
  rider: {name:'Rider',kind:'unit',food:65,gold:25,time:75,radius:.4,hp:132,sight:8,speed:3.8,range:.65,damage:14,delay:10},
  siege: {name:'Catapult',kind:'unit',wood:95,gold:65,time:120,radius:.6,hp:108,sight:10,speed:1.8,range:9,damage:34,delay:30},
  keep:{name:'Town Center',kind:'building',radius:1.5,hp:1550,sight:14,range:6.5,damage:13,delay:10,trains:['worker','scout','age','monk','age3']},
  house:{name:'House',kind:'building',wood:55,time:55,radius:.65,hp:340,sight:5,trains:[]},
  barracks:{name:'Barracks',kind:'building',wood:120,time:90,radius:1.5,hp:710,sight:6,trains:['spear']},
  range:{name:'Archery Range',kind:'building',wood:120,time:90,radius:1.5,hp:650,sight:7,trains:['archer']},
  stable:{name:'Stable',kind:'building',wood:120,time:90,radius:1.5,hp:710,sight:6,trains:['rider']},
  workshop:{name:'Workshop',kind:'building',wood:125,gold:35,time:100,radius:1.5,hp:670,sight:6,trains:['siege']},
  tower:{name:'Watchtower',kind:'building',wood:95,gold:40,time:95,radius:.65,hp:580,sight:10,range:7,damage:15,delay:12,trains:[]},
  age:{name:'Age II',kind:'upgrade',food:200,gold:120,time:180,radius:0},
  food:{name:'Berry patch',kind:'resource',radius:.55},
  wood:{name:'Tree',kind:'resource',radius:.55},
  gold:{name:'Gold vein',kind:'resource',radius:.55},
  relic:{name:'Bud Light',kind:'resource',radius:.48,hp:1}
}
const orders=createOrders({TYPES,order,canBuild,cost,command,march,visibleFoe,contact,nearby,statsFor,face,fire,walk,acquire})
export const POWERS = {
  mooks:{name:'Sonic Burp',desc:'Blast enemies for 46 damage and stun troops for 1.5 seconds.',passive:'Bagel ovens produce 1.5 extra food per second.',cd:520,radius:4.5,damage:46,stun:15},
  burd:{name:'Fish Hook',desc:'Reel enemies into a cluster, dealing 32 damage and stunning them for 3 seconds.',passive:'Optimized fishing scripts boost all gathering by 15%.',cd:450,radius:5.5,damage:32,stun:30},
  mooch:{name:'Bear Blitz',desc:'Hurl a Chicago tackle for 72 damage in a tight area.',passive:'Troops steal up to 3 food per hit. Camels steal up to 6.',cd:550,radius:3.5,damage:72},
  salmon:{name:'Chip Chord',desc:'Shower enemies with tortilla chips for 43 damage in a wide area.',passive:'Collect your squad for 15% less food, wood and gold per unit.',cd:480,radius:5.5,damage:43},
  husky:{name:'Camera Flash',desc:'Blind enemy troops and defenses for 6 seconds.',passive:'Archers and catapults fire peanuts for 25% more damage.',cd:500,radius:5,stun:60},
  josh:{name:'Coconut Charge',desc:'Heal your units for 30 HP and grant 35% more movement speed for 8 seconds.',passive:'Villagers build 25% faster. Each house grows 1 food every 2 seconds.',cd:500,radius:6,heal:30,haste:35,duration:80}
}
// Shared stat records keep upgrades local to the owner, including when two
// players use the same clan but only one has reached Age II.
const penny={...TYPES.scout,speed:TYPES.scout.speed*1.2}
const agent={...TYPES.scout,sight:TYPES.scout.sight+3}
const mounted={...TYPES.rider,hp:TYPES.rider.hp+20}
const glasses={...TYPES.archer,range:TYPES.archer.range+1.4,sight:10}
const wizard={...TYPES.archer,damage:TYPES.archer.damage*1.25}
const boulder={...TYPES.siege,damage:TYPES.siege.damage*1.25}
// A 25% faster build rate takes four ticks for every five base work ticks.
// Each build time is divisible by five, so no fractional ticks are lost.
const heronCannon={...TYPES.siege,range:10.5,damage:53,delay:45,speed:1.45,sight:11}
const lodge=[null,TYPES.keep,{...TYPES.keep,range:7.5},{...TYPES.keep,range:8.5}]
const joshStats={
  archer:{...TYPES.archer,range:6.6},
  scout:{...TYPES.scout,damage:10},
  rider:{...TYPES.rider,hp:114,speed:4.37},
  siege:{...TYPES.siege,hp:TYPES.siege.hp+20}
}
const buildable=Object.keys(TYPES).filter(type=>TYPES[type].kind==='building' && TYPES[type].time)
for(const type of buildable){
  joshStats[type]={...TYPES[type],time:TYPES[type].time*4/5}
}
joshStats.tower.range+=1.5
const eliteStats=new WeakMap()
// Only the local skirmish editor invokes applyTuning. The network command and
// match options have no tuning path. Records are shared per immutable snapshot,
// keyed by the base record *after* clan and age bonuses, never by unit ID.
const tunedRecords=new WeakMap()
const unitFields=['hp','speed','damage','delay','range','time']
const powerFields=['cd','radius','damage','stun','heal','haste','duration']
function tunedRecord(tuning,base,key,fields) {
  let records=tunedRecords.get(tuning)
  if(!records)tunedRecords.set(tuning,records=new Map())
  if(records.has(base))return records.get(base)
  let result=base
  for(const field of fields){
    const percentage=tuning[key+'.'+field]
    if(percentage===undefined || !base[field])continue
    if(result===base)result={...base}
    const value=base[field]*percentage/100
    const whole=fields===unitFields
      ? field==='hp'||field==='time'||field==='delay'
      : field!=='radius'&&field!=='haste'
    result[field]=whole&&value>0?Math.max(1,Math.round(value)):value
  }
  if(result!==base&&fields===powerFields)result.desc=describePower(key,result)
  records.set(base,result)
  return result
}

function describePower(key,s){
  const stun=s.stun?' Stuns troops for '+s.stun/HZ+' s.':''
  switch(key){
    case 'power.mooks':return 'Blast enemies for '+s.damage+' damage.'+stun
    case 'power.burd':return 'Pull enemies together for '+s.damage+' damage.'+stun
    case 'power.mooch':return 'Tackle enemies in a tight area for '+s.damage+' damage.'
    case 'power.salmon':return 'Shower enemies with chips for '+s.damage+' damage.'
    case 'power.husky':return s.stun?'Blind enemy troops and defenses for '+s.stun/HZ+' s.':'Blind effect disabled.'
    case 'power.josh':return 'Heal your units for '+s.heal+' HP.'+
      (s.haste&&s.duration?' Gain '+s.haste+'% movement speed for '+s.duration/HZ+' s.':'')
  }
}
export function powerFor(player){
  const base=POWERS[player.faction]
  return player.tuning?tunedRecord(player.tuning,base,'power.'+player.faction,powerFields):base
}
export function statsFor(owner,type=owner.type) {
  let base=clanStats(owner,type)
  if(owner.age>=3 && base.kind==='unit' && base.damage && type!=='worker'){
    if(!eliteStats.has(base))eliteStats.set(base,{...base,damage:base.damage*1.25})
    base=eliteStats.get(base)
  }
  return owner.tuning&&base.kind==='unit'?tunedRecord(owner.tuning,base,type,unitFields):base
}

function rescale(value,from,to){
  if(value===0 || from===to)return value
  return Math.max(1,Math.round(value*to/from))
}
export function applyTuning(g,raw){
  const values=Object.freeze(normalizeTuning(raw))
  const active=Object.keys(values).length>0
  if(!active&&!g.tuning)return values
  function attach(owner){
    if(active)owner.tuning=values
    else delete owner.tuning
  }
  attach(g)
  for(const p of g.players){
    const oldPower=powerFor(p)
    attach(p)
    p.cooldown=rescale(p.cooldown,oldPower.cd,powerFor(p).cd)
  }
  for(const e of g.entities){
    if(e.p<0)continue
    if(isUnit(e)){
      const before=statsFor(e)
      const haste=e.hasteUntil>g.tick?powerFor(e).duration:0
      attach(e)
      const after=statsFor(e)
      if(e.hp>0)e.hp=rescale(e.hp,e.maxHp,after.hp)
      e.maxHp=after.hp
      e.delay=rescale(e.delay,before.delay,after.delay)
      if(haste){
        const power=powerFor(e)
        if(power.duration&&power.haste)e.hasteUntil=g.tick+rescale(e.hasteUntil-g.tick,haste,power.duration)
        else delete e.hasteUntil
      }
    }else{
      for(const q of e.queue){
        if(TYPES[q.type].kind!=='unit')continue
        const total=statsFor(g.players[e.p],q.type).time
        q.left=rescale(q.left,q.total,total)
        q.total=total
        // A refund must use the price at purchase, even if the job began
        // before the first edit. The building still has the old tuning here.
        const key=q.type+'.cost'
        if(e.tuning?.[key]!==values[key])q.paid??=cost(e,q.type)
      }
      attach(e)
    }
  }
  return values
}
function clanStats(owner,type) {
  if(owner.faction==='josh' && joshStats[type])return joshStats[type]
  if(type==='siege' && owner.faction==='mooks' && owner.age>=3)return heronCannon
  if(type==='keep' && owner.faction==='husky')return lodge[owner.age]||TYPES.keep
  if(type==='scout' && owner.faction==='mooks')return penny
  if(type==='scout' && owner.faction==='mooch')return agent
  if(type==='rider' && (owner.faction==='burd' || (owner.faction==='salmon' && owner.age>=2)))return mounted
  if(type==='archer' && owner.faction==='salmon' && owner.age>=2)return glasses
  if(type==='archer' && owner.faction==='husky')return wizard
  if(type==='siege' && owner.faction==='husky')return boulder
  return TYPES[type]
}
const resources=['food','wood','gold']
const counters={spear:'rider',rider:'archer',archer:'spear'}
const housing=e=>e.type==='house'||(e.type==='mill'&&e.faction==='husky')
const schoolTicks={spear:450,archer:500,rider:650,siege:950}
export const schoolTime=type=>schoolTicks[type]
const stationTypes=['mill','lumber','mine']
const schoolCount=(g,p)=>g.entities.filter(e=>e.p===p.id&&e.type==='school'&&e.hp>0).length
const unarmed=e=>e.type==='monk'||e.type==='trader'
const ally=(g,a,b)=>a>=0 && b>=0 && g.players[a].team===g.players[b].team
const isUnit=e=>TYPES[e.type].kind==='unit'
const isBuilding=e=>TYPES[e.type].kind==='building'
const rad=e=>TYPES[e.type].radius
const living=e=>e && e.hp>0
const roundTile=a=>Math.floor(a)+.5

export function cost(player, type) {
  const t=TYPES[type], discount=t.kind==='unit' && player.faction==='salmon' ? .85 : 1
  const result={}
  for (const r of resources) result[r]=Math.round((t[r]||0)*discount)
  if(t.kind==='unit' && player.tuning){
    const pct=player.tuning[type+'.cost']
    if(pct!==undefined)for(const r of resources)result[r]=Math.round(result[r]*pct/100)
  }
  if(player.faction==='burd'&&stationTypes.includes(type))result.wood=40
  if(player.faction==='salmon'&&type==='mill')result.wood=35
  return result
}
function enough(p,type) {
  const price=cost(p,type)
  return resources.every(r=>p[r]>=price[r])
}
function pay(p,type) {
  const price=cost(p,type)
  for (const r of resources) p[r]-=price[r]
}

function place(g,type,p,x,y,amount=0,progress=1,id=g.next++) {
  const stat=p<0 ? TYPES[type] : statsFor(g.players[p],type)
  const e={id,type,p,x,y,hp:stat.hp||amount,maxHp:stat.hp||amount}
  if (p<0) e.amount=amount
  else {
    const {faction,age}=g.players[p]
    if(g.tuning)e.tuning=g.tuning
    Object.assign(e,{faction,age,flip:false,moving:false,hit:-100,stun:0,delay:0})
    if (isUnit(e)) {
      Object.assign(e,{order:null,foe:0,pending:[]})
      if(type==='monk')Object.assign(e,{carrying:false,relicId:null})
    }
    else {
      Object.assign(e,{progress,queue:[]})
      if(type==='monastery'||type==='keep')Object.assign(e,{relics:0,stored:[]})
      if(stat.trains.includes('tools'))e.upgraded=false
      if(type==='school')Object.assign(e,{autoType:'spear',paused:false,autoLeft:schoolTicks.spear})
      if (progress<1) e.hp=Math.round(e.maxHp*.12)
      footprint(g,e,true)
    }
  }
  g.entities.push(e)
  g.ids[e.id]=e
  return e
}
function footprint(g,e,placed) {
  const r=Math.floor(rad(e))
  for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++) g.blocked[cell(e.x+dx,e.y+dy)]=placed?1:0
  routeCache.delete(g)
}

const starts = {
  2:[[14,14],[65,65]],
  3:[[12,13],[67,13],[39,66]],
  4:[[13,13],[66,66],[13,66],[66,13]],
  5:[[12,12],[67,67],[39,12],[12,67],[67,12]],
  6:[[12,12],[67,67],[39,12],[39,67],[67,12],[12,67]]
}
// Physical seat order, clockwise from the northwest. With five or six seats
// the center starts have two close neighbors while corner starts have one.
const perimeter={5:[0,2,4,1,3],6:[0,2,4,1,3,5]}
function geography(g) {
  const campus=isCampus(g.map)
  const river=[-1,-2,-2,-2,-1,0,1,2,2,1,0,-1,-2,-2,-1,0]
  const ponds=[[15,40,4],[65,40,4],[40,27,3],[40,53,3]]
  function terrain(x,y) {
    if(campus) return campusTile(g.map,x,y)
    if (g.map==='river') {
      const distance=Math.abs(y-40-river[Math.floor(x/5)])
      if (distance<=2) return [15,40,65].some(n=>Math.abs(x-n)<=2)?'bridge':'water'
    }
    if (g.map==='isles') {
      const channel=v=>Math.abs(v-24)<=1 || Math.abs(v-55)<=1
      const crossing=v=>[12,40,67].some(n=>Math.abs(v-n)<=2)
      if (channel(x) || channel(y)) return crossing(x)||crossing(y)?'bridge':'water'
    }
    if (g.map==='valley' && ponds.some(([cx,cy,r])=>sq(x-cx)+sq(y-cy)<=sq(r)+Math.floor(5*rand(g)))) return 'water'
    return 'grass'
  }
  for(let i=0;i<CELLS;i++){
    const tile=terrain(i%N,Math.floor(i/N))
    g.tiles[i]=tile
    g.blocked[i]=tile==='water'?1:0
  }
  for(let i=0;i<CELLS;i++) if (g.tiles[i]==='grass') {
    const x=i%N
    if (g.blocked[i-N] || g.blocked[i+N] || (x>0 && g.blocked[i-1]) || (x<N-1 && g.blocked[i+1])) g.tiles[i]='sand'
  }
}
function startTown(g,p) {
  const {x,y}=g.starts[p.id], dir=y>40?-1:1
  const add=(t,dx,dy,n)=>place(g,t,-1,x+dir*dx,y+dir*dy,n)
  place(g,'keep',p.id,x,y)
  const berries=add('food',-5,2,900)
  add('food',-6,1,900); add('food',-5,0,900)
  const ore=add('gold',5,3,1300)
  add('gold',6,4,1300)
  const tree=add('wood',2,-5,260)
  for(const [dx,dy] of [[3,-5],[1,-6],[2,-6],[4,-5],[0,-5],[-1,-5],[-1,-6],[0,-7],[1,-7],[4,-7],[3,-6]]) add('wood',dx,dy,260)
  const recruit=(t,dx,dy)=>place(g,t,p.id,x+dir*dx,y+dir*dy)
  for (const [dx,dy,target] of [[-3,2,berries],[-3,1,berries],[2,-3,tree],[3,2,ore],[0,3,null]]) {
    const worker=recruit('worker',dx,dy)
    if(target) worker.order={kind:'gather',target:target.id,resource:target.type}
  }
  recruit('scout',-2,4)
}
function wilderness(g) {
  // Starter resources are fixed. Secondary groves, berries and mines vary by seed.
  const used=new Uint8Array(CELLS)
  for(const e of g.entities) used[at(e)]=1
  function node(type,x,y,amount) {
    if (!inside(x,y) || used[cell(x,y)] || g.tiles[cell(x,y)]!=='grass') return
    if (g.starts.some(a=>d2(a,{x,y})<105)) return
    used[cell(x,y)]=1
    place(g,type,-1,roundTile(x),roundTile(y),amount)
  }
  for (const [x,y] of [[35,34],[44,34],[35,46],[44,46]]) {
    node('gold',x,y,1700);node('gold',x+1,y,1700)
  }
  for(const [type,n,count,amount] of [['food',17,4,850],['gold',13,3,1250],['wood',38,11,260]]) {
    for(let i=0;i<n;i++) {
      const x=Math.floor(rand(g)*76)+2,y=Math.floor(rand(g)*76)+2
      for(let k=0;k<count;k++) node(type,x+Math.floor(rand(g)*5)-2,y+Math.floor(rand(g)*4)-2,amount)
    }
  }
}
// Independent of the terrain generator's PRNG and the unit ID allocator.
// Prefer a clear, reachable 3x3 patch around each central map anchor.
function scatterRelics(g){
  const occupied=new Uint8Array(CELLS)
  for(const e of g.entities)occupied[at(e)]=1
  const connected=field(g,at(g.entities.find(e=>e.type==='scout')))
  const chosen=[]
  for(const [cx,cy] of [[40,40],[23,29],[56,29],[23,50],[56,50]]){
    let best,score=Infinity
    for(let y=17;y<=62;y++)for(let x=7;x<=72;x++){
      const i=cell(x,y),distance=sq(x-cx)+sq(y-cy)
      if(distance>=score || occupied[i] || connected[i]<0 || g.tiles[i]!=='grass')continue
      const pt=center(i)
      if(g.starts.some(base=>d2(base,pt)<sq(17)) || chosen.some(a=>d2(a,pt)<sq(11)))continue
      let penalty=0
      for(let dy=-1;dy<=1;dy++)for(let dx=-1;dx<=1;dx++){
        const neighbor=i+dx+dy*N
        if(occupied[neighbor] || g.blocked[neighbor])penalty+=200
      }
      if(distance+penalty<score){best=pt;score=distance+penalty}
    }
    chosen.push(best)
    place(g,'relic',-1,best.x,best.y,1,1,1000000+chosen.length)
  }
}
// Seat IDs follow the lobby even when allies change sides. Each side gets
// a contiguous stretch of the map. Shared masks preserve allied exploration.
function layout(format,players){
  const rows={'2v2':[[0,3],[2,1]],'3v3':[[0,2,4],[5,3,1]],'2v2v2':[[0,2],[4,1],[3,5]]}
  const groups=Object.hasOwn(rows,format)?rows[format]:null
  if(!groups)return players.map((_,i)=>({team:i+1,slot:i}))
  const teams=players.map((p,i)=>p.team??(i%groups.length+1))
  if(players.length!==groups.flat().length || groups.some((row,i)=>teams.filter(t=>t===i+1).length!==row.length))throw Error('Invalid team sizes')
  return teams.map(team=>({team,slot:groups[team-1].shift()}))
}
export function createGame({seed=1,map='valley',difficulty='standard',players,format='ffa'}) {
  const seats=layout(format,players),colors=resolveColors(players)
  const masks=new Map()
  for(const {team} of seats)if(!masks.has(team))masks.set(team,new Uint8Array(CELLS))
  const g={
    format,seed,map,difficulty,rng:seed>>>0,tick:0,winner:null,tiles:[],entities:[],ids:{},next:1,fx:[],
    blocked:new Uint8Array(CELLS),masks:seats.map(seat=>masks.get(seat.team)),
    starts:seats.map(({slot})=>{const [x,y]=starts[players.length][slot];return {x:x+.5,y:y+.5}}),
    players:players.map(({name,faction,bot},id)=>({
      id,team:seats[id].team,name,faction,bot:!!bot,color:colors[id],food:160,wood:210,gold:80,pop:6,cap:14,age:1,
      cooldown:0,dead:false,kills:0,buildings:0,bank:{wood:0,gold:0,food:0},reserved:0,
      relics:0,relicTicks:[]
    }))
  }
  geography(g)
  for(const p of g.players) startTown(g,p)
  if(isCampus(g.map)){
    // Visual variation is independent of the simulation's random sequence.
    const grove=['oak',null,null,'elm',null,'oak',null,'autumn',null,null,'elm',null]
    let treeIndex=(g.seed>>>0)%grove.length
    for(const e of g.entities) if(e.type==='wood') {
      const species=grove[treeIndex++%grove.length]
      if(species)e.tree=species
    }
    for (const {type,x,y,amount,tree,solid} of campusResources(g.map,g.seed,g.starts)) {
      const e=place(g,type,-1,x,y,amount)
      if(tree)e.tree=tree
      if(g.map==='woods' && type==='wood' && solid===true){
        e.solid=true
        footprint(g,e,true)
      }
    }
  } else wilderness(g)
  scatterRelics(g)
  scatterPosts(g,place,field)
  updateSight(g)
  return g
}

// Fog remembers terrain, but only current sight reveals enemies. Drawing a
// circle as cached horizontal spans also keeps six-seat replay inexpensive.
const spans=new Map()
function updateSight(g) {
  for (const mask of new Set(g.masks)) {
    for(let i=0;i<CELLS;i++) if (mask[i]===2) mask[i]=1
  }
  for (const e of g.entities) {
    if (e.p<0 || !living(e)) continue
    const mask=g.masks[e.p],x=Math.floor(e.x),y=Math.floor(e.y)
    const r=e.progress<1 ? 3 : statsFor(e).sight
    if(!spans.has(r)) spans.set(r,Array.from({length:r*2+1},(_,i)=>Math.floor(Math.sqrt(sq(r)-sq(i-r)))))
    const widths=spans.get(r)
    for(let j=Math.max(0,y-r);j<=Math.min(N-1,y+r);j++) {
      const w=widths[j-y+r]
      mask.fill(2,j*N+Math.max(0,x-w),j*N+Math.min(N,x+w+1))
    }
  }
}
export const vision=(g,pid)=>g.masks[pid]

function canPlace(g,p,type,x,y) {
  if (!p || p.dead || !buildable.includes(type) || !Number.isFinite(x) || !Number.isFinite(y)) return false
  if(['workshop','market','monastery'].includes(type) && p.age<2) return false
  if(type==='school' && (p.faction!=='mooks'||schoolCount(g,p)>=p.age+1))return false
  const r=Math.floor(TYPES[type].radius)
  x=roundTile(x);y=roundTile(y)
  for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++) {
    const i=cell(x+dx,y+dy)
    if(!inside(x+dx,y+dy) || g.masks[p.id][i]!==2 || g.blocked[i] || g.tiles[i]==='bridge') return false
  }
  // Don't trap troops under a new building or block a mine.
  for (const e of g.entities) {
    if (!living(e)) continue
    const margin=rad(e)+TYPES[type].radius
    if(Math.abs(x-e.x)<margin && Math.abs(y-e.y)<margin) return false
  }
  return true
}
// Clicking the resource itself reserves the nearest legal station tile.
// The ghost and the order share this deterministic tie-break. No resource is
// consumed or covered by the foundation.
const stationOffsets=[]
for(let dx=-4;dx<=4;dx++)for(let dy=-4;dy<=4;dy++){
  const d=dx*dx+dy*dy
  if(d>=4 && d<=16)stationOffsets.push({dx,dy,d})
}
stationOffsets.sort((a,b)=>a.d-b.d)
export function buildSite(g,pid,type,x,y) {
  const p=g.players[pid]
  if(!p||p.dead||!Number.isFinite(x)||!Number.isFinite(y)||!inside(x,y))return null
  x=roundTile(x);y=roundTile(y)
  if(canPlace(g,p,type,x,y))return {x,y}
  if(!stationTypes.includes(type)||g.masks[pid][cell(x,y)]!==2)return null
  const resource={mill:'food',mine:'gold',lumber:'wood'}[type]
  const node=g.entities.find(e=>e.type===resource&&living(e)&&at(e)===cell(x,y))
  if(!node)return null
  for(const {dx,dy} of stationOffsets){
    if(canPlace(g,p,type,x+dx,y+dy))return {x:x+dx,y:y+dy,node:node.id}
  }
  return null
}
export function canBuild(g,pid,type,x,y) {
  return buildSite(g,pid,type,x,y)!==null
}

function effect(g,type,p,source,target,duration,radius=0) {
  const fx={type,p,x:source.x,y:source.y,tx:target.x,ty:target.y,tick:g.tick,duration,radius,eType:source.type}
  g.fx.push(fx)
  return fx
}
function defeat(g,p) {
  p.dead=true
  for(const e of g.entities) if(e.p===p.id) e.hp=0
}
function clean(g) {
  for(const e of g.entities) if(e.type==='keep' && !living(e)) defeat(g,g.players[e.p])
  const dropped=[]
  g.entities=g.entities.filter(e=>{
    if (living(e)) return true
    delete g.ids[e.id]
    // A felled wall tree opens its tile and any flow fields across it.
    if (e.solid) footprint(g,e,false)
    if (e.carrying) dropped.push(e)
    if(e.stored?.length){
      const owner=g.players[e.p]
      for(const {id,tick} of e.stored){
        owner.relics--
        const at=owner.relicTicks.indexOf(tick)
        if(at>=0)owner.relicTicks.splice(at,1)
        dropped.push({x:e.x,y:e.y,relicId:id})
      }
    }
    if (e.p>=0) {
      const p=g.players[e.p]
      if(isBuilding(e)) {
        footprint(g,e,false)
        p.reserved-=e.queue.filter(job=>TYPES[job.type].kind==='unit').length
        if(housing(e) && e.progress===1) refreshCap(g,p)
      } else p.pop--
      effect(g,'death',e.p,e,e,8,rad(e))
    }
    return false
  })
  // Restore after filtering in case the carrier died on the pickup tick.
  for(const e of dropped){
    place(g,'relic',-1,e.x,e.y,1,1,e.relicId)
    e.carrying=false
    e.relicId=null
  }
  const alive=g.players.filter(p=>!p.dead)
  if(alive.every(p=>p.team===alive[0].team)) g.winner=alive[0]?.id??-1
}
function refreshCap(g,p){
  p.cap=Math.min(POP_LIMIT,14+8*g.entities.filter(e=>e.p===p.id&&housing(e)&&e.progress===1&&living(e)).length)
}
function damage(g,p,e,amount) {
  if(!living(e)||e.p<0||ally(g,p.id,e.p)) return
  e.hp=Math.max(0,e.hp-amount)
  e.hurt=g.tick
  if(e.hp===0) {
    if(isUnit(e)) p.kills++
    else p.buildings++
  }
}
// With stock settings a healthy worker survives any single power.
// Normal troop attacks, siege splash and building fire retain their full damage.
function powerDamage(g,p,e,base) {
  if(base>0)damage(g,p,e,e.type==='worker' ? Math.round(base*.55) : base)
}
function cast(g,p,c,castTick=g.tick) {
  const spec=powerFor(p)
  if(p.cooldown>0) return 'Power is recharging'
  if(g.masks[p.id][at(c)]!==2) return 'Scout this area first'
  effect(g,p.faction,p.id,c,c,15,spec.radius)
  p.cooldown=spec.cd
  if(p.faction==='josh'){
    for(const e of g.entities){
      if(e.p!==p.id || !isUnit(e) || !living(e) || d2(c,e)>sq(spec.radius))continue
      if(spec.heal>0&&e.hp<e.maxHp)e.healedTick=g.tick
      e.hp=Math.min(e.maxHp,e.hp+spec.heal)
      if(spec.duration&&spec.haste)e.hasteUntil=castTick+spec.duration
    }
    return
  }
  for(const e of g.entities) {
    if (e.p<0 || ally(g,e.p,p.id) || !living(e) || d2(c,e)>sq(spec.radius)) continue
    switch(p.faction) {
      case 'mooks':
        powerDamage(g,p,e,spec.damage)
        if (isUnit(e)) e.stun=Math.max(e.stun,spec.stun)
        break
      case 'burd':
        powerDamage(g,p,e,spec.damage)
        if (isUnit(e)) {
          // Stop the hook on a river bank or wall, never drop a unit in water.
          for(let k=0;k<7;k++){
            const x=snap(e.x+(c.x-e.x)*.24),y=snap(e.y+(c.y-e.y)*.24)
            if (!inside(x,y) || g.blocked[cell(x,y)]) break
            e.x=x; e.y=y
          }
          e.stun=Math.max(e.stun,spec.stun)
        }
        break
      case 'mooch': powerDamage(g,p,e,spec.damage); break
      case 'salmon': powerDamage(g,p,e,spec.damage); break
      case 'husky': e.stun=Math.max(e.stun,spec.stun); break
    }
  }
  clean(g)
}
function train(g,p,b,type) {
  if (!living(b) || b.p!==p.id || !isBuilding(b)) return 'Select your own building'
  if (b.progress<1) return 'Finish construction first'
  if (!TYPES[b.type].trains.includes(type)) return 'Cannot train that here'
  if(b.type==='school'){
    if(type==='siege' && p.age<3)return 'Advance to Age III for the Bagel Bombard'
    if(type==='rider' && p.age<2)return 'Advance to Age II first'
    if(type===b.autoType)b.paused=!b.paused
    else Object.assign(b,{autoType:type,paused:false,autoLeft:schoolTime(type)})
    return
  }
  if (type==='monk' && p.age<2) return 'Advance to Age II first'
  if (type==='age' && (p.age>=2 || b.queue.some(q=>q.type==='age'))) return 'Already advancing or in Age II'
  if(type==='age3' && p.age<2)return 'Advance to Age II first'
  if(type==='age3' && (p.age>=3 || b.queue.some(q=>q.type==='age3')))return 'Already advancing or in Age III'
  if(type==='tools' && (b.upgraded||b.queue.length))return 'Tools already researched or in progress'
  if (b.queue.length>=6) return 'Training queue full'
  if (TYPES[type].kind==='unit' && p.pop+p.reserved>=p.cap) return p.cap>=POP_LIMIT?'Population limit reached':'Build another house first'
  if (!enough(p,type)) return 'Need more resources'
  const total=statsFor(p,type).time
  pay(p,type)
  b.queue.push({type,left:total,total})
  if(TYPES[type].kind==='unit') p.reserved++
}
function order(u,value) {
  u.order=value
  u.foe=0
  u.moving=false
}
function march(units,c) {
  const cols=Math.ceil(Math.sqrt(units.length)),rows=Math.ceil(units.length/cols)
  units.sort((a,b)=>a.y-b.y||a.x-b.x||a.id-b.id)
  for(let row=0;row<rows;row++) {
    const group=units.slice(row*cols,(row+1)*cols).sort((a,b)=>a.x-b.x||a.id-b.id)
    for(let j=0;j<group.length;j++){
      const x=clamp(c.x+(j-(group.length-1)/2)*.92,.1,N-.1)
      const y=clamp(c.y+(row-(rows-1)/2)*.92,.1,N-.1)
      const kind=unarmed(group[j])?'move':c.kind
      order(group[j],{kind,x:snap(x),y:snap(y)})
    }
  }
}
// A single command path for human players and bots. Validate before mutations.
export function command(g,pid,c) {
  if(!Number.isInteger(pid) || !g.players[pid] || g.players[pid].dead || g.winner!==null) return 'Match over'
  const p=g.players[pid]
  if(!c || typeof c!=='object') return 'Invalid order'
  if(orders.handles(c))return orders.issue(g,pid,c)
  if(['move','attackMove','build','power'].includes(c.kind) &&
    (!Number.isFinite(c.x)||!Number.isFinite(c.y)||!inside(c.x,c.y))) return 'Choose a point on the map'
  if(c.kind==='surrender') {defeat(g,p);clean(g);return}
  if(c.kind==='power') return cast(g,p,c)
  if(c.kind==='train') return train(g,p,Number.isInteger(c.id)&&g.ids[c.id],c.type)
  if (!Array.isArray(c.ids) || c.ids.length>POP_LIMIT) return 'Select units first'
  const units=Array.from(new Set(c.ids)).filter(Number.isInteger).map(id=>g.ids[id]).filter(e=>living(e)&&e.p===pid&&isUnit(e))
  if (!units.length) return 'Select units first'
  if (c.kind==='move'||c.kind==='attackMove') return march(units,c)
  if (c.kind==='stop') {for(const e of units) order(e,null);return}
  const workers=units.filter(e=>e.type==='worker')
  let target
  if(c.kind==='build'){
    if(!workers.length) return 'Select a villager first'
    if(['workshop','market','monastery'].includes(c.type) && p.age<2) return 'Advance to Age II first'
    if(c.type==='school'){
      if(p.faction!=='mooks')return 'Only Heron can build Military Schools'
      if(schoolCount(g,p)>=p.age+1)return 'Military School limit reached for this age'
    }
    const site=buildSite(g,pid,c.type,c.x,c.y)
    if(!site) return 'Choose a clear, visible site'
    if(!enough(p,c.type)) return 'Need more resources'
    pay(p,c.type)
    target=place(g,c.type,pid,site.x,site.y,0,0)
    if(site.node)target.resourceId=site.node
  } else if(c.kind==='target'){
    target=Number.isInteger(c.target)&&g.ids[c.target]
    if(!living(target)) return 'Target lost'
    if(target.p!==pid && g.masks[pid][at(target)]<(target.p<0?1:2)) return 'Scout this area first'
    if(target.type==='post'||(target.type==='market' && target.p!==pid && ally(g,pid,target.p)))return startTrade(g,p,units,target,order)
    if(target.type==='relic'){
      const monk=closest(target,units,e=>e.type==='monk'&&!e.carrying)
      if(!monk)return 'Select a monk with empty hands'
      order(monk,{kind:'collect',target:target.id})
      return
    }
    if((target.type==='keep'||target.type==='monastery') && target.progress===1 && target.p===pid){
      const carriers=units.filter(e=>e.type==='monk' && e.carrying)
      for(const monk of carriers)order(monk,{kind:'deposit',target:target.id})
      if(carriers.length && (!workers.length || target.hp>=target.maxHp))return
    }
    if(target.p>=0 && target.p!==pid){
      if(ally(g,pid,target.p))return 'Cannot attack an ally'
      if(units.every(unarmed))return 'Monks and traders cannot attack'
      for(const u of units)if(!unarmed(u))order(u,{kind:'attack',target:target.id,x:target.x,y:target.y})
      return
    }
    if(!workers.length) return 'Select a villager first'
    if(target.p===pid && (!isBuilding(target)||target.hp>=target.maxHp)) return 'No repairs needed'
  } else return 'Invalid order'
  for(const u of workers) order(u,{kind:target.p<0?'gather':'build',target:target.id,resource:target.p<0?target.type:undefined})
}

function face(e,b){e.flip=b.y-e.y>b.x-e.x}
function contact(a,b,range) {
  const r=rad(b)
  if (isBuilding(b)) return sq(Math.max(0,Math.abs(a.x-b.x)-r))+sq(Math.max(0,Math.abs(a.y-b.y)-r))<=sq(range+rad(a))
  // At the shortest custom melee ranges, separation can otherwise push
  // the attacker back every tick. Touching an enemy still counts as a hit.
  if(a.tuning && isUnit(a) && isUnit(b))range=Math.max(range,rad(a))
  return d2(a,b)<=sq(range+r)
}
// True on arrival or if a destination is completely enclosed.
function walk(g,u,to) {
  // Penny can cover over half a tile per tick. Carry unused movement
  // past intermediate tile centers without cutting a blocked corner.
  let remaining=statsFor(u).speed/HZ*(g.tick<=u.hasteUntil ? 1+powerFor(u).haste/100 : 1)
  while(remaining>.0001){
    const wp=waypoint(g,u,to)
    const distance=wp && dist(u,wp)
    if(!wp || distance<.02)return true
    const f=Math.min(1,remaining/distance)
    face(u,wp)
    u.x=snap(u.x+(wp.x-u.x)*f); u.y=snap(u.y+(wp.y-u.y)*f)
    u.moving=true
    if(wp===to)break
    remaining-=distance
  }
  return false
}
function repository(g,p,u){
  return closest(u,g.entities,e=>e.p===p.id&&living(e)&&e.type==='monastery'&&e.progress===1)
    || g.entities.find(e=>e.p===p.id && e.type==='keep' && living(e))
}
function carryRelic(g,p,u,o){
  let target=g.ids[o.target]
  const collecting=o.kind==='collect'
  if(!collecting && !living(target) && u.carrying){
    target=repository(g,p,u)
    if(target)o.target=target.id
  }
  if(!living(target) || (collecting
      ? u.carrying || target.type!=='relic' || g.masks[u.p][at(target)]===0
      : !u.carrying || !['keep','monastery'].includes(target.type) || target.progress!==1 || target.p!==u.p)){
    order(u,null)
    return
  }
  if(!contact(u,target,.7)){
    if(walk(g,u,target))order(u,null)
    return
  }
  if(collecting){
    const home=repository(g,p,u)
    if(!home){order(u,null);return}
    // Mark it claimed immediately. Another monk arriving this tick cannot
    // pick up a second copy before the entity cleanup pass runs.
    target.hp=target.amount=0
    u.carrying=true
    u.ceremonyTick=g.tick
    u.relicId=target.id
    order(u,{kind:'deposit',target:home.id})
  }else{
    p.relics++
    p.relicTicks.push(g.tick)
    target.relics++
    target.stored.push({id:u.relicId,tick:g.tick})
    u.carrying=false
    u.ceremonyTick=target.ceremonyTick=g.tick
    u.relicId=null
    order(u,null)
  }
}
function workOn(g,p,u,orderInfo) {
  let b=g.ids[orderInfo.target]
  if(b?.type==='relic'||orderInfo.resource==='relic'){order(u,null);return}
  if(!living(b) && orderInfo.kind==='gather'){
    const resource=b?.type||orderInfo.resource
    b=closest(u,g.entities,e=>e.type===resource && living(e) && g.masks[p.id][at(e)]>0,sq(11))
    if(b) orderInfo.target=b.id
  }
  if(!living(b) || (b.p>=0 && b.progress===1 && b.hp===b.maxHp)) {order(u,null);return}
  if(!contact(u,b,1.05)){
    if(walk(g,u,b)) order(u,null)
    return
  }
  if ((g.tick+u.id)%10===0) u.hit=g.tick
  face(u,b)
  if(b.p===-1) {
    const rate=GATHER_RATES[b.type]
    // Integer subunits avoid fractional rounding drift between clients.
    const work=rate*(gatherPercent(g,p,b)+(p.faction==='burd'?15:0))
    const pct=p.tuning?.['economy.'+b.type]
    if(pct===undefined)p.bank[b.type]+=work
    else{
      // Keep fractional bank units so small adjustments accumulate exactly.
      const fractions=p.gatherFractions??={}
      const scaled=work*pct+(fractions[b.type]||0)
      fractions[b.type]=scaled%100
      p.bank[b.type]+=Math.floor(scaled/100)
    }
    const earned=Math.min(b.amount,Math.floor(p.bank[b.type]/10000))
    if (earned) {
      p.bank[b.type]-=earned*10000
      b.amount-=earned; b.hp=b.amount; p[b.type]+=earned
    }
  } else if (b.progress<1) {
    const before=b.progress, time=statsFor(b).time
    b.progress=Math.min(1,(Math.round(before*time)+1)/time)
    // Allocate the exact HP left after the rounded foundation. Incoming
    // damage during construction is still missing on completion.
    const remainingHp=b.maxHp-Math.round(b.maxHp*.12)
    const gain=Math.floor(remainingHp*b.progress)-Math.floor(remainingHp*before)
    b.hp=Math.min(b.maxHp,b.hp+gain)
    if (b.progress===1) {
      b.completedTick=g.tick
      effect(g,'build',p.id,b,b,10,rad(b))
      if(housing(b))refreshCap(g,p)
      order(u,null)
      // Every assigned builder starts gathering unless explicitly given
      // another queued job. Ordinary repairs do not redirect villagers.
      const node=g.ids[b.resourceId]
      if(living(node)){
        for(const worker of g.entities){
          if(worker.p!==p.id || worker.type!=='worker' || worker.pending?.length)continue
          if(worker===u || (worker.order?.kind==='build' && worker.order.target===b.id)){
            order(worker,{kind:'gather',target:node.id,resource:node.type})
          }
        }
      }
    }
  } else {
    b.hp=Math.min(b.maxHp,b.hp+1)
    if (b.hp===b.maxHp) order(u,null)
  }
}

const stride=10, side=N/stride
function buckets(g) {
  const space=Array.from({length:stride*stride},()=>[])
  for(const e of g.entities) if(e.p>=0) space[Math.floor(e.y/side)*stride+Math.floor(e.x/side)].push(e)
  return space
}
function nearby(space,a,r,fn) {
  const xmax=Math.min(stride-1,Math.floor((a.x+r)/side)),ymax=Math.min(stride-1,Math.floor((a.y+r)/side))
  for(let y=Math.max(0,Math.floor((a.y-r)/side));y<=ymax;y++) {
    for(let x=Math.max(0,Math.floor((a.x-r)/side));x<=xmax;x++) {
      const items=space[y*stride+x]
      for (let i=0;i<items.length;i++) fn(items[i])
    }
  }
}
// Soft unit separation permits narrow bridges and dense combat without a
// permanently blocked retreat. Only push a unit onto a valid neighboring tile.
function separate(g,space,u) {
  let dx=0,dy=0
  nearby(space,u,1.6,b=>{
    // Most entries in a spatial bucket cannot touch this unit. Test the
    // maximum collision span (two siege radii) before reading unit stats.
    if(b===u || Math.abs(u.x-b.x)>1.2 || Math.abs(u.y-b.y)>1.2 || !isUnit(b) || !living(b)) return
    const min=(rad(u)+rad(b))*.96,d=d2(u,b)
    if(d>=sq(min)) return
    if(d<.0001) {dx+=u.id>b.id ? .12 : -.12;dy+=u.id%2 ? .08 : -.08;return}
    const k=(min/Math.sqrt(d)-1)*.29
    dx+=(u.x-b.x)*k;dy+=(u.y-b.y)*k
  })
  if(dx===0&&dy===0)return
  const x=snap(clamp(u.x+clamp(dx,-.09,.09),.1,N-.1)),y=snap(clamp(u.y+clamp(dy,-.09,.09),.1,N-.1))
  if(!g.blocked[cell(x,u.y)]) u.x=x
  if(!g.blocked[cell(u.x,y)]) u.y=y
}
function visibleFoe(g,e,b) {
  return living(b) && b.p>=0 && !ally(g,e.p,b.p) && g.masks[e.p][at(b)]===2
}
function acquire(g,space,e) {
  if(unarmed(e))return null
  const t=statsFor(e), fixed=isBuilding(e)
  // A spotter can reveal targets in extended bow or siege range without
  // increasing the shooter's own sight. Normal ranges never exceed sight.
  const reach=fixed?t.range+1.5:e.type==='scout'?4.5:Math.max(t.sight,t.range)
  let best=null, score=Infinity
  nearby(space,e,reach+1,b=>{
    if(!visibleFoe(g,e,b)) return
    const d=d2(e,b)
    if(fixed?!contact(e,b,t.range):d>sq(reach)) return
    let rank=d
    if(e.type==='siege') {
      if(b.type==='keep') rank-=180
      else if(isBuilding(b)) rank-=80
    } else if(!fixed) {
      if (isBuilding(b) && !TYPES[b.type].damage) rank+=64
      if (counters[e.type]===b.type) rank-=5
    }
    if(rank<score) {score=rank;best=b}
  })
  return best
}
const archerShots={mooks:'pulse',burd:'round',mooch:'arrow',salmon:'note',husky:'disc'}
const siegeShots={mooch:'cookie',husky:'boulder',josh:'crag'}
function matchup(p,key){
  const pct=p.tuning?.['counter.'+key]
  return pct===undefined?stockCounters[key]:stockCounters[key]*pct/100
}
function fire(g,p,e,b,space){
  if(e.delay>0 || unarmed(e)||ally(g,e.p,b.p))return
  const stat=statsFor(e), artillery=e.type==='siege', ranged=TYPES[e.type].range>2
  const climb=e.type==='spear' && p.faction==='husky' && isBuilding(b)
  const charge=e.type==='rider' && p.faction==='burd' && g.tick-e.hit>=30
  e.hit=g.tick; e.delay=stat.delay
  let shot=ranged?'arrow':'hit'
  if(e.type==='archer')shot=archerShots[p.faction]||'arrow'
  if(artillery)shot=(p.faction==='mooks' && p.age>=3)?'bagel':siegeShots[p.faction]||'stone'
  if(climb)shot='rope'
  // Visual timing only, in tenths of a second. Combat below remains instant.
  // Keep both endpoints even if this is a lethal hit or the shooter dies.
  const reach=dist(e,b)
  const flight=artillery?clamp(1.75+reach*.29,2.2,4.8):ranged?clamp(1.2+reach*.32,1.7,3.5):.9
  const fx=effect(g,shot,e.p,e,b,artillery?16:ranged?7:5,artillery?2.1:0)
  Object.assign(fx,{flight,sourceId:e.id,targetId:b.id,targetType:b.type})
  if(charge)fx.charge=true
  // One faster peanut flies ahead of Husky's boulder. Both share one hit.
  if(shot==='boulder')Object.assign(effect(g,'peanut',e.p,e,b,6),{
    flight:flight*.74,sourceId:e.id,targetId:b.id,targetType:b.type
  })
  const power=stat.damage
  let mult=counters[e.type]===b.type ? matchup(p,e.type) : 1
  // A mounted unit that gets past the escort can dismantle a siege engine
  // before it reloads. Splash damage against the rest of the formation stays intact.
  if(e.type==='rider' && b.type==='siege')mult=matchup(p,'antiSiege')
  if(p.faction==='mooch' && e.type==='rider' && b.type==='rider')mult=1.5
  if(isBuilding(b)) mult=artillery ? matchup(p,'siege') : climb ? 2 : ranged ? .6 : 1
  damage(g,p,b,Math.max(1,Math.round(power*mult))+(charge?10:0))
  if(p.faction==='mooch' && isUnit(e)) {
    const stolen=Math.min(g.players[b.p].food,e.type==='rider'?6:3)
    p.food+=stolen; g.players[b.p].food-=stolen
  }
  if(artillery) {
    nearby(space,b,3,v=>{
      if(!ally(g,v.p,e.p) && v!==b && d2(v,b)<=sq(2.1)) damage(g,p,v,Math.round(power*.75))
    })
  }
}
function act(g,space,e) {
  const p=g.players[e.p], stats=statsFor(e), fixed=isBuilding(e)
  e.moving=false
  if(e.type==='house' && p.faction==='josh' && e.progress===1 && g.tick>e.completedTick && (g.tick-e.completedTick)%20===0)p.food++
  if(e.delay>0)e.delay--
  if(e.stun>0){e.stun--;return}
  if(fixed){
    if(e.progress<1)return
    if(e.type==='school' && !e.paused && p.pop+p.reserved<p.cap && g.tick>e.completedTick){
      if(e.autoLeft>0)e.autoLeft--
      if(e.autoLeft===0 && spawnUnit(g,p,e,e.autoType))e.autoLeft=schoolTime(e.autoType)
    }
    if(e.queue.length) produce(g,p,e)
    if(stats.damage&&e.delay===0) {
      const b=acquire(g,space,e)
      if(b)fire(g,p,e,b,space)
    }
    return
  }
  if(orders.act(g,space,e))return
  const o=e.order
  if(e.type==='trader' && o?.kind!=='move'){
    if(o?.kind==='trade')runTrade(g,p,e,order,walk,contact)
    else if(o)order(e,null)
    return
  }
  if(e.type==='monk' && o?.kind!=='move'){
    if(o?.kind==='collect'||o?.kind==='deposit')carryRelic(g,p,e,o)
    else if(o)order(e,null)
    return
  }
  if(o?.kind==='gather'||o?.kind==='build') return workOn(g,p,e,o)
  if(o?.kind==='move'){
    if(dist(e,o)<.3 || walk(g,e,o)) order(e,null)
    return
  }
  if(e.type==='worker' && !o)return
  let b
  if(o?.kind==='attack'){
    b=g.ids[o.target]
    if(!visibleFoe(g,e,b)){
      if (living(b) && dist(e,o)>.5) order(e,{kind:'attackMove',x:o.x,y:o.y})
      else order(e,null)
      return
    }
    o.x=b.x; o.y=b.y
  } else {
    b=g.ids[e.foe]
    if (!visibleFoe(g,e,b) || d2(e,b)>sq(Math.max(stats.sight,stats.range)+2)) b=null
    if (!b && (g.tick+e.id)%3===0) b=acquire(g,space,e)
    if(b && !contact(e,b,stats.range) && (g.tick+e.id)%8===0) b=acquire(g,space,e)||b
    e.foe=b?.id||0
  }
  if(b) {
    if(contact(e,b,stats.range)) {
      face(e,b)
      fire(g,p,e,b,space)
    } else if(walk(g,e,b)){
      if(o?.kind==='attack')order(e,null)
      e.foe=0
    }
  } else if(o?.kind==='attackMove'){
    if(dist(e,o)<.4 || walk(g,e,o))order(e,null)
  }
}
// Extra production ticks use integer percentages so replays stay in lockstep.
function produce(g,p,b) {
  const q=b.queue[0]
  if(q.left>0){
    q.left--
    if(p.productionBonus){
      q.bonus=(q.bonus||0)+p.productionBonus
      if(q.bonus>=100){q.bonus-=100;q.left=Math.max(0,q.left-1)}
    }
  }
  if(q.left>0)return
  if(q.type==='tools'){
    b.upgraded=true
  }else if(q.type==='age'||q.type==='age3'){
    p.age=q.type==='age'?2:3
    if(p.age===2)p.ageTick=g.tick
    for(const e of g.entities)if(e.p===p.id && living(e)){
      e.age=p.age
      if(p.age===2 && e.type==='rider' && p.faction==='salmon'){
        const upgraded=statsFor(e).hp
        e.hp+=upgraded-e.maxHp
        e.maxHp=upgraded
      }
    }
  } else{
    if(!spawnUnit(g,p,b,q.type))return
    p.reserved--
  }
  b.queue.shift()
}

function spawnUnit(g,p,b,type){
  if(p.pop>=p.cap)return
  const r=Math.floor(rad(b))+1
  const dir=b.y>40?-1:1
  let spawn=null
  for(let i=r;i<r+6&&!spawn;i++){
    for(let dy=i;dy>=-i&&!spawn;dy--)for(let dx=-i;dx<=i;dx++){
      if(Math.abs(dy)!==i && Math.abs(dx)!==i)continue
      const x=b.x+dir*dx,y=b.y+dir*dy
      if(!inside(x,y)||g.blocked[cell(x,y)])continue
      spawn={x,y};break
    }
  }
  if(!spawn)return
  const recruit=place(g,type,p.id,spawn.x,spawn.y)
  if(type==='trader')recruit.home=b.id
  orders.rally(g,b,recruit)
  p.pop++
  return true
}

const levels={
  easy:{think:36,workers:8,first:1800,wave:800,age:1950,second:2950},
  standard:{think:20,workers:11,first:900,wave:530,age:780,second:1450},
  hard:{think:12,workers:14,first:740,wave:400,age:580,second:1150}
}
function botSpot(g,p,b,type){
  const dir=b.y>40?-1:1
  const spots=type==='tower' ? [[0,7],[-4,7],[4,7]] : [[4,-1],[-4,-3],[1,5],[-3,5],[6,-2],[7,1],[-7,-3],[5,7],[-5,7],[0,-9]]
  for(const [dx,dy] of spots) {
    const x=b.x+dir*dx,y=b.y+dir*dy
    if(canPlace(g,p,type,x,y)) return {x,y}
  }
  for(let trial=0;trial<32;trial++){
    const x=b.x+Math.floor(rand(g)*19)-9,y=b.y+Math.floor(rand(g)*19)-9
    if(canPlace(g,p,type,x,y)) return {x,y}
  }
}
function raidTarget(g,p,keep,enemies){
  const seats=perimeter[g.players.length]
  if(!seats||g.format!=='ffa')return closest(keep,enemies,e=>e.type==='keep')
  // Six seats form three north–south pairs, so every initial raid travels
  // the same distance. When a rival falls, follow the ring as in five seats.
  if(seats.length===6){
    const opposite=enemies.find(e=>e.type==='keep' && e.p===5-p.id)
    if(opposite)return opposite
  }
  const start=seats.indexOf(p.id),step=(g.seed&1)?1:-1
  for(let i=1;i<seats.length;i++){
    const next=seats[(start+step*i+seats.length)%seats.length]
    const target=enemies.find(e=>e.p===next && e.type==='keep')
    if(target)return target
  }
}
function think(g,p,level) {
  const all=g.entities.filter(e=>e.p===p.id&&living(e))
  const keep=all.find(e=>e.type==='keep')
  if (!keep) return
  const workers=all.filter(e=>e.type==='worker')
  const troops=all.filter(e=>isUnit(e)&&e.type!=='worker'&&e.type!=='scout'&&!unarmed(e))
  const scout=all.find(e=>e.type==='scout')
  const military=all.filter(e=>['barracks','range','stable'].includes(e.type))
  const has=type=>all.some(e=>e.type===type)
  const workshop=all.find(e=>e.type==='workshop')
  const enemies=g.entities.filter(e=>e.p>=0 && !ally(g,p.id,e.p) && living(e))
  const known=enemies.filter(e=>g.masks[p.id][at(e)]===2)
  const target=raidTarget(g,p,keep,enemies)
  if(!target)return
  if(scout && !scout.order) {
    const point=g.tick<(g.difficulty==='easy'?level.first:450) ? {x:38,y:34} : target
    march([scout],{kind:'move',x:point.x,y:point.y})
  }
  const learning=g.difficulty==='easy' && g.tick<level.first+level.wave
  if(p.cooldown===0 && g.tick>=450 && !learning) {
    const radius=powerFor(p).radius
    const support=p.faction==='josh'
    const candidates=support?all.filter(isUnit):known.filter(isUnit)
    let best=null,score=1
    for(const e of candidates){
      // Coconut Charge is a support power. Favor wounded groups and
      // advancing troops in contact with the enemy, never idle bases.
      if(support && (g.masks[p.id][at(e)]!==2 || !known.some(v=>d2(e,v)<=sq(10))))continue
      let weight=0
      for(const v of candidates)if(d2(v,e)<=sq(radius)){
        if(!support)weight++
        else if(v.hp<v.maxHp)weight+=2
        else if(v.type!=='worker')weight++
      }
      if(weight>score) {best=e;score=weight}
    }
    if(best) {
      // Bot decisions happen inside the tick, before its movement step.
      cast(g,p,best,g.tick-1)
      if(g.winner!==null)return
    }
  }
  // The AI pays the same prices and uses the same actions as players.
  // Reserve materials for housing and a workshop before filling queues.
  const pending=all.find(e=>isBuilding(e)&&e.progress<1)
  const builder=workers.find(e=>e.order?.kind==='build')
  const candidate=closest(keep,workers,e=>!e.order)||closest(keep,workers,()=>true)
  let want=''
  if(!has('barracks'))want='barracks'
  else if(p.cap<POP_LIMIT && p.pop+p.reserved>=p.cap-3) want='house'
  else if(!has('range') && !has('stable'))want=['burd','mooch'].includes(p.faction)?'stable':'range'
  else if(p.age>=2&&!workshop)want='workshop'
  else if(p.faction==='mooks'&&!has('school'))want='school'
  else if(!has('range'))want='range'
  else if(!has('stable'))want='stable'
  else if(!has('mill') && g.tick>level.second)want='mill'
  else if(g.difficulty==='hard'&&g.tick>1600&&!all.find(e=>e.type==='tower'))want='tower'
  if(candidate&&!builder) {
    const need=pending||all.find(e=>isBuilding(e)&&e.hp<e.maxHp && !known.some(k=>d2(e,k)<64))
    if(need) order(candidate,{kind:'build',target:need.id})
    else if(want&&enough(p,want)){
      const spot=botSpot(g,p,keep,want)
      if(spot)command(g,p.id,{kind:'build',ids:[candidate.id],type:want,...spot})
    }
  }
  const assigned={food:0,wood:0,gold:0}
  for(const w of workers) if(w.order?.kind==='gather') {
    const b=g.ids[w.order.target]
    if(b) assigned[b.type]++
  }
  const weights={wood:p.wood<180?4:3,food:p.food<120?5:4,gold:p.gold<200?2.5:1.5}
  for(const w of workers) {
    if(w.order || !living(w)) continue
    const kinds=resources.slice().sort((a,b)=>(assigned[a]+.5)/weights[a]-(assigned[b]+.5)/weights[b])
    for(const type of kinds) {
      const node=closest(w,g.entities,e=>e.type===type&&living(e)&&g.masks[p.id][at(e)]>0)
      if(node) {
        order(w,{kind:'gather',target:node.id,resource:type})
        assigned[type]++
        break
      }
    }
  }
  const advance=p.age===1 && g.tick>level.age && !keep.queue.some(q=>q.type==='age')
  if(!keep.queue.length && workers.length<level.workers)train(g,p,keep,'worker')
  if(advance)train(g,p,keep,'age')
  if(p.age>=2){
    if(p.age===2 && !keep.queue.length && g.tick>level.second+500)train(g,p,keep,'age3')
    const monk=all.find(e=>e.type==='monk')
    const relic=closest(monk||keep,g.entities,e=>e.type==='relic' && living(e) && g.masks[p.id][at(e)]>0)
    if(monk && !monk.order){
      if(monk.carrying)order(monk,{kind:'deposit',target:keep.id})
      else if(relic)order(monk,{kind:'collect',target:relic.id})
    }else if(!monk && relic && !keep.queue.length && p.gold>=110 && g.tick>=(p.monkRetry||0)){
      if(!train(g,p,keep,'monk'))p.monkRetry=g.tick+600
    }
  }
  if(workshop && !workshop.queue.length && (want!=='house'||p.wood>=150))train(g,p,workshop,'siege')
  const holdFood=advance && !keep.queue.some(q=>q.type==='age')
  // Prioritize a counter to the largest visible class. When no enemy is
  // visible, prefer the least represented class in our own army instead.
  const classes=['spear','archer','rider']
  const count=(list,type)=>list.reduce((n,e)=>n+(e.type===type),0)
  const priority=Object.fromEntries(classes.map(t=>[t,count(known,counters[t])*2-count(troops,t)]))
  const recruit=b=>TYPES[b.type].trains[0]
  military.sort((a,b)=>priority[recruit(b)]-priority[recruit(a)])
  const prepareThird=p.age===2 && g.tick>level.second+500 && !keep.queue.length && troops.length>=8
  if((!holdFood || troops.length<4) && !prepareThird)for(const b of military){
    if(b.queue.length || b.progress<1)continue
    const type=recruit(b)
    if(want&&type!=='rider'&&p.wood<cost(p,want).wood+cost(p,type).wood)continue
    train(g,p,b,type)
  }
  const threat=closest(keep,known,e=>isUnit(e)&&e.type!=='scout',sq(13))
  const idle=troops.filter(t=>!t.order)
  if (threat && idle.length) {
    march(idle,{kind:'attackMove',x:threat.x,y:threat.y})
  } else if(g.tick>=(p.nextWave||level.first) && troops.length>=3){
    march(learning ? troops.slice(0,6) : troops,{kind:'attackMove',x:target.x,y:target.y})
    p.nextWave=g.tick+level.wave
  } else if(!learning && g.tick>level.first && idle.length>=7){
    march(idle,{kind:'attackMove',x:target.x,y:target.y})
  }
}
export function tick(g) {
  if(g.winner!==null)return
  g.tick++
  g.fx=g.fx.filter(fx=>g.tick-fx.tick<fx.duration)
  const level=levels[g.difficulty]||levels.standard
  for(const p of g.players){
    if(p.dead)continue
    if(p.cooldown>0)p.cooldown--
    if(p.faction==='mooch' && (g.tick===1 || g.tick%10===0)){
      const town=g.starts[p.id]
      let count=0
      for(const b of g.entities)if(b.p===p.id&&b.type!=='keep'&&b.progress===1&&b.hp>0&&d2(town,b)<=144)count++
      p.productionBonus=count>=6?20:count>=3?10:0
    }
    for(const deposit of p.relicTicks)if((g.tick-deposit)%10===0)p.gold++
    // Pay whole food in alternating batches of one and two per second.
    if(p.faction==='mooks' && g.tick%10===0)p.food += g.tick%20===0 ? 2 : 1
    if(p.faction==='burd' && p.age>=2 && (g.tick-p.ageTick)%50===0)p.gold++
    if(p.bot && (g.tick+7*p.id)%level.think===1)think(g,p,level)
    if(g.winner!==null)return
  }
  const space=buckets(g)
  const total=g.entities.length
  for(let i=0;i<total;i++) {
    const e=g.entities[i]
    if(e.p>=0 && living(e)) act(g,space,e)
  }
  for (const e of g.entities) if(e.p>=0&&isUnit(e)&&living(e)) separate(g,space,e)
  clean(g)
  if(g.tick%3===0)updateSight(g)
}
