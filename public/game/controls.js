// Input stays local. Only ordinary game commands pass through the relay.
// Selection, camera memory, key assignments and macros are private to a seat.
import {$,notice,dialog,sfx,classicKeys} from './common.js'
import {isLandmark} from './landmarks.js'
import {actionFor,binding,gridKey,gridSlot,textEntry} from './keymap.js'
import {runMacro} from './macros.js'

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
  q:{Q:'house',W:'mill',E:'lumber',R:'mine',F:'farm',S:'barracks',Z:'tower',D:'school'},
  w:{Q:'barracks',W:'range',E:'stable',D:'school'},
  e:{A:'workshop',S:'market',D:'monastery',Q:'blacksmith',W:'university'},
  g:{Q:'palisade',W:'gate',E:'wall',R:'stonegate',C:'castle',M:'monument'}
}
// The labels and physical slots of the age pages stay fixed when their
// shortcut letters are reassigned. The fourth page shares the former "g"
// panel internally so both layouts have the same Escape and Back behavior.
const agePlans={
  q:{Q:'house',W:'mill',E:'lumber',R:'mine',A:'farm',S:'barracks',D:'school',Z:'tower',X:'palisade',C:'gate'},
  w:{Q:'blacksmith',W:'market',A:'range',S:'stable',X:'wall',C:'stonegate'},
  e:{Q:'monastery',A:'workshop',Z:'castle'},
  g:{Q:'university',Z:'monument'}
}
export const plans={
  get q(){return classicKeys?agePlans.q:originalPlans.q},
  get w(){return classicKeys?agePlans.w:originalPlans.w},
  get e(){return classicKeys?agePlans.e:originalPlans.e},
  get g(){return classicKeys?agePlans.g:originalPlans.g}
}
// A construction submenu consumes the next key, not its opening prefix.
// Keep the labels derived from the same plan as the keyboard dispatcher.
export function buildBinding(type,grid,defend){
  const path=grid||(classicKeys?Object.keys(agePlans).find(name=>Object.values(agePlans[name]).includes(type)):
    ['house','tower','mill','lumber','mine','farm'].includes(type)?'q':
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
    if(ctrl){
      const merged=shift?[...stored,...owned]:owned
      groups[d]=[...new Set(merged.map(u=>u.id))]
      api.onGroups?.(groups,group)
      notice(groups[d].length?'Group '+d+' · '+groups[d].length+' selected':'Group '+d+' cleared',1300)
      return
    }
    if(!stored.length){notice('Select troops or buildings and press Ctrl + '+d+'.');return}
    const now=performance.now(),double=lastGroup===d&&now-lastPress<435
    select(shift?[...new Set([...owned,...stored])]:stored,false,double)
    lastPress=now;lastGroup=d
  }
  api.onGroups?.(groups,group)
  function tab(reverse){
    const selected=at().filter(e=>e.p===pid)
    const tag=selected.map(u=>u.id).join('/')
    if(!selected.length)return
    if(!tabState||tag!==tabState.tag){
      tabState={ids:selected.map(u=>u.id),types:[...new Set(selected.map(u=>u.type))],i:-1}
    }
    const {ids,types}=tabState
    if(types.length<2)return
    tabState.i=(tabState.i+(reverse?-1:1)+types.length+1)%(types.length+1)
    const type=types[tabState.i],list=ids.map(id=>g.ids[id]).filter(e=>e&&(!type||e.type===type))
    tabState.tag=list.map(e=>e.id).join('/')
    if(list.length)select(list)
  }
  const noArmy='No idle military units.'
  const idleArmy=()=>army().filter(e=>!e.order&&!e.foe)
  const civilians=()=>mine().filter(u=>u.type==='worker')
  const gather=type=>()=>cycle(civilians().filter(e=>e.order?.resource===type),'No villagers gathering '+type+'.')
  const buildings=(...types)=>()=>all(mine().filter(e=>types.includes(e.type)&&e.progress===1).sort((a,b)=>types.indexOf(a.type)-types.indexOf(b.type)),'No matching buildings.')
  const actions={
    ping:()=>api.ping?.(false),attackPing:()=>api.ping?.(false,'attack'),defendPing:()=>api.ping?.(false,'defend'),
    personalPing:()=>api.ping?.(true),lastPing:()=>api.lastPing?.(),
    town:findKeep, idle:findIdle, allIdle:()=>all(idle(),'All villagers are busy.'), scout:findScout,
    monk:()=>cycle(mine().filter(e=>e.type==='monk'),'Train a monk at a monastery or Town Center in Age II.'),
    trader:()=>cycle(mine().filter(e=>e.type==='trader').sort((a,b)=>Number(!!a.order)-Number(!!b.order)),'Train a trader at a market in Age II.'),
    age3:()=>{
      if(mode()||!at().some(e=>e.type==='keep'&&e.p===pid))return
      const age=g.players[pid].age
      if(age===2||age===3)product(age===2?'age3':'age4',false)
      else notice(age===1?'Advance to Age II first.':'Already in Age IV.')
    },
    deeds:()=>api.deeds(),
    spellbook:()=>{if(g.players[pid].book)api.spellbook()},
    production:()=>api.production(),
    raid:()=>api.raid(),
    latest:()=>{const last=latest();if(last)center(last.x,last.y);else focus(at())},
    tree:()=>useOrder('tree'),
    defend:()=>{if(!mode()&&at().length&&at().every(e=>e.type==='worker'&&e.p===pid))useOrder('defend')},
    shelter:()=>{if(!mode()&&at().some(e=>e.type==='worker'&&e.p===pid))useOrder('shelter')},
    returnWork:()=>useOrder('returnWork'),
    unload:()=>{if(!mode()&&at()[0]?.type==='keep'&&at()[0].p===pid)useOrder('unload')},
    idleArmy:()=>cycle(idleArmy(),noArmy), idleTroops:()=>all(idleArmy(),noArmy),army:findArmy,
    villagers:()=>all(civilians()),screen:()=>all(mine().filter(e=>unit(e)&&inView(e))),
    all:()=>all(mine().filter(unit)), military:buildings(...militaryTypes),economy:buildings('keep','market','monastery','mill','lumber','mine','house','farm'),
    tech:buildings('blacksmith','university','workshop'),
    landmarks:()=>all(mine().filter(e=>e.progress===1&&(e.type==='keep'||e.type==='monument'||isLandmark(e.type))),'No matching buildings.'),
    focus:()=>focus(at()),players:()=>$('#players').click(),minimap:()=>api.toggleMini?.(),
    follow,reset:startView,food:gather('food'),wood:gather('wood'),gold:gather('gold'),stone:gather('stone'),
    atlas:fieldMap,power:powerMode,pause:menu,attack:()=>useOrder('attackMove'),
    stop:()=>useOrder('stop'),hold:()=>useOrder('hold'),patrol:()=>useOrder('patrol'),cancelTrain,hotkeys:editBindings
  }
  function context(code,shift,macro){
    const selection=at(),head=selection[0]
    if(!head||head.p!==pid||mode())return false
    const key=code.startsWith('Key')?code.slice(3):''
    const slot=gridSlot(key)
    if(building(head)){
      const troops=militaryGrid(selection,g.players[pid].faction)
      if(troops){
        const choice=troops.units.find(t=>key===troops.keys[t])||
          (!classicKeys&&troops.units.find(t=>slot&&slot===troopKeys[t]))
        if(!choice)return false
        if(macro&&shift&&troops.automatic)notice('Select a paid production building to queue five.')
        else product(choice,shift&&!troops.automatic)
        return true
      }
      const index=['Q','W','E'].indexOf(slot)
      if(index===-1)return false
      const type=({keep:['worker','scout',g.players[pid].age>=2?'monk':'age'],market:['trader'],monastery:['monk'],mill:['tools'],lumber:['tools'],mine:['tools']})[head.type]?.[index]
      if(type){product(type,shift);return true}
    }
    if(head.type==='worker'&&selection.every(e=>e.type==='worker')){
      if(grid()){
        const type=slot&&plans[grid()]?.[slot]
        setGrid('')
        if(type==='monument'&&!g.objectives)return false
        if(type){
          if(type==='school'&&g.players[pid].faction!=='mooks')notice('Only Mook Heron can build Military Schools.')
          else product(type,shift)
          return true
        }
      }
      if(['Q','W','E'].includes(slot)){
        setGrid(slot.toLowerCase());sfx();return true
      }
      if(classicKeys&&slot==='R'){setGrid('g');sfx();return true}
    }
    return false
  }
  function handle(e,macro=false){
    if(textEntry(e))return
    const code=e.code||'',shift=e.shiftKey,ctrl=e.ctrlKey||e.metaKey,alt=e.altKey
    if(dialog.open){
      if(!macro&&!e.repeat&&(
        ($('.deed-book.in-field')&&actionFor(e)==='deeds')||
        ($('.in-battle')&&actionFor(e)==='atlas')||
        ($('#continue')&&(code==='F10'||actionFor(e)==='pause'))
      )){resume();e.preventDefault()}
      return
    }
    const fire=fn=>{e.preventDefault();if(!e.repeat)fn()}
    const d=/^(Digit|Numpad)([0-9])$/.exec(code)?.[2]
    if(d!==undefined){
      if(!macro&&!alt&&!ctrl&&!shift&&mode()==='book'&&/^[1-3]$/.test(d)){
        fire(()=>api.armCard(Number(d)-1))
      }else if(alt&&!macro&&!ctrl&&!shift&&d!=='0'){
        fire(()=>{
          let aborted=false
          const ran=runMacro(d,x=>{
            if(aborted)return
            const id=actionFor(x)
            const candidates=({
              idle:idle,allIdle:idle,army,screen:()=>mine().filter(u=>unit(u)&&inView(u)),idleArmy,idleTroops:idleArmy,
              military:()=>mine().filter(u=>militaryTypes.includes(u.type)&&u.progress===1),
              tech:()=>mine().filter(u=>['workshop','university','blacksmith'].includes(u.type)&&u.progress===1),
              monk:()=>mine().filter(u=>u.type==='monk'),scout:()=>mine().filter(u=>u.type==='scout'),
              trader:()=>mine().filter(u=>u.type==='trader'),
              villagers:civilians,
              food:()=>civilians().filter(w=>w.order?.resource==='food'),
              wood:()=>civilians().filter(w=>w.order?.resource==='wood'),
              gold:()=>civilians().filter(w=>w.order?.resource==='gold'),
              stone:()=>civilians().filter(w=>w.order?.resource==='stone')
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
        if(ctrl){bookmarks[code]={x:cam.x,y:cam.y,z:cam.zoom};notice('Camera saved · Shift + '+code,1400)}
        else if(bookmarks[code]){const s=bookmarks[code];center(s.x,s.y);cam.zoom=s.z}
        else notice('Save this camera with Ctrl + '+code+'.')
      })
      return
    }
    if(code==='Tab'&&!alt){fire(()=>tab(ctrl||shift));return}
    if(code==='Escape'&&!macro){fire(()=>{if(mode()||grid())clearMode();else if(at().length)select([]);else menu()});return}
    if(code==='F10'&&!macro){fire(menu);return}
    if(!ctrl&&!alt&&['Minus','Equal','NumpadAdd','NumpadSubtract'].includes(code)){
      fire(()=>zoom(code==='Minus'||code==='NumpadSubtract'?.86:1.17));return
    }
    if(!ctrl&&!shift&&!alt&&code.startsWith('Arrow')||alt&&!ctrl&&!shift&&/^Key[WASD]$/.test(code)){
      e.preventDefault();keys.add(code.startsWith('Key')?code.slice(3).toLowerCase():e.key.toLowerCase());return
    }
    if(!macro&&e.key==='?'&&!ctrl&&!alt){fire(help);return}
    if(!ctrl&&!alt&&!e.repeat&&context(code,shift,macro)){e.preventDefault();return}
    let action=actionFor(e)
    if(!shift&&ctrl&&!alt)action=code==='KeyH'?'town':code==='KeyM'?'army':action
    if(!action&&!ctrl&&!shift&&!alt&&code==='KeyI'&&binding('idle')==='.')action='idle'
    if(classicKeys&&!action&&shift&&!ctrl&&!alt){
      // Keep a held Shift available while arming the next waypoint. An
      // explicit binding such as Shift+Enter always wins over this fallback.
      const unshifted=actionFor({code,shiftKey:false})
      if(unshifted==='attack'||unshifted==='patrol')action=unshifted
    }
    if(macro&&['hotkeys','pause','atlas','minimap','players','follow','tree','production','raid','latest','deeds','spellbook','ping','attackPing','defendPing','personalPing','lastPing'].includes(action))return
    if(action&&Object.hasOwn(actions,action))fire(actions[action])
  }
  return e=>handle(e)
}
