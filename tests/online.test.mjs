// Run with node --test tests/online.test.mjs on Node 24.
// Exercise the actual migration, D1 SQL, route logic and browser transport
// against isolated in-memory SQLite databases. No network or accounts needed.
import {RULES} from '../public/game/rules.js'
import { test } from 'node:test'
import assert from 'node:assert/strict'
import { DatabaseSync } from 'node:sqlite'
import { readFileSync } from 'node:fs'
import { relay } from '../db/relay.ts'
import { handler, localStore } from '../offline/server.mjs'
import {fileURLToPath} from 'node:url'
import { Readable } from 'node:stream'

function database() {
  const db = new DatabaseSync(':memory:')
  db.exec(readFileSync(new URL('../drizzle/0000_superb_jack_power.sql', import.meta.url), 'utf8'))
  db.exec("PRAGMA user_version=1")
  const d1=localStore(db)
  const api = async (data, expected = 200) => {
    const response = await relay(d1, new Request('https://test/api/rooms', {
      method:'POST', headers:{'Content-Type':'application/json'}, body:JSON.stringify(data)
    }))
    const payload = await response.json()
    assert.equal(response.status, expected, JSON.stringify(payload))
    return payload
  }
  return { db, d1, api }
}
const factions=['mooks','mooch','burd','husky','salmon','josh']
const player = n => ({token:crypto.randomUUID(),name:'Player '+n, faction:factions[n%factions.length]})
const settings = { map:'river', difficulty:'standard', bots:5 }

for (const map of ['valley', 'river', 'isles', 'campus', 'pond', 'woods']) {
  test('six human seats share the selected map and seed on '+map, async t=>{
    const {db,api}=database()
    t.after(()=>db.close())
    const seats=Array.from({length:6},(_,i)=>player(i))
    const host=await api({op:'create',...settings,...seats[0],map,bots:0})
    assert.equal(host.map,map)
    const code=host.code
    const joined=await Promise.all(seats.slice(1).map(p=>api({op:'join',code,...p})))
    for (const room of joined) assert.equal(room.map,map)
    await api({op:'start',code,...seats[0]})
    const active=await Promise.all(seats.map(p=>api({op:'lobby',code,...p})))
    for (const room of active) {
      assert.equal(room.started,true)
      assert.equal(room.map,map)
      assert.equal(room.seed,host.seed)
      assert.equal(room.players.length,6)
      assert.equal(room.bots,0)
      assert.deepEqual(new Set(room.players.map(p=>p.faction)),new Set(factions))
    }
  })
}

test('each of seven hosts gets five different bot clans across launch and reconnect',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const names={mooks:'Heron',burd:'Burd',mooch:'Mooch',salmon:'Salmon',husky:'Husky',josh:'Josh',davis:'Davis'}
  for(const faction of Object.keys(names)){
    const host={...player(0),faction,autoName:true}
    const room=await api({...host,...settings,map:'campus',op:'create'})
    assert.equal(room.bots,5)
    assert.equal(room.players.length,6)
    assert.equal(room.players[0].name,'Mook '+names[faction])
    assert.equal(new Set(room.players.map(p=>p.faction)).size,6)
    for(const p of room.players.slice(1)){
      assert.equal(p.bot,true)
      assert.ok(Object.hasOwn(names,p.faction))
      assert.equal(p.name,'Bot '+names[p.faction])
    }
    const started=await api({op:'start',code:room.code,...host})
    assert.deepEqual(started.players,room.players)
    assert.deepEqual((await api({op:'lobby',code:room.code,...host})).players,room.players)
  }
})

test('a new room can field a Davis bot, then seat two human captains with distinct colors',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const random=crypto.getRandomValues.bind(crypto)
  t.mock.method(crypto,'getRandomValues',bytes=>bytes instanceof Uint32Array?bytes.fill(6):random(bytes))
  const host=player(0),guest={...player(1),faction:'davis',autoName:true}
  const {code,players}=await api({...host,...settings,op:'create',format:'3v3'})
  assert.equal(players[1].name,'Bot Davis')
  const joined=await api({...guest,code,op:'join',color:'#dc3545'})
  assert.equal(joined.players[1].name,'Mook Davis')
  assert.equal(joined.players.filter(p=>p.faction==='davis').length,1)
  const switched=await api({...host,code,op:'clan',faction:'davis'})
  assert.equal(switched.players[0].faction,'davis')
  assert.equal(switched.players[1].color,'#dc3545')
  assert.equal(new Set(switched.players.map(p=>p.color)).size,6)
  await api({...host,code,op:'color',color:'#dc3545'},409)
  assert.deepEqual((await api({...host,code,op:'start'})).players,switched.players)
})

