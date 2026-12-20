import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {setImmediate as settle} from 'node:timers/promises'
import {browserRequest,browserRoute,browserStore,watchRoom} from '../db/browser.ts'
import {localStore} from '../offline/server.mjs'

const url='https://game.test'+browserRoute
const order=()=>({commands:[{kind:'stop',ids:[5]}],nonce:crypto.randomUUID()})
async function setup(t){
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  const storage=localStore(sql),batches=[]
  sql.exec(readFileSync(new URL('../db/browser.sql',import.meta.url),'utf8'))
  const db={prepare:storage.prepare,batch(statements){
    batches.push(statements.length)
    return storage.batch(statements)
  }}
  const seats=['mooks','burd','husky'].map((faction,pid)=>({
    faction,name:'Player '+pid,team:1+pid%2,token:crypto.randomUUID()
  }))
  const post=async body=>{
    const response=await browserRequest(db,new Request(url,{method:'POST',
      headers:{'Content-Type':'application/json'},body:JSON.stringify({protocol:2,...body})}))
    assert.equal(response.status,200)
    return response.json()
  }
  const {code}=await post({...seats[0],op:'create',format:'3v3',map:'campus',difficulty:'standard',bots:0})
  for(const friend of seats.slice(1))await post({...friend,code,op:'join'})
  await post({op:'start',code,token:seats[0].token})
  sql.exec('UPDATE browser_rooms SET started=started-3000')
  const sync=pid=>({code,op:'sync',protocol:2,since:0,signalAfter:0,token:seats[pid].token})
  function connect(pid,isolated=false){
    const socket=new EventTarget(),frames=[]
    socket.send=text=>frames.push(JSON.parse(text))
    socket.close=()=>socket.dispatchEvent(new Event('close'))
    t.after(socket.close)
    // A separate binding object models two isolates sharing just D1.
    watchRoom(socket,browserStore(isolated?{...db}:db),url)
    let id=0
    async function send(watch,extra={}){
      const data=JSON.stringify([++id,watch,{...sync(pid),...extra}])
      socket.dispatchEvent(new MessageEvent('message',{data}))
      await settle()
      return frames.find(f=>f[0]===id)
    }
    return {frames,send,close:socket.close}
  }
  batches.length=0
  return {sql,post,sync,batches,connect}
}

test('idle browser sync uses one statement and a committed timestamp survives retries and legacy replay',async t=>{
  const {sql,post,sync,batches}=await setup(t)
  await post(sync(1))
  assert.deepEqual(batches,[1])
  const sent={...sync(0),...order(),acceptedMs:1}
  const [event]=(await post(sent)).events
  assert.ok(event.acceptedMs>=1800)
  assert.equal(event.tick,Math.floor(event.acceptedMs/100)+1)
  sql.exec('UPDATE browser_rooms SET started=started-5000')
  assert.deepEqual((await post(sent)).events,[event])
  assert.deepEqual((await post(sync(2))).events,[event])
  sql.exec('UPDATE browser_actions SET accepted_ms=NULL')
  const old=(await post(sync(2))).events[0]
  assert.equal('acceptedMs' in old,false)
  assert.equal(old.nonce,event.nonce)
})

test('committed requests wake nearby subscribers early and independent isolates catch up from the same replay',async t=>{
  const {connect}=await setup(t)
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()})
  const local=connect(1),remote=connect(2,true),author=connect(0)
  await local.send(true)
  await remote.send(true)
  const [,status,ack]=await author.send(false,order())
  assert.equal(status,200)
  assert.equal(ack.events.length,1)
  t.mock.timers.tick(15)
  await settle()
  assert.equal(local.frames[1][0],0)
  assert.deepEqual(local.frames[1][2].events,ack.events)
  assert.equal(remote.frames.length,1)
  t.mock.timers.tick(65)
  await settle()
  assert.deepEqual(remote.frames[1][2].events,ack.events)
  local.close()
  const count=local.frames.length
  await author.send(false,order())
  t.mock.timers.tick(100)
  await settle()
  assert.equal(local.frames.length,count)
})

test('a recent empty clock saves an idle read, then a fallback HTTP order forces an authenticated read',async t=>{
  const {connect,post,sync,batches}=await setup(t)
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()})
  const watcher=connect(0)
  const [,,first]=await watcher.send(true)
  t.mock.timers.tick(40)
  await settle()
  // SQLite's own clock is independent of the simulated socket timers.
  let known
  for(let i=0;i<50;i++){
    known=await post(sync(1))
    if(known.ms>first.ms)break
  }
  assert.ok(known.ms>first.ms)
  const before=batches.length
  t.mock.timers.tick(35)
  await settle()
  assert.equal(batches.length,before)
  assert.equal(watcher.frames.at(-1)[2].ms,known.ms)
  assert.deepEqual(watcher.frames.at(-1)[2].events,[])
  const sent=await post({...sync(1),...order()})
  const reads=batches.length
  t.mock.timers.tick(15)
  await settle()
  assert.equal(batches.length,reads+1)
  assert.deepEqual(watcher.frames.at(-1)[2].events,sent.events)
})

test('a fast wake still authenticates every command and applies each seat’s team visibility filter',async t=>{
  const {connect,sync,post}=await setup(t)
  t.mock.timers.enable({apis:['setTimeout','Date'],now:Date.now()})
  const friend=connect(2),opponent=connect(1),author=connect(0)
  await friend.send(true)
  await opponent.send(true)
  await post({...sync(0),op:'signal',team:1,signal:{kind:'chat',scope:'team',text:'West'},nonce:crypto.randomUUID()})
  const body=order()
  const [,status,ack]=await author.send(false,body)
  assert.equal(status,200)
  assert.equal(ack.signals[0].text,'West')
  t.mock.timers.tick(15)
  await settle()
  assert.deepEqual(opponent.frames.at(-1)[2].events,ack.events)
  assert.deepEqual(opponent.frames.at(-1)[2].signals,[])
  assert.deepEqual(friend.frames.at(-1)[2].signals,ack.signals)
  const forged=connect(0)
  for(const [extra,error] of [[{token:crypto.randomUUID()},410],[{protocol:1},426],[{since:-1},400]]){
    const [,status,reply]=await forged.send(true,extra)
    assert.equal(status,error)
    assert.equal(reply.events,undefined)
    assert.equal(reply.signals,undefined)
  }
  t.mock.timers.tick(100)
  await settle()
  assert.equal(forged.frames.length,3)
})
