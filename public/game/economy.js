import {yields} from './harvest.js'

// The resource node, not the worker's position or clan skin, determines
// coverage. This index is derived data and stays out of replays and saves.
export const GATHER_RADIUS = 7
const indices = new WeakMap()

function stations(g) {
  const previous = indices.get(g)
  const entities = g.entities
  if (previous && previous.tick===g.tick && previous.entities===entities &&
      previous.length===entities.length) return previous.byOwner

  // One scan for all villagers per tick. Construction can add a foundation
  // mid-tick, and cleanup replaces the entity list when removing a building.
  const byOwner = []
  for (const b of entities) {
    if (b.type!=='mill' && b.type!=='lumber' && b.type!=='mine') continue
    const resource = b.type==='mill' ? 'food' : b.type==='lumber' ? 'wood' : 'gold'
    const sites = byOwner[b.p] ??= {food:[],wood:[],gold:[]}
    sites[resource].push(b)
  }
  indices.set(g,{tick:g.tick,entities,length:entities.length,byOwner})
  return byOwner
}

export function gatherPercent(g,p,node) {
  const type = node.type==='stone'?'gold':yields(node.type)
  if (type!=='food' && type!=='wood' && type!=='gold') return 100
  const sites = stations(g)[p.id]?.[type]
  if (!sites) return 100
  let best = 100
  for (const b of sites) {
    // Read current values, since a builder, researcher, or attacker may
    // finish their work between two villagers acting in the same tick.
    if (b.hp<=0 || b.progress!==1) continue
    const dx=b.x-node.x, dy=b.y-node.y
    if (dx*dx + dy*dy > GATHER_RADIUS*GATHER_RADIUS) continue
    if (b.upgraded) return 130
    best = 115
  }
  return best
}