test('pre-Davis rooms preserve their saved six-clan order',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const host=player(0),guest={...player(1),faction:'davis'}
  const {code}=await api({...host,...settings,op:'create'})
  const old=['mooks','burd','mooch','salmon','husky','josh']
  db.prepare("UPDATE rooms SET lobby=json_set(lobby,'$.pool',json(?)) WHERE code=?").run(JSON.stringify(old),code)
  await api({...guest,op:'join',code},409)
  await api({...host,op:'clan',code,faction:'davis'},400)
  const active=await api({...host,op:'start',code})
  assert.deepEqual(active.players.map(p=>p.faction),old)
  assert.deepEqual((await api({op:'lobby',token:host.token,code})).players,active.players)
})

test('pre-Josh lobbies keep their original bot factions across launch and reconnect',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const host=player(0)
  const {code}=await api({...host,...settings,op:'create'})
  db.prepare("UPDATE rooms SET lobby=json_remove(lobby,'$.pool') WHERE code=?").run(code)
  const guest=player(5)
  const refusal=await api({...guest,op:'join',code},409)
  assert.match(refusal.error,/new room/)
  await api({...guest,faction:'salmon',op:'join',code})
  await api({...guest,op:'leave',code})
  const active=await api({...host,op:'start',code})
  assert.deepEqual(active.players.map(p=>p.faction),['mooks','burd','mooch','salmon','husky','mooks'])
  const resumed=await api({op:'lobby',token:host.token,code})
  assert.deepEqual(resumed.players,active.players)
})

test('unknown maps cannot create a multiplayer room',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  await api({op:'create',...settings,...player(0),map:'unknown'},400)
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM rooms').get().n,0)
})

test('all six seats replay monk training, rally targets, cancellations and queued orders exactly once',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const seats=factions.map((_,i)=>player(i))
  const {code}=await api({op:'create',...settings,...seats[0],bots:0})
  for(const person of seats.slice(1)) await api({op:'join',code,...person})
  await api({op:'start',code,...seats[0]})
  const orders=[
    {kind:'train',id:37,type:'monk'},
    {kind:'cancel',id:37},
    {kind:'rally',id:37,x:20.5,y:57},
    {kind:'rally',id:37,x:7,y:12.5,target:42},
  ]
  const unitOrders=[
    {kind:'target',ids:[96],target:1000001},
    {kind:'move',ids:[34,35],x:15,y:20.5},
    {kind:'attackMove',ids:[34,35],x:24.5,y:7.3},
    {kind:'patrol',ids:[35],x:10.25,y:4.5},
    {kind:'hold',ids:[35]},
    {kind:'build',ids:[34],type:'tower',x:5.5,y:7.5},
  ]
  const building=(type)=>({kind:'build',type,x:14.5,y:42.5,ids:[5]})
  const expansion=[
    [{kind:'train',id:37,type:'age',branch:1},{kind:'train',id:37,type:'age3',branch:0},{kind:'train',id:37,type:'age3',branch:1},
     {kind:'train',id:37,type:'forged'},{kind:'train',id:37,type:'mooksPath2'},
     {kind:'target',ids:[6],target:37,repair:true},{kind:'unload',id:37}],
    [{...building('wall'),x2:15.5,y2:46.5},...['gate','stonegate','palisade','monument','castle','blacksmith','farm'].map(building)],
    [building('mine'),{kind:'train',id:4,type:'guard'},{kind:'train',id:9,type:'crossbow'},{kind:'train',id:7,type:'ram'},
     {kind:'train',id:8,type:'behemoth'},{kind:'spell',slot:2,card:5,x:25.6,y:32},{kind:'cycle',slot:0,card:0}]
  ]
  const batches=[orders,unitOrders,...expansion,...[true,false].map(append=>unitOrders.map(c=>({...c,append})))]
  const sync={op:'sync',code,since:0}
  for (const commands of batches){
    const packet={...sync,token:seats[5].token,nonce:crypto.randomUUID(),commands}
    await api(packet)
    await api(packet)
  }
  for (const person of seats){
    const {events}=await api({...sync,token:person.token})
    assert.deepEqual(events.map(e=>e.commands),batches)
    assert.ok(events.every(e=>e.pid===5))
  }
})

