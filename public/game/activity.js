// Read-only HUD. Local notifications never enter the simulation or LAN replay.
import {TYPES,schoolTime} from './sim.js'
import {ageFor} from './progression.js'
import {I} from './icons.js'

const numerals=['','I','II','III','IV']
const jobKind=job=>ageFor[job.type]?'Age '+numerals[ageFor[job.type]]:TYPES[job.type].kind==='upgrade'?'Research':'Training'

// Keep each building separate, including identical producers. A Military School
// owns a repeating timer instead of a paid queue, and can stall at population cap.
export function productionRows(g,pid,name) {
  const p=g.players[pid],rows=[]
  if(p.dead||g.winner!==null)return rows
  for(const site of g.entities){
    if(site.p!==pid||site.hp<=0||site.progress!==1)continue
    const school=site.type==='school'
    const jobs=school?[{type:site.autoType,left:site.autoLeft,total:schoolTime(site.autoType)}]:site.queue
    if(!jobs?.length)continue
    const job=jobs[0]
    const state=site.stun>0?'Stunned':school&&site.paused?'Paused':
      school&&p.pop+p.reserved>=p.cap?'Pop full':
      job.left===0?(p.pop>=p.cap?'Pop full':'Exit blocked'):
      Math.ceil(job.left/(10*(1+(p.productionBonus||0)/100)))+'s'
    rows.push({
      id:site.id,building:TYPES[site.type].name,type:job.type,kind:school?'Auto':jobKind(job),
      jobs:jobs.map(j=>ageFor[j.type]?jobKind(j)+' · '+name(j):name(j)),
      state,progress:Math.round(100*(1-job.left/job.total))
    })
  }
  return rows
}

const jobIcons={
  worker:'Pickaxe',scout:'Compass',monk:'Sparkles',trader:'Coins',spear:'Sword',rider:'Swords',
  archer:'BowArrow',crossbow:'Crosshair',guard:'Shield',siege:'Target',ram:'Hammer',behemoth:'Skull'
}
const setText=(el,t)=>{if(el.textContent!==t)el.textContent=t}

// One running job per producer. Orders waiting behind the visible jobs
// contribute to the overflow count, never to a second running timer.
function workStrip(strip,listen,focusSite,showQueue){
  const slots=[0,1].map(()=>{
    const button=document.createElement('button')
    button.className='work-job'
    button.hidden=true
    button.innerHTML='<span></span><strong></strong><small></small><i></i>'
    strip.append(button)
    listen(button,'click',()=>focusSite(button.dataset.site))
    return button
  })
  const more=document.createElement('button')
  more.className='work-more'
  more.hidden=true
  more.setAttribute('aria-controls','production-list')
  more.setAttribute('aria-expanded','false')
  strip.append(more)
  listen(more,'click',showQueue)
  function update(rows,count){
    for(const [i,button] of slots.entries()){
      const row=rows[i]
      if(!row){
        if(!button.hidden)button.hidden=true
        continue
      }
      if(button.hidden)button.hidden=false
      if(button.dataset.site!==String(row.id))button.dataset.site=row.id
      const [symbol,title,timer,progress]=button.children
      if(button.dataset.job!==row.type){
        button.dataset.job=row.type
        symbol.innerHTML=I(jobIcons[row.type]||(ageFor[row.type]?'Castle':'Anvil'))
        button.classList.toggle('work-study',TYPES[row.type].kind==='upgrade')
      }
      setText(title,row.jobs[0])
      if(timer.textContent!==row.state){
        timer.textContent=row.state
        button.classList.toggle('work-stalled',!/^\d+s$/.test(row.state))
      }
      const done=row.progress+'%'
      if(progress.style.width!==done)progress.style.width=done
      const tip='Go to '+row.building+' · '+row.jobs.join(' → ')
      if(button.dataset.tip!==tip)button.dataset.tip=tip
      const label='Go to '+row.building+', '+row.jobs[0]+', '+row.state
      if(button.getAttribute('aria-label')!==label)button.setAttribute('aria-label',label)
    }
    const remaining=count-Math.min(rows.length,slots.length)
    const hide=remaining===0
    if(more.hidden!==hide)more.hidden=hide
    if(remaining&&more.textContent!=='+'+remaining){
      more.textContent='+'+remaining
      more.dataset.tip='View production queue · '+remaining+' more '+(remaining===1?'job':'jobs')
      more.setAttribute('aria-label',more.dataset.tip)
    }
  }
  return {more,update}
}

