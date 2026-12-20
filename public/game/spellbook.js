// Presentation only. Hand changes and mana payments are driven by commands.
import {I,esc} from './common.js'
import {binding} from './keymap.js'
import {CARDS} from './cards.js'

const schools={
  Ember:['#ffb064','#782f26','#ffc859'],
  Grove:['#9fe6ab','#165849','#ceee87'],
  Frost:['#94daff','#204477','#b0e7ff']
}
// Original illuminated miniatures. The horizon stays put as a card is cycled.
// Every gradient is scoped to a slot so even repeated schools can coexist.
const emblems=[
  '<g transform="rotate(-27)"><ellipse rx="34" ry="18" fill="#ff631c"/><ellipse rx="31" ry="15" fill="none" stroke="#fff9b6" stroke-width="3"/><ellipse rx="11" ry="6"/><path d="M-8 -8L-39 -16 -16 -6M7 9L39 16 16 6M16 -5L48 1 15 -1"/></g>',
  '<path d="M-18 10Q-27 -1 -12 -12Q-15 0 -9 0Q3 -11 -6 -29Q13 -19 10 -4L18 -11Q28 14 5 17H-7Z" fill="#f98b32"/><path d="M-8 13Q-15 7 -10 -1Q-10 4 -6 4Q2 -2 1 -14Q15 4 7 13Z"/><path d="M-23 24L22 13M-23 13L22 24" stroke="#fbe193" stroke-width="4"/>',
  '<g fill="none" stroke="#e9fbff" stroke-width="2.6">'+[0,60,120,180,240,300].map(a=>'<path transform="rotate('+a+')" d="M0 0V-28M-9 -21L0 -13 9 -21M-5 -10L0 -5 5 -10"/>').join('')+'</g><path d="M0 -9L7 0 0 9 -7 0Z"/>',
  '<path d="M-25 -17Q8 -26 28 -6L6 -8 17 -2H0L8 3H-4L1 10 -16 4Q2 4 24 8Q1 11 -19 22L-8 11Q-32 8 -35 -4L-22 0 -30 -10 -9 -5Z"/><path d="M-14 -14L12 -10 -4 -15Z" fill="#23544a"/>',
  '<path d="M-42 16L-15 -16 -3 -6 6 -25 39 15 10 5 5 12Z" fill="#342237" stroke="#f7ad74"/><path d="M-29 5L-15 -16 -3 -6 -14 -11ZM6 -25L17 -4 7 -13 0 -9Z"/><path d="M7 -17L-4 0 4 -1 -10 21 20 12 -1 28 10 15 -21 26 -6 4 -12 5Z" fill="#ffd441"/>',
  '<path d="M0 -26L24 -16Q25 15 0 30Q-25 15 -24 -16Z" fill="#324771" stroke="#e6fbff" stroke-width="3"/><path d="M0 -20L17 3 6 -2 14 9 3 5 0 21 -3 5 -14 9 -6 -2 -17 3Z"/>'
]
function artwork(id,slot){
  const [,sky,light]=schools[CARDS[id].school]
  const trees=[0,9,17,30,35,48,57,139,151,158,171,183,193,200].map((x,i)=>
    '<path transform="translate('+x+' 88) scale('+(1-i*7%5*.12)+')" d="M-16 0L-7 -17 -11 -15 -5 -27 -8 -26 0 -47 8 -26 5 -27 11 -15 7 -17 16 0Z"/>').join('')
  const stars=Array.from({length:28},(_,i)=>'<circle cx="'+(11+i*47%177)+'" cy="'+(3+i*23%64)+'" r="'+(i%4===0?1:.55)+'"/>').join('')
  return `<svg class="spell-art" viewBox="0 0 200 86" preserveAspectRatio="xMidYMid slice" aria-hidden="true">
    <defs>
      <linearGradient id="dusk${slot}" x2="0" y2="1"><stop stop-color="#081325"/><stop offset=".6" stop-color="${sky}"/><stop offset="1" stop-color="${light}"/></linearGradient>
      <radialGradient id="aura${slot}"><stop stop-color="${light}" stop-opacity=".65"/><stop offset="1" stop-color="${light}" stop-opacity="0"/></radialGradient>
    </defs>
    <path fill="url(#dusk${slot})" d="M0 0H200V86H0Z"/>
    <g fill="${light}">${stars}</g>
    <path fill="#182036" opacity=".64" d="M0 49L22 44 35 54 51 31 71 52 93 46 108 61 149 34 169 50 181 27 200 57V86H0Z"/>
    <path fill="#0b1726" d="M0 42L46 65 60 60 93 80 129 65 145 67 200 43V86H0Z"/>
    <g fill="#060f1d">${trees}</g>
    <g transform="translate(100 42)" fill="#fffcda"><circle r="51" fill="url(#aura${slot})"/>
      <g stroke="${light}" fill="none" opacity=".7"><circle r="34" stroke-dasharray="1 4"/><circle r="37"/><path d="M-70 0H-42M42 0H70M-54 -3L-50 0 -54 3 -58 0ZM54 -3L50 0 54 3 58 0Z"/></g>
      ${emblems[id]}
    </g></svg>`
}