test('eight simultaneous commands for 200-unit armies fit in a single relay request',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const host=player(0)
  const {code}=await api({op:'create',...settings,...host})
  await api({op:'start',code,...host})
  const commands=Array.from({length:8},(_,i)=>({
    kind:'attackMove', x:i+.5, y:32.5, ids:Array.from({length:200},(_,i)=>1000000+i), append:true
  }))
  const packet={op:'sync',code,since:0,token:host.token,nonce:crypto.randomUUID(),commands}
  assert.ok(Buffer.byteLength(JSON.stringify(packet))<16384)
  const response=await api(packet)
  assert.deepEqual(response.events[0].commands,commands)
})

test('invalid IDs, patrol points and queue flags reject the entire network command batch',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const host=player(0)
  const {code}=await api({op:'create',...settings,...host})
  await api({op:'start',code,...host})
  const sync={op:'sync',code,since:0,token:host.token}
  const rally={kind:'rally',id:7,x:4,y:9}
  const hold={kind:'hold',ids:[1]}
  const invalid=[
    {kind:'train',type:'age3',id:9,branch:2},{kind:'train',type:'constructor',id:9},
    {kind:'train',type:'age4',id:9,branch:0},{kind:'train',type:'saws',id:9},
    ...['lumber','university'].map(type=>({kind:'build',type,x:1,y:2,ids:[3]})),
    {kind:'cycle',slot:3,card:0},{kind:'cycle',slot:0,card:-1},{kind:'cycle',slot:0,card:6},
    {kind:'spell',slot:-1,card:0,x:1,y:1},{kind:'spell',slot:0,card:0,x:1},
    {kind:'spell',slot:0,card:.5,x:1,y:1},{kind:'spell',slot:0,card:0,x:1,y:1,append:true},
    {kind:'unload',id:0},{kind:'train',type:'forged',id:2,branch:1},
    {kind:'build',type:'farm',x:15,y:12,ids:[1],x2:19,y2:16},
    {kind:'build',type:'palisade',x:15,y:12,ids:[1],x2:19},
    {kind:'train',id:0,type:'monk'},{kind:'train',id:7,type:'relic'},
    {...rally,id:0},{...rally,x:null},{...rally,y:undefined},
    ...[null,0,-1,1.5,'2'].map(target=>({...rally,target})),
    {kind:'cancel'},{kind:'cancel',id:-5},{kind:'cancel',id:5,append:true},
    {...hold,ids:[]},{...hold,ids:[1,0]},{...hold,ids:Array(201).fill(1)},
    {kind:'patrol',ids:[1],x:5},{kind:'patrol',ids:[1],x:3,y:'9'},
    ...[0,1,'true',null].map(append=>({...hold,append})),
  ]
  for (const bad of invalid){
    await api({...sync,nonce:crypto.randomUUID(),commands:[hold,bad]},400)
  }
  assert.deepEqual((await api(sync)).events,[])
})

