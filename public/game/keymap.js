import {dialog,showModal,hideModal,I,esc,read,save,desktop,classicKeys,useClassicKeys} from './common.js'

// Optional per-building hotkeys share their type names with the selection
// dispatcher. Leave them free so older layouts and browser keys keep working.
export const siteNames={
  keep:'Town Centers',barracks:'Barracks',range:'Archery Ranges',stable:'Stables',
  workshop:'Workshops',school:'Military Schools',blacksmith:'Blacksmiths',
  monastery:'Monasteries',market:'Markets',mill:'Mills',mine:'Mining Camps',
  farm:'Farms',house:'Houses',tower:'Watchtowers',castle:'Castles',
  palisade:'Palisades',gate:'Wooden Gates',wall:'Stone Walls',stonegate:'Stone Gates',
  landmark:'Age Landmarks',monument:'Monuments'
}

// A grid letter denotes the same position across training and construction.
// Those keys take priority only while the selected unit offers that option.
const original = {
  Units: [
    ['idle','Cycle idle villagers','.'],
    ['allIdle','Select idle villagers','Ctrl+.'],
    ['scout','Cycle scouts','/'],
    ['monk','Cycle monks',"'"],
    ['trader','Cycle traders','Y'],
    ['idleArmy','Cycle idle military units',','],
    ['idleTroops','Select idle military units','Ctrl+,'],
    ['army','Select army','Ctrl+Shift+C'],
    ['armySpears','Select all spearmen','Ctrl+Shift+S'],
    ['armyRanged','Select all ranged units','Ctrl+Shift+D'],
    ['armyCavalry','Select all cavalry','Ctrl+Shift+F'],
    ['armySiege','Select all siege units','Ctrl+Shift+G'],
    ['villagers','Select villagers','Ctrl+Shift+V'],
    ['screen','Select units on screen','Ctrl+A'],
    ['all','Select all units','Ctrl+Shift+A']
  ],
  Buildings: [
    ['military','Select all military production buildings','F1'],
    ['economy','Select all economy buildings','F2'],
    ['tech','Select all research buildings','F3'],
    ['landmarks','Select landmarks, monuments and Town Centers','F4'],
    ['town','Cycle Town Centers','H'],
    ...Object.entries(siteNames).flatMap(([type,name])=>[
      ['allSite_'+type,'Select all '+name,null],
      ...(type==='keep'?[]:[['cycleSite_'+type,'Cycle '+name,null]])
    ])
  ],
  Orders: [
    ['attack','Attack-move','A'],
    ['stop','Stop','S'],
    ['hold','Hold position','V'],
    ['patrol','Patrol','P'],
    ['power','Target clan power','R'],
    ['age3','Choose Age III at your Town Center','T'],
    ['defend','Open defenses with villagers selected','G'],
    ['shelter','Seek shelter with selected villagers',null],
    ['returnWork','Return sheltered villagers to work',null],
    ['unload','Release sheltered villagers at your Town Center','X'],
    ['cancelTrain','Cancel training','Delete'],
    ['food','Cycle food gatherers','Ctrl+F'],
    ['wood','Cycle villagers clearing trees','Ctrl+B'],
    ['gold','Cycle gold miners','Ctrl+G'],
  ],
  Grid: [
    ['gridQ','Villager, main recruit, Economy, house or palisade','Q'],
    ['gridW','Scout, Military, mill, range, or gate','W'],
    ['gridE','Age II, monk, Advanced, stable or wall','E'],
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
    ['attackPing','Ping an attack target',null],
    ['defendPing','Ping a location to defend',null],
    ['personalPing','Mark a location for yourself','Alt+H'],
    ['lastPing','Go to the latest ping','Alt+J']
  ],
  View: [
    ['deeds','Clan deeds','L'],
    ['spellbook','Husky’s spellbook','K'],
    ['production','Global production queue','Alt+P'],
    ['raid','Jump to latest attack','J'],
    ['latest','Center on last event or selection','Space'],
    ['focus','Center on selection','F5'],
    ['players','Player list','F6'],
    ['follow','Follow selection','Home'],
    ['reset','Reset camera','Backspace'],
    ['atlas','Field map','M'],
    ['minimap','Toggle minimap size',null],
    ['tree','Tech Tree','B'],
    ['pause','Pause game','Pause'],
    ['hotkeys','Hotkeys','F9']
  ]
}
const classicOverrides={
  power:'Alt+R',shelter:'G',returnWork:'Ctrl+Shift+R',minimap:'M',atlas:'Alt+M',
  ping:'Ctrl+E',attackPing:'Ctrl+R',defendPing:'Ctrl+T',patrol:'D',wood:'Ctrl+W'
}
const classic=Object.fromEntries(Object.entries(original).map(([category,items])=>[
  category,items.filter(([id])=>id!=='defend').map(([id,label,key])=>[
    id,({shelter:'Seek shelter or set a building rally point',age3:'Advance with villagers or a Town Center',idle:'Cycle idle economy units',hold:'Stand ground',army:'Select all military units',unload:'Ungarrison Town Center'})[id]||label,classicOverrides[id]??key
  ])
]))
classic.Orders.push(
  ['stone','Cycle stone miners','Ctrl+S'],
  ['garrison','Garrison villagers in a chosen Town Center','F']
)
classic.View.push(
  ['queueMode','Cycle global queue display','Ctrl+Shift+Q'],
  ['turnLeft','Rotate camera left','['],['turnRight','Rotate camera right',']'],
  ['teamColors','Toggle team colors','Insert'],
  ...(!desktop?[['timer','Toggle game time','F11']]:[])
)
classic.Grid=[
  ['gridQ','Age I, house, blacksmith, monastery or recruit','Q'],
  ['gridW','Age II, mill, market, scout or specialist','W'],
  ['gridE','Age III, Age II advance or monk','E'],
  ['gridR','Monument page or mining camp','R'],
  ['gridA','Farm, archery range, siege workshop or research','A'],
  ['gridS','Barracks, stable or research','S'],
  ['gridD','Return to work at a Town Center or research','D'],
  ['gridF','Heron Military School','F'],
  ['gridZ','Tower, castle, Monument, Quakehorn or research','Z'],
  ['gridX','Palisade, stone wall or research','X'],
  ['gridC','Wooden gate, stone gate or research','C'],
  ['gridT','Siege in a mixed group','T']
]
const classicBuildHelp=[
  ['Age I · Q','Q house · W mill · R mine · A farm · S barracks · F Heron school · Z tower · X palisade · C gate'],
  ['Age II · W','Q blacksmith · W market · A archery range · S stable · X stone wall · C stone gate'],
  ['Age III · E','Q monastery · A siege workshop · Z castle'],
  ['Wonder · R','Z Monument with Open victory'],
  ['Advance','T with villagers, then Q or W to choose a landmark. Click clear ground to build.'],
  ['Town Center','D returns sheltered villagers to work.'],
  ['Research','Q at a camp or mill for Improved Tools'],
  ['Heron school','Q spear · W archer · E rider · T siege · Repeat to pause or resume']
]
const fixed = [
  ['Messages',[
    ['Send a message','Enter sends while typing. Esc closes chat.'],
    ['Chat audience','Tab in team chat switches between Team and All.'],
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
    ['Research buildings','E then Q blacksmith'],
    ['Economy','Q then W mill · Q then R mining camp · Q at a camp or mill to research tools'],
    ['Heron school','W then D to build · Q spear · W archer · E rider · T siege · Repeat to pause or resume'],
    ['Age II buildings','E then A workshop · E then S market · E then D monastery']
  ]],
  ['Control groups',[
    ['Cycle selection','Tab cycles types. With one building type selected, Tab cycles individual sites. Ctrl + Tab or Shift + Tab goes back.'],
    ['Find buildings','Tap a category key once to select, twice to center. Assign individual building types under Buildings.'],
    ['Save selection',desktop?'Ctrl + number':'Ctrl + number in fullscreen. If the browser switches tabs, use Alt + Shift + number.'],
    ['Add to group','Ctrl + Shift + number'],
    ['Recall group','Number · double-tap to center'],
    ['Add group to selection','Shift + number'],
    ['Remove selection from group','Ctrl + Alt + number'],
    ['Remove selection from all groups','Ctrl + Backspace'],
    ['Run macro','Alt + 1–9']
  ]],
  ['Navigation',[
    ['Pan map','Move the mouse to any window edge, use arrow keys or Alt + W A S D'],
    ['Zoom the battlefield','Mouse wheel or + / − keys'],
    ['Town Center / army',desktop?'Ctrl + H / Ctrl + M':'H / Hold the key above Tab and press M'],
    ['Save map location',desktop?'Ctrl + F1–F8':'Hold the key above Tab and press F1–F8'],
    ['Recall map location','Shift + F1–F8'],
    ...(desktop?[['Full screen','F11 or Alt + Enter'],['Return from online play','F8 opens the return prompt']]:[['Fullscreen hotkeys','Click the fullscreen button. With keyboard capture on, tap Esc to cancel an order or hold Esc to exit fullscreen.']]),
    ['Open menu','F10']
  ]]
]
const sharedTopics=new Set(['Town Center','Training','Quakehorn','Mixed sites','Monastery','Market','Train five'])
const classicHelp=[
  ...fixed.find(([heading])=>heading==='Current grid')[1].filter(([topic])=>sharedTopics.has(topic)),
  ['Site upgrades','Use A S D or Z X C when those research slots appear at a building.'],
  ['Specialists','W at a barracks for a guard, workshop for a ram or archery range for a crossbow. W at Husky’s Monastery trains a Planeswalker.'],
  ...classicBuildHelp
]
function helpRows(heading,items){
  if(!classicKeys)return items
  if(heading==='Current grid')return classicHelp
  if(heading==='Control groups')return items.filter(([label])=>label!=='Add group to selection')
    .map(row=>row[0]==='Add to group'?['Add selected units to a group','Shift + number']:row)
  if(heading==='Navigation')return [...items,
    ['Rotate camera','Hold Alt and move the mouse, or use the bracket keys.'],
    ['Facing move','Hold the right mouse button and drag from the destination to choose the facing.']]
  return items
}
let pages,defaults,labels,gridIDs,globals,storage,current
const sessionLayouts=new Map()
function loadProfile(){
  pages=classicKeys?classic:original
  defaults=Object.fromEntries(Object.values(pages).flat().map(([id,,key])=>[id,key]))
  labels=Object.fromEntries(Object.values(pages).flat().map(([id,name])=>[id,name]))
  storage=classicKeys?'bindings.classic.v1':'bindings.v1'
  gridIDs=pages.Grid.map(([id])=>id)
  globals=Object.keys(defaults).filter(id=>!isGrid(id))
  current=sessionLayouts.get(storage)??load()
}
export function setKeyProfile(name){
  if(!['classic','original'].includes(name))return false
  sessionLayouts.set(storage,current)
  useClassicKeys(name==='classic')
  loadProfile()
  window.dispatchEvent(new Event('aom-hotkeys'))
  return read('hotkeys.profile','')===name
}
const letters=Array.from('ABCDEFGHIJKLMNOPQRSTUVWXYZ')
const specials={
  Period:'.',Comma:',',Slash:'/',Quote:"'",Semicolon:';',Backquote:'`',
  BracketLeft:'[',BracketRight:']',Backslash:'\\',Home:'Home',End:'End',
  Delete:'Delete',Insert:'Insert',PageUp:'Page Up',PageDown:'Page Down',
  Pause:'Pause',Backspace:'Backspace',Space:'Space',Enter:'Enter',NumpadEnter:'Enter'
}
const fKeys=Array.from({length:9},(_,n)=>'F'+(n+1)).concat(desktop?[]:['F11'])
const choices=[...letters,...new Set(Object.values(specials)),...fKeys]
const mods=['Ctrl','Shift','Alt']
const reserved=new Set(['Shift+/',
  'Ctrl+H','Ctrl+M','Alt+W','Alt+A','Alt+S','Alt+D'])
