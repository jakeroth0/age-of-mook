import {$,I,read,save,notice} from './common.js'
import {coachAdvice,coachVillager} from './coach.js'

// Each player chooses independently. Coaching is not a room setting or order.
const enabled=()=>read('coach','off')==='on'
const description='Get private suggestions for gathering, housing and advancing to a new age'
export function coachButton(id){
  const cls=id==='coach-menu'?'action outline':'icon-button'
  return '<button type="button" id="'+id+'" class="coach-switch '+cls+'" aria-label="Beginner coach" aria-pressed="'+enabled()+'" title="'+description+'">'+I('Lightbulb')+'<span>Coach</span></button>'
}
export function bindCoach(id,change){
  const button=$('#'+id)
  function paint(b,on){
    b.setAttribute('aria-pressed',String(on))
    b.title='Beginner coach '+(on?'on':'off')+' · '+description
    b.querySelector('span').textContent=b.id==='coach-menu'?'Beginner coach · '+(on?'On':'Off'):'Coach'
  }
  paint(button,enabled())
  button.onclick=()=>{
    const on=button.getAttribute('aria-pressed')!=='true'
    save('coach',on?'on':'off')
    for(const b of document.querySelectorAll('.coach-switch'))paint(b,on)
    change?.(on)
    if(id!=='coach-menu')notice(on?'Coach on · Look for highlighted resources and age-up tips.':'Coach off')
  }
}
const labels={idle:'Find idle villager',gather:'Select villager',build:'Select builder',town:'Go to Town Center',age:'Choose path'}
export function createCoach({g,p,findIdle,findKeep,advance,select,world,at}){
  const field=$('.fieldview')
  const marker=document.createElement('i')
  marker.id='coach-marker';marker.hidden=true
  marker.setAttribute('aria-hidden','true')
  field.prepend(marker)
  let targetNode=null,lastFog
  field.insertAdjacentHTML('beforeend','<aside id="coach-card" hidden aria-label="Beginner coach tip">'+
    '<div class="coach-copy" role="status"><b></b><span></span></div>'+
    '<button id="coach-act"></button><button id="coach-skip" aria-label="Dismiss tip for a minute" title="Dismiss for one minute">'+I('X')+'</button></aside>')
  const card=$('#coach-card'),act=$('#coach-act'),skip=$('#coach-skip')
  let active=enabled(),next=-1,current=null,lastKey='',dismissed=new Map()
  function clear(){
    for(const e of document.querySelectorAll('.coach-highlight'))e.classList.remove('coach-highlight')
    card.hidden=true
    marker.hidden=true
    targetNode=null
    current=null
    lastKey=''
  }
  function render(advice){
    const key=advice?[advice.id,advice.action,advice.resource,advice.title,advice.detail].join('|'):''
    if(lastKey===key)return
    clear()
    if(!advice)return
    current=advice
    lastKey=key
    const {resource,action,title,detail}=advice
    const target=resource==='age'||resource==='home'?$('#flag'):resource==='idle'?$('#idle'):$('#res-'+resource)?.parentElement
    target?.classList.add('coach-highlight')
    if(resource==='age')$('#age-dial')?.classList.add('coach-highlight')
    if(action==='idle')$('#idle').classList.add('coach-highlight')
    card.querySelector('b').textContent=title
    card.querySelector('span').textContent=detail
    act.textContent=labels[action]
    card.hidden=false
  }
  function update(busy=false,force=false,fog=lastFog){
    lastFog=fog
    if(!active||busy||p.dead||g.winner!==null){
      if(current)clear()
      next=-1
      return
    }
    if(force||g.tick>=next||next>g.tick+8){
      next=g.tick+8
      const tip=coachAdvice(g,p)
      render(tip&&!(dismissed.get(tip.id)>g.tick)?tip:null)
    }
    // The action grid can change on selection without the simulation ticking.
    const focus=current?.action
    if(current&&fog&&['food','wood','gold','stone'].includes(current.resource)){
      const anchor=at().find(e=>e.type==='worker'&&e.p===p.id)??g.starts[p.id]
      let nearest=Infinity
      targetNode=null
      for(const e of g.entities){
        if(e.p>=0||e.type!==current.resource||e.amount<=0||fog[Math.floor(e.x)+80*Math.floor(e.y)]!==2)continue
        const dist=(e.x-anchor.x)**2+(e.y-anchor.y)**2
        if(dist<nearest){nearest=dist;targetNode=e}
      }
      if(!targetNode)marker.hidden=true
    }
    for(const b of document.querySelectorAll('#orders [data-type],#orders [data-act="military"]')){
      const type=b.dataset.type
      b.classList.toggle('coach-highlight',
        (focus==='age'&&['age','age3','age4'].includes(type))||
        (current?.id==='train-worker'&&type==='worker')||(current?.id==='house'&&type==='house')||
        (current?.id==='barracks'&&(type==='barracks'||b.dataset.act==='military')))
    }
  }
  function toggle(on){active=on;dismissed.clear();next=-1;update()}
  bindCoach('coach-toggle',toggle)
  skip.onclick=()=>{
    if(current)dismissed.set(current.id,g.tick+600)
    clear()
  }
  act.onclick=()=>{
    if(!current||p.dead||g.winner!==null)return
    const live=coachAdvice(g,p)
    if(live?.id!==current.id||live.action!==current.action){next=-1;update();return}
    if(live.action==='age')return advance()
    if(live.action==='town')return findKeep()
    if(live.action==='idle')return findIdle()
    // Prefer an idle worker, then a member of the largest other gathering
    // group. Never interrupt construction or issue orders for the player.
    const available=coachVillager(g,p,live)
    if(available)select([available],false,true)
    else notice('No free villager. Train another at your Town Center.')
  }
  function draw(){
    if(!targetNode)return
    const {x,y}=world.screen(targetNode.x,targetNode.y)
    const w=Math.max(44,world.camera.zoom*70)
    marker.style.transform='translate('+Math.round(x-w/2)+'px,'+Math.round(y-w*.25)+'px)'
    marker.style.width=w+'px'
    marker.hidden=false
  }
  return {update,toggle,draw}
}
