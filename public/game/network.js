// State checks are taken between completed ticks, before assigning any
// next-tick orders. Only simulation fields participate, never selection,
// camera, fog rendering, network time, sound or local graphics.
export function stateDigest(game) {
  let hash=2166136261
  const number=n=>{hash=Math.imul(hash^(n|0),16777619)}
  const text=s=>{for(let i=0;i<(s?.length||0);i++)number(s.charCodeAt(i));number(0)}
  number(game.tick);number(game.rng);number(game.next);number(game.winner??-1)
  for(const p of game.players){
    number(p.id);number(p.food);number(p.gold);number(p.age);number(p.pop)
    number(p.cap);number(p.cooldown);number(p.dead);number(p.kills);number(p.relics)
    text(JSON.stringify([p.research,p.paths,p.book]))
  }
  function entity(e){
    number(e.id);number(e.p);text(e.type);number(e.hp);number(e.amount)
    number(Math.round(e.x*1000));number(Math.round(e.y*1000));number(Math.round(e.progress*10000))
    text(e.order?.kind);number(e.order?.target);number(e.stun);number(e.carry)
    if(e.variant==='planeswalker'){text(e.variant);number(e.lastBlink??-1)}
    for(const job of e.queue||[]){text(job.type);number(job.left)}
  }
  for(const e of game.entities)entity(e)
  for(const e of Object.values(game.sheltered||{}))entity(e)
  return (hash>>>0).toString(16).padStart(8,'0')
}

const clock=()=>performance.now()
const encoder=new TextEncoder()
const bytes=value=>encoder.encode(typeof value==='string'?value:JSON.stringify(value)).length
const clamp=(x,min,max)=>Math.min(max,Math.max(min,x))
const pct=(times,p)=>times.length?[...times].sort((a,b)=>a-b)[Math.ceil(times.length*p)-1]:null

export function diagnostics(){
  const start=clock(),commands=[],timings=new Map()
  let rtt=null,lastPing=null,jitter=0,frames=0,lastFrame=start,lastTick=0,up=0,down=0
  const info={rtt:null,jitter:0,buffer:50,commandMs:null,commandCount:0,desyncs:0,reconnects:0,
    checks:0,peers:0,bytesUp:0,bytesDown:0,upRate:0,downRate:0,tickRate:0,fps:0,transport:'HTTP'}
  return {
    info,
    summary:()=>({...info,uptime:clock()-start,median:pct(commands,.5),p95:pct(commands,.95)}),
    write(value){info.bytesUp+=bytes(value)},
    read(value){info.bytesDown+=bytes(value)},
    ping(ms){
      jitter=lastPing===null?0:jitter*.8+Math.abs(ms-lastPing)*.2
      rtt=rtt===null?ms:rtt*.8+ms*.2
      lastPing=ms
      info.rtt=Math.round(ms)
      info.jitter=Math.round(jitter)
      info.buffer=Math.round(clamp(45+rtt*.13+jitter*.75,50,100))
    },
    // Offset behind the latest safe D1 command boundary. With steady
    // latency, half an RTT has usually elapsed since the read already.
    phase:()=>100+Math.min(90,(rtt||0)*.5)-info.buffer,
    mark(nonce,starts){timings.set(nonce,starts)},
    cancel(nonce){timings.delete(nonce)},
    apply(nonce){
      const starts=timings.get(nonce)
      if(!starts)return
      timings.delete(nonce)
      const at=clock()
      for(const start of starts){
        info.commandMs=at-start
        info.commandCount++
        commands.push(info.commandMs)
      }
      if(commands.length>256)commands.splice(0,commands.length-256)
    },
    frame(tick){
      frames++
      const at=clock(),dt=(at-lastFrame)/1000
      if(dt<1)return
      info.fps=Math.round(frames/dt)
      info.tickRate=Math.round((tick-lastTick)/dt*10)/10
      info.upRate=Math.round((info.bytesUp-up)/dt)
      info.downRate=Math.round((info.bytesDown-down)/dt)
      up=info.bytesUp;down=info.bytesDown;lastFrame=at;lastTick=tick;frames=0
    }
  }
}