function cardFace(id,slot){
  const c=CARDS[id], [ink,tint]=schools[c.school]
  return `<div class="spell-card" style="--ink:${ink};--tint:${tint}">
    <button type="button" class="spell-face" data-slot="${slot}" data-card="${id}">
      ${artwork(id,slot)}<kbd>${slot+1}</kbd><b class="spell-cost" aria-label="${c.cost} mana">${c.cost}</b>
      <span class="spell-school">${c.school}</span><strong>${esc(c.name)}</strong><span class="spell-rule">${esc(c.desc)}</span>
    </button>
    <button type="button" data-cycle="${slot}" data-card="${id}" aria-label="Cycle ${esc(c.name)}"></button>
  </div>`
}

export function spellbook(bar,p,{setMode,armCard,cycleCard,toggle}){
  if(!p.book)return null
  const wrap=document.createElement('div')
  wrap.className='arcana-controls'
  bar.replaceWith(wrap)
  wrap.append(bar)
  wrap.insertAdjacentHTML('beforeend','<button id="spellbook" aria-controls="spell-hand">'+I('BookOpen')+'<span>Spellbook</span><kbd>K</kbd><b></b></button>')
  const button=wrap.querySelector('#spellbook'),tray=document.createElement('section')
  button.onclick=toggle
  tray.hidden=true
  tray.id='spell-hand'
  tray.setAttribute('aria-label','Husky’s spellbook')
  tray.innerHTML=`<header><h3>Husky’s Spellbook</h3><span class="mana-gauge"><b></b><i></i><small></small></span>
    <span class="spell-piles"></span><button type="button" aria-label="Close spellbook">×</button></header>
    <div class="spell-row"></div><footer><span>Choose a card or press 1–3, then target the field.</span> <b></b></footer>`
  wrap.closest('.battle').append(tray)
  const row=tray.querySelector('.spell-row')
  tray.oncontextmenu=e=>{e.preventDefault();setMode()}
  tray.onclick=e=>{
    const b=e.target.closest('button')
    if(!b)return
    if(b.hasAttribute('data-slot'))armCard(+b.dataset.slot,+b.dataset.card)
    else if(b.hasAttribute('data-cycle'))cycleCard(+b.dataset.cycle,+b.dataset.card)
    else setMode()
  }
  let signature='',lastToggle=''
  function update(mode){
    const {mana,regen,lock,hand,cycle,draw,discard}=p.book
    const cap=p.age+4,next=mana>=cap?'Full':'Next in '+Math.ceil((100-regen)/10)+'s'
    const open=mode==='book',key=binding('spellbook')
    const state=[mode,key,mana,cap].join('/')
    if(lastToggle!==state){
      lastToggle=state
      tray.hidden=!open
      button.setAttribute('aria-expanded',String(open))
      button.classList.toggle('armed',open||mode==='spell')
      button.querySelector('kbd').textContent=key==='Unbound'?'':key
      button.querySelector('b').textContent=mana+'/'+cap+' mana'
      button.dataset.tip='Spellbook · Draw after casting. Cycle one card free every 20s. Mana regenerates every 10s.'+(key==='Unbound'?'':' ('+key+')')
    }
    if(!open)return
    const stamp=hand.join('/')
    if(signature!==stamp){
      signature=stamp
      row.innerHTML=hand.map(cardFace).join('')
    }
    tray.querySelector('.mana-gauge b').textContent=mana+'/'+cap+' mana'
    tray.querySelector('.mana-gauge i').style.setProperty('--charge',100*(mana+(mana===cap?0:regen/100))/cap+'%')
    tray.querySelector('.mana-gauge small').textContent=next
    tray.querySelector('.spell-piles').textContent='Draw '+draw.length+' · Discard '+discard.length
    const need=Math.min(...hand.map(id=>CARDS[id].cost))-mana
    tray.querySelector('footer b').textContent=lock?'Spells ready in '+Math.ceil(lock/10)+'s':
      need>0?'Need '+need+' more mana':'Cycle one card free every 20s'
    for(const [slot,id] of hand.entries()){
      const face=row.children[slot].firstElementChild
      const swap=face.nextElementSibling
      face.disabled=lock>0||mana<CARDS[id].cost
      swap.disabled=cycle>0
      swap.textContent=cycle?'Cycle in '+Math.ceil(cycle/10)+'s':'↻  Cycle'
    }
  }
  return update
}

export function manaError(book,cost){
  if(book.lock)return 'Spells ready in '+Math.ceil(book.lock/10)+'s.'
  if(book.mana<cost)return 'Need '+cost+' mana.'
  return ''
}
