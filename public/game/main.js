import {$,app,esc,clans,portrait,factions,badge,sfx,guide,dialog,hideModal,showModal,notice,read,save,fullControl,soundControl,iconButton,I,maps,levels} from './common.js'
import {PALETTE,defaultColor,colorName,resolveColors} from './colors.js'
import {createGame,powerFor,applyTuning} from './sim.js'
import {activeRules,editBalance} from './lab.js'
import {roster,cameo} from './roster.js'
import {unitName} from './lineups.js'
import {pickMap,mapControl} from './atlas.js'
import {connect,resumeCode} from './online.js'
import {currency,currencyIcon,food,foodIcon} from './currency.js'

const formats={ffa:'Free-for-all','2v2':'2v2','3v3':'3v3','2v2v2':'2v2v2'}
const sides=type=>type==='2v2v2'?[1,2,3]:[1,2]
const seats=type=>type==='2v2'?4:6
let format='ffa',team=1,objectives=false
let invite=(new URL(location.href).searchParams.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)
let online=!!(invite||resumeCode()||location.hash==='#multiplayer'), current=read('clan','mooks'),map='campus',difficulty='easy',bots=1,onlineBots=0,name=read('name',''),mode=invite?'join':'host',room,session,stopGame,busy=false
if(!factions.includes(current))current='mooks'
const linkedColor='#'+new URLSearchParams(location.hash.slice(1)).get('color')
let manualColor=PALETTE.includes(linkedColor)?linkedColor:undefined
const ready=()=>import('./battle.js')
// Short card lines remain visible even when nobody has opened the roster.
const character={
  mooks:'Bagels, code and Star Trek', burd:'Writes code. Casts lines.',
  mooch:'Bears fan and snack thief',salmon:'Plain chips and midnight piano',
  husky:'Trail photos and spell decks',josh:'Tony runs the job site',
  davis:'ROTC at dawn. Golf by noon.'
}
function header(lobby=false){
  return '<header class="nav"><div class="wordmark" role="img" aria-label="Age of Mook"><img src="/favicon.svg" width="47" height="50" alt=""/>Age <em>of</em> <span>Mook</span></div>'+
  (lobby?'<div class="waiting-title">'+I('UsersRound')+' Multiplayer</div>':'<nav><button id="solo" aria-pressed="'+!online+'">'+I('Swords')+'Skirmish</button><button id="multi" aria-pressed="'+online+'">'+I('UsersRound')+'Multiplayer</button></nav>')+
  '<div class="settings">'+(lobby?'':'<button id="dev-mode" aria-haspopup="dialog">'+I('SlidersHorizontal')+'Dev Mode<small hidden></small></button>')+'<button id="guide" aria-label="How to play">'+I('BookOpen')+'<span>How to play</span></button><em></em>'+soundControl()+fullControl()+'</div></header>'
}
function makeMain(){
  hideModal()
  if(stopGame)stopGame()
  stopGame=null;room=null;session=null;busy=false
  $('#connection').textContent=''
  app.innerHTML='<div class="hall">'+header()+'<section class="setup"><h1><i></i>Choose your clan<i></i></h1><div class="deck">'+factions.map(f=>{
    let c=clans[f]
    return '<button class="clan" data-clan="'+f+'" style="'+portrait(f)+'" aria-pressed="'+(current===f)+'"><span class="portrait"></span><span class="corners"></span><i class="clan-dye" title="Default color · '+colorName(c.accent)+'"></i><span class="chosen">'+I('Check')+'</span><span class="clan-title">'+c.name+'</span><span class="role"><i></i>'+c.role+'<i></i></span><span class="clan-flavor">'+character[f]+'</span></button>'
  }).join('')+'</div><div id="skills"></div><div id="army-picker"></div><div id="setup-controls"></div></section></div>'
  $('#guide').onclick=()=>guide()
  $('#dev-mode').onclick=()=>{
    if(online||busy)return
    const back=()=>{hideModal();$('#dev-mode').focus({preventScroll:true})}
    editBalance({faction:current,onBack:back,onApply:values=>{
      back();skills();settings()
      notice(Object.keys(values).length?'Dev Mode active for all players in your skirmish.':'Standard skirmish rules restored.')
    }})
  }
  $('#solo').onclick=()=>changeTab(false)
  $('#multi').onclick=()=>changeTab(true)
  app.querySelectorAll('[data-clan]').forEach(b=>b.onclick=()=>{
    if(busy)return
    if(current!==b.dataset.clan)manualColor=undefined
    sfx('select');current=b.dataset.clan;save('clan',current)
    app.querySelectorAll('[data-clan]').forEach(c=>c.setAttribute('aria-pressed',String(c===b)))
    skills();centerClan('smooth')
    if($('#nickname'))$('#nickname').placeholder=clans[current].name
  })
  skills();settings()
  requestAnimationFrame(()=>centerClan('instant'))
}
function centerClan(behavior){
  const b=$('.clan[aria-pressed="true"]'),d=$('.deck')
  if(b&&d&&d.scrollWidth>d.clientWidth)d.scrollTo({left:b.offsetLeft-(d.clientWidth-b.clientWidth)/2,behavior})
}
function changeTab(v){
  if(busy)return
  online=v;sfx()
  history.replaceState(null,'',location.pathname)
  $('#solo').setAttribute('aria-pressed',String(!v));$('#multi').setAttribute('aria-pressed',String(v))
  skills();settings()
}
function colorPicker(faction,color,pinned,blocked=[]){
  const swatches=PALETTE.map(value=>{
    const used=blocked.includes(value),label=colorName(value)+(used?' · Taken':'')
    return '<button type="button" class="army-swatch" data-color="'+value+'" aria-label="'+label+'" title="'+label+'" style="--dye:'+value+'" aria-pressed="'+(value===color)+'"'+(used?' disabled':'')+'>'+I('Check')+'</button>'
  }).join('')
  const tip='Use '+colorName(defaultColor(faction))+' for '+clans[faction].name+' or the next free color.'
  return '<div class="army-dyes" role="group" aria-label="Army color"><div class="dye-label"><small>Army color</small><strong aria-live="polite">'+colorName(color)+'</strong></div>'+
    '<div class="dye-samples">'+swatches+'</div><button type="button" class="army-auto" data-color="auto" title="'+tip+'" aria-label="Automatic color. '+tip+'" aria-pressed="'+!pinned+'">Auto</button></div>'
}
function paintPicker(){
  const color=manualColor||defaultColor(current)
  // Show the selected army's actual dye without changing any other clan's
  // default. Clicking a different clan always starts that clan on Auto.
  app.querySelectorAll('[data-clan]').forEach(button=>{
    const f=button.dataset.clan, active=f===current && !!manualColor
    const swatch=button.querySelector('.clan-dye')
    const dye=active?color:defaultColor(f)
    swatch.style.setProperty('--dye',dye)
    swatch.title=(active?'Army color':'Default color')+' · '+colorName(dye)
  })
  $('#army-picker').innerHTML=colorPicker(current,color,!!manualColor)
  app.querySelectorAll('[data-color]').forEach(button=>button.onclick=()=>{
    if(busy)return
    const value=button.dataset.color
    manualColor=value==='auto'?undefined:value
    sfx('select');skills()
    $('[data-color="'+value+'"]').focus({preventScroll:true})
  })
}
function skills(){
  const p=powerFor({faction:current,tuning:online?null:activeRules}),c=clans[current]
  const block=(i,title,text,meta,detail='')=>'<div class="skill"><span class="medal">'+I(i)+'</span><div><h3>'+title+' <span>'+meta+'</span></h3><p>'+text+'</p>'+detail+'</div></div>'
  const squad='<button id="view-units" aria-haspopup="dialog" aria-label="View '+c.name+' roster"><canvas width="168" height="148"></canvas><span>'+unitName(current,c.featured)+'<small>View roster '+I('ChevronRight')+'</small></span></button>'
  const coin=currency(current)
  const resources='<div class="clan-resources"><b title="Food">'+foodIcon(current)+esc(food(current).name)+'</b><b title="'+esc(coin.name)+'" aria-label="'+esc(coin.name)+'">'+currencyIcon(current)+esc(coin.ticker)+'</b></div>'
  $('#skills').innerHTML=block(c.sigil,c.trait,p.passive,'Passive',resources)+'<em></em>'+block(c.icon,p.name,p.desc,p.cd/10+'s cooldown')+squad
  const color=manualColor||defaultColor(current)
  cameo($('#view-units canvas'),c.featured,current,1,color)
  $('#view-units').onclick=()=>roster(current,hideModal,false,color)
  paintPicker()
}
const select=(key,label,icon,values,value)=>'<label class="field">'+I(icon)+'<span>'+label+'</span><select id="'+key+'" aria-label="'+label+'">'+Object.entries(values).map(([k,v])=>'<option value="'+k+'" '+(k==value?'selected':'')+'>'+v+'</option>').join('')+'</select>'+I('ChevronDown')+'</label>'
const botOptions=()=>Object.fromEntries([0,1,2,3,4,5].filter(n=>n||online).map(n=>[n,n===0?'No bots':n+' bot'+(n>1?'s':'')]))
const action=(id,label,icon,css='gold')=>'<button id="'+id+'" class="action '+css+'">'+I(icon)+label+'</button>'
function settings(){
  const editor=$('#dev-mode'),count=Object.keys(activeRules).length
  editor.hidden=online
  editor.classList.toggle('active',!!count)
  editor.querySelector('small').hidden=!count
  editor.querySelector('small').textContent=String(count)
  editor.title=count?'Skirmish balance editor · '+count+' modified settings':'Adjust skirmish balance'
  const controls=$('#setup-controls')
  const teamGame=format!=='ffa'
  const slots=teamGame
    ? select('team','Your team','UsersRound',Object.fromEntries(sides(format).map(t=>[t,'Team '+t])),team)
    : select('bots',online?'Fill seats':'Opponents','UsersRound',botOptions(),online?onlineBots:bots)
  const options=mapControl(map)+select('format','Match type','Swords',formats,format)+slots+select('difficulty','Difficulty','Shield',levels,difficulty)
  const victory='<div class="win-options"><label title="Conquest always wins. Enable two extra paths to victory."><input type="checkbox" id="objectives" '+(objectives?'checked':'')+'>'+I('Trophy')+'Open victory</label><span id="win-description">Also win by holding three relics or defending a Monument for two minutes.</span></div>'
  const hint=victory+(teamGame?'<p class="match-note">'+(online?'Choose sides in the room. Bots fill empty seats when you start.':'Bots fill the other seats. Teammates share vision and can trade.')+'</p>':'')
  const nick='<label class="field">'+I('UserRound')+'<span>Player name</span><input autocomplete="off" id="nickname" maxlength="18" placeholder="'+clans[current].name+'" value="'+esc(name)+'"></label>'
  const resume=resumeCode()
  if(!online)controls.innerHTML='<div class="config match-setup">'+options+action('start','Start battle','Swords')+'</div>'+hint
  else controls.innerHTML='<div class="online-choice"><div class="tabs"><button id="host" aria-selected="'+(mode==='host')+'">Host a game</button><button id="join" aria-selected="'+(mode==='join')+'">Join a game</button></div>'+(resume?'<button id="resume">'+I('RotateCcw')+'Rejoin '+esc(resume)+'</button>':'')+'</div>'+
  (mode==='host'?'<div class="config hosting match-setup">'+nick+options+action('create','Create room','Plus')+'</div>'+hint:'<div class="config joining">'+nick+'<label class="field">'+I('UsersRound')+'<span>Room code</span><input id="code" autocomplete="off" autocapitalize="characters" maxlength="6" value="'+esc(invite)+'" placeholder="6 characters"/></label>'+action('enter','Join room','UsersRound')+'</div>')
  if($('#map')){
    $('#objectives').onchange=e=>{objectives=e.target.checked;sfx()}
    $('#map').onclick=()=>pickMap(map,id=>{map=id;settings();$('#map').focus({preventScroll:true})})
    $('#format').onchange=e=>{
      format=e.target.value
      if(!sides(format).includes(team))team=1
      sfx();settings();$('#format').focus({preventScroll:true})
    }
    if(teamGame)$('#team').onchange=e=>{team=+e.target.value;sfx()}
    else $('#bots').onchange=e=>{if(online)onlineBots=+e.target.value;else bots=+e.target.value;sfx();updateDifficulty()}
    $('#difficulty').onchange=e=>{difficulty=e.target.value;sfx()}
    updateDifficulty()
  }
  if(!online){$('#start').onclick=skirmish;return}
  $('#nickname').oninput=e=>{name=e.target.value;save('name',name)}
  $('#nickname').onkeydown=e=>{if(e.key==='Enter')$('#create')?$('#create').click():$('#code').focus()}
  $('#host').onclick=()=>{mode='host';sfx();settings()}
  $('#join').onclick=()=>{mode='join';sfx();settings();$('#code').focus()}
  if($('#resume'))$('#resume').onclick=()=>enter(resume)
  if($('#create'))$('#create').onclick=()=>enter()
  else{
    $('#code').oninput=e=>{e.target.value=invite=e.target.value.toUpperCase().replace(/[^A-Z0-9]/g,'')}
    $('#code').onkeydown=e=>{if(e.key==='Enter')$('#enter').click()}
    $('#enter').onclick=()=>{if(invite.length!==6){notice('Enter a six-character room code.');$('#code').focus();return}enter(invite)}
  }
}
function updateDifficulty(){
  const disable=online&&format==='ffa'&&!onlineBots
  $('#difficulty').disabled=disable
  $('#difficulty').parentElement.classList.toggle('dim',disable)
}
function disable(v){
  busy=v
  const controls=$('#setup-controls')
  if($('#army-picker'))$('#army-picker').inert=v
  if(controls){controls.inert=v;controls.style.opacity=v?'.55':''}
}
async function skirmish(){
  if(busy)return
  disable(true)
  const others=factions.filter(f=>f!==current)
  for(let i=others.length-1;i>0;i--){
    const j=Math.floor(Math.random()*(i+1));[others[i],others[j]]=[others[j],others[i]]
  }
  const count=format==='ffa'?bots:seats(format)-1
  const players=[{name:'You',bot:false,faction:current,color:manualColor},...others.slice(0,count).map(f=>({name:clans[f].name,bot:true,faction:f}))]
  if(format!=='ffa'){
    const teams=sides(format)
    players.forEach((p,i)=>p.team=teams[(i+team-1)%teams.length])
  }
  const config={map,difficulty,players,format,objectives,seed:Math.floor(Math.random()*2147483646)+1}
  const g=createGame(config)
  applyTuning(g,activeRules)
  await launch(g,0)
}
async function enter(code){
  if(busy)return
  disable(true);sfx()
  try{
    session=await connect({name:name.trim()||clans[current].name,autoName:!name.trim(),faction:current,color:manualColor,code,map,difficulty,bots:onlineBots,format,objectives,team:!code&&format!=='ffa'?team:undefined,
      onLobby:showRoom,onStart:launch,onError:(message,fatal)=>{if(fatal)makeMain();notice(message)},
      onStatus:msg=>$('#connection').textContent=msg})
    invite=''
    history.replaceState(null,'',location.pathname)
  }catch(e){disable(false);settings();notice(e.message)}
}
async function leaveLobby(){
  try{await session.leave();makeMain();sfx('cancel')}catch(e){notice(e.message)}
}
// The relay keeps the original player IDs in join order. Show the lobby
// grouped by side, using stable references when moving or swapping players.
function sidePicker(data,p,i){
  const title='Team '+p.team
  if(p.bot||(!data.host&&i!==data.pid))return '<strong class="seat-side">'+title+'</strong>'
  let options='<option value="'+p.team+'">'+title+'</option>'
  for(const side of sides(data.format)){
    if(side===p.team)continue
    const members=data.players.filter(x=>x.team===side)
    const available=members.some(x=>x.bot)
    options+='<option value="'+side+'"'+(available?'':' disabled')+'>Team '+side+(available?'':' · Full')+'</option>'
    if(data.host)for(const other of members){
      if(!other.bot)options+='<option value="'+side+'" data-swap="'+other.ref+'">Swap with '+esc(other.name)+' · Team '+side+'</option>'
    }
  }
  return '<label class="seat-side"><select aria-label="Team for '+esc(p.name)+'" data-member="'+p.ref+'">'+options+'</select>'+I('ChevronDown')+'</label>'
}
function roomPicker(data){
  const me=data.players[data.pid]
  const taken=data.players.filter((p,i)=>p.manualColor&&i!==data.pid).map(p=>p.color)
  const menu=factions.map(f=>'<option value="'+f+'"'+(f===me.faction?' selected':'')+'>'+clans[f].name+'</option>').join('')
  return '<div class="army-options"><label class="room-clan"><small>Your clan</small><select id="room-clan">'+menu+'</select>'+I('ChevronDown')+'</label>'+
    colorPicker(me.faction,me.color,me.manualColor,taken)+'</div>'
}
async function changeArmy(action,selector){
  const lobby=$('.lobby')
  lobby.inert=true
  try{
    await action()
    sfx('select')
  }catch(e){
    if($('#room-clan'))$('#room-clan').value=room.players[room.pid].faction
    notice(e.message)
  }finally{
    lobby.inert=false
    $(selector)?.focus({preventScroll:true})
  }
}
function showRoom(data){
  busy=false;room=data
  const colors=resolveColors(room.players)
  const me=room.players[room.pid]
  current=me.faction;save('clan',current)
  manualColor=me.manualColor?colors[room.pid]:undefined
  const n=room.players.length,type=data.format||'ffa',teamGame=type!=='ffa'
  const roster=Array.from({length:seats(type)},(_,i)=>({p:room.players[i],i}))
  if(teamGame)roster.sort((a,b)=>a.p.team-b.p.team)
  const rows=roster.map(({p,i})=>{
    if(!p)return '<div class="seat empty">'+I('UserRound')+'Open seat</div>'
    const kick=room.host&&i>0&&!p.bot?'<button class="icon-button" aria-label="Remove '+esc(p.name)+'" data-kick="'+i+'">'+I('X')+'</button>':''
    const role=p.bot?'Bot':i===0?'Host':'Player'
    const side=teamGame?sidePicker(data,p,i):'<span>'+role+'</span>'
    const title=esc(p.name)+(i===room.pid?' (you)':'')
    const dye='<p class="seat-color"><i style="--dye:'+colors[i]+'"></i>'+colorName(colors[i])+'</p>'
    return '<div class="seat"'+(teamGame?' data-side="'+p.team+'"':'')+'>'+badge(p.faction)+'<div><strong>'+title+'</strong><p>'+clans[p.faction].name+(teamGame&&i===0?' · Host':'')+'</p>'+dye+'</div>'+side+kick+'</div>'
  }).join('')
  const humanCount=n-room.bots
  const seatInfo=teamGame?humanCount+' player'+(humanCount===1?'':'s'):n+' of 6 seats'
  const botInfo=room.bots?room.bots+' '+levels[room.difficulty]+' bot'+(room.bots===1?'':'s'):''
  const summary=[maps[room.map],formats[type],room.objectives?"Open victory":"Conquest",seatInfo,botInfo].filter(Boolean).join(' &nbsp;·&nbsp; ')
  const tip=teamGame?'<p class="team-tip">'+(room.host?'Use the team menus to move or swap players.':'Use your team menu to switch sides. The host can swap players.')+(room.bots?' Friends replace bots as they join.':'')+'</p>':''
  app.innerHTML='<div class="hall">'+header(true)+'<section class="lobby"><h1><i></i>Battle room<i></i></h1><div class="invite"><div><small>Room code</small><b>'+esc(data.code)+'</b></div>'+action('copy','Copy invite link','Link','outline')+'</div>'+(me.color?roomPicker(data):'')+'<div class="seats'+(teamGame?' team-seats '+(type==='3v3'?'triples':'pairs'):'')+'">'+rows+'</div><div class="lobby-summary"><p>'+summary+'</p>'+tip+'</div><div class="row">'+action('leave',room.host?'Close room':'Leave room','LogOut','outline')+(room.host?action('begin','Start battle','Swords'):'<span>Waiting for the host…</span>')+'</div><div class="link-area"></div></section></div>'
  const clanMenu=$('#room-clan')
  if(clanMenu)clanMenu.onchange=()=>changeArmy(()=>session.changeClan(clanMenu.value),'#room-clan')
  app.querySelectorAll('[data-color]').forEach(button=>button.onclick=()=>{
    const value=button.dataset.color
    changeArmy(()=>session.changeColor(value),'[data-color="'+value+'"]')
  })
  app.querySelectorAll('[data-member]').forEach(menu=>menu.onchange=async()=>{
    const option=menu.selectedOptions[0],lobby=$('.lobby')
    lobby.inert=true
    try{
      await session.changeTeam(menu.dataset.member,+option.value,option.dataset.swap)
      sfx('select')
    }catch(e){menu.selectedIndex=0;notice(e.message)}
    finally{lobby.inert=false}
  })
  $('#guide').onclick=()=>guide(hideModal,3)
  $('#leave').onclick=leaveLobby
  $('#copy').onclick=async()=>{
    let url=new URL(location.href);url.search='';url.hash='';url.searchParams.set('room',room.code)
    const area=$('.link-area')
    area.innerHTML='<input aria-label="Invite link" readonly value="'+esc(url.href)+'">'
    const inviteInput=area.querySelector('input')
    inviteInput.onclick=()=>inviteInput.select()
    try{await navigator.clipboard.writeText(url.href);notice('Invite link copied.')}catch{
      inviteInput.select()
      notice('Select and copy the invite link below.')
    }
  }
  if(room.host){
    $('#begin').disabled=n<2
    $('#begin').onclick=async e=>{e.currentTarget.disabled=true;try{await session.start()}catch(err){if($('#begin'))$('#begin').disabled=false;notice(err.message)}}
    app.querySelectorAll('[data-kick]').forEach(b=>b.onclick=async()=>{try{await session.kick(+b.dataset.kick)}catch(e){notice(e.message)}})
  }
}
async function launch(g,pid){
  try{
    hideModal();notice('');sfx('start')
    const {battle}=await ready()
    stopGame=battle(g,pid,session,()=>{makeMain()},()=>{makeMain();skirmish()})
    busy=false
  }catch(e){
    console.error(e)
    disable(false);notice('Unable to load the battlefield. Refresh to try again.',7500)
  }
}
makeMain()
