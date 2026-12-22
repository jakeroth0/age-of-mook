import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {browserRequest,browserRoute,browserStore,watchRoom} from '../db/browser.ts'
import {localStore} from '../offline/server.mjs'
import {createGame,tick} from '../public/game/sim.js'
import {stateDigest,diagnostics} from '../public/game/network.js'
import {createPredictions} from '../public/game/predictions.js'
import {RULES} from '../public/game/rules.js'

const url='https://game.test'+browserRoute
const settings={format:'3v3',map:'campus',difficulty:'standard',bots:0}
function setup(t){
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  const db=localStore(sql)
  for(const schema of ['desktop','browser'])sql.exec(readFileSync(new URL('../db/'+schema+'.sql',import.meta.url),'utf8'))
  const request=body=>browserRequest(db,new Request(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({protocol:2,...body})}))
  const post=async(body,status=200)=>{
    const response=await request(body),reply=await response.json()
    assert.equal(response.status,status,JSON.stringify(reply))
    return reply
  }
  return {sql,db,post}
}
async function room(t){
  const {sql,db,post}=setup(t)
  const seats=['davis','husky','josh','mooch','mooks','burd'].map((faction,i)=>({
    faction,name:'Friend '+i,team:1+(i%2),token:crypto.randomUUID(),rules:RULES
  }))
  const host=await post({op:'create',...settings,...seats[0]})
  const {code}=host
  const submit=(i,input,status)=>post({code,token:seats[i].token,...input},status)
  for(let i=1;i<6;i++)await submit(i,{op:'join',...seats[i]})
  const started=await submit(0,{op:'start'})
  return {sql,db,post,seats,submit,code,started}
}
test('browser protocol is isolated, authenticated, retryable and ordered for six humans',async t=>{
  const {db,sql,submit,started}=await room(t)
  assert.equal(started.players.filter(p=>!p.bot).length,6)
  assert.equal(started.landmarks,true)
  assert.equal(sql.prepare('select count(*) n from rooms').get().n,0)
  assert.equal(sql.prepare('select count(*) n from desktop_rooms').get().n,0)
  await submit(0,{op:'lobby',protocol:1},426)
  await submit(0,{op:'sync',since:0,token:crypto.randomUUID()},410)
  const upgrade=new Request(url,{headers:{Upgrade:'websocket',Origin:'https://elsewhere.test'}})
  assert.equal((await browserRequest(db,upgrade)).status,403)
  const sync={op:'sync',since:0,signalAfter:0}
  const commands=[{kind:'move',ids:[1],x:7,y:9}]
  for(let i=0;i<6;i++){
    const batch={...sync,lead:99,commands,nonce:crypto.randomUUID()}
    await submit(i,batch)
    const ack=await submit(i,batch)
    assert.equal(ack.lead,1)
    assert.equal(ack.events.length,i+1)
    assert.equal(ack.events[i].nonce,batch.nonce)
    assert.equal(ack.events[i].pid,i)
  }
  await submit(0,{op:'signal',team:1,signal:{kind:'chat',scope:'team',text:'North'},nonce:crypto.randomUUID()})
  const ally=await submit(2,sync),enemy=await submit(1,sync)
  assert.equal(ally.signals[0].text,'North')
  assert.deepEqual(enemy.signals,[])
  assert.deepEqual(ally.events,enemy.events)
  // Rooms grant one second for all tabs to load. Early orders wait at tick 0.
  for(const event of ally.events)assert.ok(event.tick<=Math.max(0,Math.floor(ally.ms/100)+1))
})
test('identical completed ticks agree, a divergence can be resolved only by a seat with its own token',async t=>{
  const {sql,started,submit}=await room(t)
  sql.prepare('update browser_rooms set started=started-16000').run()
  const a=createGame(started),b=createGame(started)
  for(let i=0;i<150;i++){tick(a);tick(b)}
  assert.equal(stateDigest(a),stateDigest(b))
  const check={op:'check',tick:150,digest:stateDigest(a)}
  await submit(0,{...check,tick:159},400)
  await submit(0,{...check,token:crypto.randomUUID()},409)
  await submit(0,{...check,tick:300},409)
  assert.deepEqual(await submit(0,check),{tick:150,peers:1,mismatch:false})
  b.players[2].gold++
  assert.equal((await submit(1,{...check,digest:stateDigest(b)})).mismatch,true)
  await submit(1,{...check,token:crypto.randomUUID()},409)
  assert.deepEqual(await submit(1,check),{tick:150,peers:2,mismatch:false})
  assert.equal(sql.prepare('select count(*) n from browser_checks').get().n,2)
  sql.exec('delete from browser_rooms')
  assert.equal(sql.prepare('select count(*) n from browser_checks').get().n,0)
})
test('a WebSocket subscription pushes another player’s order without requiring a second request',async t=>{
  const {db,seats,code,submit}=await room(t)
  const socket=new EventTarget(),messages=[]
  socket.send=text=>messages.push(JSON.parse(text))
  socket.close=()=>socket.dispatchEvent(new Event('close'))
  t.after(()=>socket.close())
  watchRoom(socket,browserStore(db),url)
  const payload={protocol:2,code,token:seats[2].token,op:'sync',since:0,signalAfter:0}
  socket.dispatchEvent(new MessageEvent('message',{data:JSON.stringify([1,true,payload])}))
  const until=async condition=>{
    const end=Date.now()+2000
    while(!condition()){assert.ok(Date.now()<end,'Timed out waiting for a stream frame');await delay(10)}
  }
  await until(()=>messages.length)
  const nonce=crypto.randomUUID()
  await submit(3,{op:'sync',since:0,nonce,commands:[{kind:'stop',ids:[4]}]})
  await until(()=>messages.some(([id,status,data])=>!id&&status===200&&data.events.some(event=>event.nonce===nonce)))
  socket.close()
  assert.equal(messages[0][0],1)
  assert.deepEqual(messages[0][2].events,[])
})
test('the jitter buffer is seat-local, bounded and recovers after a burst',()=>{
  const stable=diagnostics(),unstable=diagnostics()
  stable.ping(25);unstable.ping(30)
  assert.equal(stable.info.buffer,50)
  unstable.ping(920)
  assert.equal(unstable.info.buffer,100)
  assert.equal(stable.info.buffer,50)
  for(let i=0;i<50;i++)unstable.ping(25)
  assert.equal(unstable.info.buffer,50)
})

