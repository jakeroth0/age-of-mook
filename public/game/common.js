import {I} from './icons.js'
import {clans} from './lineups.js'
import {createSoundscape} from './soundscape.js'
import {deskFor,plugIn} from './mixer.js'
import {playClanSound} from './clansound.js'
export {clans}
import {POWERS} from './sim.js'
import {lands,landIds} from './lands.js'
export {I}
export const $=s=>document.querySelector(s), app=$('#app'), dialog=$('#dialog')
export const esc=v=>String(v).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;',"'":'&#39;','"':'&quot;'}[c]))
export const clamp=(x,l,h)=>Math.max(l,Math.min(h,x))
export function read(k,d){try{return localStorage.getItem('aom.'+k)??localStorage.getItem('mw.'+k)??d}catch{return d}}
export function save(k,v){try{localStorage.setItem('aom.'+k,v)}catch{}}
export const factions=Object.keys(clans)
export const maps={...Object.fromEntries(landIds.map(id=>[id,lands[id].name])),
  campus:'Drillfield',pond:'Duck Pond',woods:'Stadium Woods',valley:'Green Valley',river:'Split River',isles:'The Isles'}
export const levels={easy:'Easy',standard:'Standard',hard:'Hard'}
export const matchTypes={coop:'Friends vs computers',ffa:'Free-for-all','2v2':'2v2','3v3':'3v3','2v2v2':'2v2v2','4v2':'4v2 co-op'}
const portraits={josh:'/tony.webp',davis:'/davis.webp'}
export const portrait=f=>(portraits[f]?'--art:url('+portraits[f]+');--crop:cover;--offset:50%':'--offset:'+(factions.indexOf(f)*25)+'%')+';--tone:'+clans[f].accent
// The small badge zooms in on the face. The five-person strip is 800%
// wide, so the left edge for each centered crop is 30 + 160 * column.
export const badge=f=>{
  const solo=!!portraits[f]
  const center=solo?50:(30+160*factions.indexOf(f))/7
  return '<span class="badge" style="'+portrait(f)+';--face:'+(solo?160:800)+'%;--center:'+center+'%"></span>'
}
export const iconButton=(id,icon,label,extra='')=>'<button class="icon-button" id="'+id+'" title="'+label+'" aria-label="'+label+'" '+extra+'>'+I(icon)+'</button>'
// A phone gets fewer sounds at once. Its speaker could not tell them apart.
const small=globalThis.matchMedia?.('(pointer:coarse)').matches
export const soundtrack=createSoundscape({read,save,limit:small?15:26})
let ctx, sound=read('sound','1')==='1', stuck=0
export const soundEnabled=()=>sound
export function soundControl(id='sound'){return iconButton(id,sound?'Volume2':'VolumeX',sound?'Mute sound':'Enable sound')}
export function audioOn(){
  if(!sound)return
  try{
    if(!ctx){
      ctx=new (globalThis.AudioContext||globalThis.webkitAudioContext)()
      plugIn(ctx)
    }
    if(ctx.state!=='running')ctx.resume().catch(()=>{})
    soundtrack.attach(ctx)
  }catch{}
}
function audioOff(){
  soundtrack.attach(null)
  // End short effects too. Resuming a suspended graph would replay stale cues.
  if(ctx)ctx.close().catch(()=>{})
  plugIn(null)
  ctx=null
}
// A finger only counts as permission to play once it lifts, a mouse as soon
// as it presses. Listen for both, ahead of anything that stops the event.
for(const event of ['pointerdown','pointerup','touchend','click','keydown'])
  document.addEventListener(event,audioOn,{capture:true,passive:true})
