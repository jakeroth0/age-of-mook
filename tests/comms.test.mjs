import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { createServer } from 'node:http'
import { once } from 'node:events'
import { setTimeout as delay } from 'node:timers/promises'
import { handler, localStore } from '../offline/server.mjs'
import { relay } from '../db/relay.ts'
import { connect } from '../public/game/online.js'

const settings = { map:'campus', difficulty:'standard', bots:0, format:'3v3' }
const chat = { kind:'chat', scope:'team', text:'Scout the river' }
const ping = { kind:'ping', scope:'team', type:'defend', x:3.75, y:12 }
const taunt = { kind:'taunt', scope:'all', id:112 }

function database(t) {
  const db = new DatabaseSync(':memory:')
  const store = localStore(db)
  t.after(()=>db.close())
  const post = async (payload,status=200) => {
    const response = await relay(store,new Request('http://localhost/api/rooms',{
      method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(payload)
    }),'lan')
    const result=await response.json()
    assert.equal(response.status,status,JSON.stringify(result))
    return result
  }
  return {db,store,post}
}

async function lobby(t) {
  const {db,post} = database(t)
  const seats = [1,2,1,2,1,2].map((team,i)=>({
    token:crypto.randomUUID(), team, faction:'davis', name:'Seat '+i
  }))
  const {code} = await post({...settings,...seats[0],op:'create'})
  for(const p of seats.slice(1)) await post({op:'join',code,...p})
  const call = (i,op,details={},status=200)=>post({code,op,token:seats[i].token,...details},status)
  const put = (i,signal,nonce=crypto.randomUUID(),status=200)=>call(i,'signal',{nonce,signal},status)
  const poll = (i,signalAfter=0)=>call(i,'sync',{since:0,signalAfter})
  return {db,seats,call,put,poll}
}

test('six seats receive authenticated chat, /112 and team pings separately from replay',async t=>{
  const {db,seats,call,put,poll} = await lobby(t)
  await call(0,'start')
  const nonce=crypto.randomUUID()
  const forged = { ...chat, pid:5, name:'Other', recipients:['everyone'], text:' Scout\rthe\u202eriver ' }
  await Promise.all([put(0,forged,nonce), put(0,forged,nonce), put(1,taunt), put(2,ping)])
  const all = await Promise.all(seats.map((_,i)=>poll(i)))
  for(const [i,report] of all.entries()) {
    assert.deepEqual(report.events,[])
    const messages = report.signals.map(({seq,...rest})=>rest)
    assert.ok(messages.some(m=>m.id===112))
    if(i%2===0) {
      assert.equal(messages.length,3)
      assert.deepEqual(messages.find(m=>m.kind==='chat'),{ ...chat,pid:0,name:'Seat 0' })
      assert.deepEqual(messages.find(m=>m.kind==='ping'),{ ...ping,pid:2,name:'Seat 2' })
    } else {
      assert.deepEqual(messages,[{ ...taunt,pid:1,name:'Seat 1' }])
      assert.ok(!JSON.stringify(report).includes('Scout'))
    }
    for(const secret of [nonce,...seats.map(p=>p.token)]) assert.ok(!JSON.stringify(report).includes(secret))
    assert.equal((await poll(i,report.signalCursor)).signals,undefined)
  }
  const actions=db.prepare('SELECT count(*) AS n FROM actions').get()
  assert.equal(actions.n,0)
  assert.ok(!db.prepare('SELECT lobby FROM rooms').get().lobby.includes(chat.text))
  await call(0,'sync',{since:0,nonce:crypto.randomUUID(),commands:[ping]},400)
  const command={kind:'move',ids:[1],x:3,y:9}
  const update=await call(3,'sync',{since:0,nonce:crypto.randomUUID(),commands:[command],signalAfter:0})
  assert.deepEqual(update.events[0].commands,[command])
  assert.deepEqual(update.signals.map(e=>e.id),[112])
})

test('lobby secrets follow member refs, never new occupants or players switching sides',async t=>{
  const {call,put,seats} = await lobby(t)
  const {players}=await call(0,'lobby')
  const read=i=>call(i,'lobby',{signalAfter:0})
  await put(0,chat)
  assert.equal((await read(2)).signals[0].text,chat.text)
  await call(0,'team',{ref:players[1].ref,team:1,swap:players[2].ref})
  for(const i of [1,2]) assert.deepEqual((await read(i)).signals,[])
  await call(2,'signal',{nonce:crypto.randomUUID(),signal:chat,team:1},409)
  await call(0,'kick',{ref:players[4].ref})
  await call(4,'lobby',{signalAfter:0},403)
  await call(4,'signal',{nonce:crypto.randomUUID(),signal:chat},403)
  await call(4,'join',seats[4])
  assert.deepEqual((await read(4)).signals,[])
  assert.equal((await call(0,'lobby',{signalAfter:'latest'})).signals,undefined)
  await put(1,{...chat,scope:'all',text:'Ready?'})
  assert.deepEqual((await read(4)).signals.map(e=>e.text),['Ready?'])
})

