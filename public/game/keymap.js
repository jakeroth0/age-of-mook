import {dialog,showModal,hideModal,I,esc,read,save} from './common.js'

// Only these named, single-step actions can receive a binding. Production
// grids, selection groups and camera bookmarks are handled in battle.js.
const pages = {
  Units: [
    ['town','Go to Town Center','H'],
    ['idle','Cycle idle villagers','.'],
    ['allIdle','Select idle villagers','Ctrl+.'],
    ['scout','Cycle scouts','/'],
    ['monk','Cycle monks',"'"],
    ['trader','Cycle traders','Y'],
    ['idleArmy','Cycle idle military units',','],
    ['idleTroops','Select idle military units','Ctrl+,'],
    ['army','Select army','Ctrl+Shift+C'],
    ['villagers','Select villagers','Ctrl+Shift+V'],
    ['screen','Select units on screen','Ctrl+A'],
    ['all','Select all units','Ctrl+Shift+A']
  ],
  Orders: [
    ['attack','Attack-move','A'],
    ['stop','Stop','S'],
    ['hold','Hold position','V'],
    ['patrol','Patrol','P'],
    ['power','Target clan power','R'],
    ['age3','Choose Age III or IV at your Town Center','T'],
    ['defend','Open defenses with villagers selected','G'],
    ['unload','Release sheltered villagers at your Town Center','X'],
    ['cancelTrain','Cancel training','Delete'],
    ['food','Cycle food gatherers','Ctrl+F'],
    ['wood','Cycle woodcutters','Ctrl+B'],
    ['gold','Cycle gold miners','Ctrl+G'],
    ['stone','Cycle stone miners','Ctrl+J']
  ],
  View: [
    ['ping','Mark a location for your team','Alt+G'],
    ['personalPing','Mark a location for yourself','Alt+H'],
    ['lastPing','Go to the latest ping','Alt+J'],
    ['deeds','Clan deeds','L'],
    ['spellbook','Husky’s spellbook','K'],
    ['production','Global production queue','Alt+P'],
    ['raid','Jump to latest attack','J'],
    ['military','Military buildings','F1'],
    ['economy','Economy buildings','F2'],
    ['tech','Technology buildings','F3'],
    ['landmarks','Landmarks','F4'],
    ['focus','Center on selection','F5'],
    ['players','Player list','F6'],
    ['follow','Follow selection','Home'],
    ['reset','Reset camera','Backspace'],
    ['atlas','Field map','M'],
    ['tree','Tech Tree','B'],
    ['pause','Pause game','Pause'],
    ['hotkeys','Hotkeys','F9']
  ]
}
const fixed = [
  ['Messages',[
    ['Team chat / all chat','Enter / Shift + Enter'],
    ['Taunt','Enter, then a slash and number, e.g. /112'],
    ['Ping / personal ping','Alt + click / Alt + Shift + click'],
    ['Choose a ping','Alt + drag on the battlefield or minimap']
  ]],
  ['Production grid',[
    ['Town Center','Q villager · W scout · E advance to Age II, then train monks'],
    ['Military','W then Q barracks · W then W archery range · W then E stable'],
    ['Training','Q at a barracks for a spearman, range for an archer, stable for a rider or workshop for siege'],
    ['Quakehorn','Josh only · Z at a Workshop in Age III · one deployed or in training'],
    ['Specialists','F at barracks for a guard or workshop for a ram from Age II. F at a range for a crossbow from Age III.'],
    ['Mixed sites','F1 selects military buildings · Q spearman · W archer · E rider · T siege · Tab cycles building types'],
    ['Monastery','Q monk · Right-click a can to rally'],
    ['Market','Q trader · Right-click a trade post or allied market to rally'],
    ['Train five','Hold Shift with a training key'],
    ['Basic buildings','Q then Q house · Q then S barracks · Q then Z tower · Q then F farm'],
    ['Defense menu','Q palisade · W gate · E stone wall · R stone gate · C castle · M Monument (Open victory)'],
    ['Research buildings','E then Q blacksmith · E then W university'],
    ['Economy','Q then W mill · Q then E lumber camp · Q then R mining camp · Q at a camp or mill to research tools'],
    ['Heron school','W then D to build · Q spear · W archer · E rider · T siege · Repeat to pause or resume'],
    ['Age II buildings','E then A workshop · E then S market · E then D monastery']
  ]],
  ['Control groups',[
    ['Save selection','Ctrl + number'],
    ['Add to group','Ctrl + Shift + number'],
    ['Recall group','Number · double-tap to center'],
    ['Add group to selection','Shift + number'],
    ['Run macro','Alt + 1–9']
  ]],
  ['Navigation',[
    ['Pan map','Arrow keys or Alt + W A S D'],
    ['Town Center / army','Ctrl + H / Ctrl + M'],
    ['Save map location','Ctrl + F1–F8'],
    ['Recall map location','Shift + F1–F8'],
    ['Open menu','F10']
  ]]
]
const defaults=Object.fromEntries(Object.values(pages).flat().map(([id,,key])=>[id,key]))
const labels=Object.fromEntries(Object.values(pages).flat().map(([id,name])=>[id,name]))
const letters=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
const specials={
  Period:'.',Comma:',',Slash:'/',Quote:"'",Semicolon:';',Backquote:'`',
  BracketLeft:'[',BracketRight:']',Backslash:'\\',Home:'Home',End:'End',
  Delete:'Delete',Insert:'Insert',PageUp:'Page Up',PageDown:'Page Down',
  Pause:'Pause',Backspace:'Backspace'
}
const fKeys=Array.from({length:9},(_,n)=>'F'+(n+1))
const choices=[...letters,...Object.values(specials),...fKeys]
const mods=['Ctrl','Shift','Alt']
const reserved=new Set(['Q','W','E','Shift+Q','Shift+W','Shift+E','Shift+/',
  'Ctrl+H','Ctrl+M','Alt+W','Alt+A','Alt+S','Alt+D'])