test('six concurrent friends displace bots, relay commands and resume without duplicate actions',async () => {
  const {db,api} = database()
  const players = Array.from({length:7}, (_,i)=>player(i))
  const room = await api({op:'create', ...settings,...players[0]})
  const {code} = room
  assert.equal(code.length,6)
  assert.equal(room.players.length,6)
  assert.equal(room.bots,5)
  const joined = await Promise.all(players.slice(1,6).map(person => api({op:'join',code,...person})))
  assert.deepEqual(joined.map(x=>x.pid).sort(),[1,2,3,4,5])
  await api({op:'join',code,...players[6]},409)
  await api({op:'start',code,...players[1]},403)
  const active = await api({op:'start',code,...players[0]})
  assert.equal(active.started,true)
  assert.equal(active.bots,0)
  assert.deepEqual(active.players.map(p=>p.name).sort(),players.slice(0,6).map(p=>p.name))
  for (const p of players) assert.equal(JSON.stringify(active).includes(p.token),false)
  const resumed = await api({op:'join',code,token:players[3].token})
  assert.equal(resumed.pid, joined[2].pid)
  assert.equal(resumed.started,true)
  assert.deepEqual(resumed.players,active.players)
  await api({op:'join',code,...players[6]},409)
  await api({op:'sync',code,...players[6],since:0},410)
  const sync = {op:'sync',code,since:0,token:players[0].token}
  await api({...sync,nonce:crypto.randomUUID(),commands:[{kind:'attack',pid:1}]},400)
  const orders = players.slice(0,6).map((person, i) => ({
    ...sync,token:person.token,nonce:crypto.randomUUID(),pid:99,
    commands:[{kind:'move',x:i,y:40,ids:[1,2,3]}]
  }))
  await Promise.all(orders.map(req=>api(req)))
  const result = await api({...orders[0],lead:1,transport:'lan'})
  assert.equal(result.lead,3)
  assert.equal(result.events.length,6)
  assert.deepEqual(result.events.map(e=>e.pid),[0,...joined.map(j=>j.pid)])
  for (const person of players.slice(0,6)) {
    const {events} = await api({...sync,token:person.token})
    assert.deepEqual(events,result.events)
  }
  assert.deepEqual((await api({...sync,since:result.events.at(-1).seq})).events,[])
  db.prepare('UPDATE rooms SET expires=1').run()
  await api(sync,410)
  await api({op:'create',...settings,...players[6]})
  assert.equal(db.prepare('SELECT COUNT(*) AS n FROM actions').get().n,0)
  db.close()
})
test('lobby departure, kick, host close, then paginated command replay',async () => {
  const {db,api} = database()
  const host=player(0), guest=player(1)
  const room=await api({...host,...settings,op:'create',bots:0})
  const {code}=room
  await api({...host,code,op:'start'},409)
  await api({...guest,code,op:'join'})
  await api({...guest,code,op:'leave'})
  const rejoin=await api({...guest,code,op:'join'})
  await api({...host,code,op:'kick',ref:rejoin.players[1].ref})
  await api({...guest,code,op:'lobby'},403)
  await api({...host,code,op:'leave'})
  await api({...guest,code,op:'join'},404)
  const next=await api({...host,...settings,op:'create',bots:1})
  await api({...host,code:next.code,op:'start'})
  const sync={op:'sync',code:next.code,token:host.token}
  let since=0
  for(let i=0;i<105;i++) {
    const data=await api({...sync,since,nonce:crypto.randomUUID(),commands:[{kind:'power',x:i%80,y:4}]})
    assert.equal(data.events.length,1)
    since=data.events[0].seq
  }
  const first=await api({...sync,since:0})
  assert.ok(first.more)
  assert.equal(first.events.length,100)
  const last=await api({...sync,since:first.events.at(-1).seq})
  assert.equal(last.events.length,5)
  assert.ok(!last.more)
  db.close()
})

test('a reloaded tab can resume an earlier seat until a new one is saved',async t=>{
  const old=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  const store=new Map([['mookwars.room.v1',JSON.stringify({code:'BT4DE2',token:'legacy'})]])
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:k=>store.get(k)??null, removeItem:k=>store.delete(k)
  }})
  t.after(()=>{
    if(old) Object.defineProperty(globalThis,'sessionStorage',old)
    else delete globalThis.sessionStorage
  })
  const {connect,resumeCode}=await import('../public/game/online.js')
  assert.equal(resumeCode(),'BT4DE2')
  store.set('aom.room.v1',JSON.stringify({code:'T5P6PD',token:'current'}))
  assert.equal(resumeCode(),'T5P6PD')
  t.mock.method(globalThis,'fetch',async()=>Response.json({error:'Expired'},{status:410}))
  await assert.rejects(connect({code:'T5P6PD'}),/Expired/)
  assert.equal(resumeCode(),null)
})

test('a lost join response can recover the sixth seat after reload and launch',async t=>{
  const {db,d1,api}=database()
  const host=player(0)
  const {code}=await api({op:'create',...host,...settings,bots:0,rules:RULES})
  for(let i=1;i<5;i++) await api({op:'join',code,...player(i),rules:RULES})
  const old=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  const store=new Map()
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem:k=>store.get(k)??null, setItem:(k,v)=>store.set(k,v), removeItem:k=>store.delete(k)
  }})
  t.after(()=>{
    db.close()
    if(old) Object.defineProperty(globalThis,'sessionStorage',old)
    else delete globalThis.sessionStorage
  })
  let lost=false
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const response=await relay(d1,new Request('https://test'+url,init))
    if(!lost && response.ok){lost=true;throw new Error('Lost response')}
    return response
  })
  const guest={code,...player(5)}
  const tab=await import('../public/game/online.js')
  await assert.rejects(tab.connect(guest),/Cannot reach/)
  const match=await api({op:'start',code,...host})
  assert.equal(match.players.length,6)
  const reload=await import('../public/game/online.js?reloaded')
  const session=await reload.connect(guest)
  t.after(()=>session.close())
  assert.equal(session.pid,5)
  assert.equal(reload.resumeCode(),code)
})

