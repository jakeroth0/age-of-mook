// A macro is a short list of in-game button presses. Never dispatch browser
// keyboard events, interpret source text, or hand a sequence to another app.
import { dialog, showModal, hideModal, read, save, notice, I, classicKeys } from './common.js'
import { actionFor, binding, gridKey, gridSlot } from './keymap.js'

const macroStorage=()=>classicKeys?'macros.classic.v1':'macros.v1'
// The three built-in sequences follow the player's layout. Saved custom
// sequences remain literal key presses, just as typed in the macro editor.
function defaults(){
  const q=gridKey('Q')
  const sequence=(id,steps)=>{
    const key=binding(id)
    if(!actionKey(key))return ''
    const text=key+' '+steps
    return parse(text).steps?text:''
  }
  return [sequence('town',q+' '+q),sequence('idle',q+' '+gridKey('S')),sequence('military','Shift+'+q),'','','','','','']
}
const notes=new Map([
  ['H Q','Queue a villager'],['H Q Q','Queue two villagers'],['H W','Queue a scout'],
  ['H E','Advance or train a monk'],['. Q S','Place a barracks'],['. Q Q','Place a house'],
  ['. Q Z','Place a watchtower'],['. E A','Place a workshop in Age II'],['. E S','Place a market in Age II'],['. E D','Place a monastery in Age II'],
  ['. Q F','Place a farm'],['. G Q','Place a palisade'],['. G W','Place a wooden gate'],
  ['. G E','Place a stone wall'],['. G R','Place a stone gate'],['. G C','Place a castle'],
  ['. E Q','Place a blacksmith'],['H X','Release villagers'],
  ['. Q W','Place a mill'],['. Q R','Place a mining camp'],
  ['. Q D','Place a Heron Military School'],['. W D','Place a Heron Military School'],
  ['. W Q','Place a barracks'],['. W W','Place an archery range'],['. W E','Place a stable'],
  ['F1 Shift+W','Queue up to five archers'],['F1 Shift+E','Queue up to five riders'],['F1 Shift+T','Queue up to five siege units'],
  ['F1 Shift+Q','Queue up to five military units'],
  ['Ctrl+Shift+C A','Aim an army attack-move'],['Ctrl+Shift+C V','Hold with the whole army']
])
const classicNotes=new Map([
  ['. Q Q','Place a house'],['. Q W','Place a mill'],['. Q R','Place a mining camp'],
  ['. Q A','Place a farm'],['. Q S','Place a barracks'],['. Q F','Place a Heron Military School'],['. Q Z','Place a watchtower'],
  ['. Q X','Place a palisade'],['. Q C','Place a wooden gate'],['. W Q','Place a blacksmith'],['. W W','Place a market'],
  ['. W A','Place an archery range'],['. W S','Place a stable'],['. W X','Place a stone wall'],['. W C','Place a stone gate'],
  ['. E Q','Place a monastery'],['. E A','Place a workshop'],['. E Z','Place a castle'],
  ['. R Z','Place a Monument in Open victory']
])
const punctuation={'.':'Period',',':'Comma','/':'Slash',"'":'Quote'}
const digits=[...'123456789']
const fixed=new Set(['Ctrl+H','Ctrl+M'])
const allowed=new Set(['town','idle','allIdle','scout','monk','age3','trader','idleArmy','idleTroops','army',
  'armySpears','armyRanged','armyCavalry','armySiege',
  'villagers','screen','all','attack','stop','hold','patrol','power','cancelTrain',
  'food','gold','wood','stone','garrison','defend','unload','shelter','returnWork','military','economy','tech','landmarks','focus'])