for(const key of fKeys.slice(0,8)){
  reserved.add('Ctrl+'+key)
  reserved.add('Shift+'+key)
}
const storage='bindings.v1'
function valid(key){
  if(typeof key!=='string'||reserved.has(key))return false
  const parts=key.split('+'),base=parts.pop()
  return choices.includes(base)&&mods.filter(m=>parts.includes(m)).join('+')===parts.join('+')
}
function combo(event){
  const code=event.code||''
  let key=/^Key[A-Z]$/.test(code)?code.slice(3):Object.hasOwn(specials,code)?specials[code]:code
  if(!code||code==='Unidentified'){
    key=event.key||''
    if(Object.hasOwn(specials,key))key=specials[key]
    else if(/^[a-z]$/i.test(key))key=key.toUpperCase()
  }
  if(!choices.includes(key))return null
  return [(event.ctrlKey||event.metaKey)&&'Ctrl',event.shiftKey&&'Shift',event.altKey&&'Alt',key].filter(Boolean).join('+')
}
function load(){
  const bindings={...defaults}
  try{
    const saved=JSON.parse(read(storage,'{}'))
    const seen=new Set()
    for(const id of Object.keys(bindings)){
      const key=Object.hasOwn(saved,id)?saved[id]:defaults[id]
      // Keep older custom bindings intact when adding a new default key.
      if(['age3','trader','defend','unload','tree','stone','production','raid','deeds','spellbook'].includes(id)&&!Object.hasOwn(saved,id)&&Object.values(saved).includes(key)){
        bindings[id]=null
        continue
      }
      if(key===null){bindings[id]=null;continue}
      if(!valid(key)||seen.has(key))return {...defaults}
      seen.add(key);bindings[id]=key
    }
  }catch{return {...defaults}}
  return bindings
}
let current=load()
const owner=key=>Object.keys(current).find(id=>key&&current[id]===key)||null
export const binding=id=>Object.hasOwn(current,id)&&current[id]||'Unbound'
export function actionFor(event){
  if(event.repeat||event.isComposing||event.getModifierState?.('AltGraph'))return null
  return owner(combo(event))
}
function persist(){
  const serialized=JSON.stringify(Object.fromEntries(Object.entries(current).filter(([id,key])=>key!==defaults[id])))
  save(storage,serialized)
  return read(storage,'')===serialized
}

