import {dialog,showModal,hideModal,I,esc,read,save} from './common.js'

// A grid letter denotes the same position across training and construction.
// Those keys take priority only while the selected unit offers that option.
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
  Grid: [
    ['gridQ','Villager, main recruit, Economy, house or palisade','Q'],
    ['gridW','Scout, Military, mill, range, gate or university','W'],
    ['gridE','Age II, monk, Advanced, stable, lumber or wall','E'],
    ['gridR','Mining camp or stone gate','R'],
    ['gridT','Siege in a mixed group or school','T'],
    ['gridA','Workshop','A'],
    ['gridS','Market or barracks','S'],
    ['gridD','Monastery or Military School','D'],
    ['gridF','Farm or specialist recruit','F'],
    ['gridZ','Tower or Quakehorn','Z'],
    ['gridC','Castle','C'],
    ['gridM','Monument','M']
  ],
  Chat: [
    ['chat','Open team chat or practice a taunt','Enter'],
    ['chatAll','Open chat for everyone','Shift+Enter'],
    ['ping','Mark a location for your team','Alt+G'],
    ['personalPing','Mark a location for yourself','Alt+H'],
    ['lastPing','Go to the latest ping','Alt+J']
  ],
  View: [
    ['deeds','Clan deeds','L'],
    ['spellbook','Husky’s spellbook','K'],
    ['production','Global production queue','Alt+P'],
    ['raid','Jump to latest attack','J'],
    ['latest','Center on last event or selection','Space'],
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
    ['Send a message','Enter sends while typing. Esc closes chat.'],
    ['Taunt','Type a slash and number in chat, such as /112'],
    ['Ping / personal ping','Alt + click / Alt + Shift + click'],
    ['Choose a ping','Alt + drag on the battlefield or minimap']
  ]],
  ['Current grid',[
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
  Pause:'Pause',Backspace:'Backspace',Space:'Space',Enter:'Enter',NumpadEnter:'Enter'
}
const fKeys=Array.from({length:9},(_,n)=>'F'+(n+1))
const choices=[...letters,...new Set(Object.values(specials)),...fKeys]
const mods=['Ctrl','Shift','Alt']
const reserved=new Set(['Shift+/',
  'Ctrl+H','Ctrl+M','Alt+W','Alt+A','Alt+S','Alt+D'])
for(const key of fKeys.slice(0,8)){
  reserved.add('Ctrl+'+key)
  reserved.add('Shift+'+key)
}
const storage='bindings.v1'
const gridIDs=pages.Grid.map(([id])=>id)
const isGrid=id=>gridIDs.includes(id)
const isChat=id=>id==='chat'||id==='chatAll'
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
    if(key===' ')key='Space'
    else if(Object.hasOwn(specials,key))key=specials[key]
    else if(/^[a-z]$/i.test(key))key=key.toUpperCase()
  }
  if(!choices.includes(key))return null
  return [(event.ctrlKey||event.metaKey)&&'Ctrl',event.shiftKey&&'Shift',event.altKey&&'Alt',key].filter(Boolean).join('+')
}
const gridOwner=(bindings,key)=>gridIDs.find(id=>bindings[id]===key)
function conflictReason(bindings,id,key){
  if(isGrid(id))return letters.includes(key)?'':'Choose a letter. Shift is used to train five units.'
  if(key===null)return ''
  if(!valid(key))return 'That shortcut is fixed. Choose another combination.'
  const grid=gridOwner(bindings,key.replace(/^Shift\+/,''))
  if(grid&&(isChat(id)||['gridQ','gridW','gridE'].includes(grid)))return 'Used by '+labels[grid]+'. Change it under Grid first.'
  return ''
}
function load(){
  const bindings={...defaults}
  try{
    const saved=JSON.parse(read(storage,'{}'))
    if(!saved||typeof saved!=='object'||Array.isArray(saved))return bindings
    // Read the complete layout before validating global and contextual overlaps.
    const seen=new Set()
    for(const id of Object.keys(bindings)){
      const key=Object.hasOwn(saved,id)?saved[id]:defaults[id]
      if(isGrid(id)){bindings[id]=key;continue}
      // Keep older custom bindings intact when adding a new default key.
      if(['age3','trader','defend','unload','tree','stone','production','raid','deeds','spellbook'].includes(id)&&!Object.hasOwn(saved,id)&&Object.keys(saved).some(other=>!isGrid(other)&&saved[other]===key)){
        bindings[id]=null
        continue
      }
      if(key===null){bindings[id]=null;continue}
      if(!valid(key)||seen.has(key))return {...defaults}
      seen.add(key);bindings[id]=key
    }
    if(new Set(gridIDs.map(id=>bindings[id])).size!==gridIDs.length||
        Object.entries(bindings).some(([id,key])=>conflictReason(bindings,id,key)))return {...defaults}
  }catch{return {...defaults}}
  return bindings
}
let current=load()
const globals=Object.keys(defaults).filter(id=>!isGrid(id))
const owner=key=>globals.find(id=>key&&current[id]===key)||null
export const binding=id=>Object.hasOwn(current,id)&&current[id]||'Unbound'
export const gridKey=slot=>current['grid'+slot]||slot
export const gridSlot=letter=>gridOwner(current,letter)?.slice(4)
export const gridText=text=>text.replace(/\b[A-Z]\b/g,gridKey)
export const textEntry=e=>e.isComposing||e.defaultPrevented||e.target?.isContentEditable||e.target?.matches?.('input,textarea,select,[role="textbox"]')||e.getModifierState?.('AltGraph')
export function chatFor(event){
  if(event.repeat||textEntry(event))return null
  const id=owner(combo(event))
  return isChat(id)?id:null
}
export function actionFor(event){
  if(event.repeat||textEntry(event))return null
  const id=owner(combo(event))
  return isChat(id)?null:id
}
function persist(){
  const serialized=JSON.stringify(Object.fromEntries(Object.entries(current).filter(([id,key])=>key!==defaults[id])))
  save(storage,serialized)
  window.dispatchEvent(new Event('aom-hotkeys'))
  return read(storage,'')===serialized
}

