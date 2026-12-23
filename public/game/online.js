// Rooms are a replay of player inputs, not snapshots streamed from one
// computer. Every seat runs the same simulation, even after a page reload.
import { RULES } from './rules.js'
import { createGame, command, tick } from './sim.js'
import { diagnostics, stateDigest } from './network.js'
import { recordNetwork, shareNetwork } from './network-report.js'
import { openStream } from './stream.js'

// WebView2 maps this origin to the bundled game files. Only that origin
// contacts the desktop service. LAN and browser games stay same-origin.
export const desktopRooms = 'https://rooms.mook.invalid'
export const appOnline = globalThis.location?.origin === desktopRooms
const browser = !appOnline && globalThis.mookBrowser === true
const endpoint = appOnline
  ? 'https://age-of-mook.dampgrass5.chatgpt.site/api/desktop/v1/rooms'
  : browser ? '/api/browser/v2/rooms' : '/api/rooms'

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
    'Open this link in your browser, pick a clan and click Join room. No install needed. '+url.href : url.href
}

// A Windows restart should not cost a player their seat. Keep just the
// confirmed seat between launches, isolated from LAN and browser tokens.
const key = appOnline ? 'aom.desktop.room.v1' : browser ? 'aom.browser.room.v2' : 'aom.room.v1'
const legacyKey = 'mookwars.room.v1'
const roomStorage = suffix => appOnline && !suffix ? localStorage : sessionStorage
function readSession(suffix = '') {
  const store = roomStorage(suffix)
  return store.getItem(key + suffix) ?? (appOnline || browser ? null : store.getItem(legacyKey + suffix))
}
function clearSession(suffix = '') {
  const store = roomStorage(suffix)
  store.removeItem(key + suffix)
  if (!appOnline && !browser) store.removeItem(legacyKey + suffix)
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

async function post(payload, stats, keepalive=false) {
  let response, data
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 6500)
  try {
    const body = JSON.stringify(appOnline || browser ? { ...payload, protocol:browser ? 2 : 1 } : payload)
    stats?.write(body)
    response = await fetch(endpoint, {
      method: 'POST', headers: { 'Content-Type': 'application/json' },
      ...(appOnline ? { credentials:'omit', redirect:'error', referrerPolicy:'no-referrer' } : {}),
      cache: 'no-store', keepalive, body, signal: controller.signal
    })
    data = await response.json()
    stats?.read(data)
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
      coop:true, // This copy knows the friends vs computers layout.
      rules:RULES,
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
  const stats = browser ? diagnostics() : null
  let stream, sending=false, sendTimer, retries=0, checkTimer, lastMismatch=-1
  const sentAt=[]
  async function request(op, details, watch=false){
    const payload={op,token,code,...details}
    if(!stats||op!=='sync')return post(payload,stats)
    const began=performance.now()
    const reply=await stream?.send(payload,watch)
    if(closed)return // Closing releases socket requests without retrying over HTTP.
    if(reply&&reply.status!==200){
      const issue=new Error(reply.data?.error||'Could not submit order.')
      issue.status=reply.status
      throw issue
    }
    const data=reply?reply.data:await post(payload,stats)
    stats.syncReply(began,!reply)
    return data
  }

  let room, game, lastLobby, timer, closed = false, stopped = false, busy = false, generation = 0
  let since = 0, pending = null, more = false, failures = 0, gap = false
  let serverTime = -1000, readAt = 0, lead = 3, status = ''
  const outbox = [], events = []
  const playerRef = pid => (room || first).players[pid]?.ref
  const session = { code, pid:first.pid, advance, send, canAutoTrain, signal, onSignal, playerRef, start, kick, changeTeam, changeComputers, changeColor, changeClan, leave, close }
  if(browser){
    session.network=stats.summary
    session.rejoin=()=>{
      if(stopped||resumeCode()!==code){onError('Open your original tab to rejoin.');return}
      const url=new URL(location.href)
      url.searchParams.set('room',code)
      url.searchParams.set('rejoin','1')
      location.replace(url.href)
    }
  }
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
    if(closed)return
    closed = stopped = true
    stats?.recorder?.finish()
    clearTimeout(timer)
    clearTimeout(sendTimer)
    clearTimeout(checkTimer)
    stream?.close()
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
      if(browser){
        if(room.players.filter(p=>!p.bot).length>1){
          if(shareNetwork()){
            stats.recorder=recordNetwork({room,game,stats,
              upload:(metrics,keepalive)=>post({op:'performance',token,code,stats:metrics},null,keepalive)})
          }else stats.info.reporting='Network sharing off'
          // Allow the other seats time to finish their final writes. The
          // result screen itself opens immediately, even if the relay is down.
          session.networkReports=async()=>{
            if(game.winner==null)return []
            await Promise.all([stats.recorder?.finish(),new Promise(resolve=>setTimeout(resolve,1200))])
            return (await post({op:'reports',token,code})).reports
          }
        }
        stream=openStream(endpoint,stats,accept,()=>{if(!busy)schedule(0)})
      }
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
  async function changeComputers(details) {
    return lobbyChange('computers', details)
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
      close()
    } catch (error) {
      // Preserve the seat for a reconnect if leaving failed offline.
      if ([403, 404, 410].includes(error.status)) { close(); return }
      stopped = false
      if(browser&&(pending||outbox.length))upload()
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
    if(browser){
      sentAt.push(performance.now())
      if(!sending&&!retries)queueMicrotask(upload)
    }else if (!busy && !failures) schedule(0)
  }
  // Keep one ordered, retryable upload lane separate from read-only polls.
  // Both replies include a full suffix after the requested cursor, so a
  // late response can only repeat events, never reorder or skip them.
  async function upload(){
    if(stopped||sending||game?.winner!=null||(!pending&&!outbox.length))return
    if(!pending){
      pending={nonce:nonce(),commands:outbox.splice(0,8)}
      stats.mark(pending.nonce,sentAt.splice(0,pending.commands.length))
    }
    sending=true
    try{
      const data=await request('sync',{since,signalAfter,...pending})
      if(stopped)return
      accept(data)
      pending=null
      if(retries)stats.info.reconnects++
      retries=0
    }catch(error){
      if(stopped)return
      if([400,413].includes(error.status)){
        stats.cancel(pending.nonce);pending=null;retries=0;onError(error.message)
      }else if([403,404,410,426].includes(error.status)){
        close();onError(error.message,true)
      }else retries++
    }finally{
      sending=false
      if(!stopped&&(pending||outbox.length)){
        sendTimer=setTimeout(upload,retries?Math.min(3000,100*2**retries):0)
      }
    }
  }

  function mismatch(tick){
    if(tick<=lastMismatch)return
    lastMismatch=tick
    stats.info.desyncs++
    onError('Game state differs. Open network diagnostics to rejoin.')
  }

  function check(){
    if(!browser||room.players.filter(p=>!p.bot).length<2||game.tick%150||more||serverTime-game.tick*100>2000)return
    const detail={tick:game.tick,digest:stateDigest(game)}
    clearTimeout(checkTimer)
    async function report(retry=false){
      if(stopped)return
      try{
        const result=await request('check',detail)
        if(stopped)return
        stats.info.peers=result.peers
        if(!retry)stats.info.checks++
        if(result.mismatch)mismatch(result.tick)
        else if(!retry&&result.peers<room.players.filter(p=>!p.bot).length)
          checkTimer=setTimeout(()=>report(true),3000)
      }catch{} // Diagnostic loss must never block the authoritative stream.
    }
    void report()
  }

  function accept(data){
    if(stopped)return
    // A pushed suffix is only a confirmation for tabs that already hold
    // its entire prefix. If one frame went missing, replay from *our*
    // cursor and leave both the confirmed horizon and event list intact.
    if(browser&&(data.after>since||data.signalBase>signalAfter)){
      gap=true
      if(!busy)schedule(0)
      return
    }
    gap=false
    receive(data.signals,data.signalCursor)
    const before=since
    for(const event of data.events){
      if(event.seq<=since)continue
      // Only sample fresh peer orders. Both timestamps are from D1, so
      // this excludes transit to the client and differences in PC clocks.
      if(stats?.recorder&&event.pid!==room.pid&&Number.isFinite(event.acceptedMs)&&
         readAt&&!more&&!data.more&&performance.now()-readAt<1400&&event.acceptedMs>=serverTime){
        stats.recorder.forwarded(data.ms-event.acceptedMs)
      }
      if(browser&&event.tick<game.tick)mismatch(game.tick)
      events.push(event)
      since=event.seq
    }
    if(data.more){
      if(since!==before)more=true
    }else if(data.ms>=serverTime){
      more=false
      readAt=performance.now()
      serverTime=data.ms
      lead=data.lead===1?1:3
    }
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
        if (!browser && !pending && outbox.length) {
          pending = { nonce:nonce(), commands:outbox.splice(0, 8) }
        }
        const data = await request('sync', { since, signalAfter, ...(!browser && pending) }, browser)
        if (stopped) return
        if(!browser)pending=null
        accept(data)
      }
      if(failures&&stats)stats.info.reconnects++
      failures = 0
      message(more || (game && serverTime - game.tick * 100 > 2500) ? 'Catching up…' : '')
    } catch (error) {
      if (stopped || version !== generation) return
      if (!browser && game && pending && [400, 413].includes(error.status)) {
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
      // An upgrade can finish during an HTTP read, even one retried after
      // losing the previous socket. Only this socket's lease permits 800 ms.
      const rate = game ? browser ? stream?.subscribed()?800:80 : (lead === 1 ? 48 : 205) : 800
      const delay = Math.max(0, rate - (performance.now() - began))
      schedule(failures ? Math.min(5000, 400 * 2 ** failures) :
        gap || more || (!browser && outbox.length) || (game && !readAt) ? 0 : delay)
    }
  }

  function advance() {
    if (!game || stopped || !readAt || game.winner !== null) return 0
    const now = performance.now()
    if (!more && now - readAt > 1400) message('Reconnecting…')
    stats?.frame(game.tick)
    // The server's one-tick horizon never changes based on any player's
    // latency. Each tab adapts how closely it follows the safe frontier.
    const confirmed = Math.floor(serverTime / 100) + lead
    const target = Math.max(0, (serverTime + now - readAt + (stats?.phase()||0)) / 100)
    // Interpolate the last confirmed movement even while a poll is in flight.
    // Only the simulation needs to stop at the confirmation boundary.
    const end = browser&&more ? game.tick : Math.min(confirmed, Math.floor(target))
    function applyOrders(){
      while (events.length && events[0].tick <= game.tick) {
        const event = events.shift()
        if(stats&&event.pid===room.pid)stats.apply(event.nonce)
        for (const cmd of event.commands) {
          const error = command(game, event.pid, cmd)
          if(browser&&event.pid===room.pid){
            session.onApplied?.(cmd,error)
            session.onPreviewEnd?.(cmd,error)
          }
          if (error && event.pid === room.pid && end - game.tick < 25) onError(error)
        }
      }
    }
    while (game.tick < end && game.winner === null) {
      applyOrders()
      tick(game)
      check()
      // Replaying a long match after a refresh should leave the UI usable.
      if (performance.now() - now > 12) break
    }
    // Give accepted orders an immediate visible state while waiting for
    // the next physics step. Later same-tick events always append in order.
    if(browser&&!more&&game.winner===null)applyOrders()
    if (game.winner !== null) { message(''); close() }
    return Math.max(0, Math.min(1, target - game.tick))
  }

  // Resolve connect() before callbacks, so the UI already owns the session.
  timer = setTimeout(() => { update(first); schedule(game ? 0 : 750) }, 0)
  return session
}
