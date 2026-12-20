// Run with Node 24: node scripts/bench-six.mjs [ffa|3v3|2v2v2]
// Times the local simulation only. No drawing, DOM, network or frame pacing.
import assert from 'node:assert/strict'
import { performance } from 'node:perf_hooks'
import { createGame, command, tick, POWERS, TYPES, canBuild } from '../public/game/sim.js'

const format = process.argv[2] ?? 'ffa'
assert.ok(['ffa', '3v3', '2v2v2'].includes(format), 'Choose ffa, 3v3, or 2v2v2')
const game = bot => createGame({
  seed: 42, format, map: 'campus', difficulty: 'standard',
  // Seven clans are available, but the room still has six seats.
  players: Object.keys(POWERS).slice(0,seats).map(faction => ({ faction, name: faction, bot }))
})
const cap = 200, seats = 6, startPop = 6
const population = g => g.players.reduce((sum, p) => sum + p.pop, 0)
function summary(samples) {
  samples.sort((a, b) => a - b)
  const n = samples.length
  const percentile = q => +samples[Math.ceil(n * q) - 1].toFixed(3)
  return {
    ticks: n, avg: +(samples.reduce((a,b) => a+b) / n).toFixed(3),
    p50: percentile(.5), p95: percentile(.95), p99: percentile(.99), max: percentile(1),
    over100ms: samples.filter(ms => ms > 100).length
  }
}
function measure(label, make, ticks, runs) {
  const samples = [], nearCap = [], expected = []
  let peak = 0, total = 0, initial, final
  let peakHeap = 0, peakRSS = 0, peakArrays = 0
  const sampleMemory = () => {
    const {heapUsed, rss, arrayBuffers} = process.memoryUsage()
    peakHeap = Math.max(peakHeap, heapUsed)
    peakRSS = Math.max(peakRSS, rss)
    peakArrays = Math.max(peakArrays, arrayBuffers)
  }
  const mib = bytes => +(bytes / (1024 ** 2)).toFixed(1)
  for (let run = 0; run < runs; run++) {
    const g = make()
    initial = population(g)
    assert.equal(g.players.length, seats)
    sampleMemory()
    for (let i = 0; i < ticks && g.winner === null; i++) {
      const units = population(g)
      peak = Math.max(peak, units)
      total += units
      const before = g.tick
      const start = performance.now()
      tick(g)
      const elapsed = performance.now() - start
      assert.equal(g.tick, before + 1)
      samples.push(elapsed)
      if (units >= seats * cap * .9) nearCap.push(elapsed)
      if (i % 10 === 9) sampleMemory()
    }
    final = population(g)
    assert.equal(final, g.entities.filter(e => TYPES[e.type].kind === 'unit' && e.hp > 0).length + Object.keys(g.sheltered).length)
    if (!g.players[0].bot) {
      assert.ok(final < initial, 'Expected combat casualties')
      // The same starting position and orders must produce the same survivors.
      const survivors = g.entities.filter(e => e.p >= 0).map(e => [e.id, e.p, e.x, e.y, e.hp])
      if (run === 0) expected.push(...survivors)
      else assert.deepEqual(survivors, expected)
    }
  }
  console.log(label, { runs, units: { initial, mean: Math.round(total / samples.length), peak, final },
    msPerTick: summary(samples),
    ...(nearCap.length && { msPerTickAt1080PlusUnits: summary(nearCap) }),
    // Sampled process totals, including V8, benchmark fixtures, and earlier runs.
    peakSampledMiB: { rss: mib(peakRSS), heapUsed: mib(peakHeap), arrayBuffers: mib(peakArrays) }
  })
}

