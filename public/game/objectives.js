// Optional land victories. Time is counted in simulation ticks, never in
// frames, elapsed wall time or client clock values.
import {updateSites,nearestRivalSite} from './sites.js'
import {conquestSite} from './landmarks.js'
export const monument={name:'Monument',kind:'building',age:3,food:750,gold:600,
  time:300,radius:1.5,hp:2200,sight:11,trains:[]}
const duration=1200,required=3

export function monumentError(g,p){
  if(!g.objectives)return 'Enable Open victory to build a Monument'
  if(!p||p.age<3)return 'Advance to Age III first'
  if(g.ids[p.monument]?.hp>0)return 'Only one Monument per player'
}

// A UI receives the leading player and a public clock, not the position of
// an undiscovered structure. The real team of that player wins together.
export function objectivesStatus(g){
  if(!g.objectives||g.winner!==null&&!g.victoryKind)return []
  return (g.races||[]).map(({pid,kind,since})=>({
    pid,kind,remaining:Math.max(0,Math.ceil((duration+since-g.tick)/10))
  }))
}

// Only the final cleanup of the tick can advance a claim or award a win.
export function updateObjectives(g,endOfTick,isUnit){
  updateSites(g,endOfTick,isUnit)
  const races=[]
  for(const p of g.players){
    if(p.dead)continue
    const m=g.ids[p.monument]
    if(m?.progress===1&&m.hp>0){
      // Each building holds its own clock. A newer allied Monument must
      // survive its full two minutes if the original one falls.
      races.push({pid:p.id,kind:'monument',since:m.completedTick})
    }
  }
  const pid=g.sites[0].owner,teamId=g.players[pid]?.team
  if(pid!==null&&g.sites.length===required&&g.sites.every(s=>g.players[s.owner]?.team===teamId)){
    const held=g.races?.find(r=>r.kind==='sites'&&g.players[r.pid].team===teamId)
    races.push({pid,kind:'sites',since:held?.since??g.tick})
  }
  // Keep one public Monument timer per team. Earliest deadlines are shown
  // first, and player IDs break display ties consistently across all peers.
  races.sort((a,b)=>a.since-b.since||a.pid-b.pid)
  g.races=races.filter((r,i)=>!races.slice(0,i).some(other=>
    r.kind===other.kind&&g.players[r.pid].team===g.players[other.pid].team))
  if(!endOfTick||!races.length||g.tick-races[0].since<duration)return
  const first=races[0],team=g.players[first.pid].team
  const draw=races.some(r=>r.since===first.since&&g.players[r.pid].team!==team)
  g.winner=draw?-1:first.pid
  if(!draw)g.victoryKind=first.kind
}

// Site positions are public. A Monument must be scouted first.
export function objectiveTarget(g,p,enemies,known){
  const rival=g.races?.find(r=>g.players[r.pid].team!==p.team)
  if(!rival)return
  if(rival.kind==='sites')return nearestRivalSite(g,p,g.players[rival.pid].team)
  const objective=known.find(e=>e.p===rival.pid&&e.type==='monument')
  return objective||enemies.find(e=>e.p===rival.pid&&conquestSite(g,e))
}
