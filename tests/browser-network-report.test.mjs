import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {DatabaseSync} from 'node:sqlite'
import {localStore} from '../offline/server.mjs'
import {browserRequest,browserRoute} from '../db/browser.ts'
import {recordNetwork,shareNetwork} from '../public/game/network-report.js'
import {diagnostics} from '../public/game/network.js'

function storage(t){
  const items=new Map()
  const store={getItem:key=>items.get(key),setItem:(key,value)=>items.set(key,value)}
  for(const name of ['localStorage','sessionStorage']){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    Object.defineProperty(globalThis,name,{value:store,configurable:true})
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
  }
  return items
}
async function start(t){
  const sql=new DatabaseSync(':memory:')
  t.after(()=>sql.close())
  const db=localStore(sql)
  sql.exec(readFileSync(new URL('../db/browser.sql',import.meta.url),'utf8'))
  const seats=Array.from({length:6},()=>crypto.randomUUID())
  let code
  async function send(pid,op,extras={},status=200){
    const req=new Request('https://game.test'+browserRoute,{method:'POST',
      headers:{'content-type':'application/json'},body:JSON.stringify({protocol:2,token:seats[pid],code,op,...extras})})
    const res=await browserRequest(db,req),reply=await res.json()
    assert.equal(res.status,status,JSON.stringify(reply))
    return reply
  }
  const host=await send(0,'create',{faction:'davis',name:'Captain',map:'campus',difficulty:'standard',bots:0,format:'3v3'})
  code=host.code
  await send(0,'reports',{},403)
  for(const [i,faction] of ['husky','mooch','burd','mooks','josh'].entries())await send(i+1,'join',{faction,name:'Player '+i})
  const room=await send(0,'start')
  return {sql,seats,code,room,send}
}

test('reports are per authenticated human, numeric only, survive replay expiry and prune on future matches',async t=>{
  storage(t)
  const {sql,seats,room,send}=await start(t)
  let stats
  const meter=recordNetwork({room,game:{tick:370,winner:0},stats:diagnostics(),upload:async value=>{stats=value}})
  for(let i=1;i<=20;i++){meter.sync(i*2,i===1);meter.applied(i*3);meter.forwarded(i)}
  await meter.finish()
  assert.equal(stats.ping_ms,20)
  assert.equal(stats.ping_p95,38)
  assert.equal(stats.order_p95,57)
  assert.equal(stats.relay_p95,19)
  assert.equal(stats.http_samples,1)
  await send(0,'reports',{token:crypto.randomUUID()},403)
  await send(0,'performance',{stats,token:crypto.randomUUID()},403)
  for(const change of [{name:'Captain'},{revision:-1},{finished:2},{ping_ms:'hello'},{order_ms:100000},{ping_ms:undefined}]){
    await send(0,'performance',{stats:{...stats,...change}},400)
  }
  for(let i=0;i<6;i++)await send(i,'performance',{stats,pid:5-i,seat:5-i,match_id:0})
  await send(0,'performance',{stats:{...stats,revision:2,ping_ms:12}})
  await send(0,'performance',{stats})
  const rows=(await send(2,'reports')).reports
  assert.deepEqual(rows.map(r=>r.seat),[0,1,2,3,4,5])
  assert.equal(rows[0].ping_ms,12)
  assert.ok(rows.every(r=>r.match_id===room.seed&&r.humans===6&&r.finished===1))
  for(const row of rows){
    assert.ok(Object.values(row).every(v=>v===null||Number.isInteger(v)))
    for(const name of ['code','token','name','lobby','commands','chat','ip'])assert.ok(!(name in row))
  }
  assert.ok(!JSON.stringify(rows).includes(seats[0]))
  sql.exec('UPDATE browser_network SET started=0 WHERE seat=4')
  await send(5,'performance',{stats})
  assert.equal(sql.prepare('select count(*) n from browser_network').get().n,5)
  sql.exec('DELETE FROM browser_rooms')
  await send(0,'reports',{},403)
  assert.equal(sql.prepare('select count(*) n from browser_network').get().n,5)
})

test('reload retains histograms, retries cumulatively, sends a final keepalive and stops its timers',async t=>{
  const items=storage(t)
  t.mock.timers.enable({apis:['setTimeout','setInterval']})
  const room={seed:10,pid:0},game={tick:100,winner:null},sent=[]
  function open(){
    const stats=diagnostics()
    stats.info.checks=1
    const meter=recordNetwork({room,game,stats,upload:async(data,keepalive)=>{
      sent.push({data,keepalive})
      if(sent.length===1)throw Error('offline')
    }})
    return meter
  }
  const first=open()
  first.sync(23,false)
  first.applied(120)
  t.mock.timers.tick(4000)
  await Promise.resolve()
  first.sync(81,true)
  t.mock.timers.tick(11000)
  await first.finish()
  assert.equal(sent[1].data.ping_samples,2)
  assert.equal(sent.at(-1).data.finished,0)
  const second=open()
  game.winner=0
  second.applied(35)
  second.sync(19,false)
  await second.finish()
  const {data,keepalive}=sent.at(-1)
  assert.equal(data.ping_samples,3)
  assert.equal(data.ping_ms,23)
  assert.equal(data.order_ms,35)
  assert.equal(data.order_p95,120)
  assert.equal(data.refreshes,1)
  assert.equal(data.checks,2)
  assert.equal(data.finished,1)
  assert.ok(keepalive)
  const n=sent.length
  t.mock.timers.tick(60000)
  assert.equal(sent.length,n)
  assert.equal(items.size,1)
})

test('sharing preference defaults on, can be disabled for the next match and persists',async t=>{
  storage(t)
  assert.equal(shareNetwork(),true)
  shareNetwork(false)
  const reloaded=await import('../public/game/network-report.js?reload')
  assert.equal(reloaded.shareNetwork(),false)
  shareNetwork(true)
})

test('map loading never enters the adaptive buffer or gameplay percentiles',async t=>{
  storage(t)
  const stats=diagnostics()
  let report
  const recorder=stats.recorder=recordNetwork({room:{seed:12,pid:1},game:{tick:2,winner:null},
    stats,upload:async data=>{report=data}})
  const began=performance.now()-7200
  stats.syncReply(began,true)
  stats.frame(0)
  stats.syncReply(began,false)
  assert.equal(stats.info.rtt,null)
  assert.equal(stats.info.buffer,50)
  stats.syncReply(performance.now(),false)
  assert.notEqual(stats.info.rtt,null)
  await recorder.finish()
  assert.equal(report.ping_samples,1)
  assert.equal(report.http_samples,0)
  assert.equal(report.jitter_p95,null)
})

test('a single stall only affects adjacent jitter samples',async t=>{
  storage(t)
  let report
  const stats=diagnostics()
  const recorder=recordNetwork({room:{seed:13,pid:0},game:{tick:200,winner:0},
    stats,upload:async data=>{report=data}})
  for(let i=0;i<64;i++){
    const ms=i===12?1500:40+i%2
    stats.ping(ms)
    recorder.sync(ms,false)
  }
  await recorder.finish()
  assert.equal(report.ping_p95,41)
  assert.equal(report.jitter_p95,1)
})
