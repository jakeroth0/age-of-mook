import {QUEUE_LIMIT} from './queue-limit.js'
import {queueStacks,stackText,queueSummary} from './queue-view.js'
import {I} from './icons.js'
import {RESEARCH} from './paths.js'
import {isLandmark} from './landmarks.js'
import {schoolTime,TYPES} from './sim.js'
import {davisTrainingRate} from './davis.js'

const categories=[
  ['military','Swords','Military production'],['economy','Wheat','Economy buildings'],
  ['tech','Anvil','Research buildings'],['landmarks','Crown','Landmarks and Town Centers']
]
const studyIcon={
  veteranSpear:'Sword',veteranArcher:'BowArrow',veteranRider:'Navigation',torsion:'Target',
  forged:'Swords',flights:'Crosshair',rings:'ShieldHalf',padding:'Shield',husbandry:'Wheat',charter:'Coins'
}
const studySlots=['A','S','D','Z','X','C']

// Keep technologies in their original squares after completing a study.
// A mixed selection still has access to the full tree from the book button.
export function siteStudies(type,faction){
  const items=Object.keys(RESEARCH).filter(id=>{
    const tech=RESEARCH[id]
    return tech.building===type&&(!tech.faction||tech.faction===faction)
  })
  const slots=studySlots.filter(k=>k!=='Z'||type!=='workshop'||faction!=='josh')
  return Object.fromEntries(items.slice(0,slots.length).map((id,i)=>[slots[i],id]))
}

// Project accepted local orders onto the queue until the relay confirms them.
// This prevents fast hotkey taps from all picking the same empty barracks.
export function distributeTraining(eligible,count,pending=[]){
  const sites=eligible.map(e=>({
    id:e.id,n:e.queue.length+pending.filter(o=>o.kind==='train'&&o.id===e.id).length,
    time:e.queue.reduce((sum,job)=>sum+job.left,0)
  }))
  const result=[]
  for(let i=0;i<count;i++){
    sites.sort((a,b)=>a.n-b.n||a.time-b.time||a.id-b.id)
    if(!sites.length||sites[0].n>=QUEUE_LIMIT)break
    result.push(sites[0].id)
    sites[0].n++
  }
  return result
}

