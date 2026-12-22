// Input stays local. Only ordinary game commands pass through the relay.
// Selection, camera memory, key assignments and macros are private to a seat.
import {$,notice,dialog,sfx,classicKeys,desktop} from './common.js'
import {isLandmark} from './landmarks.js'
import {actionFor,binding,gridKey,canUseBackquote,gridSlot,siteNames,textEntry} from './keymap.js'
import {preferences} from './preferences.js'
import {runMacro} from './macros.js'
import {armyRoles,armyRole} from './army-groups.js'

// The command bar and the keyboard read the same layout. Paid production
// takes precedence in a mixed group so F1 never toggles automatic schools.
const militaryTypes=['barracks','range','stable','workshop','school']
const training={barracks:'spear',range:'archer',stable:'rider',workshop:'siege'}
const specialist={spear:'guard',archer:'crossbow',siege:'ram'}
export const troopKeys={spear:'Q',archer:'W',rider:'E',siege:'T'}
export function militaryGrid(selection,faction){
  if(!militaryTypes.includes(selection[0]?.type))return null
  const buildings=selection.filter(e=>e.progress===1&&e.p===selection[0].p)
  const types=new Set(buildings.map(e=>training[e.type]).filter(Boolean))
  const automatic=!types.size&&buildings.some(e=>e.type==='school')
  const units=Object.keys(troopKeys).filter(t=>automatic||types.has(t))
  const keys=Object.fromEntries(units.map(t=>[t,units.length===1?'Q':troopKeys[t]]))
  // The second recruit is contextual. Mixed groups keep all four role hotkeys,
  // and Tab narrows them to a site with a single specialist choice.
  const extra=!automatic&&units.length===1&&specialist[units[0]]
  if(extra){units.push(extra);keys[extra]=classicKeys?'W':'F'}
  if(extra==='ram'&&faction==='josh'){units.push('behemoth');keys.behemoth='Z'}
  for(const type of units)keys[type]=gridKey(keys[type])
  return {automatic,units,keys}
}
const originalPlans={
  q:{Q:'house',W:'mill',R:'mine',F:'farm',S:'barracks',Z:'tower',D:'school'},
  w:{Q:'barracks',W:'range',E:'stable',D:'school'},
  e:{A:'workshop',S:'market',D:'monastery',Q:'blacksmith'},
  g:{Q:'palisade',W:'gate',E:'wall',R:'stonegate',C:'castle',M:'monument'}
}
// The labels and physical slots of the age pages stay fixed when their
// shortcut letters are reassigned.
const agePlans={
  q:{Q:'house',W:'mill',R:'mine',A:'farm',S:'barracks',F:'school',Z:'tower',X:'palisade',C:'gate'},
  w:{Q:'blacksmith',W:'market',A:'range',S:'stable',X:'wall',C:'stonegate'},
  e:{Q:'monastery',A:'workshop',Z:'castle'},
  r:{Z:'monument'},
  g:{}
}
// The fourth building group is only useful in matches with Monument victory.
const buildPage=(slot,objectives)=>['Q','W','E'].includes(slot)||(slot==='R'&&classicKeys&&objectives)
export const plans={
  get q(){return classicKeys?agePlans.q:originalPlans.q},
  get w(){return classicKeys?agePlans.w:originalPlans.w},
  get e(){return classicKeys?agePlans.e:originalPlans.e},
  get r(){return classicKeys?agePlans.r:{}},
  get g(){return classicKeys?agePlans.g:originalPlans.g}
}
// A construction submenu consumes the next key, not its opening prefix.
// Keep the labels derived from the same plan as the keyboard dispatcher.
export function buildBinding(type,grid,defend){
  const path=grid||(classicKeys?Object.keys(agePlans).find(name=>Object.values(agePlans[name]).includes(type)):
    ['house','tower','mill','mine','farm'].includes(type)?'q':
    ['w','e','g'].find(name=>Object.values(plans[name]).includes(type)))
  if(!path)return ''
  const key=Object.keys(plans[path]).find(k=>plans[path][k]===type)
  if(!key)return ''
  if(grid)return gridKey(key)
  const prefix=path==='g'?(classicKeys?gridKey('R'):defend):gridKey(path.toUpperCase())
  return prefix==='Unbound'?'':prefix+' '+gridKey(key)
}
// Schools run independently. When their choices differ, synchronize to the
// requested unit without pausing schools already training it or losing time.
export function schoolChanges(schools,type){
  if(schools.every(b=>b.autoType===type&&!b.paused))return schools
  return schools.filter(b=>b.autoType!==type||b.paused)
}