// Stress fixture only. Supply resources and fast-forward training queues in setup.
// Use normal construction, unit spawning, collision, combat, fog and pathfinding.
// Leave villagers at their bases. Each army consists of 195 combat units.
function stagedBattle() {
  const g = game(false)
  const give = (p, order) => assert.equal(command(g, p.id, order), undefined)
  const find = (p, type) => g.entities.find(e => e.p === p.id && e.type === type)
  const advance = n => { for (let i = 0; i < n; i++) tick(g) }
  for (const p of g.players) Object.assign(p, { food: 50000, gold: 50000 })
  for (const type of ['age', 'age3'].filter(key => TYPES[key])) {
    for (const p of g.players) give(p, { kind: 'train', id: find(p, 'keep').id, type })
    advance(TYPES[type].time)
  }
  // Local offsets from the Town Center, mirrored across the Drillfield.
  for (const [type, dx, dy] of [
    ['barracks', 4, 6], ['workshop', -4, 6], ['range', 8, 2], ['stable', -8, 2],
    ...Array.from({length: 24}, (_, i) => ['house', -11 + (i % 12) * 2, -10 + Math.floor(i / 12) * 2])
  ]) {
    for (const p of g.players) {
      const {x,y} = g.starts[p.id], dir = y < 40 ? 1 : -1
      const builder = find(p,'worker')
      assert.ok(builder, 'Expected a surviving builder')
      const spots = []
      for (let ix = -5; ix <= 5; ix++) for (let iy = -5; iy <= 5; iy++) {
        spots.push({ x: x + dx * dir + ix, y: y + dy * dir + iy, d: ix*ix + iy*iy })
      }
      const spot = spots.sort((a,b) => a.d-b.d).find(s => canBuild(g,p.id,type,s.x,s.y))
      assert.ok(spot)
      give(p, { kind: 'build', ids: [builder.id], type, x: spot.x, y: spot.y })
    }
    for(let i=0;i<600&&g.entities.some(e=>e.p>=0&&e.progress<1);i++)tick(g)
    assert.ok(!g.entities.some(e=>e.p>=0&&e.progress<1), 'Unfinished fixture building')
  }
  for (const p of g.players) {
    assert.equal(g.entities.filter(e => e.p === p.id && e.type === 'house' && e.progress === 1).length, 24)
    assert.equal(p.cap, cap, 'Expected 24 houses to reach the 200-unit cap')
  }
  // Prevent adjacent FFA rivals auto-attacking across base edges before
  // the timer starts. Units still separate and all queues spawn normally.
  const muster = () => {
    for (const e of g.entities) if (e.p>=0 && TYPES[e.type].kind==='unit') e.stun=1000
  }
  muster()
  for (let i = 0; i < cap - startPop; i++) {
    const type = i % 12 === 11 ? 'siege' : ['spear','archer','rider'][i % 3]
    for (const p of g.players) {
      const producer = find(p, { siege:'workshop', spear:'barracks', archer:'range', rider:'stable' }[type])
      give(p, { kind: 'train', id: producer.id, type })
      producer.queue[0].left = 1
    }
    tick(g)
    muster()
  }
  advance(50)
  for (const e of g.entities) if (e.p>=0 && TYPES[e.type].kind==='unit') e.stun=0
  for (const p of g.players) {
    assert.equal(p.pop, cap)
    assert.equal(p.pop, p.cap)
    assert.match(command(g, p.id, {kind: 'train', id: find(p, 'keep').id, type: 'worker'}), /population limit/i)
    assert.equal(p.reserved, 0)
    const ids = g.entities.filter(e => e.p === p.id && TYPES[e.type].kind === 'unit' && e.type !== 'worker').map(e => e.id)
    assert.equal(ids.length, cap - 5)
    give(p, { kind: 'attackMove', ids, x: 40, y: 40 })
    assert.ok(ids.every(id => g.ids[id].order?.kind === 'attackMove'))
  }
  return g
}
console.log(process.version, process.platform, process.arch, format, 'Drillfield, seed 42, 100 ms simulation interval')
const warm = game(true)
for (let i = 0; i < 1500; i++) tick(warm)
measure('Standard bots, up to 20 minutes', () => game(true), 12000, 1)
const fixture = stagedBattle()
measure('Full-cap, six simultaneous attack-moves, 20s per run', () => structuredClone(fixture), 200, 3)
