import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame} from '../public/game/sim.js'
import {clearReports,loadNetworkReport,readReports,saveReport,timeline} from '../public/game/results-data.js'

function storage(t){
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const store={text:null,getItem(){return this.text},setItem(key,text){this.text=text},removeItem(){this.text=null}}
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:store})
  t.after(()=>{if(previous)Object.defineProperty(globalThis,'localStorage',previous);else delete globalThis.localStorage})
  return store
}
function game(seed=42){
  const players=['mooks','davis','husky','josh','burd','mooch'].map((faction,id)=>({name:faction,faction,bot:id===5}))
  return createGame({format:'3v3',players,seed})
}
function finish(g){
  g.winner=0
  return saveReport(g,g.players[0],true,timeline(g))
}
const report={match_id:42,seat:1,finished:1,ping_samples:150,orders:24,peer_batches:32,http_samples:4,
  checks:5,desyncs:0,reconnects:1,socket_drops:1,up_bytes:1500,down_bytes:18000,
  ping_ms:53,ping_p95:96,jitter_p95:19,order_ms:74,order_p95:134,relay_ms:8,relay_p95:22,
  fps:100,fps_low:77,tick_tenths:100,buffer_ms:66}

test('only completed games load network rows, once per match, preserving seat IDs across team sorting',async t=>{
  const store=storage(t),g=game()
  let queries=0
  const partial={...report,seat:4,finished:0,orders:0,order_ms:null,order_p95:null}
  const request=async()=>{
    queries++
    return [{...report,code:'private-room',token:'private-token',extra:1234},
      partial,{...report,seat:5},{...report,seat:8},{...report,seat:2,match_id:99},{...report,orders:99}]
  }
  assert.equal(loadNetworkReport(g,request),undefined)
  assert.equal(queries,0)
  assert.equal(finish(g),true)
  const result=loadNetworkReport(g,request)
  assert.equal(loadNetworkReport(g,request),result)
  assert.deepEqual(await result,[report,partial])
  assert.equal(queries,1)
  assert.doesNotMatch(store.text,/private-room|private-token|"extra"/)
  const [archive]=readReports()
  assert.deepEqual(archive.rows.map(r=>r.player.id),[0,2,4,1,3,5])
  assert.deepEqual(archive.network,[report,partial])
})

test('late replies update their own game only, and cannot restore a cleared match',async t=>{
  const store=storage(t)
  t.mock.method(Date,'now',()=>1000)
  const first=game(),second=game(43)
  const wait=Promise.withResolvers()
  finish(first)
  const task=loadNetworkReport(first,()=>wait.promise)
  finish(second)
  wait.resolve([report])
  await task
  assert.deepEqual(readReports().map(r=>r.network),[[],[report]])
  const another=loadNetworkReport(second,async()=>[{...report,match_id:43}])
  assert.ok(clearReports())
  assert.equal((await another).length,1)
  assert.equal(store.text,null)
})

test('unavailable data or full storage keeps the original report and handles missing samples',async t=>{
  const store=storage(t)
  for(const query of [async()=>[],async()=>{throw Error('No connection')},async()=>null]){
    const g=game()
    finish(g)
    const saved=store.text
    assert.deepEqual(await loadNetworkReport(g,query),[])
    assert.equal(store.text,saved)
  }
  const g=game()
  finish(g)
  const before=store.text
  store.setItem=()=>{throw Error('Out of space')}
  assert.deepEqual(await loadNetworkReport(g,async()=>[report]),[report])
  assert.equal(store.text,before)
  assert.equal(readReports().length,4)
})

test('legacy archives remain viewable and edited network data cannot inject markup into a report',t=>{
  const store=storage(t)
  finish(game())
  const [saved]=JSON.parse(store.text)
  delete saved.match_id
  store.text=JSON.stringify([saved,{...saved,match_id:42,network:[
    {...report,ping_ms:'<img>',fps:-1,up_bytes:1e15,desyncs:0.2,extra:'<b>'},
    {...report,seat:2,finished:2},{...report,seat:'3'},{...report,match_id:'<script>'},null
  ]}])
  const [legacy,edited]=readReports()
  assert.deepEqual(legacy.network,[])
  assert.deepEqual(edited.network,[{...report,ping_ms:null,fps:null,up_bytes:null,desyncs:null}])
})
