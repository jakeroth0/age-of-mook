import {TYPES, POWERS, GATHER_RATES} from './sim.js'
import {clans} from './lineups.js'
import {units, unitFields, minimums, counters, powers, normalizeTuning, lateAges} from './tuning.js'
export {normalizeTuning}

function field(id,label,base,unit,decimals,hint=''){
  return {id,label,base,unit,min:minimums[id],max:250,decimals,hint}
}
function unitSection(type){
  const t=TYPES[type]
  const details={
    hp:['Health',t.hp,'HP',0,'Existing units keep their current health percentage.'],
    speed:['Move speed',t.speed,'tiles/s',2,'Movement across open ground.'],
    damage:['Attack power',t.damage,'damage',2,'Base damage before counters and clan bonuses.'],
    delay:['Attack interval',t.delay/10,'s',1,'Lower values mean faster attacks.'],
    range:['Attack range',t.range,'tiles',2,'Sight range stays the same.'],
    time:['Training time',t.time/10,'s',1,'Paid training only. Free schools keep their own timer.'],
    cost:['Unit cost',100,'%',0,'Each resource cost scales separately and rounds to whole units.']
  }
  return {id:type,tab:'Units',label:t.name,
    hint:'Base stats for every clan. Clan bonuses and age upgrades still apply.',
    fields:unitFields(type).map(key=>field(type+'.'+key,...details[key]))}
}
function powerSection([clan,keys]){
  const power=POWERS[clan]
  const details={
    cd:['Cooldown',power.cd/10,'s',1,'Time between casts.'],
    radius:['Effect radius',power.radius,'tiles',2,'Distance from the target point.'],
    damage:['Burst damage',power.damage,'damage',0,'Villagers take reduced damage.'],
    stun:[clan==='husky'?'Blind duration':'Stun duration',power.stun/10,'s',1,'Set to zero to remove the disabling effect.'],
    heal:['Healing',power.heal,'HP',0,'Health restored to each friendly unit hit.'],
    haste:['Speed boost',power.haste,'%',2,'Bonus movement on top of normal speed.'],
    duration:['Boost duration',power.duration/10,'s',1,'How long the movement buff lasts.']
  }
  return {id:clan,tab:'Powers',label:clans[clan].name.replace(/^Mook /,'')+' · '+power.name,
    hint:'Applies to this clan on either side. Cast the power in a skirmish to see its effects.',
    fields:['cd','radius',...keys].map(key=>field('power.'+clan+'.'+key,...details[key]))}
}
const pairs={spear:'Spear vs rider',archer:'Archer vs spear',rider:'Rider vs archer',antiSiege:'Rider vs siege',volley:'Siege vs ranged',siege:'Siege vs building'}
export const sections=[
  {tab:'Ages',id:'ages',label:'Landmark pacing',
    hint:'Higher costs mean more time gathering. Build times assume one villager before clan bonuses. Both you and the AI use these rules. Age II stays the same.',
    fields:lateAges.flatMap(({id,age,food,gold,time})=>{
      const label=TYPES['age'+age].name
      return [
        {...field(id+'.cost',label+' cost',food,'food',0),gold},
        field(id+'.time',label+' build time',time/10,'s',1)
      ]
    })},
  ...units.map(unitSection),
  ...Object.entries(powers).map(powerSection),
  {tab:'Counters',id:'counters',label:'Damage multipliers',
    hint:'Scales the full damage multiplier against the target on the right. At 1× there is no bonus.',
    fields:Object.entries(counters).map(([key,value])=>field('counter.'+key,pairs[key],value,'×',2))},
  {tab:'Economy',id:'economy',label:'Villager gathering',
    hint:'Resources per minute for one working villager, before walking, camp upgrades and clan bonuses.',
    fields:Object.entries(GATHER_RATES).map(([key,rate])=>field('economy.'+key,
      key[0].toUpperCase()+key.slice(1),rate*6,'/min',2))}
]

const storage='aom.dev.presets.v1'
const cleanName=v=>typeof v==='string'?v.replace(/[\x00-\x1f\x7f]/g,' ').trim().slice(0,32).trim():''
const key=v=>cleanName(v).toLowerCase()
export function readPresets(){
  try{
    // Read older keys only until the first save or deletion. An empty
    // list under the current key must keep deleted presets from resurfacing.
    const items=JSON.parse(localStorage.getItem(storage)??localStorage.getItem('mw.dev.presets.v1')??localStorage.getItem('mw.dave.presets.v1')??'[]')
    if(!Array.isArray(items))return []
    const result=[]
    for(const item of items.slice(0,8)){
      const name=cleanName(item?.name)
      if(name&&!result.some(p=>key(p.name)===key(name)))result.push({name,values:normalizeTuning(item.values)})
    }
    return result
  }catch{return []}
}
function persist(items){
  try{
    localStorage.setItem(storage,JSON.stringify(items))
    return ''
  }catch{return 'Storage unavailable. You can still apply these settings.'}
}
export function savePreset(input,values){
  const name=cleanName(input)
  if(!name)return 'Give the preset a name.'
  const presets=readPresets(),i=presets.findIndex(p=>key(p.name)===key(name))
  if(i<0 && presets.length>=8)return 'Eight presets saved. Replace one or delete it first.'
  presets[i<0?presets.length:i]={name,values:normalizeTuning(values)}
  return persist(presets)
}
export function deletePreset(name){
  return persist(readPresets().filter(p=>key(p.name)!==key(name)))
}
