// Run with node --test tests/team-lobby.test.mjs on Node 24.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {relay} from '../db/relay.ts'
import {localStore} from '../offline/server.mjs'
import {connect} from '../public/game/online.js'

const options={map:'campus',difficulty:'easy',bots:0}
const human=i=>({name:'Friend '+i,faction:['mooks','burd','josh','husky','mooch','salmon'][i%6],token:crypto.randomUUID()})
function roomService(t) {
  const db=new DatabaseSync(':memory:'),d1=localStore(db)
  t.after(()=>db.close())
  const send=init=>relay(d1,new Request('https://game.test/api/rooms',init))
  const api=async(data,status=200)=>{
    const res=await send({method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(data)})
    const result=await res.json()
    assert.equal(res.status,status,result.error||data.op)
    return result
  }
  return {api,send,db}
}
function balanced(room,format) {
  assert.equal(room.format,format)
  const totals=format.split('v').map(Number)
  assert.equal(room.players.length,totals.reduce((a,b)=>a+b))
  assert.equal(room.bots,room.players.filter(p=>p.bot).length)
  for(const [i,n] of totals.entries())assert.equal(room.players.filter(p=>p.team===i+1).length,n)
  assert.ok(room.players.every(p=>!('token' in p)))
}
for(const format of ['2v2','3v3','2v2v2']){
  test(format+' keeps balanced sides across concurrent joins, launch and reconnect',async t=>{
    const {api}=roomService(t)
    const people=Array.from({length:format==='2v2'?4:6},(_,i)=>human(i))
    const host=people[0]
    const room=await api({...options,...host,op:'create',format,team:2})
    const code=room.code
    balanced(room,format)
    assert.equal(room.players[0].team,2)
    const joins=await Promise.all(people.slice(1).map(player=>api({...player,op:'join',code})))
    for(const response of joins)balanced(response,format)
    await api({...human(7),op:'join',code},409)
    const active=await api({...host,op:'start',code})
    balanced(active,format)
    assert.equal(active.bots,0)
    await api({...host,op:'team',team:1,code},409)
    for(const person of people){
      const resumed=await api({...person,code,op:'lobby'})
      assert.equal(resumed.started,true)
      assert.deepEqual(resumed.players,active.players)
      assert.equal(resumed.players[resumed.pid].name,person.name)
    }
    const buildings=['market','monastery','mill','farm','mine','school','range','stable']
    const batches=[
      buildings.map(type=>({kind:'build',type,ids:[42],x:10,y:12})),
      ['age3','trader','tools'].map(type=>({kind:'train',id:4,type}))
    ]
    for(const commands of batches)await api({...host,op:'sync',code,since:0,nonce:crypto.randomUUID(),commands})
    await api({...host,op:'sync',code,since:0,nonce:crypto.randomUUID(),
      commands:[{kind:'build',type:'lumber',x:12,y:10,ids:[42]}]},400)
    const replay=await api({...people[1],op:'sync',code,since:0})
    assert.deepEqual(replay.events.map(e=>e.commands),batches)
  })
}
test('players can choose their own team and only hosts can swap players in a full room',async t=>{
  const {api}=roomService(t)
  const [host,guest,a,b]=[0,1,2,3].map(human)
  const {code}=await api({...options,...host,op:'create',format:'2v2'})
  const initial=await api({...guest,code,op:'join'})
  const [h,g]=initial.players
  assert.equal(h.team,1)
  assert.equal(g.team,2)
  await api({...guest,code,op:'team',team:2,ref:h.ref},403)
  await api({...guest,code,op:'team',team:1,ref:g.ref,swap:h.ref},403)
  const moved=await api({...guest,code,op:'team',team:1,ref:g.ref})
  assert.deepEqual(moved.players.map(p=>p.team),[1,1,2,2])
  await api({...a,code,op:'join',team:1},409)
  await api({...a,code,op:'join',team:2})
  const full=await api({...b,code,op:'join'})
  await api({...b,code,op:'team',team:1},409)
  const swap={...host,code,op:'team',ref:g.ref,team:2,swap:full.players[2].ref}
  const updated=await api(swap)
  assert.deepEqual(updated.players.map(p=>p.team),[1,2,1,2])
  assert.deepEqual(updated.players.map(p=>p.ref),full.players.map(p=>p.ref))
  assert.deepEqual((await api(swap)).players,updated.players)
  await api({...host,code,op:'kick',ref:g.ref})
  await api({...host,code,op:'team',team:1,ref:g.ref},409)
  const partial=await api({...host,op:'start',code})
  balanced(partial,'2v2')
  assert.equal(partial.bots,1)
  assert.equal(partial.players[3].team,2)
})
test('two friends cannot claim the same last spot on a side',async t=>{
  const {api}=roomService(t)
  const [host,a,b]=[0,1,2].map(human)
  const {code}=await api({...options,...host,op:'create',format:'2v2'})
  // Both requests read the same lobby revision. The second revalidates after the first commit.
  await Promise.all([api({...a,op:'join',code,team:1}),api({...b,op:'join',code,team:1},409)])
  const room=await api({...b,op:'join',code,team:2})
  balanced(room,'2v2')
  assert.deepEqual(room.players.map(p=>p.team),[1,1,2,2])
})

