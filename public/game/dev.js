import {dialog, showModal, esc, I, badge, clans} from './common.js'
import {cameo} from './roster.js'
import {sections, normalizeTuning, readPresets, savePreset, deletePreset} from './balance.js'

const tabs=['Units','Powers','Counters','Economy']
const inTab=tab=>sections.filter(s=>s.tab===tab)
const valueOf=(f,percent)=>{
  let value=Number((f.base*percent/100).toFixed(f.decimals))
  if(f.unit==='s'&&percent)value=Math.max(1,Math.round(f.base*10*percent/100))/10
  if(f.id.startsWith('power.')&&f.decimals===0&&percent)value=Math.max(1,value)
  return value+(f.unit?(/^[%×/]/.test(f.unit)?'':' ')+f.unit:'')
}
const countLabel=n=>n===1?'1 change':n+' changes'

// A fresh working copy keeps edits, resets and preset loads out of the game
// until Apply. Tests receive another copy and can return to the same draft.
export function openDev({values={},onApply,onBack,initialType,faction,onCompare}){
  let draft=normalizeTuning(values)
  let section=sections.find(s=>s.id===initialType)||inTab('Units')[0]
  const remembered={Powers:inTab('Powers').find(s=>s.id===faction)}
  const edited=s=>s.fields.filter(f=>Object.hasOwn(draft,f.id)).length
  const percent=f=>draft[f.id]??100
  let rows=[]
  function open(){
    showModal(`<section class="dev" aria-labelledby="dev-title">
      <header>
        <div class="dev-title"><span>${I('SlidersHorizontal')}</span>
          <div><small>Balance editor · Skirmish only</small><h2 id="dev-title">Dev Mode</h2></div>
        </div>
        <button type="button" data-presets aria-expanded="false" aria-controls="dev-presets">${I('List')}Presets</button>
      </header>
      <div class="dev-body">
        <section id="dev-presets" aria-labelledby="dev-presets-title" hidden>
          <h3 id="dev-presets-title">Saved on this device</h3>
          <form><input type="text" aria-label="Preset name" placeholder="Preset name" maxlength="32" required autocomplete="off">
            <button type="submit">Save preset</button></form>
          <div data-saved></div>
          <p data-message role="status"></p>
        </section>
        <div class="tabs" role="tablist" aria-label="Balance settings">
          ${tabs.map(tab=>`<button role="tab" id="dev-tab-${tab}" aria-controls="dev-panel">${tab}<span></span></button>`).join('')}
        </div>
        <div id="dev-panel" role="tabpanel">
          <div class="dev-picker">
            <div data-art aria-hidden="true"></div>
            <div><select></select><h3></h3></div>
            <button data-reset-section>${I('RotateCcw')}Reset section</button>
          </div>
          <p class="dev-hint"></p>
          <div data-fields></div>
        </div>
      </div>
      <footer>
        <div class="dev-summary"><span data-count></span><button data-reset>Reset all</button></div>
        ${onCompare?`<button data-compare class="action outline">${I('Swords')}Test matchup</button>`:''}
        <button data-back>Cancel</button>
        <button data-apply class="action gold">${I('Check')}Apply changes</button>
      </footer>
    </section>`,onBack)
    const root=dialog.querySelector('.dev')
    const find=selector=>root.querySelector(selector)
    const tabButtons=Array.from(root.querySelectorAll('[role=tab]'))
    const picker=find('select'),presets=find('#dev-presets'),showPresets=find('[data-presets]')
    const name=find('input[type=text]'),body=find('.dev-body'),message=find('[data-message]')
    root.onkeydown=e=>e.stopPropagation()
    function tally(){
      const n=Object.keys(draft).length
      find('[data-count]').textContent=n?countLabel(n):'Standard rules'
      find('[data-reset]').disabled=n===0
      find('[data-reset-section]').disabled=!edited(section)
      tabs.forEach((tab,i)=>{
        const total=inTab(tab).reduce((sum,s)=>sum+edited(s),0)
        tabButtons[i].querySelector('span').textContent=total||''
        tabButtons[i].setAttribute('aria-label',tab)
        tabButtons[i].setAttribute('aria-description',countLabel(total))
      })
      for(const [i,s] of inTab(section.tab).entries()){
        const count=edited(s),option=picker.options[i]
        const text=s.label+(count?' · '+count:'')
        if(option.textContent!==text)option.textContent=text
      }
    }
    function field(f,i){
      const row=document.createElement('div'),id='dev-field-'+i
      row.className='dev-row'
      const attrs=`min="${f.min}" max="${f.max}" step="1" aria-describedby="${id}-tip ${id}-values"`
      row.innerHTML=`<div class="dev-stat">
          <label for="${id}">${esc(f.label)}</label>
          <div id="${id}-values">${esc(valueOf(f,100))} <span aria-hidden="true">→</span> <b></b></div>
        </div>
        <input type="range" id="${id}" ${attrs}>
        <div class="dev-number"><input type="number" aria-label="${esc(f.label)} percent" inputmode="numeric" ${attrs}><span>%</span></div>
        <button aria-label="Reset ${esc(f.label)}" title="Reset to 100%">${I('RotateCcw')}</button>
        <p id="${id}-tip">${esc(f.hint||'')}</p>`
      const [slider,number]=row.querySelectorAll('input')
      const reset=row.querySelector('button')
      slider.style.setProperty('--standard',100*(100-f.min)/(f.max-f.min)+'%')
      function paint(typing=false){
        const v=percent(f),actual=valueOf(f,v)
        row.classList.toggle('changed',v!==100)
        row.querySelector('b').textContent=actual
        slider.value=v
        slider.setAttribute('aria-valuetext',v+'%, '+actual)
        slider.style.setProperty('--level',100*(v-f.min)/(f.max-f.min)+'%')
        if(!typing)number.value=v
        reset.disabled=v===100
      }
      function update(v,typing=false){
        const n=Number.isFinite(v)?Math.min(f.max,Math.max(f.min,Math.round(v))):percent(f)
        if(n===100)delete draft[f.id]
        else draft[f.id]=n
        paint(typing)
        tally()
      }
      slider.oninput=()=>update(slider.valueAsNumber)
      number.oninput=()=>{
        if(number.value!==''&&number.validity.valid)update(number.valueAsNumber,true)
      }
      number.onblur=()=>update(number.valueAsNumber)
      number.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();number.blur()}}
      reset.onclick=()=>{update(100);slider.focus({preventScroll:true})}
      find('[data-fields]').append(row)
      return paint
    }
    function refresh(){for(const paint of rows)paint();tally()}
    function display(next){
      section=next
      const {tab,id}=section
      remembered[tab]=section
      tabButtons.forEach((b,i)=>{
        b.setAttribute('aria-selected',String(tabs[i]===tab))
        b.tabIndex=tabs[i]===tab?0:-1
      })
      find('#dev-panel').setAttribute('aria-labelledby','dev-tab-'+tab)
      const choices=inTab(tab),choice=choices.length>1
      picker.hidden=!choice
      picker.setAttribute('aria-label',tab==='Units'?'Unit type':'Clan power')
      picker.replaceChildren(...choices.map(s=>new Option(s.label,s.id)))
      picker.value=id
      picker.onchange=()=>display(choices[picker.selectedIndex])
      const heading=find('.dev-picker h3')
      heading.hidden=choice
      heading.textContent=section.label
      const art=find('[data-art]')
      if(tab==='Units'){
        art.innerHTML='<canvas width="128" height="112"></canvas>'
        cameo(art.firstElementChild,id,Object.hasOwn(clans,faction)?faction:'husky')
      }else if(tab==='Powers')art.innerHTML=badge(id)
      else art.innerHTML=I(tab==='Counters'?'Shield':'Coins')
      find('.dev-hint').textContent='100% is standard. '+section.hint
      find('[data-fields]').replaceChildren()
      rows=section.fields.map(field)
      refresh()
    }
    function choose(i){
      togglePresets(false)
      display(remembered[tabs[i]]||inTab(tabs[i])[0])
      tabButtons[i].focus({preventScroll:true})
    }
    tabButtons.forEach((button,i)=>{
      button.onclick=()=>choose(i)
      button.onkeydown=e=>{
        const n=tabs.length
        const target={ArrowLeft:(i+n-1)%n,ArrowRight:(i+1)%n,Home:0,End:n-1}[e.key]
        if(target!=null){e.preventDefault();choose(target)}
      }
    })
    function togglePresets(show){
      presets.hidden=!show
      showPresets.setAttribute('aria-expanded',String(show))
      body.scrollTop=0
      if(show){list();name.focus({preventScroll:true})}
    }
    function list(info=''){
      message.textContent=info
      const saved=readPresets(),box=find('[data-saved]')
      box.replaceChildren()
      if(!saved.length)box.textContent='Save your current settings to try them again later.'
      for(const preset of saved){
        const row=document.createElement('div')
        row.innerHTML=`<strong>${esc(preset.name)}</strong>
          <span>${countLabel(Object.keys(normalizeTuning(preset.values)).length)}</span>
          <button aria-label="Load ${esc(preset.name)}">Load</button>
          <button aria-label="Delete ${esc(preset.name)}">Delete</button>`
        const [load,remove]=row.querySelectorAll('button')
        load.onclick=()=>{
          draft=normalizeTuning(preset.values)
          name.value=preset.name
          refresh()
          message.textContent='Loaded “'+preset.name+'”. Apply changes when ready.'
        }
        remove.onclick=()=>confirmAction('Delete “'+preset.name+'”?','Delete',()=>{
          const error=deletePreset(preset.name)
          if(!error&&name.value===preset.name)name.value=''
          list(error||'Preset deleted.')
          name.focus()
        })
        box.append(row)
      }
    }
    function confirmAction(question,label,execute){
      message.innerHTML=`<span>${esc(question)}</span><button>Cancel</button><button>${label}</button>`
      const [cancel,confirm]=message.querySelectorAll('button')
      cancel.onclick=()=>{message.textContent='';name.focus()}
      confirm.onclick=execute
      cancel.focus()
    }
    find('form').onsubmit=e=>{
      e.preventDefault()
      const title=name.value.trim()
      if(!title){message.textContent='Enter a preset name.';name.focus();return}
      const existing=readPresets().find(p=>p.name.toLowerCase()===title.toLowerCase())
      const save=()=>{
        const key=existing?.name||title
        const error=savePreset(key,normalizeTuning(draft))
        if(!error)name.value=''
        list(error||'Saved “'+key+'”.')
        name.focus()
      }
      if(existing)confirmAction('Replace “'+existing.name+'”?','Replace',save)
      else save()
    }
    name.oninput=()=>{message.textContent=''}
    showPresets.onclick=()=>togglePresets(presets.hidden)
    find('[data-reset-section]').onclick=()=>{
      for(const f of section.fields)delete draft[f.id]
      refresh()
    }
    find('[data-reset]').onclick=()=>{draft={};refresh()}
    find('[data-back]').onclick=()=>onBack()
    find('[data-apply]').onclick=()=>onApply(normalizeTuning(draft))
    if(onCompare)find('[data-compare]').onclick=()=>onCompare(normalizeTuning(draft),open,remembered.Units?.id)
    display(section)
    tabButtons[tabs.indexOf(section.tab)].focus({preventScroll:true})
  }
  open()
}
