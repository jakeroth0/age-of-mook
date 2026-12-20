// Exercise the real Windows route and migration. Use a fresh D1 handle on
// every request to catch code that depends on one worker serving a match.
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { desktopRequest, desktopRoute } from '../db/desktop.ts'
import { relay } from '../db/relay.ts'
import { localStore } from '../offline/server.mjs'

const origin = 'https://rooms.mook.invalid'
const endpoint = 'https://game.test' + desktopRoute
const settings = { map:'campus', difficulty:'hard', format:'3v3', bots:0, objectives:true }
const player = i => ({ token:crypto.randomUUID(), name:'Player '+i, faction:i ? 'mooch' : 'davis', team:i%2+1 })
const chat = { kind:'chat', scope:'team', text:'Guard the ridge' }
const taunt = { kind:'taunt', scope:'all', id:112 }
const ping = { kind:'ping', scope:'team', type:'attack', x:12.25, y:28 }
const signal = value => ({ op:'signal', nonce:crypto.randomUUID(), signal:value })
const request = payload => new Request(endpoint, {
  method:'POST', headers:{ Origin:origin, 'Content-Type':'application/json' }, body:JSON.stringify(payload)
})

function setup(t) {
  const db = new DatabaseSync(':memory:')
  t.after(()=>db.close())
  localStore(db) // The older edition already has its own tables.
  db.exec(readFileSync(new URL('../db/desktop.sql',import.meta.url),'utf8'))
  const call = async (data, status=200) => {
    const response = await desktopRequest(localStore(db), request({protocol:1,...data}))
    const result = await response.json()
    assert.equal(response.status, status, JSON.stringify(result))
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin)
    assert.equal(response.headers.get('Cache-Control'), 'no-store')
    return result
  }
  return {db,call}
}

async function lobby(t, n=6) {
  const {db,call} = setup(t)
  const seats = Array.from({length:n}, (_,i)=>player(i))
  const {code} = await call({...settings,...seats[0],op:'create'})
  const act = (i,data,status) => call({code, token:seats[i].token, ...data},status)
  for (let i=1; i<n; i++) await act(i,{op:'join',...seats[i]})
  const poll = (i, signalAfter=0) => act(i,{op:'sync', since:0, signalAfter})
  return {db,code,call,seats,act,poll}
}

test('Windows route permits only the installed app origin and bounds request bodies', async t=>{
  const {db} = setup(t)
  assert.equal(desktopRoute,'/api/desktop/v1/rooms')
  const run = options => desktopRequest(localStore(db), new Request(endpoint,options))
  const headers = {Origin:origin,'Content-Type':'application/json'}
  const preflight = await run({method:'OPTIONS', headers:{
    ...headers, 'Access-Control-Request-Method':'POST','Access-Control-Request-Headers':'Content-Type'
  }})
  assert.equal(preflight.status,204)
  assert.equal(preflight.headers.get('Access-Control-Allow-Origin'),origin)
  assert.equal(preflight.headers.get('Access-Control-Allow-Headers'),'Content-Type')
  assert.match(preflight.headers.get('Access-Control-Allow-Methods'),/POST/)
  assert.equal(preflight.headers.get('Vary'),'Origin')
  assert.equal(preflight.headers.has('Access-Control-Allow-Credentials'),false)
  for (const candidate of ['', 'null',origin+'.example.org','http://rooms.mook.invalid']) {
    for (const method of ['OPTIONS','POST']) {
      const denied = await run({method,headers:candidate ? {Origin:candidate} : {}})
      assert.equal(denied.status,403)
      assert.equal(denied.headers.has('Access-Control-Allow-Origin'),false)
    }
  }
  assert.equal((await run({method:'GET',headers})).status,405)
  for (const extra of [{}, {'Content-Length':'16386'}]) {
    const tooBig = await run({method:'POST',headers:{...headers,...extra},body:'界'.repeat(5462)})
    assert.equal(tooBig.status,413)
    assert.equal(tooBig.headers.get('Access-Control-Allow-Origin'),origin)
  }
  assert.equal((await desktopRequest(undefined,request({protocol:1}))).status,503)
})

test('Windows requires protocol 1 on every operation and never touches browser rooms', async t=>{
  const {call,db} = setup(t)
  const create = {op:'create', ...settings, ...player(0), name:'rooms actions'}
  for (const protocol of [undefined, '1', 2, null]) {
    const error = await call({...create,protocol},426)
    assert.match(error.error,/update age of mook/i)
  }
  const {code,players} = await call(create)
  assert.match(code,/^[A-Z2-9]{6}$/)
  assert.equal(players[0].name,'rooms actions')
  assert.equal(db.prepare('SELECT count(*) AS n FROM rooms').get().n,0)
  const browser = async (data,status) => {
    const response = await relay(localStore(db), request(data))
    assert.equal(response.status,status)
    return response.json()
  }
  await browser({op:'join',code,...player(1)},404)
  const old = await browser(create,200)
  await call({op:'join',code:old.code,...player(1)},404)
  for (const op of ['join','lobby','signal','sync','start','leave']) {
    await call({op,code,token:create.token,protocol:0},426)
  }
  await call({op:'leave',code,token:create.token})
  assert.equal(db.prepare('SELECT code FROM rooms').get().code,old.code)
  assert.equal(db.prepare('SELECT count(*) AS n FROM desktop_rooms').get().n,0)
})