test('local movement preview respects terrain, ownership, Shift and reconciles without changing the replay',()=>{
  const game=createGame({players:[{faction:'josh'},{faction:'davis'}]})
  let now=1000
  const predictions=createPredictions(game,0,()=>now)
  const mine=game.entities.find(e=>e.type==='scout'&&e.p===0)
  const theirs=game.entities.find(e=>e.type==='scout'&&e.p===1)
  const cmd={kind:'move',ids:[mine.id,theirs.id],x:mine.x+4,y:mine.y}
  const before=stateDigest(game)
  const sample=e=>predictions.frame(entity=>entity)(e)
  predictions.issue({...cmd,append:true})
  now+=30
  assert.equal(sample(mine),mine)
  predictions.issue(cmd)
  now+=30
  assert.ok(sample(mine).x>mine.x&&sample(mine).x<mine.x+.23)
  assert.equal(sample(theirs),theirs)
  assert.equal(stateDigest(game),before)
  predictions.confirm(cmd,'Blocked')
  now+=70
  assert.equal(sample(mine),mine)
  game.blocked[Math.floor(mine.y)*80+Math.floor(mine.x)]=1
  predictions.issue(cmd)
  now+=30
  assert.equal(sample(mine),mine)
  game.blocked[Math.floor(mine.y)*80+Math.floor(mine.x)]=0
  predictions.issue(cmd)
  predictions.confirm(cmd)
  now+=100
  mine.x+=.3
  assert.equal(sample(mine),mine)
})

