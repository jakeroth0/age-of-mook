import {I,esc,read,save,notice,sfx,soundEnabled,dialog} from './common.js'
import {TAUNTS,parseTaunt,playTaunt,tauntList,stopTaunts} from './taunts.js'
import {recordings,withRecordings} from './recordings.js'
import {mapSignals,signals} from './pings.js'
import {binding,chatFor} from './keymap.js'
import {touchLayout} from './touch-hud.js'
import {tauntPill} from './taunt-pill.js'

const bubble='<svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linejoin="round"><path d="M3 4h18v13H9l-6 4zM7 9h10M7 13h6"/></svg>'
const labels={team:'Team',all:'All',self:'Only me'}
const roomCache=new WeakMap()
const delay=9500
const format=t=>[Math.floor(t/600),Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':')
const btn=(id,html,label)=>'<button type="button" id="'+id+'" title="'+label+'" aria-label="'+label+'">'+html+'</button>'

// The relay closes at victory. Only show chat already delivered to this
// viewer, including the original audience label. Never put chat in a save.
export function matchMessages(session){
  return (roomCache.get(session)?.history||[]).filter(m=>m.kind!=='ping').map(m=>{
    const text=m.kind==='taunt'?'/'+m.id+'  '+TAUNTS[m.id]:m.text
    return '<p><time>'+esc(m.at)+'</time> ['+esc(labels[m.scope])+'] <strong>'+esc(m.name)+'</strong> '+esc(text)+'</p>'
  }).join('')
}