export function buildingPanel({board,orders,listen,select,at,binding,gridKey,esc,miniature,draw,queueName,player,label,cancelLast,showQueue,pickArmy}){
  const strip=board.querySelector('#site-switch')
  let keys
  // Army choices stay in the strip for every selection. The building
  // categories join them while one of your buildings is selected.
  function navigation(e,army=''){
    strip.hidden=!e&&!army
    board.classList.toggle('has-strip',!strip.hidden)
    if(strip.hidden)return
    strip.classList.toggle('with-sites',!!e)
    const html=(e?sites(e):'')+army
    // Do not replace the clicked element between presses of a double-click.
    if(strip.dataset.view!==html){strip.innerHTML=html;strip.dataset.view=html}
  }
  function sites(e){
    const type=isLandmark(e.type)?'landmark':e.type
    const shortcuts=categories.map(([id,icon,name])=>{
      const key=binding(id)
      const tip=esc(name+' · Select all. Shift-click adds to the selection. Double-click to center.')
      return '<button data-category="'+id+'" data-tip="'+tip+'" aria-label="'+tip+'">'+I(icon)+
        (key==='Unbound'?'':'<kbd>'+esc(key)+'</kbd>')+'</button>'
    }).join('')
    const all='Select all matching '+esc(label(e))+' buildings. Shift-click adds them.'
    const tabs='<button data-step="prev" aria-label="Previous selection" data-tip="Previous selection · Shift + Tab">'+I('ChevronLeft')+'</button>'+
      '<button data-step="next" aria-label="Next selection" data-tip="Next building or type · Tab">'+I('ChevronRight')+'<kbd>Tab</kbd></button>'
    return shortcuts+'<button data-matching="'+esc(type)+'" data-tip="'+all+'" aria-label="'+all+'">All</button>'+tabs
  }
  listen(strip,'click',ev=>{
    const b=ev.target.closest('button')
    if(!b||!keys)return
    if(b.dataset.army){pickArmy(b.dataset.army,ev.shiftKey);return}
    if(b.dataset.category)keys.selectCategory(b.dataset.category,ev.shiftKey)
    else if(b.dataset.matching)keys.selectType(b.dataset.matching,ev.shiftKey)
    else keys.tab(b.dataset.step==='prev'||ev.shiftKey)
  })
  listen(orders,'click',ev=>{
    if(ev.target.closest('[data-all-orders]')){showQueue();return}
    const cancel=ev.target.closest('[data-cancel-last]')
    if(cancel){
      const site=at().find(b=>b.id===Number(cancel.dataset.cancelLast))
      if(site?.p===player.id&&site.queue?.length)cancelLast(site.id)
      return
    }
    const chip=ev.target.closest('[data-producer]')
    if(!chip)return
    const list=at(),site=list.find(b=>b.id===Number(chip.dataset.producer))
    if(!site||site.p!==player.id)return
    const stack=ev.target.closest('[data-stack]')
    if(stack&&(ev.ctrlKey||ev.metaKey)&&site.type!=='school'){
      cancelLast(site.id,stack.dataset.stack)
      return
    }
    if(ev.target.closest('.more-jobs')){showQueue();return}
    select(ev.shiftKey?list.filter(b=>b!==site):[site],false,!ev.shiftKey)
  })
  function panel({site,buttons,study}){
    const tech=Object.entries(siteStudies(site.type,player.faction)).map(([slot,id])=>
      study(id,slot,gridKey(slot),I(studyIcon[id]||'Sparkles'))).join('')
    return '<div class="site-panel"><div class="site-grid">'+buttons+tech+'</div>'+
      '<section class="site-line" aria-label="Selected production"><header><b>Queue</b><button data-all-orders data-tip="See the full production queue" aria-label="See the full production queue"><span></span>'+I('List')+'</button></header>'+
      '<div class="site-list"></div><footer></footer></section></div>'
  }
  function producerRow(site,index,multiple){
    const school=site.type==='school'
    const jobs=school?[{type:site.autoType}]:site.queue
    const stacks=queueStacks(jobs,queueName)
    const title=stacks.length?stackText(stacks[0]):(multiple?label(site):'Idle')
    const tip=esc(label(site)+' · '+(queueSummary(stacks)||'Idle')+' · Click to focus. Shift-click to remove from selection.')
    const max=multiple?4:5
    const visible=stacks.length>max?max-1:max
    let slots=stacks.slice(0,visible).map(stack=>{
      const type=stack.type
      const icon=RESEARCH[type]?I(studyIcon[type]||'Anvil'):miniature(type)
      const help=esc(stackText(stack)+' · '+label(site)+(school?' · Automatic':' · Ctrl + click to cancel newest matching order'))
      return '<i data-stack="'+type+'" data-count="'+stack.count+'" data-tip="'+help+'">'+icon+
        (stack.count>1?'<b>'+stack.count+'</b>':'')+'</i>'
    }).join('')
    if(stacks.length>visible){
      const more=stacks.slice(visible).reduce((sum,s)=>sum+s.count,0)
      slots+='<i class="more-jobs" data-tip="View all orders">+'+more+'</i>'
    }
    let cancel=''
    if(!school&&jobs.length){
      const auto=site.type==='keep'&&player.faction==='salmon'
      const hint=esc('Cancel last · '+queueName(jobs.at(-1))+' at '+label(site)+'. Refunds its cost.'+
        (auto?' Also turns off Auto villagers.':''))
      cancel='<button type="button" data-cancel-last="'+site.id+'" data-tip="'+hint+
        '" aria-label="'+hint+'">'+I('X')+'<span>Cancel last</span></button>'
    }
    return '<div class="production-row"><button type="button" data-producer="'+site.id+'" data-tip="'+tip+'" aria-label="'+tip+'">'+
      '<span class="production-head">'+(multiple?'<b>'+(index+1)+'</b>':'')+
      '<span>'+esc(title)+'</span><strong></strong></span>'+
      '<span class="production-slots" aria-hidden="true">'+slots+(school?I('Infinity')+' Auto':'')+'</span>'+
      '</button>'+cancel+'</div>'
  }
  function update(sites){
    const line=orders.querySelector('.site-line')
    if(!line)return
    const list=line.querySelector('.site-list')
    const stamp=sites.map(e=>[e.id,e.autoType,...e.queue.map(q=>q.type+':'+(q.branch??''))].join('.')).join('/')
    if(list.dataset.stamp!==stamp){
      list.dataset.stamp=stamp
      const multiple=sites.length>1
      const paid=sites.filter(b=>b.type!=='school')
      const count=paid.reduce((n,b)=>n+b.queue.length,0)
      line.querySelector('header b').textContent=multiple?sites.length+' sites':'Queue'
      line.querySelector('header span').textContent=paid.length?count+' / '+QUEUE_LIMIT*paid.length:'Auto'
      const key=binding('production')
      line.querySelector('[data-all-orders]').dataset.tip='All production orders'+(key==='Unbound'?'':' · '+key)
      const batch=orders.querySelector('[data-train]:not([data-auto])')
      const footer=line.querySelector('footer')
      footer.hidden=multiple||count>0
      footer.textContent=batch?'Shift to train up to 5':paid.length?'Choose research':'Reselect to pause or resume'
      list.innerHTML=sites.map((site,i)=>producerRow(site,i,multiple)).join('')
      for(const cv of list.querySelectorAll('canvas[data-sprite]'))draw(cv,cv.dataset.sprite,player)
    }
    sites.forEach((site,i)=>{
      const row=list.children[i],job=site.queue[0],school=site.type==='school'
      const left=school?site.autoLeft:job?.left??0,total=school?schoolTime(site.autoType):job?.total
      const rate=player.twins&&job&&TYPES[job.type].kind==='unit'?davisTrainingRate(player):1
      const seconds=Math.ceil(left/(10*(rate+(player.productionBonus||0)/100)))
      const full=player.pop+(school?player.reserved:0)>=player.cap
      const state=site.paused?'Paused':site.stun?'Stunned':!job&&!school?'':full&&(school||!left)?(player.cap>=200?'Pop full':'Housing'):left?seconds+'s':'Blocked'
      row.classList.toggle('stalled',!!state&&!/^\d+s$/.test(state))
      const timer=row.querySelector('strong')
      if(timer.textContent!==state)timer.textContent=state
      if(total)row.style.setProperty('--progress',100*(1-left/total)+'%')
    })
  }
  return {navigation,panel,update,bind(callbacks){keys=callbacks}}
}
