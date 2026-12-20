// The six browser transports reach the actual LAN handler via loopback HTTP.
// Only the test's SQLite start time is advanced to avoid waiting on training.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { DatabaseSync } from 'node:sqlite'
import { fileURLToPath } from 'node:url'
import { setTimeout as wait } from 'node:timers/promises'
import { relay } from '../db/relay.ts'
import { handler, localStore } from '../offline/server.mjs'
import { createGame, command, tick, vision } from '../public/game/sim.js'

const factions = ['mooks', 'burd', 'mooch', 'salmon', 'josh', 'husky']
const buildings = ['school', 'stable', 'barracks', 'range', 'range', 'stable']
const recruits = ['archer', 'rider', 'spear', 'archer', 'archer', 'rider']
const entity = (g, pid, type) => g.entities.find(e => e.p === pid && e.type === type)
const tile = ({ x, y }) => Math.floor(x) + 80 * Math.floor(y)

test('six LAN seats replay a 3v3 team swap, production, host reconnect and allied victory', async t => {
  const db = new DatabaseSync(':memory:')
  const root = fileURLToPath(new URL('../public', import.meta.url))
  const host = createServer(handler(root, localStore(db), relay))
  const clients = [], games = [], errors = [], lobbies = []
  const original = Object.getOwnPropertyDescriptor(globalThis, 'sessionStorage')
  t.after(async () => {
    for (const client of clients) client.close()
    if (original) Object.defineProperty(globalThis, 'sessionStorage', original)
    else delete globalThis.sessionStorage
    if (host.listening) {
      const stop = once(host, 'close')
      host.close()
      host.closeAllConnections()
      await stop
    }
    db.close()
  })
  host.listen(0, '127.0.0.1')
  await once(host, 'listening')
  // Resolve the browser's same-origin URL. All request and response bodies
  // pass unchanged through the real server, relay and isolated database.
  const origin = 'http://127.0.0.1:' + host.address().port
  const request = globalThis.fetch
  t.mock.method(globalThis, 'fetch', (path, init) => {
    assert.equal(path, '/api/rooms')
    return request(origin + path, { ...init, headers: { ...init.headers, origin } })
  })

  // Each new tab begins with empty session storage. Only the host restores
  // its prior credentials when reloading halfway through the game.
  let storage
  Object.defineProperty(globalThis, 'sessionStorage', { configurable:true, value:{
    getItem: k => storage.get(k) ?? null, setItem: (k,v) => storage.set(k,v),
    removeItem: k => storage.delete(k)
  } })
  const callbacks = i => ({
    onLobby: room => { lobbies[i] = room },
    onStart: (g, pid) => { games[i] = g; if (pid !== i) errors.push('Wrong seat on launch') },
    onError: message => errors.push({i, message})
  })
  async function until(condition) {
    const deadline = Date.now() + 10000
    while (!condition()) {
      for (const session of clients) session.advance()
      assert.deepEqual(errors, [])
      if (Date.now() > deadline) assert.fail('LAN timeout at ticks ' + games.map(g => g?.tick))
      await wait(10)
    }
  }
  const { connect } = await import('../public/game/online.js')
  let savedHost, code
  for (const [i, faction] of factions.entries()) {
    storage = new Map()
    clients[i] = await connect({
      code, faction, name:'Friend ' + i, team:i % 2 ? 1 : 2, format:'3v3', map:'campus', ...callbacks(i)
    })
    if (!i) {
      code = clients[i].code
      savedHost = new Map(storage)
    }
    assert.equal(clients[i].pid, i)
  }
  await until(() => lobbies[0]?.bots === 0)
  await clients[0].changeClan('burd')
  assert.equal(lobbies[0].players[0].color,'#183b78')
  await clients[0].changeClan('mooks')
  await clients[0].changeColor('#183b78')
  const colors=['#183b78','#a3e635','#f58224','#14b8a6','#974be3','#f472b6']
  const {players} = lobbies[0]
  assert.deepEqual(players.map(p=>p.color),colors)
  await clients[0].changeTeam(players[1].ref, 2, players[4].ref)
  const match = lobbies[0]
  const sides = [2,2,2,1,1,1]
  assert.deepEqual(match.players.map(p => p.team), sides)
  await clients[0].start()
  await until(() => games.filter(Boolean).length === 6)
  for (const [i,g] of games.entries()) {
    assert.equal(g.format, '3v3')
    assert.deepEqual(g.players.map(p => p.team), sides)
    assert.deepEqual(g.players.map(p => p.faction), factions)
    assert.deepEqual(g.players.map(p => p.color), colors)
    assert.ok(g.players.every(p => !p.bot))
    for (const [j,start] of g.starts.entries()) {
      assert.equal(vision(g,i)[tile(start)], sides[i] === sides[j] ? 2 : 0)
    }
    const {x,y} = g.starts[i]
    // Every browser-edition villager starts gathering.
    const builder = g.entities.find(e => e.p === i && e.type === 'worker')
    // Cycle Ember Disc into Trail Rush and play it on our own opening
    // workers, in order in one authenticated packet with the build.
    if (g.players[i].faction === 'husky') {
      clients[i].send({kind:'cycle',slot:0,card:0})
      clients[i].send({kind:'spell',slot:0,card:3,x:builder.x,y:builder.y})
    }
    clients[i].send({ kind:'build', ids:[builder.id], type:buildings[i], x, y:y + (y < 40 ? 6 : -6) })
  }

  // Advance only after every sender has committed an order. Clients still
  // fetch, replay and execute every intermediate tick unmodified.
  const events = () => db.prepare('SELECT seat, tick, body FROM actions ORDER BY seq').all()
  async function catchUp(count, ticks, connected) {
    await until(() => events().length >= count)
    const actions = events()
    assert.equal(actions.length, count)
    const end = actions.at(-1).tick + ticks
    db.prepare('UPDATE rooms SET started=started-? WHERE code=?').run((ticks + 20) * 100, code)
    await until(() => games.filter(g => g?.tick >= end).length === connected)
  }
  await catchUp(6, 220, 6)
  for (const [i,g] of games.entries()) {
    assert.deepEqual(g.players[5].book.hand, [4,1,2])
    assert.deepEqual(g.players[5].book.discard, [0,3])
    const building = entity(g, i, buildings[i])
    assert.equal(building.progress, 1)
    clients[i].send({ kind:'train', id:building.id, type:recruits[i] })
  }
  await until(() => events().length === 12)
  clients[0].close()
  games[0] = null
  // The host's school trains a free archer while its owner is offline.
  await catchUp(12, 525, 5)
  for (const g of games.slice(1)) {
    for (const [i,type] of recruits.entries()) assert.ok(entity(g,i,type), type + ' missing from seat ' + i)
  }
  storage = savedHost
  const reload = await import('../public/game/online.js?host-reload')
  assert.equal(reload.resumeCode(), code)
  clients[0] = await reload.connect({ code, ...callbacks(0) })
  assert.equal(clients[0].pid, 0)
  await until(() => games[0]?.tick >= events()[11].tick + 525)
  assert.deepEqual(games[0].players.map(p => p.team), sides)
  assert.deepEqual(games[0].players.map(p => p.color), colors)
  assert.equal(entity(games[0],0,'school').autoType, 'archer')
  assert.ok(entity(games[0],0,'archer'))
  clients[0].send({kind:'surrender'})
  await until(() => games.every(g => g.players[0].dead))
  for (const g of games) assert.equal(g.winner, null)
  for (const i of [3,4,5]) clients[i].send({kind:'surrender'})
  await until(() => games.every(g => g.winner !== null))
  assert.deepEqual(errors, [])

  // Compare all six finished simulations against an independent ordered
  // replay. This also covers reloading the original host without a new seat.
  const actions = events()
  assert.equal(actions.length, 16)
  const replay = createGame(match)
  for (const action of actions) {
    while (replay.tick < action.tick && replay.winner === null) tick(replay)
    assert.equal(replay.tick, action.tick)
    for (const c of JSON.parse(action.body)) assert.equal(command(replay,action.seat,c), undefined)
  }
  assert.equal(replay.players[replay.winner].team, 2)
  assert.deepEqual(replay.players.filter(p => !p.dead).map(p => p.id), [1,2])
  for (const [i,g] of games.entries()) assert.deepEqual(g, replay, 'Replay mismatch for seat ' + i)
})