// Check current bindings as well as key names. A shortcut remapped to
// the menu, field map or another modal cannot be triggered by a macro.
function actionKey(token){
  const match=/^(Ctrl\+)?(Shift\+)?([A-Z1-9.,'/]|F[1-9]|Delete)$/i.exec(token)
  if(!match)return null
  const ctrlKey=!!match[1],shiftKey=!!match[2]
  const base=match[3].toUpperCase()==='DELETE'?'Delete':match[3].toUpperCase()
  const label=(ctrlKey?'Ctrl+':'')+(shiftKey?'Shift+':'')+base
  const code=punctuation[base] || (digits.includes(base)?'Digit'+base:base.length===1?'Key'+base:base)
  const key=base.length===1 && !shiftKey ? base.toLowerCase() : base
  const step={label,key,code,shiftKey,ctrlKey}
  const action=actionFor(step)
  const slot=gridSlot(base)
  const grid=slot&&!ctrlKey&&(!shiftKey||['Q','W','E','T','F','Z'].includes(slot))
  if(action ? !allowed.has(action) : !digits.includes(base)&&!fixed.has(label)&&!grid)return null
  return step
}

function parse(text){
  if(typeof text!=='string'||text.length>128)return {error:'Use a shorter sequence.'}
  if(!text.trim())return {steps:[],text:''}
  const tokens=text.trim().replace(/\s*\+\s*/g,'+').split(/\s+/)
  if(tokens.length>8)return {error:'Use eight keys or fewer.'}
  const steps=[]
  for(const token of tokens){
    const action=actionKey(token)
    if(!action)return {error:'Unknown key “'+token.slice(0,20)+'”.'}
    steps.push(action)
  }
  return {steps,text:steps.map(s=>s.label).join(' ')}
}

const temporary=new Map()
let running=false
function load(){
  const storage=macroStorage()
  if(temporary.has(storage))return temporary.get(storage)
  const stored=read(storage,null)
  if(stored===null)return defaults()
  try{
    const rows=JSON.parse(stored)
    if(Array.isArray(rows)&&rows.length===9)return rows.map(row=>typeof row==='string'&&row.length<=128?row:'')
  }catch{}
  return digits.map(()=>'')
}

// Validate the full list before issuing even the first command. Invalid
// storage, unassigned slots, and attempts to re-enter are all inert.
export function runMacro(digit,press){
  if(running||!digits.includes(digit)||typeof press!=='function')return false
  const {steps}=parse(load()[Number(digit)-1])
  if(!steps?.length)return false
  running=true
  try{
    for(const {code,key,ctrlKey,shiftKey} of steps){
      press({code,key,ctrlKey,shiftKey,altKey:false,metaKey:false,repeat:false,preventDefault(){}})
    }
  }finally{running=false}
  return true
}

const reference=[
  ['H Q  ·  H W  ·  H E  ·  H T','Train a villager, train a scout, choose Age II or choose Age III. From Age II, H E trains monks.'],
  ['. Q Q  ·  . Q S  ·  . Q Z  ·  . E A  ·  . E S','Ready a house, barracks, tower, workshop or market. Click the ground to place it.'],
  ['. E D','Ready a monastery. Once built, select it and press Q to train a monk.'],
  ['. Q W  ·  . Q R','Ready a mill or mining camp. Press Q at the completed building to improve its tools.'],
  ['. W Q  ·  . W W  ·  . W E','Ready a barracks, archery range or stable. Press Q at a completed site to train its unit.'],
  ['. W D','Ready a Heron Military School. Select a finished school and press Q, W, E or T to choose an automatic unit.'],
  ['Q at a market  ·  Y','Train a trader or cycle through your traders.'],
  ['F1  F2  F3  F4  F5','Select military buildings, economy buildings, research buildings or completed landmarks, or focus the selection.'],
  ['Shift+Q  Shift+W  Shift+E  Shift+T','Queue up to five units. In mixed military groups these train spearmen, archers, riders or siege from available buildings.'],
  [".   ,   /   '",'Find an idle villager, idle soldier, scout or monk.'],
  ['Ctrl+.  Ctrl+Shift+V  Ctrl+Shift+C','Select idle villagers, all villagers or your army.'],
  ['A  P  V  S  R','Attack-move, patrol, hold, stop or aim your clan power.'],
  ['1–9  Ctrl+1  Shift+1','Recall a group. Use Ctrl to save a group or Shift to add it to the selection.'],
  ['Ctrl+Shift+1  Delete','Add to a group or cancel the last training order.']
]
function slot(n){
  return '<div class="macro-slot"><label for="macro-'+n+'"><kbd>Alt + '+n+'</kbd></label>'+
    '<input id="macro-'+n+'" aria-describedby="macro-tip-'+n+'" autocomplete="off" autocapitalize="off" spellcheck="false" placeholder="Unassigned" maxlength="128">'+
    '<button type="button" class="macro-clear" aria-label="Clear Alt + '+n+'" title="Clear Alt + '+n+'">'+I('X')+'</button>'+
    '<span id="macro-tip-'+n+'" class="macro-tip"></span></div>'
}

export function editMacros(close=hideModal){
  const storage=macroStorage()
  const help=classicKeys?[
    reference[0],
    ['. Q Q  ·  . Q A  ·  . Q S  ·  . Q Z','Place a house, farm, barracks or tower.'],
    ['. W Q  ·  . W W  ·  . W A  ·  . W S','Place a blacksmith, market, archery range or stable.'],
    ['. E Q  ·  . E A  ·  . E Z','Place a monastery, workshop or castle.'],
    ['. G  ·  H X','Seek shelter or release sheltered villagers.'],
    ['. Q F  ·  . R Z','Place a Heron Military School or a Monument in Open victory.'],
    ...reference.slice(6).filter(([keys])=>!keys.startsWith('A  P')&&!keys.startsWith('1–9')),
    ['1–9  Ctrl+1  Shift+1','Recall, assign or add units to a control group.'],
    ['A  D  V  S','Attack-move, patrol, hold or stop.']
  ]:reference
  if(!document.querySelector('link[href="/game/macros.css"]')){
    const sheet=document.createElement('link')
    sheet.rel='stylesheet';sheet.href='/game/macros.css';document.head.append(sheet)
  }
  showModal('<section class="macro-editor" aria-labelledby="macros-title">'+
    '<h2 id="macros-title">Battle macros</h2>'+
    '<p>Press <b>Alt + 1–9</b> during battle to run a sequence once. On Mac, use Option. Type up to eight keys separated by spaces.</p>'+
    '<details><summary>Default key reference · '+(classicKeys?'Grid keys':'Mook original')+'</summary><dl>'+help.map(([keys,hint])=>'<dt>'+keys+'</dt><dd>'+hint+'</dd>').join('')+'</dl></details>'+
    '<div class="macro-list">'+digits.map(slot).join('')+'</div>'+
    '<div class="macro-foot"><p role="status"></p><button type="button" data-defaults>'+I('RotateCcw')+'Reset defaults</button>'+
    '<button type="button" data-empty>Clear all</button><button type="button" class="action gold" data-commit>'+I('Check')+'Save macros</button></div></section>',close)
  const editor=dialog.querySelector('.macro-editor')
  const status=editor.querySelector('[role=status]')
  const inputs=[...editor.querySelectorAll('input')]
  const commit=editor.querySelector('[data-commit]')
  function validate(input){
    const result=parse(input.value)
    const row=input.parentElement
    input.setAttribute('aria-invalid',String(!!result.error))
    row.querySelector('.macro-clear').disabled=!input.value
    const n=result.steps?.length
    const first=result.steps?.[0]?.label
    const expected={H:'town','.':'idle',F1:'military','Ctrl+Shift+C':'army'}[first]
    const hints=classicKeys&&first==='.'?classicNotes:notes
    const description=expected&&binding(expected)===first&&result.steps.slice(1).every(s=>!s.code.startsWith('Key')||gridKey(s.code.slice(3))===s.code.slice(3))&&hints.get(result.text)
    row.querySelector('.macro-tip').textContent=result.error||description||(n?n+' key'+(n===1?'':'s'):'')
    return result
  }
  function fill(values){
    inputs.forEach((input,i)=>{input.value=values[i];validate(input)})
    status.textContent='Changes apply when you save.'
  }
  fill(load())
  status.textContent=temporary.has(storage)?'Browser storage is unavailable. Changes last for this tab only.':''
  for(const input of inputs){
    input.oninput=()=>{status.textContent='';validate(input)}
    input.parentElement.querySelector('.macro-clear').onclick=()=>{
      input.value='';input.oninput();input.focus()
    }
  }
  editor.querySelector('[data-defaults]').onclick=()=>fill(defaults())
  editor.querySelector('[data-empty]').onclick=()=>fill(digits.map(()=>''))
  commit.onclick=()=>{
    const rows=inputs.map(validate)
    const bad=rows.findIndex(row=>row.error)
    if(bad!==-1){
      status.textContent='Alt + '+(bad+1)+' needs a valid sequence. Check the key reference.'
      inputs[bad].focus()
      return
    }
    const values=rows.map(row=>row.text),raw=JSON.stringify(values)
    save(storage,raw)
    if(read(storage,null)===raw)temporary.delete(storage)
    else temporary.set(storage,values)
    close()
    if(temporary.has(storage))notice('Browser storage is unavailable. Saved for this tab only.')
  }
  // Text editing must never issue a command to the underlying battle.
  editor.onkeydown=e=>{
    e.stopPropagation()
    if(e.key==='Enter'&&e.target.tagName==='INPUT'&&!e.isComposing){
      e.preventDefault();commit.click()
    }
  }
}