test('six tabs switch to Davis, recover lost responses, reload and finish a campus match',async t=>{
  const { connect, resumeCode }=await import('../public/game/online.js')
  const { createGame, tick, command }=await import('../public/game/sim.js')
  const {db,d1}=database()
  const sessions=[], games=[], errors=[], tokens=[]
  let saved=null, dropped=0, active, code
  const old=Object.getOwnPropertyDescriptor(globalThis,'sessionStorage')
  Object.defineProperty(globalThis,'sessionStorage',{configurable:true,value:{
    getItem(){return saved}, setItem(key,value){saved=value}, removeItem(){saved=null}
  }})
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const req=new Request('https://test'+url,init)
    const result=await relay(d1,req)
    if(!dropped && JSON.parse(init.body).commands?.[0]?.kind==='train') {
      // The database committed this action, but the response was lost.
      dropped++
      throw new Error('Offline')
    }
    return result
  })
  t.after(()=>{
    for (const s of sessions) s.close()
    db.close()
    if(old) Object.defineProperty(globalThis,'sessionStorage',old)
    else delete globalThis.sessionStorage
  })
  function callbacks(i) {
    return {
      onStart(g,pid){assert.equal(pid,i); games[i]=g},
      onLobby(room){if(i===0) active=room},
      onError(message,fatal){errors.push({i,message,fatal})}
    }
  }
  async function until(condition){
    const end=Date.now()+7000
    while(!condition()){
      for(const s of sessions) s.advance()
      if(Date.now()>end) assert.fail('Timeout. Ticks '+games.map(g=>g?.tick)+', errors '+JSON.stringify(errors))
      await new Promise(resolve=>setTimeout(resolve,15))
    }
  }
  for(let i=0;i<6;i++){
    saved=null
    const tab=await connect({...settings,...player(i),map:'campus',code,...callbacks(i)})
    code=tab.code
    assert.equal(resumeCode(),code)
    tokens[i]=saved
    sessions.push(tab)
  }
  await until(()=>active?.bots===0)
  await sessions[2].changeClan('davis')
  await until(()=>active?.players[2].faction==='davis')
  const chosen=factions.with(2,'davis')
  await sessions[0].start()
  await until(()=>games.filter(g=>g?.tick>=1).length===6)
  for(let i=0;i<6;i++){
    assert.equal(games[i].map,'campus')
    assert.deepEqual(games[i].players.map(p=>p.faction),chosen)
    const own=games[i].entities.filter(e=>e.p===i)
    const keep=own.find(e=>e.type==='keep'), scout=own.find(e=>e.type==='scout')
    sessions[i].send({kind:'train',id:keep.id,type:'worker'})
    if (chosen[i]==='josh'||chosen[i]==='davis') sessions[i].send({kind:'power',x:scout.x,y:scout.y})
    sessions[i].send({kind:'move',ids:[scout.id],x:40,y:40})
  }
  sessions[3].send({kind:'train',id:games[3].entities.find(e=>e.p===1&&e.type==='keep').id,type:'worker'})
  // A slow tab may still be joining at tick 14. Wait for all six batches
  // to commit and replay before checking the deliberately invalid command.
  const batches=db.prepare('SELECT COUNT(*) AS n, MAX(tick) AS last FROM actions')
  await until(()=>{
    const {n,last}=batches.get()
    return n>=6 && games.every(g=>g.tick>=14 && g.tick>last)
  })
  assert.equal(dropped,1)
  assert.equal(errors.length,1)
  assert.equal(errors[0].i,3)
  assert.match(errors[0].message,/own building/)
  sessions[2].close()
  games[2]=null
  saved=tokens[2]
  sessions[2]=await connect({code,...callbacks(2)})
  await until(()=>games.every(g=>g?.tick>=19))
  const events=db.prepare('SELECT * FROM actions ORDER BY seq').all()
  assert.equal(events.length,6)
  for(const g of games) {
    const josh=g.players.find(p=>p.faction==='josh')
    assert.ok(g.entities.find(e=>e.p===josh.id&&e.type==='scout').hasteUntil>g.tick)
    const expected=createGame(active)
    while(expected.tick<g.tick) {
      for(const e of events.filter(e=>e.tick===expected.tick)){
        for(const c of JSON.parse(e.body)) command(expected,e.seat,c)
      }
      tick(expected)
    }
    assert.ok(JSON.stringify(g)===JSON.stringify(expected),'Each seat must match a full, ordered replay at its current tick')
  }
  await Promise.all(sessions.slice(1).map(s=>s.leave()))
  await until(()=>games[0].winner!==null)
  assert.equal(games[0].winner,0)
})