// Specialists can share a base unit's combat role but have distinct portraits.
const selectionType=e=>e.variant||e.type

// The HUD covers parts of the viewport, including both horizontal edges.
// Capture mouse motion before any HUD controls can consume it.
export function edgeScrolling({listen,blocked,pan}){
  let direction
  const reset=()=>{direction=null}
  const inactive=()=>!preferences.edge||document.hidden||!document.hasFocus()||blocked()
  const axis=(position,size)=>position<10?-1:position>=size-10?1:0
  function track(ev){
    if(ev.pointerType!=='mouse'||ev.buttons||inactive())return reset()
    const x=axis(ev.clientX,window.innerWidth),y=axis(ev.clientY,window.innerHeight)
    direction=x||y?{x,y}:null
  }
  const capture={capture:true,passive:true}
  listen(window,'pointermove',track,capture)
  listen(window,'pointerout',ev=>{
    if(ev.relatedTarget||ev.pointerType!=='mouse')return
    // The browser may cover the edge with its toolbar and stop delivering
    // motion. Keep panning while focused, even if the last move skipped
    // the edge strip and only the exit event crossed it.
    if(ev.buttons)return reset()
    if(!direction)track(ev)
  },capture)
  listen(window,'pointerover',ev=>{
    if(!ev.relatedTarget&&direction)track(ev)
  },capture)
  for(const event of ['pointerdown','pointercancel','resize','blur'])listen(window,event,reset,capture)
  listen(document,'visibilitychange',reset)
  function update(dt){
    if(!direction)return
    if(inactive())return reset()
    const {x,y}=direction,d=Math.min(dt,40)*.44*preferences.panSpeed/100/(x&&y?Math.SQRT2:1)
    pan(x*d,y*d)
  }
  return {reset,update}
}

export function fieldSelection({pid,at,mine,inView,select}){
  let lastClick
  const reset=()=>{lastClick=null}
  const owned=()=>at().filter(e=>e.p===pid)
  // Shift adds a whole group, even when a drag overlaps a previous selection.
  // Only a single Shift-click toggles membership.
  function box(list,ev){
    reset()
    if(ev.shiftKey&&!list.length)return
    select(ev.shiftKey?[...new Set([...owned(),...list])]:list)
  }
  function click(e,ev){
    if(!e||e.p!==pid){
      reset()
      if(!ev.shiftKey)select(e?[e]:[])
      return
    }
    const now=performance.now(),shift=!!ev.shiftKey
    const double=lastClick?.id===e.id&&lastClick.shift===shift&&now-lastClick.time<350
    if(double||ev.ctrlKey||ev.metaKey){
      // A sprite straddling the edge is visible even if its feet are offscreen.
      box(mine().filter(u=>selectionType(u)===selectionType(e)&&(u.id===e.id||inView(u))),ev)
      return
    }
    const previous=shift?owned():[]
    select(previous.includes(e)?previous.filter(u=>u!==e):[...previous,e])
    lastClick={id:e.id,time:now,shift}
  }
  return {click,box,reset}
}