test('malformed or mismatched team requests cannot alter seat counts, including legacy FFA',async t=>{
  const {api,db}=roomService(t)
  const host=human(0)
  for(const format of ['3v2','__proto__','constructor',null,1]){
    await api({...options,...host,op:'create',format},400)
  }
  for(const team of [0,3,-1,1.5,'1',null]){
    await api({...options,...host,op:'create',format:'3v3',team},400)
  }
  const ffa=await api({...options,...host,op:'create'})
  assert.equal(ffa.format,'ffa')
  assert.equal(ffa.players.length,1)
  db.prepare("UPDATE rooms SET lobby=json_remove(lobby,'$.format')").run()
  await api({...host,code:ffa.code,op:'team',team:1},400)
  await api({...human(1),code:ffa.code,op:'join',team:2},400)
  await api({...host,code:ffa.code,op:'start'},409)
  const solo=await api({...options,...host,op:'create',format:'3v3'})
  const started=await api({...host,op:'start',code:solo.code})
  assert.equal(started.bots,5)
  balanced(started,'3v3')
})
test('browser host and guests launch with the same assignments after changing sides',{timeout:6000},async t=>{
  const {send}=roomService(t)
  t.mock.method(globalThis,'fetch',async(url,init)=>send(init))
  const tabs=[]
  async function tab(options) {
    const lobby=Promise.withResolvers(),match=Promise.withResolvers()
    const session=await connect({...options,onLobby:lobby.resolve,onStart:match.resolve})
    t.after(()=>session.close())
    tabs.push(match.promise)
    return {session,room:await lobby.promise}
  }
  const host=await tab({...options,...human(0),format:'2v2v2',team:3})
  const code=host.session.code
  const guest=await tab({...human(1),code})
  assert.equal(host.room.players[0].team,3)
  await guest.session.changeTeam(guest.room.players[1].ref,3)
  const other=await tab({...human(2),code})
  balanced(other.room,'2v2v2')
  assert.deepEqual(other.room.players.slice(0,3).map(p=>p.team),[3,3,1])
  await host.session.start()
  for(const game of await Promise.all(tabs)){
    assert.deepEqual(game.players.map(p=>p.team),other.room.players.map(p=>p.team))
  }
})

test('color reservations follow their owner and reset only when the clan changes',async t=>{
  const {api}=roomService(t)
  const host=human(0),guest=human(1)
  const hostConfig={...options,...host,autoName:true,op:'create',format:'3v3'}
  const navy='#183b78',pink='#f472b6',lime='#a3e635'
  for(const color of ['#fff','#123456','__proto__',false,null,[navy],{color:pink}]){
    await api({...hostConfig,color},400)
  }
  const {code}=await api({...hostConfig,color:navy})
  await api({...guest,op:'join',code,color:navy},409)
  const joined=await api({...guest,op:'join',code})
  const [h,g]=joined.players
  assert.equal(h.color,navy)
  assert.equal(g.color,lime)
  assert.equal(new Set(joined.players.map(p=>p.color)).size,6)
  await api({...guest,op:'color',code,color:navy},409)
  await api({...guest,op:'color',code,color:lime,ref:h.ref},403)
  await api({...guest,op:'clan',code,faction:'josh',ref:h.ref},403)
  await api({...guest,op:'clan',code,faction:'__proto__'},400)
  await api({...guest,op:'color',code,color:'pink'},400)
  await api({...guest,op:'color',code},400)
  const moved=await api({...host,op:'team',code,team:2})
  assert.equal(moved.players[0].color,navy)
  const changed=await api({...host,op:'clan',code,faction:'husky'})
  assert.equal(changed.players[0].name,'Mook Husky')
  assert.equal(changed.players[1].name,guest.name)
  assert.equal(changed.players[0].color,pink)
  assert.equal(changed.players[0].manualColor,false)
  assert.equal(changed.players[1].color,navy)
  const claimed=await api({...guest,op:'color',code,color:pink})
  assert.equal(claimed.players[1].color,pink)
  assert.equal(claimed.players[1].manualColor,true)
  const reset=await api({...guest,op:'color',code,color:'auto'})
  assert.deepEqual(reset.players,changed.players)
  const start=await api({...host,op:'start',code})
  await api({...guest,op:'color',code,color:lime},409)
  await api({...guest,op:'clan',code,faction:'josh'},409)
  assert.deepEqual((await api({...guest,op:'lobby',code})).players,start.players)
})

test('simultaneous manual claims cannot reserve a color twice',async t=>{
  const {api}=roomService(t)
  const [host,a,b]=[0,1,2].map(human)
  const {code}=await api({...options,...host,op:'create'})
  for(const p of [a,b])await api({...p,op:'join',code})
  const request={op:'color',code,color:'#f472b6'}
  await Promise.all([api({...a,...request}),api({...b,...request},409)])
  const {players}=await api({...host,op:'lobby',code})
  assert.deepEqual(players.map(p=>p.manualColor),[false,true,false])
  assert.equal(new Set(players.map(p=>p.color)).size,3)
})
