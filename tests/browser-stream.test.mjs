import {test} from 'node:test'
import assert from 'node:assert/strict'
import {openStream} from '../public/game/stream.js'
import {diagnostics} from '../public/game/network.js'

const endpoint='/api/browser/v2/rooms'
const flush=()=>new Promise(resolve=>setImmediate(resolve))
function fixture(t){
  t.mock.timers.enable({apis:['setTimeout']})
  const sockets=[]
  class Socket{
    constructor(){this.readyState=0;this.sent=[];sockets.push(this)}
    open(){this.readyState=1;this.onopen()}
    send(text){this.sent.push(JSON.parse(text))}
    reply(id,data){this.onmessage({data:JSON.stringify([id,200,data])})}
    fail(){this.onerror();this.onclose()}
    close(){this.readyState=3}
  }
  function replace(key,value){
    const old=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,key,old);else delete globalThis[key]})
  }
  replace('location',new URL('https://game.test/play'))
  replace('WebSocket',Socket)
  replace('mookBrowser',true)
  replace('sessionStorage',{getItem(){},setItem(){},removeItem(){}})
  return {sockets,advance:ms=>t.mock.timers.tick(ms)}
}

test('repeated drops back off to 30 seconds, ignore retired sockets, then reset after a stable lease',async t=>{
  const {sockets,advance}=fixture(t)
  const stats=diagnostics(),pushes=[]
  const stream=openStream(endpoint,stats,data=>pushes.push(data),()=>{})
  const subscribe=async socket=>{
    socket.open()
    assert.equal(stream.subscribed(),false)
    const response=stream.send({op:'sync'},true)
    socket.reply(socket.sent[0][0],{events:[]})
    await response
    assert.ok(stream.subscribed())
  }
  for(const delay of [1000,2000,4000,8000,16000,30000,30000]){
    const old=sockets.at(-1),count=sockets.length
    await subscribe(old)
    old.fail()
    assert.equal(stream.send({op:'sync'},false),null)
    assert.equal(stats.info.transport,'HTTP')
    advance(delay-1)
    assert.equal(sockets.length,count)
    advance(1)
    assert.equal(sockets.length,count+1)
    assert.equal(stream.ready(),false)
    old.onopen()
    old.reply(0,{stale:true})
    old.fail()
    assert.deepEqual(pushes,[])
    assert.equal(stats.info.transport,'HTTP')
  }
  assert.equal(stats.info.reconnects,7)
  await subscribe(sockets.at(-1))
  sockets.at(-1).reply(0,{fresh:true})
  assert.deepEqual(pushes,[{fresh:true}])
  advance(10000)
  sockets.at(-1).fail()
  advance(1000)
  assert.equal(sockets.length,9)
  stream.close()
  assert.equal(sockets.at(-1).readyState,3)
  advance(60000)
  assert.equal(sockets.length,9)
})

test('a stalled upgrade or lost response releases all requests and closing cancels retries',async t=>{
  const {sockets,advance}=fixture(t)
  const stream=openStream(endpoint,diagnostics(),()=>{},()=>{})
  advance(5000)
  assert.equal(sockets[0].readyState,3)
  advance(1000)
  sockets[1].open()
  const read=stream.send({op:'sync'},true)
  const write=stream.send({op:'sync',commands:[{kind:'stop'}]},false)
  advance(1500)
  assert.deepEqual(await Promise.all([read,write]),[null,null])
  assert.equal(sockets[1].readyState,3)
  stream.close()
  advance(60000)
  assert.equal(sockets.length,2)
})

test('lost socket acknowledgment retries once over HTTP, then subscribes with the replay cursor on a new socket',async t=>{
  const {sockets,advance}=fixture(t)
  const {connect}=await import('../public/game/online.js?retry-stream')
  const room={started:true,code:'ABC123',pid:0,seed:42,map:'valley',format:'ffa',
    players:[{faction:'davis'},{faction:'husky'}]}
  const empty={after:0,signalBase:0,events:[],lead:1,more:false,ms:120}
  const http=[]
  let game,applied=0,release
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    const packet=JSON.parse(init.body)
    if(packet.op==='create')return Response.json(room)
    if(packet.op==='performance')return Response.json({ok:true})
    http.push(packet)
    if(packet.commands)return Response.json({...empty,events:[{
      seq:12,tick:1,pid:0,commands:packet.commands,nonce:packet.nonce
    }]})
    return new Promise(resolve=>{release=()=>resolve(Response.json({...empty,after:packet.since}))})
  })
  const client=await connect({onStart:g=>{game=g}})
  client.onApplied=()=>applied++
  t.after(()=>client.close())
  advance(0)
  await flush()
  sockets[0].open()
  if(release){
    release()
    await flush()
    http.length=0
  }
  advance(80)
  sockets[0].reply(sockets[0].sent[0][0],empty)
  await flush()
  const scout=game.entities.find(e=>e.p===0&&e.type==='scout')
  const move={kind:'move',ids:[scout.id],x:19,y:16}
  client.send(move)
  await flush()
  const [,watch,upload]=sockets[0].sent.at(-1)
  assert.equal(watch,false)
  sockets[0].fail()
  await flush()
  client.advance()
  assert.equal(applied,1)
  assert.equal(http.length,1)
  assert.equal(http[0].nonce,upload.nonce)
  assert.deepEqual(http[0].commands,[move])
  advance(0)
  await flush()
  assert.equal(http[1].since,12)
  advance(1000)
  sockets[1].open()
  assert.equal(sockets[1].sent.length,0) // The HTTP read is still in flight.
  release()
  await flush()
  advance(80)
  const [id,subscribe,data]=sockets[1].sent[0]
  assert.equal(subscribe,true)
  assert.equal(data.since,12)
  sockets[1].reply(id,{...empty,after:12})
  await flush()
  client.advance()
  assert.equal(applied,1)
  assert.equal(client.network().desyncs,0)
  assert.equal(client.network().transport,'WebSocket')
  client.send(move)
  await flush()
  client.close()
  await flush()
  advance(60000)
  assert.equal(http.length,2) // No abandoned upload retries after shutdown.
  assert.equal(sockets.length,2)
})

test('leaving on HTTP submits surrender and surfaces failure before closing the seat',async t=>{
  const {advance}=fixture(t)
  const {connect}=await import('../public/game/online.js?http-leave')
  const room={started:true,code:'ABC123',pid:0,seed:42,map:'valley',format:'ffa',
    players:[{faction:'davis'},{faction:'husky',bot:true}]}
  let attempts=0
  t.mock.method(globalThis,'fetch',async(path,init)=>{
    const packet=JSON.parse(init.body)
    if(packet.op==='create')return Response.json(room)
    assert.equal(packet.op,'sync')
    if(packet.commands){
      assert.equal(packet.commands[0].kind,'surrender')
      if(++attempts===1)throw Error('Offline')
    }
    return Response.json({after:0,signalBase:0,events:[],lead:1,more:false,ms:120})
  })
  const client=await connect({})
  t.after(()=>client.close())
  advance(0)
  await flush()
  await assert.rejects(client.leave(),/cannot reach/i)
  await client.leave()
  assert.equal(attempts,2)
})
