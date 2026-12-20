// Request from the launch gesture, before asynchronous room or art loading.
// A guest may receive the start notification long after the last click.
export async function startFullscreen(doc=document,activation=navigator.userActivation){
  const root=doc.documentElement
  if(doc.fullscreenElement||doc.webkitFullscreenElement)return true
  if(doc.hidden||activation?.isActive===false)return false
  const enter=root.requestFullscreen||root.webkitRequestFullscreen
  if(!enter||doc.fullscreenEnabled===false&&!doc.webkitFullscreenEnabled)return false
  try{
    await enter.call(root)
    return true
  }catch{return false}
}

export function fullscreenReminder({board,signal,icon,notice,doc=document}){
  if(doc.fullscreenElement||doc.webkitFullscreenElement||!(doc.fullscreenEnabled||doc.webkitFullscreenEnabled))return
  const panel=doc.createElement('div')
  panel.className='fullscreen-reminder'
  panel.innerHTML='<button id="enable-fullscreen">'+icon('Maximize')+
    '<span>Play fullscreen<small>Enable game hotkeys</small></span></button>'+
    '<button aria-label="Stay windowed" title="Stay windowed">'+icon('X')+'</button>'
  const close=()=>panel.remove()
  const enter=panel.firstElementChild
  enter.onclick=async()=>{
    enter.disabled=true
    const entered=await startFullscreen(doc)
    if(!entered&&!signal.aborted)notice('Fullscreen was blocked. You can still save groups with Alt + Shift + number.',4000)
    close()
  }
  panel.lastElementChild.onclick=close
  for(const type of ['fullscreenchange','webkitfullscreenchange'])doc.addEventListener(type,close,{signal,once:true})
  signal.addEventListener('abort',close,{once:true})
  board.append(panel)
}

// Keyboard Lock belongs to the page. Tie its lifetime to one fullscreen
// battle, including a match started after going fullscreen in the lobby.
export function fullscreenKeys({board,signal,notice,doc=document,keyboard=navigator.keyboard}){
  let generation=0,stopped=false
  const available=typeof keyboard?.lock==='function'&&typeof keyboard.unlock==='function'
  const fullscreen=()=>!!(doc.fullscreenElement||doc.webkitFullscreenElement)
  const active=()=>board.dataset.keyboard==='locked'&&fullscreen()&&!doc.hidden

  function release(){
    generation++
    const state=board.dataset.keyboard
    delete board.dataset.keyboard
    // Also cancel pending requests. A late resolution belongs to the old
    // generation and must never unlock a newer match's keyboard.
    if(state==='pending'||state==='locked')keyboard.unlock()
  }
  function fallback(){
    board.dataset.keyboard='fallback'
    notice('Browser shortcuts may take priority. Save groups with Alt + Shift + number.',4300)
  }
  async function sync(){
    if(stopped||signal.aborted||!fullscreen()||doc.hidden){release();return}
    if(board.dataset.keyboard)return
    if(!available){fallback();return}
    const id=++generation
    board.dataset.keyboard='pending'
    try{
      // Omitting the code list covers remapped keys and the number pad too.
      await keyboard.lock()
    }catch{
      if(id===generation)fallback()
      return
    }
    if(id!==generation)return
    if(!fullscreen()||doc.hidden){release();return}
    board.dataset.keyboard='locked'
    notice('Fullscreen hotkeys on · Ctrl + 1 saves group 1 · Hold Esc to exit fullscreen',3800)
  }
  function stop(){
    stopped=true
    board.querySelector?.('.fullscreen-reminder')?.remove()
    release()
  }
  for(const event of ['fullscreenchange','webkitfullscreenchange','visibilitychange']){
    doc.addEventListener(event,sync,{signal})
  }
  signal.addEventListener('abort',stop,{once:true})
  sync()
  return {active,stop}
}

// Lock delivers key events. Cancel browser accelerators that would otherwise
// reload the page or move focus when a binding is unavailable in this context.
// Always run the game's own handlers first, and leave text and dialogs alone.
export function guardShortcut(event){
  if(event.ctrlKey||event.metaKey||event.altKey||/^F([1-9]|1[02])$/.test(event.code)){
    event.preventDefault()
  }
}