test('invalid scopes, coordinates, taunts, player IDs and floods are rejected',async t=>{
  const {call,put,poll} = await lobby(t)
  const bad = [
    {...chat,text:'\u0000 \t'}, {...chat,text:'x'.repeat(181)}, {...chat,scope:'self'}, {...chat,scope:'forged'},
    {...ping,x:-1}, {...ping,y:80}, {...ping,x:'4'}, {...ping,y:null}, {...ping,type:'exploit'},
    {...ping,scope:'all'}, {...taunt,id:'112'}, {...taunt,id:1.5}, {...taunt,id:99999},
    {kind:'move',scope:'all'}, null
  ]
  await put(0,ping,undefined,400)
  await call(0,'start')
  for (const signal of bad) await put(0,signal,undefined,400)
  await call(0,'signal',{token:crypto.randomUUID(),nonce:crypto.randomUUID(),signal:chat},403)
  await put(0,chat,'bad nonce',400)
  const now=Date.now()
  let time=now
  t.mock.method(Date,'now',()=>time)
  const nonce=crypto.randomUUID()
  await put(0,ping,nonce)
  for(const type of ['gather','attack','attention']) await put(0,{...ping,type})
  await put(0,chat)
  await put(0,chat,undefined,429)
  await put(0,ping,nonce)
  await put(2,taunt)
  assert.equal((await poll(0)).signals.length,6)
  time+=5001
  assert.deepEqual((await poll(0)).signals.map(e=>e.kind),['chat','taunt'])
  await put(0,chat)
  time+=30001
  assert.equal((await poll(0)).signals,undefined)
})

test('browser sessions retry a lost acknowledgment, keep personal pins local and skip old taunts on rejoin',async t=>{
  const {store}=database(t)
  const server=createServer(handler(import.meta.dirname,store,relay))
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const origin='http://127.0.0.1:'+server.address().port
  const request=globalThis.fetch
  let lost=false
  const posts=[]
  const sessions=[], games=[], received=[[],[],[]]
  const storage=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  const tabs=[new Map(),new Map(),new Map()]
  let active=0
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:k=>tabs[active].get(k)??null, setItem:(k,v)=>tabs[active].set(k,v), removeItem:k=>tabs[active].delete(k)
  }})
  t.after(()=>{
    for(const session of sessions) session.close()
    server.close()
    server.closeAllConnections()
    if(storage) Object.defineProperty(globalThis,'sessionStorage',storage)
    else delete globalThis.sessionStorage
  })
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    assert.equal(path,'/api/rooms')
    const response=await request(origin+path,{...options,headers:{...options.headers,origin}})
    const body=JSON.parse(options.body)
    if(body.op==='signal') {
      posts.push(body)
      if(!lost && response.ok) { lost=true; await response.text(); throw new Error('Dropped acknowledgment') }
    }
    return response
  })
  let code
  const join=async i=>{
    active=i
    const session=await connect({code,name:'Friend '+i,faction:'davis',format:'3v3',team:i%2+1,onStart:g=>games[i]=g})
    code=session.code
    session.onSignal(event=>received[i].push(event))
    sessions[i]=session
  }
  async function until(check){
    const deadline=Date.now()+5000
    while(!check()) {
      assert.ok(Date.now()<deadline,'Timed out waiting for room signal')
      await delay(15)
    }
  }
  for(let i=0;i<3;i++) await join(i)
  await sessions[0].signal(chat)
  await until(()=>received[2].length===1)
  assert.equal(posts.length,2)
  assert.equal(posts[0].nonce,posts[1].nonce)
  await sessions[0].start()
  await until(()=>games.filter(Boolean).length===3)
  assert.equal(sessions[1].playerRef(0),sessions[0].playerRef(0))
  assert.notEqual(sessions[0].playerRef(1),sessions[0].playerRef(0))
  await sessions[0].signal({...ping,scope:'self'})
  assert.equal(posts.length,2)
  assert.equal(received[0].at(-1).scope,'self')
  await sessions[0].signal(ping)
  await sessions[0].signal(taunt)
  await until(()=>received.every(messages=>messages.at(-1)?.id===112))
  assert.deepEqual(received.map(messages=>messages.map(e=>e.kind)),[
    ['chat','ping','ping','taunt'],['taunt'],['chat','ping','taunt']
  ])
  const old=sessions[2]
  await join(2)
  old.close()
  await sessions[0].signal({...chat,text:'Fresh orders'})
  await until(()=>received[2].at(-1)?.text==='Fresh orders')
  assert.equal(received[2].length,4)
})

test('free-for-all team pings are local even while connected',async t=>{
  const {store}=database(t)
  let transmitted=false
  t.mock.method(globalThis,'fetch',async(path,options)=>{
    if(JSON.parse(options.body).op==='signal') transmitted=true
    return relay(store,new Request('http://localhost'+path,options),'lan')
  })
  const room=await connect({name:'Solo',faction:'mooks',bots:1})
  t.after(()=>room.close())
  await room.start()
  await room.signal(ping)
  const messages=[]
  const off=room.onSignal(event=>messages.push(event))
  assert.equal(messages.length,1)
  assert.equal(messages[0].scope,'self')
  assert.equal(transmitted,false)
  off()
})
