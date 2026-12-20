import {shortages} from './field-info.js'
import {cost} from './sim.js'
import {landmarkInfo,isLandmark} from './landmarks.js'
import {ageFor} from './progression.js'

const roman=['','I','II','III']
const jobs=[null,null,'age','age3']
const mapNames=['Standard','Large','Extra large']
const sizes=[1,1.25,1.5]

// A big surplus of one resource cannot make up for a missing resource.
// Once a foundation exists, report its actual progress instead of savings.
export function ageProgress(g,p,price=cost){
  const next=p.age+1
  if(next>3)return {stage:'complete',percent:100}
  for(const site of g.entities){
    if(site.p!==p.id||site.hp<=0)continue
    if(isLandmark(site.type)&&site.progress<1&&landmarkInfo(p.faction,site.type)?.age===next)
      return {stage:'building',percent:Math.floor(100*site.progress),site}
    if(site.type==='keep'){
      const job=site.queue?.find(q=>ageFor[q.type]===next)
      if(job)return {stage:'building',percent:Math.floor(100*(1-job.left/job.total)),site}
    }
  }
  const bill=price(p,jobs[next])
  const needs=Object.entries(bill).filter(([,amount])=>amount>0)
  const required=needs.reduce((sum,[,n])=>sum+n,0)
  const missing=shortages(bill,p)
  if(!missing.length)return {stage:'ready',percent:100}
  const short=missing.reduce((sum,[,n])=>sum+n,0)
  return {stage:'saving',missing,percent:Math.max(0,Math.floor(100*(required-short)/required))}
}

export function battleHud({board,g,p,listen,select,tree,resource,binding,selection,draw}){
  const get=s=>board.querySelector(s)
  const bottom=get('.bottombar'),wallet=get('.resources'),idle=get('#idle'),flag=get('#flag')
  const dial=get('#age-dial'),groupBar=get('#control-groups'),button=get('#mini-size')
  const handheld=board.classList.contains('touch-ui')
  const desktop=matchMedia('(min-width: 1000px) and (min-height: 610px)')
  let size=0,groups={},recall,groupStamp='',dialStamp=''
  try{size=sizes[Number(localStorage.getItem('aom.minimap'))]?Number(localStorage.getItem('aom.minimap')):0}catch{}
  function renderSize(){
    const large=desktop.matches?sizes[size]:1
    board.style.setProperty('--map-scale',large)
    const key=binding('minimap')
    const text='Minimap · '+mapNames[size]+' · Change size'+(key&&key!=='Unbound'?' ('+key+')':'')
    button.setAttribute('aria-label',text)
    button.dataset.tip=text
    button.querySelector('span').textContent=large===1.5?'−':'+'
  }
  function resize(){
    // Reparent the same controls. Tooltips, focus, coach and all click
    // handlers survive a move to a smaller window and back.
    if(desktop.matches&&!handheld){
      bottom.prepend(wallet)
      wallet.append(idle)
    }else{
      flag.after(wallet)
      if(!handheld)get('.shortcuts').prepend(idle)
    }
    renderSize()
  }
  function toggleMini(){
    if(!desktop.matches){get('#atlas').click();return}
    size=(size+1)%sizes.length
    try{localStorage.setItem('aom.minimap',size)}catch{}
    renderSize()
  }
  listen(desktop,'change',resize)
  listen(button,'click',toggleMini)
  resize()
  function advancement(){
    const {stage,percent,missing}=ageProgress(g,p)
    const next=roman[p.age+1]
    const label=stage==='complete'?'Tech tree':stage==='ready'?'Advance to '+next:
      stage==='building'?'Building '+next+' · '+percent+'%':'To '+next+' · '+percent+'% saved'
    const detail=stage==='saving'?'Still need '+missing.map(([r,n])=>n+' '+resource(r)).join(' and ')+'. Choose an age path.':
      stage==='building'?'Locate construction and select the building.':stage==='ready'?'Choose your landmark.':'Review your technologies.'
    const stamp=[p.age,label,detail].join('/')
    if(dialStamp===stamp)return
    dialStamp=stamp
    dial.dataset.stage=stage
    dial.dataset.tip=label+' · '+detail
    dial.setAttribute('aria-label','Age '+roman[p.age]+' · '+label+'. '+detail)
    dial.style.setProperty('--funded',percent+'%')
    dial.querySelector('b').textContent=roman[p.age]
    dial.querySelector('span').textContent=label
  }
  listen(dial,'click',()=>{
    const {site}=ageProgress(g,p)
    if(site)select([site],false,true)
    else tree()
  })
  listen(groupBar,'click',event=>{
    const chip=event.target.closest('[data-group]')
    if(chip)recall?.(chip.dataset.group,event.ctrlKey,event.shiftKey)
  })
  function refreshGroups(){
    const active=selection(),buttons=[]
    for(const digit of '1234567890'){
      const list=groups[digit]?.map(id=>g.ids[id]).filter(e=>e&&e.hp>0&&e.p===p.id)
      if(!list?.length)continue
      buttons.push({digit,count:list.length,first:list[0],selected:list.length===active.length&&list.every(e=>active.includes(e.id))})
    }
    const stamp=buttons.map(b=>[b.digit,b.first.type,b.count,b.selected].join(':')).join('/')
    if(stamp===groupStamp)return
    groupStamp=stamp
    // Keep a chip in place across both presses of a double-click.
    for(const chip of [...groupBar.children])if(!buttons.some(b=>b.digit===chip.dataset.group))chip.remove()
    buttons.forEach(({digit,count,first,selected},index)=>{
      let chip=groupBar.querySelector('[data-group="'+digit+'"]')
      if(!chip){
        chip=document.createElement('button')
        chip.dataset.group=digit
        chip.innerHTML='<kbd>'+digit+'</kbd><canvas width="120" height="120"></canvas><b></b>'
        groupBar.insertBefore(chip,groupBar.children[index]||null)
      }
      chip.dataset.tip='Group '+digit+' · '+count+' selected on click. Double-click to center. Shift-click to add.'
      chip.setAttribute('aria-label','Control group '+digit+' · '+count)
      chip.setAttribute('aria-pressed',String(selected))
      chip.querySelector('b').textContent=count
      draw(chip.querySelector('canvas'),first.variant||first.type,p,first)
    })
  }
  return {
    toggleMini,renderSize,
    get desktop(){return desktop.matches&&!handheld},
    onGroups(data,choose){groups=data;recall=choose;refreshGroups()},
    update(workerCount){
      if(!desktop.matches&&!handheld)return
      const count=get('#worker-count')
      if(count.textContent!==String(workerCount))count.textContent=workerCount
      advancement()
      refreshGroups()
    }
  }
}
