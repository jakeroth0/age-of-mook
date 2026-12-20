import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {relay} from '../db/relay.ts'
import {localStore} from '../offline/server.mjs'
import {connect} from '../public/game/online.js'
import {landmarkType} from '../public/game/landmarks.js'

function service(t){
  const db=new DatabaseSync(':memory:'),store=localStore(db)
  t.after(()=>db.close())
  const post=init=>relay(store,new Request('http://127.0.0.1/api/rooms',init),'lan')
  async function api(body,expected=200){
    const response=await post({method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}})
    const result=await response.json()
    assert.equal(response.status,expected,result.error)
    return result
  }
  const host={token:crypto.randomUUID(),name:'Host',faction:'mooks'}
  const guest={token:crypto.randomUUID(),name:'Friend',faction:'burd'}
  return {api,post,db,host,guest}
}

const setup={map:'campus',difficulty:'standard',bots:0}
for(const legacy of [true,false]){
  test((legacy?'existing':'new')+' LAN rules survive joins, edits, launch and reconnect',async t=>{
    const {db,host,guest,api}=service(t)
    const opened=await api({...host,...setup,landmarks:false,op:'create'})
    assert.equal(opened.landmarks,true)
    const {code}=opened
    if(legacy)db.prepare("UPDATE rooms SET lobby=json_remove(lobby,'$.landmarks') WHERE code=?").run(code)
    const edits=[
      {...guest,op:'join'},{...guest,op:'clan',faction:'davis'},
      {...host,op:'start'},{...guest,op:'lobby'},{...host,op:'join'}
    ]
    for(const edit of edits){
      const room=await api({...edit,code,landmarks:legacy})
      assert.equal(room.seed,opened.seed)
      if(legacy)assert.equal(Object.hasOwn(room,'landmarks'),false)
      else assert.equal(room.landmarks,true)
    }
  })
}

test('all four browser landmark builds and cancellation replay exactly once across retries',async t=>{
  const {host,guest,api}=service(t)
  const {code}=await api({...host,...setup,op:'create'})
  await api({...guest,op:'join',code})
  await api({...host,op:'start',code})
  const send={op:'sync',since:0,code,token:guest.token,nonce:crypto.randomUUID()}
  const base={kind:'build',ids:[1,2],x:14.5,y:15.5}
  for(const change of [{type:'landmark3c'},{type:'landmark4a'},{type:'landmark5a'},{type:'landmark2a',ids:[]},
    {type:'landmark2b',x2:20,y2:20},{kind:'cancel',id:0}]){
    await api({...send,commands:[{...base,...change}]},400)
  }
  const commands=[2,3].flatMap(age=>[0,1].map(branch=>({...base,type:landmarkType(age,branch)})))
  commands.push({kind:'cancel',id:472})
  await api({...send,commands})
  await api({...send,commands})
  const replay=await api({op:'sync',since:0,code,token:host.token})
  assert.equal(replay.events.length,1)
  assert.equal(replay.events[0].pid,1)
  assert.deepEqual(replay.events[0].commands,commands)
})

test('the browser uses the persistent landmark setting when creating its simulation',async t=>{
  const {post}=service(t)
  t.mock.method(globalThis,'fetch',(_,init)=>post(init))
  let game
  const session=await connect({...setup,bots:1,name:'Host',faction:'mooch',onStart:g=>{game=g}})
  t.after(()=>session.close())
  await session.start()
  assert.equal(game.landmarks,true)
})