export function communications({session,room,g,pid,map,mini,world,center,reset=()=>{}}) {
  const battle=!!g
  const players=()=>g?.players||room.players
  const mine=()=>g?pid:room.pid
  const teams=(g||room).format && (g||room).format!=='ffa'
  const touch=touchLayout()
  const local=!session
  const privateOnly=()=>local||!teams
  const state=roomCache.get(session)||{history:[],muted:new Set()}
  if(session)roomCache.set(session,state)
  const abort=new AbortController()
  const on=(node,type,fn,capture=false)=>node.addEventListener(type,fn,{capture,signal:abort.signal})
  const root=document.createElement('div')
  root.className='radio '+(battle?'radio-battle':'radio-lobby')
  root.innerHTML='<div class="radio-tools">'+btn('chat',bubble+'<span>Chat</span>','Chat (Enter)')+
    (battle?btn('ping',I('MapPin')+'<span>Ping</span>','Ping the map (Alt + click)'):'')+'</div>'+
    '<div class="radio-feed" aria-live="polite"></div>'+
    '<section class="radio-signals" aria-label="Ping options" hidden></section>'+
    '<section class="radio-card" aria-label="Chat" hidden>'+
    '<header>'+bubble+'<strong>Chat</strong>'+btn('taunts',I('BookOpenText'),'Taunt list')+
    btn('chat-settings',I('SlidersHorizontal'),'Chat settings')+btn('chat-close',I('X'),'Close chat')+'</header>'+
    '<div class="radio-log" role="log"></div>'+
    '<div class="radio-book" hidden><input type="search" placeholder="Find a number or phrase" aria-label="Find a taunt"><div class="radio-list"></div></div>'+
    '<div class="radio-options" hidden></div>'+
    '<div class="radio-preview" aria-live="polite" hidden></div>'+
    '<form class="radio-send"><select aria-label="Chat audience">'+
    (local?'':(teams?'<option value="team">Team</option>':'')+'<option value="all">All</option>')+
    '<option value="self">Only me</option></select>'+
    '<input aria-label="Chat message" type="text" maxlength="180" autocomplete="off" placeholder="Message or /112">'+
    '<button type="submit" title="Send (Enter)" aria-label="Send message">'+I('Navigation')+'</button></form></section>'
  ;(battle?map.parentElement:document.body).append(root)
  // An on-screen keyboard may shrink only the visual viewport. Keep the
  // composer above it without resizing or panning the battlefield.
  if(touch&&globalThis.visualViewport){
    const viewport=globalThis.visualViewport
    const fit=()=>{
      const keyboard=Math.max(0,innerHeight-viewport.height-viewport.offsetTop)
      root.style.setProperty('--keyboard',Math.round(keyboard)+'px')
      root.style.setProperty('--visible-height',Math.round(viewport.height)+'px')
    }
    on(viewport,'resize',fit)
    on(viewport,'scroll',fit)
    fit()
  }
  const find=s=>root.querySelector(s)
  const card=find('.radio-card'),log=find('.radio-log'),feed=find('.radio-feed')
  const book=find('.radio-book'),options=find('.radio-options'),preview=find('.radio-preview')
  const channel=find('select'),input=find('.radio-send input'),search=find('[type=search]'),toggle=find('#chat')
  let gone=false,sending=false,volume=Number(read('tauntVolume',70)),muted=read('muteTaunts','0')==='1'
  let pingAudio=read('pingAudio','1')==='1',offers=read('tauntOffers','1')==='1',heard=null
  channel.value=local?'self':battle&&teams?'team':'all'
  const markers=battle?mapSignals({map,mini,world,center,root,on,send:transmit,icon:I,esc,alert:notice,privateOnly,reset,close}):null
  const pill=battle&&touch?tauntPill({root,icon:I('Volume2'),clan:g.players[pid].faction,send:taunt,allowed:()=>offers&&!muted}):null
  const keyFor=p=>p?.ref||session?.playerRef?.(p?.id)||p?.name
  function close() {
    markers?.cancel()
    pill?.retract()
    if(root.contains(document.activeElement))document.activeElement.blur()
    card.hidden=true;feed.hidden=false
    toggle.setAttribute('aria-expanded','false')
  }
  function section(view) {
    book.hidden=view!=='book';options.hidden=view!=='settings';log.hidden=!!view
    find('#taunts').setAttribute('aria-pressed',String(!book.hidden))
    find('#chat-settings').setAttribute('aria-pressed',String(!options.hidden))
    if(!view){log.scrollTop=log.scrollHeight;input.focus()}
    if(view==='book'){search.value='';listTaunts();search.focus()}
    if(view==='settings')settings()
  }
  function open(all=false) {
    recordings()
    reset();markers?.cancel();pill?.retract()
    card.hidden=false;feed.hidden=true;toggle.setAttribute('aria-expanded','true')
    if(!local&&all)channel.value='all'
    section('');previewTaunt()
  }
  function previewTaunt(){
    const str=input.value.trim(),id=parseTaunt(str)
    preview.hidden=!str.startsWith('/')
    preview.textContent=id&&TAUNTS[id]?'/'+id+'   '+TAUNTS[id]:'Type a taunt number or open the book.'
  }
  function speak(id){
    if(!muted&&volume>0&&soundEnabled())withRecordings(()=>{if(!gone&&!muted&&volume>0)playTaunt(id,volume/100)})
  }
  function listTaunts() {
    const query=search.value.toLowerCase().trim().replace(/^\//,'')
    const found=tauntList().filter(t=>!query||String(t.id).startsWith(query)||[t.text,t.category].join(' ').toLowerCase().includes(query))
    const list=find('.radio-list')
    list.innerHTML=found.map(t=>'<div><button type="button" data-choose="'+t.id+'"><b>/'+t.id+'</b><span>'+esc(t.text)+'</span></button>'+
      '<button type="button" title="Listen privately" aria-label="Preview taunt '+t.id+'" data-hear="'+t.id+'">'+I('Volume2')+'</button></div>').join('')||'<p>No matching taunts.</p>'
    list.scrollTop=0
  }
  function settings() {
    options.innerHTML='<label>Taunt volume<input aria-label="Taunt volume" type="range" min="0" max="100" value="'+volume+'"></label>'+
      '<label><input type="checkbox" id="mute-taunts" '+(muted?'checked':'')+'>Mute incoming taunts</label>'+
      (touch?'<label><input type="checkbox" id="offer-taunts" '+(offers?'checked':'')+'>Offer me a taunt now and then</label>':'')+
      '<label><input type="checkbox" id="sound-pings" '+(pingAudio?'checked':'')+'>Ping sounds</label>'+
      (local?'':'<strong>Mute players</strong>')+players().map((p,i)=>p.bot||i===mine()?'':'<label><input type="checkbox" data-mute="'+i+'" '+(state.muted.has(keyFor(p))?'checked':'')+'>'+esc(p.name)+'</label>').join('')
    find('[type=range]').oninput=e=>{volume=e.target.valueAsNumber;save('tauntVolume',volume);if(!volume)stopTaunts()}
    find('#mute-taunts').onchange=e=>{muted=e.target.checked;save('muteTaunts',muted?'1':'0');if(muted)stopTaunts()}
    if(touch)find('#offer-taunts').onchange=e=>{offers=e.target.checked;save('tauntOffers',offers?'1':'0')}
    find('#sound-pings').onchange=e=>{pingAudio=e.target.checked;save('pingAudio',pingAudio?'1':'0')}
    for(const checkbox of options.querySelectorAll('[data-mute]'))checkbox.onchange=()=>{
      const key=keyFor(players()[Number(checkbox.dataset.mute)])
      if(checkbox.checked)state.muted.add(key)
      else state.muted.delete(key)
    }
  }
  function line(m) {
    const ping=m.kind==='ping'
    const row=document.createElement(ping?'button':'div')
    row.className='radio-row'
    const content=ping?signals[m.type][0]:m.kind==='taunt'?'/'+m.id+'  '+TAUNTS[m.id]:m.text
    const color=ping?signals[m.type][2]:m.color
    if(/^#[a-f0-9]{6}$/i.test(color))row.style.setProperty('--ink',color)
    row.innerHTML='<time>'+esc(m.at)+'</time> <small>'+esc(labels[m.scope])+'</small> <b>'+esc(m.name)+'</b> '+(ping?I(signals[m.type][1]):'')+esc(content)
    if(ping){row.title='Jump to this location';row.onclick=()=>markers?.jump(m)}
    return row
  }
  function show(m,flash){
    const bottom=log.scrollTop+log.clientHeight>=log.scrollHeight-20
    if(log.querySelector('.radio-empty'))log.replaceChildren()
    log.append(line(m))
    if(log.childElementCount>100)log.firstElementChild.remove()
    if(bottom||m.pid===mine())log.scrollTop=log.scrollHeight
    if(flash){
      const fly=line(m);feed.append(fly)
      if(feed.childElementCount>3)feed.firstElementChild.remove()
      setTimeout(()=>fly.remove(),delay)
    }
  }
  function receive(m) {
    if(gone||!m||!Object.hasOwn(labels,m.scope))return
    if(m.kind==='ping'&&!Object.hasOwn(signals,m.type))return
    if(m.kind==='taunt'&&!Object.hasOwn(TAUNTS,m.id))return
    const actor=players()[m.pid]
    if(m.pid!==mine()&&(state.muted.has(keyFor(actor))||(muted&&m.kind==='taunt')))return
    const entry={...m,name:m.name||actor?.name||'Player',at:g?format(g.tick):'Lobby',color:actor?.color}
    state.history.push(entry)
    if(state.history.length>100)state.history.shift()
    show(entry,true)
    if(m.kind==='taunt'){
      if(heard&&m.pid===mine()&&m.id===heard.id&&performance.now()<heard.until)heard=null
      else speak(m.id)
    }
    if(m.kind==='ping'){
      markers?.paint(entry)
      if(pingAudio)sfx(m.type==='attack'?'alert':'ready')
    }
  }
  async function transmit(message){
    try{
      if(session)await session.signal(message)
      else receive({...message,scope:'self',pid,name:'You'})
      return true
    }catch(e){if(!gone)notice(e.message,3500);return false}
  }
  // The one-tap button on a phone taunts the whole match. Play it here at once,
  // because an iPhone only allows sound that starts inside the tap, and let the
  // relay's echo of it arrive in silence.
  async function taunt(id){
    if(local)return transmit({kind:'taunt',scope:'self',id})
    speak(id)
    heard={id,until:performance.now()+9000}
    const sent=await transmit({kind:'taunt',scope:'all',id})
    if(!sent)heard=null
    return sent
  }
  find('form').onsubmit=async e=>{
    e.preventDefault()
    if(sending||gone)return
    const text=input.value.trim()
    if(!text){close();return}
    const id=parseTaunt(text),scope=channel.value
    if(text.startsWith('/')&&(!id||!TAUNTS[id])){notice('Unknown taunt. Open the book to choose a number.');return}
    sending=true;input.readOnly=true
    const ok=await transmit(id?{kind:'taunt',scope,id}:{kind:'chat',scope,text})
    sending=false;input.readOnly=false
    if(gone||!ok)return
    input.value='';previewTaunt()
    if(battle)close()
    else if(!card.hidden)section('')
  }
  toggle.onclick=()=>{if(card.hidden)open();else close()}
  find('#chat-close').onclick=close
  find('#taunts').onclick=()=>section(book.hidden?'book':'')
  find('#chat-settings').onclick=()=>section(options.hidden?'settings':'')
  input.oninput=previewTaunt
  search.oninput=listTaunts
  book.onclick=e=>{
    const {hear,choose}=e.target.closest('button')?.dataset||{}
    if(hear){speak(Number(hear));return}
    if(choose){input.value='/'+choose;section('');previewTaunt()}
  }
  function chatHint(){
    const key=binding('chat')
    toggle.title='Chat'+(touch||key==='Unbound'?'':' ('+key+')')
    toggle.setAttribute('aria-label',toggle.title)
    if(!local&&teams)input.title=touch?'Choose Team or All beside your message.':'Tab switches Team and All. Shift+Tab selects the audience menu.'
    if(battle)for(const [type,id] of Object.entries({attention:'ping',attack:'attackPing',defend:'defendPing'})){
      const button=find('.radio-signals [data-mark="'+type+'"]')
      const hotkey=binding(id)
      if(button)button.title=signals[type][0]+(hotkey==='Unbound'?'':' ('+hotkey+')')
    }
  }
  chatHint()
  on(window,'aom-hotkeys',chatHint)
  on(window,'keydown',e=>{
    if(dialog.open||e.isComposing)return
    if(e.key==='Escape'&&(!card.hidden||markers?.busy())){
      e.preventDefault();e.stopImmediatePropagation();close();return
    }
    if(!card.hidden&&root.contains(e.target)){
      e.stopPropagation()
      if(e.target===input&&!e.ctrlKey&&!e.metaKey&&!e.altKey&&!e.shiftKey){
        if(e.key==='Tab'&&!local&&teams&&channel.value!=='self'){
          e.preventDefault()
          if(!e.repeat)channel.value=channel.value==='team'?'all':'team'
        }
        if(!log.hidden&&(e.key==='PageUp'||e.key==='PageDown')){
          e.preventDefault()
          log.scrollTop+=Math.max(40,log.clientHeight-24)*(e.key==='PageUp'?-1:1)
        }
      }
      if(e.target===input&&e.key==='Enter'&&e.shiftKey&&!local)channel.value='all'
      return
    }
    const chat=chatFor(e)
    if(chat){
      e.preventDefault();e.stopImmediatePropagation()
      if(!local)channel.value=(!battle||chat==='chatAll'||!teams)?'all':'team'
      open()
    }
  },true)
  on(document,'pointerdown',e=>{
    if(!root.contains(e.target)&&!dialog.open&&(!card.hidden||(!find('.radio-signals').hidden)))close()
    if(e.target.closest('#sound,#menu-sound'))stopTaunts()
  },true)
  const hint=touch?(teams?'Choose Team or All before sending. ':'')+'Tap the book for taunts or type a message.':
    (teams?'Tab switches Team and All. ':'')+'Enter sends and Esc closes.'
  log.innerHTML='<p class="radio-empty">'+(local?'Practice a taunt or mark a location for yourself.':hint)+'</p>'
  state.history.forEach(m=>show(m,false))
  const unsubscribe=session?.onSignal(receive)
  return {
    arm:markers?.arm,jump:markers?.jump,draw:markers?.draw,busy:()=>!card.hidden||markers?.busy(),
    offer:state=>pill?.update({...state,busy:state.busy||!card.hidden||!!markers?.busy()}),
    close,updateRoom(data){room=data;if(!options.hidden)settings()},
    dispose(){gone=true;abort.abort();unsubscribe?.();markers?.dispose();root.remove();stopTaunts()}
  }
}
