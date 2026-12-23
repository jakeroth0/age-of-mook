// Age choices and research share the ordinary production queue. An order
// contains only an id and (for new ages) a side. Never accept stats from it.
import { PATHS, RESEARCH } from './paths.js'

export const ageFor=Object.freeze({age:2,age3:3})
const ageName=['','I','II','III']
// One short list per clan, independent of match state. The final path
// check happens inside the order handler, including on LAN replays.
const byFaction=Object.fromEntries(Object.keys(PATHS).map(faction=>[
  faction,Object.entries(RESEARCH).filter(([,t])=>!t.faction||t.faction===faction)
]))
export const hasPath=(p,age,branch)=>p.paths[age]===branch||
  (p.faction==='davis'&&p.twins?.[age]===branch)
const unlockedPath=(p,t)=>!t.faction||(t.faction===p.faction&&hasPath(p,t.age,t.branch))
export function registerResearch(types) {
  // Also register the jobs on their real buildings for the normal cancel,
  // inspection and queue APIs. The HUD shows these through the tree dialog.
  for(const [id,item] of Object.entries(RESEARCH)){
    if(Object.hasOwn(types,id)||!types[item.building]?.trains)throw new Error('Invalid research entry '+id)
    types[id]={...item,kind:'upgrade',radius:0,research:true}
    types[item.building].trains.push(id)
  }
}
export function researchError(g,p,type) {
  if(!Object.hasOwn(RESEARCH,type))return 'Unknown technology'
  const spec=RESEARCH[type]
  if(p.research[type])return 'Already researched'
  if(p.age<spec.age)return 'Advance to Age '+ageName[spec.age]+' first'
  if(!unlockedPath(p,spec))return 'Requires the matching clan and age path'
  if(spec.requires&&!p.research[spec.requires])return 'Research '+RESEARCH[spec.requires].name+' first'
  // Use live queues to avoid stale locks when a busy building falls.
  if(g.entities.some(e=>e.p===p.id&&e.type===spec.building&&e.hp>0&&e.queue.some(job=>job.type===type)))
    return 'Already researching'
}
export function advanceError(p,b,type,branch) {
  const age=ageFor[type]
  if(branch!==0&&branch!==1)return 'Select a clan path'
  if(p.age<age-1)return 'Advance to Age '+ageName[age-1]+' first'
  if(p.age>=age||b.queue.some(q=>q.type===type))return 'Already advancing or in Age '+ageName[age]
}

// Cache the final attack record by immutable player bonus snapshot, then
// by base record. Do not edit a shared clan or skirmish tuning template.
const attacks=new WeakMap()
export function upgradedStats(base,type,bonuses) {
  if(!bonuses||!base.damage)return base
  let cache=attacks.get(bonuses)
  if(!cache)attacks.set(bonuses,cache=new WeakMap())
  const memo=cache.get(base)
  if(memo)return memo
  const extra=base.kind==='building'?(bonuses.tower||0):
    (bonuses[type]||0)+(type==='archer'?(bonuses.ranged||0):type==='spear'||type==='rider'?(bonuses.melee||0):0)
  const out=extra?{...base,damage:base.damage+extra}:base
  cache.set(base,out)
  return out
}
export function armoredHit(target,power,ranged,variant){
  if(!target.bonuses&&!variant)return power
  const field=ranged?'plates':'armor'
  const defense=(target.bonuses?.[field]||0)+(variant?.[field]||0)
  if(!defense||!['scout','spear','rider','archer','siege'].includes(target.type))return power
  return Math.max(1,power-defense)
}
export function finishUpgrade(g,p,job,statsFor,second=false){
  const age=ageFor[job.type]
  if(second&&(!age||!g.landmarks||p.faction!=='davis'||!p.twins||p.age<age||
    (job.branch!==0&&job.branch!==1)||p.paths[age]!==1-job.branch||p.twins[age]!==undefined))return
  const spec=age?PATHS[p.faction][age][job.branch]:RESEARCH[job.type]
  if(second)p.twins[age]=job.branch
  else if(age){
    p.age=age
    p.paths[age]=job.branch
    if(age===2)p.ageTick=g.tick
  }else p.research[job.type]=true
  const {effect,value}=spec
  p.bonuses=Object.freeze({...p.bonuses,[effect]:(p.bonuses?.[effect]||0)+value})
  p.productionBonus=(p.districtBonus||0)+(p.bonuses.speed||0)
  function update(e) {
    if(e.p!==p.id || e.hp<=0)return
    e.age=p.age
    e.bonuses=p.bonuses
    // Troops already in the field gain their new rank's health at once.
    const upgraded=age?statsFor(e):null
    if(upgraded?.kind==='unit'&&upgraded.hp!==e.maxHp){
      e.hp=Math.max(1,e.hp+upgraded.hp-e.maxHp)
      e.maxHp=upgraded.hp
    }
  }
  for(const e of g.entities)update(e)
  if(g.sheltered)for(const e of Object.values(g.sheltered))update(e)
}
export function grantIncome(p) {
  if(!p.bonuses)return
  for(const resource of ['food','gold'])
    if(p.bonuses[resource])p[resource]+=p.bonuses[resource]
}

// Bots spend real resources, queue research at a completed building and
// prefer military bonuses during a raid. Deterministic variety keeps two
// opponents playing the same clan from always taking the same route.
export function chooseBranch(g,p,underAttack) {
  const routes=PATHS[p.faction][p.age+1]
  if(underAttack){
    const defensive=routes.findIndex(r=>['tower','armor','plates'].includes(r.effect))
    if(defensive!==-1)return defensive
  }
  return ((g.seed >>> (p.age*3)) + p.id + p.age) & 1
}
export function missingPathBuilding(p,has) {
  for(let age=2;age<=p.age;age++){
    const id=PATHS[p.faction][age][p.paths[age]]?.unlock
    if(id&&!p.research[id]&&!has(RESEARCH[id].building))return RESEARCH[id].building
    const other=PATHS[p.faction][age][p.twins?.[age]]?.unlock
    if(other&&!p.research[other]&&!has(RESEARCH[other].building))return RESEARCH[other].building
  }
  return ''
}
export function chooseResearch(g,p,all,troops,train) {
  if(p.age<2||p.food<50)return
  const sites=new Map()
  for(const e of all){
    if(!e.queue||e.progress!==1)continue
    if(e.queue.some(job=>Object.hasOwn(RESEARCH,job.type)))return
    if(!e.queue.length&&!sites.has(e.type))sites.set(e.type,e)
  }
  // Prefer the lines of troops already fielded over unused specializations.
  const counts={spear:0,rider:0,archer:0,siege:0}
  for(const t of troops)counts[t.type]++
  const score=effect=>{
    if(effect==='melee')return counts.spear+counts.rider
    if(effect==='ranged')return counts.archer
    return counts[effect]??1
  }
  let best,rank=-1
  for(const [id,spec] of byFaction[p.faction]){
    if(p.research[id]||spec.age>p.age||spec.requires&&!p.research[spec.requires])continue
    if(!unlockedPath(p,spec))continue
    if(p.food<(spec.food||0)+50||p.gold<(spec.gold||0))continue
    const b=sites.get(spec.building)
    const value=score(spec.effect)+(spec.faction?2:0)
    if(b&&value>rank){best={b,id};rank=value}
  }
  if(best)train(g,p,best.b,best.id)
}
