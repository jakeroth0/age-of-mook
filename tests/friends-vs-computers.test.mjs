// Everyone who joins plays on one team. The host decides how many computers
// they face and how hard those play, before or after friends arrive.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {relay} from '../db/relay.ts'
import {localStore} from '../offline/server.mjs'
import {RULES} from '../public/game/rules.js'
import {connect} from '../public/game/online.js'
import {createGame,command,vision,tick} from '../public/game/sim.js'
import {stateDigest} from '../public/game/network.js'
import {saveReport,readReports,timeline} from '../public/game/results-data.js'

const clans=['mooks','burd','mooch','salmon','husky','josh','davis']
const friend=i=>({name:'Friend '+i,faction:clans[i%7],token:crypto.randomUUID(),coop:true})
const rules={format:'coop',map:'campus',difficulty:'easy',objectives:true}
function rooms(t,transport){
  const db=new DatabaseSync(':memory:'),store=localStore(db)
  t.after(()=>db.close())
  const send=init=>relay(store,new Request('https://game.test/api/rooms',init),transport)
  const api=async(data,status=200)=>{
    const res=await send({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const result=await res.json()
    assert.equal(res.status,status,result.error||data.op)
    return result
  }
  return {api,send}
}
const sides=room=>room.players.map(p=>(p.bot?'c':'f')+p.team).join(' ')
const team=(friends,computers,seed=0)=>Array.from({length:friends+computers},(_,i)=>
  ({name:'P'+i,faction:clans[(i+seed)%7],bot:i>=friends,team:i<friends?1:2}))
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)

test('friends always join one team and the host sets the computers from inside the room',async t=>{
  const {api}=rooms(t),host=friend(0),guest=friend(1)
  await api({...rules,...host,op:'create',bots:0},400)
  await api({...rules,...host,op:'create',bots:2,team:2},400)
  const room=await api({...rules,...host,op:'create',bots:2}),{code}=room
  assert.equal(room.format,'coop')
  assert.equal(sides(room),'f1 c2 c2')
  assert.equal((await api({...guest,op:'join',code})).pid,1)
  const both=await api({...host,op:'lobby',code})
  assert.equal(sides(both),'f1 f1 c2 c2')
  // One friend per clan, and no computer copies a clan while others are free.
  assert.equal(new Set(both.players.map(p=>p.faction)).size,4)
  assert.equal(new Set(both.players.map(p=>p.color)).size,4)
  const set=(who,change,status)=>api({...who,op:'computers',code,...change},status)
  await set(guest,{bots:1},403)
  for(const change of [{},{bots:0},{bots:6},{bots:1.5},{bots:'2'},{difficulty:'brutal'},{difficulty:null}])await set(host,change,400)
  await set(host,{bots:5},409)
  assert.equal(sides(await set(host,{bots:4})),'f1 f1 c2 c2 c2 c2')
  const hard=await set(host,{bots:1,difficulty:'hard'})
  assert.equal(sides(hard),'f1 f1 c2')
  assert.equal(hard.difficulty,'hard')
  await api({...guest,op:'team',code,team:2},400)
  const started=await api({...host,op:'start',code})
  assert.equal(started.bots,1)
  await set(host,{bots:2},409)
  assert.deepEqual((await api({...guest,op:'lobby',code})).players,started.players)
})

test('a full room gives the next friend a computer’s seat and gives it back when they leave',async t=>{
  const {api}=rooms(t),people=Array.from({length:7},(_,i)=>friend(i))
  const {code}=await api({...rules,...people[0],op:'create',bots:4})
  const join=(i,status)=>api({...people[i],op:'join',code},status)
  assert.equal(sides(await join(1)),'f1 f1 c2 c2 c2 c2')
  assert.equal(sides(await join(2)),'f1 f1 f1 c2 c2 c2')
  const arrivals=await Promise.all([join(3),join(4)])
  const full=await api({...people[0],op:'lobby',code})
  assert.equal(sides(full),'f1 f1 f1 f1 f1 c2')
  assert.deepEqual(arrivals.map(r=>r.pid).sort(),[3,4])
  assert.match((await join(5,409)).error,/five seats/i)
  await api({...people[1],op:'leave',code})
  assert.equal(sides(await api({...people[0],op:'kick',code,ref:full.players[2].ref})),'f1 f1 f1 c2 c2 c2')
})

test('an older copy of the game is asked to update and other rooms ignore the new control',async t=>{
  const {api}=rooms(t),host=friend(0)
  const {code}=await api({...rules,...host,op:'create',bots:1})
  const {coop,...older}=friend(1)
  assert.match((await api({...older,op:'join',code},426)).error,/refresh/i)
  assert.equal(sides(await api({...host,op:'lobby',code})),'f1 c2')
  await api({...older,coop:true,op:'join',code})
  const duel=await api({...rules,...friend(2),op:'create',format:'3v3',bots:0})
  const owner=friend(3),open=await api({...rules,...owner,op:'create',format:'ffa',bots:2})
  await api({...owner,op:'computers',code:open.code,bots:3},400)
  // Nothing about existing match types depends on the new flag.
  await api({...older,token:crypto.randomUUID(),op:'join',code:duel.code})
})

test('a room only seats copies of the game that play by the same rules, and says who should update',async t=>{
  const {api}=rooms(t),host={...friend(0),rules:RULES},{code}=await api({...rules,...host,op:'create',bots:1})
  assert.match((await api({...friend(1),op:'join',code},426)).error,/refresh/i)
  assert.match((await api({...friend(1),rules:RULES-1,op:'join',code},426)).error,/refresh/i)
  assert.match((await api({...friend(1),rules:RULES+1,op:'join',code},409)).error,/host has an older copy/i)
  const guest={...friend(1),rules:RULES}
  assert.equal(sides(await api({...guest,op:'join',code})),'f1 f1 c2')
  // A lobby poll never names its rules. Coming back with a newer copy does.
  await api({token:guest.token,op:'lobby',code})
  assert.match((await api({token:guest.token,rules:RULES+1,op:'lobby',code},410)).error,/updated/i)
  // Two copies from before the rules had a number still find each other.
  const old=await api({...rules,...friend(2),op:'create',bots:1})
  assert.equal(sides(await api({...friend(3),op:'join',code:old.code})),'f1 f1 c2')
  assert.match((await api({...friend(4),rules:RULES,op:'join',code:old.code},409)).error,/older copy/i)
})

test('three tabs start the same battle and share one view of the map',{timeout:8000},async t=>{
  const {send}=rooms(t,'lan')
  t.mock.method(globalThis,'fetch',async(url,init)=>send(init))
  const tabs=[]
  let code
  for(let i=0;i<3;i++){
    const lobby=Promise.withResolvers(),match=Promise.withResolvers()
    const session=await connect({...rules,...friend(i),bots:2,code,onLobby:lobby.resolve,onStart:match.resolve})
    t.after(()=>session.close())
    tabs.push({session,match:match.promise,room:await lobby.promise})
    code=session.code
  }
  await assert.rejects(tabs[1].session.changeComputers({bots:1}),/host/i)
  await tabs[0].session.changeComputers({bots:3,difficulty:'standard'})
  await tabs[0].session.start()
  const worlds=await Promise.all(tabs.map(tab=>tab.match))
  for(const g of worlds){
    assert.equal(g.format,'coop')
    assert.equal(g.difficulty,'standard')
    assert.deepEqual(g.players.map(p=>[p.team,p.bot]),[[1,false],[1,false],[1,false],[2,true],[2,true],[2,true]])
    assert.equal(vision(g,2),vision(g,0))
    assert.notEqual(vision(g,3),vision(g,0))
    for(let i=0;i<120;i++)tick(g)
  }
  assert.equal(new Set(worlds.map(stateDigest)).size,1)
})

test('every split has room for its towns on every map',()=>{
  for(const map of ['campus','pond','woods','river','valley','isles'])for(let friends=1;friends<=5;friends++)for(let computers=1;friends+computers<=6;computers++){
    const label=map+' '+friends+'v'+computers
    const g=createGame({...rules,map,landmarks:true,players:team(friends,computers,friends),seed:72})
    assert.equal(g.entities.filter(e=>e.type==='keep').length,friends+computers,label)
    assert.equal(g.entities.filter(e=>e.type==='relic').length,5,label)
    assert.equal(g.sites.length,3,label)
    const taken=new Set()
    for(const e of g.entities){
      if(e.type==='relic'||e.type==='post')continue
      assert.notEqual(g.tiles[cell(e)],'water',label+' '+e.type)
      assert.equal(taken.has(cell(e)),false,label+' overlapping '+e.type)
      taken.add(cell(e))
    }
    // Nobody starts in sight of an enemy town.
    for(const [i,base] of g.starts.entries()){
      const mine=i<friends?0:friends,theirs=i<friends?friends:0
      assert.equal(vision(g,mine)[cell(base)],2,label)
      assert.equal(vision(g,theirs)[cell(base)],0,label)
    }
    for(let i=0;i<40;i++)tick(g)
    assert.ok(g.players.slice(friends).every(p=>p.reserved>0),label+' computers train')
  }
  const invalid=[team(3,0),team(0,3),team(4,3),team(2,2).map(p=>({...p,bot:false})),team(2,2).map(({team,...p})=>p)]
  for(const players of invalid)assert.throws(()=>createGame({...rules,players}),/co-op/)
})

test('early raids reach every friend, even against a single computer',()=>{
  for(const [friends,computers] of [[3,1],[3,2],[4,2]]){
    const g=createGame({...rules,map:'valley',difficulty:'standard',landmarks:true,players:team(friends,computers),seed:1})
    const met=new Set()
    while(g.tick<5400&&met.size<friends){
      tick(g)
      if(g.tick%20)continue
      for(let i=0;i<friends;i++){
        const base=g.starts[i]
        if(g.entities.some(e=>e.p>=friends&&['spear','archer','rider'].includes(e.type)&&(e.x-base.x)**2+(e.y-base.y)**2<14**2))met.add(i)
      }
    }
    assert.equal(met.size,friends,friends+'v'+computers+' met '+[...met])
  }
})

test('the friends win or lose together and the match lands in history',t=>{
  const g=createGame({...rules,players:team(3,2)})
  for(const pid of [3,4])assert.equal(command(g,pid,{kind:'surrender'}),undefined)
  assert.equal(g.players[g.winner].team,1)
  const previous=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  let record
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{setItem:(_,s)=>{record=s},getItem:()=>record}})
  t.after(()=>{
    if(previous)Object.defineProperty(globalThis,'localStorage',previous)
    else delete globalThis.localStorage
  })
  assert.equal(saveReport(g,g.players[1],true,timeline(g)),true)
  const [report]=readReports()
  assert.equal(report.g.format,'coop')
  assert.deepEqual(report.rows.map(r=>report.won(r.player)),[true,true,true,false,false])
})