for(const key of fKeys.slice(0,8)){
  reserved.add('Ctrl+'+key)
  reserved.add('Shift+'+key)
}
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
  if(grid&&(isChat(id)||['gridQ','gridW','gridE'].includes(grid)||(classicKeys&&grid==='gridR')))return 'Used by '+labels[grid]+'. Change it under Grid first.'
  return ''
}
// Only defaults introduced after the original releases may yield to an
// earlier custom shortcut. Treat other duplicate entries as damaged data.
const laterDefaults=new Set(['wood','age3','trader','defend','unload','tree','stone','production','raid','deeds','spellbook',
  'armySpears','armyRanged','armyCavalry','armySiege'])
const laterGridDefaults=new Set(['patrol','garrison','returnWork','ping','attackPing','defendPing','queueMode','turnLeft','turnRight','teamColors','timer'])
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
      if((laterDefaults.has(id)||classicKeys&&laterGridDefaults.has(id))&&!Object.hasOwn(saved,id)&&
        Object.keys(saved).some(other=>Object.hasOwn(defaults,other)&&!isGrid(other)&&saved[other]===key)){
        bindings[id]=null
        continue
      }
      if(key===null){bindings[id]=null;continue}
      if(!valid(key)||seen.has(key))return {...defaults}
      seen.add(key);bindings[id]=key
    }
    // A saved layout predating the F slot may have reused that letter.
    if(classicKeys&&!Object.hasOwn(saved,'gridF')&&gridIDs.some(id=>id!=='gridF'&&bindings[id]==='F')){
      bindings.gridF=letters.find(k=>!Object.values(bindings).includes(k))||letters.find(k=>!gridOwner(bindings,k))
    }
    // A newly introduced action must also yield to a saved grid prefix.
    if(classicKeys)for(const id of laterGridDefaults){
      if(Object.hasOwn(bindings,id)&&!Object.hasOwn(saved,id)&&conflictReason(bindings,id,bindings[id]))bindings[id]=null
    }
    if(new Set(gridIDs.map(id=>bindings[id])).size!==gridIDs.length||
        Object.entries(bindings).some(([id,key])=>conflictReason(bindings,id,key)))return {...defaults}
  }catch{return {...defaults}}
  return bindings
}
loadProfile()
const owner=key=>globals.find(id=>key&&current[id]===key)||null
export const canUseBackquote=()=>!owner(specials.Backquote)&&!owner('Shift+'+specials.Backquote)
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
  const key=combo(event)
  const id=owner(key)
  if(id||!classicKeys)return isChat(id)?null:id
  // Alternate chords also work in windowed browsers that intercept Ctrl.
  const alt=({'Alt+G':'ping','Alt+C':'attackPing','Alt+V':'defendPing','Shift+G':'returnWork','Ctrl+B':'wood','Page Up':'returnWork'})[key]
  return alt&&current[alt]===defaults[alt]?alt:null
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
  if(desktop&&(key==='F8'||key==='Alt+Enter'))return {error:'Reserved by the Windows game. Choose another combination.'}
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
    const locked=document.querySelector('.battle')?.dataset?.keyboard==='locked'
    const hint=desktop?'Choose an action to reassign its shortcut.':locked?'Fullscreen hotkeys on · Ctrl + number saves a group · Hold Esc to exit fullscreen':
      canUseBackquote()?'Hold the key above Tab in place of Ctrl to avoid browser shortcuts.':'Alt + Shift + number saves a group. Unbind the key above Tab to use it as Ctrl.'
    const changes=Object.keys(defaults).filter(id=>current[id]!==defaults[id]).length
    root.innerHTML='<h2>Hotkeys</h2>'+
      '<div class="key-profiles" role="group" aria-label="Hotkey layout">'+
      '<button data-profile="classic" aria-pressed="'+classicKeys+'">Grid keys</button>'+
      '<button data-profile="original" aria-pressed="'+!classicKeys+'">Mook original</button></div>'+
      '<p class="key-intro">'+(classicKeys?gridText('Q W E R')+' building groups.':'Economy, military, advanced and defense menus.')+' Each layout saves its own hotkeys and macros here.</p>'+
      '<div class="key-search"><input type="search" maxlength="60" autocomplete="off" placeholder="Find an action or key" aria-label="Search all shortcuts"><button data-changes aria-pressed="'+changedOnly+'">Changed · '+changes+'</button></div>'+
      '<div class="tabs">'+[...Object.keys(pages),'Help'].map(category=>'<button data-page="'+category+'">'+category+'</button>').join('')+'</div>'+
      '<div class="key-scroll" tabindex="0" aria-label="Shortcuts"></div>'+
      '<p class="key-message" role="status">'+esc(feedback||hint)+'</p>'+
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
          if(term&&![name,label,key||'Unbound',binding(id)].some(s=>s.toLowerCase().includes(term)))return ''
          return '<button class="key-line" data-key="'+id+'"><span>'+label+(changed?'<small>Default  '+esc(key||'Unbound')+'</small>':'')+'</span><kbd class="'+(changed?'changed':'')+'">'+esc(binding(id))+'</kbd></button>'
        }).join('')
        if(!matches)return ''
        return (all?'<h3>'+name+'</h3>':'')+(name==='Grid'?'<p class="key-note">One letter per slot, shared across menus. Hold Shift to train five.</p>':'')+matches
      }).join('')
      scroll.innerHTML=!all&&page==='Help'?fixed.map(([heading,items])=>
        '<h3>'+heading+'</h3>'+helpRows(heading,items).map(([label,text])=>{
          const hint=heading==='Current grid'?gridText(text).replace('F1 selects',binding('military')+' selects'):text
          return '<div class="key-help"><b>'+esc(heading==='Current grid'?gridText(label):label)+'</b><span>'+esc(hint)+'</span></div>'
        }).join('')).join(''):
        rows||'<p class="key-note">'+(changedOnly&&!changes?'All shortcuts use their defaults.':'No shortcuts match. Try another action or key.')+'</p>'
      scroll.scrollTop=0
      scroll.querySelectorAll('[data-key]').forEach(b=>b.onclick=()=>{
        editing=b.dataset.key;offset=scroll.scrollTop;capture()
      })
    }
    search.value=query
    for(const b of root.querySelectorAll('[data-profile]'))b.onclick=()=>{
      if(b.getAttribute('aria-pressed')==='true')return
      const switched=setKeyProfile(b.dataset.profile)
      offset=0;query='';changedOnly=false
      list(switched?b.textContent+' selected. Your other layout is saved.':'Changes apply this session only. Device storage is unavailable.')
      find('[data-profile][aria-pressed=true]').focus()
    }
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
      confirmChoice('Reset hotkeys?','Restore defaults for '+(classicKeys?'Grid keys':'Mook original')+' only. Your other layout and macros stay as they are.','Reset all',()=>{current={...defaults};changedOnly=false;query='';saved('Default hotkeys restored.')})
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
    const key=defaults[editing],parts=(current[editing]||key||'A').split('+')
    const base=parts.pop(),grid=isGrid(editing)
    root.innerHTML='<h2>Change shortcut</h2><div class="key-capture" tabindex="0"><h3>'+labels[editing]+'</h3><kbd>'+esc(binding(editing))+'</kbd>'+
      '<p>'+(grid?'Press a letter for this grid slot or choose one below.':'Press a key combination, or choose one below.')+'</p></div>'+
      '<div class="key-picker">'+(grid?[]:mods).map(m=>'<button aria-pressed="'+parts.includes(m)+'" data-mod="'+m+'">'+m+'</button>').join('')+
      '<select aria-label="Shortcut key">'+(grid?letters:choices).map(v=>'<option '+(v===base?'selected':'')+'>'+esc(v)+'</option>').join('')+'</select></div>'+
      '<p class="key-message" role="status">Esc cancels. The default is '+esc(key||'Unbound')+'.</p>'+
      '<div class="key-links">'+(grid?'':'<button data-clear>Unbind</button>')+'<button data-default>Restore default</button></div>'+
      '<div class="key-footer"><button class="action outline" data-back>Cancel</button><button class="action gold" data-apply>Assign</button></div>'
    const listen=find('.key-capture'),picker=find('select')
    const value=()=>[...Array.from(root.querySelectorAll('[data-mod][aria-pressed=true]'),b=>b.dataset.mod),picker.value].join('+')
    const preview=()=>{
      find('kbd').textContent=value()
      const {error}=proposeBinding(editing,value())
      find('.key-message').textContent=error||('Esc cancels. The default is '+(key||'Unbound')+'.')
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
