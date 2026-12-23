// Age of Mook. World state is advanced in fixed tenths of a second. No timers,
// network, DOM, or external random source can influence the outcome of a tick.
import { isCampus, campusTile, campusTrees } from './campus.js'
import { isLand, landTiles, landSpots } from './lands.js'
import { scatterSupplies, deposits } from './supplies.js'
import { scatterPosts, startTrade, runTrade } from './trade.js'
import { gatherPercent, GATHER_RADIUS } from './economy.js'
import { assignFarm, assignGatherers, farmer, gatherOrder, hunt, nextHarvest, pickFarmer, stationFor, takeHarvest, yields } from './harvest.js'
import { counters as report, milestone, sampleReport, reportCasualty } from './results-data.js'
import { normalizeTuning, lateAges, counters as stockCounters } from './tuning.js'
import { CARDS } from './cards.js'
import { newBook, tickBook, cycleCard, castSpell, spendMana, botSpell } from './spells.js'
import { award } from './deeds.js'
import { resolveColors } from './colors.js'
import { createOrders, hiddenObstacle } from './orders.js'
import { siteAccess } from './wall-builders.js'
import { QUEUE_LIMIT } from './queue-limit.js'
import { monument, monumentError, objectiveTarget, updateObjectives } from './objectives.js'
import { scatterSites, siteRadius, siteIncome, monkSite } from './sites.js'
import { defenses, isFence, isGate, gateUpgrade, refreshPassage, forgetPassage, movementGrid, plannedGrid, stepsFrom, clearStep, plot, solidGround,
  seekShelter, enterShelter, unload, fallOfTown, protectWorkers, guardApproach } from './defenses.js'
import { ageFor, advanceError, registerResearch, researchError, upgradedStats, armoredHit,
  finishUpgrade, grantIncome, chooseBranch, missingPathBuilding, chooseResearch } from './progression.js'
import { conquestSite, isLandmark, landmarkInfo, landmarkType, landmarkError, registerLandmarks } from './landmarks.js'
import { davisBuildRate, davisTrainingRate, davisDefense, davisSiege, davisTaxes } from './davis.js'

export const POP_LIMIT = 200
// Hundredths per simulation tick, before station upgrades and clan bonuses.
export const GATHER_RATES = Object.freeze({food:12,gold:10})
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
const routeCache = new WeakMap(), builderCache = new WeakMap()
const work = new Uint16Array(CELLS)
function field(s, goal, team=0, breach=false, planned=false) {
  const cache = planned?builderCache:routeCache
  let fields = cache.get(s)
  if (!fields) cache.set(s, fields = new Map())
  const key=goal+CELLS*(breach?-team:team)
  if (fields.has(key)) return fields.get(key)
  if (fields.size >= 768) fields.delete(fields.keys().next().value)
  const out = new Int16Array(CELLS).fill(-1)
  const blocked = planned?plannedGrid(s,team):movementGrid(s,team,breach)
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
  fields.set(key,out)
  return out
}
// Builders walk up to a plan as if it already stood, along with everything
// else the team has planned. So a villager who builds a wall never finishes on
// the wrong side of it. Anyone else may still pass.
function builderGrid(s,u) {
  const job=u.order
  if(!job||job.kind!=='build')return null
  const b=s.ids[job.target]
  if(!b||!b.plan&&!isFence(b.type))return null
  const grid=plannedGrid(s,s.players[u.p].team)
  return grid===movementGrid(s,s.fences?s.players[u.p].team:0)||grid[at(u)]?null:grid
}
function waypoint(s,u,point) {
  const here=at(u), goal=at(point)
  if (goal===here) return point
  let team=s.fences?s.players[u.p].team:0
  let blocked=movementGrid(s,team)
  const line=builderGrid(s,u)
  if(line&&field(s,goal,s.players[u.p].team,false,true)[here]>=0){
    team=s.players[u.p].team
    blocked=line
  }
  // A short unobstructed chase has a direct shortest path. Check it before
  // allocating a full distance map for every tile a moving target visits.
  const tx=Math.floor(point.x),ty=Math.floor(point.y)
  let cx=Math.floor(u.x),cy=Math.floor(u.y)
  if(Math.abs(tx-cx)<=12 && Math.abs(ty-cy)<=12 && !blocked[goal]){
    let first
    while(cx!==tx || cy!==ty){
      const dx=Math.sign(tx-cx),dy=Math.sign(ty-cy),i=cy*N+cx
      if(blocked[i+dx+dy*N] || (dx&&dy&&(blocked[i+dx]||blocked[i+dy*N])))break
      cx+=dx;cy+=dy
      first??=cy*N+cx
    }
    if(cx===tx&&cy===ty)return first===goal?point:center(first)
  }
  let grid=field(s,goal,team,false,blocked===line)
  const actual=blocked
  if(grid[here]<0&&s.fences&&
    (u.order?.kind==='attack'||u.order?.kind==='attackMove'||u.foe)){
    // An army cut off by an enemy wall approaches a breach point. Only the
    // route hint ignores fortifications. Real steps still require clear land.
    grid=field(s,goal,team,true)
    blocked=movementGrid(s,team,true)
  }
  let best=here, length=grid[here], tie=Infinity
  if (length===0) return center(here)
  const x=Math.floor(u.x),y=Math.floor(u.y)
  for (let dx=-1;dx<=1;dx++) for (let dy=-1;dy<=1;dy++) {
    if (!inside(x+dx,y+dy)) continue
    const to=here+dx+dy*N
    if (grid[to]<0 || grid[to]>=grid[here] || grid[to]>length) continue
    if (dx && dy && (blocked[here+dx] || blocked[here+dy*N])) continue
    const score=sq(x+dx+.5-point.x) + sq(y+dy+.5-point.y)
    if (grid[to]<length || score<tie) { best=to; length=grid[to]; tie=score }
  }
  if (best===here) return null
  if(actual!==blocked){
    for(const i of [best,y*N+best%N,x+Math.floor(best/N)*N]){
      if(!actual[i])continue
      u.breach=s.fences[i]
      return null
    }
  }
  return best===goal ? point : center(best)
}