// After a call, a locked screen or another app, an iPhone can report that
// audio is running while its clock stands still. Nudge it, and start over
// with the next tap if that does not help.
function revive(){
  if(!sound||!ctx)return
  const old=ctx,then=old.currentTime
  if(old.state!=='running')old.resume().catch(()=>{})
  setTimeout(async()=>{
    if(document.hidden||ctx!==old||old.currentTime>then){stuck=0;return}
    if(stuck++>1){stuck=0;audioOff();return}
    await old.suspend().catch(()=>{})
    await old.resume().catch(()=>{})
  },450)
}
document.addEventListener('visibilitychange',()=>{
  soundtrack.hide(document.hidden)
  if(!document.hidden)revive()
})
globalThis.addEventListener?.('pageshow',revive)
const mixes={music:'Music',voices:'Unit voices',effects:'Effects',ambience:'Ambience'}
export function audioSettings(){
  return '<div class="mixers">'+Object.entries(mixes).map(([key,label])=>{
    const n=soundtrack.volume(key)
    return '<label for="mix-'+key+'">'+label+'</label>'+
      '<input type="range" id="mix-'+key+'" min="0" max="100" value="'+n+'" aria-valuetext="'+n+'%">'+
      '<output for="mix-'+key+'">'+n+'%</output>'
  }).join('')+'</div>'
}
export function bindAudioSettings(){
  for(const key of Object.keys(mixes)){
    const slider=$('#mix-'+key)
    slider.oninput=()=>{
      soundtrack.adjust(key,slider.valueAsNumber)
      slider.setAttribute('aria-valuetext',slider.value+'%')
      slider.nextElementSibling.value=slider.value+'%'
    }
    if(key==='voices')slider.onchange=()=>soundtrack.say('worker')
    // Let the player hear the new level.
    if(key==='effects')slider.onchange=()=>{if(!soundtrack.play('clash'))sfx('attack')}
  }
}
const notes={tap:[385,573],select:[330,493,660],march:[160,200],start:[196,294,392,494,587],won:[261,329,392,523,660,784],lost:[294,233,196,147],attack:[145,76],power:[415,830,1244,1660],ready:[660,880],alert:[329,247,329],build:[120,156],train:[262,392],cancel:[270,225]}
// The notes of the menus and orders share the Effects slider with the battle.
const loudest=.0525
export function clanSound(key){
  if(sound&&ctx&&ctx.state==='running')playClanSound(ctx,key)
}
export function sfx(name='tap'){
  if(!sound||!ctx||ctx.state!=='running')return
  const long=['start','won','lost','power'].includes(name)
  const pitches=notes[name]||notes.tap,output=deskFor(ctx).input('effects')
  pitches.forEach((hz,i)=>{
    let a=ctx.createOscillator(),v=ctx.createGain(),t=ctx.currentTime+i*(long?.105:.047),d=long?.76:.17
    a.type=hz<170?'triangle':'sine';a.frequency.value=hz
    v.gain.setValueAtTime(.0001,t);v.gain.exponentialRampToValueAtTime(long?loudest*1.33:loudest,t+.009);v.gain.exponentialRampToValueAtTime(.0001,t+d)
    a.connect(v);v.connect(output);a.start(t);a.stop(t+d+.01)
  })
}
document.addEventListener('click',e=>{
  const b=e.target.closest('button')
  if(!b)return
  if(b.id==='sound'||b.id==='menu-sound'){
    sound=!sound;save('sound',sound?'1':'0')
    if(sound){audioOn();sfx('select')}
    else audioOff()
    for(const toggle of document.querySelectorAll('#sound,#menu-sound')){
      toggle.innerHTML=I(sound?'Volume2':'VolumeX')
      toggle.title=sound?'Mute sound':'Enable sound'
      toggle.setAttribute('aria-label',toggle.title)
    }
  }
  if(b.id==='full'||b.id==='menu-full')toggleFull()
})
// The Windows shell owns the window even when the page Fullscreen API is unavailable.
export const desktop=typeof window!=='undefined'&&window.mookDesktop===true
// Existing players keep their saved shortcuts and macros. The installed
// app disables browser accelerators, so Ctrl+W and Ctrl+T work in battle.
const originalLayout=read('bindings.v1',null)||read('macros.v1',null)
export let classicKeys=read('hotkeys.profile',(desktop||globalThis.mookBrowser)&&!originalLayout?'classic':'original')==='classic'
export function useClassicKeys(value){
  classicKeys=value
  save('hotkeys.profile',value?'classic':'original')
}
export function fullControl(id='full'){
  if(!desktop&&!document.fullscreenEnabled&&!document.webkitFullscreenEnabled)return ''
  const full=desktop?window.mookFullscreen:document.fullscreenElement||document.webkitFullscreenElement
  return iconButton(id,full?'Minimize':'Maximize',(full?'Exit full screen':'Full screen')+
    (desktop?' (F11)':''),desktop?'aria-keyshortcuts="F11"':'')
}
export async function toggleFull(){
  try{
    if(desktop)return window.chrome.webview.postMessage('fullscreen')
    if(document.fullscreenElement||document.webkitFullscreenElement)await (document.exitFullscreen||document.webkitExitFullscreen).call(document)
    else await (document.documentElement.requestFullscreen||document.documentElement.webkitRequestFullscreen).call(document.documentElement)
  }
  catch{notice('Full screen is unavailable here.')}
}
function updateFullControls(){
  for(const b of document.querySelectorAll('#full,#menu-full'))b.outerHTML=fullControl(b.id)
}
if(desktop)window.addEventListener('mookfullscreenchange',updateFullControls)
else for(const event of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(event,updateFullControls)
let timer=0
export function notice(msg,ms=2700){
  clearTimeout(timer)
  const box=$('#notices')
  if(dialog.open&&msg){
    let p=dialog.querySelector('.dialog-message')
    if(!p){p=document.createElement('p');p.className='dialog-message';dialog.append(p)}
    p.textContent=msg;timer=setTimeout(()=>p.remove(),ms);return
  }
  box.textContent=msg;timer=setTimeout(()=>box.textContent='',ms)
}
export function showModal(html,close,locked=false){
  dialog.innerHTML=(locked?'':iconButton('close','X','Close'))+html
  if(!dialog.open)dialog.showModal()
  dialog.scrollTop=0
  if(!locked)$('#close').onclick=close
  dialog.oncancel=e=>{e.preventDefault();if(!locked)close()}
  dialog.onclick=e=>{if(e.target===dialog&&!locked){
    const r=dialog.getBoundingClientRect()
    if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)close()
  }}
}
export function hideModal(){dialog.close();dialog.innerHTML='';dialog.onclick=dialog.oncancel=null}
export function guide(close=hideModal,tab=0,online=false){
  const sections=[
  '<article><h3>'+I('Castle')+' Protect your landmarks</h3><p>Your Town Center (TC) and every completed age landmark keep you in the match. Destroy all of them to defeat a rival. Unfinished foundations do not count. In a free-for-all, the last clan wins. In team games, share vision with allies and defend your remaining landmarks.</p><p><b>Right-click your TC with villagers selected to shelter up to seven.</b> Each one adds 2 damage to its attack. Choose Release at the TC to send them back to work. To repair a damaged TC, hold Shift when you right-click, or choose Repair on a touchscreen.</p></article>'+
  '<article><h3>'+I('Compass')+' Leave home for gold</h3><p>Your town starts with one small gold vein and a berry patch. A second vein, more berries and a herd of deer lie just past the light of your Town Center. <b>The richest gold is out in the middle, where everybody wants it.</b> Send your scout around early, build a mining camp beside the next vein before the first runs dry, and keep a few soldiers with the miners.</p></article>'+
  '<article><h3>'+I('Pickaxe')+' Feed your village</h3><p>Five villagers start gathering. Right-click food, deer or gold to reassign them. Trees can be cleared to make paths. Each clan has its own food and currency icons. Spend them like regular food and gold. On touch, tap a unit and then its destination. Train more villagers at your TC with Q.</p></article>'+
  '<article><h3>'+I('Lightbulb')+' Ask for a hand</h3><p>The <b>assistant</b> suggests one good next move at a time, with its price and the reason. Choose it and your units get going. The cross skips it. Click the lightbulb to switch it on or off, or open More on a phone. <b>Auto-help</b> trains villagers, builds houses in time and finds work for idle hands. Your own orders always come first. Both are in the game menu and under Settings.</p></article>'+
  '<article><h3>'+I('Wheat')+' Hunt and farm</h3><p>Send villagers to a deer. They hunt it with bows and share the meat. Press '+(classicKeys?'Q A':'Q F')+' to place a farm for 50 gold. Click your mill to fill the next of eight neighboring plots, or extend the fields on open ground. Select several idle villagers and Shift-click to queue more plots. One builder stays to grow food on each plot. Right-click an empty farm to assign a new worker.</p></article>'+
  '<article><h3>'+I('Logs')+' Improve gathering</h3><p>Select a villager and choose '+(classicKeys?'Age I':'Economy')+'. Choose a mill for food or a mining camp for gold. Click the matching resource to build beside it and start gathering once construction finishes. You can also place the building on clear ground. Prices vary by clan. Each building boosts matching resources within 7 tiles by 15%. Research Improved Tools at the building for 50 food and 25 gold to raise the bonus to 30%. Only the strongest bonus applies.</p></article>'+
  '<article><h3>'+I('Hammer')+' Build an army</h3><p>Select a villager and choose '+(classicKeys?'Age I for barracks or Age II for ranges and stables':'Military')+'. Build a barracks for spearmen, an archery range for archers or a stable for riders. Select the finished building to train troops. Build several of the same type, then double-click one to select all in view. Shift-click a recruit to split up to five orders across them.</p><p>Start with 14 population slots. Each house adds 8, up to 200 per player. Husky mills also add 8 slots. Send villagers to damaged buildings to repair them.</p></article>'+
  '<article><h3>'+I('Shield')+' Heron Military Schools</h3><p>With Mook Heron, select a villager and choose '+(classicKeys?'Age I':'Military')+', then Military School. Build up to two in Age I, three in Age II, four in Age III. Each school trains a free spearman every 45 seconds by default. Riders unlock in Age II and the Bagel Bombard in Age III. Pick a different unit to restart training or pick the current unit to pause or resume. Set a rally point and leave room for recruits.</p></article>'+
  '<article><h3>'+I('BookOpenText')+' Choose a path</h3><p>Open <b>Tech Tree</b> or choose <b>Advance</b> at the Town Center. Choose a path and place its landmark on clear ground. Your selected villagers build it. With none selected, up to three are assigned. Add more by right-clicking the site. Finish the landmark to age up. Select the foundation and press Delete for a refund. Davis can build both landmarks to earn a promotion. Look for Research at completed training and gathering buildings. The blacksmith improves weapons and armor in Age II.</p></article>'+
  '<article><h3>'+I('Trophy')+' Open victory</h3><p>Hold all three Sacred Sites as a team or defend a completed Monument for two minutes. Select villagers and choose '+(classicKeys?'Age III':'Defense')+' in Age III to build a Monument. Select the trophy to see active countdowns.</p><p>Look for the numbered circles on the minimap. From Age II, move an empty-handed monk into a neutral circle for five seconds. A captured site stays yours after the monk leaves and pays 2 gold per second. Hold a rival circle with troops or monks for five uncontested seconds to turn it neutral and reset their timer.</p></article>'+
  '<article><h3>'+I('MapPin')+' Pick your ground</h3><p>Build anywhere you have explored, even where nobody is looking right now. While you place a building, <b>striped land is unexplored and red, crossed-out ground is taken</b>. Loose trees are no obstacle. Your builders clear them.</p><p>A new building is only a plan until the first villager starts on it. Until then it blocks nobody, rivals cannot see it, and canceling it returns the full cost. Work waits while an enemy stands on the spot.</p></article>'+
  '<article><h3>'+I('ShieldCheck')+' Close the gaps</h3><p>Select villagers, choose '+(classicKeys?'Age I for palisades or Age II for stone walls':'Defense')+', then drag along the gap, or click where the wall starts and where it ends. Hold Shift to add corners. Each line can have up to 24 sections. It can end against water, cliffs or a building, and it stops where the explored land ends. Palisades cost food. Stone walls unlock in Age II. Put a matching gate on clear ground or on your own wall at any stage. Villagers keep building the rest of the line. Gates open automatically for your team once complete. Enemies have to break through. In Age III, use food and gold to build a castle.</p></article>'+
  '<article><h3>'+I('Swords')+' Scout and counter</h3><p>Scout toward the diamond markers. <b>Spearmen beat riders, riders beat archers and exposed siege, and archers beat spearmen.</b> View roster shows each unit’s class. Cast powers on visible ground. Villagers take 45% less damage from clan powers.</p></article>'+
  '<article id="can-guide"><h3><i class="lite"></i> Bud Light relics</h3><p>Five blue cans are scattered across the map. Scout for cyan diamonds. In Age II, train a monk at your monastery or TC, then select the monk and right-click a can. Rally the monastery to a can to send new monks automatically. On touch, tap the can. Your monk carries it home automatically.</p><p><b>Each secured can earns 1 gold per second.</b> A fallen monk, monastery or Town Center drops its cans for anyone to recover. If you interrupt the trip, target your monastery or TC to finish the delivery. Relics help pay for your army.</p></article>'+
  '<article><h3>'+I('Coins')+' Open a trade route</h3><p>In Age II, build a market, then train a trader. Select the trader and right-click a scouted trading post or a teammate’s finished market at least six tiles away. On touch, tap your destination. Look for gold awnings on the minimap.</p><p>Traders repeat the route and earn gold on returning home. Longer routes pay more. Protect your traders and set a market rally point on a partner to send new traders automatically.</p></article>'+
  '<article><h3>'+I('Anvil')+' Break their defenses</h3><p>Complete your Age II landmark. Build a workshop to train catapults that outrange towers and deal splash damage, or rams that resist arrows and strike buildings at close range. Guard them with troops. Check the tech tree for your next landmark’s cost and build time. Assign extra villagers to finish sooner. Troops grow tougher and hit harder with every age. In Age III traders earn 50% more per trip.</p></article>',
  '<div class="row key-links"><button id="guide-keys" class="action outline">'+I('Settings')+'Hotkeys</button><button id="guide-macros" class="action outline">'+I('List')+'Macros</button></div><p class="key-intro">These examples use '+(classicKeys?'Grid keys':'Mook original')+' defaults. Open Hotkeys to switch layouts or reassign actions.</p><div class="keygrid">'+[
  ['Click / drag','Click a unit or drag a box. Shift-click adds or removes one unit. Shift-drag adds a group. Ctrl-click or double-click selects the same type in view.'],
  ['Right-click','Move, gather, repair or attack. With a production building selected, set a rally point on ground or a resource.'],
  ['Shift','Hold Shift for more waypoints, attacks, buildings or gathering. Numbered markers show the order. Shift while training queues up to five. Delete refunds the last queued item.'],
  ['Pan and zoom','Hold the pointer at an edge to keep scrolling. Move back inside to stop. Use the arrow keys or Alt + WASD, or drag with the middle button. Zoom with the wheel or + and −.'],
  ['Touch','Tap to select, then tap a destination. Tap Deselect to let go. Drag to pan, pinch to zoom, or tap Select or Box for a group. Use Rally to send new units to a location.'],
  [classicKeys?'Alt+M / Map':'M / Map','Choose a landmark to move the camera. Harvest blocking oaks to cut shortcuts in Stadium Woods.'],
  ['H then Q','Go to your TC and queue a villager. W trains a scout. E opens Age II choices, then trains monks. T opens the next age choices. X releases sheltered villagers.'],
  ...(classicKeys?[
  ['Build','Select villagers, then press Q, W or E for buildings, or R for the Monument in Open victory. Press the letter on a building and click the ground. Esc goes back.'],
  ['Age I','Q Q house, Q A farm, Q S barracks, Q Z tower. Q X and Q C place wooden walls and gates.'],
  ['Age II','W Q blacksmith, W W market, W A archery range, W S stable. W X and W C place stone walls and gates.'],
  ['Age III','E Q monastery, E A workshop, E Z castle. R Z Monument with Open victory. A building can unlock earlier than its page number.'],
  ['Buildings','F1 military, F2 economy, F3 research, F4 landmarks. Tab and Shift+Tab cycle through a group. Press G to set a rally point.'],
  ['Advance','With villagers selected, press T and then Q or W to choose a landmark. Click the ground to place it.'],
  ['Shelter','G seeks shelter. F targets a Town Center. Select the Town Center and press D to return to work, or press Ctrl+Shift+R.'],
  ['Facing','Right-drag from the destination toward the direction you want your units to face.'],
  ['Rotate','Hold Alt and move the mouse, or press [ or ]. Backspace resets the angle, then zoom.'],
  ['Display','Insert switches team colors. Ctrl+Shift+Q cycles the queue between all orders, upgrades and hidden.'],
  ['Military','Q trains the primary recruit at a single production site. W trains guards at barracks, crossbows at archery ranges or rams at workshops. Husky trains Planeswalkers with W at the Monastery from Age II.'],
  ['M','Cycle through minimap sizes on a large screen. B opens your Tech Tree.'],
  ['Ctrl+E / R / T','Aim a notification, attack or defense ping, then click the map.'],
  ]:[
  ['Build','With villagers selected use Q Q for a house, Q Z for a tower, E A for a workshop, E S for a market and E D for a monastery. Click to place.'],
  ['Defense','G opens defenses with villagers selected. Q palisade, W gate, E stone wall, R stone gate, C castle, M Monument with Open victory. Drag a wall or click its two ends.'],
  ['Tech Tree','B opens your clan paths and research. Build a blacksmith with E Q.'],
  ['Military','Press W Q for a barracks, W W for an archery range or W E for a stable. Select a finished building and press Q to train its unit. Q S still places a barracks.'],
  ['Specialists','Press F at a barracks for a guard or a workshop for a battering ram in Age II. Press F at an archery range for a crossbow in Age III.'],
  ]),
  ['Production','Queue 30 orders per building. Shift trains five. Click a stack to visit its building or Ctrl-click to cancel the newest matching order. Alt+P shows the full sequence.'],
  ['Farm crews','Right-click a farm with several villagers to fill nearby plots. Extra villagers wait together. When a deposit runs out, miners and gatherers move on to the next one nearby. They wait for you if the walk would be long.'],
  ['Group training','Press F1 to select military sites. In a mixed group, Q trains spearmen, W archers, E riders and T siege when the building is available. Tab to Military Schools to set their automatic training.'],
  ['Economy','With a villager selected, press Q W for a mill, Q R for a mining camp or '+(classicKeys?'Q A':'Q F')+' for a farm. Select the finished building and press Q to research Improved Tools.'],
  ['Heron schools','Press '+(classicKeys?'Q F':'W D')+' to build a Military School. Select the school and press Q for spears, W for archers, E for riders from Age II or T for siege from Age III. Repeat to pause or resume.'],
  ['Trade and relics','Press Q at a market to train a trader or at a monastery to train a monk. Y cycles traders. Right-click a destination to set a route or rally point.'],
  ['. / ,','Cycle idle villagers or military units. Hold Ctrl to select all idle units of that group. Slash cycles scouts, apostrophe cycles monks.'],
  [classicKeys?'A S V D Alt+R':'A S V P R','Attack-move, stop, hold, patrol and clan power. Ctrl + Shift + C selects the army.'],
  ...(desktop?[]:[['Fullscreen hotkeys','Matches request fullscreen automatically. If prompted, click Play fullscreen to enable game shortcuts where supported. Ctrl + 1 saves group 1. Hold Esc to exit fullscreen.'],['Browser shortcuts','Hold the key above Tab instead of Ctrl for game shortcuts. Alt + Shift + number also saves a group. Use the mouse wheel or + and − to zoom.']]),
  ['Ctrl + 0–9','Save a group. Press its number to recall or double-tap to center. '+(classicKeys?'Shift + number adds selected units to the group.':'Ctrl + Shift adds to a saved group. Shift adds a group to selection.')],
  ['Edit groups','Ctrl + Alt + number removes selected units from one group. Ctrl + Backspace removes them from all groups.'],
  ['F1–F4 / Tab','Select military buildings, economy buildings, research buildings or completed landmarks. Tab cycles through types within a selection.'],
  ['F5 / Home','Focus or follow selected units. Use '+(desktop?'Ctrl':'the key above Tab')+' + F1–F8 to save a camera location and Shift + F1–F8 to return.'],
  ['Alt + 1–9','Run a saved macro. The first default selects your TC and queues two villagers. Change the presets in Macros.'],
  ['Enter / Shift+Enter','Chat with your team or everyone. Tab switches Team and All. Type /112 to preview a taunt. Use the book for the full list.'],
  ['Alt+click / Alt+drag','Ping the field or minimap. Drag to select an order. Hold Shift as well to mark a spot only for yourself.'],
  ['Alt+J','Jump to the last ping. You can also click a ping in chat.'],
  ['Esc / F10','Cancel, deselect or open the menu. The menu pauses only solo matches. F9 opens Hotkeys. Browser shortcuts can take priority.']
  ].map(([a,b])=>'<b>'+a+'</b><span>'+b+'</span>').join('')+'</div>',
  factions.map(f=>{
    const c=clans[f],p=POWERS[f]
    return '<article class="entry">'+badge(f)+'<div><h3>'+c.name+'</h3><p>'+c.bio+'</p><p>'+c.highlight+' '+(c.age||'')+'</p><p>'+p.passive+' <b>'+p.name+' · '+p.cd/10+'s</b> '+p.desc+'</p></div></article>'
  }).join(''),
  (desktop&&location.protocol!=='http:'?
    '<article><h3>'+I('UsersRound')+' Play with friends</h3><p>Open Multiplayer and choose Online. To host, select Host online, choose your clan and match settings, then click Create room. Use Copy code to invite your friends. Anyone with the six-character code can take an open seat.</p><p>Joining? Enter the code under Online, select Join by code, then pick a clan and click Join room. Press F8 to return to the main menu.</p></article>':
  '<article><h3>'+I('UsersRound')+' Play with friends</h3><p>Choose Multiplayer, pick a clan and enter your name. Pick a map and match type before creating a room. Friends vs computers puts everyone who joins on one team against one to five computers. You can also choose free-for-all, 2v2, 3v3 or three teams of two. Send the invite link or six-character room code to your friends. Anyone with access to the game and the code can take an open seat.</p></article>')+
  '<article><h3>'+I('Flag')+' Start together</h3><p>In team games, choose your side from the team menu. The host can swap players. Bots fill open team seats when the match starts. In free-for-all, the host chooses how many bots to include. In friends vs computers, the host can add or remove computers and change their difficulty right in the room. The host starts the match when everyone is present. New players cannot join mid-game. The game keeps running during menus and disconnects.</p></article>'+
  '<article><h3>'+I('RotateCcw')+' Reconnect</h3><p>'+(desktop&&location.protocol!=='http:'?'Open the Windows game and use the same code to rejoin your online room.':'Refresh the original tab and use Rejoin to reclaim your seat.')+' Leaving through the game menu surrenders your clan. Rooms expire after an hour in the lobby or three hours in battle.</p></article>']
  showModal('<h2>How to play</h2>'+(online?'<p class="alert">This online battle is still running.</p>':'')+'<div class="tabs">'+['Basics','Controls','Clans','Online'].map((n,i)=>'<button data-guide="'+i+'" aria-selected="'+(i===tab)+'">'+n+'</button>').join('')+'</div>'+sections[tab],close)
  if(tab===1){
    const back=()=>guide(close,1,online)
    $('#guide-keys').onclick=async()=>{const {editKeys}=await import('./keymap.js');editKeys(back)}
    $('#guide-macros').onclick=async()=>{const {editMacros}=await import('./macros.js');editMacros(back)}
  }
  dialog.querySelectorAll('[data-guide]').forEach(b=>b.onclick=()=>guide(close,+b.dataset.guide,online))
}
