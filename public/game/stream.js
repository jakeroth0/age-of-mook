// One socket at a time. Until its upgrade succeeds, reads and uploads keep
// using HTTP. Both transports share the caller's replay cursor and nonce.
export function openStream(endpoint,stats,onPush,wakeup){
  if(globalThis.mookHttpOnly||!globalThis.WebSocket||!globalThis.location?.href)return null
  let url
  try{url=new URL(endpoint,location.href)}catch{return null}
  url.protocol=url.protocol==='https:'?'wss:':'ws:'
  const pending=new Map()
  let socket,closed=false,watching=false,next=0,opening,retry,stable
  let delay=1000
  const ready=()=>socket?.readyState===1
  function retryLater(){
    retry=setTimeout(connect,delay)
    delay=Math.min(30000,2*delay)
  }
  function disconnect(){
    const old=socket
    socket=null
    watching=false
    clearTimeout(opening)
    clearTimeout(stable)
    try{old?.close()}catch{}
    // A lost acknowledgement may have been committed. Resolve to HTTP
    // fallback with the original payload, never enqueue a fresh command.
    for(const {resolve,timeout} of pending.values()){clearTimeout(timeout);resolve(null)}
    pending.clear()
  }
  function fallback(ws){
    if(socket!==ws)return
    if(stats.info.transport==='WebSocket'){
      stats.info.reconnects++
      stats.info.socketDrops++
    }
    stats.info.transport='HTTP'
    disconnect()
    retryLater()
    wakeup()
  }
  function connect(){
    if(closed||socket)return
    let ws
    try{ws=new WebSocket(url)}catch{retryLater();return}
    socket=ws
    const fail=()=>fallback(ws)
    opening=setTimeout(fail,5000)
    ws.onopen=()=>{
      if(socket!==ws)return
      clearTimeout(opening)
      stats.info.transport='WebSocket'
      wakeup()
    }
    ws.onclose=ws.onerror=fail
    ws.onmessage=e=>{
      if(socket!==ws)return
      stats.read(e.data)
      try{
        const [id,status,data]=JSON.parse(e.data)
        if(!Number.isSafeInteger(id)||!Number.isInteger(status)||status>=500||!data)return fail()
        if(!id){
          if(status===200)onPush(data)
          else fail()
          return
        }
        const request=pending.get(id)
        if(!request)return
        clearTimeout(request.timeout)
        pending.delete(id)
        if(request.watch&&status===200&&!data.more&&!watching){
          watching=true
          // Flapping sockets shouldn't reset the backoff on every upgrade.
          stable=setTimeout(()=>{delay=1000},10000)
        }
        request.resolve({status,data})
      }catch{fail()}
    }
  }
  function send(payload,watch){
    if(!ready())return null
    return new Promise(resolve=>{
      const id=++next
      const text=JSON.stringify([id,watch,{...payload,protocol:2}])
      const ws=socket
      pending.set(id,{resolve,watch,timeout:setTimeout(()=>fallback(ws),1500)})
      try{stats.write(text);ws.send(text)}catch{fallback(ws)}
    })
  }
  function close(){
    closed=true
    clearTimeout(retry)
    disconnect()
  }
  connect()
  return {send,ready,subscribed:()=>watching&&ready(),close}
}
