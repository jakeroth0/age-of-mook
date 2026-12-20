// Windows room client integration tests
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {DatabaseSync} from 'node:sqlite'
import {readFileSync} from 'node:fs'
import {setTimeout as delay} from 'node:timers/promises'
import {desktopRequest} from '../db/desktop.ts'
import {localStore} from '../offline/server.mjs'

const menu='https://rooms.mook.invalid/index.html'
const endpoint='https://age-of-mook.dampgrass5.chatgpt.site/api/desktop/v1/rooms'
function browser(t,url){
  const globals=['location','localStorage','sessionStorage']
  const old=globals.map(k=>Object.getOwnPropertyDescriptor(globalThis,k))
  function storage(){
    return {
      data:new Map(),
      getItem(k){return this.data.get(k)??null},
      setItem(k,v){this.data.set(k,v)},
      removeItem(k){this.data.delete(k)}
    }
  }
  const values=[new URL(url),storage(),storage()]
  globals.forEach((k,i)=>Object.defineProperty(globalThis,k,{configurable:true,value:values[i]}))
  t.after(()=>globals.forEach((k,i)=>{
    if(old[i])Object.defineProperty(globalThis,k,old[i])
    else delete globalThis[k]
  }))
}

test('a Windows host and guest use the desktop relay for codes, chat, team pings, orders and a restart',async t=>{
  browser(t,menu+'?host#clan=davis')
  const db=new DatabaseSync(':memory:')
  const store=localStore(db)
  db.exec(readFileSync(new URL('../db/desktop.sql',import.meta.url),'utf8'))
  const requests=[], leads=[], games=[], errors=[], messages=[]
  const sessions=[]
  t.after(()=>{
    for(const session of sessions) session.close()
    db.close()
  })
  // Route the complete request through the desktop relay with an isolated
  // database. This test must never contact a live game service.
  t.mock.method(globalThis,'fetch',async (url,init)=>{
    const body=JSON.parse(init.body)
    requests.push({url,init,body})
    const response=await desktopRequest(store,new Request(url,{...init,headers:{...init.headers,Origin:location.origin}}))
    if(body.op==='sync')leads.push((await response.clone().json()).lead)
    return response
  })
  async function until(condition){
    const deadline=Date.now()+7000
    while(!condition()){
      sessions.forEach(s=>s.advance())
      assert.deepEqual(errors,[])
      if(Date.now()>deadline)assert.fail('Timed out waiting for the desktop room')
      await delay(15)
    }
  }
  const callbacks=i=>({onStart:g=>{games[i]=g},onError:e=>errors.push(e)})
  const app=await import('../public/game/online.js?windows-host')
  const host=await app.connect({name:'Host',faction:'davis',format:'4v2',...callbacks(0)})
  sessions.push(host)
  const code=host.code
  assert.match(code,/^[A-Z0-9]{6}$/)
  assert.equal(app.inviteText(code,false),code)
  const invite=app.inviteText(code,true)
  assert.ok(invite.includes(code))
  assert.match(invite,/Join by code/)
  assert.doesNotMatch(invite,/https?:|Chrome|VPN|\.invalid/i)

  // The guest has a different Windows profile. Only the six-character
  // code travels between the two players.
  localStorage.data=new Map()
  sessionStorage.data=new Map()
  const guest=await app.connect({code:code.toLowerCase(),name:'Guest',faction:'mooch',...callbacks(1)})
  sessions.push(guest)
  assert.equal(guest.pid,1)
  guest.onSignal(event=>messages.push(event))
  await host.signal({kind:'chat',scope:'all',text:'Ready?'})
  await until(()=>messages.length===1)
  await host.start()
  await until(()=>games.filter(Boolean).length===2)
  await host.signal({kind:'ping',scope:'team',type:'attack',x:12,y:9})
  await host.signal({kind:'taunt',scope:'all',id:112})
  await until(()=>messages.length===3)
  assert.deepEqual(messages.map(m=>m.kind),['chat','ping','taunt'])
  assert.equal(messages[2].id,112)
  const scout=games[0].entities.find(e=>e.p===0&&e.type==='scout')
  host.send({kind:'move',ids:[scout.id],x:40,y:40})
  const commands=db.prepare('SELECT tick FROM desktop_actions')
  await until(()=>commands.get()&&games.every(g=>g.tick>commands.get().tick))
  assert.ok(leads.length&&leads.every(value=>value===3))

  // Simulate an abrupt restart: the active window disappears, the installed
  // app keeps its local data, and a new session starts with empty tab storage.
  const saved=new Map(localStorage.data)
  guest.close()
  localStorage.data=saved
  sessionStorage.data.clear()
  const reopened=await import('../public/game/online.js?windows-reopen')
  assert.equal(reopened.resumeCode(),code)
  games[1]=null
  const rejoin=await reopened.connect({code,...callbacks(1)})
  sessions[1]=rejoin
  assert.equal(rejoin.pid,1)
  rejoin.onSignal(event=>messages.push(event))
  await until(()=>games[1]?.tick>commands.get().tick)
  await host.signal({kind:'chat',scope:'team',text:'Welcome back'})
  await until(()=>messages.some(m=>m.text==='Welcome back'))
  assert.equal(messages.length,4,'Old pings and taunts stay silent on rejoin')
  await rejoin.leave()
  assert.equal(reopened.resumeCode(),null)
  assert.equal(requests.filter(r=>r.body.op==='join').length,1)
  for(const {url,init,body} of requests){
    assert.equal(url,endpoint)
    assert.equal(init.method,'POST')
    assert.equal(init.credentials,'omit')
    assert.equal(init.redirect,'error')
    assert.equal(init.referrerPolicy,'no-referrer')
    assert.equal(body.protocol,1)
  }
})

test('desktop errors are actionable and a LAN invite still uses the local host',async t=>{
  browser(t,menu+'?room=ABCDEF')
  const app=await import('../public/game/online.js?desktop-errors')
  const request=t.mock.method(globalThis,'fetch',async()=>{throw new TypeError('offline')})
  await assert.rejects(app.connect({code:'ABCDEF'}),/internet connection/i)
  request.mock.mockImplementation(async()=>Response.json({error:'Update the Windows game.'},{status:426}))
  await assert.rejects(app.connect({code:'ABCDEF'}),/Update the Windows game/)
  location.href='http://192.168.1.5:8080/?host#clan=davis'
  const lan=await import('../public/game/online.js?lan-invite')
  assert.equal(lan.inviteText('ABCDEF',false),'http://192.168.1.5:8080/?room=ABCDEF')
  assert.match(lan.inviteText('ABCDEF',true),/Wi-Fi/)
  await assert.rejects(lan.connect({code:'ABCDEF'}))
  const [url,init]=request.mock.calls.at(-1).arguments
  assert.equal(url,'/api/rooms')
  assert.equal(JSON.parse(init.body).protocol,undefined)
})