export function battleKeys(api){
  const {g,pid,keys,cam,at,select,mine,cycle,inView,unit,building,focus,center,findIdle,findScout,findArmy,
    idle,army,findKeep,useOrder,fieldMap,powerMode,menu,help,zoom,startView,resume,product,clearMode,mode,
    editBindings,cancelTrain,setGrid,grid,follow,latest} = api
  const groups={},bookmarks={}
  let lastGroup='',lastPress=0,tabState
  function all(list,msg='No matching units.'){
    if(list.length)select(list)
    else notice(msg)
  }
  function group(d,ctrl,shift){
    const owned=at().filter(e=>e.p===pid),stored=(groups[d]||[]).map(id=>g.ids[id]).filter(Boolean)
    if(ctrl||classicKeys&&shift){
      lastGroup=''
      if(classicKeys&&preferences.exclusive&&owned.length){
        const moving=new Set(owned.map(u=>u.id))
        for(const id of Object.keys(groups))if(id!==d)groups[id]=groups[id].filter(i=>!moving.has(i))
      }
      const merged=shift?[...stored,...owned]:owned
      groups[d]=[...new Set(merged.map(u=>u.id))]
      api.onGroups?.(groups,group)
      notice(groups[d].length?'Group '+d+' · '+groups[d].length+' selected':'Group '+d+' cleared',1300)
      return
    }
    if(!stored.length){notice('Save a selection with '+(desktop||api.hasLock?.()?'Ctrl':'Alt + Shift')+' + '+d+'.');return}
    const now=performance.now(),double=lastGroup===d&&now-lastPress<435
    tabState=null
    select(shift?[...new Set([...owned,...stored])]:stored,false,double||classicKeys&&preferences.focusGroups)
    lastPress=now;lastGroup=d
  }
  function removeFromGroups(digit){
    const remove=new Set(at().filter(e=>e.p===pid).map(e=>e.id))
    let changed=false
    for(const [key,ids] of Object.entries(groups)){
      if(digit!==undefined&&key!==digit)continue
      const remaining=ids.filter(id=>!remove.has(id))
      if(remaining.length===ids.length)continue
      groups[key]=remaining
      changed=true
    }
    if(!changed){notice('No selected members in '+(digit?'group '+digit:'any group')+'.');return}
    lastGroup=''
    api.onGroups?.(groups,group)
    notice('Selection removed from '+(digit?'group '+digit:'all groups')+'.',1300)
  }
  api.onGroups?.(groups,group)
  const available=e=>e?.p===pid&&(e.hp==null||e.hp>0)
  function tab(reverse=false){
    const selected=at().filter(available)
    const tag=selected.map(u=>u.id).join('/')
    if(!selected.length){tabState=null;return}
    if(!tabState||tag!==tabState.tag){
      // Mixed armies and building groups cycle by type. A group of
      // identical buildings can also be inspected one site at a time.
      const buckets=new Map()
      for(const e of selected){
        const kind=selectionType(e)
        if(!buckets.has(kind))buckets.set(kind,[])
        buckets.get(kind).push(e.id)
      }
      const ids=selected.map(u=>u.id)
      const groups=buckets.size===1&&selected.every(building)?ids.map(id=>[id]):[...buckets.values()]
      if(groups.length<2){tabState=null;return}
      tabState={groups:[ids,...groups],i:0,tag}
    }
    const {groups}=tabState
    // A production site can be destroyed while a different tab is active.
    for(let step=0;step<groups.length;step++){
      tabState.i=(tabState.i+(reverse?-1:1)+groups.length)%groups.length
      const list=groups[tabState.i].map(id=>g.ids[id]).filter(available)
      if(!list.length)continue
      tabState.tag=list.map(e=>e.id).join('/')
      select(list)
      return
    }
  }
  const noArmy='No idle military units.'
  const idleArmy=()=>army().filter(e=>!e.order&&!e.foe)
  const civilians=()=>mine().filter(u=>u.type==='worker')
  const gathering=type=>civilians().filter(e=>e.order?.resource===type||type==='wood'&&e.order?.kind==='clear')
  const gather=type=>()=>cycle(gathering(type),type==='wood'?'No villagers clearing trees.':'No villagers gathering '+type+'.')
  const categories={
    military:militaryTypes,economy:['keep','market','monastery','mill','mine','house','farm'],
    tech:['blacksmith','workshop'],landmarks:['keep','landmark','monument']
  }
  function matchingSites(types){
    const rank=e=>types.indexOf(isLandmark(e.type)?'landmark':e.type)
    return mine().filter(e=>available(e)&&e.progress===1&&rank(e)>=0).sort((a,b)=>rank(a)-rank(b))
  }
  let lastSiteKey='',lastSiteTime=0
  function pickSites(key,list,append){
    if(!list.length){notice('No matching finished buildings.');return}
    const now=performance.now(),current=at()
    const double=!append&&key===lastSiteKey&&now-lastSiteTime<435&&
      current.length===list.length&&current.every((e,i)=>e.id===list[i].id)
    lastSiteKey=append?'':key
    lastSiteTime=now
    tabState=null
    select(append?[...new Set([...current.filter(available),...list])]:list,false,double)
  }
  function selectCategory(id,append=false){
    if(Object.hasOwn(categories,id))pickSites(id,matchingSites(categories[id]),append)
  }
  function selectType(type,append=false){
    if(Object.hasOwn(siteNames,type))pickSites(type,matchingSites([type]),append)
  }
  function cycleType(type,reverse=false){
    if(!Object.hasOwn(siteNames,type))return
    const sites=matchingSites([type])
    if(reverse)sites.reverse()
    tabState=null
    cycle(sites,'No matching finished buildings.')
  }
  api.onBuildingKeys?.({selectType,cycleType,tab,selectCategory})
  const actions={
    ping:()=>api.ping?.(false),attackPing:()=>api.ping?.(false,'attack'),defendPing:()=>api.ping?.(false,'defend'),
    personalPing:()=>api.ping?.(true),lastPing:()=>api.lastPing?.(),
    town:()=>matchingSites(['keep']).length>1?cycleType('keep'):findKeep(),
    idle:()=>{
      if(!classicKeys)return findIdle()
      const traders=mine().filter(t=>t.type==='trader'&&available(t)&&!t.order&&!t.pending?.length)
      if(traders.length)cycle([...idle(),...traders],'All economy units are busy.')
      else findIdle()
    }, allIdle:()=>all(idle(),'All villagers are busy.'), scout:findScout,
    monk:()=>cycle(mine().filter(e=>e.type==='monk'),'Train a monk at a monastery or Town Center in Age II.'),
    trader:()=>cycle(mine().filter(e=>e.type==='trader').sort((a,b)=>Number(!!a.order)-Number(!!b.order)),'Train a trader at a market in Age II.'),
    age3:()=>{
      if(mode())return
      if(classicKeys&&!grid()&&g.landmarks&&at().some(e=>e.p===pid&&(e.type==='worker'||e.type==='keep'))){
        useOrder('landmark')
        return
      }
      if(!at().some(e=>e.type==='keep'&&e.p===pid))return
      const age=g.players[pid].age
      if(age===2)product('age3',false)
      else notice(age===1?'Advance to Age II first.':'Already in Age III.')
    },
    deeds:()=>api.deeds(),
    spellbook:()=>{if(g.players[pid].book)api.spellbook()},
    production:()=>api.production(),
    raid:()=>api.raid(),
    latest:()=>{const last=latest();if(last)center(last.x,last.y);else focus(at())},
    tree:()=>useOrder('tree'),
    defend:()=>{if(!mode()&&at().length&&at().every(e=>e.type==='worker'&&e.p===pid))useOrder('defend')},
    shelter:()=>{if(!mode()&&at().some(e=>e.type==='worker'&&e.p===pid))useOrder('shelter')},
    garrison:()=>{if(!mode()&&at().some(e=>e.type==='worker'&&e.p===pid))useOrder('garrison')},
    returnWork:()=>useOrder('returnWork'),
    unload:()=>{if(!mode()&&at()[0]?.type==='keep'&&at()[0].p===pid)useOrder('unload')},
    idleArmy:()=>cycle(idleArmy(),noArmy), idleTroops:()=>all(idleArmy(),noArmy),army:findArmy,
    villagers:()=>all(civilians()),screen:()=>all(mine().filter(e=>unit(e)&&inView(e))),
    all:()=>all(mine().filter(unit)),
    focus:()=>focus(at()),players:()=>$('#players').click(),minimap:()=>api.toggleMini?.(),
    follow,reset:()=>classicKeys&&api.resetCamera?api.resetCamera():startView(),
    food:gather('food'),gold:gather('gold'),wood:gather('wood'),stone:gather('stone'),
    turnLeft:()=>api.rotate?.(-Math.PI/4),turnRight:()=>api.rotate?.(Math.PI/4),
    queueMode:()=>api.queueMode?.(),timer:()=>api.toggleTimer?.(),teamColors:()=>api.teamColors?.(),
    atlas:fieldMap,power:powerMode,pause:menu,attack:()=>useOrder('attackMove'),
    stop:()=>useOrder('stop'),hold:()=>useOrder('hold'),patrol:()=>useOrder('patrol'),cancelTrain,hotkeys:editBindings
  }
  for(const id of Object.keys(categories))actions[id]=()=>selectCategory(id)
  for(const {id,action} of armyRoles)actions[action]=()=>api.armyGroup?.(id)
  for(const type of Object.keys(siteNames)){
    actions['allSite_'+type]=()=>selectType(type)
    if(type!=='keep')actions['cycleSite_'+type]=()=>cycleType(type)
  }
  function context(code,shift,macro){
    const selection=at(),head=selection[0]
    if(!head||head.p!==pid)return false
    const key=code.startsWith('Key')?code.slice(3):''
    const slot=gridSlot(key)
    // In a Shift-mixed selection the first member determines which panel
    // is shown. Extra buildings do not change a villager's construction grid.
    const builders=head.type==='worker'&&selection.every(e=>e.p===pid&&(e.type==='worker'||building(e)))
    if(mode()){
      // The previous placement or attack tool stays armed while Shift is
      // held. Let villagers switch plans without dropping that modifier.
      if(!shift||!buildPage(slot,g.objectives)||!['build','move','attackMove','patrol'].includes(mode())||
          !builders)return false
      clearMode()
    }
    if(building(head)){
      if(classicKeys&&head.type==='keep'&&slot==='D'&&!shift&&!macro&&api.canRelease?.(head)){
        useOrder('unload')
        return true
      }
      const troops=militaryGrid(selection,g.players[pid].faction)
      if(troops){
        const choice=troops.units.find(t=>key===troops.keys[t])||
          (!classicKeys&&troops.units.find(t=>slot&&slot===troopKeys[t]))
        if(choice){
          if(macro&&shift&&troops.automatic)notice('Select a paid production building to queue five.')
          else product(choice,shift&&!troops.automatic)
          return true
        }
      }
      // The panel knows which upgrades are displayed at this site. Leave
      // training (including Quakehorn on Z) and saved macros unchanged.
      if(classicKeys&&!shift&&!macro&&['A','S','D','Z','X','C'].includes(slot)&&
        api.siteStudy?.(slot))return true
      if(troops)return false
      const index=['Q','W','E'].indexOf(slot)
      if(index===-1)return false
      const type=({keep:['worker','scout',g.players[pid].age>=2?'monk':'age'],market:['trader'],monastery:g.players[pid].faction==='husky'?['monk','planeswalker']:['monk'],mill:['tools'],mine:['tools']})[head.type]?.[index]
      if(type){product(type,shift);return true}
    }
    if(builders){
      if(grid()){
        // Support saved command sequences from before the school and
        // monument were moved to the F and R Z slots.
        const old=macro&&classicKeys&&({qD:'school',eX:'monument'})[grid()+slot]
        const type=slot&&(plans[grid()]?.[slot]||old)
        setGrid('')
        if(type==='monument'&&!g.objectives)return false
        if(type){
          if(type==='school'&&g.players[pid].faction!=='mooks')notice('Only Mook Heron can build Military Schools.')
          else product(type,shift)
          return true
        }
      }
      if(buildPage(slot,g.objectives)){
        setGrid(slot.toLowerCase());sfx();return true
      }
    }
    return false
  }
  // Browser tab shortcuts can be consumed before a page gets keydown.
  // The physical key above Tab works as an additional in-game Ctrl key.
  let browserCtrl=false
  function release(){
    if(browserCtrl)api.onModifier?.(false)
    browserCtrl=false
  }
  api.onRelease?.(release)
  function handle(e,macro=false){
    if(textEntry(e)){release();return}
    const code=e.code||'',shift=e.shiftKey,alt=e.altKey
    if(dialog.open)release()
    if(!desktop&&!macro&&!dialog.open&&code==='Backquote'&&!e.metaKey&&!e.ctrlKey&&!alt&&canUseBackquote()){
      e.preventDefault()
      if(!e.repeat){browserCtrl=true;api.onModifier?.(true)}
      return
    }
    const ctrl=e.ctrlKey||e.metaKey||(!macro&&browserCtrl)
    const shortcut=browserCtrl&&!macro?{code,shiftKey:shift,altKey:alt,ctrlKey:true,repeat:e.repeat}:e
    if(dialog.open){
      if(!macro&&!e.repeat&&(
        ($('.deed-book.in-field')&&actionFor(e)==='deeds')||
        ($('.in-battle')&&actionFor(e)==='atlas')||
        ($('#continue')&&(code==='F10'||actionFor(e)==='pause'))
      )){resume();e.preventDefault()}
      return
    }
    const fire=fn=>{e.preventDefault();if(!e.repeat)fn()}
    if(classicKeys&&!macro&&!alt&&!ctrl&&!shift&&['Numpad4','Numpad6','Numpad0'].includes(code)){
      fire(code==='Numpad0'?actions.reset:code==='Numpad4'?actions.turnRight:actions.turnLeft)
      return
    }
    const d=/^(Digit|Numpad)([0-9])$/.exec(code)?.[2]
    if(d!==undefined){
      if(!macro&&!alt&&!ctrl&&!shift&&mode()==='book'&&/^[1-3]$/.test(d)){
        fire(()=>api.armCard(Number(d)-1))
      }else if(!desktop&&alt&&shift&&!ctrl&&!macro){
        fire(()=>group(d,true,false))
      }else if(alt&&ctrl&&!macro&&!shift){
        fire(()=>removeFromGroups(d))
      }else if(alt&&!macro&&!ctrl&&!shift&&d!=='0'){
        fire(()=>{
          let aborted=false
          const ran=runMacro(d,x=>{
            if(aborted)return
            const id=actionFor(x)
            const candidates=({
              idle:idle,allIdle:idle,army,screen:()=>mine().filter(u=>unit(u)&&inView(u)),idleArmy,idleTroops:idleArmy,
              military:()=>mine().filter(u=>militaryTypes.includes(u.type)&&u.progress===1),
              tech:()=>mine().filter(u=>['workshop','blacksmith'].includes(u.type)&&u.progress===1),
              monk:()=>mine().filter(u=>u.type==='monk'),scout:()=>mine().filter(u=>u.type==='scout'),
              trader:()=>mine().filter(u=>u.type==='trader'),
              villagers:civilians,
              ...Object.fromEntries(armyRoles.map(role=>[role.action,()=>army().filter(u=>armyRole(u)===role.id)])),
              wood:()=>gathering('wood'),stone:()=>gathering('stone'),
              food:()=>gathering('food'),gold:()=>gathering('gold'),
            })[id]
            if(candidates&&!candidates().length)aborted=true
            if(!x.ctrlKey&&!x.shiftKey&&/^Digit/.test(x.code)&&!groups[x.code.at(-1)]?.some(n=>g.ids[n]))aborted=true
            handle(x,true)
          })
          if(!ran)notice('No active macro. Check the sequence in Macros.')
        })
      }else if(!alt)fire(()=>group(d,ctrl,shift))
      return
    }
    if(/^F[1-8]$/.test(code)&&(!!shift!==!!ctrl)&&!alt){
      fire(()=>{
        if(ctrl){bookmarks[code]={x:cam.x,y:cam.y,z:cam.zoom,angle:cam.angle};notice('Camera saved · Shift + '+code,1400)}
        else if(bookmarks[code]){const s=bookmarks[code];center(s.x,s.y);cam.zoom=s.z;if(s.angle!==undefined)cam.angle=s.angle}
        else notice('Save this camera with '+(desktop?'Ctrl':'the key above Tab')+' + '+code+'.')
      })
      return
    }
    if(code==='Tab'&&!alt){fire(()=>tab(ctrl||shift));return}
    if(code==='Escape'&&!macro){fire(()=>{if(mode()||grid()){if(!api.back?.())clearMode()}else if(at().length)select([]);else menu()});return}
    if(code==='F10'&&!macro){fire(menu);return}
    if(classicKeys&&!macro&&ctrl&&!alt&&!shift&&['ArrowUp','ArrowDown'].includes(code)){
      fire(code==='ArrowUp'?actions.allIdle:actions.idleTroops);return
    }
    if(!alt&&(['Minus','Equal','NumpadAdd','NumpadSubtract'].includes(code)||
      (!desktop&&ctrl&&['+','=','-'].includes(e.key)))){
      const out=code==='Minus'||code==='NumpadSubtract'||e.key==='-'
      fire(()=>zoom(out?.86:1.17));return
    }
    if(!ctrl&&!shift&&!alt&&code.startsWith('Arrow')||alt&&!ctrl&&!shift&&/^Key[WASD]$/.test(code)){
      e.preventDefault();keys.add(code.startsWith('Key')?code.slice(3).toLowerCase():e.key.toLowerCase());return
    }
    if(!macro&&e.key==='?'&&!ctrl&&!alt){fire(help);return}
    if(!ctrl&&!alt&&!e.repeat&&context(code,shift,macro)){e.preventDefault();return}
    if(classicKeys&&!ctrl&&!alt&&e.repeat&&gridSlot(code.slice(3))){e.preventDefault();return}
    let action=actionFor(shortcut)
    // Auto-repeat must not fall through to a browser command such as Find.
    if(!desktop&&!macro&&e.repeat&&(ctrl||alt||/^F[0-9]+$/.test(code))&&actionFor({code,ctrlKey:ctrl,shiftKey:shift,altKey:alt})){
      e.preventDefault();return
    }
    if(!macro&&!action&&ctrl&&!alt&&!shift&&code==='Backspace'){fire(()=>removeFromGroups());return}
    if(!shift&&ctrl&&!alt&&code==='KeyH'){fire(findKeep);return}
    if(!shift&&ctrl&&!alt&&code==='KeyM')action='army'
    // The same remappable key shelters villagers or aims a production
    // building's rally point. Existing shelter macros never arm a pointer.
    if(classicKeys&&!macro&&action==='shelter'&&!mode()){
      const selection=at(),head=selection[0]
      if(head?.p===pid&&building(head)&&api.canRally?.()){
        fire(()=>useOrder('rally'))
        return
      }
    }
    if(classicKeys&&action==='patrol'&&!at().some(e=>e.p===pid&&unit(e)))return
    if(!action&&!ctrl&&!shift&&!alt&&code==='KeyI'&&binding('idle')==='.')action='idle'
    if(!action&&shift&&!ctrl&&!alt){
      // Keep a held Shift available while arming the next waypoint. An
      // explicit binding such as Shift+Enter always wins over this fallback.
      const unshifted=actionFor({code,shiftKey:false})
      if(unshifted==='attack'||unshifted==='patrol'||unshifted==='hold')action=unshifted
    }
    if(macro&&['hotkeys','pause','atlas','minimap','players','follow','tree','production','raid','latest','deeds','spellbook','ping','attackPing','defendPing','personalPing','lastPing'].includes(action))return
    if(action&&Object.hasOwn(actions,action))fire(actions[action])
  }
  return e=>handle(e)
}