test('an unsupported Upgrade and a lost acknowledgement preserve one command and a refreshable seat',async t=>{
  const {sql,db,seats,code,started}=await room(t)
  sql.prepare('update browser_rooms set started=started-2000').run()
  const saved=new Map([['aom.browser.room.v2',JSON.stringify({code,token:seats[1].token})]])
  let socketAttempts=0,dropped=false,rejoin,g,applied=0
  function replace(key,value){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  replace('mookBrowser',true)
  replace('location',{href:'https://game.test/play',replace:value=>{rejoin=value}})
  replace('sessionStorage',{getItem:k=>saved.get(k),setItem:(k,v)=>saved.set(k,v),removeItem:k=>saved.delete(k)})
  replace('WebSocket',class {
    constructor(){socketAttempts++;queueMicrotask(()=>this.onerror())}
    close(){}
  })
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    assert.equal(path,browserRoute)
    const result=await browserRequest(db,new Request(url,init))
    if(!dropped&&JSON.parse(init.body).commands){dropped=true;throw new Error('Lost response')}
    return result
  })
  const {connect,resumeCode}=await import('../public/game/online.js?browser-recovery')
  assert.equal(resumeCode(),code)
  const client=await connect({code,onStart:game=>{g=game}})
  t.after(()=>client.close())
  client.onApplied=()=>applied++
  const until=async condition=>{
    const deadline=Date.now()+3500
    while(!condition()){assert.ok(Date.now()<deadline,'Timed out waiting for reconnect');client.advance();await delay(10)}
  }
  await until(()=>g?.tick>=8)
  assert.equal(client.pid,1)
  assert.equal(g.seed,started.seed)
  const scout=g.entities.find(e=>e.type==='scout'&&e.p===1)
  client.send({kind:'move',ids:[scout.id],x:scout.x+2,y:scout.y})
  await until(()=>applied&&client.network().reconnects)
  assert.equal(socketAttempts,1)
  assert.equal(client.network().transport,'HTTP')
  assert.equal(client.network().commandCount,1)
  assert.equal(applied,1)
  assert.equal(sql.prepare('select count(*) n from browser_actions').get().n,1)
  client.rejoin()
  assert.equal(new URL(rejoin).searchParams.get('room'),code)
  assert.ok(!rejoin.includes(seats[1].token))
  assert.equal(resumeCode(),code)
})

test('a missing push cannot advance the clock past an unseen order or a paginated response',async t=>{
  const {started,seats,code}=await room(t)
  let requests=0,release,replay,game
  const response=detail=>Response.json({after:0,signalBase:0,events:[],lead:1,more:false,...detail})
  for(const [key,value] of Object.entries({mookBrowser:true,WebSocket:undefined,sessionStorage:{
    getItem:()=>JSON.stringify({code,token:seats[0].token}),setItem(){},removeItem(){}
  }})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    const packet=JSON.parse(init.body)
    if(packet.op==='lobby')return Response.json(started)
    requests++
    if(requests===1)return response({ms:130})
    // This empty heartbeat assumes prior receipt of sequence 17.
    if(requests===2)return response({ms:2000,after:17})
    if(requests===3)return new Promise(resolve=>{release=()=>{
      assert.equal(packet.since,0)
      resolve(response({ms:2400,more:true,events:[{tick:4,seq:17,pid:1,commands:[{kind:'surrender'}]}]}))
    }})
    if(requests===4)return new Promise(resolve=>{replay=()=>{
      assert.equal(packet.since,17)
      resolve(response({after:17,ms:2500}))
    }})
    return response({after:17,ms:2600})
  })
  const {connect}=await import('../public/game/online.js?gapped-stream')
  const client=await connect({code,onStart:g=>{game=g}})
  t.after(()=>client.close())
  const until=async condition=>{
    const end=Date.now()+3000
    while(!condition()){assert.ok(Date.now()<end);client.advance();await delay(8)}
  }
  await until(()=>release)
  client.advance()
  assert.ok(game.tick<=2)
  release()
  await until(()=>replay)
  client.advance()
  assert.ok(game.tick<=2)
  replay()
  await until(()=>game.tick>=20)
  assert.equal(game.players[1].dead,true)
  assert.equal(client.network().desyncs,0)
})

test('a socket opening during an HTTP sync subscribes without waiting an entire push lease',async t=>{
  const {started,seats,code}=await room(t)
  let socket,opened,subscribed
  const empty={after:0,signalBase:0,events:[],lead:1,more:false,ms:1}
  class Socket{
    constructor(){socket=this;this.readyState=0}
    send(text){
      const [id,watch]=JSON.parse(text)
      if(watch&&!subscribed)subscribed=performance.now()
      queueMicrotask(()=>this.onmessage({data:JSON.stringify([id,200,empty])}))
    }
    close(){this.readyState=3}
  }
  for(const [key,value] of Object.entries({mookBrowser:true,location:new URL(url),WebSocket:Socket,sessionStorage:{
    getItem:()=>JSON.stringify({code,token:seats[0].token}),setItem(){},removeItem(){}
  }})){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    if(JSON.parse(init.body).op==='lobby')return Response.json(started)
    opened=performance.now()
    socket.readyState=1
    socket.onopen()
    await delay(15)
    return Response.json(empty)
  })
  const {connect}=await import('../public/game/online.js?upgrade-race')
  const client=await connect({code})
  t.after(()=>client.close())
  const deadline=performance.now()+2500
  while(!subscribed&&performance.now()<deadline)await delay(10)
  assert.ok(subscribed-opened<500,'an HTTP read was mistaken for a lease')
})
