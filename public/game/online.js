// Rooms are a replay of player inputs, not snapshots streamed from one
// computer. Every seat runs the same simulation, even after a page reload.
import { createGame, command, tick } from './sim.js'

// WebView2 maps this origin to the bundled game files. Only that origin
// contacts the desktop service. LAN and browser games stay same-origin.
export const desktopRooms = 'https://rooms.mook.invalid'
export const appOnline = globalThis.location?.origin === desktopRooms
const endpoint = appOnline
  ? 'https://age-of-mook.dampgrass5.chatgpt.site/api/desktop/v1/rooms'
  : '/api/rooms'

export function inviteText(code, message) {
  // The mapped origin is local to WebView2, so it is never an invite URL.
  if (appOnline) return message
    ? 'Join my Age of Mook game! In the Windows game, open Multiplayer → Online. Enter '+code+' and choose Join by code. Pick your clan and click Join room.'
    : code
  const url = new URL(location.href)
  url.search = url.hash = ''
  url.searchParams.set('room',code)
  const privateHost = url.protocol === 'http:' && url.port === '8080'
  return message ? 'Join my Age of Mook game! '+(privateHost?'Connect to our Wi-Fi or shared private VPN. ':'')+
    'Open this link in Edge or Chrome, pick a clan and click Join room. No install needed. '+url.href : url.href
}

// A Windows restart should not cost a player their seat. Keep just the
// confirmed seat between launches, isolated from LAN and browser tokens.
const key = appOnline ? 'aom.desktop.room.v1' : 'aom.room.v1'
const legacyKey = 'mookwars.room.v1'
const roomStorage = suffix => appOnline && !suffix ? localStorage : sessionStorage
function readSession(suffix = '') {
  const store = roomStorage(suffix)
  return store.getItem(key + suffix) ?? (appOnline ? null : store.getItem(legacyKey + suffix))
}
function clearSession(suffix = '') {
  const store = roomStorage(suffix)
  store.removeItem(key + suffix)
  if (!appOnline) store.removeItem(legacyKey + suffix)
}
const zero = () => {}
function nonce() {
  if (crypto.randomUUID) return crypto.randomUUID()
  // Some mobile WebViews expose only the lower-level randomness API.
  const bytes = crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 15) | 64
  bytes[8] = (bytes[8] & 63) | 128
  return Array.from(bytes, (b,i) =>
    ([4,6,8,10].includes(i) ? '-' : '') + b.toString(16).padStart(2,'0')).join('')
}
function saved() {
  try { return JSON.parse(readSession()) } catch { return null }
}
export function resumeCode() { return saved()?.code || null }
function forget(token) {
  try { if (saved()?.token === token) clearSession() } catch {}
}

// A join may have claimed the last seat even if its reply never arrived.
// Keep that room's token across retries and reloads until the outcome is known.
const joining = new Map()
function joinToken(code) {
  const suffix = '.joining.' + code
  let token = joining.get(code)
  try { token ||= readSession(suffix) } catch {}
  token ||= nonce()
  joining.set(code, token)
  try { roomStorage(suffix).setItem(key + suffix, token) } catch {}
  return token
}
function finishJoin(code, token) {
  if (joining.get(code) !== token) return
  joining.delete(code)
  try { clearSession('.joining.' + code) } catch {}
}

async function post(payload) {
  let response, data
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6500)
  try {
    response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      ...(appOnline ? { credentials:'omit', redirect:'error', referrerPolicy:'no-referrer' } : {}),
      cache: 'no-store', body: JSON.stringify(appOnline ? { ...payload, protocol:1 } : payload), signal: controller.signal
    })
    data = await response.json()
  } catch {
    if (appOnline) throw new Error('Cannot reach online rooms. Check your internet connection and try again.')
    throw new Error('Cannot reach the game server. Check your connection and try again.')
  } finally { clearTimeout(timeout) }
  if (!response.ok) {
    const error = new Error(data?.error || (response.status === 426
      ? 'Update Age of Mook from GitHub to play online.' : 'Room unavailable. Please try again.'))
    error.status = response.status
    throw error
  }
  return data
}

