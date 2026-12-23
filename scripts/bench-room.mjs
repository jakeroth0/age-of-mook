// Opt-in six-client browser benchmark. Requires Node >=24, Playwright and Edge.
// node scripts/bench-room.mjs [source-folder] [sample-count=20] [opening|battle|both|coop] [http|ws|cut] [mixed|good] [six|one]
// ws/cut also require faye-websocket. cut drops the sixth socket midgame.
// one keeps all six independent network simulations but renders only seat 1.
// No accounts, remote rooms or persistent databases. Instrumentation is served
// by this loopback-only test server, never by the deployed game.
import {createRequire} from 'node:module'
import {readFileSync,existsSync,realpathSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {pathToFileURL} from 'node:url'
import {createServer} from 'node:http'
import {DatabaseSync} from 'node:sqlite'
import {once} from 'node:events'
import assert from 'node:assert/strict'
import {setTimeout as sleep} from 'node:timers/promises'
const load=createRequire(import.meta.url)
const {chromium}=load('playwright')
const root=realpathSync(resolve(process.argv[2]||'.')), samples=Number(process.argv[3]||20), mode=process.argv[4]||'both'
const protocol=process.argv[5]||'http', mixed=process.argv[6]!=='good', socket=protocol!=='http'
const one=process.argv[7]==='one'
const coop=mode==='coop'
const src=file=>readFileSync(join(root,file),'utf8')
const get=file=>import(pathToFileURL(join(root,file)).href)
const {handler,localStore}=await get('offline/server.mjs')
const {relay}=await get('db/relay.ts')
const optimized=existsSync(join(root,'db/browser.ts'))
const {browserRequest,browserStore,watchRoom}=optimized?await get('db/browser.ts'):{}
assert.ok(!socket||optimized,'An advanced-edition client cannot open a browser-edition socket')
const pageHTML=src('offline/index.html').split('<script')[0]+'</body></html>'
const sim=src('public/game/sim.js')
  .replace(/export function command\(g,\s*pid,\s*c\)\s*\{/,m=>m+'\n  window.probe?.commit(g,pid,c)\n')
  .replace('export function tick(g)', 'function gameTick(g)')+
  '\nexport function tick(g){const before=performance.now();gameTick(g);window.probe?.tick(performance.now()-before)}'
const world=src('public/game/world.js')
  .replace('if(ui.marker)pulse(c,ui.marker,now,zoom)', 'if(ui.marker){pulse(c,ui.marker,now,zoom);window.probe?.marker(ui.marker)}')
  .replace('drawSprite(c,art,color,time,e.moving,g.tick+alpha)',m=>m+`
      if(e.type==="scout"&&e.p===pid){
        const pt=ui.predictions?base(e):null
        const offset=pt?Math.hypot(x-sx(pt.x,pt.y),y-sy(pt.x,pt.y))*zoom:0
        window.probe?.draw(e,x,y,offset)
      }`)
const battle=src('public/game/battle.js').replace('comms.draw(now)','comms.draw(now);window.probe?.frame(g,ui)')
const online=src('public/game/online.js')
  .replace('function accept(data){','function accept(data){\n    window.probe?.receive(data,game.tick,since,serverTime)')
for(const [key,text] of Object.entries({commit:sim,tick:sim,marker:world,draw:world,frame:battle}))
  assert.ok(text.includes('window.probe?.'+key+'('),key+' probe must be updated')
const overrides=new Map([['/',[pageHTML,'text/html']],['/style.css',[src('app/globals.css'),'text/css']],
  ...['sim','world','battle','online'].map((k,i)=>['/game/'+k+'.js',[[sim,world,battle,online][i],'text/javascript']])])
const db=new DatabaseSync(':memory:')
const store=localStore(db)
if (optimized)db.exec(src('db/browser.sql'))
const fallback=handler(join(root,'public'),store,(db,req)=>relay(db,req,'internet'))
const server=createServer(async(req,res)=>{
  const entry=overrides.get(req.url)
  if(entry){res.writeHead(200,{'Content-Type':entry[1]+'; charset=utf-8'});res.end(entry[0]);return}
  if(req.url==='/api/browser/v2/rooms'&&browserRequest){
    const chunks=[]
    for await(const part of req)chunks.push(part)
    const request=new Request('http://'+req.headers.host+req.url,{method:'POST',headers:{'content-type':'application/json'},body:Buffer.concat(chunks)})
    const reply=await browserRequest(store,request)
    res.writeHead(reply.status,Object.fromEntries(reply.headers))
    res.end(Buffer.from(await reply.arrayBuffer()))
    return
  }
  return fallback(req,res)
})
if(socket){
  const WS=load('faye-websocket')
  const socketStore=browserStore(store)
  server.on('upgrade',(req,tcp,head)=>{
    const origin='http://'+req.headers.host,url=new URL(req.url,origin)
    if(!WS.isWebSocket(req)||url.pathname!=='/api/browser/v2/rooms'||req.headers.origin!==origin){tcp.destroy();return}
    const i=Number(url.searchParams.get('seat')),lossy=mixed&&i===5
    const ws=new WS(req,tcp,head)
    let rng=0x1100+i,cut=false
    const open=performance.now()
    const delay=()=>{
      const jitter=(rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296-.5
      return lossy?90+jitter*40:16+jitter*8
    }
    // Delay each direction separately and preserve TCP ordering. A stream
    // loss becomes a retransmission stall, never a silently omitted frame.
    // One timer per direction keeps tied deadlines in strict wire order.
    function fifo(){
      const queue=[]
      function deliver(){
        while(queue.length&&queue[0].at<=performance.now()){
          const item=queue.shift()
          if(ws.readyState===1)item.callback()
        }
        if(queue.length)setTimeout(deliver,Math.max(1,Math.ceil(queue[0].at-performance.now())))
      }
      return (ms,callback)=>{
        queue.push({at:performance.now()+ms,callback})
        if(queue.length===1)setTimeout(deliver,Math.ceil(ms))
      }
    }
    const up=fifo(),down=fifo()
    let incoming=0
    watchRoom({
      addEventListener(type,fn){
        if(type!=='message'){ws.addEventListener(type,fn);return}
        ws.addEventListener('message',event=>up(delay(),()=>fn(event)))
      },
      send(payload){
        const now=performance.now()
        if(protocol==='cut'&&i===5&&!cut&&now-open>4000){
          cut=true;ws.close(4001,'Simulated connection interruption');return
        }
        down(delay()+(lossy&&++incoming%23===9?160:0),()=>ws.send(payload))
      },
      close:(...args)=>ws.close(...args)
    },socketStore,url.href)
  })
}
function distribution(xs){
  const a=xs.filter(Number.isFinite).sort((a,b)=>a-b)
  if(!a.length)return {n:0}
  const q=k=>+(a[Math.ceil(a.length*k)-1].toFixed(1))
  return {n:a.length,p50:q(.5),p95:q(.95)}
}
// This function is evaluated independently in each headless context.
async function prepare({i,loaded,lossy,optimized,socket,render,coop}){
  if(optimized)window.mookBrowser=true
  localStorage.setItem('aom.sound','0')
  const clock=()=>performance.now(),wait=ms=>new Promise(ok=>setTimeout(ok,ms))
  const stats={i,frames:[],rtt:[],bytes:0,attempts:0,losing:0,sentWS:0,errs:[],moves:[],status:[],selection:[],start:0,cpu:[],late:[]}
  let session,g,anchor,enabled=false,selectAt=0,painted,activeDraw,lastOrder,serial=0
  // First sequenced echo is a server acknowledgement. Delivery to the sim
  // and drawing movement after its next physics step are separate events.
  const received=new Set()
  function acknowledge(body){
    for(const event of body?.events||[]){
      if(event.pid!==i||received.has(event.seq))continue
      received.add(event.seq)
      for(const c of event.commands){
        if(c.kind!=='move')continue
        const row=stats.moves.find(r=>!r.ack&&r.x===c.x&&r.y===c.y)
        if(row)row.ack=clock()-row.t
      }
    }
  }
  if(socket){
    window.WebSocket=class BenchSocket extends WebSocket {
      constructor(url,...args){
        const target=new URL(url,location.href)
        target.searchParams.set('seat',i)
        super(target,...args)
        this.req=new Map()
        this.addEventListener('message',event=>{
          if(!enabled)return
          stats.bytes+=new TextEncoder().encode(event.data).byteLength
          const [id,,body]=JSON.parse(event.data)
          acknowledge(body)
          if(this.req.has(id)){stats.rtt.push(clock()-this.req.get(id));this.req.delete(id)}
        })
        this.addEventListener('close',()=>{if(enabled)stats.losing++})
      }
      send(payload){
        if(enabled){
          this.req.set(JSON.parse(payload)[0],clock())
          stats.sentWS++
          stats.bytes+=new TextEncoder().encode(payload).byteLength
        }
        return super.send(payload)
      }
    }
  }else window.WebSocket=undefined
  const [{connect},{place,command,updateSight},{loadResources},{wildlifeReady},{projectileReady}]=await Promise.all([
    import('/game/online.js'),import('/game/sim.js'),import('/game/currency.js'),import('/game/wildlife-sheet.js'),import('/game/projectile-sheet.js')
  ])
  await Promise.all([loadResources(['mooks','burd','mooch','salmon','husky','josh'][i]),wildlifeReady,projectileReady()])
  const {battle}=await import('/game/battle.js')
  let rng=0x1100+i
  const rand=()=>((rng=Math.imul(rng,1664525)+1013904223>>>0)/4294967296)
  // Inject deterministic one-way jitter at both legs. A lost response still
  // commits the request on the server, exercising nonce-based retries.
  const fetchLocal=window.fetch.bind(window)
  window.fetch=async(path,opts)=>{
    if(!enabled||!String(path).includes('/api/'))return fetchLocal(path,opts)
    const t=clock(),n=++stats.attempts
    const latency=()=>lossy?90+40*(rand()-.5):16+8*(rand()-.5)
    await wait(latency())
    if(lossy&&n%29===17){stats.losing++;throw new TypeError('Simulated uplink loss')}
    const result=await fetchLocal(path,opts)
    const bytes=await result.arrayBuffer()
    await wait(latency())
    stats.bytes+=new TextEncoder().encode(opts.body||'').byteLength+bytes.byteLength
    if(lossy&&n%31===7){stats.losing++;throw new TypeError('Simulated lost response')}
    stats.rtt.push(clock()-t)
    if(result.ok)acknowledge(JSON.parse(new TextDecoder().decode(bytes)))
    return new Response(bytes,{status:result.status,headers:result.headers})
  }
  function fixture(game){
    // Real armies, orders, fog, targeting, projectiles, separation and kills.
    // The six scouts in this stress fixture have extra HP to keep probes alive.
    for(const p of game.players){
      p.age=3;p.cap=200
      const scout=game.entities.find(e=>e.p===p.id&&e.type==='scout')
      Object.assign(scout,{x:39+p.id*.5,y:40,hp:20000,maxHp:20000})
      const ids=[],side=p.team===1?1:-1
      for(let j=0;j<50;j++){
        const x=40+(Math.floor(p.id/2)-1)*6+(j%10-5)*.6,y=40+side*(2+Math.floor(j/10)*.75)
        ids.push(place(game,['spear','archer','rider'][j%3],p.id,x,y).id)
      }
      if(command(game,p.id,{kind:'attackMove',ids,x:40,y:40-side*5}))throw Error('Fixture command rejected')
    }
    updateSight(game)
  }
  const mine=()=>g.entities.find(e=>e.p===i&&e.type==='scout')
  const armies=()=>g.entities.filter(e=>e.p>=0&&e.pending).length
  const recent=[]
  window.probe={
    receive(data,tick,since,serverTime){
      const log={ms:data.ms,tick,since,serverTime,after:data.after,events:(data.events||[]).map(e=>[e.seq,e.tick,e.pid])}
      recent.push(log)
      if(recent.length>6)recent.shift()
      if(log.events.some(([seq,at])=>seq>since&&at<tick))stats.late.push({i,recent:[...recent]})
    },
    tick(ms){if(enabled)stats.cpu.push(ms)},
    commit(game,pid,c){
      if(!enabled||pid!==i||c.kind!=='move')return
      const row=stats.moves.find(r=>!r.applied&&r.x===c.x&&r.y===c.y)
      if(!row)return
      row.applied=clock()-row.t
      row.tick=game.tick
      const scout=mine()
      row.beforeX=scout?.x;row.beforeY=scout?.y
      activeDraw=row
    },
    marker(m){
      if(enabled&&lastOrder&&!lastOrder.marker&&m.time>=lastOrder.t)lastOrder.marker=clock()-lastOrder.t
    },
    draw(e,x,y,offset){
      // Count only a visible change of at least one CSS pixel against the
      // same interpolated sprite without local prediction at this frame.
      if(enabled&&lastOrder&&!lastOrder.predicted&&offset>=1)lastOrder.predicted=clock()-lastOrder.t
      if(activeDraw&&g.tick>activeDraw.tick&&(e.x!==activeDraw.beforeX||e.y!==activeDraw.beforeY)&&
         painted&&(x!==painted.x||y!==painted.y)){
        activeDraw.drawn=clock()-activeDraw.t
        activeDraw=null
      }
      painted={x,y}
    },
    frame(game,ui){
      if(!enabled)return
      if(selectAt&&ui.selected.includes(mine()?.id)){stats.selection.push(clock()-selectAt);selectAt=0}
      stats.frames.push(clock())
    }
  }
  window.joinBench=async code=>{
    const match=coop?{format:'4v2',team:1,map:'valley',difficulty:'hard',objectives:true,
      faction:['mooch','salmon','husky','josh'][i]}:{format:'3v3',team:i%2+1,map:'campus',
      faction:['mooks','burd','mooch','salmon','husky','josh'][i]}
    session=await connect({code,name:'Player '+(i+1),...match,
      onStart(game,pid){
        g=game
        if(i!==pid)throw Error('Wrong seat')
        if(loaded)fixture(g)
        const scout=mine()
        anchor={x:scout.x,y:scout.y}
        if(render)battle(g,i,session,()=>{},()=>{})
        else requestAnimationFrame(function advance(){
          session.advance()
          if(g.winner==null)requestAnimationFrame(advance)
        })
        window.ready=true
      },onStatus:message=>{if(message)stats.status.push(message)},onError:e=>stats.errs.push(String(e))
    })
    return session.code
  }
  window.go=()=>session.start()
  window.warm=()=>g?.tick>=14
  window.replayed=()=>g?.tick>=350
  window.report=async()=>{
    const {readReports}=await import('/game/results-data.js')
    const r=readReports()[0]
    return {seat:i,title:document.querySelector('#rp-title')?.textContent,team:g.players[g.winner]?.team,
      winner:r?.g.winner,tick:r?.g.tick,rows:r?.rows.length,online:r?.online}
  }
  window.begin=()=>{
    const send=session.send
    session.send=c=>{
      if(c.kind==='move'){
        lastOrder={x:c.x,y:c.y,t:window.intent}
        stats.moves.push(lastOrder)
      }
      return send(c)
    }
    stats.start=clock();stats.first=g.tick;stats.units=armies();enabled=true
  }
  window.order=()=>{
    const x=anchor.x+(serial%2?3:-3),y=anchor.y+((serial++%5)-2)*.65
    if(!render){
      window.intent=clock()
      session.send({kind:'move',ids:[mine().id],x,y,append:false})
      return
    }
    // Select through the real shortcut and dispatch an actual right-button
    // pointer event on the game's minimap, yielding the usual local marker.
    document.querySelector('#home').click()
    selectAt=clock()
    document.querySelector('#scout').click()
    const m=document.querySelector('#mini'),r=m.getBoundingClientRect()
    const clientX=r.left+m.clientWidth/2+(x-y)*(m.clientWidth-10)/160
    const clientY=r.top+5+(x+y)*(m.clientHeight-10)/160
    const ev=new PointerEvent('pointerdown',{button:2,pointerType:'mouse',bubbles:true,clientX,clientY})
    window.intent=clock();m.dispatchEvent(ev)
  }
  window.finish=()=>{
    enabled=false
    stats.elapsed=clock()-stats.start;stats.ticks=g.tick-stats.first;stats.survivors=armies()
    stats.net=session.network?.()
    if(g.players[i].team===1)session.send({kind:'surrender'})
  }
  window.finished=()=>g?.winner!=null
  window.results=async()=>{
    const hash=await crypto.subtle.digest('SHA-256',new TextEncoder().encode(JSON.stringify(g)))
    stats.digest=[...new Uint8Array(hash)].map(x=>x.toString(16).padStart(2,'0')).join('')
    stats.stop=g.tick; stats.winner=g.winner
    return stats
  }
}

let browser
try{
  server.listen(0,'127.0.0.1')
  await once(server,'listening')
  const url='http://127.0.0.1:'+server.address().port
  assert.ok((await fetch(url)).ok)
  browser=await chromium.launch({channel:'msedge',headless:true,args:['--mute-audio','--disable-background-timer-throttling','--disable-renderer-backgrounding','--disable-backgrounding-occluded-windows']})
  for(const loaded of mode==='battle'?[true]:mode==='opening'||coop?[false]:[false,true]){
    const errors=[],scenario=loaded?'battle':'opening'
    const settings=i=>({i,loaded,lossy:mixed&&i===5,optimized,socket,render:coop||!one||!i,coop})
    const pages=await Promise.all(Array.from({length:coop?4:6},async(_,i)=>{
      const page=await browser.newPage({viewport:{width:1100,height:680}})
      page.on('pageerror',error=>{if(!errors.length)console.error('page '+i+':',error.message,error.stack?.slice(0,240));errors.push(error.message)})
      page.setDefaultTimeout(coop?60000:18000)
      await page.goto(url)
      await page.evaluate(prepare,settings(i))
      return page
    }))
    const each=(fn,p)=>Promise.all(pages.map(page=>page.evaluate(fn,p)))
    const until=fn=>Promise.all(pages.map(page=>page.waitForFunction(fn)))
    let code
    for(const page of pages)code=await page.evaluate(id=>window.joinBench(id),code)
    // A deterministic map seed affects only this ephemeral fixture.
    const table=optimized?'browser_rooms':'rooms'
    assert.equal(db.prepare("UPDATE "+table+" SET lobby=json_set(lobby,'$.seed',97) WHERE code=?").run(code).changes,1)
    if(coop){
      // Establish a reproducible clan draw before any game starts.
      const pool=JSON.stringify(['davis','mooks','burd','mooch','salmon','husky','josh'])
      db.prepare("UPDATE "+table+" SET lobby=json_set(lobby,'$.seed',9,'$.pool',json(?)) WHERE code=?").run(pool,code)
    }
    await pages[0].evaluate(()=>window.go())
    await until(()=>window.warm())
    await each(()=>window.begin())
    if(coop){
      await each(()=>window.order())
      await sleep(800)
      const jump=db.prepare('UPDATE '+table+' SET started=started-? WHERE code=?')
      jump.run(40000,code)
      await until(()=>window.replayed())
      // Refresh the host mid-match without changing its sessionStorage.
      await pages[0].reload()
      await pages[0].evaluate(prepare,settings(0))
      assert.equal(await pages[0].evaluate(id=>window.joinBench(id),code),code)
      await pages[0].waitForFunction(()=>window.replayed())
      jump.run(30*60*1000,code)
      await until(()=>window.finished())
      const runs=await each(()=>window.results())
      const reports=await each(()=>window.report())
      const states=new Set(runs.map(r=>r.digest))
      const errs=runs.flatMap(r=>r.errs)
      console.log(JSON.stringify({scenario:'coop',protocol,reports,distinctStates:states.size,errors:errs,pageErrors:errors}))
      assert.deepEqual(errors,[]);assert.deepEqual(errs,[])
      assert.equal(states.size,1,'Co-op end-state mismatch')
      for(const [i,report] of reports.entries()){
        assert.equal(report.winner,runs[i].winner)
        assert.equal(report.tick,runs[i].stop)
        assert.equal(report.rows,6)
        assert.equal(report.online,true)
        assert.equal(report.team,2)
        assert.equal(report.title,'Defeat')
      }
      await Promise.all(pages.map(page=>page.close()))
      continue
    }
    for(let j=0;j<samples;j++){await each(()=>window.order());await sleep(695)}
    await sleep(1800)
    await each(()=>window.finish())
    await until(()=>window.finished())
    const runs=await each(()=>window.results())
    const group=list=>{
      const commands=list.flatMap(r=>r.moves)
      const frames=list.flatMap(r=>r.frames.slice(1).map((f,i)=>f-r.frames[i]))
      const metrics={seats:list.length,sent:commands.length,selection:distribution(list.flatMap(r=>r.selection)),
        marker:distribution(commands.map(c=>c.marker)),ack:distribution(commands.map(c=>c.ack)),
        predicted:distribution(commands.map(c=>c.predicted)),
        firstMotion:distribution(commands.map(c=>Math.min(c.predicted??Infinity,c.drawn??Infinity))),
        applied:distribution(commands.map(c=>c.applied)),drawn:distribution(commands.map(c=>c.drawn)),
        frameMs:distribution(frames),fps:distribution(list.filter(r=>r.frames.length).map(r=>r.frames.length*1000/r.elapsed)),
        simHz:distribution(list.map(r=>r.ticks*1000/r.elapsed)),tickMs:distribution(list.flatMap(r=>r.cpu)),
        checkCount:list.map(r=>r.net?.checks||0),desyncs:list.map(r=>r.net?.desyncs||0),reconnects:list.map(r=>r.net?.reconnects||0),
        rtt:distribution(list.flatMap(r=>r.rtt)),
        payloadBytesSec:distribution(list.map(r=>r.bytes*1000/r.elapsed)),
        requests:list.reduce((acc,r)=>acc+r.attempts,0),websocketSends:list.reduce((acc,r)=>acc+r.sentWS,0),
        lost:list.reduce((acc,r)=>acc+r.losing,0)}
      return metrics
    }
    const states=new Set(runs.map(r=>r.digest))
    const summary={scenario,optimized,protocol,mixed,renderers:one?1:6,browser:browser.version(),initialUnits:runs[0].units,survivors:runs[0].survivors,
      normal:group(runs.slice(0,5)),sixth:group(runs.slice(5)),distinctStates:states.size,
      finish:runs.map(r=>[r.stop,r.winner]),late:runs.flatMap(r=>r.late),errors:runs.flatMap(r=>r.errs),pageErrors:errors.slice(0,4)}
    console.log(JSON.stringify(summary))
    assert.equal(states.size,1,scenario+' end-state mismatch')
    assert.deepEqual(summary.errors,[]);assert.deepEqual(errors,[])
    assert.equal(summary.normal.sent,5*samples)
    assert.equal(summary.normal.applied.n,5*samples)
    assert.equal(summary.sixth.sent,samples)
    assert.equal(summary.sixth.applied.n,samples)
    if(socket)assert.ok(summary.normal.websocketSends>0,'No commands were sent by WebSocket')
    if(protocol==='cut')assert.ok(summary.sixth.websocketSends&&summary.sixth.requests&&summary.sixth.lost,
      'Expected the sixth seat to switch from WebSocket to HTTP')
    await Promise.all(pages.map(page=>page.close()))
  }
}finally{
  await browser?.close()
  server.closeAllConnections()
  server.close()
  db.close()
}
