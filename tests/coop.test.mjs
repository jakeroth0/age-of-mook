import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {createServer} from 'node:http'
import {once} from 'node:events'
import {fileURLToPath} from 'node:url'
import {handler,localStore} from '../offline/server.mjs'
import {relay} from '../db/relay.ts'
import {connect} from '../public/game/online.js'
import {createGame,command,vision,tick} from '../public/game/sim.js'
import {computerSeats,soloPlayers,sides} from '../public/game/single-player.js'
import {saveReport,readReports,timeline} from '../public/game/results-data.js'

const clans=['husky','mooks','mooch','burd','josh','davis']
const player=i=>({faction:clans[i],name:'Ally '+i,token:crypto.randomUUID()})
const options={format:'4v2',difficulty:'hard',bots:0,map:'campus',objectives:true}
const teams=[1,1,1,1,2,2]
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)

test('four PC sessions join the same side, reject an extra human and launch against the same two bots',{timeout:10000},async t=>{
  const db=new DatabaseSync(':memory:')
  const host=createServer(handler(fileURLToPath(new URL('../public',import.meta.url)),localStore(db),relay))
  const clients=[],games=[]
  t.after(async()=>{
    for(const client of clients)client.close()
    if(host.listening){
      const closed=once(host,'close')
      host.close()
      host.closeAllConnections()
      await closed
    }
    db.close()
  })
  host.listen(0,'127.0.0.1')
  await once(host,'listening')
  const origin='http://127.0.0.1:'+host.address().port
  const send=globalThis.fetch
  t.mock.method(globalThis,'fetch',(path,init)=>send(origin+path,{...init,headers:{...init.headers,origin}}))
  let code
  for(let i=0;i<4;i++){
    const room=Promise.withResolvers(),game=Promise.withResolvers()
    const session=await connect({...options,...player(i),code,onLobby:room.resolve,onStart:game.resolve})
    clients.push(session)
    games.push(game.promise)
    code=session.code
    const lobby=await room.promise
    assert.equal(session.pid,i)
    assert.equal(lobby.bots,5-i)
    assert.deepEqual(lobby.players.map(p=>p.team),teams)
    assert.deepEqual(lobby.players.map(p=>p.bot),teams.map((_,j)=>j>i))
    await assert.rejects(session.changeTeam(lobby.players[i].ref,2),/fixed/i)
  }
  await assert.rejects(connect({...player(4),code}),/four seats/i)
  await clients[0].start()
  const worlds=await Promise.all(games)
  for(const g of worlds){
    assert.equal(g.format,'4v2')
    assert.equal(g.seed,worlds[0].seed)
    assert.deepEqual(g.players,worlds[0].players)
    assert.deepEqual(g.players.map(p=>p.team),teams)
    assert.deepEqual(g.players.map(p=>p.bot),[false,false,false,false,true,true])
    assert.equal(g.landmarks,true)
    assert.equal(g.objectives,true)
    for(let i=0;i<4;i++)assert.equal(vision(g,i),vision(g,0))
    assert.notEqual(vision(g,4),vision(g,0))
  }
  const inboxes=clients.map(()=>[])
  const delivered=clients.map((client,i)=>new Promise(resolve=>client.onSignal(message=>{
    inboxes[i].push(message)
    if(message.scope==='team')resolve()
  })))
  const ping={kind:'ping',type:'defend',x:31.5,y:22}
  await clients[3].signal({...ping,scope:'self'})
  await clients[3].signal({...ping,scope:'team'})
  await Promise.all(delivered)
  for(const [i,messages] of inboxes.entries()){
    assert.deepEqual(messages.map(m=>m.scope),i===3?['self','team']:['team'])
    assert.equal(messages.at(-1).pid,3)
    assert.equal(messages.at(-1).type,'defend')
  }
})

test('relay fixes human seats to Team 1, handles a race for the last slot and fills vacancies after a kick',async t=>{
  const db=new DatabaseSync(':memory:'),store=localStore(db)
  t.after(()=>db.close())
  const api=async data=>relay(store,new Request('http://localhost/api/rooms',{
    method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(data)
  }),'lan')
  const owner=player(0)
  assert.equal((await api({...options,...owner,op:'create',team:2})).status,400)
  const {code}=await (await api({...options,...owner,op:'create',team:1})).json()
  const join=(i,team)=>api({...player(i),op:'join',code,team})
  assert.equal((await join(1,2)).status,400)
  await Promise.all([join(1),join(2)])
  const arrivals=await Promise.all([join(3),join(4)])
  assert.deepEqual(arrivals.map(r=>r.status).sort(),[200,409])
  const full=await arrivals.find(r=>r.ok).json()
  const partial=await (await api({...owner,op:'kick',code,ref:full.players[1].ref})).json()
  assert.deepEqual(partial.players.map(p=>p.bot),[false,false,false,true,true,true])
  const match=await (await api({...owner,op:'start',code})).json()
  assert.deepEqual(match.players,partial.players)
  const resumed=await (await api({...owner,op:'lobby',code})).json()
  assert.deepEqual(resumed.players,match.players)
})

test('solo preview and six maps keep starting villagers and supplies on land, with shared friendly sight only',()=>{
  assert.deepEqual(sides('4v2'),[1])
  const choices=clans.slice(1).map(faction=>({faction,difficulty:'easy'}))
  const rows=computerSeats(choices,'4v2',1,1)
  assert.deepEqual(rows.map(r=>r.team),teams.slice(1))
  const players=soloPlayers({...player(0),team:1},rows)
  for(const map of ['campus','pond','woods','river','valley','isles']){
    const g=createGame({...options,map,players,seed:72})
    assert.deepEqual(g.players.map(p=>p.team),teams)
    assert.equal(g.entities.filter(e=>e.type==='keep').length,6)
    assert.equal(g.entities.filter(e=>e.type==='relic').length,5)
    for(const [i,base] of g.starts.entries()){
      assert.equal(base.y<40,i<4)
      assert.equal(vision(g,0)[cell(base)],i<4?2:0)
      assert.equal(vision(g,5)[cell(base)],i<4?0:2)
    }
    const occupied=new Set()
    for(const e of g.entities){
      if(e.type==='relic'||e.type==='post')continue
      assert.notEqual(g.tiles[cell(e)],'water',map+' '+e.type)
      assert.equal(occupied.has(cell(e)),false,map+' duplicate '+e.type)
      occupied.add(cell(e))
    }
    for(let i=0;i<40;i++)tick(g)
    assert.ok(g.players.slice(4).every(p=>p.reserved>0))
  }
})

test('team results and history correctly recognize four allied winners',t=>{
  const players=clans.map((faction,i)=>({faction,team:teams[i],bot:i>=4,name:'Player '+i}))
  assert.throws(()=>createGame({...options,players:players.slice(0,5)}),/team sizes/)
  assert.throws(()=>createGame({...options,players:players.map(p=>({...p,bot:false}))}),/co-op/)
  const g=createGame({...options,players})
  for(const pid of [4,5])assert.equal(command(g,pid,{kind:'surrender'}),undefined)
  assert.equal(g.winner,0)
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  let record
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(_,s)=>{record=s},getItem:()=>record}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  assert.equal(saveReport(g,g.players[3],true,timeline(g)),true)
  const [report]=readReports()
  assert.equal(report.g.format,'4v2')
  assert.deepEqual(report.rows.map(r=>report.won(r.player)),[true,true,true,true,false,false])
})
