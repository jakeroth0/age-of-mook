// A local view of the current player's three deeds. The simulation owns
// the earned bits. Opening this panel never sends a command to the room.
import {$,I,clans,dialog,esc,portrait,showModal} from './common.js'
import {DEEDS} from './deeds.js'

const earned=(mask,i)=>!!(mask&(1<<i))
export const deedCount=p=>DEEDS[p.faction].goals.filter((_,i)=>earned(p.deeds,i)).length

function paint(page,p){
  const mask=p.deeds||0
  if(page.dataset.mask===String(mask))return
  page.dataset.mask=mask
  const {goals}=DEEDS[p.faction]
  const list=page.querySelector('ol')
  page.querySelector('output').textContent=deedCount(p)+' / '+goals.length
  list.innerHTML=goals.map((goal,i)=>{
    const done=earned(mask,i)
    return '<li class="'+(done?'earned':'unearned')+'"><span aria-hidden="true">'+
      (done?I('Check'):['I','II','III'][i])+'</span><div><h3>'+esc(goal.title)+'</h3>'+
      '<p>'+esc(goal.task)+'</p>'+(done?'<blockquote>“'+esc(goal.quote)+'”</blockquote>':'')+
      '</div><small>'+(done?'Earned':'Open')+'</small></li>'
  }).join('')
}

export function showDeeds(p,back,label,live=false){
  const {title,bio}=DEEDS[p.faction],clan=clans[p.faction]
  // The portrait always belongs to the clan. Honor the elected army dye
  // for the small trim even when it is a teammate's default.
  showModal('<section class="deed-book" aria-labelledby="deed-title" style="--dye:'+esc(p.color||clan.accent)+'">'+
    '<header><span class="portrait" style="'+portrait(p.faction)+'" aria-hidden="true"></span>'+
    '<div><small>'+I(clan.icon)+esc(clan.name)+' · Clan deeds</small><h2 id="deed-title" tabindex="-1">'+esc(title)+'</h2>'+
    '<p>'+esc(bio)+'</p></div></header>'+
    '<div class="deed-progress"><span>Optional goals</span><i></i><output aria-label="Deeds earned"></output></div>'+
    '<ol></ol><footer><button type="button" class="action outline" id="return-deeds">'+I('ChevronLeft')+esc(label)+'</button>'+
    '<p>'+(live?'Your battle is still running. ':'')+'Each deed unlocks a line for this match. Victory rules stay the same.</p></footer></section>',back)
  paint(dialog.querySelector('.deed-book'),p)
  $('#return-deeds').onclick=back
  $('#deed-title').focus({preventScroll:true})
}

export function deedTracker(p,session){
  const {goals}=DEEDS[p.faction],control=$('#deeds'),label=control.querySelector('span')
  const event=document.createElement('div')
  event.className='deed-toast'
  event.setAttribute('role','status')
  control.after(event)
  let previous,previousTick
  return (tick,show)=>{
    const mask=p.deeds||0,last=previous
    // Rejoining a game replays the room up to the server clock. Keep
    // progress, but don't replay the original announcements.
    const caughtUp=!session||tick===previousTick+1
    previousTick=tick
    if(last===mask)return
    previous=mask
    const count=deedCount(p)
    label.textContent='Deeds '+count+'/'+goals.length
    control.dataset.count=count
    control.setAttribute('aria-label','Clan deeds, '+count+' of '+goals.length+' earned')
    const page=dialog.querySelector('.deed-book')
    if(page)paint(page,p)
    if(last===undefined||!show||dialog.open||!caughtUp||!(mask&~last)||$('#connection')?.textContent)return
    const unlocked=goals.filter((_,i)=>earned(mask&~last,i))
    event.innerHTML='<div><b>'+I('ShieldCheck')+esc(unlocked.map(deed=>deed.title).join(' · '))+'</b>'+
      '<q>'+esc(unlocked.at(-1).quote)+'</q></div>'
    control.classList.add('deed-earned')
    event.onanimationend=()=>{event.textContent='';control.classList.remove('deed-earned')}
  }
}