export async function connect({
  code, name, autoName, faction, color, map = 'valley', difficulty = 'standard', bots = 0, format = 'ffa', team, objectives = false,
  onLobby = zero, onStart = zero, onError = zero, onStatus = zero
}) {
  const joined = code != null
  code = joined ? String(code).trim().toUpperCase() : undefined
  const previous = joined && code && code === resumeCode() && saved()
  const token = previous?.token || (joined ? joinToken(code) : nonce())
  let first
  try {
    first = await post({
      op: previous ? 'lobby' : joined ? 'join' : 'create',
      token, name, autoName, faction, color, map, difficulty, bots, code, format, team, objectives,
      signalAfter:'latest'
    })
  } catch (error) {
    if ([400, 403, 404, 409, 410, 426].includes(error.status)) finishJoin(code, token)
    if ([403, 404, 410].includes(error.status)) forget(token)
    throw error
  }
  code = first.code
  finishJoin(code, token)
  try { roomStorage().setItem(key, JSON.stringify({ code, token })) } catch {}
  const request = (op, details) => post({ op, token, code, ...details })

  let room, game, lastLobby, timer, stopped = false, busy = false, generation = 0
  let since = 0, pending = null, more = false, failures = 0
  let serverTime = -1000, readAt = 0, lead = 3, status = ''
  const outbox = [], events = []
  const playerRef = pid => (room || first).players[pid]?.ref
  const session = { code, pid:first.pid, advance, send, canAutoTrain, signal, onSignal, playerRef, start, kick, changeTeam, changeColor, changeClan, leave, close }
  // Notifications have their own cursor. A retry, rejoin, chat flood or
  // muted taunt must not affect the ordered stream of simulation actions.
  let signalAfter = first.signalCursor || 0, localSeq = 0
  delete first.signalCursor
  const listeners = new Set(), waiting = []
  function notify(listener, event) {
    try { listener(event) }
    catch (error) { console.error('Could not display a room message.', error) }
  }
  function deliver(event) {
    if (listeners.size) for (const listener of listeners) notify(listener, event)
    else {
      // The battlefield module may still be loading after the lobby closes.
      waiting.push(event)
      if (waiting.length > 64) waiting.shift()
    }
  }
  function onSignal(listener) {
    listeners.add(listener)
    for (const event of waiting.splice(0)) notify(listener, event)
    return () => listeners.delete(listener)
  }
  function receive(signals, cursor) {
    if (!Number.isSafeInteger(cursor) || cursor <= signalAfter) return
    for (const event of signals || []) if (event.seq > signalAfter) deliver(event)
    signalAfter = cursor
  }
  async function signal(event) {
    if (stopped) throw new Error('This room is closed.')
    const me = (room || first).players[session.pid]
    if (event.scope === 'self' || (event.scope === 'team' && !me.team)) {
      deliver({ ...event, scope:'self', pid:session.pid, name:me.name, seq:--localSeq })
      return
    }
    const details = { signal:event, nonce:nonce(), team:me.team }
    try {
      await request('signal', details)
    } catch (error) {
      if (stopped || error.status) throw error
      // Same nonce on a lost response. Await the server echo on the regular
      // poll so concurrent submissions are shown once and in the same order.
      await request('signal', details)
    }
    if (!busy && !stopped) schedule(0)
  }
  function message(next) {
    if (!stopped && next !== status) { status = next; onStatus(next) }
  }
  function close() {
    stopped = true
    clearTimeout(timer)
    listeners.clear()
    waiting.length = 0
    forget(token)
  }
  function schedule(ms) {
    clearTimeout(timer)
    if (!stopped && game?.winner == null) timer = setTimeout(poll, ms)
  }
  function update(data) {
    if (game || stopped) return
    room = data
    session.pid = room.pid
    if (room.started) {
      game = createGame(room)
      onStart(game, room.pid)
    } else {
      const serial = JSON.stringify(room)
      if (lastLobby !== serial) {
        lastLobby = serial
        onLobby(room)
      }
    }
  }
  async function lobbyChange(op, data) {
    const version = ++generation
    clearTimeout(timer)
    try {
      const response = await request(op, data)
      if (version === generation) update(response)
    } finally { schedule(0) }
  }
  async function start() { return lobbyChange('start') }
  async function kick(pid) {
    if (!room.players[pid] || room.players[pid].bot || pid === 0) throw new Error('Choose another player.')
    return lobbyChange('kick', { ref: room.players[pid].ref })
  }
  async function changeTeam(ref, team, swap) {
    return lobbyChange('team', {ref, team, swap})
  }
  async function changeColor(color) {
    return lobbyChange('color', {color})
  }
  async function changeClan(faction) {
    return lobbyChange('clan', {faction})
  }
  async function leave() {
    if (stopped) return
    clearTimeout(timer)
    stopped = true
    try {
      if (!game) {
        try { await request('leave') }
        catch (error) { if (error.status !== 409) throw error; await resign() }
      } else if (game.winner === null && !game.players[room.pid].dead) await resign()
      forget(token)
    } catch (error) {
      // Preserve the seat for a reconnect if leaving failed offline.
      if ([403, 404, 410].includes(error.status)) { forget(token); return }
      stopped = false
      schedule(0)
      throw error
    }
  }
  function resign() {
    return request('sync', { since, nonce: nonce(), commands:[{ kind:'surrender' }] })
  }
  function send(cmd) {
    if (stopped || !game || game.winner !== null) return
    if (outbox.length >= 48) { onError('Waiting for the game server.'); return }
    outbox.push(cmd)
    if (!busy && !failures) schedule(0)
  }
  // An empty queue can be stale while orders are in transit, awaiting their
  // turn or still being replayed after reconnecting. Manual input stays live.
  function canAutoTrain() {
    return !stopped && !!game && !failures && !more && !!readAt &&
      performance.now()-readAt < 1400 && serverTime-game.tick*100 < 300 &&
      !pending && !outbox.length && !events.some(event=>event.pid===session.pid)
  }

  async function poll() {
    if (stopped || busy || game?.winner != null) return
    busy = true
    const began = performance.now(), version = generation
    try {
      if (!game) {
        const { signals, signalCursor, ...data } = await request('lobby', {signalAfter})
        if (version !== generation || stopped) return
        update(data)
        receive(signals, signalCursor)
      } else {
        // Only clear the batch after confirmation. Its nonce makes retries
        // idempotent if the first response was lost on the way back.
        if (!pending && outbox.length) {
          pending = { nonce:nonce(), commands:outbox.splice(0, 8) }
        }
        const data = await request('sync', { since, signalAfter, ...pending })
        if (stopped) return
        pending = null
        receive(data.signals, data.signalCursor)
        for (const event of data.events) {
          events.push(event)
          since = event.seq
        }
        more = data.more
        if (!more) {
          readAt = performance.now()
          serverTime = data.ms
          lead = data.lead === 1 ? 1 : 3
        }
      }
      failures = 0
      message(more || (game && serverTime - game.tick * 100 > 2500) ? 'Catching up…' : '')
    } catch (error) {
      if (stopped || version !== generation) return
      if (game && pending && [400, 413].includes(error.status)) {
        pending = null
        onError(error.message)
      } else if ([400, 403, 404, 410, 426].includes(error.status)) {
        close()
        onError(error.message, true)
      } else {
        failures++
        message('Reconnecting…')
      }
    } finally {
      busy = false
      const rate = game ? (lead === 1 ? 48 : 205) : 800
      const delay = Math.max(0, rate - (performance.now() - began))
      schedule(failures ? Math.min(5000, 400 * 2 ** failures) :
        more || outbox.length || (game && !readAt) ? 0 : delay)
    }
  }

  function advance() {
    if (!game || stopped || !readAt || game.winner !== null) return 0
    const now = performance.now()
    if (!more && now - readAt > 1400) message('Reconnecting…')
    // LAN hosts allow a one-tick lead. Internet rooms keep three for jitter.
    // Stretch up to this frontier smoothly, then wait for confirmation.
    const confirmed = Math.floor(serverTime / 100) + lead
    const target = Math.max(0, (serverTime + now - readAt) / 100)
    // Interpolate the last confirmed movement even while a poll is in flight.
    // Only the simulation needs to stop at the confirmation boundary.
    const end = Math.min(confirmed, Math.floor(target))
    while (game.tick < end && game.winner === null) {
      while (events.length && events[0].tick <= game.tick) {
        const event = events.shift()
        for (const cmd of event.commands) {
          const error = command(game, event.pid, cmd)
          if (error && event.pid === room.pid && end - game.tick < 25) onError(error)
        }
      }
      tick(game)
      // Replaying a long match after a refresh should leave the UI usable.
      if (performance.now() - now > 12) break
    }
    if (game.winner !== null) { message(''); close() }
    return Math.max(0, Math.min(1, target - game.tick))
  }

  // Resolve connect() before callbacks, so the UI already owns the session.
  timer = setTimeout(() => { update(first); schedule(game ? 0 : 750) }, 0)
  return session
}
