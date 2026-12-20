import { PATHS } from './paths.js'

const records=new Map()
for(const age of [2,3])for(const branch of [0,1]){
  const type='landmark'+age+(branch?'b':'a')
  records.set(type,{age,branch,job:age===2?'age':'age'+age})
}
export const isLandmark=type=>records.has(type)
// Foundations can be placed and cancelled at any time. Only a completed
// Town Center or age landmark keeps the owner's side of a battle alive.
export const conquestSite=(g,e)=>e.progress===1&&(e.type==='keep'||(g.landmarks===true&&isLandmark(e.type)))
export function landmarkType(age,branch=0){
  if(![2,3].includes(age)||![0,1].includes(branch))return null
  return 'landmark'+age+(branch?'b':'a')
}
export function landmarkInfo(faction,type){
  const row=records.get(type)
  if(!row||!Object.hasOwn(PATHS,faction))return null
  return {...row,...PATHS[faction][row.age][row.branch]}
}

// All clans pay the existing age cost. Their unique names and rewards
// come from the clan paths, never from the incoming build order.
export function registerLandmarks(types){
  for(const [type,{age,branch,job}] of records){
    types[type]={...types[job],kind:'building',radius:1.5,sight:9,
      name:types[job].name+' Landmark '+(branch?'B':'A'),
      hp:[0,0,1100,1400][age],trains:[]}
  }
}

export function landmarkError(g,p,type){
  if(!g.landmarks)return 'Landmarks are disabled in this match'
  const info=landmarkInfo(p?.faction,type)
  if(!info||p.dead)return 'Cannot build this landmark'
  const {age,branch}=info
  if(p.age+1<age)return 'Advance to the previous age first'
  if(p.age>=age){
    if(p.paths[age]===branch||p.twins?.[age]===branch)return 'Landmark already completed'
    if(p.faction!=='davis'||!p.twins||p.paths[age]==null)return 'A path was already chosen for this age'
  }
  if(g.entities.some(e=>e.p===p.id&&e.hp>0&&e.progress<1&&records.get(e.type)?.age===age))
    return 'A landmark for this age is under construction'
}

export function landmarkChoices(g,p){
  return g.landmarks?[...records.keys()].filter(type=>!landmarkError(g,p,type)):[]
}
