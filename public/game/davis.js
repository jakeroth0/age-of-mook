import {isLandmark} from './landmarks.js'

// A Davis player receives twins only from the landmark ruleset. Older
// matches replay with the original Range Cards trait and economy.
const academy=p=>p.faction==='davis'&&!!p.twins
const companySites=new Set(['barracks','range','stable','workshop'])
export const davisRanks=[
  {name:'Cadet',bonus:'+25% construction speed'},
  {name:'Corporal',bonus:'+20% training speed'},
  {name:'Sergeant',bonus:'+25% building attack damage'},
  {name:'Captain',bonus:'+20% siege damage'}
]

// Awards follow completed pairs, even when finished out of age order.
export function davisRank(p){
  if(!academy(p))return 0
  let rank=0
  for(let age=2;age<=4;age++){
    const first=p.paths[age],second=p.twins[age]
    if((first===0||first===1)&&second===1-first)rank++
  }
  return rank
}
export const davisBuildRate=p=>academy(p)?1.25:1
export const davisTrainingRate=p=>davisRank(p)>=1?1.2:1
export const davisDefense=p=>davisRank(p)>=2?1.25:1
export const davisSiege=p=>davisRank(p)>=3?1.2:1

// Count a production building once, even where two academy grounds overlap.
// A destroyed landmark stops supervising, but earned ranks are permanent.
export function davisTaxes(g,p){
  if(!g.landmarks||!academy(p)||p.dead)return 0
  const centers=[],sites=[]
  for(const e of g.entities){
    if(e.p!==p.id||e.progress!==1||e.hp<=0)continue
    if(e.type==='keep'||isLandmark(e.type))centers.push(e)
    else if(companySites.has(e.type))sites.push(e)
  }
  let medals=0
  for(const b of sites){
    if(centers.some(c=>(c.x-b.x)**2+(c.y-b.y)**2<=64))medals++
    if(medals===4)break
  }
  return medals
}
