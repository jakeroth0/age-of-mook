import { clearStep, movementGrid } from './defenses.js'
import { statsFor, TYPES } from './sim.js'

// The interpolated sprite can lean into a local move by at most one physics
// step. Authority, hit tests, line of sight, pathfinding and costs never read
// this offset. As the unit really moves, subtract that distance from the hint.
export function createPredictions(g,pid,clock=()=>performance.now()){
  const hints=new Map()
  const direction=cmd=>cmd.kind+'|'+cmd.x+'|'+cmd.y+'|'+cmd.target
  function issue(cmd){
    if(!cmd.ids||cmd.append)return
    const at=clock()
    const target=cmd.kind==='target'?g.ids[cmd.target]:null
    const direct=['move','attackMove','patrol'].includes(cmd.kind)
    const attack=target?.p>=0&&g.players[target.p].team!==g.players[pid].team&&
      g.masks[pid][Math.floor(target.x)+80*Math.floor(target.y)]===2
    const grid=movementGrid(g,g.players[pid].team)
    for(const id of cmd.ids){
      const e=g.ids[id]
      if(!e||e.p!==pid)continue
      hints.delete(id)
      if((!direct&&!attack)||e.hp<=0||e.stun>0||e.sheltered||TYPES[e.type].kind!=='unit')continue
      const stat=statsFor(e)
      const x=(target||cmd).x-e.x,y=(target||cmd).y-e.y
      const length=Math.hypot(x,y)
      if(!Number.isFinite(length)||length<(attack?stat.range+1:.48))continue
      const dx=x/length,dy=y/length
      const limit=Math.min(.22,stat.speed/10)
      const tx=e.x+dx*limit,ty=e.y+dy*limit
      if(tx<=0||ty<=0||tx>=80||ty>=80||!clearStep(grid,e,tx,ty))continue
      hints.set(id,{at,order:direction(cmd),x:e.x,y:e.y,dx,dy,limit,end:at+360})
    }
  }
  function confirm(cmd,error){
    if(!cmd.ids||cmd.append||!hints.size)return
    const key=direction(cmd),at=clock()
    for(const id of cmd.ids){
      const hint=hints.get(id)
      if(hint?.order!==key)continue
      hint.end=Math.min(hint.end,at+(error?65:220))
    }
  }
  function frame(base,now=clock()){
    if(!hints.size)return base
    for(const [id,h] of hints)if(now>=h.end||!g.ids[id]||g.winner!==null)hints.delete(id)
    if(!hints.size)return base
    return e=>{
      const p=base(e),h=hints.get(e.id)
      if(!h||e.p!==pid||e.stun>0||e.hp<=0)return p
      const completed=Math.max(0,(p.x-h.x)*h.dx+(p.y-h.y)*h.dy)
      const distance=Math.max(0,h.limit*Math.min(1,(now-h.at)/95)-completed)
      const offset=distance*Math.min(1,(h.end-now)/75)
      return offset>0?{x:p.x+h.dx*offset,y:p.y+h.dy*offset}:p
    }
  }
  return {issue,confirm,frame}
}
