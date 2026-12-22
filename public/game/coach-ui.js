import {$,I} from './common.js'
import {createAssistant} from './assistant.js'
import {helping,onHelper} from './assist-switches.js'

// The assistant's card. One suggestion with its reason, and one button that
// carries it out. On a phone the whole chip is the button. Nothing is sent
// until the player presses it.
const steady=350 // A tap this soon after a change was meant for the last one.
const farewell=16 // Ticks the confirmation stays.

export function createCoach({g,p,world,handheld=false,practice=false,auto,carry,advance,symbol=()=>'',signal}){
  const field=$('.fieldview'),assistant=createAssistant(g,p,{auto})
  // A ring on the field where the suggestion would happen. A phone has no
  // room to spare for it.
  const marker=document.createElement('i')
  marker.id='coach-marker';marker.hidden=true
  marker.setAttribute('aria-hidden','true')
  field.prepend(marker)
  field.insertAdjacentHTML('beforeend','<aside id="coach-card" hidden aria-label="Assistant">'+
    '<i class="coach-icon" aria-hidden="true"></i><div class="coach-copy" role="status"><b></b><span><em></em><i></i></span></div>'+
    '<button id="coach-act" type="button"></button><button id="coach-skip" type="button" aria-label="Not now" title="Not now">'+I('X')+'</button></aside>')
  const card=$('#coach-card'),act=$('#coach-act'),icon=card.querySelector('.coach-icon')
  const title=card.querySelector('b'),price=card.querySelector('em'),reason=card.querySelector('span i')
  // A sandbox is for trying things out. Only somebody who asked for advice
  // gets it there.
  let active=helping('coach')&&!(practice&&handheld)
  let shown='',changed=0,thanks=null,lit=[],marked=false,point=null,placed=''
  const over=()=>p.dead||g.winner!==null

  function highlight(plan){
    for(const e of lit)e.classList.remove('coach-highlight')
    lit=[]
    if(!plan||handheld)return
    const target={age:'#flag',home:'#flag',idle:'#idle'}[plan.resource]||'#res-'+plan.resource
    const e=$(target)
    if(!e)return
    lit.push(target.startsWith('#res-')?e.parentElement:e)
    if(plan.resource==='age')lit.push($('#age-dial'))
    for(const e of lit)e.classList.add('coach-highlight')
  }
  // The matching button in the command panel, if it is on screen anyway.
  function mark(plan){
    const types=new Set(plan?.open==='age'?['age','age3']:plan?.orders?.map(o=>o.type))
    types.delete(undefined)
    if(!types.size&&!marked)return
    marked=types.size>0
    for(const b of document.querySelectorAll('#orders [data-type]')){
      const on=types.has(b.dataset.type)
      if(b.classList.contains('coach-highlight')!==on)b.classList.toggle('coach-highlight',on)
    }
  }
  function hide(){
    if(!card.hidden)card.hidden=true
    if(!marker.hidden)marker.hidden=true
    if(shown)highlight(null)
    mark(null)
    shown='';point=null
  }
  function render(plan){
    const done=!!plan.thanks,why=done?'':handheld?plan.why:plan.detail
    const name=handheld&&plan.short||plan.title
    const bill=Object.entries(plan.price||{}).filter(([,n])=>n>0)
    const idea=plan.id+(plan.troop||''),key=[idea,name,why,plan.label,bill].join('|')
    if(shown===key)return
    // Counting up from 9 to 10 soldiers is not a new suggestion.
    if(shown.split('|')[0]!==idea)changed=performance.now()
    shown=key
    card.dataset.idea=plan.id
    card.classList.toggle('urgent',!!plan.urgent)
    card.classList.toggle('done',done)
    const picture=plan.icon
    if(icon.dataset.icon!==picture){icon.dataset.icon=picture;icon.innerHTML=I(picture)}
    title.textContent=name
    price.innerHTML=bill.map(([r,n])=>symbol(r)+n).join(' ')
    reason.textContent=why
    act.textContent=plan.label
    act.setAttribute('aria-label',plan.label+': '+plan.title+'. '+plan.why)
    highlight(done?null:plan)
    point=done||handheld?null:plan.point
    if(!point)marker.hidden=true
    placed=''
    card.hidden=false
    // Two lines for the name leave one for the reason. Measured once per idea.
    if(handheld)card.classList.toggle('tall',title.offsetHeight>16)
  }
  // Called between simulation steps, when a frame has time to spare. The
  // assistant keeps an eye on what comes out of the fog even while hidden.
  const look=now=>{if(active&&!over())assistant.look(now)}
  // Called once per tick. It only touches the page when something changed.
  function update(busy=false){
    if(thanks&&g.tick>=thanks.until)thanks=null
    const plan=thanks||assistant.current
    if(!active||busy||over()||!plan)return hide()
    render(plan)
    mark(thanks?null:plan)
  }
  function toggle(on){
    active=on
    assistant.reset()
    thanks=null
    if(on)assistant.look(true)
    update()
  }
  function answer(id,icon,title){
    thanks={id,icon,title,label:'',why:'',thanks:true,until:g.tick+farewell}
    update()
  }
  act.onclick=()=>{
    if(thanks||over()||!assistant.current||performance.now()-changed<steady)return
    const {id}=assistant.current,plan=assistant.take()
    // Overtaken by events, for example a scout that has met the enemy.
    if(!plan)return answer(id,'Clock3','That just changed')
    if(plan.open==='age'){assistant.done(plan);update();advance();return}
    const sent=carry(plan)
    assistant.done(plan)
    if(sent)answer(id,'Check',plan.done)
    else update()
  }
  $('#coach-skip').onclick=()=>{thanks=null;assistant.dismiss();update()}
  const stop=onHelper((kind,on)=>{if(kind==='coach')toggle(on)})
  signal?.addEventListener('abort',stop,{once:true})

  // Runs every frame. Write to the page only when the camera has moved.
  function draw(){
    if(!point)return
    const {x,y}=world.screen(point.x,point.y),w=Math.round(Math.max(44,world.camera.zoom*70))
    const at='translate('+Math.round(x-w/2)+'px,'+Math.round(y-w*.25)+'px)'
    if(placed===at+w)return
    placed=at+w
    marker.style.transform=at
    marker.style.width=w+'px'
    marker.hidden=false
  }
  return {look,update,draw}
}
