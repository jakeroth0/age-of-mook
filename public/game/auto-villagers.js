import {cost} from './sim.js'

// Local to one battle. Peers and replays see the same paid training orders
// as if the owner had pressed Q. No automation state enters the simulation.
export function createAutoVillagers(g,pid,send){
  const active=new Map()
  const player=g.players[pid]
  function canToggle(id){
    const site=g.ids[id]
    return Number.isInteger(id)&&g.winner===null&&player?.faction==='salmon'&&
      !player.bot&&!player.dead&&site?.p===pid&&site.type==='keep'&&
      site.progress===1&&site.hp>0
  }
  function enabled(id){return active.has(id)&&canToggle(id)}
  function cancelled(id){active.delete(id)}
  function toggle(id){
    if(active.delete(id)||!canToggle(id))return false
    active.set(id,g.tick)
    return true
  }
  function tick(){
    for(const [id,retryAt] of active){
      if(!canToggle(id)){cancelled(id);continue}
      const site=g.ids[id]
      if(site.queue.length){
        // An order has reached the queue. Wait for the entire queue to clear.
        active.set(id,g.tick)
        continue
      }
      if(site.stun||g.tick<retryAt||player.pop+player.reserved>=player.cap)continue
      if(Object.entries(cost(player,'worker')).some(([key,n])=>player[key]<n))continue
      // Back off on rejected or unconfirmed orders, even if several render
      // frames pass before a new simulation tick arrives.
      active.set(id,g.tick+30)
      send({kind:'train',id,type:'worker'})
    }
  }
  return {canToggle,enabled,toggle,cancelled,tick}
}