test('LAN host initializes its embedded schema and serves static files and rooms without a network socket',async ()=>{
  const db=new DatabaseSync(':memory:')
  const local=localStore(db)
  localStore(db)
  const root=fileURLToPath(new URL('../public',import.meta.url))
  const dispatch=handler(root,local,relay)
  async function route(path,body,origin='http://192.168.1.2:8080') {
    const req=Object.assign(Readable.from(body?[Buffer.from(JSON.stringify(body))]:[]),{
      method:body?'POST':'GET',url:path,headers:{host:'192.168.1.2:8080','content-type':'application/json',origin}
    })
    const res={
      setHeader(){},writeHead(status,headers){this.status=status;this.headers=headers;this.headersSent=true},
      end(value){this.value=value}
    }
    await dispatch(req,res)
    return res
  }
  const js=await route('/game/online.js?v=1')
  assert.equal(js.status,200)
  assert.match(js.headers['Content-Type'],/javascript/)
  assert.equal((await route('/../db/relay.ts')).status,404)
  assert.equal((await route('/%2e%2e%2foffline%2fserver.mjs')).status,404)
  assert.equal((await route('/fonts/Cinzel.woff2')).status,200)
  const host={...player(0),...settings}
  const match=await route('/api/rooms',{op:'create',...host})
  assert.equal(match.status,200)
  const {code}=JSON.parse(match.value)
  assert.equal((await route('/api/rooms',{op:'start',...host,code})).status,200)
  db.prepare('UPDATE rooms SET started=?').run(Date.now()-1250)
  const event=await route('/api/rooms',{op:'sync',...host,code,since:0,lead:3,nonce:crypto.randomUUID(),commands:[{kind:'surrender'}]})
  const batch=JSON.parse(event.value)
  assert.equal(batch.events.length,1)
  assert.equal(batch.lead,1)
  assert.ok(batch.events[0].tick>=13 && batch.events[0].tick<=Math.floor(batch.ms/100)+1)
  assert.equal((await route('/api/rooms',{op:'create',...host},'http://elsewhere.test')).status,403)
  db.close()
})

test('a slow LAN poll lets the last movement finish without simulating unconfirmed orders',async t=>{
  const {connect}=await import('../public/game/online.js')
  let now=100, game
  const next=[]
  t.mock.method(globalThis.performance,'now',()=>now)
  t.mock.method(globalThis,'setTimeout',(fn,ms)=>{if(ms<1000)next.push(fn)})
  t.mock.method(globalThis,'fetch',async (_url,init)=>{
    const {op}=JSON.parse(init.body)
    return Response.json(op==='sync' ? {ms:90,lead:1,events:[],more:false} :
      {...settings,code:'T3ST12',pid:0,started:true,seed:313,players:[player(0),player(1)]})
  })
  const session=await connect({...settings,...player(0),onStart:g=>{game=g}})
  t.after(()=>session.close())
  await next.shift()()
  await next.shift()()
  now+=60
  assert.equal(session.advance(),0.5)
  assert.equal(game.tick,1)
  now+=500
  assert.equal(session.advance(),1)
  assert.equal(game.tick,1)
})

test('only the host sets victory rules, and subsequent seats and reconnects use the same choice',async t=>{
  const {db,api}=database()
  t.after(()=>db.close())
  const host=player(0),guest=player(1)
  await api({op:'create',...settings,...host,objectives:'false'},400)
  const opened=await api({op:'create',...settings,...host,objectives:true})
  assert.equal(opened.objectives,true)
  const code=opened.code
  const join=await api({op:'join',...guest,code,objectives:false})
  assert.equal(join.objectives,true)
  assert.equal((await api({op:'start',...host,code})).objectives,true)
  assert.equal((await api({op:'join',...guest,code})).objectives,true)
})
