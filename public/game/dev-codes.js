import {minimums, normalizeTuning} from './tuning.js'

// Before the slower skirmish defaults. The Ages panel merges these four
// fields into the current draft so unrelated settings stay intact.
export const originalPace=Object.freeze({
  'ageIII.cost':80,'ageIII.time':75,'ageIV.cost':70,'ageIV.time':75
})

export const examples=[
  {name:'Fast start',hint:'Gather 60% more. Train villagers in half the time.',
    values:{'economy.food':160,'economy.wood':160,'economy.gold':160,'economy.stone':160,'worker.time':50}},
  {name:'Longbows',hint:'Archers shoot 30% farther and cost 20% more.',
    values:{'archer.range':130,'archer.cost':120}},
  {name:'Heavy cavalry',hint:'Riders gain 50% health but move 20% slower.',
    values:{'rider.hp':150,'rider.speed':80}}
]

// Keep codes readable, independent of slider order and free of local preset names.
const prefix='AOM1['
export function encodePreset(values){
  const pairs=Object.entries(normalizeTuning(values)).map(([id,n])=>id+'='+n)
  return prefix+pairs.join(',')+']'
}

// A paste must be complete and valid. Never silently apply a partial preset.
export function decodePreset(input){
  if(typeof input!=='string'||input.length>2048)throw new Error('Invalid or oversized preset code.')
  const code=input.trim()
  if(!code.startsWith(prefix)||!code.endsWith(']'))throw new Error('Paste a complete AOM1[…] code.')
  const values={},body=code.slice(prefix.length,-1)
  if(!body)return values
  for(const item of body.split(',')){
    const match=/^([a-zA-Z.]+)=(0|[1-9][0-9]{0,2})$/.exec(item)
    if(!match||!Object.hasOwn(minimums,match[1]))throw new Error('This code contains an unknown or invalid setting.')
    const [,id,raw]=match,n=Number(raw)
    if(Object.hasOwn(values,id))throw new Error('Duplicate setting in code.')
    if(n<minimums[id]||n>250)throw new Error(id+' must be between '+minimums[id]+'% and 250%.')
    values[id]=n
  }
  return normalizeTuning(values)
}
