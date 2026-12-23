// The simulation only receives numeric modifiers from this whitelist. Never
// copy arbitrary preset fields onto entities or mutate the stock stat tables.
export const units=['spear','archer','rider','siege','scout','worker','monk','trader']
export const unitFields=type=>['hp','speed',...(['monk','trader'].includes(type)?[]:['damage','delay','range']),'time','cost']
export const powers={
  mooks:['damage','stun'],burd:['damage','stun'],mooch:['damage'],
  salmon:['damage'],husky:['stun'],josh:['heal','haste','duration'],davis:['damage']
}
// Full damage multipliers, matched to the AoE4 bonus damage of each pairing.
export const counters={spear:3.5,archer:2,rider:2,antiSiege:2,volley:2,siege:7}
// Base work is in tenths of a second for one villager.
export const lateAges=[
  {id:'ageIII',age:3,food:800,gold:500,time:600}
]
export const minimums=Object.freeze(Object.fromEntries([
  ...units.flatMap(type=>unitFields(type).map(key=>[type+'.'+key,25])),
  ...Object.keys(counters).map(key=>['counter.'+key,25]),
  ...['food','gold'].map(key=>['economy.'+key,25]),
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
