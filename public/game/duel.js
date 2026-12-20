// A private training ground. Reuse the game's unit records, orders, movement,
// attack cooldowns and damage calculation without borrowing a live match.
import * as sim from './sim.js'

const combatants = ['scout', 'spear', 'archer', 'rider', 'siege']
const maxTicks = 1200 // Two minutes at 10 Hz. Extreme settings may stalemate.
let template

function arena() {
  if (!template) {
    const g = sim.createGame({
      map:'campus', seed:42,
      players:['Left', 'Right'].map(name => ({ name, faction:'mooks', bot:false }))
    })
    g.entities = g.entities.filter(e => e.type === 'scout')
    g.ids = Object.fromEntries(g.entities.map(e => [e.id, e]))
    for (const p of g.players) p.pop = 1
    g.blocked.fill(0)
    // Share vision without making the two sides allies. Otherwise a spear
    // with seven tiles of sight cannot accept the opening order at eight.
    g.masks[0].fill(2)
    g.masks[1] = g.masks[0]
    template = g
  }
  return structuredClone(template)
}

function fight(sides, age, values) {
  const g = arena()
  for (const u of g.entities) {
    const {type, faction} = sides[u.p]
    const p = g.players[u.p]
    Object.assign(p, { faction, age, ageTick:0 })
    const {hp} = sim.statsFor(p, type)
    Object.assign(u, { faction, type, age, hp, maxHp:hp, x:u.p ? 44.5 : 36.5, y:40.5 })
  }
  if (values) sim.applyTuning(g, values)
  const [left, right] = g.entities
  for (const u of g.entities) {
    const error = sim.command(g, u.p, { kind:'target', ids:[u.id], target:g.entities[1-u.p].id })
    if (error) throw new Error(error)
  }
  while (left.hp > 0 && right.hp > 0 && g.tick < maxTicks) sim.tick(g)
  const winner = left.hp && !right.hp ? 'left' : right.hp && !left.hp ? 'right' : 'draw'
  return {
    winner, seconds:g.tick / 10,
    leftHp:left.hp, rightHp:right.hp, leftMax:left.maxHp, rightMax:right.maxHp
  }
}

export function compareDuel({left, right, age, values}) {
  const sides = [left, right]
  if (![1,2,3,4].includes(age)) throw new RangeError('Choose an age from I to IV.')
  if (sides.some(s => !combatants.includes(s?.type) || !Object.hasOwn(sim.POWERS, s.faction))) {
    throw new RangeError('Choose two military units and their clans.')
  }
  return { stock:fight(sides, age), tuned:fight(sides, age, values) }
}