// The upgraded connection carries compact, ordered inputs in both directions.
// If the platform does not support Upgrade or a socket stalls, resume over
// HTTP with the *same* nonce. The database only inserts that batch once.
export function openStream(endpoint,stats,onPush,wakeup){
  if(globalThis.mookHttpOnly || !globalThis.WebSocket || !globalThis.location?.href)return null
  let socket
  try{
    const url=new URL(endpoint,location.href)
    url.protocol=url.protocol==='https:'?'wss:':'ws:'
    socket=new WebSocket(url)
  }catch{return null}
  let next=0,closed=false
  const pending=new Map()
  const ready=()=>!closed&&socket.readyState===1
  function close(){
    if(closed)return
    closed=true
    try{socket.close()}catch{}
    for(const {resolve,timeout} of pending.values()){clearTimeout(timeout);resolve(null)}
    pending.clear()
  }
  function fallback(){
    if(closed)return
    if(stats.info.transport==='WebSocket')stats.info.reconnects++
    stats.info.transport='HTTP'
    close()
    wakeup()
  }
  socket.onopen=()=>{if(!closed){stats.info.transport='WebSocket';wakeup()}}
  socket.onclose=socket.onerror=fallback
  socket.onmessage=e=>{
    if(closed)return
    stats.read(e.data)
    try{
      const [id,status,data]=JSON.parse(e.data)
      if(status>=500){fallback();return}
      if(!id){
        if(status===200)onPush(data)
        else fallback()
        return
      }
      const p=pending.get(id)
      if(!p)return
      clearTimeout(p.timeout)
      pending.delete(id)
      p.resolve({status,data})
    }catch{fallback()}
  }
  function send(payload,watch){
    if(!ready())return null
    return new Promise(resolve=>{
      const id=++next
      const text=JSON.stringify([id,watch,{...payload,protocol:2}])
      pending.set(id,{resolve,timeout:setTimeout(fallback,1500)})
      try{stats.write(text);socket.send(text)}catch{fallback()}
    })
  }
  return {send,ready,close}
}

export function networkPanel(board,session,listen){
  if(!session?.network)return
  const badge=document.createElement('button'),panel=document.createElement('aside')
  badge.id='network-ping'
  badge.title='Network diagnostics · Ctrl+Alt+N'
  badge.setAttribute('aria-label',badge.title)
  badge.setAttribute('aria-expanded','false')
  badge.style.cssText='color:#acdccc;font-size:.78rem;padding:0 4px;white-space:nowrap;font-variant-numeric:tabular-nums'
  const slot=board.querySelector('.clock')
  if(!slot)return
  slot.append(badge)
  panel.id='network-panel'
  panel.hidden=true
  panel.style.cssText='position:absolute;right:10px;top:calc(var(--top) + 10px);z-index:30;background:#091927f7;color:#d3e2eb;border:1px solid #bd9f5b;box-shadow:0 3px 20px #04132177;border-radius:5px;padding:14px;text-align:left;font-size:.91rem;line-height:1.6;font-variant-numeric:tabular-nums;max-height:70%;overflow:auto;width:min(290px,95vw)'
  panel.innerHTML='<button aria-label="Close diagnostics" style="float:right;color:#f7dd99">✕</button><strong style="color:#f7dd99">Network diagnostics</strong><div style="margin:8px 0;white-space:pre-line"></div><button style="color:#f7dd99">Rejoin from replay</button>'
  board.append(panel)
  const rows=panel.querySelector('div')
  function toggle(){
    panel.hidden=!panel.hidden
    badge.setAttribute('aria-expanded',String(!panel.hidden))
    update()
  }
  listen(badge,'click',toggle)
  listen(panel.firstElementChild,'click',toggle)
  listen(panel.lastElementChild,'click',session.rejoin)
  listen(window,'keydown',event=>{
    if(event.code==='KeyN'&&event.ctrlKey&&event.altKey&&!event.repeat){
      event.preventDefault();event.stopImmediatePropagation();toggle()
    }
  },{capture:true})
  let seen=0
  function update(){
    const d=session.network()
    badge.textContent=d.desyncs?'Check sync':d.rtt===null?'…':d.rtt+' ms'
    badge.style.color=d.desyncs?'#ffab88':d.rtt>180?'#ffd28a':'#acdccc'
    if(d.desyncs>seen){
      seen=d.desyncs
      panel.hidden=false
      badge.setAttribute('aria-expanded','true')
    }
    if(panel.hidden)return
    const ms=value=>value===null?'—':Math.round(value)+' ms'
    rows.textContent=[
      d.transport+'    '+d.fps+' FPS    '+d.tickRate+' ticks/s',
      'Ping  '+ms(d.rtt)+'     Jitter  '+ms(d.jitter),
      'Input buffer  '+ms(d.buffer),
      'Last order  '+ms(d.commandMs),
      'Median  '+ms(d.median)+'     P95  '+ms(d.p95),
      'Payload ↑ '+(d.upRate/1024).toFixed(1)+'   ↓ '+(d.downRate/1024).toFixed(1)+' KB/s',
      'Checks  '+d.checks+'     Desyncs  '+d.desyncs,
      'Reconnections  '+d.reconnects,
      ...(d.desyncs?['Players reported different states at the same tick. Reload the confirmed replay to recover.']:[])
    ].join('\n')
  }
  update()
  const timer=setInterval(()=>{if(!badge.isConnected)clearInterval(timer);else update()},500)
}
