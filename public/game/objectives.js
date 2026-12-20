// Optional land victories. Time is counted in simulation ticks, never in
// frames, elapsed wall time or client clock values.
export const monument={name:'Monument',kind:'building',age:4,wood:350,gold:300,stone:250,
  time:300,radius:1.5,hp:2200,sight:11,trains:[]}
const duration=1200,required=3

export function monumentError(g,p){
  if(!g.objectives)return 'Enable Open victory to build a Monument'
  if(!p||p.age<4)return 'Advance to Age IV first'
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

// Run after destroyed stores have dropped their relics. Mid-tick powers can
// interrupt a hold but only the final cleanup of the tick can award a win.
export function updateObjectives(g,endOfTick){
  const races=[],teams=new Map()
  for(const p of g.players){
    if(p.dead)continue
    const m=g.ids[p.monument]
    if(m?.progress===1&&m.hp>0){
      // Each building holds its own clock. A newer allied Monument must
      // survive its full two minutes if the original one falls.
      races.push({pid:p.id,kind:'monument',since:m.completedTick})
    }
    if(!p.relics)continue
    let row=teams.get(p.team)
    if(!row)teams.set(p.team,row={count:0,leader:p})
    row.count+=p.relics
    if(p.relics>row.leader.relics)row.leader=p
  }
  for(const [team,{count,leader}] of teams){
    if(count<required)continue
    const held=g.races?.find(r=>r.kind==='relics'&&g.players[r.pid].team===team)
    races.push({pid:leader.id,kind:'relics',since:held?.since??g.tick})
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

// Answer a rival's earliest deadline. Seek a visible store or Monument;
// if the prize is still in fog, pressure its owner's usual Town Center.
export function objectiveTarget(g,p,enemies,known){
  const rival=g.races?.find(r=>g.players[r.pid].team!==p.team)
  if(!rival)return
  const seen=known.filter(e=>e.p===rival.pid)
  const objective=rival.kind==='monument'?seen.find(e=>e.type==='monument'):
    seen.filter(e=>e.relics>0).sort((a,b)=>b.relics-a.relics)[0]
  return objective||enemies.find(e=>e.type==='keep'&&e.p===rival.pid)
}
