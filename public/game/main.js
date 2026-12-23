import {$,app,esc,clans,portrait,factions,badge,sfx,guide,dialog,hideModal,showModal,notice,read,save,desktop,fullControl,soundControl,iconButton,I,maps,levels,matchTypes} from './common.js'
import {PALETTE,defaultColor,colorName,resolveColors} from './colors.js'
import {createGame,powerFor,applyTuning} from './sim.js'
import {activeRules,editBalance} from './lab.js'
import {roster,cameo} from './roster.js'
import {unitName} from './lineups.js'
import {pickMap,mapControl,previewMap} from './atlas.js'
import {appOnline,connect,inviteText,resumeCode} from './online.js'
import {shareNetwork} from './network-report.js'
import {communications} from './communications.js'
import {createSandbox} from './sandbox.js'
import {currency,currencyIcon,food,foodIcon,loadResources} from './currency.js'
import {wildlifeReady} from './wildlife-sheet.js'
import {projectileReady} from './projectile-sheet.js'
import {musterReady} from './muster.js'
import {loadRealm} from './realms.js'
import {loadQuake} from './quake-art.js'
import {reliefReady} from './relief.js'
import {sides,seats,computerSeats,commonDifficulty,soloPlayers} from './single-player.js'
import {soloOptions,bindComputers} from './single-player-ui.js'
import {helperButton,bindHelper} from './assist-switches.js'
import {startFullscreen} from './fullscreen-keys.js'
import {openSettings} from './settings.js'
import {frontMenu} from './front-menu.js'
import {touchLayout} from './touch-hud.js'
import {newcomer} from './first-visit.js'