export const TYPES = {
  monument,
  ...defenses,
  worker: {name:'Villager',kind:'unit',food:40,time:75,radius:.3,hp:50,sight:6,speed:2.35,range:.55,damage:6,delay:19},
  trader:{name:'Trader',kind:'unit',food:65,gold:25,time:105,radius:.4,hp:90,sight:7,speed:3.25,range:0,damage:0,delay:0},
  post:{name:'Trade Post',kind:'resource',radius:.85,hp:1},
  school:{name:'Military School',kind:'building',food:140,gold:80,time:120,radius:1.5,hp:680,sight:6,trains:['spear','archer','rider','siege']},
  market:{name:'Market',kind:'building',food:90,gold:20,time:100,radius:1.5,hp:650,sight:7,trains:['trader']},
  monastery:{name:'Monastery',kind:'building',food:100,gold:70,time:110,radius:1.5,hp:725,sight:8,trains:['monk','planeswalker']},
  mill:{name:'Mill',kind:'building',food:50,time:65,radius:.65,hp:380,sight:6,trains:['tools']},
  mine:{name:'Mining Camp',kind:'building',food:50,time:65,radius:.65,hp:380,sight:6,trains:['tools']},
  farm:{name:'Farm',kind:'building',gold:50,time:65,radius:1,hp:320,sight:4,trains:[]},
  tools:{name:'Improved Tools',kind:'upgrade',food:50,gold:25,time:120,radius:0},
  age3:{name:'Age III',kind:'upgrade',food:800,gold:500,time:600,radius:0},
  blacksmith:{name:'Blacksmith',kind:'building',food:85,gold:60,time:90,radius:1.5,hp:730,sight:6,trains:[]},
  monk: {name:'Monk',kind:'unit',gold:50,time:80,radius:.3,hp:90,sight:8,speed:3,range:0,damage:0,delay:0},
  scout: {name:'Scout',kind:'unit',food:55,time:70,radius:.4,hp:110,sight:14,speed:4.8,range:.6,damage:2,delay:10},
  spear: {name:'Spearman',kind:'unit',food:55,gold:10,time:85,radius:.3,hp:80,sight:7,speed:2.5,range:1.05,damage:7,delay:9},
  archer: {name:'Archer',kind:'unit',food:45,gold:25,time:90,radius:.3,hp:60,sight:8,speed:2.5,range:5.6,damage:4,delay:8},
  rider: {name:'Rider',kind:'unit',food:65,gold:30,time:105,radius:.4,hp:110,sight:8,speed:3.8,range:.65,damage:8,delay:9,plates:2},
  siege: {name:'Catapult',kind:'unit',food:140,gold:140,time:200,radius:.6,hp:110,sight:10,speed:1.6,range:9,damage:14,delay:34},
  // Paid specialists share their parent role for formations, upgrades and
  // selection. The variant remains on the recruit for stats and targeting.
  guard:{name:'Guard',kind:'unit',base:'spear',minAge:2,food:75,gold:25,time:105,radius:.3,hp:120,sight:7,speed:2.25,range:.75,damage:10,delay:7,armor:3,plates:3},
  crossbow:{name:'Crossbow',kind:'unit',base:'archer',minAge:3,food:60,gold:40,time:110,radius:.3,hp:80,sight:8,speed:2.25,range:5.6,damage:11,delay:11},
  planeswalker:{name:'Planeswalker',kind:'unit',base:'archer',minAge:2,food:85,gold:90,time:160,radius:.3,hp:85,sight:8,speed:2.45,range:6.2,damage:18,delay:20},
  ram:{name:'Battering Ram',kind:'unit',base:'siege',minAge:2,food:110,gold:65,time:175,radius:.6,hp:410,sight:8,speed:1.5,range:1,damage:90,delay:26,plates:6},
  behemoth:{name:'Quakehorn',kind:'unit',base:'siege',minAge:3,food:300,gold:200,time:400,radius:.6,hp:500,sight:10,speed:1.35,range:5.5,damage:52,delay:40},
  keep:{name:'Town Center',kind:'building',radius:1.5,hp:2800,sight:14,range:6.5,damage:18,delay:10,trains:['worker','scout','age','monk','age3']},
  house:{name:'House',kind:'building',food:65,time:55,radius:.65,hp:340,sight:5,trains:[]},
  barracks:{name:'Barracks',kind:'building',food:90,gold:35,time:90,radius:1.5,hp:710,sight:6,trains:['spear','guard']},
  range:{name:'Archery Range',kind:'building',food:90,gold:35,time:90,radius:1.5,hp:650,sight:7,trains:['archer','crossbow']},
  stable:{name:'Stable',kind:'building',food:90,gold:35,time:90,radius:1.5,hp:710,sight:6,trains:['rider']},
  workshop:{name:'Workshop',kind:'building',food:100,gold:85,time:100,radius:1.5,hp:670,sight:6,trains:['siege','ram','behemoth']},
  tower:{name:'Watchtower',kind:'building',food:80,gold:65,time:95,radius:.65,hp:580,sight:10,range:7,damage:15,delay:12,trains:[]},
  age:{name:'Age II',kind:'upgrade',food:350,gold:200,time:300,radius:0},
  food:{name:'Berry patch',kind:'resource',radius:.55},
  wood:{name:'Tree',kind:'scenery',radius:.55},
  gold:{name:'Gold vein',kind:'resource',radius:.55},
  deer:{name:'Deer',kind:'resource',radius:.48},
  relic:{name:'Bud Light',kind:'resource',radius:.48,hp:1}
}
// Troops harden with every age, as they do in Age of Empires 4. The entries in
// TYPES hold each unit's first available age. Health and damage follow the
// published AoE4 values, with attack intervals halved because troops here also
// cross the ground at twice AoE4's pace. Clan bonuses stay on top of the ranks.
const ranks={
  spear:{2:{hp:90,damage:8},3:{hp:110,damage:9}},
  guard:{3:{hp:155,damage:12,armor:4,plates:4}},
  archer:{2:{hp:70,damage:5},3:{hp:80,damage:7}},
  crossbow:{3:{}},
  rider:{2:{hp:125,damage:9},3:{hp:155,damage:11,plates:3}},
  siege:{3:{hp:130,damage:18}},
  ram:{3:{}},
  scout:{3:{}},
  worker:{3:{}}
}
function rankedStats(base,type,age){
  const rank=ranks[type]?.[age]
  // Clan inventions without an AoE4 counterpart keep a flat final-age bonus.
  if(!rank)return ranks[type]||age<3||!base.damage?base:{...base,damage:base.damage*1.25}
  const stock=TYPES[type],out={...base}
  if(rank.hp)out.hp=base.hp+rank.hp-stock.hp
  if(rank.damage)out.damage=base.damage*rank.damage/stock.damage
  if(rank.armor)out.armor=rank.armor
  if(rank.plates)out.plates=rank.plates
  return out
}
registerLandmarks(TYPES)
// Treat each branch and its corresponding AI savings goal as one price.
// Under default rules solo and online use the same prices.
const ageSettings=new Map()
for(const spec of lateAges){
  for(const type of ['age'+spec.age,landmarkType(spec.age,0),landmarkType(spec.age,1)])
    ageSettings.set(type,spec)
}
registerResearch(TYPES)
const workPaths=(g,e)=>field(g,at(e),g.fences?g.players[e.p].team:0)
const orders=createOrders({TYPES,order,plotMap,obscured,tell,cost,foundation,command,march,visibleFoe,canStrike,contact,nearby,statsFor,face,fire,walk,acquire,workPaths})
export const POWERS = {
  mooks:{name:'Sonic Burp',desc:'Blast enemies for 46 damage and stun troops for 1.5 seconds.',passive:'Bagel ovens produce 1.5 extra food per second.',cd:520,radius:4.5,damage:46,stun:15},
  burd:{name:'Fish Hook',desc:'Reel enemies into a cluster, dealing 32 damage and stunning them for 3 seconds.',passive:'Optimized fishing scripts boost all gathering by 15%.',cd:450,radius:5.5,damage:32,stun:30},
  mooch:{name:'Bear Blitz',desc:'Hurl a Chicago tackle for 72 damage in a tight area.',passive:'Troops steal up to 2 food per hit. Camels steal up to 5.',cd:550,radius:3.5,damage:72},
  salmon:{name:'Chip Chord',desc:'Shower enemies with tortilla chips for 43 damage in a wide area.',passive:'Collect your squad for 15% less food and gold per unit.',cd:480,radius:5.5,damage:43},
  husky:{name:'Camera Flash',desc:'Blind troops for 2 seconds and defenses for 6 seconds.',passive:'Archers and catapults fire peanuts for 25% more damage.',cd:500,radius:5,stun:60},
  josh:{name:'Coconut Charge',desc:'Heal your units for 30 HP and grant 35% more movement speed for 8 seconds.',passive:'Villagers build 25% faster. Each house grows 1 food every 2 seconds.',cd:500,radius:6,heal:30,haste:35,duration:80},
  davis:{name:'Fore!',desc:'Rain golf balls on enemies for 43 damage in a wide area.',passive:'Range Cards give Iron Archers one extra tile of reach.',cd:480,radius:5.5,damage:43}
}
// Shared stat records keep upgrades local to the owner, including when two
// players use the same clan but only one has reached Age II.
const penny={...TYPES.scout,speed:TYPES.scout.speed*1.2}
const agent={...TYPES.scout,sight:TYPES.scout.sight+3}
const mounted={...TYPES.rider,hp:TYPES.rider.hp+20}
const glasses={...TYPES.archer,range:TYPES.archer.range+1.4,sight:10}
const longBow={...TYPES.archer,range:TYPES.archer.range+1}
const wizard={...TYPES.archer,damage:TYPES.archer.damage*1.25}
const boltStats={
  husky:{...TYPES.crossbow,damage:TYPES.crossbow.damage*1.25},
  salmon:{...TYPES.crossbow,range:TYPES.crossbow.range+1.4,sight:10},
  josh:{...TYPES.crossbow,range:TYPES.crossbow.range+1}
}
const boulder={...TYPES.siege,damage:TYPES.siege.damage*1.25}
// A 25% faster build rate takes four ticks for every five base work ticks.
// Each build time is divisible by five, so no fractional ticks are lost.
const heronCannon={...TYPES.siege,range:10.5,damage:25,delay:45,speed:1.45,sight:11}
const lodge=[null,TYPES.keep,{...TYPES.keep,range:7.5},{...TYPES.keep,range:8.5},{...TYPES.keep,range:9.5}]
const joshStats={
  archer:longBow,
  scout:{...TYPES.scout,damage:6},
  rider:{...TYPES.rider,hp:TYPES.rider.hp-15,speed:4.37},
  siege:{...TYPES.siege,hp:TYPES.siege.hp+20}
}
const buildable=Object.keys(TYPES).filter(type=>TYPES[type].kind==='building' && TYPES[type].time)
for(const type of buildable){
  joshStats[type]={...TYPES[type],time:TYPES[type].time*4/5}
}
joshStats.tower.range+=1.5
const eliteStats=new WeakMap()
const academyStats=new WeakMap()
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
    case 'power.davis':return 'Rain golf balls on enemies for '+s.damage+' damage.'
    case 'power.husky':return s.stun?'Blind troops for '+Math.round(s.stun/3)/HZ+' s and defenses for '+s.stun/HZ+' s.':'Blind effect disabled.'
    case 'power.josh':return 'Heal your units for '+s.heal+' HP.'+
      (s.haste&&s.duration?' Gain '+s.haste+'% movement speed for '+s.duration/HZ+' s.':'')
  }
}
export function powerFor(player){
  const base=POWERS[player.faction]
  return player.tuning?tunedRecord(player.tuning,base,'power.'+player.faction,powerFields):base
}
export function statsFor(owner,type=owner.variant||owner.type) {
  let base=clanStats(owner,type)
  if(owner.soloPace&&ageSettings.has(type)){
    const spec=ageSettings.get(type)
    const price=owner.tuning?.[spec.id+'.cost']??100
    const duration=owner.tuning?.[spec.id+'.time']??100
    // Preserve Josh's build bonus. Davis's build rate is applied below.
    const time=Math.round(spec.time*duration*base.time/(100*TYPES[type].time))
    base={...base,food:Math.round(spec.food*price/100),gold:Math.round(spec.gold*price/100),time}
  }
  if(owner.age>=2 && base.kind==='unit'){
    let ages=eliteStats.get(base)
    if(!ages)eliteStats.set(base,ages=[])
    base=ages[owner.age]??=rankedStats(base,type,owner.age)
  }
  if(owner.bonuses)base=upgradedStats(base,base.base||type,owner.bonuses)
  if(owner.twins&&(base.kind==='building'||type==='siege'||base.base==='siege')){
    const rate=base.kind==='building'?davisDefense(owner):davisSiege(owner)
    let cache=academyStats.get(base)
    if(!cache)academyStats.set(base,cache=new Map())
    if(!cache.has(rate)){
      const record={...base}
      if(base.kind==='building'&&base.time)record.time=Math.ceil(base.time/davisBuildRate(owner))
      if(base.damage)record.damage=base.damage*rate
      cache.set(rate,record)
    }
    base=cache.get(rate)
  }
  return owner.tuning&&base.kind==='unit'?tunedRecord(owner.tuning,base,base.base||type,unitFields):base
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
  for(const e of g.sheltered?[...g.entities,...Object.values(g.sheltered)]:g.entities){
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
        const key=(TYPES[q.type].base||q.type)+'.cost'
        if(e.tuning?.[key]!==values[key])q.paid??=cost(e,q.type)
      }
      attach(e)
    }
  }
  return values
}
function clanStats(owner,type) {
  if(type==='crossbow')return boltStats[owner.faction]||TYPES.crossbow
  if(owner.faction==='josh' && joshStats[type])return joshStats[type]
  if(type==='siege' && owner.faction==='mooks' && owner.age>=3)return heronCannon
  if(type==='keep' && owner.faction==='husky')return lodge[owner.age]||TYPES.keep
  if(type==='scout' && owner.faction==='mooks')return penny
  if(type==='scout' && owner.faction==='mooch')return agent
  if(type==='rider' && (owner.faction==='burd' || (owner.faction==='salmon' && owner.age>=2)))return mounted
  if(type==='archer' && owner.faction==='salmon' && owner.age>=2)return glasses
  if(type==='archer' && owner.faction==='husky')return wizard
  if(type==='archer' && owner.faction==='davis')return longBow
  if(type==='siege' && owner.faction==='husky')return boulder
  return TYPES[type]
}
const resources=Object.keys(GATHER_RATES)
const counters={spear:'rider',rider:'archer',archer:'spear'}
const housing=e=>e.type==='house'||(e.type==='mill'&&e.faction==='husky')
const schoolTicks={spear:450,archer:500,rider:650,siege:950}
export const schoolTime=type=>schoolTicks[type]
const stationTypes=['mill','mine']
const schoolCount=(g,p)=>g.entities.filter(e=>e.p===p.id&&e.type==='school'&&e.hp>0).length
const unarmed=e=>e.type==='monk'||e.type==='trader'
const ally=(g,a,b)=>a>=0 && b>=0 && g.players[a].team===g.players[b].team
const isUnit=e=>TYPES[e.type].kind==='unit'
const isBuilding=e=>TYPES[e.type].kind==='building'
const rad=e=>TYPES[e.type].radius
const living=e=>e && e.hp>0&&!e.sheltered
const roundTile=a=>Math.floor(a)+.5

export function cost(player, type) {
  const t=player.soloPace&&ageSettings.has(type)?statsFor(player,type):TYPES[type]
  const discount=t.kind==='unit' && player.faction==='salmon' ? .85 : 1
  const result={}
  for (const r of resources) result[r]=Math.round((t[r]||0)*discount)
  if(t.kind==='unit' && player.tuning){
    const pct=player.tuning[(t.base||type)+'.cost']
    if(pct!==undefined)for(const r of resources)result[r]=Math.round(result[r]*pct/100)
  }
  if(player.faction==='burd'&&stationTypes.includes(type))result.food=40
  if(player.faction==='salmon'&&type==='mill')result.food=35
  return result
}
function enough(p,type) {
  const price=cost(p,type)
  return resources.every(r=>p[r]>=(price[r]??0))
}
function pay(p,type) {
  const price=cost(p,type)
  for (const r of resources) p[r]-=price[r]??0
  return price
}

export function place(g,type,p,x,y,amount=0,progress=1,id=g.next++) {
  const stat=p<0 ? TYPES[type] : statsFor(g.players[p],type)
  const e={id,type,p,x,y,hp:stat.hp||amount,maxHp:stat.hp||amount}
  if(stat.base){e.type=stat.base;e.variant=type}
  if (p<0) e.amount=amount
  else {
    const {faction,age}=g.players[p]
    if(g.players[p].soloPace&&ageSettings.has(type))e.soloPace=true
    if(g.players[p].twins)Object.assign(e,{twins:g.players[p].twins,paths:g.players[p].paths})
    if(g.players[p].bonuses)e.bonuses=g.players[p].bonuses
    if(g.tuning)e.tuning=g.tuning
    Object.assign(e,{faction,age,flip:false,moving:false,hit:-100,stun:0,delay:0})
    if (isUnit(e)) {
      Object.assign(e,{order:null,foe:0,pending:[]})
      if(type==='monk')Object.assign(e,{carrying:false,relicId:null})
    }
    else {
      Object.assign(e,{progress,queue:[],plan:null})
      if(type==='monastery'||type==='keep')Object.assign(e,{relics:0,stored:[]})
      if(type==='keep')e.garrison=[]
      if(type==='monument')g.players[p].monument=e.id
      if(stat.trains.includes('tools'))e.upgraded=false
      if(type==='school')Object.assign(e,{autoType:'spear',paused:false,autoLeft:schoolTicks.spear})
      if (progress<1) e.hp=Math.round(e.maxHp*.12)
      if(progress>0)footprint(g,e,true)
      else{
        e.plan={since:g.tick,size:type==='farm'?-1:Math.floor(rad(e))}
        forgetPlans(g)
      }
    }
  }
  g.entities.push(e)
  g.ids[e.id]=e
  return e
}
function footprint(g,e,placed) {
  // A field reserves space for construction, but never blocks a path.
  if(e.type==='farm')return
  const r=Math.floor(rad(e))
  for (let dy=-r;dy<=r;dy++) for (let dx=-r;dx<=r;dx++) g.blocked[cell(e.x+dx,e.y+dy)]=placed?1:0
  routeCache.delete(g)
  builderCache.delete(g)
  refreshPassage(g,e,placed)
}
function forgetPlans(g){
  builderCache.delete(g)
  forgetPassage(g)
}