export function editKeys(close=hideModal){
  let page='Units',editing='',offset=0,confirmReset=false
  const back=()=>{
    if(editing||confirmReset)list()
    else close()
  }
  showModal('<section class="key-editor"></section>',back)
  const root=dialog.querySelector('.key-editor')
  const find=s=>root.querySelector(s)
  function list(feedback=''){
    const previous=editing,wasReset=confirmReset
    editing='';confirmReset=false
    const title=page==='Fixed'?'These controls stay the same for every clan.':'Choose a shortcut to change it. Changes save on this device.'
    const rows=page==='Fixed'?fixed.map(([heading,items])=>
      '<h3>'+heading+'</h3>'+items.map(([label,text])=>'<div class="key-help"><b>'+label+'</b><span>'+text+'</span></div>').join('')).join(''):
      pages[page].map(([id,label,key])=>{
        const changed=current[id]!==key
        return '<button class="key-line" data-key="'+id+'"><span>'+label+(changed?'<small>Default  '+esc(key)+'</small>':'')+'</span><kbd class="'+(changed?'changed':'')+'">'+esc(binding(id))+'</kbd></button>'
      }).join('')
    root.innerHTML='<h2>Hotkeys</h2><p class="key-intro">'+title+'</p>'+
      '<div class="tabs">'+[...Object.keys(pages),'Fixed'].map(category=>'<button aria-selected="'+(category===page)+'" data-page="'+category+'">'+category+'</button>').join('')+'</div>'+
      '<div class="key-scroll" tabindex="0" aria-label="'+page+' shortcuts">'+rows+'</div>'+
      '<p class="key-message" role="status">'+esc(feedback||'Use Ctrl or ⌘. Some shortcuts are reserved by your browser.')+'</p>'+
      '<div class="key-footer"><button class="action outline" data-reset>'+I('RotateCcw')+'Reset all</button><button class="action gold" data-done>Done</button></div>'
    const scroll=find('.key-scroll')
    scroll.scrollTop=offset
    root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;offset=0;list()})
    root.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{
      editing=b.dataset.key;offset=scroll.scrollTop;capture()
    })
    find('[data-reset]').onclick=()=>{
      offset=scroll.scrollTop;confirmReset=true
      confirmChoice('Reset hotkeys?','Restore all default bindings on this device.','Reset all',()=>{current={...defaults};saved('Default hotkeys restored.')})
    }
    find('[data-done]').onclick=()=>close()
    const target=previous?find('[data-key="'+previous+'"]'):wasReset?find('[data-reset]'):find('[aria-selected=true]')
    target?.focus({preventScroll:true})
  }
  function saved(message){
    list(persist()?message:'Changes apply this session only. Device storage is unavailable.')
  }
  function confirmChoice(title,description,label,confirm){
    root.innerHTML='<h2>'+esc(title)+'</h2><p class="key-confirm">'+esc(description)+'</p><div class="key-footer"><button class="action outline" data-cancel>Cancel</button><button class="action gold" data-accept>'+esc(label)+'</button></div>'
    find('[data-accept]').onclick=confirm
    find('[data-cancel]').onclick=()=>list()
    find('[data-cancel]').focus()
  }
  function assign(key){
    if(key!==null&&!valid(key)){
      find('.key-message').textContent='That shortcut is fixed. Choose another combination.'
      return
    }
    const conflict=owner(key)
    const apply=()=>{
      if(conflict&&conflict!==editing)current[conflict]=null
      current[editing]=key
      saved(labels[editing]+(key?' now uses '+key+'.':' is unbound.'))
    }
    if(conflict&&conflict!==editing){
      confirmChoice('Reassign '+key+'?',labels[conflict]+' will lose this shortcut. Assign it to '+labels[editing]+' instead?','Reassign',apply)
    }else apply()
  }
  function capture(){
    const key=defaults[editing],parts=(current[editing]||key).split('+')
    const base=parts.pop()
    root.innerHTML='<h2>Change shortcut</h2><div class="key-capture" tabindex="0"><h3>'+labels[editing]+'</h3><kbd>'+esc(binding(editing))+'</kbd>'+
      '<p>Press a key combination, or choose one below.</p></div>'+
      '<div class="key-picker">'+mods.map(m=>'<button aria-pressed="'+parts.includes(m)+'" data-mod="'+m+'">'+m+'</button>').join('')+
      '<select aria-label="Shortcut key">'+choices.map(v=>'<option '+(v===base?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div>'+
      '<p class="key-message" role="status">Esc cancels. The default is '+esc(key)+'.</p>'+
      '<div class="key-links"><button data-clear>Unbind</button><button data-default>Restore default</button></div>'+
      '<div class="key-footer"><button class="action outline" data-back>Cancel</button><button class="action gold" data-apply>Assign</button></div>'
    const listen=find('.key-capture'),picker=find('select')
    const value=()=>[...Array.from(root.querySelectorAll('[data-mod][aria-pressed=true]'),b=>b.dataset.mod),picker.value].join('+')
    const preview=()=>{
      find('kbd').textContent=value()
      find('.key-message').textContent=valid(value())?'Esc cancels. The default is '+key+'.':'That shortcut is fixed. Choose another combination.'
      find('[data-apply]').disabled=!valid(value())
    }
    root.querySelectorAll('[data-mod]').forEach(b=>b.onclick=()=>{
      b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));preview()
    })
    picker.onchange=preview
    find('[data-apply]').onclick=()=>assign(value())
    find('[data-back]').onclick=()=>list()
    find('[data-default]').onclick=()=>assign(key)
    find('[data-clear]').onclick=()=>assign(null)
    listen.onkeydown=e=>{
      if(e.repeat||e.isComposing||['Escape','Tab','Enter','Control','Shift','Alt','Meta'].includes(e.key))return
      const value=combo(e)
      if(!value){find('.key-message').textContent='Choose a key from the list below.';return}
      e.preventDefault()
      e.stopPropagation()
      assign(value)
    }
    listen.onclick=()=>listen.focus()
    listen.focus()
  }
  list()
}