function targetName(e){
  if(e.type==='keep')return ['Town Center',5]
  if(e.type==='worker'){
    const res=e.order?.kind==='gather'&&e.order.resource
    return [res==='gold'?'Gold miners':res==='stone'?'Stone miners':res==='wood'?'Woodcutters':
      e.order?.source==='farm'?'Farmers':'Villagers',4]
  }
  if(e.type==='trader'||e.type==='monk')return [TYPES[e.type].name,3]
  if(TYPES[e.type]?.kind==='building')return [TYPES[e.type].name,2]
  return ['Army',1]
}

// Group damage around a fixed initial location so a fast-moving skirmish
// cannot pull a marker from one end of the map to the other. Never inspect
// attackers or opponents' orders. Local death effects catch one-hit kills.
export function raidTracker(){
  const seen=new WeakMap()
  let alerts=[],serial=0,lastSound=-Infinity
  return (g,pid,signal)=>{
    if(g.players[pid].dead||g.winner!==null){alerts=[];return alerts}
    alerts=alerts.filter(row=>g.tick-row.tick<70)
    function record(e,tick){
      if(!Number.isInteger(tick)||g.tick-tick>8||tick>g.tick||seen.get(e)===tick)return
      seen.set(e,tick)
      const {x,y}=e,[label,priority]=targetName(e.type==='death'?{type:e.eType}:e)
      let row=alerts.find(a=>(x-a.ox)**2+(y-a.oy)**2<=49)
      if(!row){
        row={id:++serial,ox:x,oy:y,priority:0}
        alerts.push(row)
      }
      if(priority>=row.priority||tick-row.marked>=35)Object.assign(row,{x,y,label,priority,marked:tick})
      row.tick=Math.max(row.tick??tick,tick)
    }
    for(const e of g.entities)if(e.p===pid&&e.hurt!=null)record(e,e.hurt)
    for(const fx of g.fx)if(fx.type==='death'&&fx.p===pid)record(fx,fx.tick)
    alerts.sort((a,b)=>b.tick-a.tick||b.priority-a.priority||b.id-a.id)
    alerts.length=Math.min(alerts.length,3)
    // Announce after grouping so the audio event uses the same location as
    // the latest-raid shortcut, even when several units were hit this tick.
    const first=alerts[0]
    if(first&&g.tick-first.tick<=8&&first.tick-(first.announced??-Infinity)>=120&&g.tick-lastSound>=25){
      lastSound=first.announced=g.tick
      signal({x:first.x,y:first.y})
    }
    return alerts
  }
}