const starts = {
  2:[[14,14],[65,65]],
  3:[[12,13],[67,13],[39,66]],
  4:[[13,13],[66,66],[13,66],[66,13]],
  5:[[12,12],[67,67],[39,12],[12,67],[67,12]],
  6:[[12,12],[67,67],[39,12],[39,67],[67,12],[12,67]]
}
// Keep all four allies north of the river. On The Isles, stagger the
// middle towns so their mines and deer stay clear of both channels.
const coopStarts=[[11,12],[30,12],[49,12],[68,12],[20,67],[59,67]]
const coopIsles=[[12,14],[34,9],[45,18],[67,14],[12,67],[67,67]]
// Friends against computers can split six seats any way they like. The larger
// side takes the north edge, where every map has room for a line of four.
// Each spot already hosts a town in another format, clear of water and mines.
function coopPositions(map,friends,rivals){
  const large=Math.max(friends,rivals),small=Math.min(friends,rivals)
  const four=map==='isles'?coopIsles:coopStarts,row=[[12,12],[39,12],[67,12]],corners=[[12,67],[67,67]]
  const north=[[[14,14]],[[13,13],[66,13]],row,four.slice(0,4),row.concat(corners)][large-1]
  const south=small===1?[large===1?[65,65]:[39,67]]:small===3?[[12,67],[39,67],[67,67]]:
    large===2?[[13,66],[66,66]]:large===4?four.slice(4):corners
  return north.concat(south)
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
  const land=isLand(g.map)&&landTiles(g.map,g.seed,g.starts,g.players.map(p=>p.team))
  for(let i=0;i<CELLS;i++){
    const tile=land?land.tiles[i]:terrain(i%N,Math.floor(i/N))
    g.tiles[i]=tile
    g.blocked[i]=tile==='water'||tile==='cliff'||tile==='forest'?1:0
  }
  if(land)g.ways=land.ways
  const wet=(i,ok)=>ok&&g.tiles[i]==='water'
  for(let i=0;i<CELLS;i++) if (g.tiles[i]==='grass') {
    const x=i%N
    if (wet(i-N,i>=N)||wet(i+N,i<CELLS-N)||wet(i-1,x>0)||wet(i+1,x<N-1)) g.tiles[i]='sand'
  }
}
function startTown(g,p) {
  const {x,y}=g.starts[p.id], dir=y>40?-1:1
  const add=(t,dx,dy,n)=>place(g,t,-1,x+dir*dx,y+dir*dy,n)
  place(g,'keep',p.id,x,y)
  const berries=add('food',-5,2,900)
  add('food',-6,1,900); add('food',-5,0,900)
  const vein=deposits.home.amount,ore=add('gold',5,3,vein)
  add('gold',6,4,vein); add('gold',6,3,vein)
  add('wood',2,-5,260)
  for(const [dx,dy] of [[3,-5],[1,-6],[2,-6],[4,-5],[0,-5],[-1,-5],[-1,-6],[0,-7],[1,-7],[4,-7],[3,-6]]) add('wood',dx,dy,260)
  const recruit=(t,dx,dy)=>place(g,t,p.id,x+dir*dx,y+dir*dy)
  for (const [dx,dy,target] of [[-3,2,berries],[-3,1,berries],[-3,0,berries],[3,2,ore],[3,3,ore]]) {
    const worker=recruit('worker',dx,dy)
    if(target) worker.order={kind:'gather',target:target.id,resource:target.type}
  }
  recruit('scout',-2,4)
}
// Independent of the terrain generator's PRNG and the unit ID allocator.
// Prefer a clear, reachable 3x3 patch around each central map anchor.
function scatterRelics(g){
  const occupied=new Uint8Array(CELLS)
  for(const e of g.entities)occupied[at(e)]=1
  const connected=field(g,at(g.entities.find(e=>e.type==='scout')))
  const chosen=[],circles=isLand(g.map)?landSpots(g.map,g.starts).sites:[]
  for(const [cx,cy] of [[40,40],[23,29],[56,29],[23,50],[56,50]]){
    let best,score=Infinity
    for(let y=17;y<=62;y++)for(let x=7;x<=72;x++){
      const i=cell(x,y),distance=sq(x-cx)+sq(y-cy)
      if(distance>=score || occupied[i] || connected[i]<0 || g.tiles[i]!=='grass')continue
      const pt=center(i)
      if(g.starts.some(base=>d2(base,pt)<sq(17)) || chosen.some(a=>d2(a,pt)<sq(11)) || circles.some(a=>d2(a,pt)<sq(4.2)))continue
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
  if(format==='4v2'){
    if(players.length!==6)throw Error('Invalid team sizes')
    return players.map((p,slot)=>{
      const team=slot<4?1:2
      if((p.team??team)!==team||(team===2&&!p.bot))throw Error('Invalid co-op teams')
      return {team,slot}
    })
  }
  if(format==='coop'){
    const friends=players.filter(p=>p.team===1).length,rivals=players.length-friends
    if(players.length>6||!friends||!rivals||players.some(p=>p.team!==1&&(p.team!==2||!p.bot)))throw Error('Invalid co-op teams')
    const next=friends<rivals?[rivals,0]:[0,friends]
    return players.map(({team})=>({team,slot:next[team-1]++}))
  }
  const rows={'2v2':[[0,3],[2,1]],'3v3':[[0,2,4],[5,3,1]],'2v2v2':[[0,2],[4,1],[3,5]]}
  const groups=Object.hasOwn(rows,format)?rows[format]:null
  if(!groups)return players.map((_,i)=>({team:i+1,slot:i}))
  const teams=players.map((p,i)=>p.team??(i%groups.length+1))
  if(players.length!==groups.flat().length || groups.some((row,i)=>teams.filter(t=>t===i+1).length!==row.length))throw Error('Invalid team sizes')
  return teams.map(team=>({team,slot:groups[team-1].shift()}))
}
export function createGame({seed=1,map='valley',difficulty='standard',players,format='ffa',objectives=false,landmarks=false,soloPace=false}) {
  const seats=layout(format,players),colors=resolveColors(players)
  const friends=seats.filter(seat=>seat.team===1).length
  const positions=format==='coop'?coopPositions(map,friends,seats.length-friends):
    format==='4v2'?(map==='isles'?coopIsles:coopStarts):starts[players.length]
  const masks=new Map()
  for(const {team} of seats)if(!masks.has(team))masks.set(team,new Uint8Array(CELLS))
  const g={
    format,seed,map,difficulty,objectives:objectives===true,rng:seed>>>0,tick:0,winner:null,tiles:[],entities:[],ids:{},next:1,fx:[],
    blocked:new Uint8Array(CELLS),masks:seats.map(seat=>masks.get(seat.team)),sheltered:{},
    starts:seats.map(({slot})=>{const [x,y]=positions[slot];return {x:x+.5,y:y+.5}}),
    players:players.map(({name,faction,bot,difficulty:override},id)=>({
      id,team:seats[id].team,name,faction,bot:!!bot,color:colors[id],food:280,gold:150,pop:6,cap:14,age:1,
      // Only solo setups supply a per-seat difficulty. Keep the original LAN state shape.
      ...(bot && Object.hasOwn(levels,override)?{difficulty:override}:{}),
      deeds:0,cooldown:0,...(faction==='husky'?{book:newBook()}:{}),dead:false,kills:0,buildings:0,bank:{gold:0,food:0},reserved:0,
      relics:0,relicTicks:[],paths:{},research:{}
    }))
  }
  // Older rooms have no rules flag and must replay the original age jobs.
  if(landmarks===true){
    g.landmarks=true
    if(soloPace===true)for(const p of g.players)p.soloPace=true
    for(const p of g.players)if(p.faction==='davis')p.twins={}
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
    for (const {x,y,amount,tree,solid} of campusTrees(g.map,g.seed,g.starts)) {
      const e=place(g,'wood',-1,x,y,amount)
      if(tree)e.tree=tree
      if(g.map==='woods' && solid===true){
        e.solid=true
        footprint(g,e,true)
      }
    }
  }
  scatterSupplies(g,place,field)
  delete g.ways
  scatterRelics(g)
  scatterPosts(g,place,field)
  if(g.objectives)scatterSites(g,field)
  updateSight(g)
  sampleReport(g)
  return g
}

// Fog remembers terrain, but only current sight reveals enemies. Drawing a
// circle as cached horizontal spans also keeps six-seat replay inexpensive.
const spans=new Map()
export function updateSight(g) {
  for (const mask of new Set(g.masks)) {
    for(let i=0;i<CELLS;i++) if (mask[i]===2) mask[i]=1
  }
  for (const e of g.entities) {
    if (e.p<0 || !living(e)) continue
    const mask=g.masks[e.p],x=Math.floor(e.x),y=Math.floor(e.y)
    if(e.progress<1 && e.plan) continue
    const r=e.progress<1 ? 3 : statsFor(e).sight
    if(!spans.has(r)) spans.set(r,Array.from({length:r*2+1},(_,i)=>Math.floor(Math.sqrt(sq(r)-sq(i-r)))))
    const widths=spans.get(r)
    for(let j=Math.max(0,y-r);j<=Math.min(N-1,y+r);j++) {
      const w=widths[j-y+r]
      mask.fill(2,j*N+Math.max(0,x-w),j*N+Math.min(N,x+w+1))
    }
  }
  if(g.sandbox?.reveal)g.masks[0].fill(2)
}
export const vision=(g,pid)=>g.masks[pid]

// Reasons shared by construction orders and the local placement preview.
// None of these checks explore map cells or inspect opponents.
export function buildRequirement(g,p,type) {
  if(!p || p.dead || !buildable.includes(type))return 'Cannot build here'
  if(isLandmark(type))return landmarkError(g,p,type)
  if(type==='monument')return monumentError(g,p)
  if(type==='school'){
    if(p.faction!=='mooks')return 'Only Heron can build Military Schools'
    if(schoolCount(g,p)>=p.age+1)return 'Military School limit reached for this age'
  }
  const age=defenses[type]?.age??(['blacksmith','workshop','market','monastery'].includes(type)?2:1)
  if(p.age<age)return 'Advance to Age '+['','I','II','III'][age]+' first'
}
// Map cells, not the wider combat radius of a small building, determine
// where two foundations meet. Walkable fields reserve a two-tile square.
const plotRadius=type=>type==='farm'?1:Math.floor(TYPES[type].radius)+.5
export function constructionMargin(type,other){
  return TYPES[other].kind==='building'?plotRadius(type)+plotRadius(other):
    TYPES[type].radius+TYPES[other].radius
}
// Everything explored may be built on, whether or not it is in sight. Terrain,
// resources and the team's own buildings stay known under the fog. A rival's
// building is known only while it can be seen, and a rival's plans never are.
const knows=(g,p,e)=>e.p<0?g.masks[p.id][at(e)]>0:
  ally(g,p.id,e.p)||!e.plan&&g.masks[p.id][at(e)]===2
// Loose trees are scenery. Troops walk between them, and builders clear them.
const scrub=e=>e.type==='wood'&&!e.solid
const reserves=(e,type)=>e.solid&&isFence(type)?1:constructionMargin(type,e.type)
// Judge a site by what its owner can know. That is what the preview shows.
// Once the order is carried out, "sure" also counts what the fog still hides.
function canPlace(g,p,type,x,y,sure=false) {
  return !buildRequirement(g,p,type)&&clearSite(g,p,type,x,y,sure)
}
function clearSite(g,p,type,x,y,sure,self) {
  if(!Number.isFinite(x)||!Number.isFinite(y))return false
  const r=Math.floor(TYPES[type].radius),mask=g.masks[p.id]
  x=roundTile(x);y=roundTile(y)
  for(let dx=-r;dx<=r;dx++) for(let dy=-r;dy<=r;dy++) {
    const i=cell(x+dx,y+dy)
    if(!inside(x+dx,y+dy) || !mask[i] || g.tiles[i]==='bridge') return false
    if(g.blocked[i] && (sure||mask[i]===2||solidGround(g.tiles[i]))) return false
  }
  if(g.sites?.some(s=>sq(Math.max(0,Math.abs(x-s.x)-r-.5))+
      sq(Math.max(0,Math.abs(y-s.y)-r-.5))<sq(siteRadius)))return false
  // Units step off a site when the work starts, so they never rule one out.
  for (const e of g.entities) {
    if (e===self||!living(e)||isUnit(e)||scrub(e)) continue
    if (sure?e.p>=0&&e.plan&&!ally(g,p.id,e.p):!knows(g,p,e)) continue
    // A can dropped beside a site after it was planned is no reason to stop.
    if (self&&e.type==='relic') continue
    // A wall can meet the edge of a solid forest cell. Walkable resources
    // still reserve their full interaction space.
    const margin=reserves(e,type)
    if(Math.abs(x-e.x)<margin && Math.abs(y-e.y)<margin) return false
  }
  return true
}
// The whole map at once, by the same rules and as its owner knows it. A site
// is good when all its tiles are free. Walls can also join onto solid tiles.
export function plotMap(g,pid,type) {
  const p=g.players[pid],mask=g.masks[pid],out=new Uint8Array(CELLS)
  const r=Math.floor(TYPES[type].radius)
  for(let i=0;i<CELLS;i++){
    if(!mask[i])out[i]=plot.unknown
    else if(g.blocked[i]&&(mask[i]===2||solidGround(g.tiles[i])))out[i]=plot.solid
    else if(g.tiles[i]==='bridge')out[i]=plot.taken
  }
  // Tiles whose centers are nearer than "reach" along both axes.
  const mark=(x,y,reach,value,test)=>{
    for(let b=Math.max(0,Math.floor(y-reach));b<=Math.min(N-1,Math.ceil(y+reach));b++){
      if(Math.abs(b+.5-y)>=reach)continue
      for(let a=Math.max(0,Math.floor(x-reach));a<=Math.min(N-1,Math.ceil(x+reach));a++){
        const i=a+b*N
        if(Math.abs(a+.5-x)>=reach||out[i]===plot.unknown||test&&!test(a+.5,b+.5))continue
        if(value===plot.solid||!out[i])out[i]=value
      }
    }
  }
  for(const s of g.sites||[])mark(s.x,s.y,siteRadius+.5,plot.taken,(x,y)=>
    sq(Math.max(0,Math.abs(x-s.x)-.5))+sq(Math.max(0,Math.abs(y-s.y)-.5))<sq(siteRadius))
  for(const e of g.entities){
    if(!living(e)||isUnit(e)||scrub(e)||!knows(g,p,e))continue
    mark(e.x,e.y,reserves(e,type)-r,plot.taken)
    if(isBuilding(e)?e.type!=='farm':e.solid)mark(e.x,e.y,Math.floor(rad(e))+.5,plot.solid)
    // Another team walks through its own gate, so it closes nothing.
    if(isGate(e.type)&&!ally(g,pid,e.p))out[at(e)]=plot.taken
  }
  return out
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
// Grid coordinates are world units. A two-unit field exactly meets the
// next plot's edge, even when the mill was placed on an odd-numbered tile.
const farmRing=[[0,-2],[2,-2],[2,0],[2,2],[0,2],[-2,2],[-2,0],[-2,-2]]
function farmSite(g,p,x,y,attempt) {
  const point={x,y}
  // Entities are in ID order, so ties favor the first foundation.
  const anchor=(type,r)=>closest(point,g.entities,
    e=>e.p===p.id&&e.type===type&&living(e)&&d2(point,e)<=r*r)
  const mill=anchor('mill',4.5)
  if(mill&&d2(point,mill)<=1){
    if(attempt)Object.assign(attempt,{x:mill.x,y:mill.y,ring:true})
    for(const [dx,dy] of farmRing){
      const a=mill.x+dx,b=mill.y+dy
      if(canPlace(g,p,'farm',a,b))return {x:a,y:b}
    }
    return null
  }
  const ref=mill||anchor('farm',3.5)
  const align=(v,base)=>base+2*Math.round((v-base)/2)
  x=ref?align(x,ref.x):roundTile(x)
  y=ref?align(y,ref.y):roundTile(y)
  if(attempt)Object.assign(attempt,{x,y})
  return canPlace(g,p,'farm',x,y)?{x,y}:null
}
export function buildSite(g,pid,type,x,y,attempt) {
  const p=g.players[pid]
  if(!p||p.dead||!Number.isFinite(x)||!Number.isFinite(y)||!inside(x,y))return null
  if(type==='farm')return farmSite(g,p,x,y,attempt)
  x=roundTile(x);y=roundTile(y)
  const replace=gateUpgrade(g,pid,type,x,y)
  if(replace&&p.age>=defenses[type].age)return {x,y,replace:replace.id}
  if(canPlace(g,p,type,x,y))return {x,y}
  if(!stationTypes.includes(type)||!g.masks[pid][cell(x,y)])return null
  const node=g.entities.find(e=>e.p<0&&stationFor(e.type)===type&&living(e)&&at(e)===cell(x,y))
  if(!node)return null
  for(const {dx,dy} of stationOffsets){
    if(canPlace(g,p,type,x+dx,y+dy))return {x:x+dx,y:y+dy,node:node.id}
  }
  return null
}
export function canBuild(g,pid,type,x,y) {
  return buildSite(g,pid,type,x,y)!==null
}
// True where a planned building meets something its owner has not seen.
export function obscured(g,pid,type,{x,y,replace}) {
  return !replace&&!clearSite(g,g.players[pid],type,x,y,true)
}

function effect(g,type,p,source,target,duration,radius=0) {
  const fx={type,p,x:source.x,y:source.y,tx:target.x,ty:target.y,tick:g.tick,duration,radius,eType:source.type}
  g.fx.push(fx)
  return fx
}
function defeat(g,p,type='keep') {
  if(!p.dead)milestone(g,p,'out',type)
  p.dead=true
  for(const e of g.entities) if(e.p===p.id) e.hp=0
}
export function clean(g,endOfTick=false) {
  // Resolve simultaneous losses against the same set of living structures.
  // Check only on destruction, including the last landmark long after a TC fell.
  for(const e of g.entities){
    if(e.p<0||living(e)||!conquestSite(g,e)||g.players[e.p].dead)continue
    if(!g.entities.some(b=>b.p===e.p&&living(b)&&conquestSite(g,b)))defeat(g,g.players[e.p],e.type)
  }
  const dropped=[]
  g.entities=g.entities.filter(e=>{
    if(e.sheltered)return false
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
        if(e.garrison?.length)fallOfTown(g,e)
        if(e.type==='monument'&&p.monument===e.id)delete p.monument
        if(e.plan)forgetPlans(g)
        else footprint(g,e,false)
        p.reserved-=e.queue.filter(job=>TYPES[job.type].kind==='unit').length
        if(housing(e) && e.progress===1) refreshCap(g,p)
      } else p.pop--
      if(!e.plan)effect(g,'death',e.p,e,e,8,rad(e))
    }
    return false
  })
  // Restore after filtering in case the carrier died on the pickup tick.
  for(const e of dropped){
    place(g,'relic',-1,e.x,e.y,1,1,e.relicId)
    e.carrying=false
    e.relicId=null
  }
  if(g.sandbox)return
  const alive=g.players.filter(p=>!p.dead)
  if(alive.every(p=>p.team===alive[0].team)){
    if(g.objectives)g.races=[]
    g.winner=alive[0]?.id??-1
  }else if(g.objectives)updateObjectives(g,endOfTick,isUnit)
}
function refreshCap(g,p){
  if(g.sandbox){p.cap=POP_LIMIT;return}
  p.cap=Math.min(POP_LIMIT,14+8*g.entities.filter(e=>e.p===p.id&&housing(e)&&e.progress===1&&living(e)).length)
}
function damage(g,p,e,amount) {
  if(!living(e)||e.p<0||e.plan||ally(g,p.id,e.p)) return
  if(g.sandbox&&e.type==='keep')return
  if(e.shield>0&&g.tick<=e.shieldUntil){
    const absorbed=Math.min(amount,e.shield)
    e.shield-=absorbed
    amount-=absorbed
  }
  report(p).damage+=Math.min(amount,e.hp)
  e.hp=Math.max(0,e.hp-amount)
  e.hurt=g.tick
  if(e.hp===0) {
    reportCasualty(g,p,e)
    if(isUnit(e)) {
      p.kills++
      report(g.players[e.p]).lost++
    } else {
      p.buildings++
      report(g.players[e.p]).razed++
    }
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
  if(p.faction==='husky'){
    const err=spendMana(p,5)
    if(err)return err
  }
  effect(g,p.faction,p.id,c,c,15,spec.radius)
  report(p).powers++
  milestone(g,p,'power',p.faction)
  p.cooldown=spec.cd
  if(p.faction==='josh'){
    for(const e of g.entities){
      if(e.p!==p.id || !isUnit(e) || !living(e) || d2(c,e)>sq(spec.radius))continue
      if(e.type==='rider')award(p,'coconut')
      if(spec.heal>0&&e.hp<e.maxHp)e.healedTick=g.tick
      e.hp=Math.min(e.maxHp,e.hp+spec.heal)
      if(spec.duration&&spec.haste)e.hasteUntil=castTick+spec.duration
    }
    return
  }
  for(const e of g.entities) {
    if (e.p<0 || e.plan || ally(g,e.p,p.id) || !living(e) || d2(c,e)>sq(spec.radius)) continue
    switch(p.faction) {
      case 'mooks':
        if(isUnit(e))award(p,'burp')
        powerDamage(g,p,e,spec.damage)
        if (isUnit(e)) e.stun=Math.max(e.stun,spec.stun)
        break
      case 'burd':
        if(isUnit(e))award(p,'hook')
        powerDamage(g,p,e,spec.damage)
        if (isUnit(e)) {
          // Stop the hook on a river bank or wall, never drop a unit in water.
          for(let k=0;k<7;k++){
            const x=snap(e.x+(c.x-e.x)*.24),y=snap(e.y+(c.y-e.y)*.24)
            if (!inside(x,y) || !clearStep(movementGrid(g,g.players[e.p].team),e,x,y)) break
            e.x=x; e.y=y
          }
          e.stun=Math.max(e.stun,spec.stun)
        }
        break
      case 'mooch': powerDamage(g,p,e,spec.damage); break
      case 'salmon': powerDamage(g,p,e,spec.damage); break
      case 'davis':
        award(p,'birdie')
        powerDamage(g,p,e,spec.damage)
        break
      case 'husky':
        if(g.masks[p.id][at(e)]!==2)break
        if(!isUnit(e)&&!['tower','castle','keep'].includes(e.type))break
        award(p,'flash')
        e.stun=Math.max(e.stun,isUnit(e)?Math.round(spec.stun/3):spec.stun)
        break
    }
  }
  clean(g)
}
// Include jobs waiting behind other units at any surviving Workshop.
// The same check covers bots, local orders and network commands.
export function hasBehemoth(g,pid){
  return g.entities.some(e=>e.p===pid&&e.hp>0&&
    (e.variant==='behemoth'||e.queue?.some(job=>job.type==='behemoth')))
}
function train(g,p,b,type,branch) {
  if (!living(b) || b.p!==p.id || !isBuilding(b)) return 'Select your own building'
  if (b.progress<1) return 'Finish construction first'
  if (!TYPES[b.type].trains.includes(type)) return 'Cannot train that here'
  if(type==='planeswalker'&&p.faction!=='husky')return 'Only Husky can train a Planeswalker'
  if(type==='behemoth'){
    if(p.faction!=='josh')return 'Only Josh can train Quakehorn'
    if(hasBehemoth(g,p.id))return 'Quakehorn is already deployed or training'
  }
  if(p.age<TYPES[type].minAge)return TYPES[type].minAge===3?'Advance to Age III first':'Advance to Age II first'
  if(ageFor[type]){
    if(g.landmarks)return 'Select villagers to build an age landmark'
    if(branch===undefined)branch=0
    const error=advanceError(p,b,type,branch)
    if(error)return error
  }else if(branch!==undefined)return 'Only age advancements take a clan path'
  if(TYPES[type].research){
    const error=researchError(g,p,type)
    if(error)return error
  }
  if(b.type==='school'){
    if(type==='siege' && p.age<3)return 'Advance to Age III for the Bagel Bombard'
    if(type==='rider' && p.age<2)return 'Advance to Age II first'
    if(type===b.autoType)b.paused=!b.paused
    else Object.assign(b,{autoType:type,paused:false,autoLeft:schoolTime(type),autoBonus:0})
    return
  }
  if (type==='monk' && p.age<2) return 'Advance to Age II first'
  if(type==='tools' && (b.upgraded||b.queue.length))return 'Tools already researched or in progress'
  if (b.queue.length>=QUEUE_LIMIT) return 'Training queue full'
  // Human players may prepay reinforcements while building houses or fighting
  // at the population limit. spawnUnit checks living population on completion.
  // Bots still reserve enough space so they keep funds for the next house.
  if (p.bot && TYPES[type].kind==='unit' && p.pop+p.reserved>=p.cap) return p.cap>=POP_LIMIT?'Population limit reached':'Build another house first'
  if (!enough(p,type)) return 'Need more resources'
  const total=statsFor(p,type).time
  pay(p,type)
  const job={type,left:total,total}
  if(branch!==undefined)job.branch=branch
  b.queue.push(job)
  if(TYPES[type].kind==='unit') p.reserved++
}
function order(u,value) {
  u.order=value
  if(u.breach)u.breach=0
  u.foe=0
  u.moving=false
}
function march(units,c) {
  const cols=Math.ceil(Math.sqrt(units.length)),rows=Math.ceil(units.length/cols)
  // A right-drag move rotates the same ranks about their destination.
  // A plain click keeps the original world-aligned formation.
  const orient=c.kind==='move'&&Number.isInteger(c.heading)&&Math.abs(c.heading)<=180
  const angle=orient?c.heading*Math.PI/180-Math.PI/2:0
  const cos=Math.cos(angle),sin=Math.sin(angle)
  units.sort((a,b)=>a.y-b.y||a.x-b.x||a.id-b.id)
  for(let row=0;row<rows;row++) {
    const group=units.slice(row*cols,(row+1)*cols).sort((a,b)=>a.x-b.x||a.id-b.id)
    for(let j=0;j<group.length;j++){
      const lateral=(j-(group.length-1)/2)*.92,depth=(row-(rows-1)/2)*.92
      const x=clamp(c.x+lateral*cos-depth*sin,.1,N-.1)
      const y=clamp(c.y+lateral*sin+depth*cos,.1,N-.1)
      const kind=unarmed(group[j])?'move':c.kind
      const destination={kind,x:snap(x),y:snap(y)}
      if(orient)destination.faceLeft=cos+sin>0
      order(group[j],destination)
    }
  }
}
// Only commit a preflighted site. A dragged wall pays once per new section,
// independently of how many villagers can reach that part of the line.
// The foundation is a plan at first. It holds its place among the team's own
// buildings, but it blocks nobody, sees nothing, and rivals neither notice nor
// hit it. A wall ordered from across the map is no obstacle until a villager
// has walked there and started on it.
function foundation(g,p,type,site){
  const paid=pay(p,type)
  let target
  if(site.replace){
    target=g.ids[site.replace]
    const {hp:maxHp,time}=statsFor(p,type)
    // Transfer the actual work done on a foundation to the longer gate job.
    // A completed wall still uses the normal full gate construction time.
    const unfinished=target.progress<1
    const work=unfinished?Math.round(target.progress*statsFor(target).time):0
    const progress=Math.min(time-1,work)/time
    const builtHp=(hp,fraction)=>Math.round(hp*.12)+Math.floor((hp-Math.round(hp*.12))*fraction)
    const damage=unfinished?Math.max(0,builtHp(target.maxHp,target.progress)-target.hp):0
    const hp=Math.max(1,builtHp(maxHp,progress)-damage)
    Object.assign(target,{type,maxHp,hp,progress})
    if(target.plan)for(const r of resources)target.plan.paid[r]+=paid[r]
  }else{
    target=place(g,type,p.id,site.x,site.y,0,0)
    target.plan.paid={...paid}
  }
  // Live cost edits only affect future placements. A cancellation always
  // refunds the resources paid when the foundation was placed.
  if(p.soloPace&&ageSettings.has(type))target.paid=paid
  if(site.node)target.resourceId=site.node
  return target
}
// Tell the owner what became of an order, on the map and in words.
function tell(g,p,b,reason,extra){
  Object.assign(effect(g,'notice',p.id,b,b,20),{reason,...extra})
}
// Take a foundation off the map, return what it cost and free its builders.
function takeBack(g,p,b,reason){
  const paid=b.plan?.paid??b.paid??cost(p,b.type)
  for(const r of resources)p[r]+=paid[r]||0
  b.hp=0
  for(const u of g.entities){
    if(u.p!==p.id||u.type!=='worker')continue
    if(u.order?.target===b.id)order(u,null)
    if(u.pending?.length)u.pending=u.pending.filter(job=>job.target!==b.id)
  }
  if(reason)tell(g,p,b,reason,{paid})
}
// Where people standing on a site can go as it closes. They get there on
// foot, so nobody is carried across a wall. The side that leads home comes
// first, with the rest of a planned wall counted as standing. That way a town
// never locks its own people out.
function exits(g,p,b){
  const r=b.plan.size,under=[]
  for(let y=-r;y<=r;y++)for(let x=-r;x<=r;x++)under.push(at(b)+x+y*N)
  const steps=stepsFrom(movementGrid(g,g.fences?p.team:0),under),planned=plannedGrid(g,p.team)
  const home=g.entities.find(e=>e.p===p.id&&e.type==='keep'&&living(e))||g.starts[p.id]
  const roads=field(g,at(home),p.team,false,true)
  const clear=[...steps.keys()].filter(i=>!planned[i]),near=clear.filter(i=>roads[i]>=0)
  const list=near.length?near:clear.length?clear:[...steps.keys()]
  const first=list.filter(i=>steps.get(i)===steps.get(list[0]))
  if(!near.length||!isFence(b.type))return first
  // Both sides of a line still lead home while it is short. Step off toward
  // town then, as the villagers who build it do.
  const least=Math.min(...first.map(i=>roads[i]))
  return first.filter(i=>roads[i]===least)
}
// The first villager on the spot turns a plan into a foundation, which takes
// up its tiles from then on. False while somebody is in the way.
const patience=100
function breakGround(g,p,b){
  // Somebody else built here first, out of this player's sight.
  if(!clearSite(g,p,b.type,b.x,b.y,true,b)){
    takeBack(g,p,b,'taken')
    return false
  }
  const r=b.plan.size,on=e=>Math.abs(Math.floor(e.x)+.5-b.x)<=r&&Math.abs(Math.floor(e.y)+.5-b.y)<=r
  const guests=g.entities.filter(e=>living(e)&&(isUnit(e)||e.type==='relic')&&on(e))
  if(guests.length){
    const foe=guests.some(e=>e.p>=0&&!ally(g,p.id,e.p)),ways=foe?[]:exits(g,p,b)
    if(!ways.length){
      const wait=b.plan.wait
      if(!wait||g.tick-wait.last>1)b.plan.wait={since:g.tick,last:g.tick,foe}
      else if(g.tick-wait.since>=patience)takeBack(g,p,b,foe?'enemy':'crowded')
      else wait.last=g.tick
      return false
    }
    for(const e of guests){
      const way=closest(e,ways.map(center),()=>true)
      e.x=snap(clamp(e.x,way.x-.35,way.x+.35));e.y=snap(clamp(e.y,way.y-.35,way.y+.35))
    }
  }
  // Loose trees on the plot and against its walls come down with no yield.
  for(const e of g.entities){
    const reach=reserves(e,b.type)
    if(living(e)&&scrub(e)&&Math.abs(e.x-b.x)<reach&&Math.abs(e.y-b.y)<reach)e.hp=e.amount=0
  }
  b.plan=null
  if(b.type==='farm')forgetPlans(g)
  else footprint(g,b,true)
  return true
}

// A single command path for human players and bots. Validate before mutations.
export function command(g,pid,c) {
  if(!Number.isInteger(pid) || !g.players[pid] || g.players[pid].dead || g.winner!==null) return 'Match over'
  const p=g.players[pid]
  if(!c || typeof c!=='object') return 'Invalid order'
  if(c.kind==='cancel'&&c.type===undefined&&Number.isInteger(c.id)){
    const site=g.ids[c.id]
    if(site?.p===pid&&living(site)&&(site.plan||g.landmarks&&isLandmark(site.type)&&site.progress<1)){
      // The sections of a wall drawn in one stroke go together. Whatever the
      // villagers have started on already stays.
      const line=site.plan?.line
      for(const e of line?g.entities.filter(e=>e.p===pid&&e.plan?.line===line&&living(e)):[site])takeBack(g,p,e)
      clean(g)
      return
    }
  }
  if(orders.handles(c))return orders.issue(g,pid,c)
  if(['move','attackMove','build','power','spell'].includes(c.kind) &&
    (!Number.isFinite(c.x)||!Number.isFinite(c.y)||!inside(c.x,c.y))) return 'Choose a point on the map'
  if(c.kind==='surrender') {
    if(g.sandbox)return 'Leave sandbox from menu'
    defeat(g,p);clean(g);return
  }
  if(c.kind==='unload')return unload(g,pid,c.id,order)
  if(c.kind==='power') return cast(g,p,c)
  if(c.kind==='cycle')return cycleCard(p,c)
  if(c.kind==='spell'){
    const err=castSpell(g,p,c,damage)
    if(err)return err
    report(p).spells++
    clean(g)
    return
  }
  if(c.kind==='train') return train(g,p,Number.isInteger(c.id)&&g.ids[c.id],c.type,c.branch)
  if (!Array.isArray(c.ids) || c.ids.length>POP_LIMIT) return 'Select units first'
  const units=Array.from(new Set(c.ids)).filter(Number.isInteger).map(id=>g.ids[id]).filter(e=>living(e)&&e.p===pid&&isUnit(e))
  if (!units.length) return 'Select units first'
  if (c.kind==='move'||c.kind==='attackMove') return march(units,c)
  if (c.kind==='stop') {for(const e of units) order(e,null);return}
  const workers=units.filter(e=>e.type==='worker')
  let target
  if(c.kind==='build'){
    if(!workers.length) return 'Select a villager first'
    const requirement=buildRequirement(g,p,c.type)
    if(requirement)return requirement
    const site=buildSite(g,pid,c.type,c.x,c.y)
    if(!site) return 'Choose clear ground that you have explored'
    if(obscured(g,pid,c.type,site))return hiddenObstacle
    const access=site.replace?undefined:siteAccess(g,pid,workers,site,TYPES[c.type].radius)
    if(access)return access
    if(!enough(p,c.type)) return 'Need more resources'
    const planter=c.type==='farm'&&pickFarmer(g,workers,site,c.append)
    if(c.type==='farm'&&!planter)return 'Select another villager to plant this farm'
    target=foundation(g,p,c.type,site)
    if(planter)return order(planter,{kind:'build',target:target.id})
  } else if(c.kind==='target'){
    target=Number.isInteger(c.target)&&g.ids[c.target]
    if(!living(target)) return 'Target lost'
    if(target.p!==pid && (g.masks[pid][at(target)]<(target.p<0?1:2)||target.plan&&!ally(g,pid,target.p))) return 'Scout this area first'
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
      if(target.type==='keep'&&workers.length&&c.repair!==true){
        const error=seekShelter(g,target,workers,order)
        return carriers.length?undefined:error
      }
      if(carriers.length && (!workers.length || target.hp>=target.maxHp))return
    }
    if(target.p>=0 && target.p!==pid){
      if(ally(g,pid,target.p))return 'Cannot attack an ally'
      if(units.every(unarmed))return 'Monks and traders cannot attack'
      const fighters=units.filter(u=>!unarmed(u)&&canStrike(u,target))
      if(!fighters.length)return 'Battering rams can only attack buildings'
      for(const u of fighters)order(u,{kind:'attack',target:target.id,x:target.x,y:target.y})
      return
    }
    if(!workers.length) return 'Select a villager first'
    if(target.type==='wood'){
      // Clear one tree to make space or open a route in Stadium Woods.
      for(const u of workers)order(u,{kind:'clear',target:target.id})
      return
    }
    if(target.type==='farm' && (target.progress<1 || target.hp===target.maxHp))return assignFarm(g,target,workers,order,workPaths(g,target))
    if(target.p===pid && (!isBuilding(target)||target.hp>=target.maxHp)) return 'No repairs needed'
  } else return 'Invalid order'
  for(const u of workers)order(u,target.p<0?gatherOrder(target):{kind:'build',target:target.id})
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
// A rally can end a fraction short of a tile edge. Rounding must not put
// the unit in the next tile, which the pathfinder never checked.
function stepAxis(from,to,f){
  const next=snap(from+(to-from)*f)
  return next>to&&next>from&&Number.isInteger(next)?next-.0001:next
}
// True on arrival or if a destination is completely enclosed.
function walk(g,u,to) {
  // Penny can cover over half a tile per tick. Carry unused movement
  // past intermediate tile centers without cutting a blocked corner.
  const haste=Math.max(g.tick<=u.hasteUntil?powerFor(u).haste:0,g.tick<=u.trailUntil?CARDS[3].value:0)
  let remaining=statsFor(u).speed/HZ*(1+haste/100)
  while(remaining>.0001){
    const wp=waypoint(g,u,to)
    const distance=wp && dist(u,wp)
    if(!wp || distance<.02)return true
    const f=Math.min(1,remaining/distance)
    face(u,wp)
    u.x=stepAxis(u.x,wp.x,f); u.y=stepAxis(u.y,wp.y,f)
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
    // The last diagonal step may reach a drop-off corner and exhaust the
    // route in the same tick. Keep the order for the next contact check.
    if(walk(g,u,target)&&!contact(u,target,.7))order(u,null)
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
    report(p).deposits++
    milestone(g,p,'relic','relic')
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
    b=nextHarvest(g,u,orderInfo,workPaths(g,u))
    if(b)order(u,orderInfo=gatherOrder(b))
  }
  const farming=b?.type==='farm'&&b.p===p.id&&b.progress===1&&orderInfo.kind==='gather'
  if(!living(b) || (!farming && b.p>=0 && b.progress===1 && b.hp===b.maxHp)) {order(u,null);return}
  if(b.type==='deer'&&!b.hunted&&contact(u,b,3)){
    face(u,b)
    hunt(g,u,b,effect)
    return
  }
  if(b.type==='farm'){
    // Work can start on crossing the field edge. Keep walking a few
    // steps so neighboring farmers are clearly inside their own plots.
    const distance=d2(u,b)
    if(distance>sq(.55)&&walk(g,u,b)){
      order(u,null)
      if(b.plan&&distance>1)tell(g,p,b,'far')
      return
    }
    if(distance>1)return
  }else if(!contact(u,b,1.05)){
    if(walk(g,u,b)){
      order(u,null)
      if(b.plan)tell(g,p,b,'far')
    }
    return
  }
  if(b.plan&&!breakGround(g,p,b))return
  if ((g.tick+u.id)%10===0) u.hit=g.tick
  face(u,b)
  if(orderInfo.kind==='clear'){
    if(b.type==='wood')b.hp=b.amount=Math.max(0,b.amount-4)
  }else if(b.p===-1 || farming) {
    const rate=farming?12:b.type==='deer'?16:GATHER_RATES[b.type]
    // Integer subunits avoid fractional rounding drift between clients.
    const work=rate*(gatherPercent(g,p,b)+(p.faction==='burd'?15:0))
    const resource=yields(b.type),before=p[resource]
    takeHarvest(p,b,work)
    if(p[resource]!==before)report(p)[resource]+=p[resource]-before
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
      milestone(g,p,'built',b.type)
      if(g.landmarks&&isLandmark(b.type)){
        const {age,branch,job}=landmarkInfo(p.faction,b.type)
        const twin=age<=p.age
        finishUpgrade(g,p,{type:job,branch},statsFor,twin)
        if(!twin){
          if(age===2){award(p,'oil');award(p,'glasses')}
          milestone(g,p,'age',job)
        }
      }
      if(isGate(b.type))footprint(g,b,true)
      effect(g,'build',p.id,b,b,10,rad(b))
      if(housing(b))refreshCap(g,p)
      order(u,null)
      if(b.type==='farm'&&!u.pending?.length)order(u,gatherOrder(b))
      // Every assigned builder starts gathering unless explicitly given
      // another queued job. Ordinary repairs do not redirect villagers.
      const node=g.ids[b.resourceId]
      if(living(node)){
        for(const worker of g.entities){
          if(worker.p!==p.id || worker.type!=='worker' || worker.pending?.length)continue
          if(worker===u || (worker.order?.kind==='build' && worker.order.target===b.id)){
            order(worker,gatherOrder(node))
          }
        }
      }
    }
  } else {
    b.hp=Math.min(b.maxHp,b.hp+1)
    if (b.hp===b.maxHp) {
      order(u,null)
      if(b.type==='farm'&&!u.pending?.length&&!farmer(g,b))order(u,gatherOrder(b))
    }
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
  const blocked=builderGrid(g,u)||movementGrid(g,g.players[u.p].team)
  if(!blocked[cell(x,u.y)]) u.x=x
  if(!blocked[cell(u.x,y)]) u.y=y
}
function canStrike(e,b) {
  return e.variant!=='ram'||isBuilding(b)
}
function visibleFoe(g,e,b) {
  return living(b) && b.p>=0 && !ally(g,e.p,b.p) && canStrike(e,b) && g.masks[e.p][at(b)]===2 && !b.plan
}
function counterTarget(e,b) {
  // Bolts punch through heavy armor. Riders are light cavalry and run them down.
  if(e.variant==='crossbow')return b.variant==='guard'||b.variant==='behemoth'
  return !e.variant&&b.variant!=='guard'&&counters[e.type]===b.type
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
      if (counterTarget(e,b)) rank-=5
    }
    if(rank<score) {score=rank;best=b}
  })
  return best
}
const archerShots={mooks:'pulse',burd:'round',mooch:'arrow',salmon:'note',husky:'disc'}
const siegeShots={mooch:'cookie',husky:'boulder',josh:'crag',davis:'golf'}
function matchup(p,key,base=stockCounters[key]){
  const pct=p.tuning?.['counter.'+key]
  return pct===undefined?base:base*pct/100
}
// Read armor from the target's own age. Buildings never carry unit armor.
const armorOf=e=>isUnit(e)?statsFor(e):undefined
// A blink is a short retreat after firing. Test the entire segment using
// movement's corner rules, and spend no cooldown when pinned against terrain.
function blink(g,p,e,target,reach){
  if(!isUnit(target)||!reach||reach>3||e.lastBlink!=null&&g.tick-e.lastBlink<12*HZ)return
  const x=snap(e.x+2*(e.x-target.x)/reach),y=snap(e.y+2*(e.y-target.y)/reach)
  if(!inside(x,y)||!clearStep(movementGrid(g,p.team),e,x,y))return
  e.x=x;e.y=y;e.lastBlink=g.tick
}
function fire(g,p,e,b,space){
  if(e.delay>0 || unarmed(e)||ally(g,e.p,b.p)||!canStrike(e,b))return
  const stat=statsFor(e), artillery=e.type==='siege'&&e.variant!=='ram', ranged=TYPES[e.variant||e.type].range>2
  const behemoth=e.variant==='behemoth'
  // If an enemy soldier is crossing its own gate, melee must strike the
  // gate first. Arrows and siege fire can still hit the soldier directly.
  if(!ranged&&g.fences&&isUnit(b)){
    const gate=g.ids[g.fences[at(b)]]
    if(gate&&living(gate)&&!ally(g,gate.p,p.id))b=gate
  }
  const climb=e.type==='spear' && p.faction==='husky' && isBuilding(b)
  const charge=e.type==='rider' && p.faction==='burd' && g.tick-e.hit>=30
  e.hit=g.tick; e.delay=stat.delay
  let shot=ranged?'arrow':'hit'
  if(e.type==='archer')shot=e.variant==='planeswalker'?'pulse':archerShots[p.faction]||'arrow'
  if(behemoth)shot='faultfire'
  else if(artillery)shot=(p.faction==='mooks' && p.age>=3)?'bagel':siegeShots[p.faction]||'stone'
  if(climb)shot='rope'
  // Visual timing only, in tenths of a second. Combat below remains instant.
  // Keep both endpoints even if this is a lethal hit or the shooter dies.
  const reach=dist(e,b)
  const flight=behemoth?4:artillery?clamp(1.75+reach*.29,2.2,4.8):ranged?clamp(1.2+reach*.32,1.7,3.5):.9
  const fx=effect(g,shot,e.p,e,b,artillery?16:ranged?7:5,artillery?2.1:0)
  Object.assign(fx,{flight,sourceId:e.id,targetId:b.id,targetType:b.type})
  if(charge)fx.charge=true
  // One faster peanut flies ahead of Husky's boulder. Both share one hit.
  if(shot==='boulder')Object.assign(effect(g,'peanut',e.p,e,b,6),{
    flight:flight*.74,sourceId:e.id,targetId:b.id,targetType:b.type
  })
  const sheltered=e.garrison?.length||0
  const power=stat.damage+2*sheltered
  for(let i=0;i<sheltered;i++){
    const src={type:e.type,x:e.x+(i%3-1)*.65,y:e.y+(Math.floor(i/3)-1)*.65}
    Object.assign(effect(g,'arrow',e.p,src,b,8),{
      flight:flight+.18*(i+1),sourceId:e.id,targetId:b.id,targetType:b.type
    })
  }
  const counter=counterTarget(e,b)
  let mult=counter&&!e.variant ? matchup(p,e.type) : 1
  const bonus=charge?7:counter&&e.variant==='crossbow'?13:0
  // Catapult shot scatters over loose lines of bowmen, direct hit and splash alike.
  const volley=v=>artillery&&!e.variant&&v.type==='archer'?matchup(p,'volley'):1
  // A mounted unit that gets past the escort can dismantle a siege engine
  // before it reloads. Splash damage against the rest of the formation stays intact.
  if(e.type==='rider' && b.type==='siege')mult=matchup(p,'antiSiege')
  if(p.faction==='mooch' && e.type==='rider' && b.type==='rider')mult=1.5
  if(artillery)mult=volley(b)
  if(isBuilding(b)) mult=artillery ? matchup(p,'siege',behemoth?2:stockCounters.siege) : climb ? 2 : ranged ? .6 : 1
  damage(g,p,b,armoredHit(b,Math.max(1,Math.round(power*mult))+bonus,ranged,armorOf(b)))
  if(e.variant==='planeswalker')blink(g,p,e,b,reach)
  if(p.faction==='mooch' && isUnit(e)) {
    const stolen=Math.min(g.players[b.p].food,e.type==='rider'?5:2)
    p.food+=stolen; g.players[b.p].food-=stolen
    report(p).stolen+=stolen
    if(stolen>0&&e.type==='rider')award(p,'heist')
  }
  // Only the named troop qualifies. A specialist sharing its base
  // class (e.g. a ram instead of a siege engine) cannot earn this deed.
  if(!e.variant&&p.deeds!==7){
    if(artillery){
      if(shot==='bagel')award(p,'bagel')
      if(p.faction==='mooch')award(p,'cookie')
      if(p.faction==='husky')award(p,'peanut')
      if(p.faction==='josh')award(p,'titan')
      if(p.faction==='davis')award(p,'drive')
    }else if(charge)award(p,'charge')
    else if(climb)award(p,'climb')
    else if(e.type==='scout')award(p,'tony')
    else if(e.type==='spear')award(p,'pride')
    else if(e.type==='archer')award(p,'music')
    else if(e.type==='rider'&&p.age>=2)award(p,'king')
  }
  if(behemoth){
    // Rank by distance then id, independent of spatial bucket order.
    const splash=[]
    nearby(space,b,3,v=>{
      if(v!==b&&living(v)&&!ally(g,v.p,e.p)&&d2(v,b)<=sq(2.1))splash.push(v)
    })
    splash.sort((l,r)=>d2(l,b)-d2(r,b)||l.id-r.id)
    for(const v of splash.slice(0,4)) damage(g,p,v,armoredHit(v,Math.round(power*.5),true,armorOf(v)))
  }else if(artillery) {
    nearby(space,b,3,v=>{
      if(!ally(g,v.p,e.p) && v!==b && d2(v,b)<=sq(2.1)) damage(g,p,v,armoredHit(v,Math.round(power*.75*volley(v)),true,armorOf(v)))
    })
  }
}
function act(g,space,e) {
  const p=g.players[e.p], stats=statsFor(e), fixed=isBuilding(e)
  e.moving=false
  if(e.type==='house' && p.faction==='josh' && e.progress===1 && g.tick>e.completedTick && (g.tick-e.completedTick)%20===0){
    p.food++
    report(p).bonus++
  }
  if(e.delay>0)e.delay--
  if(e.stun>0){e.stun--;return}
  if(fixed){
    if(e.progress<1)return
    if(e.type==='school' && !e.paused && p.pop+p.reserved<p.cap && g.tick>e.completedTick){
      if(e.autoLeft>0){
        e.autoBonus=(e.autoBonus||0)+(p.productionBonus||0)
        e.autoLeft=Math.max(0,e.autoLeft-1-Math.floor(e.autoBonus/100))
        e.autoBonus%=100
      }
      if(e.autoLeft===0 && spawnUnit(g,p,e,e.autoType)){
        award(p,'graduate')
        e.autoLeft=schoolTime(e.autoType)
        e.autoBonus=0
      }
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
  if(o?.kind==='shelter')return enterShelter(g,e,order,walk,contact)
  if(e.breach){
    const wall=g.ids[e.breach]
    if(visibleFoe(g,e,wall)&&contact(e,wall,stats.range)){
      face(e,wall)
      fire(g,p,e,wall,space)
      return
    }
    e.breach=0
  }
  if(e.type==='trader' && o?.kind!=='move'){
    if(o?.kind==='trade'){
      const before=p.gold
      runTrade(g,p,e,order,walk,contact)
      if(p.gold>before)report(p).trade+=p.gold-before
    }
    else if(o)order(e,null)
    return
  }
  if(e.type==='monk' && o?.kind!=='move'){
    if(o?.kind==='collect'||o?.kind==='deposit')carryRelic(g,p,e,o)
    else if(o)order(e,null)
    return
  }
  if(o?.kind==='clear'||o?.kind==='gather'||o?.kind==='build') return workOn(g,p,e,o)
  if(o?.kind==='move'){
    if(dist(e,o)<.3 || walk(g,e,o)){
      if(o.faceLeft!==undefined)e.flip=o.faceLeft
      order(e,null)
    }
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
      if(o?.kind==='attack'&&!e.breach)order(e,null)
      e.foe=0
    }
  } else if(o?.kind==='attackMove'){
    if(dist(e,o)<.4 || (walk(g,e,o)&&!e.breach))order(e,null)
  }
}
// Extra production ticks use integer percentages so replays stay in lockstep.
function produce(g,p,b) {
  const q=b.queue[0]
  if(q.left>0){
    q.left--
    const extra=p.twins&&TYPES[q.type].kind==='unit'?Math.round((davisTrainingRate(p)-1)*100):0
    if(p.productionBonus||extra){
      q.bonus=(q.bonus||0)+(p.productionBonus||0)+extra
      if(q.bonus>=100){q.bonus-=100;q.left=Math.max(0,q.left-1)}
    }
  }
  if(q.left>0)return
  if(q.type==='tools'){
    b.upgraded=true
  }else if(TYPES[q.type].kind==='upgrade'){
    finishUpgrade(g,p,q,statsFor)
    if(q.type==='age'){
      award(p,'oil')
      award(p,'glasses')
    }
  } else{
    if(!spawnUnit(g,p,b,q.type))return
    p.reserved--
  }
  if(TYPES[q.type].kind==='upgrade')milestone(g,p,ageFor[q.type]?'age':'tech',q.type)
  b.queue.shift()
}

function spawnUnit(g,p,b,type){
  if(p.pop>=p.cap)return
  const r=Math.floor(rad(b))+1
  const dir=b.y>40?-1:1
  const blocked=movementGrid(g,p.team)
  let spawn=null
  let walled=false
  for(let i=r;i<r+6&&!spawn;i++){
    for(let dy=i;dy>=-i&&!spawn;dy--)for(let dx=-i;dx<=i;dx++){
      if(Math.abs(dy)!==i && Math.abs(dx)!==i)continue
      const x=b.x+dir*dx,y=b.y+dir*dy
      if(!inside(x,y))continue
      if(blocked[cell(x,y)]){
        if(g.fences?.[cell(x,y)])walled=true
        continue
      }
      if(Math.abs(dx)===i&&Math.abs(dy)===i&&g.fences&&
        blocked[cell(x-Math.sign(dx)*dir,y)]&&blocked[cell(x,y-Math.sign(dy)*dir)])continue
      spawn={x,y};break
    }
    // Leave the paid recruit in the queue while a perimeter is sealed.
    if(walled&&!spawn)return
  }
  if(!spawn)return
  const recruit=place(g,type,p.id,spawn.x,spawn.y)
  if(type==='trader')recruit.home=b.id
  if(type==='archer')award(p,'practice')
  orders.rally(g,b,recruit)
  p.pop++
  milestone(g,p,'trained',type)
  return true
}

const levels={
  easy:{think:36,workers:8,first:3200,wave:900,age:2100,second:4750,push:9500},
  standard:{think:20,workers:11,first:2100,wave:700,age:1250,second:3400,push:8900},
  hard:{think:12,workers:14,first:1550,wave:550,age:950,second:2950,push:7650}
}
function botSpot(g,p,b,type,builder){
  if(type==='farm'){
    const mill=g.entities.find(e=>e.p===p.id&&e.type==='mill'&&living(e)&&e.progress===1&&canBuild(g,p.id,type,e.x,e.y))
    if(mill)return {x:mill.x,y:mill.y}
  }
  // A site refused for something unseen, or across a river, would be picked
  // again every time.
  const valid=(x,y)=>(type==='farm'?canBuild(g,p.id,type,x,y):canPlace(g,p,type,x,y,true))&&
    !siteAccess(g,p.id,[builder],{x,y},TYPES[type].radius)
  const dir=b.y>40?-1:1
  const spots=type==='tower' ? [[0,7],[-4,7],[4,7]] : [[4,-1],[-4,-3],[1,5],[-3,5],[6,-2],[7,1],[-7,-3],[5,7],[-5,7],[0,-9]]
  for(const [dx,dy] of spots) {
    const x=b.x+dir*dx,y=b.y+dir*dy
    if(valid(x,y)) return {x,y}
  }
  for(let trial=0;trial<32;trial++){
    const x=b.x+Math.floor(rand(g)*19)-9,y=b.y+Math.floor(rand(g)*19)-9
    if(valid(x,y)) return {x,y}
  }
}
// Fewer computers than friends dig in, as the pair in 4v2 always has.
const outnumbered=(g,p)=>p.team===2&&(g.format==='4v2'||
  g.format==='coop'&&g.players.filter(u=>u.team===1).length*2>g.players.length)
function raidTarget(g,p,base,enemies,level){
  if(g.format==='coop'&&g.tick<level.push){
    // Early raids take turns between the friends within similar reach, so
    // nobody sits out the opening. Full attacks go for the nearest town.
    const towns=g.players.map(u=>closest(base,enemies,e=>e.p===u.id&&conquestSite(g,e))).filter(Boolean)
    const near=Math.min(...towns.map(e=>d2(base,e)))
    const reach=towns.filter(e=>d2(base,e)<=near*1.3)
    return reach[(Math.floor(g.tick/level.wave)+p.id)%reach.length]
  }
  const seats=perimeter[g.players.length]
  if(!seats||g.format!=='ffa')return closest(base,enemies,e=>conquestSite(g,e))
  const targetFor=id=>enemies.find(e=>e.p===id&&conquestSite(g,e))
  // Six seats form three north–south pairs, so every initial raid travels
  // the same distance. When a rival falls, follow the ring as in five seats.
  if(seats.length===6){
    const opposite=targetFor(5-p.id)
    if(opposite)return opposite
  }
  const start=seats.indexOf(p.id),step=(g.seed&1)?1:-1
  for(let i=1;i<seats.length;i++){
    const next=seats[(start+step*i+seats.length)%seats.length]
    const target=targetFor(next)
    if(target)return target
  }
}
// Look around the own town first. The next veins and herds lie just past the
// light of the Town Center, and nobody can work what they have not seen.
const loop=[[0,17],[12,12],[17,0],[12,-12],[0,-17],[-12,-12],[-17,0],[-12,12]]
function nextStop(p,base,walk){
  while((p.stops||0)<loop.length){
    const [dx,dy]=loop[((p.stops||0)+p.id*3)%loop.length]
    p.stops=(p.stops||0)+1
    const x=base.x+dx,y=base.y+dy
    if(x>2&&y>2&&x<N-2&&y<N-2&&walk[cell(x,y)]>=0)return {x,y}
  }
}
// A camp beside a busy vein or patch, wherever the villagers have moved to.
function campSite(g,p,workers){
  const crews=new Map()
  for(const w of workers){
    const node=w.order?.kind==='gather'&&w.order.source!=='farm'&&g.ids[w.order.target]
    if(!living(node)||node.p>=0||w.pending.length||d2(w,node)>9)continue
    const key=stationFor(node.type)
    if(!crews.has(key))crews.set(key,[])
    crews.get(key).push({w,node})
  }
  for(const [type,crew] of crews)for(const {w,node} of crew){
    const near=crew.filter(o=>d2(o.node,node)<=sq(5))
    if(near.length<4||near.reduce((n,o)=>n+o.node.amount/near.length,0)<250)continue
    if(g.entities.some(b=>b.p===p.id&&b.type===type&&living(b)&&d2(b,node)<=sq(GATHER_RADIUS)))continue
    const site=buildSite(g,p.id,type,node.x,node.y)
    if(site)return {type,w,x:site.x,y:site.y}
  }
}
function think(g,p,level) {
  // Nobody ever got to this spot. Take the money and choose another.
  for(const e of g.entities)if(e.p===p.id&&e.plan&&living(e)&&g.tick-e.plan.since>=900)takeBack(g,p,e)
  const all=g.entities.filter(e=>e.p===p.id&&living(e))
  const keep=all.find(e=>e.type==='keep')
  // A surviving landmark anchors the economy and raids. Only an actual
  // Town Center can still shelter villagers or train replacements.
  const base=keep||all.find(e=>conquestSite(g,e))
  if (!base) return
  const workers=all.filter(e=>e.type==='worker')
  const troops=all.filter(e=>isUnit(e)&&e.type!=='worker'&&e.type!=='scout'&&!unarmed(e))
  const scout=all.find(e=>e.type==='scout')
  const military=all.filter(e=>['barracks','range','stable'].includes(e.type))
  const has=type=>all.some(e=>e.type===type)
  const workshop=all.find(e=>e.type==='workshop')
  const enemies=g.entities.filter(e=>e.p>=0 && !ally(g,p.id,e.p) && living(e))
  const known=enemies.filter(e=>!e.plan&&g.masks[p.id][at(e)]===2)
  const target=(g.objectives&&objectiveTarget(g,p,enemies,known))||raidTarget(g,p,base,enemies,level)
  if(!target)return
  const walk=field(g,at(base),g.fences?p.team:0)
  if(scout && !scout.order) {
    const point=nextStop(p,base,walk) || (g.tick<(level===levels.easy?level.first:450) ? {x:38,y:34} : target)
    march([scout],{kind:'move',x:point.x,y:point.y})
  }
  const learning=level===levels.easy && g.tick<level.first+level.wave
  if(p.faction==='husky' && g.tick>=450 && !learning){
    const magic=botSpell(g,p,troops,known)
    if(magic)command(g,p.id,magic)
    if(g.winner!==null)return
  }else if(p.cooldown===0 && g.tick>=450 && !learning) {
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
  const candidate=closest(base,workers,e=>!e.order&&!e.pending.length)||closest(base,workers,e=>e.order?.kind==='gather')
  const threat=closest(base,known,e=>isUnit(e)&&e.type!=='scout',sq(13))
  const advance=p.age===1&&g.tick>level.age?'age':
    p.age===2&&g.tick>level.second+500?'age3':null
  let want=''
  if(!has('barracks'))want='barracks'
  else if(p.cap<POP_LIMIT && p.pop+p.reserved>=p.cap-3) want='house'
  else if(!keep&&p.age>=2&&!has('monastery'))want='monastery'
  else if(!has('range') && !has('stable'))want=['burd','mooch'].includes(p.faction)?'stable':'range'
  else if(p.age>=2&&!workshop)want='workshop'
  else if(p.faction==='mooks'&&!has('school'))want='school'
  else if(!has('range'))want='range'
  else if(!has('stable'))want='stable'
  else if(!has('mill') && g.tick>level.second)want='mill'
  else if(p.age>=2&&!has('blacksmith'))want='blacksmith'
  else if(g.objectives&&g.tick>=level.push+600&&!monumentError(g,p)&&
    (troops.length>=5||enough(p,'monument')))want='monument'
  else if(p.age>=3&&p.gold>=200&&!has('castle'))want='castle'
  else if((level===levels.hard||outnumbered(g,p))&&g.tick>1600&&!has('tower'))want='tower'
  else if(has('mill')&&workers.length>=6&&all.filter(e=>e.type==='farm').length<
    (p.food<150?Math.floor(workers.length/3):1))want='farm'
  else want=missingPathBuilding(p,has)
  if(g.landmarks&&!pending){
    if(advance&&enough(p,advance))want=landmarkType(p.age+1,chooseBranch(g,p,threat))
    else if(p.twins&&!threat&&!advance){
      for(let age=2;age<=p.age;age++){
        if(p.twins[age]!=null)continue
        const other=landmarkType(age,1-p.paths[age])
        if(other&&enough(p,other))want=other
        break
      }
    }
  }
  if(candidate&&!builder) {
    const need=pending||all.find(e=>isBuilding(e)&&e.hp<e.maxHp && !known.some(k=>d2(e,k)<64))
    if(need) order(candidate,{kind:'build',target:need.id})
    else if(want&&enough(p,want)){
      const spot=botSpot(g,p,base,want,candidate)
      if(spot)command(g,p.id,{kind:'build',ids:[candidate.id],type:want,...spot})
    } else if(!want)guardApproach(g,p,base,candidate,command,canBuild)
  }
  if(!builder&&!pending&&level!==levels.easy&&g.tick>900){
    const camp=campSite(g,p,workers)
    if(camp&&enough(p,camp.type))command(g,p.id,{kind:'build',ids:[camp.w.id],type:camp.type,x:camp.x,y:camp.y})
  }
  // Leave veins under a rival's guns alone.
  const guns=enemies.filter(e=>isBuilding(e)&&(e.type==='keep'||known.includes(e)&&TYPES[e.type].range))
  assignGatherers(g,p,workers,order,{walk,home:base,spoiled:e=>guns.some(b=>d2(b,e)<sq(12))})
  if(keep)protectWorkers(g,p,keep,workers,threat,command)
  const workforce=workers.length+(keep?.garrison.length||0)
  const growth=level===levels.easy?3:5
  const workerLimit=level.workers+Math.min(2,p.age-1)*growth
  if(keep && !keep.queue.length && workforce<workerLimit && (!threat||workforce<8||p.food>=120))
    train(g,p,keep,'worker')
  if(keep&&!g.landmarks&&advance&&!keep.queue.some(q=>q.type===advance))
    train(g,p,keep,advance,chooseBranch(g,p,threat))
  // Let an established army cover the next age. Under pressure, spend
  // the reserves on reinforcements instead of abandoning the home front.
  const reservation=want==='monument'&&!threat?monument:advance&&cost(p,advance)
  const saving=reservation===monument||
    (advance&&!isLandmark(pending?.type)&&!keep?.queue.some(q=>q.type===advance)&&troops.length>=(threat?9:p.age===1?4:3))
  if(p.age>=2){
    if(!saving&&troops.length>=3)chooseResearch(g,p,all,troops,train)
    const monk=all.find(e=>e.type==='monk')
    const temple=keep||all.find(e=>e.type==='monastery'&&e.progress===1)
    const relic=temple&&closest(monk||base,g.entities,e=>e.type==='relic' && living(e) && g.masks[p.id][at(e)]>0)
    // Recover relics during the opening. Contest the sites with an army
    // once the first raids are over. Always react to an active countdown.
    const site=g.objectives&&(g.tick>=level.push-750||g.races?.length)&&monkSite(g,p,monk||base)
    if(monk && !monk.order){
      if(monk.carrying&&temple)order(monk,{kind:'deposit',target:temple.id})
      else if(site){
        if(d2(monk,site)>sq(siteRadius))march([monk],{kind:'move',x:site.x,y:site.y})
      }
      else if(relic)order(monk,{kind:'collect',target:relic.id})
    }else if(!saving&&!monk && (relic||site) && temple && !temple.queue.length && p.gold>=110 && g.tick>=(p.monkRetry||0)){
      if(!train(g,p,temple,'monk'))p.monkRetry=g.tick+600
    }
  }
  // Reserve funds for one building or advancement before training troops.
  const project=want&&!pending&&!builder&&!isLandmark(want)?cost(p,want):null
  const surplus=type=>{
    const fee=cost(p,type)
    return resources.every(r=>p[r]>=fee[r]+Math.max(project?.[r]||0,saving&&reservation[r]||0))
  }
  if(workshop&&!workshop.queue.length&&(p.age>=3||g.tick>=level.second+1400)){
    const engines=troops.filter(t=>t.type==='siege')
    // Only spend surplus stores when an escort is already in the field.
    const beast=p.faction==='josh'&&p.age>=3&&!saving&&!threat&&troops.length>=10&&
      enough(p,'behemoth')&&!hasBehemoth(g,p.id)
    const ram=!saving&&!threat&&engines.length&&!engines.some(t=>t.variant==='ram')&&
      surplus('ram')&&known.some(isBuilding)
    const type=beast?'behemoth':ram?'ram':'siege'
    if(engines.length<2+p.age&&surplus(type))train(g,p,workshop,type)
  }
  // Prioritize a counter to the largest visible class. When no enemy is
  // visible, prefer the least represented class in our own army instead.
  const classes=['spear','archer','rider']
  const count=(list,type)=>list.reduce((n,e)=>n+(e.type===type),0)
  const priority=Object.fromEntries(classes.map(t=>[t,count(known,counters[t])*2-count(troops,t)]))
  const recruit=b=>TYPES[b.type].trains[0]
  military.sort((a,b)=>priority[recruit(b)]-priority[recruit(a)])
  for(const b of military){
    if(b.queue.length || b.progress<1)continue
    let type=recruit(b)
    if(!saving&&p.age>=2){
      const special=type==='spear'&&known.some(e=>e.type==='archer'&&!e.variant)?'guard':
        type==='archer'&&p.age>=3&&known.some(e=>e.variant==='guard'||e.variant==='behemoth')?'crossbow':null
      if(special&&!troops.some(e=>e.variant===special)&&enough(p,special))type=special
    }
    if(surplus(type))train(g,p,b,type)
  }
  const idle=troops.filter(t=>!t.order)
  const atLimit=p.pop>=POP_LIMIT
  const raids=g.tick<level.push&&!atLimit&&!g.races?.length
  if (threat) {
    if(idle.length)march(idle,{kind:'attackMove',x:threat.x,y:threat.y})
  } else if((g.tick>=(p.nextWave||level.first)||atLimit&&idle.length) &&
            (raids?idle.length>=3:troops.length)){
    // Early raids pressure villagers without abandoning the entire home
    // army. Increase the size of successive waves and bring up siege later.
    // Scale co-op raiding parties for four allied seats facing only two.
    const interval=level.wave*(g.format==='4v2'||outnumbered(g,p)?2:1)
    const limit=3+Math.floor((g.tick-level.first)/interval)
    const force=raids?idle.filter(e=>e.type!=='siege').slice(0,limit):troops
    // Regroup even the last surviving siege unit if a previous order stalled.
    if(force.length)march(force,{kind:'attackMove',x:target.x,y:target.y})
    p.nextWave=g.tick+level.wave
  } else if(!raids && g.tick>level.first && idle.length>=7){
    march(idle,{kind:'attackMove',x:target.x,y:target.y})
  }
}
// The economy and its building overlay must agree at both district thresholds.
export const DISTRICT_RADIUS=12
export const districtBonus=count=>count>=6?20:count>=3?10:0
export function inDistrict(g,pid,b){
  return b.p===pid&&isBuilding(b)&&b.type!=='keep'&&!isFence(b.type)&&d2(g.starts[pid],b)<=DISTRICT_RADIUS**2
}
export function districtCount(g,pid){
  let count=0
  for(const b of g.entities)if(b.progress===1&&b.hp>0&&inDistrict(g,pid,b))count++
  return count
}

export function tick(g) {
  if(g.winner!==null)return
  g.tick++
  g.fx=g.fx.filter(fx=>g.tick-fx.tick<fx.duration)
  for(const p of g.players){
    if(p.dead)continue
    if(p.cooldown>0)p.cooldown--
    if(p.book)tickBook(p)
    if(p.faction==='mooch' && (g.tick===1 || g.tick%10===0)){
      p.districtBonus=districtBonus(districtCount(g,p.id))
      p.productionBonus=p.districtBonus+(p.bonuses?.speed||0)
    }
    const before=p.food+p.gold
    if(g.tick%100===0){
      grantIncome(p)
      if(p.twins)p.gold+=davisTaxes(g,p)
    }
    for(const deposit of p.relicTicks)if((g.tick-deposit)%10===0)p.gold++
    p.gold+=siteIncome(g,p)
    // Pay whole food in alternating batches of one and two per second.
    if(p.faction==='mooks' && g.tick%10===0)p.food += g.tick%20===0 ? 2 : 1
    if(p.faction==='burd' && p.age>=2 && (g.tick-p.ageTick)%50===0)p.gold++
    const gained=p.food+p.gold-before
    if(gained)report(p).bonus+=gained
    if(p.bot){
      const level=levels[p.difficulty??g.difficulty]||levels.standard
      if((g.tick+7*p.id)%level.think===1)think(g,p,level)
    }
    if(g.winner!==null)return
  }
  const space=buckets(g)
  const total=g.entities.length
  for(let i=0;i<total;i++) {
    const e=g.entities[i]
    if(e.shield>0&&e.shieldUntil<g.tick)e.shield=0
    if(e.p>=0 && living(e)) act(g,space,e)
  }
  for (const e of g.entities) if(e.p>=0&&isUnit(e)&&living(e)) separate(g,space,e)
  clean(g,true)
  if(g.tick%3===0)updateSight(g)
  if(g.tick%50===0)sampleReport(g)
}