// Resolve the whole proposed change, including both sides of a swap, before
// touching the active layout. Grid letters must remain unique and assigned.
export function proposeBinding(id,key){
  if(!Object.hasOwn(current,id))return {error:'Unknown shortcut.'}
  const grid=isGrid(id),old=current[id]
  const taken=grid?gridOwner(current,key):owner(key)
  const conflict=taken!==id&&taken
  const layout={...current,[id]:key}
  if(conflict)layout[conflict]=old
  let error=conflictReason(layout,id,key)
  if(grid&&!error){
    const blocked=globals.find(other=>conflictReason(layout,other,layout[other]))
    if(blocked)error=layout[blocked]+' is used by '+labels[blocked]+'. Change that shortcut first.'
  }
  if(error)return {error}
  const swap=conflict&&old&&!conflictReason(layout,conflict,old)
  if(conflict&&!swap)layout[conflict]=null
  const shared=grid?globals.find(other=>key===layout[other]||'Shift+'+key===layout[other]):gridOwner(layout,key?.replace(/^Shift\+/,''))
  const warning=shared&&key!==old?'The grid takes priority over '+labels[grid?shared:id]+' when '+labels[grid?id:shared]+' is available.':''
  return {layout,conflict,swap,warning}
}

export function editKeys(close=hideModal){
  let page='Units',editing='',offset=0,confirmReset=false,query='',changedOnly=false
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
    const changes=Object.keys(defaults).filter(id=>current[id]!==defaults[id]).length
    root.innerHTML='<h2>Hotkeys</h2><p class="key-intro">Choose a shortcut to change it. Changes save on this device.</p>'+
      '<div class="key-search"><input type="search" maxlength="60" autocomplete="off" placeholder="Find an action or key" aria-label="Search all shortcuts"><button data-changes aria-pressed="'+changedOnly+'">Changed · '+changes+'</button></div>'+
      '<div class="tabs">'+[...Object.keys(pages),'Help'].map(category=>'<button data-page="'+category+'">'+category+'</button>').join('')+'</div>'+
      '<div class="key-scroll" tabindex="0" aria-label="Shortcuts"></div>'+
      '<p class="key-message" role="status">'+esc(feedback||'Use Ctrl or ⌘. Some shortcuts are reserved by your browser.')+'</p>'+
      '<div class="key-footer"><button class="action outline" data-reset>'+I('RotateCcw')+'Reset all</button><button class="action gold" data-done>Done</button></div>'
    const scroll=find('.key-scroll'),search=find('input')
    function fill(){
      const term=query.trim().toLowerCase(),all=!!term||changedOnly
      for(const b of root.querySelectorAll('[data-page]'))b.setAttribute('aria-selected',String(!all&&b.dataset.page===page))
      const rows=Object.entries(pages).map(([name,items])=>{
        if(!all&&name!==page)return ''
        const matches=items.map(([id,label,key])=>{
          const changed=current[id]!==key
          if(changedOnly&&!changed)return ''
          if(term&&![name,label,key,binding(id)].some(s=>s.toLowerCase().includes(term)))return ''
          return '<button class="key-line" data-key="'+id+'"><span>'+label+(changed?'<small>Default  '+esc(key)+'</small>':'')+'</span><kbd class="'+(changed?'changed':'')+'">'+esc(binding(id))+'</kbd></button>'
        }).join('')
        if(!matches)return ''
        return (all?'<h3>'+name+'</h3>':'')+(name==='Grid'?'<p class="key-note">One letter per slot, shared across menus. Hold Shift to train five.</p>':'')+matches
      }).join('')
      scroll.innerHTML=!all&&page==='Help'?fixed.map(([heading,items])=>
        '<h3>'+heading+'</h3>'+items.map(([label,text])=>{
          const hint=heading==='Current grid'?gridText(text).replace('F1 selects',binding('military')+' selects'):text
          return '<div class="key-help"><b>'+label+'</b><span>'+esc(hint)+'</span></div>'
        }).join('')).join(''):
        rows||'<p class="key-note">'+(changedOnly&&!changes?'All shortcuts use their defaults.':'No shortcuts match. Try another action or key.')+'</p>'
      scroll.scrollTop=0
      scroll.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{
        editing=b.dataset.key;offset=scroll.scrollTop;capture()
      })
    }
    search.value=query
    search.oninput=()=>{query=search.value;fill()}
    find('[data-changes]').onclick=e=>{
      changedOnly=!changedOnly
      e.currentTarget.setAttribute('aria-pressed',String(changedOnly));fill()
    }
    fill()
    scroll.scrollTop=offset
    root.querySelectorAll('[data-page]').forEach(b=>b.onclick=()=>{page=b.dataset.page;offset=0;changedOnly=false;query='';list()})
    find('[data-reset]').onclick=()=>{
      offset=scroll.scrollTop;confirmReset=true
      confirmChoice('Reset hotkeys?','Restore all default bindings on this device.','Reset all',()=>{current={...defaults};changedOnly=false;query='';saved('Default hotkeys restored.')})
    }
    find('[data-done]').onclick=()=>close()
    const target=previous?find('[data-key="'+previous+'"]'):wasReset?find('[data-reset]'):find('[aria-selected=true]')
    ;(target||search).focus({preventScroll:true})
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
    const {layout,error,conflict,swap,warning}=proposeBinding(editing,key)
    if(error){find('.key-message').textContent=error;return}
    const apply=()=>{
      current=layout
      saved(labels[editing]+(key?' now uses '+key+'.':' is unbound.'))
    }
    if(conflict){
      const detail=labels[editing]+' will use '+key+'. '+labels[conflict]+(swap?' will use '+current[editing]+'.':' will be unbound.')
      confirmChoice(swap?'Swap shortcuts?':'Reassign '+key+'?',detail+(warning?' '+warning:''),swap?'Swap':'Reassign',apply)
    }else if(warning)confirmChoice('Share '+key+'?',warning,'Assign',apply)
    else apply()
  }
  function capture(){
    const key=defaults[editing],parts=(current[editing]||key).split('+')
    const base=parts.pop(),grid=isGrid(editing)
    root.innerHTML='<h2>Change shortcut</h2><div class="key-capture" tabindex="0"><h3>'+labels[editing]+'</h3><kbd>'+esc(binding(editing))+'</kbd>'+
      '<p>'+(grid?'Press a letter for this grid slot or choose one below.':'Press a key combination, or choose one below.')+'</p></div>'+
      '<div class="key-picker">'+(grid?[]:mods).map(m=>'<button aria-pressed="'+parts.includes(m)+'" data-mod="'+m+'">'+m+'</button>').join('')+
      '<select aria-label="Shortcut key">'+(grid?letters:choices).map(v=>'<option '+(v===base?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div>'+
      '<p class="key-message" role="status">Esc cancels. The default is '+esc(key)+'.</p>'+
      '<div class="key-links">'+(grid?'':'<button data-clear>Unbind</button>')+'<button data-default>Restore default</button></div>'+
      '<div class="key-footer"><button class="action outline" data-back>Cancel</button><button class="action gold" data-apply>Assign</button></div>'
    const listen=find('.key-capture'),picker=find('select')
    const value=()=>[...Array.from(root.querySelectorAll('[data-mod][aria-pressed=true]'),b=>b.dataset.mod),picker.value].join('+')
    const preview=()=>{
      find('kbd').textContent=value()
      const {error}=proposeBinding(editing,value())
      find('.key-message').textContent=error||('Esc cancels. The default is '+key+'.')
      find('[data-apply]').disabled=!!error
    }
    root.querySelectorAll('[data-mod]').forEach(b=>b.onclick=()=>{
      b.setAttribute('aria-pressed',String(b.getAttribute('aria-pressed')!=='true'));preview()
    })
    picker.onchange=preview
    find('[data-apply]').onclick=()=>assign(value())
    find('[data-back]').onclick=()=>list()
    find('[data-default]').onclick=()=>assign(key)
    if(!grid)find('[data-clear]').onclick=()=>assign(null)
    listen.onkeydown=e=>{
      if(e.repeat||e.isComposing||e.getModifierState?.('AltGraph')||['Escape','Tab','Control','Shift','Alt','Meta'].includes(e.key))return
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
