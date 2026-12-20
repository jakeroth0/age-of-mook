// The simulation only receives numeric modifiers from this whitelist. Never
// copy arbitrary preset fields onto entities or mutate the stock stat tables.
export const units=['spear','archer','rider','siege','scout','worker','monk','trader']
export const unitFields=type=>['hp','speed',...(['monk','trader'].includes(type)?[]:['damage','delay','range']),'time','cost']
export const powers={
  mooks:['damage','stun'],burd:['damage','stun'],mooch:['damage'],
  salmon:['damage'],husky:['stun'],josh:['heal','haste','duration'],davis:['damage']
}
export const counters={spear:3,archer:2.25,rider:2.25,antiSiege:2.5,siege:3.5}
// Base work is in tenths of a second for one villager. These are solo
// defaults. Network rooms continue to use the versioned prices in TYPES.
export const lateAges=[
  {id:'ageIII',age:3,food:500,gold:313,time:400},
  {id:'ageIV',age:4,food:1000,gold:643,time:600}
]
export const minimums=Object.freeze(Object.fromEntries([
  ...units.flatMap(type=>unitFields(type).map(key=>[type+'.'+key,25])),
  ...Object.keys(counters).map(key=>['counter.'+key,25]),
  ...['food','wood','gold','stone'].map(key=>['economy.'+key,25]),
  ...lateAges.flatMap(({id})=>[[id+'.cost',25],[id+'.time',25]]),
  ...Object.entries(powers).flatMap(([clan,extras])=>['cd','radius',...extras].map(key=>
    ['power.'+clan+'.'+key,extras.includes(key)?0:25]))
]))
export function normalizeTuning(raw) {
  const values={}
  if(!raw || typeof raw!=='object' || Array.isArray(raw))return values
  for(const [id,min] of Object.entries(minimums)){
    if(!Object.hasOwn(raw,id)||!Number.isFinite(raw[id]))continue
    const pct=Math.max(min,Math.min(250,Math.round(raw[id])))
    if(pct!==100)values[id]=pct
  }
  return values
}
