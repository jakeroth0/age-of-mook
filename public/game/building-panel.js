import {I} from './icons.js'
import {RESEARCH} from './paths.js'
import {isLandmark} from './landmarks.js'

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
    if(!sites.length||sites[0].n>=6)break
    result.push(sites[0].id)
    sites[0].n++
  }
  return result
}

export function buildingPanel({board,orders,listen,select,at,binding,gridKey,esc,miniature,draw,queueName,player,label}){
  const strip=board.querySelector('#site-switch')
  let keys
  function navigation(e){
    if(!e){strip.hidden=true;return}
    strip.hidden=false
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
    const html=shortcuts+'<button data-matching="'+esc(type)+'" data-tip="'+all+'" aria-label="'+all+'">All</button>'+tabs
    // Do not replace the clicked element between presses of a double-click.
    if(strip.dataset.view!==html){strip.innerHTML=html;strip.dataset.view=html}
  }
  listen(strip,'click',ev=>{
    const b=ev.target.closest('button')
    if(!b||!keys)return
    if(b.dataset.category)keys.selectCategory(b.dataset.category,ev.shiftKey)
    else if(b.dataset.matching)keys.selectType(b.dataset.matching,ev.shiftKey)
    else keys.tab(b.dataset.step==='prev'||ev.shiftKey)
  })
  listen(orders,'click',ev=>{
    const chip=ev.target.closest('[data-producer]')
    if(!chip)return
    const list=at(),site=list.find(b=>b.id===Number(chip.dataset.producer))
    if(site&&site.p===player.id)select(ev.shiftKey?list.filter(b=>b!==site):[site],false,!ev.shiftKey)
  })
  function panel({site,buttons,study}){
    const tech=Object.entries(siteStudies(site.type,player.faction)).map(([slot,id])=>
      study(id,slot,gridKey(slot),I(studyIcon[id]||'Sparkles'))).join('')
    return '<div class="site-panel"><div class="site-grid">'+buttons+tech+'</div>'+
      '<section class="site-line" aria-label="Selected production"><header><b></b><span></span></header>'+
      '<div class="site-list"></div><footer></footer></section></div>'
  }
  function update(sites){
    const line=orders.querySelector('.site-line')
    if(!line)return
    const list=line.querySelector('.site-list')
    const stamp=sites.map(e=>[e.id,e.autoType,e.paused,...e.queue.map(q=>q.type)].join('.')).join('/')
    if(list.dataset.stamp!==stamp){
      list.dataset.stamp=stamp
      const paid=sites.filter(b=>b.type!=='school')
      const count=paid.reduce((n,b)=>n+b.queue.length,0)
      line.querySelector('header b').textContent=sites.length>1?sites.length+' buildings':'Production'
      line.querySelector('header span').textContent=paid.length?count+' / '+6*paid.length:'Auto'
      const batch=orders.querySelector('[data-train]:not([data-auto])')
      line.querySelector('footer').textContent=batch?'Shift + click or key to train 5':sites.some(e=>e.type==='school')?'Select a unit to train automatically':'Select a technology to research'
      list.innerHTML=sites.map((site,i)=>{
        const empty=site.type==='school'?queueName({type:site.autoType}):'Idle'
        const tip=esc(label(site)+' · '+(site.queue.map(queueName).join(' → ')||empty)+' · Click to focus. Shift-click to remove from selection.')
        const icons=site.queue.map(job=>'<i>'+(!RESEARCH[job.type]?miniature(job.type):I('Anvil'))+'</i>').join('')
        return '<button data-producer="'+site.id+'" data-tip="'+tip+'" aria-label="'+tip+'">'+
          (sites.length>1?'<b>'+(i+1)+'</b>':'')+(icons||'<em>'+esc(empty)+'</em>')+'<strong></strong></button>'
      }).join('')
      for(const cv of list.querySelectorAll('canvas'))draw(cv,cv.dataset.sprite,player)
    }
    sites.forEach((site,i)=>{
      const row=list.children[i],job=site.queue[0],automatic=site.type==='school'
      const left=job?.left??(automatic?site.autoLeft:0)
      const time=left?Math.ceil(left/(10*(1+(player.productionBonus||0)/100)))+'s':''
      const state=site.paused?'Paused':site.stun?'Stun':time||((job||automatic)?'Full':'')
      if(row.lastElementChild.textContent!==state)row.lastElementChild.textContent=state
      if(job)row.style.setProperty('--progress',100*(1-job.left/job.total)+'%')
    })
  }
  return {navigation,panel,update,bind(callbacks){keys=callbacks}}
}
