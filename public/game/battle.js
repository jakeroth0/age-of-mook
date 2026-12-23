import {queueStacks,queueSummary} from './queue-view.js'
import {QUEUE_LIMIT} from './queue-limit.js'
import {canRally} from './orders.js'
import {openSettings,menuNavigation} from './settings.js'
import {preferences,setControl} from './preferences.js'
import {colorView,toggleTeamColors} from './colors.js'
import {networkPanel} from './network.js'
import {createPredictions} from './predictions.js'
import {spellbook,manaError} from './spellbook.js'
import {spellTargets} from './spells.js'
import {CARDS} from './cards.js'
import {placementInfo} from './placement.js'
import {wallTool} from './wall-tool.js'
import {battleActivity} from './activity.js'
import {construction,emblem} from './command-grid.js'
import {selectionInfo,selectionStyle} from './selection-info.js'
import {buildingPanel,distributeTraining} from './building-panel.js'
import {gatherMeter,shortages,compass} from './field-info.js'
import {tapIntent,touchGestures} from './touch-gestures.js'
import {touchHud,touchLayout,touchPlans} from './touch-hud.js'
import {hintLine} from './first-hints.js'
import {markPlayed} from './first-visit.js'
import {armyPanel} from './army-panel.js'
import {armyRole} from './army-groups.js'
import {battleHud} from './battle-hud.js'
import {createAutoVillagers} from './auto-villagers.js'
import {createAutoHelp} from './auto-help.js'
import {battleKeys,edgeScrolling,fieldSelection,militaryGrid,plans,schoolChanges,buildBinding} from './controls.js'
import {editKeys,binding,gridKey,gridText,textEntry} from './keymap.js'
import {fullscreenKeys,fullscreenReminder,guardShortcut} from './fullscreen-keys.js'
import {editMacros} from './macros.js'
import {editBalance} from './lab.js'
import {TYPES,hasBehemoth,powerFor,applyTuning,statsFor,command,tick,cost,vision,schoolTime} from './sim.js'
import {unitName,skin,unitTip,duties} from './lineups.js'
import {roster} from './roster.js'
import {showDeeds,deedTracker} from './deed-ui.js'
import {showReport} from './results.js'
import {counters} from './results-data.js'
import {playerScore,scoreGuide} from './score.js'
import {createCoach} from './coach-ui.js'
import {landmarkPlan} from './coach.js'
import {villagerGoal} from './town-plan.js'
import {helperButton,bindHelper,helping,onHelper} from './assist-switches.js'
import {communications} from './communications.js'
import {isSandbox} from './sandbox.js'
import {sandboxTools} from './sandbox-ui.js'
import {openTree} from './tree-ui.js'
import {PATHS} from './paths.js'
import {capacity,isFence,buildingSegment,heldUp} from './defenses.js'
import {farmer} from './harvest.js'
import {monumentError} from './objectives.js'
import {victoryText,victoryTracker,victoryStyle} from './victory-ui.js'
import {ageFor as ageTarget,researchError} from './progression.js'
import {isLandmark,landmarkInfo,landmarkError} from './landmarks.js'
import {davisRank,davisRanks,davisTaxes} from './davis.js'
import {fieldGuide} from './atlas.js'
import {createWorld} from './world.js'
import {currency,currencyIcon,food,foodIcon} from './currency.js'
import {tradeGold} from './trade.js'
import {gatherPercent} from './economy.js'
import {drawSprite,spriteSize} from './sprites.js'
import {routeReplies} from './soundscape.js'
import {createEarshot} from './earshot.js'
import {$,app,I,esc,clans,soundtrack,clamp,badge,sfx,clanSound,guide,dialog,hideModal,showModal,notice,read,save,fullControl,toggleFull,desktop,soundControl,iconButton,maps,levels,classicKeys} from './common.js'

const unit=e=>e&&TYPES[e.type].kind==='unit', building=e=>e&&TYPES[e.type].kind==='building'
const formatTime=t=>[Math.floor(t/600),Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':')
const resIcon={food:'Grape',wood:'Logs',stone:'Mountain',pop:'UsersRound'}
const ageNumeral=['','I','II','III','IV']
const ageName=n=>'Age '+ageNumeral[n]
const unlock={planeswalker:2,workshop:2,market:2,monastery:2,blacksmith:2,wall:2,stonegate:2,castle:3,monument:3,guard:TYPES.guard.minAge,crossbow:TYPES.crossbow.minAge,ram:TYPES.ram.minAge,behemoth:TYPES.behemoth.minAge}
const gatheringSites={mill:'food',mine:'gold'}
const lineBuild=type=>type==='palisade'||type==='wall'
const gateBase={gate:'palisade',stonegate:'wall'}
const seats=b=>b.garrison?.length||0
const deposit=e=>e.type==='keep'||e.type==='monastery'&&e.progress===1
const tips={
  get keep(){return gridText('Q villager · W scout · Choose Advance to enter a new age.')},
  farm:'One villager grows food indefinitely. Click a mill to fill one of eight nearby plots.',
  deer:'Send a villager to hunt and gather food.',
  palisade:'Drag a line, or click one end and then the other. Hold Shift to add corners.',
  gate:'Place on clear ground or your palisade, even during construction. Opens for your team when finished.',
  wall:'Drag a line, or click one end and then the other. Hold Shift to add corners.',
  stonegate:'Place on clear ground or your stone wall, even during construction. Opens for your team when finished.',
  monument:'Defend this Monument for two minutes after construction to win. One per player.',
  castle:'Fortify a pass or protect your town with a strong defensive building.',
  blacksmith:'Research weapons and armor for your army.',
  monastery:'Trains monks and stores Bud Light cans. Rally to a can to send a monk.',
  monk:'Recovers Bud Light cans. Cannot attack.',
  relic:'Send a monk to collect this can.',
  market:'Trains traders. Set a rally point on a trading post or allied market.',
  trader:'Earns currency for each completed round trip. Cannot attack.',
  post:'Send a trader from your market to start a route.',
  mill:'Boosts food gathering by 15% within 7 tiles.',
  mine:'Boosts gold gathering by 15% within 7 tiles.',
  tools:'Raise this building’s gathering bonus from 15% to 30%. Nearby bonuses do not stack.',
  worker:'Gathers resources, builds and repairs.',
  scout:'Fast explorer with long sight.',
  house:'Adds 8 population, up to 200.',
  barracks:'Trains spearmen to counter riders and armored guards from Age II.',
  range:'Trains archers to counter spearmen and crossbows from Age III.',
  stable:'Trains riders to run down archers and exposed siege.',
  school:'Automatically trains one free unit at a time. Change the unit to restart or select it again to pause or resume.',
  workshop:'Trains long-range catapults and battering rams. Requires Age II.',
  tower:'Automatically shoots at nearby enemies.',
  age:'Unlocks smithing, stone defenses, trade, siege and monks.',
  age3:'Unlocks castles, tougher and harder-hitting troops, and +50% trade income.',
  spear:'Counters riders in close combat.',
  archer:'Counters spearmen from range.',
  rider:'Fast cavalry. Counters archers and exposed siege.',
  siege:'Splash damage. Outranges Town Centers and towers.',
  food:'Send villagers to collect food.',
  gold:'Send villagers to mine gold.',
  wood:'Send villagers to clear a path or a building site.'
}
const actions={
  attackMove:['Swords','Attack-move','Fight every enemy on the way to a point.','Q'],
  stop:['Hand','Stop','Clear orders and stand ready.','S'],
  hold:['Shield','Hold','Stand ground and fight enemies in range.','V'],
  patrol:['RotateCcw','Patrol','March back and forth along a route.','P'],
  rally:['Flag','Rally','Choose where newly trained units should go.',''],
  trade:['Coins','Trade','Choose a trading post or allied market. Traders repeat this route automatically.',''],
  economy:['Pickaxe','Economy','Build a farm, mill or mining camp.','Q'],
  defend:['ShieldCheck','Defense','Build walls, gates and castles.','G'],
  village:['House','Age I','Housing, gathering, barracks, towers and wooden defenses.','Q'],
  feudal:['Swords','Age II','Blacksmith, market, ranges, stables and stone defenses.','W'],
  stronghold:['Castle','Age III','Monastery, siege workshop and castle.','E'],
  wonder:['Castle','Wonder','Build a Monument in Open victory.','R'],
  garrison:['Shield','Garrison','Choose a Town Center to shelter these villagers.','F'],
  shelter:['ShieldCheck','Shelter','Send selected villagers to your Town Center. Up to seven can shelter there.','G'],
  research:['BookOpen','Research','See technologies available at this building.',''],
  unload:['LogOut','Release','Send all sheltered villagers out of the Town Center.','X'],
  military:['Swords','Military','Build a barracks, archery range or stable.','W'],
  advanced:['Anvil','Advanced','Build a workshop, market, monastery or blacksmith.','E'],
  back:['RotateCcw','Back','Return to building choices.','Esc'],
  undo:['X','Cancel last','Remove the last production order and refund its cost.','Delete'],
  landmark:['Castle','Age up','Choose an age landmark for your villagers to build.','B'],
  abandon:['X','Cancel build','Abandon this foundation and refund the cost.','Delete'],
  clear:['X','Deselect','Clear selection.','Esc'],
  move:['Navigation','Move','Move to a point without fighting.',''],
  cancel:['X','Cancel','Cancel the current command.','Esc'],
  clearStart:['X','Clear start','Pick another start for this wall. Press again to put the tool away.','Esc']
}
// A compact visual caption preserves the full spoken command name.
const compact={economy:'Econ',advanced:'Tech',military:'Army',defend:'Walls',tower:'Tower',undo:'Cancel',school:'School',scout:'Scout',
  stonegate:'Stone gate',gate:'Gate',wall:'Wall',blacksmith:'Smith',mine:'Mine',workshop:'Siege',
  attackMove:'Attack',research:'Tech',age:'Age up',age3:'Age up',unload:'Exit',ram:'Ram',monument:'Monu\u00adment'}
const captionFor=(key,value)=>'<span'+(compact[key]?' data-compact="'+compact[key]+'"':'')+'>'+value+'</span>'
const shortcuts=[
  ['idle','Pickaxe','Idle','.','Cycle idle villagers · Shift-click to select all idle villagers'],
  ['scout','Compass','Scout','/','Find a scout'],
  ['army','Swords','Army','Ctrl+M','Select all military units · Click again to center on them'],
  ['home','Castle','TC','H','Go to your Town Center'],
  ['tree','BookOpenText','Tech Tree','B','Explore age choices and research'],
  ['atlas','Map','Map','M','Open the field map'],
  ['deeds','ShieldCheck','Deeds','L','See your clan’s optional goals and earned stories'],
  ['box','Scan','Box','','Drag a selection box']
]
function sprite(el,type,owner,model){
  if(!el)return
  const color=owner.color
  const e={type,p:0,id:1,progress:1,hit:-100,queue:[],faction:owner.faction,age:owner.age,tree:model?.tree,carrying:model?.carrying,hunted:model?.hunted,order:model?.order,relics:model?.relics,upgraded:model?.upgraded}
  const {width,height,radius}=spriteSize(e),s=Math.min(102/width,100/(height+radius*.4))
  const c=el.getContext('2d')
  c.save();c.clearRect(0,0,120,120)
  c.translate(60,type==='farm'?60:60+s*(height-radius*.4)/2);c.scale(s,s);drawSprite(c,e,color,0,false,1);c.restore()
}
function miniature(type){
  if(type==='tools')return I('Hammer')
  if(ageTarget[type])return '<b class="age-icon">'+ageNumeral[ageTarget[type]]+'</b>'
  return '<canvas data-sprite="'+type+'" width="120" height="120"></canvas>'
}
// Use the same rounded, tuned per-resource costs as the simulation.
function priceSavings(regular,paid,resource){
  return Object.entries(regular).filter(([k,n])=>n>(paid[k]||0)).map(([k,n])=>(n-(paid[k]||0))+' '+resource(k)).join(' and ')
}
const write=(el,v)=>{if(el&&el.textContent!==String(v))el.textContent=v}
const describeCount=(el,text)=>{if(el.getAttribute('aria-label')!==text)el.setAttribute('aria-label',text)}
const infoButton=(id,icon,label,key,desc)=>'<button id="'+id+'" aria-label="'+esc(desc)+'" data-tip="'+esc(desc+(key?' ('+key+')':''))+'">'+I(icon)+'<span>'+label+'</span>'+(key?'<kbd>'+key+'</kbd>':'')+'</button>'
const button=(id,label,icon,css='outline')=>'<button id="'+id+'" class="action '+css+'">'+I(icon)+label+'</button>'