// Friends vs computers needs friends, so only online rooms offer it.
const soloTypes=Object.fromEntries(Object.entries(matchTypes).filter(([id])=>id!=='coop'))
const computers=Array.from({length:5},()=>({faction:'',difficulty:'easy'}))
const soloSeats=()=>computerSeats(computers,format,bots,team)
let soloPreset='easy'
let format='ffa',team=1,objectives=true,rivals=2
let lobbyChat
let invite=(new URL(location.href).searchParams.get('room')||'').toUpperCase().replace(/[^A-Z0-9]/g,'').slice(0,6)
let online=!!(globalThis.mookBrowser||appOnline||invite||resumeCode()||location.hash==='#multiplayer'), current=read('clan','mooks'),map='campus',difficulty='easy',bots=1,onlineBots=0,name=read('name',''),mode=invite?'join':'host',room,session,stopGame,busy=false
if(!factions.includes(current))current='mooks'
const linkedColor='#'+new URLSearchParams(location.hash.slice(1)).get('color')
let manualColor=PALETTE.includes(linkedColor)?linkedColor:undefined
// Load before the first battlefield draw. Terrain and resource emblems are
// cached once and reused for the rest of the match.
projectileReady()
const clanArt=faction=>Promise.all([loadRealm(faction),loadResources(faction)])
const ready=async(g,pid)=>{
  // Rivals start in the fog. Their buildings can finish loading after launch.
  for(const {faction} of g.players){
    loadRealm(faction)
    if(faction==='josh')loadQuake()
  }
  const art=Promise.all([musterReady,wildlifeReady,projectileReady(),reliefReady(g),clanArt(g.players[pid].faction)])
  // Every sheet has drawn stand-ins, so a stalled download never blocks a match.
  await Promise.race([art,new Promise(done=>setTimeout(done,8000))])
  return import('./battle.js')
}
// The profile pairs a short introduction with the active clan's powers.
const character={
  mooks:'Bagels, code and Star Trek', burd:'Writes code. Casts lines.',
  mooch:'Bears fan and snack thief',salmon:'Plain chips and midnight piano',
  husky:'Trail photos and spell decks',josh:'Tony runs the job site',
  davis:'ROTC at dawn. Golf by noon.'
}
const desktopAction=desktop&&(
  (location.protocol==='http:'||appOnline)?{command:'home',button:iconButton('desktop-quit','House','Back to main menu (F8)','aria-keyshortcuts="F8"')}:
  location.protocol==='file:'?{command:'quit',button:iconButton('desktop-quit','LogOut','Exit game')}:null
)
// The installed and LAN clients have separate entry points. Keep invitations
// and reconnected seats on the direct path to their original room.
const hasMenu=globalThis.mookBrowser
const touchMenu=touchLayout()
// Fetch the battlefield while the player is still in the menus. Wait for a
// pause so browsing the clans doesn't download every town.
let warming
function warm(){
  if(!hasMenu||stopGame)return
  clearTimeout(warming)
  warming=setTimeout(()=>{
    clanArt(current)
    void import('./battle.js').catch(()=>{})
    // The battle HUD attaches this sheet itself. Having it cached avoids a
    // moment of unstyled controls on a slow connection.
    if(touchMenu)void fetch('/game/touch.css').catch(()=>{})
    if(touchMenu&&newcomer())void import('./first-steps-ui.js').catch(()=>{})
  },600)
}
if(touchMenu){
  const sheet=document.createElement('link')
  sheet.rel='stylesheet'
  sheet.href='/game/mobile-menu.css'
  document.head.append(sheet)
}
let practice=false
function showFront(page='home',focus){
  if(busy)return
  if(touchMenu)window.scrollTo(0,0)
  history.replaceState(null,'',location.pathname)
  frontMenu({page,focus,current,color:manualColor,touch:touchMenu,fresh:touchMenu&&newcomer(),setup:choice=>{
    if(choice==='tutorial')return tutorial()
    online=['team','host','join'].includes(choice)
    practice=choice==='practice'
    if(online)mode=choice==='join'?'join':'host'
    if(choice==='team')format='coop'
    else if(format==='coop')format='ffa'
    makeMain()
    // Tapping Join should leave the clan picker visible until the player
    // actually wants to type. Focusing a text input summons the OS keyboard.
    if(!touchMenu)$(choice==='join'?'#code':practice?'#sandbox':'.clan[aria-pressed=true]').focus({preventScroll:true})
  }})
}
if(hasMenu)document.addEventListener('keydown',e=>{
  if(e.key!=='Escape'||busy||dialog.open||e.defaultPrevented||e.repeat||e.altKey||e.ctrlKey||e.metaKey)return
  if($('.hall .setup')){
    e.preventDefault()
    sfx('cancel')
    showFront(online?'multi':'solo',online?mode==='host'&&format==='coop'?'team':mode:practice?'practice':'skirmish')
  }
})
function header(lobby=false){
  const brand=hasMenu&&!lobby?'<button id="front-home" title="Main menu">'+I('House')+'Home</button>':
    '<div class="wordmark" role="img" aria-label="Age of Mook"><img src="/favicon.svg" width="47" height="50" alt=""/>Age <em>of</em> <span>Mook</span></div>'
  return '<header class="nav">'+brand+
  (lobby?'<div class="waiting-title">'+I('UsersRound')+' Multiplayer</div>':'<nav><button id="solo" aria-pressed="'+!online+'">'+I('Swords')+'Single Player</button><button id="multi" aria-pressed="'+online+'">'+I('UsersRound')+'Multiplayer</button></nav>')+
  '<div class="settings">'+(lobby?'':'<button id="dev-mode" aria-label="Dev Mode" aria-haspopup="dialog">'+I('SlidersHorizontal')+'<span>Dev Mode</span><small hidden></small></button><button id="history" aria-haspopup="dialog" title="Match history" aria-label="Match history">'+I('Clock3')+'<span>History</span></button>')+helperButton('coach','coach-setup')+'<button id="guide" title="How to play" aria-label="How to play">'+I('BookOpen')+'<span>How to play</span></button><em></em>'+soundControl()+fullControl()+
  (hasMenu?iconButton('setup-settings','Settings','Settings','aria-haspopup="dialog"'):'')+
  (desktopAction&&!lobby?desktopAction.button:'')+'</div></header>'
}
function makeMain(home=false){
  if(touchMenu)window.scrollTo(0,0)
  lobbyChat?.dispose()
  lobbyChat=null
  hideModal()
  if(stopGame)stopGame()
  stopGame=null;room=null;session=null;busy=false
  $('#connection').textContent=''
  if(hasMenu&&home)return showFront()
  if(globalThis.mookBrowser&&!invite)history.replaceState(null,'',location.pathname)
  const banners=factions.map(f=>{
    const c=clans[f],active=current===f
    return '<button class="clan" data-clan="'+f+'" style="'+portrait(f)+'" aria-pressed="'+active+'" tabindex="'+(active?0:-1)+'" aria-label="'+c.name+', '+c.role+'" title="'+c.name+' · '+c.role+'">'+
      '<span class="portrait"></span><i class="clan-dye"></i><span class="chosen">'+I('Check')+'</span>'+
      '<span class="clan-title">'+c.name.replace(/^Mook /,'')+'</span></button>'
  }).join('')
  const heading=touchMenu?iconButton('prev-clan','ChevronLeft','Previous clan')+'Choose your clan'+iconButton('next-clan','ChevronRight','Next clan'):
    '<i></i>Choose your clan<i></i>'
  app.innerHTML='<div class="hall">'+header()+'<section class="setup">'+
    '<div class="clan-council"><h1 id="clan-heading">'+heading+'</h1>'+
    '<div class="deck" role="group" aria-labelledby="clan-heading">'+banners+'</div>'+
    '<div id="skills"></div><div id="army-picker"></div></div>'+
    '<aside id="setup-controls" aria-label="Match settings"></aside></section></div>'
  bindHelper('coach','coach-setup')
  if(hasMenu){
    $('#front-home').onclick=()=>showFront('home',online?'multi':'solo')
    $('#setup-settings').onclick=()=>openSettings()
  }
  if(desktopAction)$('#desktop-quit').onclick=()=>window.chrome.webview.postMessage(desktopAction.command)
  $('#guide').onclick=()=>guide()
  $('#history').onclick=async()=>{const {showHistory}=await import('./results.js');showHistory()}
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
  const choices=Array.from(app.querySelectorAll('[data-clan]'))
  if(touchMenu){
    const step=n=>choices[(factions.indexOf(current)+n+choices.length)%choices.length].click()
    $('#prev-clan').onclick=()=>step(-1)
    $('#next-clan').onclick=()=>step(1)
  }
  $('.deck').onkeydown=e=>{
    if(busy||e.altKey||e.ctrlKey||e.metaKey)return
    const idx=choices.indexOf(e.target),n=choices.length
    const next={ArrowLeft:(idx+n-1)%n,ArrowRight:(idx+1)%n,Home:0,End:n-1}[e.key]
    if(idx<0||!Number.isInteger(next))return
    e.preventDefault()
    choices[next].focus({preventScroll:true})
    choices[next].click()
  }
  choices.forEach(b=>b.onclick=()=>{
    if(busy)return
    if(current!==b.dataset.clan)manualColor=undefined
    sfx('select');current=b.dataset.clan;save('clan',current)
    choices.forEach(c=>{
      c.setAttribute('aria-pressed',String(c===b))
      c.tabIndex=c===b?0:-1
    })
    warm()
    skills();centerClan(matchMedia('(prefers-reduced-motion: reduce)').matches?'instant':'smooth')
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
  if(v!==online)practice=false
  if(!v&&format==='coop')format='ffa'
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
function paintPicker(resources){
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
  $('#army-picker').innerHTML=colorPicker(current,color,!!manualColor)+resources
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
  const block=(i,title,text,meta)=>'<div class="skill"><span class="medal">'+I(i)+'</span><div><h3>'+title+' <span>'+meta+'</span></h3><p>'+text+'</p></div></div>'
  const squad='<button id="view-units" aria-haspopup="dialog" aria-label="View '+c.name+' roster"><canvas width="168" height="148"></canvas><span>'+unitName(current,c.featured)+'<small>View roster '+I('ChevronRight')+'</small></span></button>'
  const coin=currency(current)
  const resources='<div class="clan-resources"><b title="Food">'+foodIcon(current)+esc(food(current).name)+'</b><b title="'+esc(coin.name)+'" aria-label="'+esc(coin.name)+'">'+currencyIcon(current)+esc(coin.ticker)+'</b></div>'
  const profile='<div class="clan-profile"><div><h2>'+c.name+'</h2><p><strong>'+c.role+'</strong> '+character[current]+'</p></div>'+squad+'</div>'
  const abilities=block(c.sigil,c.trait,current==='davis'?'Build 25% faster. Pair landmarks to rank up. Iron Archers gain range.':p.passive,'Passive')+
    block(c.icon,p.name,p.desc,p.cd/10+'s cooldown')
  const expanded=touchMenu&&$('#skills details')?.open
  $('#skills').innerHTML=profile+(touchMenu?
    '<details class="clan-abilities"'+(expanded?' open':'')+'><summary>Clan abilities '+I('ChevronDown')+'</summary>'+abilities+'</details>':abilities)
  const color=manualColor||defaultColor(current)
  cameo($('#view-units canvas'),c.featured,current,1,color)
  $('#view-units').onclick=()=>roster(current,hideModal,false,color)
  paintPicker(resources)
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
  const teamGame=format!=='ffa',coop=format==='coop'
  const slots=coop
    ? select('rivals','Computers','UsersRound',{1:'1',2:'2',3:'3',4:'4',5:'5'},rivals)
    : teamGame
    ? select('team','Your team','UsersRound',Object.fromEntries(sides(format).map(t=>[t,'Team '+t])),team)
    : select('bots',online?'Fill seats':'AI players','UsersRound',botOptions(),online?onlineBots:bots)
  const matchType=select('format','Match type','Swords',online?matchTypes:soloTypes,format)
  const opponents=slots+select('difficulty','Difficulty','Shield',levels,difficulty)
  const options=mapControl(map)+matchType+opponents
  const victoryText=()=>objectives?'Also win by holding all three Sacred Sites or defending a Monument for two minutes.':'Conquest only. Destroy each rival’s Town Centers and completed age landmarks.'
  const victory='<div class="win-options"><label title="Conquest always wins. Enable two extra paths to victory."><input type="checkbox" aria-describedby="win-description" id="objectives" '+(objectives?'checked':'')+'>'+I('Trophy')+'Open victory</label><span id="win-description">'+victoryText()+'</span></div>'
  const teamHint=coop
    ? touchMenu?'Everyone who joins is on your team.':'Everyone who joins is on your team. Bring up to four friends.'
    : format==='4v2'
    ? online?'Bring up to three friends against two bots. Bots fill open spots on your team.':'You and three AI allies face two computer opponents.'
    : online?'Choose sides in the room. Bots fill empty seats when you start.':'Bots fill the other seats. Teammates share vision and can trade.'
  const note=teamGame?'<p class="match-note">'+teamHint+'</p>':'',hint=victory+note
  const nick='<label class="field">'+I('UserRound')+'<span>Player name</span><input autocomplete="off" id="nickname" maxlength="18" placeholder="'+clans[current].name+'" value="'+esc(name)+'"></label>'
  const resume=resumeCode()
  const onlineTabs='<div class="online-choice"><div class="tabs"><button id="host" aria-pressed="'+(mode==='host')+'">Host a game</button><button id="join" aria-pressed="'+(mode==='join')+'">Join a game</button></div>'+
    (resume?'<button id="resume">'+I('RotateCcw')+'Rejoin '+esc(resume)+'</button>':'')+'</div>'
  const joinFields='<label class="field">'+I('UsersRound')+'<span>Room code</span><input id="code" autocomplete="off" autocapitalize="characters" maxlength="6" value="'+esc(invite)+'" placeholder="6 characters"/></label>'+
    '<p class="match-note">'+(touchMenu?'You can change clan and color in the room.':'Enter the six-character code from your host. You can change your clan and color in the room.')+'</p>'
  const joining=online&&mode==='join'
  // Invitations go straight to name and code. A phone shows who plays whom,
  // keeps the map and victory rules one tap away and retains the disclosure
  // when a choice redraws it.
  const touchHost=touchMenu&&online&&!joining
  const fields=touchHost
    ? '<div class="match-fields">'+nick+matchType+opponents+'</div>'+note+
      '<details class="room-rules"'+($('.room-rules')?.open?' open':'')+'>'+
        '<summary><span>Map &amp; rules<small>'+maps[map]+' · '+(objectives?'Open victory':'Conquest')+'</small></span>'+I('ChevronDown')+'</summary>'+
        '<div class="match-fields">'+mapControl(map)+'</div>'+victory+
      '</details>'
    : '<div class="match-fields">'+(online?nick:'')+(joining?joinFields:options)+'</div>'+
      (online?'':soloOptions)+(joining?'':hint)
  const launch=!online?(practice?action('sandbox','Start sandbox','Hammer'):action('start','Start battle','Swords')):joining?action('enter','Join room','UsersRound'):action('create','Create room','Plus')
  controls.innerHTML=(online?onlineTabs:'<h2>'+(practice?'Sandbox':'Skirmish')+'</h2>')+fields+
    (online&&globalThis.mookBrowser?'<label class="net-share"><input id="share-network" type="checkbox" '+(shareNetwork()?'checked':'')+'><span>Share network stats with players and the game owner<small>Reports use seat numbers. No names or chat.</small></span></label>':'')+
    '<div class="match-launch">'+(online?'':'<div id="sandbox-launch"></div>')+launch+'</div>'
  if($('#map')){
    previewMap($('#map canvas'),map)
    $('#objectives').onchange=e=>{
      objectives=e.target.checked
      $('#win-description').textContent=victoryText()
      if(touchHost)$('.room-rules small').textContent=maps[map]+' · '+(objectives?'Open victory':'Conquest')
      sfx()
    }
    $('#map').onclick=()=>pickMap(map,id=>{map=id;settings();$('#map').focus({preventScroll:true})})
    $('#format').onchange=e=>{
      format=e.target.value
      if(!sides(format).includes(team))team=1
      sfx();settings();$('#format').focus({preventScroll:true})
    }
    if(coop)$('#rivals').onchange=e=>{rivals=+e.target.value;sfx()}
    else if(format==='4v2')$('#team').disabled=true
    else if(teamGame)$('#team').onchange=e=>{team=+e.target.value;sfx();updateDifficulty()}
    else $('#bots').onchange=e=>{if(online)onlineBots=+e.target.value;else bots=+e.target.value;sfx();updateDifficulty()}
    $('#difficulty').onchange=e=>{
      if(online)difficulty=e.target.value
      else {
        soloPreset=e.target.value
        for(const computer of computers)computer.difficulty=soloPreset
        updateDifficulty()
      }
      sfx()
    }
    updateDifficulty()
  }
  if(!online){
    $('#sandbox-launch').innerHTML=practice?action('start','Skirmish','Swords','outline'):'<button id="sandbox" class="action outline" title="Practice with these clans. Place either army, freeze time or enable AI.">'+I('Hammer')+'Sandbox</button>'
    $('#start').onclick=()=>skirmish()
    $('#sandbox').onclick=()=>skirmish(true)
    return
  }
  if($('#share-network'))$('#share-network').onchange=e=>shareNetwork(e.target.checked)
  $('#nickname').oninput=e=>{name=e.target.value;save('name',name)}
  $('#nickname').onkeydown=e=>{if(e.key==='Enter')$('#create')?$('#create').click():invite.length===6?$('#enter').click():$('#code').focus()}
  $('#host').onclick=()=>{mode='host';sfx();settings();$('#host').focus({preventScroll:true})}
  $('#join').onclick=()=>{mode='join';sfx();settings();if(!touchMenu)$('#code').focus()}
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
  if(!online)bindComputers(soloSeats(),team,choices=>{
    computers.splice(0,choices.length,...choices)
    updateDifficulty()
  })
}
function disable(v){
  busy=v
  const controls=$('#setup-controls')
  if($('#army-picker'))$('#army-picker').inert=v
  if(controls){controls.inert=v;controls.style.opacity=v?'.55':''}
}
async function skirmish(sandbox=false){
  if(busy)return
  disable(true)
  const rows=soloSeats(),common=commonDifficulty(rows)
  const players=soloPlayers({name:'You',bot:false,faction:current,color:manualColor,team:format==='ffa'?undefined:team},rows)
  const config={landmarks:true,soloPace:true,map,difficulty:common==='mixed'?soloPreset:common,players,format,objectives,seed:Math.floor(Math.random()*2147483646)+1}
  const g=sandbox?createSandbox(config):createGame(config)
  applyTuning(g,activeRules)
  await launch(g,0)
}
// Two hands-on minutes on a field of their own. Nobody pays for the tutorial
// until somebody asks for it. It never runs while a room is waiting.
async function tutorial(){
  if(busy||session)return
  busy=true
  if(!desktop)void startFullscreen()
  sfx();notice('Setting up the field…',12000)
  // One choice at a time while it loads.
  const menu=$('.front-hall')
  if(menu)menu.inert=true
  try{
    const {openLesson}=await import('./first-steps-ui.js')
    const {g,lesson}=await openLesson({faction:current,color:manualColor,play:firstMatch,menu:()=>makeMain(true)})
    // Keep the message up until everything has arrived.
    await ready(g,0)
    await launch(g,0,lesson)
  }catch(e){
    console.error(e)
    busy=false
    notice('Unable to load the tutorial. Check your connection and try again.',7500)
  }
  if(menu)menu.inert=false
}
// The suggestion at the end of the tutorial, whatever the menus were set to.
function firstMatch(){
  online=practice=false;format='ffa';map='campus';bots=1
  soloPreset='easy'
  for(const computer of computers)Object.assign(computer,{faction:'',difficulty:'easy'})
  makeMain();skirmish()
}
async function enter(code){
  if(busy)return
  disable(true);sfx()
  if(appOnline||globalThis.mookBrowser)$('#connection').textContent=code?'Joining '+code+'…':'Creating an online room…'
  try{
    session=await connect({name:name.trim()||clans[current].name,autoName:!name.trim(),faction:current,color:manualColor,code,map,difficulty,bots:format==='coop'?rivals:onlineBots,format,objectives,team:!code&&format!=='ffa'?team:undefined,
      onLobby:showRoom,onStart:launch,onError:(message,fatal)=>{if(fatal)makeMain();notice(message)},
      onStatus:msg=>$('#connection').textContent=msg})
    invite=''
    history.replaceState(null,'',globalThis.mookBrowser&&session?.code?location.pathname+'?room='+session.code:location.pathname)
  }catch(e){disable(false);settings();notice(e.message,5000)}
  finally{if(appOnline||globalThis.mookBrowser)$('#connection').textContent=''}
}
async function leaveLobby(){
  try{await session.leave();invite='';makeMain();sfx('cancel')}catch(e){notice(e.message)}
}
// The relay keeps the original player IDs in join order. Show the lobby
// grouped by side, using stable references when moving or swapping players.
function sidePicker(data,p,i){
  if(data.format==='4v2')return '<strong class="seat-side">'+(p.team===2?'AI rival':p.bot?'AI ally':'Team 1')+'</strong>'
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
// Friends on one side, computers on the other. The host sets the computers
// here, so nobody has to leave and make a new room to change the challenge.
function coopSides(data,roster,seat,friends){
  const bots=data.bots,open=5-friends
  const invite=open?'<div class="seat empty">'+I('UserRound')+'Room for '+open+' more friend'+(open===1?'':'s')+'</div>':''
  const step=(id,icon,label,off)=>'<button id="'+id+'" class="icon-button" aria-label="'+label+'" title="'+label+'"'+(off?' disabled':'')+'>'+I(icon)+'</button>'
  const controls=data.host?
    '<div class="rival-count" role="group" aria-label="Number of computers">'+step('fewer-rivals','Minus','Remove a computer',bots<2)+
      '<b aria-live="polite">'+bots+'</b>'+step('more-rivals','Plus','Add a computer',friends+bots>5)+'</div>'+
      '<label class="rival-level"><select id="rival-level" aria-label="Computer difficulty">'+Object.entries(levels).map(([id,label])=>
        '<option value="'+id+'"'+(id===data.difficulty?' selected':'')+'>'+label+'</option>').join('')+'</select>'+I('ChevronDown')+'</label>':
    '<span>'+bots+' · '+levels[data.difficulty]+'</span>'
  const side=(team,title,info,rows)=>'<section class="coop-side" data-side="'+team+'"><header><h2>'+title+'</h2>'+info+'</header>'+
    '<div class="seats team-seats">'+rows+'</div></section>'
  return '<div class="coop-sides">'+side(1,'Your team','<span>'+friends+' of 5</span>',roster.filter(r=>!r.p.bot).map(seat).join('')+invite)+
    side(2,'Computers',controls,roster.filter(r=>r.p.bot).map(seat).join(''))+'</div>'
}
async function changeArmy(action,selector){
  const lobby=$('.lobby')
  lobby.inert=true
  try{
    await action()
    sfx('select')
  }catch(e){
    if($('#room-clan'))$('#room-clan').value=room.players[room.pid].faction
    if($('#rival-level'))$('#rival-level').value=room.difficulty
    notice(e.message)
  }finally{
    lobby.inert=false
    $(selector)?.focus({preventScroll:true})
  }
}
function showRoom(data){
  // Enter the lobby at its invite controls, without moving the viewport
  // when a new guest joins or someone changes seats.
  if(touchMenu&&!room)window.scrollTo(0,0)
  busy=false;room=data
  const colors=resolveColors(room.players)
  const me=room.players[room.pid]
  current=me.faction;save('clan',current)
  for(const {faction} of room.players)loadRealm(faction)
  warm()
  manualColor=me.manualColor?colors[room.pid]:undefined
  const n=room.players.length,type=data.format||'ffa',teamGame=type!=='ffa',coop=type==='coop'
  const roster=Array.from({length:coop?n:seats(type)},(_,i)=>({p:room.players[i],i}))
  if(teamGame)roster.sort((a,b)=>a.p.team-b.p.team)
  const seat=({p,i})=>{
    if(!p)return '<div class="seat empty">'+I('UserRound')+'Open seat</div>'
    const kick=room.host&&i>0&&!p.bot?'<button class="icon-button" aria-label="Remove '+esc(p.name)+'" data-kick="'+i+'">'+I('X')+'</button>':''
    const role=p.bot?'Bot':i===0?'Host':'Player'
    const side=coop?'':teamGame?sidePicker(data,p,i):'<span>'+role+'</span>'
    const title=esc(p.name)+(i===room.pid?' (you)':'')
    const dye='<p class="seat-color"><i style="--dye:'+colors[i]+'"></i>'+colorName(colors[i])+'</p>'
    return '<div class="seat'+(i===room.pid?' local-seat':'')+'"'+(teamGame?' data-side="'+p.team+'"':'')+'>'+badge(p.faction)+'<div><strong>'+title+'</strong><p>'+clans[p.faction].name+(teamGame&&i===0?' · Host':'')+'</p>'+dye+'</div>'+side+kick+'</div>'
  }
  const humanCount=n-room.bots
  const rows=coop?coopSides(room,roster,seat,humanCount):
    '<div class="seats'+(teamGame?' team-seats '+(type==='3v3'?'triples':'pairs'):'')+'">'+roster.map(seat).join('')+'</div>'
  const seatInfo=type==='4v2'?humanCount+' of 4 players':teamGame?humanCount+' player'+(humanCount===1?'':'s'):n+' of 6 seats'
  const botInfo=room.bots?room.bots+' '+levels[room.difficulty]+' bot'+(room.bots===1?'':'s'):''
  const summary=[maps[room.map],matchTypes[type],room.objectives?"Open victory":"Conquest",...(coop?[]:[seatInfo,botInfo])].filter(Boolean).join(' &nbsp;·&nbsp; ')
  const tip=coop
    ? '<p class="team-tip">Everyone who joins is on your team.'+(n===6&&humanCount<5?' The room is full, so the next friend takes a computer’s seat.':'')+'</p>'
    : type==='4v2'
    ? '<p class="team-tip">Everyone joins Team 1 against two bots. '+(humanCount<4?'Friends replace AI allies as they join.':'All four friends are here.')+'</p>'
    : teamGame?'<p class="team-tip">'+(room.host?'Use the team menus to move or swap players.':'Use your team menu to switch sides. The host can swap players.')+(room.bots?' Friends replace bots as they join.':'')+'</p>':''
  const copyAction=appOnline?action('copy','Copy code','Copy'):action('copy','Copy invite link','Link')
  app.innerHTML='<div class="hall">'+header(true)+'<section class="lobby"><h1><i></i>'+(appOnline?'Online room':'Battle room')+'<i></i></h1><div class="invite"><div><small>Room code</small><b>'+esc(data.code)+'</b></div>'+'<div class="invite-actions">'+copyAction+action('copy-message','Copy message','UsersRound','outline')+'</div>'+'</div><div class="link-area"></div>'+(me.color?roomPicker(data):'')+rows+'<div class="lobby-summary"><p>'+summary+'</p>'+tip+'</div><div class="row">'+action('leave',room.host?'Close room':'Leave room','LogOut','outline')+(room.host?action('begin','Start battle','Swords'):'<span>Waiting for the host…</span>')+'</div></section></div>'
  const clanMenu=$('#room-clan')
  if(!lobbyChat)lobbyChat=communications({session,room:data})
  else lobbyChat.updateRoom(data)
  if(clanMenu)clanMenu.onchange=()=>changeArmy(()=>session.changeClan(clanMenu.value),'#room-clan')
  if(coop&&room.host){
    const count=(id,change)=>$(id).onclick=()=>changeArmy(()=>session.changeComputers({bots:room.bots+change}),id)
    count('#fewer-rivals',-1);count('#more-rivals',1)
    const level=$('#rival-level')
    level.onchange=()=>changeArmy(()=>session.changeComputers({difficulty:level.value}),'#rival-level')
  }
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
  bindHelper('coach','coach-setup')
  if(hasMenu)$('#setup-settings').onclick=()=>openSettings()
  $('#guide').onclick=()=>guide(hideModal,3)
  $('#leave').onclick=leaveLobby
  $('#copy').onclick=()=>copyInvite(false)
  $('#copy-message').onclick=()=>copyInvite(true)
  if(touchMenu&&typeof navigator.share==='function'){
    const actions=$('.invite-actions')
    actions.insertAdjacentHTML('afterbegin',action('share-invite','Share invite','UsersRound'))
    $('#copy').className='action outline'
    $('#share-invite').onclick=async()=>{
      try{
        await navigator.share({title:'Age of Mook',text:'Join my Age of Mook game!',url:inviteText(data.code,false)})
      }catch(error){
        if(error.name!=='AbortError')notice('Sharing is unavailable. Tap Copy invite link instead.')
      }
    }
  }
  async function copyInvite(message){
    const text=inviteText(room.code,message)
    const label=appOnline?'Room code':'Invite link'
    const copiedText=message?'Invitation copied. Paste it into your group chat.':label+' copied.'
    const area=$('.link-area')
    area.innerHTML=message?'<textarea rows="2" aria-label="Invite message" readonly></textarea>':'<input aria-label="'+label+'" readonly>'
    const inviteInput=area.firstElementChild
    inviteInput.value=text
    if(message)inviteInput.style.height=inviteInput.scrollHeight+2+'px'
    inviteInput.onclick=()=>inviteInput.select()
    try{await navigator.clipboard.writeText(text);notice(copiedText)}catch{
      // Private HTTP origins may not have the Clipboard API. This is still
      // a direct user click, so try copying the selected field in that case.
      inviteInput.focus()
      inviteInput.select()
      let copied=false
      try { copied=document.execCommand('copy') } catch {}
      notice(copied?copiedText:touchMenu?'Press and hold to copy the invitation.':'Press Ctrl+C to copy the selected invitation.')
    }
  }
  if(room.host){
    $('#begin').disabled=n<2
    $('#begin').onclick=async e=>{
      e.currentTarget.disabled=true
      if(!desktop)void startFullscreen()
      try{await session.start()}catch(err){if($('#begin'))$('#begin').disabled=false;notice(err.message)}
    }
    app.querySelectorAll('[data-kick]').forEach(b=>b.onclick=async()=>{try{await session.kick(+b.dataset.kick)}catch(e){notice(e.message)}})
  }
}
async function launch(g,pid,lesson){
  try{
    if(!desktop)void startFullscreen()
    lobbyChat?.dispose()
    lobbyChat=null
    hideModal();notice('');sfx('start')
    const {battle}=await ready(g,pid)
    stopGame=battle(g,pid,session,()=>{makeMain(true)},()=>{makeMain();skirmish()},
      {lesson,replay:touchMenu&&(()=>{makeMain(true);tutorial()})})
    busy=false
  }catch(e){
    console.error(e)
    disable(false);notice('Unable to load the battlefield. Refresh to try again.',7500)
  }
}
makeMain(!invite&&!resumeCode()&&location.hash!=='#multiplayer')
warm()
// Only a matching token from this tab can reclaim a previous seat.
if(globalThis.mookBrowser&&resumeCode()&&(!invite||invite===resumeCode()))enter(resumeCode())
