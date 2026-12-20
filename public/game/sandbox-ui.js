import {$,dialog,I,esc,showModal,notice,clans,levels} from './common.js'
import {TYPES,tick} from './sim.js'
import {unitName} from './lineups.js'
import {sandboxAction,sandboxUnits,sandboxBuildings} from './sandbox.js'

const style=`
.sb-tools{position:absolute;top:10px;left:50%;transform:translateX(-50%);z-index:6;display:flex;align-items:center;background:#0a1929ed;border:1px solid #b4975c9c;border-radius:6px;box-shadow:0 4px 15px #0005}
.sb-tools button,.sb-panel button{display:inline-flex;gap:7px;align-items:center;justify-content:center;color:#fff2d0;font-size:.89rem;font-weight:700;border-radius:4px;padding:9px 14px}
.sb-tools button+button{border-left:1px solid #bb99684f;border-radius:0}
.sb-tools svg,.sb-panel svg{width:16px;height:16px}
.sb-tools button:first-child,.sb-tools button[aria-pressed=true],.sb-panel button.on{color:var(--gold);background:#57442370}
.sb-tools button:hover,.sb-panel button:hover:not(:disabled){background:#75603988;color:#fff}
.sb-panel{text-align:left;width:min(528px,81vw);margin:0 auto}
.sb-panel h2{margin:0;text-align:left}
.sb-panel .sb-caption{font-size:.93rem;color:#bbc9d4;line-height:1.4;margin:8px 0 14px}
.sb-panel .sb-section{border-top:1px solid var(--line);padding:14px 0;display:flex;align-items:end;flex-wrap:wrap;gap:8px}
.sb-panel label{display:grid;gap:6px;color:var(--gold);font-size:.81rem;flex:1 1 auto;font-weight:700}
.sb-panel select,.sb-panel button{min-height:39px;border:1px solid #967f536b;background:#122436;border-radius:4px;color:#fbf0d7;font:600 .89rem var(--body,sans-serif);padding:9px}
.sb-panel select{max-width:100%;color-scheme:dark}
.sb-panel button{flex:1 1 auto}
.sb-panel button:disabled{opacity:.5;cursor:default}
.sb-panel button.sb-go{background:#dfbc75;color:#1a150d}
.sb-panel button.sb-go:hover:not(:disabled){background:#f3d797;color:#1a150d}
.sb-panel .sb-log{min-height:37px;color:#a5e4cd;margin:0 0 6px;font-size:.92rem;line-height:1.35}
.sb-panel footer{display:flex;gap:10px}
.sb-placing{position:absolute;z-index:7;left:50%;top:61px;transform:translateX(-50%);background:#102235f7;color:#ffdfa1;border:1px solid #bf9c5a;border-radius:4px;font-weight:600;max-width:78%;padding:9px 14px}
.sb-placing:not([hidden]){display:flex;align-items:center;gap:10px}
canvas.sb-place{cursor:crosshair!important}
@media(max-width:720px){.sb-tools button{font-size:.78rem;padding:8px}.sb-tools button svg{display:none}.sb-tools{top:5px}.sb-panel select{max-width:215px}}
@media(max-width:520px){.sb-tools{left:65px;transform:none;top:49px}.sb-placing{top:96px}}
`
const opts=items=>items.map(([key,label])=>'<option value="'+esc(key)+'">'+esc(label)+'</option>').join('')
const button=(id,caption,cls='')=>'<button type="button" id="sb-'+id+'" class="'+cls+'">'+caption+'</button>'