// "lesson" mounts the tutorial on a world made for it. "replay" starts it
// from a solo match.
export function battle(g,pid,session,exit,retry,{lesson,replay}={}){
  const practice=!session&&isSandbox(g)
  const aiLabel=()=>{
    const bots=g.players.filter(u=>u.bot).map(u=>u.difficulty??g.difficulty)
    return new Set(bots).size>1?'Mixed AI':levels[bots[0]??g.difficulty]+' AI'
  }
  const p=g.players[pid],c=clans[p.faction],home=g.starts[pid]
  // Background training must not clear a placement preview, targeting mode
  // or another selection. Only send the regular order, without UI effects.
  const quietly=cmd=>{
    if(session)session.send(cmd)
    else command(g,pid,cmd)
  }
  const villagers=createAutoVillagers(g,pid,quietly)
  // Routine town work for whoever switched it on. A sandbox stays untouched.
  // Salmon's own switch trains without a limit, so it goes first at its site.
  let assisted=!practice&&helping('help')
  const helper=createAutoHelp(g,pid,quietly,{on:()=>assisted,
    busyKeep:id=>villagers.enabled(id),holding:id=>ui.selected.includes(id)})
  let power=powerFor(p)
  const teams=!!g.format&&g.format!=='ffa'
  const allied=e=>teams&&e?.p>=0&&e.p!==pid&&g.players[e.p].team===p.team
  const hostile=e=>e?.p>=0&&e.p!==pid&&!allied(e)
  const won=u=>g.winner>=0&&g.winner!==null&&(teams?g.players[g.winner].team===u.team:g.winner===u.id)
  const lineup=teams?[...g.players].sort((a,b)=>a.team-b.team):g.players
  let scoresOpen=innerWidth>=990&&innerHeight>=640
  try{const pref=localStorage.getItem('aom.showScores');if(pref!==null)scoresOpen=pref==='yes'}catch{}
  const ownerName=e=>e.p===pid?'Yours':(allied(e)?'Ally · ':teams?'Team '+g.players[e.p].team+' · ':'')+g.players[e.p].name
  const partner=e=>e?.type==='post'||(e?.type==='market'&&e.progress===1&&allied(e))
  const destination=teams?'a trading post or allied market':'a trading post'
  const money=currency(p.faction),meal=food(p.faction)
  const resource=k=>k==='gold'?money.ticker:k==='food'||k==='deer'||k==='farm'?meal.name:k
  const rateFor=gatherMeter()
  const symbols={gold:currencyIcon(p.faction),food:foodIcon(p.faction)}
  const res=k=>{
    const color=k==='gold'?money.color:k==='food'?meal.color:''
    return '<i class="res '+k+'"'+(color?' style="color:'+color+'"':'')+'>'+(symbols[k]||I(resIcon[k]))+'</i>'
  }
  const myName=type=>unitName(p.faction,type,p.age)
  const pathName=(age,branch)=>PATHS[p.faction]?.[age]?.[branch]?.name
  const queueName=job=>pathName(ageTarget[job.type],job.branch)||myName(job.type)
  const rank=e=>{
    if(e.p!==pid||!['archer','spear','rider'].includes(e.type))return ''
    const role=e.type[0].toUpperCase()+e.type.slice(1)
    return p.research['elite'+role]?'Elite ':p.research['veteran'+role]?'Veteran ':''
  }
  const label=e=>isLandmark(e.type)?landmarkInfo(e.faction,e.type)?.name||TYPES[e.type].name:e.type==='deer'&&e.hunted?'Venison':e.solid?'Blocking oak':e.type==='gold'?money.ticker+' mine':e.type==='food'?meal.name:rank(e)+unitName(e.faction,e.variant||e.type,e.age)
  const ageDetail=c.age||tips.age
  const completed=new Set(Object.keys(p.research))
  const display=colorView(g,pid)
  const controls=new AbortController()
  const listen=(node,event,f,extra={})=>node.addEventListener(event,f,{signal:controls.signal,...extra})
  const mine=()=>g.entities.filter(e=>e.p===pid)
  const handheld=touchLayout()
  let finger,pad,hints,queued=false,catalog=false
  const touch=()=>handheld||matchMedia('(pointer:coarse)').matches
  const gameOver=()=>p.dead||g.winner!==null
  const teamAlive=()=>teams&&g.players.some(u=>!u.dead&&u.team===p.team)
  const keep=()=>g.entities.find(e=>e.p===pid&&e.type==='keep')
  const ui={append:false,selected:[],hover:null,mouse:null,build:null,power:false,marker:null,alpha:0,touch:handheld}
  if(session?.network){
    ui.predictions=createPredictions(g,pid)
    session.onApplied=ui.predictions.confirm
    // Local feedback only. The relay owns production, resources and foundations.
    ui.pendingOrders=[]
    session.onPreviewEnd=cmd=>{
      const i=ui.pendingOrders.findIndex(o=>o.kind===cmd.kind&&o.type===cmd.type&&o.id===cmd.id)
      if(i>=0)ui.pendingOrders.splice(i,1)
    }
  }
  let mode='',box=false,over=false,stopped=false,paused=false,stamp='',ordersView='',anim=0,scale=1
  let last=performance.now(),elapsed=0,pointer,drag,pinch,minidrag,updated=-1,queueLast=0,alive=g.players.length,lastAge=1,tipSource
  const pointers=new Map(),keys=new Set()
  let grid='',following=false,lastEvent=null,lastRelics=p.relics
  const producers=()=>at().filter(e=>e.p===pid&&building(e)&&e.progress===1&&TYPES[e.type].trains.length)
  const rallyEligible=b=>canRally(b,pid,TYPES)
  const arriving=b=>g.entities.some(u=>u.order?.kind==='shelter'&&u.order.target===b.id)
  const canRelease=b=>b?.type==='keep'&&b.p===pid&&(seats(b)||arriving(b))
  const schoolCount=()=>mine().filter(b=>b.type==='school'&&b.hp>0).length
  const schoolAge=type=>type==='siege'?3:type==='rider'?2:1
  const schoolLimit=()=>schoolCount()>=p.age+1
  const setGrid=v=>{grid=v;refresh()}
  function showBindings(close){
    interrupt()
    const profile=classicKeys
    editKeys(()=>{if(profile!==classicKeys)grid='';updateHints();stamp='';refresh();close()})
  }
  function updateHints(){
    for(const [id,icon,title,key,desc] of shortcuts){
      if(id==='box')continue
      const keyName=id==='home'?'town':id
      const value=binding(keyName)
      const b=$('#'+id)
      const kbd=b.querySelector('kbd')
      if(kbd)kbd.textContent=value==='Unbound'?'':id==='army'&&value==='Ctrl+Shift+C'?'Ctrl+M':value
      b.dataset.tip=desc+(value==='Unbound'?'':' ('+value+')')
    }
    const powerKey=binding('power')==='Unbound'?'':binding('power')
    bar.querySelector('kbd').textContent=powerKey
    bar.dataset.tip=power.desc+(p.book?' · 5 mana · ':' ')+power.cd/10+'s cooldown.'+(powerKey?' ('+powerKey+')':'')
    $('#flag').dataset.tip='Go to your Town Center ('+binding('town')+')'
    hud.renderSize()
  }
  const at=()=>ui.selected.map(id=>g.ids[id]).filter(Boolean)
  const army=()=>armies.muster().all.filter(e=>e.hp>0)
  const idle=()=>mine().filter(e=>e.type==='worker'&&e.hp>0&&!e.sheltered&&!e.order&&!e.pending?.length)
  const ownUnits=()=>at().filter(e=>e.p===pid&&unit(e))
  const inView=e=>{
    const q=world.screen(e.x,e.y),{clientWidth,clientHeight}=world.size()
    return q.x>=0&&q.y>=0&&q.x<clientWidth&&q.y<clientHeight
  }
  const field=fieldSelection({pid,at,mine,inView,select})
  const replyTo=routeReplies()
  const intent=tapIntent({at,pid})
  let repeating=false
  const stat=k=>{
    const description=k==='pop'?'Population used and capacity. Start with 14 slots. Each house adds 8, up to 200.':k==='gold'?money.name+' ('+money.ticker+') · Earn from mines, Bud Light cans and returning traders. The small count shows miners.':k==='food'?meal.name+' · Food for villagers and your army. The small count shows gatherers.':k[0].toUpperCase()+k.slice(1)+' stockpile and villagers gathering it.'
    const ticker=k==='gold'?'<span class="currency-ticker" style="color:'+money.color+'">'+esc(money.ticker)+'</span>':''
    const hint=k==='pop'?' Click to select your Town Center.':' Rate excludes bonuses and trade. Click to cycle gatherers or Shift-click to select all.'
    return '<button type="button" class="stat" data-resource="'+k+'" aria-label="'+esc(resource(k))+'" data-tip="'+esc(description+hint)+'">'+res(k)+ticker+
      (k==='pop'?'':'<span class="resource-name">'+esc(resource(k))+'<em id="rate-'+k+'"></em></span>')+'<b id="res-'+k+'"></b>'+(k==='pop'?'':'<small id="gather-'+k+'"></small>')+'</button>'
  }
  app.innerHTML='<style>'+selectionStyle+victoryStyle+'</style><div class="battle field-ui" style="--team:'+p.color+'">'+
    '<div class="topstrip"><button id="flag" data-tip="Go to your Town Center (H)">'+badge(p.faction)+'<span>'+c.name+'<small id="age">Age I</small></span></button>'+
    '<div id="work-strip" aria-label="Active production"></div>'+
    '<button id="age-dial"><b></b><span></span></button>'+
    '<button id="worker-total" data-tip="Villagers · Select all villagers">'+I('Pickaxe')+'<b id="worker-count"></b><span>Villagers</span></button>'+
    '<div class="resources">'+['food','gold','pop'].map(stat).join('')+'<button id="relic-total" type="button" aria-label="Bud Light relics" data-tip="Bud Light relics · Each can returned by a monk earns 1 '+money.ticker+' per second."><i class="lite"></i><b>0</b></button></div>'+
    '<div class="clock">'+(!session?'<button id="tuned" title="Dev Mode active · Edit balance" aria-label="Edit active Dev Mode settings" hidden>'+I('SlidersHorizontal')+'<small>Dev</small></button>':'')+I('Timer')+'<span id="time">00:00</span></div>'+
    '<div class="settings">'+helperButton('coach','coach-toggle')+(handheld&&!practice?helperButton('help','help-toggle'):'')+soundControl()+fullControl()+iconButton('learn','BookOpen','How to play')+iconButton('menu',session?'Menu':'Pause',session?'Game menu':'Pause game')+'</div></div>'+
    '<div class="fieldview"><canvas id="mapview" aria-label="Battlefield"></canvas><div id="rect" hidden></div>'+
    '<div class="shortcuts">'+shortcuts.map(a=>infoButton(...a)).join('')+'</div>'+
    '<div id="control-groups" role="group" aria-label="Control groups"></div>'+
    (!practice?'<button id="victory-clock" data-tip="Open victory · Move monks into the three Sacred Sites. Hold all three for two minutes. Click for details." aria-label="Open victory objectives"></button>':'')+
    '<div id="roster" class="'+(scoresOpen?'':'fold')+'"><button id="players" aria-label="Players" title="Show or hide live scores and ages" aria-controls="names" aria-expanded="'+scoresOpen+'">'+I('Crown')+'<span></span><b class="score-head">Age · Score</b>'+I('ChevronDown')+'</button><div id="names"></div></div>'+
    '<div class="zoom">'+iconButton('zin','Plus','Zoom in')+iconButton('zout','Minus','Zoom out')+'</div>'+
    '<div id="instruction"></div><div id="hover" hidden></div></div>'+
    '<div class="bottombar"><div class="miniplate">'+compass+'<canvas id="mini" aria-label="Minimap"></canvas><button id="mini-size">'+I('Map')+'<span>+</span></button></div>'+
    '<div class="build-sequence"></div><div id="site-switch" role="group" aria-label="Building shortcuts" hidden></div><div id="selected"></div><div id="orders"></div>'+
    '<button id="power" data-tip="'+esc(power.desc+' '+power.cd/10+'s cooldown. (R)')+'">'+I(c.icon)+'<strong>'+power.name+'</strong><small>Ready</small><kbd>R</kbd></button></div><div id="tip" hidden></div></div>'
  const board=$('.battle'),map=$('#mapview'),mini=$('#mini'),world=createWorld(map,mini,handheld),cam=world.camera
  const ears=createEarshot({g,pid,world,sound:soundtrack,clanSound,sfx,clans})
  if(handheld)board.classList.add('touch-ui')
  const dragbox=$('#rect'),orders=$('#orders'),selection=$('#selected'),tip=$('#tip'),hint=$('#instruction'),hover=$('#hover'),bar=$('#power')
  const syncClock=()=>board.querySelector('.clock').classList.toggle('hide-time',!preferences.timer)
  syncClock()
  if(session)networkPanel(board,session,listen)
  const info=selectionInfo({pid,label,miniature,esc,selection,listen,at,select})
  const armies=armyPanel({g,pid,board,at,select,notice,binding,esc,miniature,I})
  const cancelLast=(id,type)=>issue(type?{kind:'cancel',id,type}:{kind:'cancel',id},null,'cancel')
  const facilities=buildingPanel({board,orders,listen,select,at,binding,gridKey,esc,miniature,draw:sprite,queueName,player:p,label,cancelLast,showQueue:()=>updateActivity.toggle(),pickArmy:armies.pick})
  const hud=battleHud({board,g,p,listen,select,tree:()=>showTree(keep()),resource,binding,selection:()=>ui.selected,draw:sprite})
  const updateBook=spellbook(bar,p,{setMode,armCard,cycleCard:cycleSpell,toggle:toggleBook})
  const updateVictory=victoryTracker(g,p,$('#victory-clock'),interrupt,resume,!!session,center)
  const updateDeeds=deedTracker(p,session)
  const updateActivity=battleActivity({
    g,pid,board,mini,listen,select,center,queueName,binding,
    cancelLast,miniature,draw:sprite,
    signal:(e,priority)=>{lastEvent=e;ears.alarm(e,priority)},
    reset:()=>{if(mode||grid)setMode()},
    selection:()=>ui.selected.join(',')
  })
  const mapPos=(ev,node=map)=>{const r=node.getBoundingClientRect();return {x:ev.clientX-r.left,y:ev.clientY-r.top}}
  const edge=edgeScrolling({listen,pan,blocked:()=>paused||dialog.open||!!drag||!!pinch||minidrag!=null||keys.size||comms.busy()})
  const comms=communications({session,g,pid,map,mini,world,center,reset:()=>{
    edge.reset();keys.clear();clearDrag();ui.append=queued;tip.hidden=hover.hidden=true
  }})
  const tools=practice&&!lesson?sandboxTools({g,map,world,listen,interrupt,resume,dev,focus:center,
    refresh:()=>{stamp='';coach.look(true);refresh()},reset:()=>{clearDrag();setMode();edge.reset();keys.clear()}}):null
  function center(a,b){
    following=false
    cam.x=clamp(a,.4,79.6);cam.y=clamp(b,.4,79.6)
  }
  function focus(list){
    if(!list.length)return
    center(list.reduce((s,e)=>s+e.x,0)/list.length,list.reduce((s,e)=>s+e.y,0)/list.length)
  }
  function zoom(factor,a=map.clientWidth/2,b=map.clientHeight/2){
    const before=world.cameraPoint(a,b)
    cam.zoom=clamp(cam.zoom*factor,.35,2.6)
    const after=world.cameraPoint(a,b)
    center(cam.x+before.x-after.x,cam.y+before.y-after.y)
  }
  function pan(x,y){
    const q=world.cameraPoint(map.clientWidth/2+x,map.clientHeight/2+y)
    center(q.x,q.y)
  }
  const initialZoom=()=>clamp(Math.min(map.clientWidth/1240,map.clientHeight/508),handheld ? .78 : .62,1.77)
  function rotate(angle){
    const turn=Math.PI*2
    cam.angle=((cam.angle||0)+angle)%turn
    if(Math.abs(cam.angle)<1e-8||Math.abs(cam.angle)>turn-1e-8)cam.angle=0
    edge.reset()
  }
  function resetCamera(){
    if(cam.angle)cam.angle=0
    else cam.zoom=initialZoom()
  }
  function startView(){
    center(home.x,home.y)
    cam.angle=0
    cam.zoom=initialZoom()
  }
  startView()
  let prevSize=map.clientWidth
  listen(window,'resize',()=>{
    finger?.cancel()
    if(!handheld&&map.clientWidth!==prevSize)cam.zoom=clamp(cam.zoom*Math.sqrt(map.clientWidth/prevSize),.42,2.5)
    prevSize=map.clientWidth
  })
  function applyMode(next='',type=null,repeat=false){
    field.reset()
    catalog=false
    repeating=repeat
    grid='';mode=next;ui.build=type;ui.wallStart=null;ui.wallAnchor=null;ui.power=mode==='power';box=mode==='box'
    if(mode!=='spell')ui.spell=null
    bar.classList.toggle('armed',ui.power)
    $('#box').classList.toggle('armed',box)
    map.style.cursor=mode&&mode!=='book'?'crosshair':'default'
  }
  function setMode(...args){
    applyMode(...args)
    refresh()
  }
  function select(list,multi=false,go=false){
    following=false
    if(multi&&list.every(e=>e.p===pid)){
      const previous=at().filter(e=>e.p===pid)
      list=previous.filter(e=>!list.includes(e)).concat(list.filter(e=>!previous.includes(e)))
    }
    const ids=list.map(e=>e.id)
    // On a phone another choice starts fresh, without the last one's Queue.
    // Tapping Army again only moves the camera, so a route in progress stays.
    if(handheld){
      const same=ids.length===ui.selected.length&&ids.every(id=>ui.selected.includes(id))
      // What Queue last said no longer holds.
      if(intent.state()==='queue'||queued&&!same)notice('')
      if(!same||!queued)intent.fresh()
      if(!same){queued=ui.append=false;pad?.fresh()}
    }
    ui.selected=ids
    setMode()
    if(go)focus(list)
    const speaker=list.find(e=>e.p===pid&&unit(e))
    replyTo.release()
    if(speaker&&!gameOver())soundtrack.say(speaker.variant==='planeswalker'?'planeswalker':speaker.type)
    if(list.length===1&&speaker?.variant==='behemoth')clanSound('faultfire')
    else if(list.length===1&&list[0].p===pid&&p.faction==='josh'&&['scout','rider'].includes(list[0].type))clanSound('tony')
    else sfx(list.length?'tap':'cancel')
  }
  function issue(cmd,point,sound='march',tiles){
    if(gameOver())return false
    let err
    ui.predictions?.issue(cmd)
    if(ui.pendingOrders&&['build','train','power','spell'].includes(cmd.kind)){
      ui.pendingOrders.push({kind:cmd.kind,type:cmd.type,id:cmd.id,ids:cmd.ids,append:cmd.append,tiles,until:performance.now()+1800})
      if(cmd.kind==='train'){
        const card=orders.querySelector('[data-type="'+cmd.type+'"]')
        if(card)card.dataset.pending=String(Number(card.dataset.pending||0)+1)
      }
    }
    if(session)session.send(cmd)
    else err=command(g,pid,cmd)
    if(err){notice(err);sfx('cancel');return false}
    if(cmd.kind==='cancel')villagers.cancelled(cmd.id)
    helper.manual(cmd)
    if(handheld)intent.sent(cmd,hostile(g.ids[cmd.target]))
    hints?.did(cmd)
    if(point)ui.marker={x:point.x,y:point.y,time:performance.now(),color:['attack','power'].includes(sound)?'#ffac7e':'#fff199'}
    if(cmd.ids?.length){
      const response=replyTo(cmd,g.ids[cmd.target],cmd.ids.map(id=>g.ids[id]).filter(e=>e?.p===pid&&unit(e)))
      if(response)soundtrack.say(...response)
    }
    if(sound!=='power')sfx(sound)
    // Repeat only a targeting tool the player armed. Ordinary Shift-right-clicks
    // keep their contextual behavior on the next resource, enemy or waypoint.
    if(cmd.append&&cmd.kind===mode&&['build','move','attackMove','patrol'].includes(mode))setMode(mode,ui.build,true)
    else setMode(cmd.kind==='cycle'?'book':'')
    return true
  }
  // A tree canopy can be several tiles above its footprint on the canvas.
  // Snap both the ghost and the issued order when the player hits the art.
  function buildPoint(pos,target){
    if(lineBuild(ui.build))return walls.point(pos)
    if(ui.build==='farm'&&target?.type==='mill'&&target.p===pid)return {x:target.x,y:target.y}
    if(!target)return pos
    const match=target.type===gatheringSites[ui.build]||
      (ui.build==='mill'&&target.type==='deer')||
      (target.type===gateBase[ui.build]&&target.p===pid)
    return match?{x:target.x,y:target.y}:pos
  }
  // Say on a phone, where there is no cursor, what the tap just changed.
  function rallyNote(b,target){
    const trains=type=>TYPES[b.type].trains.includes(type)
    if(['gold','food','deer'].includes(target?.type)&&trains('worker'))return 'New villagers gather here'
    if(target?.type==='relic'&&trains('monk'))return 'New monks fetch this can'
    if(b.type==='market'&&partner(target))return 'New traders take this route'
    return 'New units meet here'
  }
  const walls=wallTool({g,pid,ui,world,armed:()=>mode==='build'&&lineBuild(ui.build),fog:()=>vision(g,pid),
    cancelDrag:()=>clearDrag(),refresh:()=>refresh(),sfx})
  function goTo(pos,target,forced=false,append=false){
    if(mode==='build')pos=buildPoint(pos,target)
    const x=clamp(pos.x,.1,79.9),y=clamp(pos.y,.1,79.9)
    const list=ownUnits(),ids=list.map(e=>e.id)
    if(gameOver())return
    if(mode==='book'){setMode();return}
    if(mode==='garrison'){
      if(target?.p!==pid||target.type!=='keep'||target.progress!==1){notice('Choose a completed Town Center.');return}
      const workers=list.filter(e=>e.type==='worker').map(e=>e.id)
      if(workers.length)issue({kind:'target',ids:workers,target:target.id},target,'march')
      return
    }
    if(mode==='spell'){
      const {slot,card}=ui.spell
      if(p.book.hand[slot]!==card){setMode('book');notice('That card has changed.');return}
      const err=manaError(p.book,CARDS[card].cost)
      if(err){notice(err);return}
      if(!spellTargets(g,p,card,pos.x,pos.y).length){
        notice('Choose a visible area with a valid target.');sfx('cancel');return
      }
      issue({kind:'spell',slot,card,x:pos.x,y:pos.y},pos,'power')
      return
    }
    if(mode==='power'){issue({kind:'power',x:pos.x,y:pos.y},pos,'power');return}
    const rallySites=mode==='rally'||!ids.length?at().filter(rallyEligible):[]
    if(rallySites.length){
      for(const b of rallySites){
        const cmd={kind:'rally',id:b.id,x,y}
        if(b.type==='market'&&partner(target)&&!tradeGold(b,target,p.age)){
          notice('Choose a trading partner at least 6 tiles from your market.')
          continue
        }
        if(target&&target!==b)cmd.target=target.id
        if(issue(cmd,{x,y},'tap')&&handheld)notice('Rally set · '+rallyNote(b,target))
      }
      return
    }
    if(!ids.length){notice('Select a unit first.');return}
    if(mode==='trade'&&!partner(target)){notice('Choose '+destination+'.');return}
    if(mode==='build'){
      const type=ui.build
      // Preview and click share the same snapped site, cost and rejection reason.
      // In LAN play the host still validates the original order independently.
      if(pos.x<0||pos.y<0||pos.x>=80||pos.y>=80){notice('Choose a site inside the map.');return}
      const plan=lineBuild(type)?walls.choose({x,y},append):
        placementInfo(g,pid,{...ui,mouse:{x,y},append},vision(g,pid))
      if(plan.reason){notice(plan.reason);sfx('cancel');return}
      // A stretch that is already solid needs no work. Carry on from its end.
      if(plan.step==='start'||plan.anchor){walls.mark(plan.point);return}
      const from=lineBuild(type)&&ui.wallStart
      const cmd=from?{kind:'build',type,ids,x:from.x,y:from.y,x2:plan.end.x,y2:plan.end.y,append}
                    :{kind:'build',type,ids,x:plan.snapped?plan.point.x:x,y:plan.snapped?plan.point.y:y,append}
      if(!issue(cmd,plan.point,'build',plan.points))return
      if(append&&lineBuild(type))ui.wallAnchor={x:plan.point.x,y:plan.point.y}
      if(plan.limited)notice('Walls go up 24 sections at a time. Start the next stretch from the end of this one.')
      else if(plan.edge)notice('The wall stops where the explored land ends. Scout further to go on.')
      return
    }
    if(!forced&&target&&!['attackMove','move','patrol'].includes(mode)){
      const repair=target.p===pid&&building(target)&&target.hp<target.maxHp
      if(append&&repair&&target.type==='keep'&&list.some(w=>w.type==='worker')){
        issue({kind:'target',ids,target:target.id,repair:true,append},target,'build')
        return
      }
      if(target.p===pid&&target.progress===1&&(target.type==='keep'||target.type==='farm')&&!(append&&repair)){
        if(list.some(w=>w.type==='worker')){
          issue({kind:'target',ids,target:target.id,append},target)
          return
        }
      }
      const back=target.p===pid&&deposit(target)&&list.some(e=>e.carrying)
      const collect=target.type==='relic'&&list.some(e=>e.type==='monk')
      if(partner(target)&&list.some(e=>e.type==='trader')){
        issue({kind:'target',ids:list.filter(e=>e.type==='trader').map(e=>e.id),target:target.id,append},target)
        return
      }
      if(!allied(target)&&target.type!=='post'&&(collect||back||target.p!==pid||repair)){
        if(collect||back||target.p>=0&&!repair||list.some(e=>e.type==='worker')){
          issue({kind:'target',ids,target:target.id,append},target,target.p<0||back?'march':repair?'build':'attack');return
        }
        if(repair){notice('Select a villager to repair.');return}
      }
    }
    issue({kind:['attackMove','patrol'].includes(mode)?mode:'move',ids,x,y,append},{x,y},mode==='attackMove'?'attack':'march')
  }
  // Right-click normally cancels targeting. After a Shift placement the
  // same gesture with Shift still down should add work to the queue, so
  // building a house, then mining, takes just two clicks. The minimap and
  // main field use the same rule.
  function cancelTarget(ev){
    if(ev.button!==2||(!mode&&!grid))return false
    const nextOrder=ev.shiftKey&&repeating
    if(!nextOrder&&walls.back())return true
    setMode()
    return !nextOrder
  }
  function click(pos,ev){
    const e=world.hit(pos.x,pos.y),q=world.point(pos.x,pos.y)
    if(cancelTarget(ev))return
    if(ev.button===1)return
    // Touch uses one tap for both selection and contextual orders. On a PC
    // the left button inspects the target unless a command is already armed.
    if(ev.button===0&&ev.pointerType!=='touch'&&(!mode||box)){
      field.click(e,ev)
      return
    }
    const units=ownUnits()
    const context=units.length&&e&&((partner(e)&&units.some(f=>f.type==='trader'))||
      (e.p<0&&e.type!=='post'&&e.type!=='relic'&&units.some(f=>f.type==='worker'))||(e.p>=0&&e.p!==pid&&!allied(e))||
      (e.type==='relic'&&units.some(f=>f.type==='monk'))||(e.p===pid&&deposit(e)&&units.some(f=>f.carrying)))
    const work=building(e)&&e.p===pid&&(e.hp<e.maxHp||e.type==='farm'||e.type==='keep')&&units.some(f=>f.type==='worker')
    if(ev.pointerType==='touch'&&!mode&&work&&e.type==='keep'&&e.hp<e.maxHp){
      interrupt()
      showModal('<h2>Town Center</h2><p class="summary">'+seats(e)+' / '+capacity+' sheltered · '+Math.ceil(e.hp)+' / '+e.maxHp+' HP</p>'+
        '<div class="pause-options">'+button('take-cover','Shelter','Shield','gold')+button('repair','Repair','Hammer')+'</div>',resume)
      const ids=units.map(u=>u.id)
      const assign=repair=>{resume();issue({kind:'target',ids,target:e.id,repair},e,repair?'build':'march')}
      $('#take-cover').onclick=()=>assign(false)
      $('#repair').onclick=()=>assign(true)
      return
    }
    if(ev.button===2||mode&&mode!=='box'||context||(ev.pointerType==='touch'&&units.length&&(!e||work))){
      goTo(q,e,false,ev.shiftKey);return
    }
    field.click(e,queued?{}:ev)
  }
  const touches=()=>{
    const [a,b]=[...pointers.values()]
    return a&&b?{x:(a.x+b.x)*.5,y:(a.y+b.y)*.5,d:Math.max(1,Math.hypot(a.x-b.x,a.y-b.y))}:null
  }
  const facing=document.createElement('div')
  facing.className='facing-preview'
  facing.hidden=true
  facing.setAttribute('aria-hidden','true')
  map.parentNode.append(facing)
  function clearDrag(){finger?.cancel();ui.wallStart=null;drag=null;pinch=null;pointers.clear();dragbox.hidden=true;minidrag=null;facing.hidden=true}
  function previewDirection(from,to){
    facing.hidden=false
    const dx=to.x-from.x,dy=to.y-from.y
    Object.assign(facing.style,{left:from.x+'px',top:from.y+'px',width:clamp(Math.hypot(dx,dy),26,148)+'px',
      transform:'rotate('+Math.atan2(dy,dx)+'rad)'})
  }
  function faceMove(from,to,append){
    const p1=world.point(from.x,from.y),p2=world.point(to.x,to.y)
    const x=clamp(p1.x,.1,79.9),y=clamp(p1.y,.1,79.9)
    const heading=Math.round(Math.atan2(p2.y-p1.y,p2.x-p1.x)*180/Math.PI)
    const ids=ownUnits().map(e=>e.id)
    if(ids.length)issue({kind:'move',ids,x,y,append,heading},{x,y})
  }
  listen(map,'contextmenu',e=>e.preventDefault())
  const trackShift=ev=>{
    if(!ev.shiftKey&&!queued)replyTo.release()
    ui.append=queued||!!ev.shiftKey
    if(repeating&&!ui.append)setMode()
  }
  listen(window,'keydown',trackShift)
  listen(window,'keyup',trackShift)
  if(handheld){
    finger=touchGestures({map,listen,mapPos,world,pan,zoom,field,dragbox,mine,unit,spriteSize,
      mode:()=>mode,ui,lineBuild,click,at,rallyEligible,goTo,pid,point:q=>{pointer=q},
      wallPoint:q=>walls.point(world.point(q.x,q.y)),keepStart:walls.hold,lineSlop:()=>walls.slop(true),
      shift:()=>ui.append,blocked:()=>paused||dialog.open||comms.busy(),
      intent:intent.state,closeMenu:()=>{if(!catalog)return false;setMode();return true}})
    pad=touchHud({board,listen,I,notice,at,
      queue:value=>{
        const kept=intent.queue(value)
        queued=value;trackShift({shiftKey:false});pad.setQueued(value)
        return kept
      },
      chooseVillager:()=>cycle(mine().filter(e=>e.type==='worker'&&e.hp>0&&!e.sheltered),'Train villagers at your Town Center.'),
      order:action=>useOrder(action,queued),
      selectIdle:()=>idle().length?select(idle(),false,true):notice('All villagers are busy.'),
      replay:replay&&!session&&!practice?askReplay:null,
      clear:()=>select([])})
  }
  listen(map,'pointerdown',ev=>{
    trackShift(ev)
    ev.preventDefault();map.setPointerCapture(ev.pointerId)
    const q=mapPos(ev)
    pointers.set(ev.pointerId,q)
    if(pointers.size>1){
      field.reset()
      if(drag?.moved&&ev.timeStamp-drag.when>=180)walls.hold(drag.from)
      ui.wallStart=null;drag=null;dragbox.hidden=true;pinch=touches();return
    }
    if(ev.button!==0)field.reset()
    const line=ev.button===0&&mode==='build'&&lineBuild(ui.build)
    const orient=classicKeys&&ev.button===2&&ev.pointerType!=='touch'&&!mode&&!grid&&ownUnits().length>0
    drag={q,prev:q,orient,when:ev.timeStamp,from:line?walls.point(world.point(q.x,q.y)):null,pan:ev.button===1||ev.button===2&&!orient||ev.pointerType==='touch'&&!box&&!line,moved:false,button:ev.button,id:ev.pointerId}
    pointer=q
  })
  listen(map,'pointermove',ev=>{
    trackShift(ev)
    const q=mapPos(ev)
    if(classicKeys&&!drag&&ev.pointerType==='mouse'&&ev.altKey&&!ev.buttons&&!ev.ctrlKey&&!ev.metaKey&&!keys.size&&pointer&&!comms.busy()){
      rotate((q.x-pointer.x)*.008*preferences.rotateSpeed/100)
    }
    pointer=q
    if(pointers.has(ev.pointerId))pointers.set(ev.pointerId,q)
    if(pinch){
      const t=touches()
      if(t){zoom(t.d/pinch.d,t.x,t.y);pan(pinch.x-t.x,pinch.y-t.y);pinch=t}
      return
    }
    if(!drag||drag.id!==ev.pointerId)return
    if(drag.from&&ev.pointerType==='mouse'){
      // The other button drops the line. A release lost to another window
      // leaves the start in place for the next click.
      if(ev.buttons&2){if(!walls.back())clearDrag();return}
      if(ev.buttons===0){
        const {from,moved}=drag
        clearDrag()
        if(moved)walls.hold(from)
        return
      }
    }
    const byTouch=ev.pointerType==='touch',slop=drag.from?walls.slop(byTouch):byTouch?10:5
    if(!drag.moved&&Math.hypot(q.x-drag.q.x,q.y-drag.q.y)>slop){
      drag.moved=true
      if(drag.from&&!ui.wallAnchor)ui.wallStart=drag.from
    }
    if(drag.moved){
      if(drag.orient)previewDirection(drag.q,q)
      else if(drag.pan)pan(drag.prev.x-q.x,drag.prev.y-q.y)
      else if(!mode||box){
        dragbox.hidden=false
        Object.assign(dragbox.style,{left:Math.min(q.x,drag.q.x)+'px',top:Math.min(q.y,drag.q.y)+'px',width:Math.abs(q.x-drag.q.x)+'px',height:Math.abs(q.y-drag.q.y)+'px'})
      }
    }
    drag.prev=q
  })
  listen(map,'pointerup',ev=>{
    pointers.delete(ev.pointerId)
    if(pinch){if(!pointers.size)clearDrag();return}
    if(!drag||ev.pointerId!==drag.id)return
    const q=mapPos(ev)
    if(!drag.moved&&!ui.wallAnchor)ui.wallStart=null
    if(drag.moved&&drag.orient)faceMove(drag.q,q,ev.shiftKey)
    // The canvas still owns a drag that slides onto a panel or out of the
    // window. Nothing goes up back there.
    else if(drag.from&&map.ownerDocument?.elementFromPoint&&map.ownerDocument.elementFromPoint(ev.clientX,ev.clientY)!==map){
      if(drag.moved)walls.hold(drag.from)
    }
    else if(drag.moved&&!drag.pan&&(!mode||box)){
      const list=mine().filter(e=>{
        if(!unit(e))return false
        const loc=world.screen(e.x,e.y)
        return loc.x>=Math.min(q.x,drag.q.x)-5&&loc.x<=Math.max(q.x,drag.q.x)+5&&loc.y>=Math.min(q.y,drag.q.y)-5&&loc.y<=Math.max(q.y,drag.q.y)+cam.zoom*spriteSize(e).height
      })
      field.box(list,ev)
    }else if(!drag.moved||!drag.pan)click(q,ev)
    clearDrag()
    if(ev.pointerType==='touch')pointer=null
  })
  listen(map,'pointercancel',clearDrag)
  listen(map,'pointerleave',()=>{pointer=null})
  listen(board,'wheel',ev=>{
    const onField=ev.target===map
    if(dialog.open||comms.busy()||(!onField&&!ev.ctrlKey&&!ev.metaKey))return
    ev.preventDefault()
    const q=onField&&preferences.zoomPointer?mapPos(ev):{}
    zoom(Math.exp(-clamp(ev.deltaY,-200,200)*.0018*preferences.zoomSpeed/100),q.x,q.y)
  },{passive:false})
  listen(mini,'contextmenu',ev=>ev.preventDefault())
  const miniPos=ev=>{let q=mapPos(ev,mini);return world.miniPoint(q.x,q.y)}
  listen(mini,'pointerdown',ev=>{
    ev.preventDefault()
    if(cancelTarget(ev))return
    const q=miniPos(ev)
    if(ev.button===2||['attackMove','move','power','spell','rally','patrol'].includes(mode)){goTo(q,null,true,ev.shiftKey||queued);return}
    mini.setPointerCapture(ev.pointerId);minidrag=ev.pointerId;center(q.x,q.y)
  })
  listen(mini,'pointermove',ev=>{if(minidrag===ev.pointerId){const q=miniPos(ev);center(q.x,q.y)}})
  listen(mini,'lostpointercapture',()=>{minidrag=null})
  function cycle(list,empty){
    if(!list.length){notice(empty);return}
    const e=list[(list.findIndex(u=>u.id===ui.selected[0])+1)%list.length]
    select([e],false,preferences.focusCycle)
  }
  const findIdle=()=>cycle(idle(),'All villagers are busy.')
  const findScout=()=>cycle(mine().filter(e=>e.type==='scout'),'Train a scout at your Town Center.')
  const findArmy=()=>armies.pick('all')
  const findKeep=()=>{
    const site=keep()||mine().find(e=>isLandmark(e.type)&&e.progress===1)
    if(site)select([site],false,true)
    else center(home.x,home.y)
  }
  // One press on the assistant sends the orders a player would have given.
  function carry({orders,point,sound}){
    for(const [i,cmd] of orders.entries()){
      const tiles=cmd.kind==='build'?[{x:cmd.x,y:cmd.y,type:cmd.type,p:pid,ok:true}]:undefined
      if(!issue(cmd,i?null:point,i?'power':sound,tiles))return i>0
    }
    return true
  }
  // A first match explains each control once, on the spot. The tutorial has
  // its own way of doing that.
  if(handheld&&!practice){
    markPlayed()
    hints=hintLine({field:$('.fieldview'),icon:I,cam,selected:ownUnits,army,touching:()=>finger.active()||minidrag!=null})
  }
  const coach=createCoach({g,p,world,handheld,practice,carry,symbol:res,signal:controls.signal,
    auto:()=>assisted,advance:()=>showTree(keep(),raiseLandmark)})
  bindHelper('coach','coach-toggle')
  if($('#help-toggle'))bindHelper('help','help-toggle')
  controls.signal.addEventListener('abort',onHelper((kind,on)=>{
    if(kind!=='help')return
    assisted=on&&!practice
    refresh()
  }),{once:true})
  // Advice and routine orders wait for a frame without a simulation step, and
  // take turns, so neither adds to the busiest frames.
  let thought=-1
  const began=g.tick
  function think(){
    if(thought===g.tick||paused||gameOver())return
    thought=g.tick
    if(g.tick%2){coach.look();return}
    if(session?!session.canAutoTrain():tools?.frozen())return
    // Say once, on a phone, who is running the errands and how to stop it.
    // The first seconds belong to the tip about the controls.
    if(helper.tick()&&handheld&&g.tick-began>80&&read('autoHelpIntro')!=='seen'){
      save('autoHelpIntro','seen')
      notice('Auto-help trains villagers and builds houses. Turn it off in More.',6000)
    }
  }
  function toggleBook(){
    if(gameOver()||!p.book)return
    setMode(mode==='book'?'':'book')
    sfx()
  }
  function armCard(slot,card=p.book.hand[slot]){
    if(gameOver()||mode!=='book'||p.book.hand[slot]!==card)return
    const err=manaError(p.book,CARDS[card].cost)
    if(err){notice(err);return}
    ui.spell={slot,card}
    setMode('spell')
    sfx()
  }
  function cycleSpell(slot,card){
    if(mode!=='book'||p.book.cycle||p.book.hand[slot]!==card)return
    issue({kind:'cycle',slot,card},null,'tap')
  }
  function powerMode(){
    if(gameOver())return
    if(p.cooldown>0){notice('Power ready in '+Math.ceil(p.cooldown/10)+'s.');return}
    const err=p.book&&manaError(p.book,5)
    if(err){notice(err);return}
    setMode(mode==='power'?'':'power')
  }
  function useOrder(action,append=ui.append){
    if(handheld&&action==='buildMenu'){applyMode();catalog=true;refresh();return}
    if(action==='cancel'){if(!walls.back())setMode();return}
    if(action==='autoVillagers'){
      const list=at(),id=list[0]?.id
      if(list.length!==1||!villagers.canToggle(id))return
      villagers.toggle(id)
      sfx('tap');refresh()
      return
    }
    if(action==='tree'||action==='landmark'){showTree(null);return}
    if(action==='research'){showTree(at()[0]);return}
    if(action==='shelter'){
      const tc=keep(),ids=ownUnits().filter(e=>e.type==='worker').map(e=>e.id)
      if(!tc){notice('No Town Center is standing.');return}
      if(!ids.length)return
      setMode()
      issue({kind:'target',ids,target:tc.id},tc,'march')
      return
    }
    if(action==='unload'||action==='returnWork'){
      const b=action==='returnWork'?keep():at()[0]
      if(!canRelease(b)){notice('No villagers are sheltered here.');return}
      issue({kind:'unload',id:b.id},b,'tap')
      return
    }
    const page={economy:'q',military:'w',advanced:'e',defend:'g',village:'q',feudal:'w',stronghold:'e',wonder:'r',back:''}
    if(Object.hasOwn(page,action)){
      setGrid(page[action]);sfx();return
    }
    if(action==='clear'){select([]);return}
    if(action==='undo'||action==='abandon'){cancelTrain();return}
    if(action==='rally'){setMode('rally');return}
    if(!ownUnits().length){notice('Select units first.');return}
    if(action==='hold'){issue({kind:'hold',ids:ownUnits().map(e=>e.id),append},null,'tap');return}
    if(action==='stop'){issue({kind:'stop',ids:ownUnits().map(e=>e.id)},null,'cancel');return}
    if(append&&repeating&&mode===action)return
    setMode(mode===action?'':action)
  }
  updateHints()
  for(const b of board.querySelectorAll('.stat'))b.onclick=ev=>{
    const type=b.dataset.resource
    if(type==='pop'){findKeep();return}
    const gatherers=mine().filter(e=>e.type==='worker'&&e.hp>0&&!e.sheltered&&e.order?.kind==='gather'&&e.order.resource===type)
    if(ev.shiftKey&&gatherers.length)select(gatherers,false,true)
    else cycle(gatherers,'No villagers gathering '+resource(type)+'.')
  }
  $('#worker-total').onclick=()=>{
    const available=mine().filter(e=>e.type==='worker'&&e.hp>0&&!e.sheltered)
    if(available.length)select(available,false,true)
    else notice('No villagers available.')
  }
  $('#relic-total').onclick=()=>{interrupt();guide(resume,0,!!session&&!gameOver());dialog.querySelector('#can-guide')?.scrollIntoView({block:'center'})}
  $('#home').onclick=$('#flag').onclick=findKeep
  $('#atlas').onclick=fieldMap
  $('#deeds').onclick=fieldDeeds
  $('#tree').onclick=()=>showTree(null)
  $('#army').onclick=findArmy
  $('#idle').onclick=ev=>{
    const list=idle()
    if(ev.shiftKey&&list.length)select(list,false,true)
    else findIdle()
  }
  $('#scout').onclick=findScout
  $('#box').onclick=()=>setMode(box?'':'box')
  $('#players').onclick=()=>{
    scoresOpen=!$('#roster').classList.toggle('fold')
    $('#players').setAttribute('aria-expanded',String(scoresOpen))
    try{localStorage.setItem('aom.showScores',scoresOpen?'yes':'no')}catch{}
  }
  $('#zin').onclick=()=>zoom(1.25);$('#zout').onclick=()=>zoom(.8)
  if(!session){
    $('#tuned').hidden=!g.tuning
    $('#tuned').onclick=dev
  }
  $('#menu').onclick=menu;$('#learn').onclick=help;bar.onclick=powerMode
  orders.onclick=ev=>{
    const b=ev.target.closest('button')
    if(!b)return
    if(b.dataset.shortcut){$('#'+b.dataset.shortcut).click();return}
    if(b.dataset.army){armies.pick(b.dataset.army);return}
    if(mode==='build'&&b.dataset.act&&b.dataset.act!=='cancel')setMode()
    if(b.dataset.act){useOrder(b.dataset.act,ev.shiftKey||queued);return}
    if(b.dataset.study){study(b.dataset.study);return}
    if(b.dataset.type)product(b.dataset.type,ev.shiftKey||!!pad?.trainBatch())
  }
  function cancelTrain(){
    const site=at().find(e=>e.p===pid&&(e.plan||isLandmark(e.type)&&e.progress<1))
    if(site){issue({kind:'cancel',id:site.id},null,'cancel');return}
    const b=producers().find(b=>b.queue.length)
    if(!b){notice('Nothing in the training queue.');return}
    issue({kind:'cancel',id:b.id},null,'cancel')
  }
  function study(type){
    const error=researchError(g,p,type)
    if(error){notice(error);return}
    product(type)
  }
  function product(type,batch=false){
    if(type==='behemoth'){
      if(p.faction!=='josh')return
      if(hasBehemoth(g,pid)){notice('Quakehorn is already deployed or training.');return}
      batch=false
    }
    if(ageTarget[type]){showTree(keep());return}
    if(type==='monument'){
      const error=monumentError(g,p)
      if(error){notice(error);return}
    }
    if(unlock[type]>p.age){notice('Advance to '+ageName(unlock[type])+' first.');return}
    if(type==='school'&&schoolLimit()){notice('Military School limit reached for this age.');return}
    let eligible=producers().filter(e=>TYPES[e.type].trains.includes(type))
    if(militaryGrid(at(),p.faction)?.automatic){
      const required=schoolAge(type)
      if(p.age<required){notice('Advance to '+ageName(required)+' first.');return}
      const schools=eligible.filter(b=>b.type==='school')
      for(const b of schoolChanges(schools,type))issue({kind:'train',id:b.id,type},null,'tap')
      return
    }
    eligible=eligible.filter(b=>b.type!=='school')
    if(type==='tools'){
      if(eligible.length&&eligible.every(e=>e.upgraded)){notice('Tools already improved here.');return}
      eligible=eligible.filter(e=>!e.upgraded)
      if(eligible.length&&eligible.every(e=>e.queue.length)){notice('Finish the current research first.');return}
      eligible=eligible.filter(e=>!e.queue.length)
    }else if(TYPES[type].kind==='upgrade'&&eligible.some(b=>b.queue.some(q=>q.type===type))){notice('Already advancing.');return}
    const bill=cost(p,type),price=Object.entries(bill).filter(([,v])=>v>0)
    const missing=shortages(bill,p).map(([k,v])=>v+' '+resource(k))
    // Permit surveying sites while saving up. Recheck funds at placement.
    if(TYPES[type].kind==='building'){setMode('build',type);sfx();return}
    if(missing.length){notice('Need '+missing.join(' and ')+' more.');return}
    if(!eligible.length){notice('Select a finished production building.');return}
    let count=batch&&TYPES[type].kind==='unit'?5:1
    if(count>1){
      count=Math.min(count,...price.map(([k,v])=>Math.floor(p[k]/v)))
    }
    const queue=distributeTraining(eligible,count,ui.pendingOrders)
    if(!queue.length){notice('Queue full · '+QUEUE_LIMIT+' orders per building.');return}
    for(const [i,id] of queue.entries()){
      if(!issue({kind:'train',id,type},null,i?'power':'train'))break
    }
  }
  const capture=desktop||handheld?null:fullscreenKeys({board,signal:controls.signal,notice})
  if(!desktop&&!handheld)fullscreenReminder({board,signal:controls.signal,icon:I,notice})
  const bindKey=battleKeys({g,pid,keys,cam,hasLock:capture?.active,
    rotate,resetCamera,canRelease,
    toggleTimer:()=>{setControl('timer',!preferences.timer);syncClock()},
    queueMode:()=>notice('Global queue · '+updateActivity.cycle(),1500),
    teamColors(){
      const byTeam=toggleTeamColors(g,pid)
      board.style.setProperty('--team',display.players[pid].color)
      stamp='';alive=-1
      refresh()
      notice(byTeam?'Team colors':'Unique player colors',1500)
    },
    onBuildingKeys:facilities.bind,canRally:()=>at().some(rallyEligible),
    siteStudy(slot){
      const button=orders.querySelector('.site-grid [data-study][data-cell="'+slot+'"]')
      if(!button)return false
      study(button.dataset.study)
      return true
    },
    onRelease(release){
      listen(window,'keyup',ev=>{if(ev.code==='Backquote')release()})
      listen(window,'blur',release)
      listen(document,'visibilitychange',release)
      listen(document,'focusin',ev=>{if(dialog.open||ev.target.matches?.('input,textarea,select,[contenteditable]'))release()})
    },
    onModifier(active){board.classList.toggle('ctrl-held',active)},
    at,select,mine,cycle,inView,unit,building,focus,center,findIdle,findScout,findArmy,
    onGroups:(data,choose)=>{hud.onGroups(data,choose);pad?.groups(data,choose)},toggleMini:hud.toggleMini,
    ping:comms.arm,lastPing:comms.jump,
    idle,army,armyGroup:armies.pick,findKeep,useOrder,fieldMap,powerMode,menu,help,zoom,startView,resume,product,clearMode:()=>setMode(),back:walls.back,
    spellbook:toggleBook,armCard,mode:()=>mode,editBindings:()=>showBindings(resume),cancelTrain,setGrid,grid:()=>grid,
    follow:()=>{if(!ownUnits().length){notice('Select a unit to follow.');return}following=!following;notice(following?'Following selection':'Camera unlocked',1400)},
    latest:()=>lastEvent,
    deeds:fieldDeeds,
    production:()=>{if(mode||grid)setMode();updateActivity.toggle()},
    raid:()=>{
      const latest=updateActivity.latest()
      if(!latest){notice('No recent attacks.');return}
      if(mode||grid)setMode()
      center(latest.x,latest.y)
    }})
  listen(window,'keydown',ev=>{
    bindKey(ev)
    if(!capture?.active()||textEntry(ev)||dialog.open||comms.busy())return
    if(!classicKeys&&ev.code==='F11'){
      ev.preventDefault()
      if(!ev.repeat)toggleFull()
      return
    }
    guardShortcut(ev)
  })
  listen(window,'keyup',e=>keys.delete(e.code?.startsWith('Key')?e.code.slice(3).toLowerCase():e.key.toLowerCase()))
  listen(window,'blur',()=>{trackShift({shiftKey:false});field.reset();keys.clear();clearDrag()})
  listen(document,'visibilitychange',()=>{last=performance.now();if(document.hidden&&!session&&!dialog.open&&!gameOver())menu()})
  // Use the same prices as placement and production. Refresh a visible
  // shortfall as resources come in, without rebuilding the command panel.
  function orderHelp(button){
    const {name,price,detail,lockedLabel,keys,type,study,auto,duration}=button.dataset
    const id=type||study
    const bill=auto?{}:cost(p,id)
    const short=shortages(bill,p)
    const shortage=short.map(([r,n])=>n+' more '+resource(r)).join(' and ')
    const costLine=Object.entries(bill).filter(([,v])=>v>0).map(([r,v])=>
      '<span class="'+(p[r]<v?'need':'')+'">'+res(r)+v+' '+esc(resource(r))+'</span>').join('')
    const badge=keys?keys.split(' ').map(key=>'<kbd>'+esc(key)+'</kbd>').join(''):''
    const lock=button.classList.contains('limited')?'Military School limit reached':
      lockedLabel?.startsWith('Age ')?'Requires '+lockedLabel:lockedLabel
    const warning=lock||(shortage?'Need '+shortage:button.dataset.train&&!auto&&p.pop+p.reserved>=p.cap?(p.cap>=200?'Will wait for population space':'Can queue now · Build a house for more space'):'')
    const time=duration?'<span>'+I('Clock3')+esc(duration)+'</span>':esc(price)
    return '<div class="order-help"><strong>'+esc(name)+'<span>'+badge+'</span></strong>'+
      '<div class="order-price">'+costLine+time+'</div>'+
      (warning?'<b>'+esc(warning)+'</b>':'')+'<p>'+esc(detail)+'</p></div>'
  }
  function positionTip(el,r){
    el.hidden=false
    el.style.left=clamp((r.left+r.right-el.offsetWidth)/2,6,innerWidth-el.offsetWidth-6)+'px'
    const y=r.top>el.offsetHeight+16?r.top-el.offsetHeight-8:r.bottom+8
    el.style.top=clamp(y,6,innerHeight-el.offsetHeight-6)+'px'
  }
  function describe(el,text,r){
    el.textContent=text
    positionTip(el,r)
  }
  let lastTip=''
  function updateTip(){
    const b=tipSource
    if(!b||tip.hidden)return
    if(!b.isConnected||dialog.open){tip.hidden=true;tipSource=null;return}
    const order=hud.desktop&&(b.dataset.type||b.dataset.study)&&orders.contains(b)
    const content=order?orderHelp(b):b.dataset.tip
    if(content===lastTip)return
    lastTip=content
    if(order)tip.innerHTML=content
    else tip.textContent=content
    const rect=b.getBoundingClientRect()
    if(order){
      const strip=$('#site-switch')
      const top=strip.hidden?orders.getBoundingClientRect().top:strip.getBoundingClientRect().top
      positionTip(tip,{left:rect.left,right:rect.right,top:top-3,bottom:rect.bottom})
    }
    else positionTip(tip,rect)
  }
  function showTip(b){
    if(b===tipSource)return
    tipSource=b
    lastTip=''
    tip.hidden=!b
    if(b)updateTip()
  }
  listen(board,'pointerover',ev=>showTip(ev.pointerType==='touch'||drag?null:ev.target.closest('[data-tip]')))
  listen(board,'pointerout',ev=>{if(!ev.relatedTarget||!board.contains(ev.relatedTarget))showTip(null)})
  listen(board,'focusin',ev=>{if(ev.target.matches(':focus-visible'))showTip(ev.target.closest('[data-tip]'))})
  listen(board,'focusout',()=>showTip(null))
  listen(window,'resize',()=>showTip(null))
  function routeHint(e){
    if(!partner(e))return ''
    const selected=at().find(b=>b.p===pid&&(b.type==='market'||b.type==='trader'))
    if(!selected)return ''
    const start=selected.type==='trader'?g.ids[selected.home]:selected
    if(!start||start.progress!==1)return ''
    const amount=tradeGold(start,e,p.age)
    return amount?' · +'+amount+' '+money.ticker+' per trip':' · Too close (6 tiles minimum)'
  }
  function hoverInfo(){
    if(!pointer||drag||dialog.open||(mode&&mode!=='trade'&&mode!=='rally')||ui.hover==null){hover.hidden=true;return}
    const e=g.ids[ui.hover]
    if(!e){hover.hidden=true;return}
    let title=label(e)
    if(e.type==='relic')title+=' · Recover with a monk · +1 '+money.ticker+'/s'
    else if(e.type==='post')title+=' · Neutral'+routeHint(e)
    else if(e.p<0){
      if(e.solid)title+=' · Harvest to clear'
      if(e.type==='gold')title+=' · '+money.name
      if(e.type==='food'||e.type==='deer')title+=' · Food'
      if(e.type==='deer'&&!e.hunted)title+=' · Hunt with villagers'
      title+=' · '+Math.ceil(e.amount)+' remaining'
      const bonus=gatherPercent(g,p,e)-100
      if(bonus)title+=' · +'+bonus+'% gathering'
    }else{
      if(!e.variant&&skin(e.faction,e.type,e.age))title+=' · '+TYPES[e.type].name
      title+=' · '+ownerName(e)+' · '+(e.plan?'Not started':Math.ceil(e.hp)+' HP')+routeHint(e)
      if(e.shield>0&&e.shieldUntil>=g.tick)title+=' · Stonebark '+Math.ceil(e.shield)+' HP · '+Math.ceil((e.shieldUntil-g.tick+1)/10)+'s'
      if(e.trailUntil>=g.tick)title+=' · Trail Rush · '+Math.ceil((e.trailUntil-g.tick+1)/10)+'s'
      if(e.p===pid&&['tower','keep','castle'].includes(e.type)&&!(ui.selected.length===1&&ui.selected[0]===e.id))title+=' · '+statsFor(e).range+' tile attack range'
      if(e.p===pid&&['scout','spear','archer','rider','siege'].includes(e.type)){
        const stats=statsFor(e)
        title+=' · '+Math.round(stats.damage)+' attack · '+stats.range+' range'
        const armor=(stats.armor||0)+(p.bonuses?.armor||0)
        const plates=(stats.plates||0)+(p.bonuses?.plates||0)
        if(armor||plates)title+=' · Armor '+armor+' melee / '+plates+' ranged'
      }
      if(e.p===pid&&e.type==='keep')title+=' · '+seats(e)+'/'+capacity+' sheltered · '+(touch()?'Tap':'Right-click')+' with villagers'
      if(e.p===pid&&e.type==='farm'&&e.progress===1)title+=farmer(g,e)?' · Occupied · Send villagers to fill nearby plots':' · Villagers spread across nearby free plots'
    }
    const r=map.getBoundingClientRect(),x=r.left+pointer.x,y=r.top+pointer.y
    describe(hover,title,{left:x,right:x,top:y-20,bottom:y+16})
  }
  const cmdButton=id=>{
    const [icon,label,desc,fallback]=actions[id==='cancel'&&ui.wallAnchor?'clearStart':id]
    const key=({attackMove:'attack',stop:'stop',hold:'hold',patrol:'patrol',undo:'cancelTrain',abandon:'cancelTrain',landmark:classicKeys&&at()[0]?.type==='worker'?'age3':'tree',defend:'defend',unload:'unload',shelter:'shelter',garrison:'garrison',rally:classicKeys?'shelter':''})[id]
    const hotkey=classicKeys&&id==='unload'?gridKey('D'):key?binding(key):gridKey(fallback)
    const marker=hotkey&&hotkey!=='Unbound'?'<kbd>'+esc(hotkey==='Delete'?'Del':hotkey)+'</kbd>':''
    const position=classicKeys&&id==='back'?' data-slot="V"':''
    return '<button class="cmd basic" data-act="'+id+'"'+position+' aria-label="'+esc(label)+'" data-tip="'+esc(label+' · '+desc+(marker?' ('+hotkey+')':''))+'">'+I(icon)+marker+captionFor(id,label)+'</button>'
  }
  function option(type,page=''){
    const t=statsFor(p,type),troops=militaryGrid(at(),p.faction),free=troops?.automatic
    const slot=({planeswalker:'W',worker:'Q',scout:'W',age:'E',monk:at()[0]?.type==='monastery'?'Q':'E',trader:'Q',tools:'Q'})[type]
    const key=troops?.keys[type]||buildBinding(type,page&&page!==grid?'':grid,binding('defend'))||(slot?gridKey(slot):type==='age3'?binding('age3'):'')
    const hotkey=!key||key==='Unbound'?'':'<kbd>'+esc(key)+'</kbd>'
    const productName=free&&type==='siege'?unitName(p.faction,type,3):myName(type)
    const n=type==='tools'?'Tools':t.kind==='upgrade'?'Advance':productName
    const kind=skin(p.faction,type,p.age)?' · '+t.name:''
    let text=type==='age'?tips.age+(c.age?' '+c.age:''):duties[type]||skin(p.faction,type,p.age)?unitTip(p.faction,type,p.age):tips[type]
    if(gatheringSites[type])text+=' Target the matching resource to build nearby and gather.'
    if(type==='mill'&&p.faction==='husky')text+=' Also adds 8 population.'
    if(type==='school')text+=' Build up to '+(p.age+1)+' this age.'
    const price=free?[]:Object.entries(cost(p,type)).filter(([,n])=>n>0)
    const productionBonus=t.kind==='building'?0:p.productionBonus||0
    const timer=free?Math.ceil(schoolTime(type)*100/(100+(p.productionBonus||0))):Math.ceil(t.time*100/(100+productionBonus))
    const locked=(free&&p.age<schoolAge(type))?ageName(schoolAge(type)):unlock[type]>p.age?ageName(unlock[type]):(type==='monument'&&monumentError(g,p))||(type==='behemoth'&&hasBehemoth(g,pid))?'Limit 1':''
    const priceText=free?'Free every '+timer/10+'s':price.map(([k,v])=>v+' '+resource(k)).join(', ')+' · '+timer/10+'s'
    let caption=locked||price.map(([k,v])=>res(k)+v).join(''),extra=''
    if(free){
      const schools=producers().filter(b=>b.type==='school')
      const chosen=schools.every(b=>b.autoType===type)
      const active=chosen&&schools.every(b=>!b.paused)
      const action=active?'Pause':chosen?'Resume':'Train'
      caption=locked||(chosen?action:'Free · '+timer/10+'s')
      text=action+' '+productName+' at '+(schools.length>1?'all selected schools.':'this school.')+' '+text
      extra=' data-auto="true" aria-pressed="'+active+'"'
      if(chosen)extra+=' data-current="'+(active?'active':'paused')+'"'
    }
    if(t.kind==='building'&&t.range)text='Attack range '+t.range+' tiles. '+text
    if(!free&&p.faction==='salmon'&&(type==='mill'||t.kind==='unit')){
      const regular=cost({...p,faction:''},type)
      const paid=cost(p,type),saved=priceSavings(regular,paid,resource)
      if(saved){
        text='Plain Chips · '+(type==='mill'?'Reduced mill price':'15% off units')+'. Save '+saved+'. '+text
        if(!locked)extra+=' data-discount="'+(type==='mill'?'−'+(regular.food-paid.food)+'F':'−15%')+'"'
      }
    }
    if(t.base)text=t.hp+' HP · '+Math.round(t.damage)+' attack · '+t.range+' range. '+text
    if(t.kind==='unit'&&!free&&type!=='behemoth')text=(text||'')+' Hold Shift to queue up to five.'
    if(ageTarget[type])text=(g.landmarks?'Choose a path and place its landmark. Villagers must finish construction. ':'Pick one of two clan paths. ')+text
    const title=[hotkey&&key,productName+kind,locked&&(locked==='Limit 1'?'Only one per player':'Requires '+locked),priceText,text].filter(Boolean).join(' · ')
    if(hud.desktop&&!free)extra+=' data-duration="'+timer/10+'s"'
    if(hud.desktop)extra+=' data-name="'+esc(productName+kind)+'" data-price="'+esc(priceText)+'" data-detail="'+esc(text||'')+
      '" data-locked-label="'+esc(locked)+'" data-keys="'+esc(hotkey?key:'')+'"'
    if(!page&&t.kind==='unit')extra+=' data-train="true"'
    if(!page&&hud.desktop&&classicKeys){
      const cell=type==='age3'?'T':troops?['Q','W','E','T','Z'].find(pos=>gridKey(pos)===key):slot
      if(cell)extra+=' data-cell="'+cell+'"'
    }
    if(page&&type===ui.build)extra+=' aria-pressed="true"'
    if(locked)extra+=' data-locked="true"'
    if(classicKeys&&(page||grid)){
      const position=Object.keys(plans[page||grid]).find(letter=>plans[page||grid][letter]===type)
      if(position)extra+=' data-slot="'+position+'"'
    }
    return '<button class="cmd" data-type="'+type+'"'+extra+' aria-label="'+esc((ageTarget[type]?'Advance to ':'')+productName+kind)+'" aria-description="'+esc(title)+'" data-tip="'+esc(title)+'">'+(page?emblem(type)+miniature(type):miniature(type))+(page&&key&&key!=='Unbound'?'<kbd>'+esc(key.split(' ').at(-1))+'</kbd>':hotkey)+captionFor(type,n)+'<small>'+caption+'</small></button>'
  }
  function villagerToggle(e){
    if(!villagers.canToggle(e.id)||at().length!==1)return ''
    const on=villagers.enabled(e.id)
    // Auto-help stops at a sensible number. Salmon can still go beyond it.
    const text=(assisted&&!on?'Auto-help trains up to '+villagerGoal(p.age)+' villagers in this age. Switch this on to keep going without a limit.':
      'Train one villager whenever this Town Center is idle and you have room and '+cost(p,'worker').food+' '+meal.name+'.')+' Switching off keeps queued orders. Cancel last also switches this off.'
    return '<button type="button" class="cmd basic" data-act="autoVillagers" aria-pressed="'+on+'" aria-label="Auto villagers" aria-description="'+esc(text)+'" data-tip="Auto villagers · '+esc(text)+'">'+I('RotateCcw')+'<span>Auto villagers</span><small>'+(on?assisted?'No limit':'On':assisted?'Auto-help':'Off')+'</small></button>'
  }
  function studyButton(id,slot,key,icon){
    const tech=TYPES[id],price=Object.entries(cost(p,id)).filter(([,v])=>v>0).map(([k,v])=>v+' '+resource(k)).join(', ')
    const locked=researchError(g,p,id)||''
    const description=[tech.name,price,tech.desc,locked].filter(Boolean).join(' · ')
    return '<button class="cmd study" data-study="'+id+'" data-cell="'+slot+'" data-tip="'+esc(description)+
      '" aria-label="'+esc(tech.name)+'" aria-description="'+esc(description)+'" data-name="'+esc(tech.name)+
      '" data-duration="'+tech.time/10+'s" data-price="'+esc(price+' · '+tech.time/10+'s')+'" data-detail="'+esc(tech.desc)+'" data-keys="'+esc(key)+
      '" data-locked-label="'+esc(locked)+'"'+(locked?' data-locked="true"':'')+'>'+icon+'<kbd>'+esc(key)+'</kbd></button>'
  }
  function buildSequence(){
    if(!orders.querySelector('.construction'))return ''
    const keys=(type,label)=>{
      const sequence=buildBinding(type,'',binding('defend'))
      if(!sequence||sequence.includes('Unbound'))return ''
      return '<span>'+sequence.split(' ').map(k=>'<kbd>'+esc(k)+'</kbd>').join(' → ')+esc(label)+'</span>'
    }
    if(mode==='build')return ''
    const examples=({w:['blacksmith','range','stable'],e:['monastery','workshop','castle'],r:['monument']})[grid]||['house','farm','barracks']
    return examples.map(type=>keys(type,compact[type]||TYPES[type].name)).join('')+
      '<span><kbd>Shift</kbd> Repeat</span>'
  }
  function primaryAction(e){
    const placing=mode==='build'&&classicKeys&&hud.desktop&&e?.type==='worker'&&e.p===pid&&ownUnits().every(u=>u.type==='worker')
    if(mode&&!placing)return cmdButton('cancel')+(handheld?'<p class="touch-task">'+esc(instruction(e))+'</p>':'')
    if(gameOver())return '<p class="empty-state">Spectating the battlefield</p>'
    if(partner(e))return '<p class="empty-state">Send a trader here from your market.</p>'
    if(allied(e))return '<p class="empty-state">Ally · Team '+p.team+'</p>'
    if(!e)return '<p class="empty-state">'+esc(instruction())+'</p>'
    if(e.p!==pid)return '<p class="empty-state">'+esc(instruction(e)||'')+'</p>'
    if(building(e)){
      if(isLandmark(e.type))return e.progress<1?cmdButton('abandon')+cmdButton('landmark'):cmdButton('landmark')
      if(e.plan)return cmdButton('abandon')+(rallyEligible(e)?cmdButton('rally'):'')
      if(e.progress<1)return rallyEligible(e)?cmdButton('rally'):'<p class="empty-state">Send villagers to finish construction.</p>'
      const troops=militaryGrid(at(),p.faction)
      const opts=(troops?.units||TYPES[e.type].trains).filter(t=>{
        if(t==='planeswalker')return p.faction==='husky'
        if(t==='monk')return p.age>=2
        if(t==='tools')return producers().some(b=>gatheringSites[b.type]&&!b.upgraded&&!b.queue.length)
        if(ageTarget[t])return p.age===ageTarget[t]-1&&!e.queue.some(q=>q.type===t)
        return !TYPES[t].research
      })
      const tech=TYPES[e.type].trains.some(t=>TYPES[t].research)
      const buttons=opts.map(type=>option(type)).join('')+villagerToggle(e)+(canRelease(e)?cmdButton('unload'):'')+
        (tech?cmdButton('research'):'')+(opts.some(t=>TYPES[t].kind==='unit')?cmdButton('rally'):'')+(producers().some(b=>b.queue.length)?cmdButton('undo'):'')
      if(e.type==='farm')return '<p class="empty-state" id="farm-work"></p>'
      if(buttons&&hud.desktop&&classicKeys&&producers().length){
        return facilities.panel({site:e,buttons,study:studyButton})
      }
      if(!buttons&&e.upgraded)return '<p class="empty-state">Improved tools · +30% within 7 tiles</p>'
      return buttons||'<p class="empty-state">'+tips[e.type]+'</p>'
    }
    if(ownUnits().every(e=>e.type==='worker')){
      const available=type=>(type!=='school'||p.faction==='mooks')&&(type!=='monument'||g.objectives)
      const advance=g.landmarks&&(p.age<3||p.faction==='davis')?['landmark']:[]
      if(handheld&&!grid){
        if(catalog)return '<div class="touch-plan-head"><strong>Choose a building</strong>'+cmdButton('cancel')+'</div>'+
          touchPlans(available).map(type=>option(type)).join('')
        return '<button class="cmd basic" data-act="buildMenu">'+I('Hammer')+'<span>Build</span></button>'+
          option('house')+option('farm')+[...advance,'shelter','stop'].map(cmdButton).join('')
      }
      if(classicKeys&&hud.desktop)return construction({grid,placing,option,cmdButton,advance,available,gridKey,esc})
      if(grid){
        const plansHere=Object.values(plans[grid])
        return plansHere.filter(available).map(type=>option(type)).join('')+cmdButton('back')
      }
      if(classicKeys)return ['village','feudal','stronghold',...(g.objectives?['wonder']:[]),'shelter',...advance,'stop','clear'].map(cmdButton).join('')
      return ['house','tower'].map(type=>option(type)).join('')+['economy','military','advanced','defend',...advance,'stop'].map(cmdButton).join('')
    }
    // A phone keeps Deselect on the field, within reach of the thumb.
    const clear=handheld?[]:['clear']
    if(ownUnits().every(u=>u.type==='trader'))return ['trade','move','stop',...clear].map(cmdButton).join('')
    if(ownUnits().every(u=>u.type==='monk'))return ['move','stop',...clear].map(cmdButton).join('')
    // Attack and Move have their own large buttons beside these on a phone.
    if(handheld&&ownUnits().some(armyRole))return armies.cards()+['stop','hold','patrol'].map(cmdButton).join('')
    return ['move','attackMove','stop','hold','patrol',...clear].map(cmdButton).join('')
  }
  // Compact layout. Full details are available from the same global panel.
  function siteQueue(button,site){
    const jobs=site.queue
    button.hidden=!jobs.length
    if(!jobs.length)return
    const stacks=queueStacks(jobs,queueName),stamp=queueSummary(stacks)
    if(button.dataset.jobs!==stamp){
      button.dataset.jobs=stamp
      button.dataset.tip='Production · '+stamp
      button.setAttribute('aria-label','Show production queue · '+stamp)
      button.innerHTML=stacks.slice(0,3).map(j=>'<i>'+(TYPES[j.type].kind==='unit'?miniature(j.type):I('Anvil'))+'</i>').join('')+'<span>×'+jobs.length+'</span><strong></strong>'
      for(const cv of button.querySelectorAll('canvas'))sprite(cv,cv.dataset.sprite,p)
      button.onclick=()=>updateActivity.toggle()
    }
    const head=jobs[0],seconds=Math.ceil(head.left/(10*(1+(p.productionBonus||0)/100)))
    write(button.querySelector('strong'),site.stun>0?'Stunned':head.left?seconds+'s':p.pop>=p.cap?'Full':'Blocked')
    button.style.setProperty('--done',100*(1-head.left/head.total)+'%')
  }
  function instruction(e){
    if(gameOver())return 'Battle report'
    if(handheld&&mode==='build'){
      if(lineBuild(ui.build)){
        if(ui.wallAnchor)return ui.append?'Tap the next corner. Turn off Queue to finish.':'Tap or drag to where the wall ends'
        return ui.wallStart?'Lift your finger to build':'Drag along the wall, or tap where it starts'
      }
      if(gateBase[ui.build])return 'Tap your wall, even while it is being built'
      const name=landmarkInfo(p.faction,ui.build)?.name||TYPES[ui.build].name
      if(!gatheringSites[ui.build]&&ui.build!=='farm')return 'Tap to place '+name+' or drag to preview'
    }
    if(classicKeys&&grid){
      const page={q:'I',w:'II',e:'III',r:'Wonder'}[grid]
      return 'Build · '+page+'   '+gridText(({q:'Q House · A Farm · S Barracks · Z Tower',w:'Q Blacksmith · W Market · A Range · S Stable',
        e:'Q Monastery · A Workshop · Z Castle',r:'Z Monument'})[grid])+' · Esc Back'
    }
    if(grid==='q')return gridText('Q House · W Mill · R Mine · F Farm · S Barracks · Z Tower'+(p.faction==='mooks'?' · D School':''))
    if(grid==='w')return gridText('Q Barracks · W Archery Range · E Stable'+(p.faction==='mooks'?' · D Military School':''))
    if(grid==='e')return gridText('A Workshop · S Market · D Monastery · Q Blacksmith')
    if(grid==='g')return gridText('Q Palisade · W Gate · E Wall · R Stone gate · C Castle'+(g.objectives?' · M Monument':''))
    if(mode==='trade'||mode==='rally'&&e?.type==='market')return 'Choose '+destination+' at least 6 tiles away'
    if(mode==='rally'&&e?.type==='monastery')return 'Choose a Bud Light can for new monks to recover'
    if(mode==='garrison')return 'Choose a Town Center to shelter these villagers'
    if(mode==='rally')return 'Choose a rally point or resource for new units'
    if(mode==='patrol')return 'Select the far end of your patrol route'
    if(mode==='box')return 'Drag over your units to select them'
    if(mode==='build'&&isLandmark(ui.build))return 'Place '+landmarkInfo(p.faction,ui.build).name+' · '+ownUnits().length+' selected · Esc cancels'
    if(mode==='build'&&ui.build==='farm')return touch()?'Tap open ground or your mill to plant a farm':'Click open ground or your mill · Shift-click to queue more plots'
    if(mode==='build'&&gatheringSites[ui.build]){
      const target={mill:'food or deer',mine:'gold'}[ui.build]
      return 'Choose '+target+' to build beside it and gather, or select clear ground'
    }
    if(mode==='build'&&lineBuild(ui.build)){
      const press=touch()?'Tap':'Click'
      if(ui.wallAnchor)return ui.append?press+' the next corner · Release Shift to finish':press+' where the wall ends · Right-click clears the start'
      return ui.wallStart?'Release to build · Right-click to cancel':'Drag to draw the wall, or '+press.toLowerCase()+' where it starts'
    }
    if(mode==='build'&&gateBase[ui.build])return 'Click your '+TYPES[gateBase[ui.build]].name.toLowerCase()+' at any stage or clear ground · Opens for your team when finished'
    if(mode==='build')return 'Place '+TYPES[ui.build].name+' · Shift-click to repeat on nearest clear ground'
    if(mode==='spell')return CARDS[ui.spell.card].name+' · '+CARDS[ui.spell.card].desc
    if(mode==='book')return 'Choose a spell'
    if(mode==='power')return power.name+(p.faction==='josh'?' · Target your own units to heal and speed them up':' · Target a visible area')
    if(mode==='attackMove')return 'Choose a destination to attack along the way'
    if(mode==='move')return 'Choose a destination'
    if(!e)return touch()?'Tap to select · Drag to pan · Pinch to zoom':'Drag to select · Right-click to order · Arrows to pan'
    if(e.type==='monk'&&e.p===pid)return e.carrying?'Carrying Bud Light · Return to a monastery or Town Center':'Recover a Bud Light can for 1 '+money.ticker+' per second'
    if(partner(e))return 'Send a trader here from your market · Longer routes pay more'
    if(allied(e))return 'Ally · '+g.players[e.p].name+' · Team '+p.team
    if(e.type==='gold')return 'Mine '+money.name+' ('+money.ticker+') with a villager'
    if(e.type==='food')return 'Send villagers here to gather '+meal.name+' for food'
    if(e.type==='deer')return e.hunted?'Send villagers to gather venison':'Send villagers to hunt this deer for food'
    if(e.type==='wood')return tips.wood
    if(e.type==='trader'&&e.p===pid){
      if(e.order?.kind==='trade')return (e.order.returning?'Returning home':'Outbound')+' · +'+e.order.gold+' '+money.ticker+' per trip · Stop to cancel'
      return (touch()?'Tap':'Right-click')+' '+destination+' to start trading'
    }
    if(e.solid)return 'Harvest this oak with a villager to open a route'
    if(e.p!==pid)return e.p<0?tips[e.type]:'Select your troops to attack.'
    if(building(e)) {
      if(e.plan)return isFence(e.type)?'Nobody has started here yet. Cancel takes back every section still on paper.':
        'Nobody has started here yet. Cancel returns the full cost.'
      if(isLandmark(e.type)){
        const plan=landmarkInfo(p.faction,e.type)
        return e.progress<1?'Right-click with villagers to finish '+plan.name:plan.name+' · '+plan.desc
      }
      if(e.type==='farm'&&e.progress<1)return 'One villager plants the field and stays to grow food'
      if(e.progress<1&&rallyEligible(e))return touch()?'Tap Rally to choose where new units go':'Right-click a destination now to rally new units'
      if(e.progress<1)return touch()?'Tap with villagers selected to build faster':'Right-click with villagers to build faster'
      if(e.type==='tower'||e.type==='castle')return e.hp<e.maxHp?'Right-click with villagers to repair damage':'Select a villager to extend your defenses'
      if(gatheringSites[e.type])return '+'+(e.upgraded?30:15)+'% '+(e.type==='mine'?money.ticker:resource(gatheringSites[e.type]))+' within 7 tiles · Bonuses do not stack'
      if(e.type==='keep'&&canRelease(e))return 'Release villagers to resume work · Each sheltered villager adds 2 damage'
      if(e.type==='keep'&&e.hp<e.maxHp&&!touch())return 'Right-click with villagers to shelter · Shift + right-click to repair'
      if(e.type==='keep'&&p.age<3&&!e.queue.some(q=>ageTarget[q.type])&&!mine().some(b=>['barracks','range','stable','school'].includes(b.type)))return (classicKeys?gridText('Q S Barracks'):'Choose Military')+' with a villager selected · Advance here to choose your clan path'
      if(e.type==='monastery')return 'Rally to a Bud Light can · Train a monk to bring it home'
      if(e.type==='market')return 'Rally to '+destination+' · New traders follow this route'
      if(e.type==='keep'&&g.landmarks){
        const site=mine().find(b=>isLandmark(b.type)&&b.progress<1)
        if(site)return label(site)+' · '+Math.floor(100*site.progress)+'% · Send villagers to finish'
        if(p.faction==='davis')return davisRanks[davisRank(p)].name+' · '+davisTaxes(g,p)+' Medals / 10s · '+(binding('tree')==='Unbound'?'Tech Tree':binding('tree'))+' for landmarks'
        if(p.age<3)return 'Choose Advance and place a landmark for villagers to build'
      }
      if(e.type==='keep'&&p.age<3&&!e.queue.some(q=>ageTarget[q.type]))return 'Advance to '+ageName(p.age+1)+' to choose your next clan path'
      if(e.type==='keep'&&e.queue.some(q=>ageTarget[q.type]))return 'Advancing to '+ageName(p.age+1)+' · '+queueName(e.queue.find(q=>ageTarget[q.type]))
      if(e.type==='keep'&&p.faction==='mooch')return p.productionBonus?'Production and research speed +'+p.productionBonus+'%':'Build 3 structures within 12 tiles for +10% production and research speed'
      if(e.type==='keep'&&p.age===3)return 'Age III · Rally your army or defend a Sacred Site'
      const troops=militaryGrid(at(),p.faction)
      if(troops?.automatic)return 'Free training · Pick a new troop to restart or the current one to pause or resume'
      if(troops?.units.length>1){
        const help=troops.units.map(t=>troops.keys[t]+' '+TYPES[t].name).join(' · ')
        return troops.units.some(t=>['guard','crossbow','ram'].includes(t))?help:help+' · Tab for specialists'
      }
      return tips[e.type]
    }
    const verb=touch()?'Tap':'Right-click'
    if(e.type==='worker'&&ownUnits().every(u=>u.type==='worker'))return verb+' a resource to gather or your Town Center to take shelter'
    if(ui.selected.length===1&&e.variant)return duties[e.variant]
    if(ui.selected.length===1&&skin(e.faction,e.type,e.age)&&e.type!=='scout')return TYPES[e.type].name+' · '+duties[e.type]
    if(e.type==='scout')return verb+' the fog to explore new ground'
    return verb+' to move or attack · Use attack-move to fight en route'
  }
  hint.onclick=()=>{if(gameOver())results();else if(mode){if(!walls.back())setMode()}else help()}
  selection.onclick=ev=>{
    if(!ev.target.closest('button')&&hint.textContent)notice(hint.textContent)
  }
  // Now and then the chat corner of a phone offers a taunt to send. It stays
  // away while the player is in the middle of anything else.
  const tally=()=>({kills:p.kills,razed:counters(p).razed,age:p.age})
  const engaged=()=>paused||practice||dialog.open||gameOver()||!!mode||!!grid||catalog||pad.open()||
    updateActivity.open()||updateActivity.raided()
  function refresh(){
    const fog=vision(g,pid)
    ui.selected=ui.selected.filter(id=>{
      const e=g.ids[id]
      return e&&(e.p===pid||g.winner!==null||p.dead&&!teamAlive()||fog[Math.floor(e.x)+80*Math.floor(e.y)]>=(e.p<0?1:2))
    })
    const list=at(), e=list[0]
    if(!list.length){grid='';catalog=false}
    if(queued&&!list.some(u=>u.p===pid&&unit(u))){queued=false;ui.append=false;intent.fresh()}
    if(!list.length&&['trade','rally','move','attackMove','patrol','build','garrison'].includes(mode))applyMode()
    const productionStamp=building(e)&&assisted+'|'+list.map(b=>[b.progress===1,b.autoType,b.paused,b.upgraded,!!canRelease(b),villagers.enabled(b.id)].join(':')).join('|')
    // A second site can start or cancel the research displayed on this one.
    let activeStudies=''
    if(building(e)&&e.p===pid&&TYPES[e.type].trains.some(type=>TYPES[type].research)){
      for(const site of g.entities){
        if(site.type!==e.type||site.p!==pid||site.hp<=0)continue
        for(const job of site.queue)if(TYPES[job.type].research)activeStudies+=job.type+','
      }
    }
    const studies=Object.keys(p.research)
    const newStamp=[ui.selected.join('-'),mode,grid,catalog,ui.build,!!ui.wallAnchor,productionStamp,p.monument,p.faction==='josh'&&e?.type==='workshop'&&hasBehemoth(g,pid),p.productionBonus,p.age,studies.length,activeStudies,hud.desktop,e?.age,e?.garrison?.length,p.twins?.[2],p.twins?.[3],e?.carrying,e?.order?.returning,e?.hunted,e?.relics,e?.upgraded,building(e)&&producers().some(b=>b.queue.length),e?.progress<1,e?.queue?.filter(q=>TYPES[q.type].kind==='upgrade').map(q=>q.type).join(','),gameOver()].join('/')
    if(stamp!==newStamp){
      stamp=newStamp
      tip.hidden=true;tipSource=null
      board.classList.toggle('unselected',!e&&!mode&&!gameOver())
      selection.innerHTML=info(list,e)
      if(handheld&&catalog&&(gameOver()||e?.type!=='worker'||e.p!==pid))catalog=false
      // Keep the army cards in place while casualties change the selection.
      // Replacing them would drop a tap already in progress.
      const commands=primaryAction(e),steady=commands===ordersView&&commands.includes('data-army')
      if(!steady)orders.innerHTML=commands
      ordersView=commands
      pad?.update({catalog,mode,queued,steady,selected:!!e,unit:!!ownUnits().length,
        army:!gameOver()&&ownUnits().some(armyRole),
        producer:!!orders.querySelector('[data-train]:not([data-auto])')})
      board.querySelector('.build-sequence').innerHTML=buildSequence()
      facilities.navigation(hud.desktop&&classicKeys&&e?.p===pid&&building(e)&&!mode&&!gameOver()?e:null,
        hud.desktop&&!gameOver()?armies.strip():'')
      for(const cv of board.querySelectorAll('canvas[data-sprite]')){
        if(steady&&orders.contains(cv))continue
        const model=selection.contains(cv)?g.ids[cv.closest('[data-member]')?.dataset.member]||e:null
        const owner=model?.p>=0?g.players[model.p]:p
        const preview=cv.dataset.sprite==='siege'&&cv.closest('[data-auto]')?{...owner,age:3}:owner
        sprite(cv,cv.dataset.sprite,preview,model)
      }
    }
    armies.update()
    pad?.finished(intent.state()==='queue')
    write(hint,instruction(e))
    if(handheld&&mode)write(orders.querySelector('.touch-task'),hint.textContent)
    hint.classList.toggle('important',!!mode||gameOver())
    // Preserve the situational guidance without a permanent banner across the field.
    if(selection.dataset.tip!==hint.textContent)selection.dataset.tip=hint.textContent
    if(e){
      const total=list.reduce((v,x)=>v+x.maxHp,0),hp=list.reduce((v,x)=>v+x.hp,0)
      const value=e.p<0?e.amount:(list.length===1&&e.progress<1?e.progress*total:hp)
      $('.health i').style.width=clamp(value/total*100,0,100)+'%'
      $('.health i').style.background=e.p<0?'var(--gold)':display.players[e.p].color
      const organic=e.p<0
      let status=organic?Math.ceil(e.amount)+' '+resource(e.type):Math.ceil(hp)+' / '+total+' HP'
      const shield=list.reduce((v,x)=>v+(x.shieldUntil>=g.tick?x.shield||0:0),0)
      if(shield)status+=' · '+Math.ceil(shield)+' shield'
      if(e.plan&&list.length===1)status='Not started'
      let queue=''
      if(e.type==='keep'&&e.p===pid&&list.length===1){
        const occupied=seats(e)
        status+=' · '+occupied+'/'+capacity+' inside'
        if(occupied)queue='Sheltered · +'+2*occupied+' damage'
      }
      if(e.type==='farm'&&e.p===pid&&e.progress===1){
        const occupied=farmer(g,e)
        const bonus=gatherPercent(g,p,e)-100
        queue=occupied?'Farmer assigned':'No farmer'
        const work=occupied?'Occupied. Extra villagers fill nearby farms.':'Send villagers here to fill nearby farms.'
        write($('#farm-work'),work+(bonus?' Mill bonus +'+bonus+'%.':' Build a mill within 7 tiles for +15%.'))
      }
      const bonus=organic?gatherPercent(g,p,e)-100:0
      if(bonus)queue='+'+bonus+'% gathering'
      if(e.p>=0&&e.p!==pid)queue=ownerName(e)
      else if(list.length>1){
        const counts={}
        for(const u of list){const key=u.variant||u.type;counts[key]=1+(counts[key]||0)}
        queue=Object.entries(counts).map(([k,v])=>v+' '+myName(k)).join(' · ')
      }else if(e.plan)queue=heldUp(g,e)||(mine().some(u=>buildingSegment(u,e.id))?'Villagers on the way':'Waiting for a villager')
      else if(e.progress<1)queue='Building · '+Math.floor(e.progress*100)+'%'+(e.rally?' · Rally set':'')
      else if(e.stun)queue='Stunned · '+Math.ceil(e.stun/10)+'s'
      else if(e.type==='school'){
        const state=e.paused?'Paused':p.pop+p.reserved>=p.cap?'Pop full':e.autoLeft===0?'Blocked':Math.ceil(e.autoLeft/(10*(1+(p.productionBonus||0)/100)))+'s'
        queue=state+' · '+myName(e.autoType)
      }
      else if(e.queue?.length){
        const job=e.queue[0]
        const seconds=Math.ceil(job.left/(10*(1+(p.productionBonus||0)/100)))
        queue=queueName(job)+' · '+(job.left?seconds+'s':'Needs housing')+(e.queue.length>1?' (+'+(e.queue.length-1)+')':'')
      }else if(unit(e)){
        const action=e.order?.kind
        const source=e.order?.source
        const work=action==='build'&&g.ids[e.order.target]?.progress===1?'Repairing':'Building'
        queue=e.foe?'Fighting':action==='gather'?
          (source==='farm'?'Farming':source==='deer'?(g.ids[e.order.target]?.hunted?'Gathering venison':'Hunting'):'Gathering '+resource(e.order.resource)):
          ({clear:'Clearing trees',shelter:'Seeking shelter',move:'Marching',attackMove:'Attack-moving',attack:'Attacking',build:work})[action]||'Idle'
      }
      if(e.hasteUntil>=g.tick&&e.p===pid)queue='Haste · '+Math.ceil((e.hasteUntil-g.tick+1)/10)+'s'
      if((e.type==='monastery'||e.type==='keep'&&e.relics)&&e.p===pid&&e.progress===1&&list.length===1){
        if(!queue)queue=(e.relics||0)+' stored · +'+(e.relics||0)+' '+money.ticker+'/s'
        else if(e.type!=='keep')status+=' · '+(e.relics||0)+' cans'
      }
      if(e.type==='relic')status='Relic · +1 '+money.ticker+'/s'
      if(e.type==='post')status='Neutral post'
      if(e.type==='market'&&e.p===pid&&e.progress===1&&!queue){
        const target=g.ids[e.rally?.target]
        queue=partner(target)?'Route · +'+tradeGold(e,target,p.age)+' '+money.ticker:'No trade route'
      }
      if(e.type==='trader'&&e.p===pid&&e.order?.kind==='trade'&&list.length===1)queue=(e.order.returning?'Returning':'Outbound')+' · +'+e.order.gold+' '+money.ticker
      if(e.carrying)queue='Carrying Bud Light'
      else if(e.order?.kind==='collect')queue='Recovering relic'
      else if(e.order?.kind==='patrol')queue='Patrolling'
      else if(e.order?.kind==='hold')queue='Holding ground'
      if(e.pending?.length)queue+=' · +'+e.pending.length
      if(!queue&&e.p===pid&&building(e)){
        queue=({barracks:'Infantry',range:'Ranged troops',stable:'Cavalry',workshop:'Siege',blacksmith:'Military research',house:'Housing · +8',tower:'Defense',castle:'Defense'})[e.type]||''
      }
      if(e.p>=0&&e.p!==pid)queue=ownerName(e)
      write($('#state'),status);write($('#queue'),queue)
      const site=$('#site-jobs')
      if(site&&!orders.querySelector('.site-panel'))siteQueue(site,e)
      if(building(e)&&e.p===pid)facilities.update(producers())
    }
    // Show production at its command rather than opening the global queue.
    const jobs=building(e)&&e.p===pid?producers().flatMap(site=>site.queue):[]
    const counts=orders.firstElementChild?.classList.contains('construction')?mine().reduce((all,b)=>{if(building(b))all[b.type]=(all[b.type]||0)+1;return all},{}):null
    for(const b of orders.querySelectorAll('[data-type]')){
      const t=b.dataset.type
      if(counts&&counts[t]&&b.dataset.built!==String(counts[t]))b.dataset.built=counts[t]
      else if(counts&&!counts[t]&&b.dataset.built)delete b.dataset.built
      if(ui.pendingOrders){
        const pending=ui.pendingOrders.filter(o=>o.kind==='train'&&o.type===t&&ui.selected.includes(o.id)).length
        if(pending)b.dataset.pending=String(pending)
        else if(b.dataset.pending)delete b.dataset.pending
      }
      if(b.dataset.auto){
        const locked=p.age<schoolAge(t)
        b.classList.toggle('short',locked)
        if(b.dataset.current){
          const schools=list.filter(x=>x.type==='school'&&x.progress===1)
          const first=Math.min(...schools.map(x=>x.autoLeft))
          b.style.setProperty('--trained',(1-first/schoolTime(t))*100+'%')
          write(b.querySelector('small'),b.dataset.current==='paused'?'Resume':p.pop+p.reserved>=p.cap?'Pop full':'Pause · '+Math.ceil(first/(10*(1+(p.productionBonus||0)/100)))+'s')
        }
        continue
      }
      const queued=jobs.filter(j=>j.type===t)
      if(queued.length){
        if(b.dataset.queued!==String(queued.length))b.dataset.queued=queued.length
        const done=Math.max(...queued.map(job=>1-job.left/job.total))
        b.style.setProperty('--trained',100*done+'%')
      }else if(b.dataset.queued)delete b.dataset.queued
      const more=Object.entries(cost(p,t)).some(([k,v])=>p[k]<v)
      const limited=t==='school'&&schoolLimit()
      if(t==='school'&&limited!==b.classList.contains('limited')){
        b.classList.toggle('limited',limited)
        b.querySelector('small').innerHTML=limited?'Limit '+(p.age+1):Object.entries(cost(p,t)).filter(([,v])=>v>0).map(([k,v])=>res(k)+v).join('')
      }
      b.classList.toggle('short',more||limited||t==='behemoth'&&hasBehemoth(g,pid)||unlock[t]>p.age||t==='monument'&&!!monumentError(g,p))
    }
    for(const b of orders.querySelectorAll('[data-study]')){
      b.classList.toggle('short',shortages(cost(p,b.dataset.study),p).length>0)
    }
    const workers=mine().filter(u=>u.type==='worker')
    hud.update(workers.length)
    const rates=rateFor(g.tick,counters(p))
    for(const r of ['food','gold']){
      const total=$('#res-'+r),count=workers.filter(w=>w.order?.kind==='gather'&&w.order.resource===r).length
      write(total,Math.floor(p[r]))
      write($('#gather-'+r),count)
      write($('#rate-'+r),rates?'+'+rates[r]+'/min':'')
      describeCount(total.parentElement,resource(r)+' '+Math.floor(p[r])+', '+count+' gathering'+(rates?', '+rates[r]+' per minute':''))
    }
    updateVictory()
    write($('#relic-total b'),p.relics)
    if(p.relics>lastRelics){
      notice('Bud Light secured · +'+p.relics+' '+money.ticker+' per second',3500)
      lastEvent=home;lastRelics=p.relics;sfx('ready')
    }
    if(p.relics<lastRelics)lastRelics=p.relics
    const population=$('#res-pop')
    write(population,p.pop+'/'+p.cap)
    const committed=p.pop+p.reserved
    const pending=p.reserved?' · '+p.reserved+' in training':''
    const room=committed>=p.cap?(p.cap>=200?'Population limit reached':'Build a house for 8 more slots'):(p.cap-committed)+' slots free'
    population.parentElement.dataset.tip='Population '+p.pop+'/'+p.cap+pending+' · '+room+'. Click to select your Town Center.'
    population.classList.toggle('at-cap',committed>=p.cap)
    describeCount(population.parentElement,'Population '+p.pop+' of '+p.cap+pending+' · '+room)
    describeCount($('#relic-total'),p.relics+' Bud Light relics')
    write($('#age'),ageName(p.age)+(teams&&g.format!=='coop'?' · Team '+p.team:''));write($('#time'),formatTime(g.tick))
    const countIdle=idle().length,btnIdle=$('#idle')
    if(btnIdle.dataset.count!==String(countIdle)){
      btnIdle.dataset.count=countIdle
      write($('#idle span'),'Idle ('+countIdle+')')
      describeCount(btnIdle,countIdle+' idle villagers')
      btnIdle.classList.toggle('waiting',countIdle>0)
    }
    const living=g.players.filter(u=>!u.dead)
    write($('#players span'),teams?'Team '+p.team+' · '+living.filter(u=>u.team===p.team).length+'/'+lineup.filter(u=>u.team===p.team).length+' clans':living.length+(living.length===1?' clan':' clans'))
    if($('#names').childElementCount!==g.players.length||alive!==living.length){
      $('#names').innerHTML=lineup.map((u,i)=>{
        const mine=teams&&u.team===p.team
        const separate=teams&&i>0&&lineup[i-1].team!==u.team
        const tag=teams?'<b class="side-tag">T'+u.team+'</b>':''
        const desc=(teams?'Team '+u.team+' · ':'')+clans[u.faction].name
        return '<div class="'+[u.dead?'fallen':'',mine?'allied-seat':'',separate?'team-break':''].join(' ')+'" title="'+esc(u.name+' · '+desc+' — '+scoreGuide)+'" style="--player:'+display.players[u.id].color+'">'+tag+'<span>'+esc(u.name)+(u.id===pid&&session&&u.name.toLowerCase()!=='you'?' (you)':'')+'</span>'+(u.bot?'<small>AI</small>':'')+'<b class="live-age"></b><b class="live-score"></b></div>'
      }).join('')
      if(alive>living.length&&!gameOver())notice('A clan has fallen. '+living.length+' clans remain.')
      alive=living.length
    }
    if(scoresOpen){
      const seats=$('#names').children
      lineup.forEach((u,i)=>{
        write(seats[i].querySelector('.live-age'),ageNumeral[u.age])
        write(seats[i].querySelector('.live-score'),playerScore(u,counters(u)).toLocaleString('en-US'))
      })
    }
    updateBook?.(gameOver()?'':mode)
    const wait=Math.max(p.cooldown,p.book?.lock||0)
    const lowMana=p.book&&p.book.mana<5
    const cooling=wait>0||lowMana
    bar.classList.toggle('cooling',cooling)
    bar.style.setProperty('--rest',100*p.cooldown/power.cd+'%')
    write(bar.querySelector('small'),wait?Math.ceil(wait/10)+'s':lowMana?'Need 5 mana':p.book?'5 mana':'Ready')
    updateActivity(mode)
    siteNews()
    hints?.update({queued,placing:mode==='build'&&!lineBuild(ui.build),walling:mode==='build'&&lineBuild(ui.build),
      aiming:!!mode||catalog,selected:list.length>0,busy:paused||dialog.open||catalog||pad.open()||comms.busy()||gameOver()||
        !!$('#notices').textContent||!!board.querySelector('.taunt-pill:not([hidden])'),
      idleTown:!assisted&&!!keep()&&!keep().queue.length&&p.pop+p.reserved<p.cap&&!shortages(cost(p,'worker'),p).length})
    if(handheld)comms.offer({tally,busy:engaged()||!!hints?.visible,hold:finger.active()||minidrag!=null})
    updateTip()
    coach.update(!!mode||catalog||gameOver())
    updateDeeds(g.tick,!gameOver()&&!mode)
    ears.tick(fog)
    const finished=[]
    for(const id of studies)if(!completed.has(id)){
      completed.add(id)
      finished.push(TYPES[id].name)
    }
    if(finished.length&&!gameOver()){notice('Research complete · '+finished.join(' · '),3400);sfx('ready')}
    if(lastAge!==p.age){
      lastAge=p.age
      const chosen=PATHS[p.faction]?.[p.age]?.[p.paths?.[p.age]]
      notice(ageName(p.age)+' · '+(chosen?chosen.name+' · '+chosen.desc:p.age===3?tips.age3:ageDetail),4400)
      if(p.faction==='salmon'&&p.age===2)clanSound('glasses')
      else if(p.faction==='burd'&&p.age===2)clanSound('pumpjack')
      else ears.age()
    }
    if(queueLast&&p.reserved<queueLast&&!gameOver()){lastEvent=mine().filter(unit).at(-1)||home;sfx('ready')}
    queueLast=p.reserved
  }
  // Word from the building sites, for example when an order falls through.
  const heard=new WeakSet()
  function siteNews(){
    for(const fx of g.fx){
      if(fx.type!=='notice'||fx.p!==pid||heard.has(fx))continue
      heard.add(fx)
      const name=landmarkInfo(p.faction,fx.eType)?.name||TYPES[fx.eType].name
      const off=' '+name+' called off and refunded.'
      notice({taken:'Something else stands there.'+off,enemy:'Enemies held the spot.'+off,crowded:'No room there.'+off,
        far:'Your villagers cannot get to the '+name+'. Tap it to cancel.',
        gap:fx.count+(fx.count===1?' section':' sections')+' left out. Something is in the way out there.'}[fx.reason],4000)
      sfx('cancel')
    }
  }
  function resume(){
    hideModal();syncClock();updateHints();stamp='';paused=false;keys.clear();last=performance.now()
  }
  function interrupt(){
    comms.close()
    tools?.cancel()
    paused=!session;edge.reset();keys.clear();clearDrag();tip.hidden=hover.hidden=true
  }
  function placeLandmark(type){
    if(!isLandmark(type))return
    const error=landmarkError(g,p,type)
    if(error)return notice(error)
    let crew=ownUnits().filter(u=>u.type==='worker')
    if(!crew.length){
      const score=u=>!u.order?0:u.order.kind==='gather'?1:2
      crew=mine().filter(u=>u.type==='worker'&&u.hp>0).sort((a,b)=>score(a)-score(b)||a.id-b.id).slice(0,3)
    }
    if(!crew.length)return notice('Train a villager or release one from shelter first.')
    select(crew)
    setMode('build',type)
    notice((handheld?'Tap':'Click')+' clear ground to build '+landmarkInfo(p.faction,type).name+'.')
  }
  // Picked through the assistant, a landmark goes up on good ground near home
  // without another tap. Placing it by hand is still there if nothing fits.
  function raiseLandmark(type){
    const error=landmarkError(g,p,type)
    if(error)return notice(error)
    const plan=landmarkPlan(g,p,type)
    if(!plan||!carry({orders:plan.orders,point:plan.site,sound:'build'}))return placeLandmark(type)
    center(plan.site.x,plan.site.y)
    notice(landmarkInfo(p.faction,type).name+' started · '+plan.crew.length+(plan.crew.length===1?' villager':' villagers')+' on the way.')
  }
  function showTree(site,place=placeLandmark){
    if(gameOver())return
    setMode();interrupt()
    openTree({g,pid,building:site,placeLandmark:place,sited:place===raiseLandmark,online:!!session,send:cmd=>issue(cmd,null,'train'),close:resume})
  }
  function fieldDeeds(){
    interrupt()
    showDeeds(p,resume,'Battlefield',!!session&&g.winner===null)
    $('.deed-book').classList.add('in-field')
  }
  function fieldMap(){interrupt();fieldGuide(display,pid,cam,center,resume,!!session&&!gameOver())}
  function help(){interrupt();guide(resume,0,!!session&&!gameOver())}
  function dev(){
    if(session||gameOver())return
    interrupt()
    editBalance({values:g.tuning||{},initialType:at().find(unit)?.type,
      faction:p.faction,onBack:menu,onApply:values=>{
        applyTuning(g,values)
        power=powerFor(p)
        $('#tuned').hidden=!g.tuning
        stamp=''
        resume()
        refresh()
        notice(g.tuning?'Dev Mode applied to all players in this skirmish.':'Standard rules restored.')
      }})
  }
  function menu(){
    if(gameOver()){results();return}
    interrupt()
    showModal('<section class="game-pause"><h2>'+(session?'Game menu':'Game paused')+'</h2><div class="summary">'+maps[g.map]+' · '+(session?'Online · Battle continues':lesson?'Tutorial':practice?'Sandbox':aiLabel())+' · '+formatTime(g.tick)+'</div>'+
    '<div class="pause-options">'+button('continue','Resume game','Play','gold')+button('battle-settings','Settings','Settings')+button('how','How to play','BookOpen')+button('menu-tree','Tech Tree','BookOpenText')+button('roster-guide','Clan roster','Shield')+button('review-deeds','Clan deeds','ShieldCheck')+button('binds','Hotkeys','Settings')+button('macros','Macros','List')+helperButton('coach','coach-menu')+(practice?'':helperButton('help','help-menu'))+
    (!session?button('speed','Speed ×'+scale,'Timer')+button('balance',g.tuning?'Dev Mode · On':'Dev Mode','SlidersHorizontal'):'')+button('concede',lesson?'Leave tutorial':practice?'Exit sandbox':'Surrender','Flag')+'</div></section>',resume)
    menuNavigation(dialog.querySelector('.game-pause'),'.pause-options button')
    $('#continue').focus({preventScroll:true})
    $('#battle-settings').onclick=()=>{
      const profile=classicKeys
      openSettings(()=>{
        if(profile!==classicKeys)grid=''
        syncClock();stamp='';updateHints();menu()
      })
    }
    bindHelper('coach','coach-menu')
    if(!practice)bindHelper('help','help-menu')
    $('#continue').onclick=resume
    if(!session)$('#balance').onclick=dev
    $('#binds').onclick=()=>showBindings(menu)
    $('#macros').onclick=()=>editMacros(menu)
    $('#how').onclick=()=>guide(menu,0,!!session)
    $('#menu-tree').onclick=()=>showTree(null)
    $('#roster-guide').onclick=()=>roster(p.faction,menu,!!session,p.color,p)
    $('#review-deeds').onclick=()=>showDeeds(p,menu,'Menu',!!session)
    if($('#speed'))$('#speed').onclick=ev=>{scale=scale===1?1.5:scale===1.5?2:1;ev.currentTarget.innerHTML=I('Timer')+'Speed ×'+scale}
    $('#concede').onclick=()=>{
      if(lesson)return leave()
      if(practice){
        showModal('<h2>Exit sandbox?</h2><p class="summary">Your practice field will be discarded. A sandbox never creates a match report.</p><div class="row">'+button('back','Cancel','X')+button('confirm','Exit sandbox','LogOut','gold')+'</div>',menu)
        $('#back').onclick=menu
        $('#confirm').onclick=leave
        return
      }
      showModal('<h2>'+(session?'Surrender this match?':'End this skirmish?')+'</h2><p class="summary">'+(session?'Your army will fall and the remaining clans will keep playing.':'Your current battle will end.')+'</p><div class="row">'+button('back','Cancel','X')+button('confirm','Leave battle','LogOut','gold')+'</div>',menu)
      $('#back').onclick=menu
      $('#confirm').textContent='Surrender and see results'
      $('#confirm').onclick=()=>{
        if(session)session.send({kind:'surrender'})
        else command(g,pid,{kind:'surrender'})
        resume()
      }
    }
  }
  // The match behind the question is thrown away, so ask first.
  function askReplay(){
    interrupt()
    showModal('<h2>Play the tutorial?</h2><p class="summary">It takes about two minutes. This match will end.</p><div class="row">'+
      button('back','Cancel','X')+button('confirm','Start tutorial','Play','gold')+'</div>',resume)
    $('#back').onclick=resume
    $('#confirm').onclick=replay
  }
  async function leave(){
    try{if(session)await session.leave();exit()}catch(e){notice(e.message)}
  }
  function results(){
    capture?.stop()
    interrupt()
    const winner=won(p),end=g.winner!==null,stillIn=!end&&teamAlive()
    const title=winner?'Victory':g.winner===-1?'Draw':stillIn?'Clan defeated':'Defeat'
    let subtitle='Your clan has fallen. The battle continues.'
    if(stillIn)subtitle='Your allies are still fighting. Spectate to follow '+(g.format==='coop'?'them.':'Team '+p.team+'.')
    else if(g.winner===-1)subtitle='All clans fell.'
    else if(end&&teams)subtitle=(g.format==='coop'?won?'Your team':'The computers':'Team '+g.players[g.winner].team)+' defeated all rival clans.'
    else if(end)subtitle=winner?'Your clan is the last one standing.':'Last clan standing · '+esc(g.players[g.winner].name)
    subtitle=victoryText(g,p)||subtitle
    const watch=!end||session
    showReport({g,p,lineup,won,teams,title,subtitle,watch,session,button,resume,retry,leave,results,formatTime})
  }
  function frame(now){
    if(stopped)return
    const dt=clamp(now-last,0,250)
    last=now
    if(session)ui.alpha=session.advance()
    else if(!paused&&!tools?.frozen()&&g.winner===null){
      elapsed+=dt*scale
      while(elapsed>=100&&g.winner===null){tick(g);elapsed-=100}
      ui.alpha=elapsed/100
    }
    if(gameOver()&&(!over||g.winner!==null&&over==='watch')){
      over=g.winner!==null?'end':'watch'
      // A fallen clan can go on watching, so the battle stays audible.
      if(over==='end')soundtrack.stop()
      if(!won(p)&&g.winner===null&&teamAlive())sfx('alert')
      else ears.over(won(p))
      select([]);results()
    }
    const stepped=updated!==g.tick
    if(stepped){
      updated=g.tick
      if(session ? session.canAutoTrain() : !paused&&!tools?.frozen())villagers.tick()
      refresh()
    }
    if(!stepped||g.tick-thought>3)think()
    if(!dialog.open&&following){
      const units=ownUnits()
      // Track the poses visible this frame instead of jumping a full tick at a time.
      if(units.length){focus(units.map(world.interpolate(display,ui.alpha)));following=true}else following=false
    }
    edge.update(dt)
    if(!dialog.open&&keys.size){
      const d=Math.min(dt,48)*.68*preferences.panSpeed/100
      pan(((keys.has('d')||keys.has('arrowright'))-(keys.has('a')||keys.has('arrowleft')))*d,((keys.has('s')||keys.has('arrowdown'))-(keys.has('w')||keys.has('arrowup')))*d)
    }
    ui.mouse=pointer?world.point(pointer.x,pointer.y):null
    const target=pointer&&!drag?world.hit(pointer.x,pointer.y):null
    if(mode==='build'){
      if(pointer)ui.mouse=buildPoint(ui.mouse,target)
      // Keep the start of a wall in view while no pointer is on the field.
      else if(ui.wallAnchor)ui.mouse={...ui.wallAnchor,rest:true}
      if(ui.wallAnchor)ui.wallStart=ui.wallAnchor
      ui.wallFrom=ui.wallStart&&world.screen(ui.wallStart.x,ui.wallStart.y)
      if(lineBuild(ui.build))write(hint,instruction())
    }
    if(!mode)map.style.cursor=target?'pointer':'default'
    ui.hover=target?.id??null
    if(ui.pendingOrders){
      while(ui.pendingOrders[0]?.until<now)ui.pendingOrders.shift()
      bar.classList.toggle('awaiting',ui.pendingOrders.some(o=>o.kind==='power'||o.kind==='spell'))
    }
    if(!paused||!updated||gameOver()&&!dialog.open)world.draw(display,pid,ui)
    coach.draw()
    comms.draw(now)
    tutor?.frame(now)
    if(!paused)hoverInfo()
    anim=requestAnimationFrame(frame)
  }
  ui.selected=keep()&&!lesson?[keep().id]:[]
  const tutor=lesson?.({board,map,world,pan,zoom,interrupt,resume,signal:controls.signal,state:()=>({mode,catalog,build:ui.build,
    anchored:!!ui.wallAnchor,selected:ui.selected,touching:!!finger?.active()||minidrag!=null,busy:paused||dialog.open||!!pad?.open()})})
  refresh()
  soundtrack.hide(document.hidden)
  soundtrack.start()
  tools?.panel()
  anim=requestAnimationFrame(frame)
  return ()=>{stopped=true;comms.dispose();soundtrack.stop();cancelAnimationFrame(anim);controls.abort();notice('');hideModal()}
}