test('six Windows seats share team pings, chat and /112 without exposing them in the replay', async t=>{
  const {db,call,code,act,poll,seats} = await lobby(t)
  await call({op:'join',code,...player(6)},409)
  await act(1,{op:'start'},403)
  const room = await act(0,{op:'start'})
  assert.equal(room.players[0].faction,'davis')
  assert.ok(room.landmarks && room.objectives)
  const sent = signal({...chat, name:'Forged', pid:4, recipients:['everyone']})
  await Promise.all([act(0,sent),act(0,sent),act(3,signal(taunt)),act(2,signal(ping))])
  const command = {kind:'train', id:1, type:'worker'}
  const move = {op:'sync', since:0, signalAfter:0, commands:[command], nonce:crypto.randomUUID(), pid:5, lead:1}
  await act(0,move)
  await act(0,move)
  for (const [i,seat] of seats.entries()) {
    const state = await poll(i)
    assert.equal(state.lead,3)
    assert.equal(state.events.length,1)
    assert.deepEqual(state.events[0].commands,[command])
    assert.equal(state.events[0].pid,0)
    const messages = state.signals.map(({seq,...event})=>event)
    assert.deepEqual(messages.find(m=>m.kind==='taunt'),{...taunt,pid:3,name:'Player 3'})
    if (seat.team===1) {
      assert.equal(messages.length,3)
      assert.deepEqual(messages.find(m=>m.kind==='chat'),{...chat,pid:0,name:'Player 0'})
      assert.deepEqual(messages.find(m=>m.kind==='ping'),{...ping,pid:2,name:'Player 2'})
    } else {
      assert.equal(messages.length,1)
      assert.ok(!JSON.stringify(state).includes(chat.text))
    }
    for (const secret of [sent.nonce,...seats.map(p=>p.token)]) assert.ok(!JSON.stringify(state).includes(secret))
    assert.equal((await poll(i,state.signalCursor)).signals,undefined)
  }
  const resume = await act(2,{op:'lobby',signalAfter:'latest'})
  assert.equal(resume.signals,undefined)
  assert.ok(resume.signalCursor>0)
  const replay = await poll(2,resume.signalCursor)
  assert.equal(replay.signals,undefined)
  assert.equal(replay.events.length,1)
  assert.equal(db.prepare('SELECT count(*) AS n FROM desktop_signals').get().n,3)
  assert.equal(db.prepare('SELECT count(*) AS n FROM actions').get().n,0)
  assert.equal(db.prepare('SELECT body FROM desktop_actions').get().body,JSON.stringify([command]))
  assert.ok(!db.prepare('SELECT lobby FROM desktop_rooms').get().lobby.includes(chat.text))
  await act(0,{...move,commands:[ping]},400)
  await act(0,{...move,commands:Array(9).fill(command)},400)
  await act(0,{...move,token:crypto.randomUUID()},410)
})

test('old lobby messages cannot follow team switches, kicks, reused seats or late arrivals', async t=>{
  const {act,db,seats} = await lobby(t,5)
  const read = i=>act(i,{op:'lobby',signalAfter:0})
  const {players} = await read(0)
  await act(0,signal(chat))
  assert.equal((await read(2)).signals[0].text,chat.text)
  await act(0,{op:'team',ref:players[1].ref,team:1,swap:players[2].ref})
  assert.deepEqual((await read(1)).signals,[])
  assert.deepEqual((await read(2)).signals,[])
  await act(2,{...signal(chat),team:1},409)
  await act(0,signal(taunt))
  await act(0,{op:'kick',ref:players[4].ref})
  await act(4,{op:'lobby',signalAfter:0},403)
  await act(4,signal(chat),403)
  await act(4,{op:'join',...seats[4]})
  assert.deepEqual((await read(4)).signals,[])
  seats.push(player(5))
  await act(5,{op:'join',...seats[5]})
  assert.deepEqual((await read(5)).signals,[])
  await act(0,{op:'leave'})
  assert.equal(db.prepare('SELECT count(*) AS n FROM desktop_signals').get().n,0)
})

test('D1 enforces burst limits across concurrent workers, deduplicates retries and expires messages', async t=>{
  const {act,db,poll} = await lobby(t,2)
  await act(0,signal(ping),400)
  await act(0,{op:'start'})
  for (const bad of [{...chat,scope:'self'},{...taunt,id:0},{...ping,x:80},{...chat,text:'a'.repeat(181)}]) {
    await act(0,signal(bad),400)
  }
  let now = Date.now()
  t.mock.method(Date,'now',()=>now)
  const original = signal(ping)
  await Promise.all([original,signal(chat),signal(taunt),signal(ping),signal(ping)].map(msg=>act(0,msg)))
  await act(0,signal(ping),429)
  await act(0,original)
  assert.equal((await poll(0)).signals.length,5)
  now += 5001
  assert.deepEqual((await poll(0)).signals.map(m=>m.kind).sort(),['chat','taunt'])
  now += 3000
  assert.deepEqual((await poll(0)).signals.map(m=>m.kind),['chat'])
  now += 22000
  assert.equal((await poll(0)).signals,undefined)
  await act(0,signal(taunt))
  assert.equal(db.prepare('SELECT count(*) AS n FROM desktop_signals').get().n,1)
  assert.deepEqual((await poll(1)).signals.map(m=>m.id),[112])
})
