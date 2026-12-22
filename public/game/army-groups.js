// Battlefield roles for the quick army buttons. Every specialist keeps the
// role of the unit it is based on, whatever its clan name, portrait or range:
// crossbows and Planeswalkers shoot with the archers, guards stand with the
// spearmen, and rams and Quakehorn travel with the siege.
import {TYPES} from './sim.js'

export const armyRoles=Object.freeze([
  {id:'ranged',type:'archer',name:'Ranged',noun:'ranged units',action:'armyRanged'},
  {id:'spears',type:'spear',name:'Spears',noun:'spearmen',action:'armySpears'},
  {id:'cavalry',type:'rider',name:'Cavalry',noun:'cavalry',action:'armyCavalry'},
  {id:'siege',type:'siege',name:'Siege',noun:'siege units',action:'armySiege'}
])
const byType=new Map(armyRoles.map(role=>[role.type,role.id]))

// Villagers, scouts, monks and traders are not soldiers. Sending the whole
// army forward should never pull the scout off the edge of the map.
export function armyRole(e){
  if(!e)return null
  const type=e.variant||e.type
  return byType.get(TYPES[type]?.base||type)||null
}

// One pass over the match. The caller keeps the result for the whole tick.
export function musterArmy(entities,pid){
  const roll={all:[],ranged:[],spears:[],cavalry:[],siege:[]}
  for(const e of entities){
    if(e.p!==pid||e.hp<=0)continue
    const role=armyRole(e)
    if(!role)continue
    roll.all.push(e)
    roll[role].push(e)
  }
  return roll
}
