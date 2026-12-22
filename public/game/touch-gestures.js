// One finger has to say both "go there" and "I am done here". After orders are
// queued, or villagers are given their work, the next tap on the map must not
// undo it. This remembers which of the two a tap means.
const hands=new Set(['worker','monk','trader'])
export function tapIntent({at,pid}){
  let state='',adding=false,added=false,since=0
  // An order takes a moment to arrive in an online match.
  const working=()=>performance.now()-since<2500||at().some(e=>e.order||e.pending?.length)
  return {
    // Every tap adds an order for as long as Queue is on. Villagers who are
    // done with their work take the next one like anybody else.
    state:()=>adding||state==='work'&&!working()?'':state,
    fresh(){state='';adding=added=false},
    // Queue goes on or off. Answers whether it left orders worth keeping.
    queue(on){
      const kept=adding&&!on&&added
      if(kept)state='queue'
      adding=on;added=false
      return kept
    },
    // Orders went out to the selection. Troops, and villagers in a fight,
    // still need to go wherever the next tap points.
    sent(cmd,enemy=false){
      const list=at().filter(e=>e.p===pid)
      if(!list.some(e=>cmd.ids?.includes(e.id)))return
      if(cmd.append){added=true;return}
      const job=cmd.kind==='build'||cmd.kind==='target'&&!enemy
      state=job&&list.every(e=>hands.has(e.type))?'work':''
      since=performance.now()
    }
  }
}