// The palette only exists for games created explicitly as local sandboxes.
// Freeze stops simulation time, but leaves selection, rendering and orders live.
export function sandboxTools({g,map,world,listen,interrupt,resume,dev,refresh,reset,focus}){
  let side=0,type='spear',count=5,frozen=true,armed=null,branch=0,age=4
  const toolbar=document.createElement('div')
  toolbar.className='sb-tools'
  toolbar.innerHTML='<style>'+style+'</style>'+button('open',I('Hammer')+'Sandbox')+
    button('run','')+button('step','+1s')+button('dev',I('SlidersHorizontal')+'Dev')
  const hint=document.createElement('button')
  hint.className='sb-placing'
  hint.hidden=true
  map.parentElement.append(toolbar,hint)
  function playback(){
    $('#sb-run').innerHTML=frozen?I('Play')+'Run':I('Pause')+'Freeze'
    $('#sb-run').setAttribute('aria-pressed',String(!frozen))
    $('#sb-step').title='Advance one second and freeze'
  }
  playback()
  function cancel(){
    armed=null;hint.hidden=true;map.classList.remove('sb-place')
  }
  $('#sb-run').onclick=()=>{frozen=!frozen;playback()}
  $('#sb-step').onclick=()=>{
    frozen=true;playback()
    for(let t=0;t<10;t++)tick(g)
    refresh()
  }
  $('#sb-dev').onclick=()=>{cancel();dev()}
  $('#sb-open').onclick=()=>panel()
  hint.onclick=cancel
  listen(window,'keydown',ev=>{
    if(!armed||dialog.open)return
    if(ev.key==='Escape'){ev.preventDefault();ev.stopImmediatePropagation();cancel()}
    else if(!['Shift','Control','Alt','Meta'].includes(ev.key))cancel()
  },{capture:true})
  listen(window,'pointerdown',ev=>{if(armed&&ev.target!==map&&!hint.contains(ev.target))cancel()},{capture:true})
  listen(map,'pointerdown',ev=>{
    if(!armed)return
    if(ev.altKey){cancel();return}
    if(ev.button!==0&&ev.button!==2)return
    ev.preventDefault();ev.stopImmediatePropagation()
    if(ev.button===2){cancel();return}
    const rect=map.getBoundingClientRect(),{x,y}=world.point(ev.clientX-rect.left,ev.clientY-rect.top)
    const result=sandboxAction(g,{...armed,x,y})
    if(result.ok){
      refresh()
      if(!ev.shiftKey)cancel()
    }
    notice(result.message)
  },{capture:true})
  function panel(message=''){
    cancel();interrupt()
    const p=g.players[side]
    const naming=t=>[t,unitName(p.faction,t,p.age)]
    const label=u=>(u.id===0?'You':u.team===g.players[0].team?'Ally':'Opponent')+' · '+clans[u.faction].name+(u.bot?' · '+levels[u.difficulty??g.difficulty]:'')
    const caption='Set up both armies, then press Run or step forward one second. Town Centers are protected. This session stays out of match history.'
    showModal('<section class="sb-panel"><h2>Sandbox</h2><p class="sb-caption">'+caption+'</p>'+
      '<div class="sb-section"><label>Player<select id="sb-side">'+opts(g.players.map(u=>[u.id,label(u)]))+'</select></label>'+
      button('focus','Go to base')+'</div>'+
      '<div class="sb-section"><label>Unit or building<select id="sb-type"><optgroup label="Units">'+opts(sandboxUnits.map(naming))+
      '</optgroup><optgroup label="Buildings">'+opts(sandboxBuildings.map(t=>[t,TYPES[t].name]))+'</optgroup></select></label>'+
      '<label>Count<select id="sb-count">'+opts([1,3,5,10,20].map(n=>[n,n]))+'</select></label>'+button('place',I('Plus')+'Place on map','sb-go')+'</div>'+
      '<div class="sb-section">'+button('resources','Add resources')+button('heal','Heal & reset powers')+
      button('clear','Clear spawns')+'</div>'+
      '<div class="sb-section"><label>Current age '+['','I','II','III','IV'][p.age]+'<select id="sb-age">'+opts([[2,'Age II'],[3,'Age III'],[4,'Age IV']])+'</select></label>'+
      '<label>Path for new ages<select id="sb-branch">'+opts([[0,'First choice'],[1,'Second choice']])+'</select></label>'+button('advance','Advance')+'</div>'+
      '<div class="sb-section">'+button('ai','AI players · '+(g.sandbox.ai?'On':'Off'),g.sandbox.ai?'on':'')+
      button('reveal',g.sandbox.reveal?'Map revealed':'Fog of war',g.sandbox.reveal?'on':'')+button('balance','Dev Mode')+'</div>'+
      '<p class="sb-log" role="status">'+esc(message||'Select a player to edit their army. Clear spawns affects all sides.')+'</p>'+
      '<footer>'+button('back',frozen?'Back to frozen map':'Back to battle','sb-go')+'</footer></section>',resume)
    for(const [key,value] of Object.entries({side,type,count,branch,age}))$('#sb-'+key).value=String(value)
    const amounts=()=>{
      const building=sandboxBuildings.includes(type)
      $('#sb-count').disabled=building
      $('#sb-count').value=String(building?1:count)
    }
    amounts()
    $('#sb-side').onchange=e=>{side=+e.target.value;panel()}
    $('#sb-type').onchange=e=>{type=e.target.value;amounts()}
    $('#sb-count').onchange=e=>{count=+e.target.value}
    $('#sb-age').onchange=e=>{age=+e.target.value}
    $('#sb-branch').onchange=e=>{branch=+e.target.value}
    $('#sb-advance').disabled=p.age===4
    const act=(kind,settings={})=>{
      const result=sandboxAction(g,{kind,pid:side,...settings})
      if(result.ok)refresh()
      panel(result.message)
    }
    $('#sb-place').onclick=()=>{
      const n=+$('#sb-count').value
      const name=$('#sb-type').selectedOptions[0].textContent
      resume();reset()
      armed={kind:'spawn',pid:side,type,count:n}
      hint.innerHTML=esc(clans[p.faction].name+' · '+n+' × '+name+' · Click to place · Shift to repeat · Esc to cancel')+I('X')
      hint.hidden=false;map.classList.add('sb-place')
    }
    $('#sb-focus').onclick=()=>{resume();focus(g.starts[side].x,g.starts[side].y)}
    $('#sb-resources').onclick=()=>act('resources')
    $('#sb-advance').onclick=()=>act('age',{age,branch})
    $('#sb-heal').onclick=()=>act('heal')
    $('#sb-clear').onclick=()=>{
      $('#sb-clear').textContent='Confirm clear all'
      $('#sb-clear').onclick=()=>act('clear')
    }
    for(const k of ['ai','reveal']){
      $('#sb-'+k).setAttribute('aria-pressed',String(g.sandbox[k]))
      $('#sb-'+k).onclick=()=>act(k,{enabled:!g.sandbox[k]})
    }
    $('#sb-balance').onclick=dev
    $('#sb-back').onclick=resume
  }
  return {panel,frozen:()=>frozen,cancel}
}
