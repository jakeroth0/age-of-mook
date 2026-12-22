// A touch presentation for the browser edition. All commands go through
// the same field actions, control groups and selection paths as a mouse.
export const touchLayout=()=>!!globalThis.mookBrowser&&
  matchMedia('(pointer: coarse), (hover: none) and (max-width: 1024px)').matches

export function touchPlans(available){
  return ['house','farm','mill','mine','barracks','tower','palisade','gate','school',
    'range','stable','blacksmith','market','wall','stonegate','monastery','workshop',
    'castle','monument'].filter(available)
}

export function touchHud({board,listen,I,notice,queue,chooseVillager,selectIdle,clear,at,order}){
  const get=s=>board.querySelector(s),field=get('.fieldview'),left=get('.shortcuts'),orders=get('#orders')
  if(!document.getElementById('touch-sheet')){
    const css=document.createElement('link')
    css.rel='stylesheet';css.id='touch-sheet';css.href='/game/touch.css'
    document.head.append(css)
  }
  const make=(id,icon,label,action)=>{
    const b=document.createElement('button')
    b.id=id;b.type='button';b.innerHTML=I(icon)+'<span>'+label+'</span>'
    if(action)listen(b,'click',action)
    return b
  }
  const right=document.createElement('div'),more=document.createElement('section')
  right.className='touch-tools'
  more.id='touch-utilities'
  more.setAttribute('aria-label','More controls')
  more.hidden=true
  field.append(right,more)
  // A non-blocking introduction on the first match only. It never takes
  // pointer input or delays an invited player.
  try{
    if(localStorage.getItem('aom.touchIntro')!=='seen'){
      const first=document.createElement('div')
      first.className='touch-intro'
      first.textContent='Tap a unit, then a target. Drag to pan or pinch to zoom.'
      field.append(first)
      const done=()=>first.remove()
      listen(first,'animationend',done)
      listen(board,'pointerdown',done,{capture:true,once:true})
      localStorage.setItem('aom.touchIntro','seen')
    }
  }catch{}
  let group,groups={},batch=false
  const toggle=show=>{
    more.hidden=!show
    extra.setAttribute('aria-expanded',String(show))
    if(show)for(const b of more.querySelectorAll('[data-save]')){
      const n=groups[b.dataset.save]?.length||0
      b.textContent=(n?'Replace ':'Save ')+b.dataset.save
      b.disabled=!at().length
      const recall=more.querySelector('[data-recall="'+b.dataset.save+'"]')
      recall.textContent='Group '+b.dataset.save+(n?' · '+n:'')
      recall.disabled=!n
    }
  }
  const extra=make('touch-more','Menu','More',()=>toggle(more.hidden))
  extra.setAttribute('aria-controls',more.id)
  extra.setAttribute('aria-expanded','false')
  const append=make('touch-queue','List','Queue',()=>{
    const next=append.getAttribute('aria-pressed')!=='true'
    if(batch){
      batchMode(next)
      notice(next?'Train up to five per tap':'Train one per tap',1500)
    }else if(queue(next))notice('Orders queued · Tap the map to let go',3000)
    else notice(next?'Queue on · Add orders, then Queue again':'Queue off',next?2400:1500)
  })
  function batchMode(value){append.setAttribute('aria-pressed',String(value))}
  right.append(get('#box'),append,extra)
  const vil=make('touch-vil','Hammer','Villager',chooseVillager)
  left.prepend(get('#home'),vil)
  // The whole army is one tap away at every moment of a match. It sits in the
  // corner by the right thumb, clear of the side rails and the command panel.
  const muster=get('#army')
  muster.dataset.army='all'
  muster.insertAdjacentHTML('beforeend','<b></b>')
  field.append(muster)
  // One tap lets go of whatever is selected, right above the Army button.
  const drop=make('touch-drop','X','Deselect',clear)
  drop.hidden=true
  field.append(drop)
  // Aim the next tap on the field or minimap. Tap again to put it away.
  const main=document.createElement('div')
  main.id='army-main'
  main.setAttribute('role','group')
  main.setAttribute('aria-label','Army orders')
  const aims={attackMove:make('army-attack','Swords','Attack',()=>order('attackMove')),
    move:make('army-move','Navigation','Move',()=>order('move'))}
  main.append(aims.attackMove,aims.move)
  get('.bottombar').append(main)
  get('#home span').textContent='Town'
  get('#box span').textContent='Select'
  more.innerHTML='<header>More controls<button type="button" aria-label="Close controls">'+I('X')+'</button></header>'+
    '<div class="touch-helpers"></div><div class="touch-utility-grid"></div><div class="touch-squads">'+
    [1,2,3].map(d=>'<div><button data-recall="'+d+'"></button><button data-save="'+d+'"></button></div>').join('')+
    '</div><details><summary>Touch guide</summary><p>Tap a unit, then its destination, resource or enemy. Tap ✕ Deselect to let go. Double-tap to select the same type. Hold to inspect.</p>'+
    '<p>Tap Army for every soldier, or tap one soldier and pick a type. Then tap Attack or Move and choose a spot on the field or minimap. Tap Army again to go to them.</p>'+
    '<p>Drag to pan. Pinch to zoom. Choose Select and drag a box to group troops. Draw a wall with one finger, or tap where it starts and where it ends.</p>'+
    '<p>Turn on Queue and tap several stops or building sites in order. Turn it off when you are done, and the next tap on the map lets go. Villagers with a building or a resource to work on stay on the job in the same way.</p>'+
    '<p>The assistant suggests a good next move at the bottom of the field. Tap it and it is done, or tap ✕ to skip it. Auto-help trains villagers, adds houses and finds work for idle hands. Your own orders always come first. Switch either one on or off above.</p>'+
    '<p>Tap a building to train, with ×5 for batches. Tap Rally and then the map to choose where new units go, or tap a resource. Open ground lets go of the building. Tap the minimap to travel, or use two fingers to move the camera while placing a building.</p>'+
    '<p>Now and then a taunt appears above the chat button. Tap it to send it to everyone. The chat settings can turn it off.</p></details>'
  const utility=get('.touch-utility-grid')
  utility.append(get('#worker-total'),make('touch-idle-all','Pickaxe','All idle',selectIdle),
    get('#production-toggle'),get('#tree'),get('#atlas'),get('#deeds'),
    make('touch-clear','X','Clear',clear),get('#learn'),get('#sound'))
  get('.touch-helpers').append(...board.querySelectorAll('.topstrip [data-helper]'))
  listen(more,'click',ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    const {save,recall}=b.dataset
    if(save||recall)group?.(save||recall,!!save,false)
    toggle(false)
  })
  listen(board,'pointerdown',ev=>{
    if(!more.hidden&&!more.contains(ev.target)&&!extra.contains(ev.target)){
      toggle(false)
      if(ev.target===get('#mapview')){ev.stopPropagation();ev.preventDefault()}
    }
  },{capture:true})
  const next=make('touch-next','ChevronRight','More orders',()=>{
    orders.scrollBy({left:Math.max(72,orders.clientWidth-72),behavior:'smooth'})
  })
  get('.bottombar').append(next)
  function scroll(){
    const more=orders.scrollWidth-orders.clientWidth>4&&!board.classList.contains('catalog')
    next.hidden=!more
    if(more){
      const end=orders.scrollLeft>=orders.scrollWidth-orders.clientWidth-4
      next.classList.toggle('restart',end)
      next.setAttribute('aria-label',end?'First orders':'More orders')
    }
  }
  listen(next,'click',ev=>{
    if(!next.classList.contains('restart'))return
    ev.stopImmediatePropagation()
    orders.scrollTo({left:0,behavior:'smooth'})
  },{capture:true})
  listen(orders,'scroll',scroll,{passive:true})
  function fit(){
    if(!board.isConnected||board.classList.contains('catalog'))return
    next.hidden=true
    const count=orders.querySelectorAll('.cmd').length
    // Show all five army cards before the first swipe, even on a small phone.
    const least=orders.querySelector('.army-card')?5:1
    const width=orders.clientWidth
    const overflow=count*70-4>width
    next.hidden=!overflow
    const row=orders.clientWidth+4
    const cols=Math.max(least,Math.floor(row/70))
    orders.style.setProperty('--card-w',Math.floor(row/cols)-4+'px')
    scroll()
  }
  listen(window,'resize',()=>requestAnimationFrame(fit))
  // Buttons are reused across selections. Keep each choice readable without
  // a mouse hover, even if the same unit has a much longer clan-specific name.
  function update({catalog,mode,queued,selected,unit,producer,army,steady}){
    board.classList.toggle('army-panel',!!army)
    drop.hidden=!selected
    for(const [id,b] of Object.entries(aims))b.setAttribute('aria-pressed',String(mode===id))
    board.classList.toggle('catalog',catalog)
    board.classList.toggle('targeting',!!mode)
    if(batch!==producer){batch=producer;batchMode(false)}
    // Keep its place while idle, so the buttons around it never move.
    append.disabled=!(unit||batch)
    append.querySelector('span').textContent=batch?'×5':'Queue'
    append.setAttribute('aria-label',batch?'Train up to five per tap':'Queue orders')
    if(!batch)batchMode(queued)
    if(catalog)toggle(false)
    if(steady)return
    for(const label of orders.querySelectorAll('.cmd > span[data-compact]')){
      // A bare "Cancel" beside a building looks like the way out of it.
      if(label.parentNode.dataset.act!=='undo')label.textContent=label.dataset.compact
      delete label.dataset.compact
    }
    if(catalog){
      for(const [type,name] of [['workshop','Workshop'],['blacksmith','Blacksmith'],['range','Range']]){
        const title=orders.querySelector('[data-type="'+type+'"] span')
        if(title)title.textContent=name
      }
    }

    orders.scrollLeft=orders.scrollTop=0
    requestAnimationFrame(fit)
  }
  return {
    update,
    setQueued(value){if(!batch)batchMode(value)},
    fresh:()=>batchMode(false),
    // Light up the way out once a queue is complete.
    finished(on){if(drop.classList.contains('ready')!==on)drop.classList.toggle('ready',on)},
    open:()=>!more.hidden,
    trainBatch:()=>batch&&append.getAttribute('aria-pressed')==='true',
    groups(list,choose){groups=list;group=choose}
  }
}