export function battleActivity({g,pid,board,mini,listen,select,center,queueName,signal,binding,reset,selection}){
  const field=board.querySelector('.fieldview'),bar=board.querySelector('.shortcuts')
  const toggle=document.createElement('button')
  toggle.id='production-toggle'
  toggle.setAttribute('aria-expanded','false')
  toggle.setAttribute('aria-controls','production-list')
  toggle.innerHTML=I('List')+'<span>Queue <b></b></span><kbd></kbd>'
  bar.append(toggle)
  const panel=document.createElement('section')
  panel.id='production-list'
  panel.hidden=true
  panel.setAttribute('aria-label','Production queue')
  panel.innerHTML='<header>Production<button aria-label="Close production queue">'+I('X')+'</button></header>'+
    '<p>Train units or start research to see progress here.</p><div></div>'
  const list=panel.querySelector('div'),empty=panel.querySelector('p')
  const tray=document.createElement('div')
  tray.className='raid-tray'
  tray.setAttribute('aria-live','polite')
  const pulses=document.createElement('div')
  pulses.className='raid-map'
  pulses.setAttribute('aria-hidden','true')
  mini.parentElement.append(pulses)
  field.append(panel,tray)

  const raids=raidTracker(),sites=new Map(),markers=new Map()
  const strip=board.querySelector('#work-strip')
  const work=strip&&workStrip(strip,listen,focusSite,showQueue)
  let alerts=[],lastMode,lastSelection
  function align(){
    if(!panel.hidden)panel.style.left=(bar.offsetLeft+bar.offsetWidth+8)+'px'
  }
  function close(){
    panel.hidden=true
    toggle.setAttribute('aria-expanded','false')
    work?.more.setAttribute('aria-expanded','false')
  }
  function showQueue(){
    if(!panel.hidden)return close()
    if(toggle.hidden)return
    reset?.()
    panel.hidden=false
    toggle.setAttribute('aria-expanded','true')
    work?.more.setAttribute('aria-expanded','true')
    align()
    renderQueue(productionRows(g,pid,queueName))
  }
  listen(window,'resize',align)
  listen(toggle,'click',showQueue)
  listen(panel.querySelector('button'),'click',close)
  listen(board,'pointerdown',ev=>{
    if(!panel.hidden&&!panel.contains(ev.target)&&!toggle.contains(ev.target)&&!work?.more.contains(ev.target))close()
  })
  listen(window,'keydown',e=>{
    if(e.code==='Escape'&&!panel.hidden&&!document.querySelector('dialog[open]')){
      close();e.preventDefault();e.stopImmediatePropagation()
    }
  },{capture:true})
  function focusSite(id){
    const building=g.ids[id]
    if(building?.p===pid&&building.hp>0){close();select([building],false,true)}
  }
  listen(list,'click',ev=>{
    const item=ev.target.closest('[data-site]')
    if(item)focusSite(item.dataset.site)
  })

  function renderQueue(rows){
    empty.hidden=!!rows.length
    const live=new Set(rows.map(row=>row.id))
    for(const [id,node] of sites)if(!live.has(id)){node.remove();sites.delete(id)}
    for(const row of rows){
      let node=sites.get(row.id)
      if(!node){
        node=document.createElement('button')
        node.dataset.site=row.id
        node.innerHTML='<small></small><strong></strong><b></b><i></i><em></em>'
        sites.set(row.id,node)
        list.append(node)
      }
      const [header,title,state,line,next]=node.children
      setText(header,row.building+(row.kind.startsWith('Age ')?'':' · '+row.kind))
      setText(title,row.jobs[0])
      setText(state,row.state)
      setText(next,row.jobs.length>1?'Next · '+row.jobs.slice(1).join(' → '):'')
      line.style.setProperty('--done',row.progress+'%')
      node.title='Go to '+row.building+' · '+row.jobs.join(' → ')
    }
  }

  function renderAlerts(raidKey){
    for(const [id,{button,pulse}] of markers)if(!alerts.some(row=>row.id===id)){
      button.remove();pulse.remove();markers.delete(id)
    }
    for(const row of alerts){
      if(!markers.has(row.id)){
        const button=document.createElement('button'),pulse=document.createElement('i')
        button.className='raid-alert'
        button.innerHTML=I('TriangleAlert')+'<span></span><kbd></kbd>'+I('Crosshair')
        pulse.className='raid-pulse'
        button.onclick=()=>{reset?.();center(row.x,row.y)}
        tray.append(button);pulses.append(pulse)
        markers.set(row.id,{button,pulse})
      }
      const {button,pulse}=markers.get(row.id)
      const label=row.label+' under attack'
      if(button.querySelector('span').textContent!==label){
        button.querySelector('span').textContent=label
      }
      const tip='Go to '+row.label+(raidKey==='Unbound'?'':' · '+raidKey+' for latest raid')
      if(button.title!==tip)button.title=tip
      const latest=alerts[0]===row&&raidKey!=='Unbound'
      const key=button.querySelector('kbd')
      if(key.textContent!==raidKey)key.textContent=raidKey
      key.hidden=!latest
      // Inverse of world.smallMap().miniPoint, inside the same 5px inset.
      pulse.style.left=(80+row.x-row.y)*100/160+'%'
      pulse.style.top=(row.x+row.y)*100/160+'%'
    }
  }

  function update(mode){
    toggle.hidden=g.players[pid].dead||g.winner!==null
    const current=selection?.()
    if(!panel.hidden&&(toggle.hidden||mode&&mode!==lastMode||current!==lastSelection))close()
    lastSelection=current;lastMode=mode
    const rows=productionRows(g,pid,queueName)
    const count=rows.reduce((n,row)=>n+row.jobs.length,0)
    work?.update(rows,count)
    const key=binding('production')
    if(toggle.dataset.count!==String(count)||toggle.dataset.key!==key){
      const bound=key!=='Unbound'
      toggle.dataset.key=key
      toggle.querySelector('kbd').textContent=bound?key:''
      toggle.querySelector('kbd').hidden=!bound
      const shortcut=bound?' ('+key+')':''
      toggle.dataset.tip='View all training and research. Select a row to jump to its building.'+shortcut
      toggle.dataset.count=count
      toggle.querySelector('b').textContent=count
      toggle.setAttribute('aria-label','Production queue, '+count+(count===1?' job':' jobs')+shortcut)
      align()
    }
    if(!panel.hidden)renderQueue(rows)
    alerts=raids(g,pid,signal)
    renderAlerts(binding('raid'))
  }
  update.toggle=showQueue
  update.latest=()=>{
    if(!alerts.length)return
    if(!panel.hidden)close()
    return {x:alerts[0].x,y:alerts[0].y}
  }
  return update
}