// Only the battlefield canvas owns these pointers. Buttons, the minimap,
// chat and the desktop bindings keep their existing input paths.
export function touchGestures({
  map,listen,mapPos,world,pan,zoom,field,dragbox,mine,unit,spriteSize,
  mode,ui,lineBuild,click,at,rallyEligible,goTo,pid,point,
  wallPoint=q=>world.point(q.x,q.y),keepStart=()=>{},lineSlop=()=>16,
  shift=()=>false,blocked=()=>false,intent=()=>'',closeMenu=()=>false
}){
  const fingers=new Map()
  let gesture,pinch
  const inside=q=>q.x>=0&&q.y>=0&&q.x<map.clientWidth&&q.y<map.clientHeight
  const span=()=>{
    const [a,b]=fingers.values()
    return {x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.max(12,Math.hypot(a.x-b.x,a.y-b.y))}
  }
  function clearPreview(){
    gesture=null
    ui.wallStart=null
    dragbox.hidden=true
    point(null)
  }
  // A pinch, a panel or the system can end a line before the finger lifts.
  // Its start stays put. A stray first finger of a pinch leaves no mark.
  function holdLine(ev){
    if(gesture?.moved&&gesture.line&&ev.timeStamp-gesture.when>=180)keepStart(gesture.from)
  }
  function cancel(){
    if(!fingers.size)return
    fingers.clear()
    pinch=null
    field.reset()
    clearPreview()
  }
  function down(ev){
    const q=mapPos(ev)
    map.setPointerCapture(ev.pointerId)
    fingers.set(ev.pointerId,q)
    if(fingers.size>1){
      field.reset()
      holdLine(ev)
      clearPreview()
      pinch=span()
      return
    }
    const tool=mode()
    const line=tool==='build'&&lineBuild(ui.build)
    const aim=tool==='build'||tool==='power'||tool==='spell'
    gesture={tool,build:ui.build,start:q,when:ev.timeStamp,line,aim,moved:false,from:line?wallPoint(q):null}
    point(q)
  }
  function move(ev){
    const prev=fingers.get(ev.pointerId)
    if(!prev)return
    const q=mapPos(ev)
    if(q.x===prev.x&&q.y===prev.y)return
    fingers.set(ev.pointerId,q)
    if(!gesture){
      // After a pinch the remaining finger can keep panning, never tap.
      if(fingers.size===1){pan(prev.x-q.x,prev.y-q.y);return}
      const next=span()
      // Zoom at the OLD midpoint, then translate it to the new midpoint
      // using the new scale. The terrain stays attached to both fingers.
      zoom(next.d/pinch.d,pinch.x,pinch.y)
      pan(pinch.x-next.x,pinch.y-next.y)
      pinch=next
      return
    }
    const {start,tool,line,aim,moved}=gesture
    if(!moved){
      // A tap picks one end of a wall, so allow a finger to roll further.
      if(Math.hypot(q.x-start.x,q.y-start.y)<(line?lineSlop():9))return
      gesture.moved=true
      field.reset()
      if(line&&!ui.wallAnchor)ui.wallStart=gesture.from
    }
    point(aim&&inside(q)?q:null)
    if(tool==='box'){
      dragbox.hidden=false
      Object.assign(dragbox.style,{
        left:Math.min(q.x,start.x)+'px',top:Math.min(q.y,start.y)+'px',
        width:Math.abs(q.x-start.x)+'px',height:Math.abs(q.y-start.y)+'px'
      })
    }else if(!aim){
      const from=moved?prev:start
      pan(from.x-q.x,from.y-q.y)
    }
  }
  function boxed(a,b){
    const left=Math.min(a.x,b.x)-5,right=Math.max(a.x,b.x)+5
    const top=Math.min(a.y,b.y)-5,bottom=Math.max(a.y,b.y)
    return mine().filter(e=>{
      if(!unit(e))return false
      const loc=world.screen(e.x,e.y)
      return loc.x>=left&&loc.x<=right&&loc.y>=top&&
        loc.y<=bottom+world.camera.zoom*spriteSize(e).height
    })
  }
  // Enlarge small units only for selection. Hit testing against the drawn
  // scene respects fog, and a near miss can never trigger an attack.
  function nearby(q){
    for(const [dx,dy] of [[0,-8],[0,8],[-8,0],[8,0]]){
      const e=world.hit(q.x+dx,q.y+dy)
      if(e?.p===pid&&unit(e))return e
    }
    return null
  }
  function finish(q,ev){
    const {tool,build,start,moved,aim,when,line}=gesture
    if(tool!==mode()||build!==ui.build)return
    const input={pointerType:'touch',button:0,shiftKey:!!(shift()||ev.shiftKey)}
    // Queue adds orders, never units. Picking somebody else starts fresh.
    const pick={...input,shiftKey:!!ev.shiftKey}
    if(tool==='box'&&moved){field.box(boxed(start,q),pick);return}
    // The preview waits under the first touch until the finger clearly moves.
    if(line&&!moved)q=start
    if(!inside(q)){holdLine(ev);return}
    if(moved&&!aim)return
    // Pointer capture keeps reporting the canvas after sliding onto the
    // minimap or an overlaid button. Do not build or cast underneath it.
    if(moved&&map.ownerDocument&&map.ownerDocument.elementFromPoint(ev.clientX,ev.clientY)!==map){holdLine(ev);return}
    if(tool&&tool!=='box'){click(q,input);return}
    // A tap beside the open building menu puts the menu away.
    if(closeMenu())return
    const target=world.hit(q.x,q.y),own=target?.p===pid
    // Hold to inspect an enemy, select a farm instead of harvesting it,
    // or clear selection on empty ground without moving your army.
    if(tool==='box'||ev.timeStamp-when>=450){
      field.click(target||nearby(q),pick)
      return
    }
    const selected=at(),done=intent()
    // Everybody has their orders, so this tap leaves them to it. Villagers
    // can still be handed another job. A sound Town Center would only shelter
    // them, and here the player is more likely after the building itself.
    const leave=done==='queue'||done&&(!target||own&&target.type==='keep'&&target.hp>=target.maxHp)
    if(leave){
      const near=own?target:nearby(q)
      field.click(own||!selected.includes(near)?near:null,pick)
      return
    }
    if(own&&unit(target)){field.click(target,pick);return}
    if(!selected.some(e=>e.p===pid&&unit(e))){
      const near=!target&&nearby(q)
      if(near){field.click(near,pick);return}
      // Open ground lets go of a building. Its rally point only moves to
      // something worth collecting, or with the Rally button.
      const barren=!target||target.type==='wood'
      if(!barren&&target.p<0&&selected.some(rallyEligible)){
        field.reset()
        goTo(world.point(q.x,q.y),target,false,false)
        return
      }
      if(barren&&selected.some(e=>e.p===pid)){field.click(null,pick);return}
    }
    // Use the same contextual commands, validation and Shift queues as PC.
    click(q,input)
  }
  function up(ev){
    if(!fingers.has(ev.pointerId))return
    // Some devices coalesce a short swipe into down/up with no move.
    if(gesture)move(ev)
    fingers.delete(ev.pointerId)
    if(fingers.size){pinch=fingers.size>1?span():null;return}
    try{if(gesture)finish(mapPos(ev),ev)}
    finally{pinch=null;clearPreview()}
  }
  function on(type,fn){
    listen(map,type,ev=>{
      if(ev.pointerType!=='touch')return
      ev.stopImmediatePropagation()
      if(ev.cancelable)ev.preventDefault()
      if(blocked()){cancel();return}
      fn(ev)
    },{passive:false})
  }
  on('pointerdown',down)
  on('pointermove',move)
  on('pointerup',up)
  on('pointercancel',ev=>{holdLine(ev);cancel()})
  on('lostpointercapture',ev=>{if(fingers.has(ev.pointerId)){holdLine(ev);cancel()}})
  return {cancel,active:()=>fingers.size>0}
}
