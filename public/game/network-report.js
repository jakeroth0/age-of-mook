// Optional, room-only performance recording. No simulation state or player
// identifiers go into a report. Histograms stay in this tab across refreshes.
const preference='aom.shareNetwork'
let choice
export function shareNetwork(value){
  if(typeof value==='boolean'){
    choice=value
    try{localStorage.setItem(preference,value?'yes':'no')}catch{}
  }
  try{return choice??localStorage.getItem(preference)!=='no'}catch{return choice??true}
}

const resumeKey='aom.browser.perf.v1'
const sources={checks:'checks',desyncs:'desyncs',reconnects:'reconnects',socket_drops:'socketDrops',up_bytes:'bytesUp',down_bytes:'bytesDown'}
const metrics=['ping','jitter','order','relay','fps','tick','buffer']
const valid=n=>Number.isSafeInteger(n)&&n>=0&&n<=1e12
const count=n=>valid(n)?n:0
const hidden=()=>globalThis.document?.visibilityState==='hidden'

function histogram(saved){
  // Exact to the nearest millisecond through 500 ms. Coarser bins bound
  // memory even for long sessions with extremely erratic connections.
  const bins=new Map()
  let size=0
  function add(value,n=1){
    if(!Number.isFinite(value)||value<0||!count(n))return
    const step=value<=500?1:value<=2000?10:100
    const key=Math.min(60000,Math.round(value/step)*step)
    bins.set(key,(bins.get(key)||0)+n)
    size+=n
  }
  if(Array.isArray(saved))for(const pair of saved.slice(0,1240)){
    if(Array.isArray(pair)&&pair.length===2)add(pair[0],pair[1])
  }
  function percentile(q=.5){
    let left=Math.ceil(size*q)
    for(const [n,freq] of [...bins].sort((a,b)=>a[0]-b[0]))if((left-=freq)<=0)return n
    return null
  }
  return {add,percentile,size:()=>size,entries:()=>[...bins]}
}

export function recordNetwork({room,game,stats,upload}){
  const id=room.seed+'.'+room.pid,info=stats.info
  let previous
  try{
    const stored=JSON.parse(sessionStorage.getItem(resumeKey))
    if(stored?.id===id&&valid(stored.report?.revision))previous=stored
  }catch{}
  const base=previous?.report||{}
  let previousPing=null
  let revision=count(base.revision),http=count(base.http_samples),closed=false
  let inFlight=false,lastSave=-Infinity,latest=Promise.resolve()
  const samples=Object.fromEntries(metrics.map(k=>[k,histogram(previous?.bins?.[k])]))
  const {ping,jitter,order,relay,fps,tick,buffer}=samples
  info.reporting='Saving network stats'
  function summary(finished=false){
    return {
      revision,ticks:Math.max(count(game.tick),count(base.ticks)),finished:Number(finished),
      refreshes:previous?count(base.refreshes)+1:0,
      ping_samples:ping.size(),orders:order.size(),peer_batches:relay.size(),http_samples:http,
      ...Object.fromEntries(Object.entries(sources).map(([key,source])=>[key,count(base[key])+count(info[source])])),
      ping_ms:ping.percentile(),ping_p95:ping.percentile(.95),jitter_p95:jitter.percentile(.95),
      order_ms:order.percentile(),order_p95:order.percentile(.95),
      relay_ms:relay.percentile(),relay_p95:relay.percentile(.95),
      fps:fps.percentile(),fps_low:fps.percentile(.1),tick_tenths:tick.percentile(),buffer_ms:buffer.percentile()
    }
  }
  function flush(final=false,keepalive=false){
    if(closed||!final&&!keepalive&&inFlight)return latest
    if(!final&&keepalive&&performance.now()-lastSave<750)return latest
    if(final)closed=true
    const current=++revision,report=summary(final&&game.winner!=null)
    lastSave=performance.now()
    const bins=Object.fromEntries(metrics.map(k=>[k,samples[k].entries()]))
    try{sessionStorage.setItem(resumeKey,JSON.stringify({id,report,bins}))}catch{}
    // Independent HTTP request. Logging failures never block orders, count
    // as game disconnects, or affect the WebSocket's round-trip estimates.
    inFlight=true
    latest=(async()=>{
      try{
        await upload(report,final||keepalive)
        if(current===revision)info.reporting='Stats saved for match '+room.seed
      }catch{
        if(current===revision)info.reporting='Network report pending'
        if(final){
          await new Promise(resolve=>setTimeout(resolve,750))
          try{await upload(report,true)}catch{}
        }
      }finally{if(current===revision)inFlight=false}
    })()
    return latest
  }
  function hide(){void flush(false,true)}
  function visibility(){if(hidden())hide()}
  const early=setTimeout(()=>flush(),4000)
  const timer=setInterval(()=>flush(),15000)
  globalThis.addEventListener?.('pagehide',hide)
  globalThis.document?.addEventListener?.('visibilitychange',visibility)
  return {
    sync(ms,viaHTTP){
      ping.add(ms)
      if(viaHTTP)http++
      // The live buffer uses smoothed jitter. For the report each change
      // counts once, so one stall cannot inflate a dozen later samples.
      if(previousPing!==null)jitter.add(Math.abs(ms-previousPing))
      previousPing=ms
      buffer.add(info.buffer)
    },
    applied:order.add,
    forwarded:relay.add,
    frame(){
      if(!hidden()){fps.add(info.fps);tick.add(Math.round(info.tickRate*10))}
    },
    finish(){
      clearTimeout(early)
      clearInterval(timer)
      globalThis.removeEventListener?.('pagehide',hide)
      globalThis.document?.removeEventListener?.('visibilitychange',visibility)
      return flush(true,true)
    }
  }
}
