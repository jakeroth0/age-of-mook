import {dialog,showModal,hideModal,fullControl,soundControl,audioSettings,bindAudioSettings,classicKeys} from './common.js'
import {preferences,setControl,controlDefaults} from './preferences.js'
import {helping,setHelper,usual,helperText} from './assist-switches.js'
import {editKeys} from './keymap.js'
import {editMacros} from './macros.js'

const rows={
  Game:[
    ['help','Auto-help',helperText('help')],
    ['coach','Assistant',helperText('coach')],
    ['timer','Show game time','Display elapsed time above the battlefield.'],
    ['exclusive','Exclusive control groups','Assigning units removes them from other control groups.'],
    ['focusGroups','Focus on selected group','Center the camera on a single press instead of a double press.'],
    ['focusCycle','Focus on cycled units','Move the camera when cycling villagers, scouts or buildings.']
  ],
  Controls:[
    ['edge','Edge scrolling','Pan when the pointer reaches the edge of the screen.'],
    ['zoomPointer','Zoom to pointer','Keep the ground under the pointer in place when zooming.'],
    ['panSpeed','Camera pan speed'],['rotateSpeed','Camera rotation speed'],['zoomSpeed','Mouse wheel speed']
  ]
}
// These two belong to the match rather than to the controls.
const helpers=new Set(['help','coach'])
function setting([id,name,info]){
  const value=helpers.has(id)?helping(id):preferences[id]
  const control=typeof value==='boolean'?'<input type="checkbox" '+(value?'checked':'')+'>':
    '<input type="range" min="25" max="200" step="5" value="'+value+'"><output>'+value+'%</output>'
  return '<label data-control="'+id+'"><span>'+name+(info?'<small>'+info+'</small>':'')+'</span>'+control+'</label>'
}
export function menuNavigation(panel,selector){
  panel.onkeydown=e=>{
    if(e.altKey||e.ctrlKey||e.metaKey||!['ArrowUp','ArrowDown','Home','End'].includes(e.key)||!e.target.matches(selector))return
    const buttons=[...panel.querySelectorAll(selector)].filter(b=>!b.disabled&&!b.hidden)
    const i=buttons.indexOf(e.target)
    e.preventDefault()
    buttons[e.key==='Home'?0:e.key==='End'?buttons.length-1:(i+(e.key==='ArrowUp'?-1:1)+buttons.length)%buttons.length]?.focus()
  }
}
export function openSettings(close=hideModal){
  function show(page){
    const back=()=>show(page)
    const entries=['Game','Controls','Hotkeys','Audio','Macros']
    const contents=page==='Audio'?'<div class="settings-audio"><span>Game sound</span>'+soundControl('menu-sound')+'</div>'+audioSettings():
      rows[page].map(setting).join('')
    showModal('<section class="game-settings"><h2>Settings</h2><div class="settings-body"><nav aria-label="Settings sections">'+
      entries.map(name=>'<button data-section="'+name+'" aria-pressed="'+(page===name)+'">'+name+'</button>').join('')+
      '</nav><section><h3>'+page+'</h3>'+contents+'</section></div>'+
      '<footer>'+fullControl('menu-full')+'<small>'+(classicKeys?'Grid keys':'Mook original')+'</small>'+
      (rows[page]?'<button class="action outline" data-reset>Restore defaults</button>':'')+
      '<button class="action gold" data-done>Done</button></footer></section>',close)
    const root=dialog.querySelector('.game-settings')
    for(const button of root.querySelectorAll('[data-section]'))button.onclick=()=>{
      const section=button.dataset.section
      if(section==='Hotkeys')editKeys(back)
      else if(section==='Macros')editMacros(back)
      else show(section)
    }
    if(page==='Audio')bindAudioSettings()
    for(const row of root.querySelectorAll('[data-control]')){
      const input=row.querySelector('input'),out=row.querySelector('output')
      input.oninput=()=>{
        const {control}=row.dataset
        if(helpers.has(control)){setHelper(control,input.checked);return}
        setControl(control,out?input.valueAsNumber:input.checked)
        if(out)out.value=input.value+'%'
      }
    }
    const reset=root.querySelector('[data-reset]')
    if(reset)reset.onclick=()=>{
      for(const [key] of rows[page])helpers.has(key)?setHelper(key,usual()):setControl(key,controlDefaults[key])
      show(page)
    }
    root.querySelector('[data-done]').onclick=close
    menuNavigation(root,'[data-section]')
    root.querySelector('[aria-pressed=true]').focus()
  }
  show('Game')
}
