import {I,badge,clans,dialog,esc,maps,showModal,hideModal,notice} from './common.js'
import {showDeeds,deedCount} from './deed-ui.js'
import {TYPES,POWERS} from './sim.js'
import {PATHS} from './paths.js'
import {landmarkInfo} from './landmarks.js'
import {ageFor} from './progression.js'
import {counters,timeline,reportPlayers,saveReport,readReports,clearReports} from './results-data.js'
import {reportStyle} from './results-style.js'

const roman=['','I','II','III','IV']
const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:0})
const sections=['Summary','Military','Economy','Progression','Charts']
const metrics={
  pop:'Population',army:'Military units',workers:'Villagers',structures:'Buildings standing',
  earned:'Total income',gathered:'Resources gathered',stock:'Resources in reserve',
  food:'Food gathered',wood:'Wood gathered',gold:'Gold gathered',stone:'Stone gathered',
  trade:'Trade gold',kills:'Units slain',lost:'Units lost',razed:'Buildings razed',
  relics:'Relics held',upgrades:'Upgrades completed',age:'Age'
}
const options=(choices,current)=>Object.entries(choices).map(([id,name])=>
  '<option value="'+esc(id)+'"'+(id===String(current)?' selected':'')+'>'+esc(name)+'</option>').join('')
const accent=p=>'style="--ink:'+esc(p.color)+'"'
const pathName=(p,age)=>PATHS[p.faction][age]?.[p.paths[age]]?.name
function eventLabel(p,{kind,type}){
  switch(kind){
    case 'out':return 'Eliminated'
    case 'power':return 'First power · '+POWERS[p.faction].name
    case 'trained':return 'First recruit · '+(TYPES[type]?.name??'Unit')
    case 'built':{
      const landmark=landmarkInfo(p.faction,type)
      return landmark?'Landmark · '+landmark.name:'First building · '+(TYPES[type]?.name??'Structure')
    }
    case 'tech':return 'Researched · '+(TYPES[type]?.name??'Upgrade')
    case 'age':return 'Age '+roman[ageFor[type]]+' · '+pathName(p,ageFor[type])
    case 'relic':return 'First relic secured'
  }
}

// One row per lobby seat. Never use a sorted row index to look up a player.
function table(rows,identity,columns){
  return '<div class="rp-table"><table><thead><tr><th scope="col">Player</th>'+
    Object.keys(columns).map(name=>'<th scope="col">'+name+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(({player,u})=>
      '<tr '+accent(player)+'><th scope="row">'+identity(player)+'</th>'+
      Object.values(columns).map(key=>'<td>'+(typeof key==='function'?key(player,u):number(u[key]))+'</td>').join('')+
    '</tr>').join('')+'</tbody></table></div>'
}

function progress(panel,rows,identity,formatTime,me){
  const columns={}
  for(const age of [2,3,4])columns['Age '+roman[age]]=(p,u)=>{
    const stamp=u.ages[age]
    return stamp===null?'—':formatTime(stamp)+'<small>'+esc(pathName(p,age))+'</small>'
  }
  columns['Upgrades']='upgrades'
  columns['Deeds']=p=>deedCount(p)+'/3'
  panel.innerHTML=table(rows,identity,columns)+
    '<div class="rp-tools"><h3>Milestones</h3><select aria-label="Milestones for player">'+
    options(Object.fromEntries(rows.map(({player:p})=>[p.id,p.name])),me.id)+'</select></div>'+
    '<ol class="rp-events"></ol>'
  const picker=panel.querySelector('select')
  const events=panel.querySelector('ol')
  picker.onchange=()=>{
    const {player,u}=rows.find(r=>r.player.id===Number(picker.value))
    events.style.setProperty('--ink',player.color)
    events.innerHTML='<li><time>00:00</time>Age I · Town Center</li>'+
      u.events.map(event=>'<li><time>'+formatTime(event.tick)+'</time>'+esc(eventLabel(player,event))+'</li>').join('')
    events.scrollTop=0
  }
  picker.onchange()
}

// Use elapsed game ticks on the horizontal axis, including the irregular last
// sample. A keyboard-accessible range follows the same points as the pointer.
function chart(panel,players,points,formatTime,metric,compact=false){
  const last=points.length-1,duration=points[last].tick||1
  const x=i=>100*points[i].tick/duration
  const hidden=new Set()
  const band=compact?' rp-compact':''
  panel.innerHTML='<div class="rp-chart'+band+'"><div class="rp-tools"><select aria-label="Chart metric">'+
    options(metrics,metric)+'</select><label>Time <output></output></label></div>'+
    '<div class="rp-graph"><div class="rp-lines"></div><div class="rp-cursor"></div>'+
    '<input type="range" min="0" max="'+last+'" value="'+last+'" aria-label="Inspect match time"></div>'+
    '<div class="rp-legend">'+players.map(p=>'<button type="button" data-series="'+p.id+'" '+accent(p)+
      ' aria-pressed="true" title="Toggle '+esc(p.name)+'"><i></i><span>'+esc(p.name)+'</span><b></b></button>').join('')+
    '</div></div>'
  const get=s=>panel.querySelector(s)
  const select=get('select'),lines=get('.rp-lines'),cursor=get('.rp-cursor'),slider=get('input')
  const time=get('output'),keys=[...panel.querySelectorAll('[data-series]')]
  let maximum,selection=last
  const value=(i,p)=>points[i].rows[p.id][select.value]
  const y=(i,p)=>100-100*value(i,p)/maximum
  const show=i=>{
    selection=i
    slider.value=String(i)
    time.textContent=formatTime(points[i].tick)
    slider.setAttribute('aria-valuetext',time.textContent)
    cursor.style.left=x(i)+'%'
    cursor.innerHTML=players.filter(p=>!hidden.has(p.id)).map(p=>
      '<i style="top:'+y(i,p)+'%;--ink:'+esc(p.color)+'"></i>').join('')
    keys.forEach((key,k)=>{key.querySelector('b').textContent=hidden.has(players[k].id)?'—':number(value(i,players[k]))})
  }
  const draw=()=>{
    const visible=players.filter(p=>!hidden.has(p.id))
    const peak=Math.max(1,...visible.map(p=>Math.max(...points.map((_,i)=>value(i,p)))))
    const unit=10**Math.max(0,Math.floor(Math.log10(peak))-1)
    maximum=select.value==='age'?4:Math.ceil(peak/(unit*2))*unit*2
    lines.innerHTML=[0,50,100].map(offset=>'<div style="top:'+offset+'%"><small>'+
      number(maximum*(100-offset)/100)+'</small></div>').join('')+
      '<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+visible.map((p,n)=>{
        const d=points.map((_,i)=>(i?'H'+x(i)+'V':'M0 ')+y(i,p)).join(' ')
        // Vary dashes for overlapping series, and lift dark team dyes on navy.
        return '<path '+accent(p)+' d="'+d+'" stroke-dasharray="'+['none','7 3','3 3','10 3 2 3','12 4','5 3 2 3'][n]+'"/>'
      }).join('')+'</svg><span>00:00</span><span>'+(last?formatTime(duration):'Start')+'</span>'
    show(selection)
  }
  keys.forEach((key,k)=>key.onclick=()=>{
    const id=players[k].id
    if(hidden.has(id))hidden.delete(id)
    else if(hidden.size<players.length-1)hidden.add(id)
    else hidden.clear()
    keys.forEach((button,i)=>button.setAttribute('aria-pressed',String(!hidden.has(players[i].id))))
    draw()
  })
  select.onchange=draw
  slider.oninput=()=>show(Number(slider.value))
  slider.onpointermove=ev=>{
    if(ev.pointerType!=='mouse'&&!ev.buttons)return
    const r=slider.getBoundingClientRect()
    const tick=(ev.clientX-r.left)/r.width*duration
    const i=points.reduce((best,pt,index)=>Math.abs(pt.tick-tick)<Math.abs(points[best].tick-tick)?index:best,0)
    if(i!==selection)show(i)
  }
  draw()
}

const clock=t=>[Math.floor(t/600),Math.floor(t/10)%60].map(n=>String(n).padStart(2,'0')).join(':')
const action=(id,label,icon,cls='outline')=>'<button id="'+id+'" class="action '+cls+'">'+I(icon)+label+'</button>'
const verdict=r=>r.g.winner===-1?'Draw':r.won(r.p)?'Victory':'Defeat'
const played=r=>esc(new Date(r.date).toLocaleString(undefined,{dateStyle:'medium',timeStyle:'short'}))
function reopen(r){
  const back=()=>reopen(r)
  showReport({...r,stored:true,title:verdict(r),subtitle:(r.online?'Multiplayer':'Skirmish')+' · '+played(r),
    button:action,results:back,formatTime:clock,leave:hideModal,resume:showHistory})
}
export function showHistory(){
  const games=readReports()
  showModal('<style>'+reportStyle+'</style><section class="rp-history"><h2>Match history</h2>'+
    '<p>Up to five finished matches are saved in this browser at this game address.</p>'+
    (games.length?games.map(r=>'<button class="rp-game" type="button" '+accent(r.p)+'>'+badge(r.p.faction)+
      '<span><strong>'+verdict(r)+' · '+esc(maps[r.g.map])+'</strong><small>'+played(r)+' · '+
      (r.online?'Multiplayer':'Skirmish')+' · '+esc(r.g.format==='ffa'?'Free-for-all':r.g.format)+'</small></span>'+
      '<time>'+clock(r.g.tick)+'</time>'+I('ChevronRight')+'</button>').join('')+
      '<div class="row">'+action('rp-clear','Clear history','X')+'</div>':'<p>No finished matches yet.</p>')+
    '</section>',hideModal)
  dialog.querySelectorAll('.rp-game').forEach((button,i)=>button.onclick=()=>reopen(games[i]))
  if(games.length)dialog.querySelector('#rp-clear').onclick=()=>{
    showModal('<h2>Clear match history?</h2><p>All saved reports at this game address will be removed from this browser.</p>'+
      '<div class="row">'+action('rp-cancel','Cancel','ChevronLeft')+action('rp-confirm','Clear history','X','gold')+'</div>',showHistory)
    dialog.querySelector('#rp-cancel').onclick=showHistory
    dialog.querySelector('#rp-confirm').onclick=()=>{
      const ok=clearReports()
      showHistory()
      if(!ok)notice('Cannot clear browser storage.')
    }
  }
}
export function showReport({g,p,lineup,won,teams,title,subtitle,watch,session,button,resume,retry,leave,results,formatTime,
  stored=false,points=timeline(g),rows}){
  const end=g.winner!==null,players=stored?rows.map(row=>row.player):reportPlayers(g,p,lineup)
  rows??=players.map(player=>({player,u:{...points.at(-1).rows[player.id],...counters(player)}}))
  const failed=!stored&&saveReport(g,p,!!session,points)===false
  const identity=player=>'<div class="rp-player">'+badge(player.faction)+'<div><strong>'+
    esc(player.name)+(player.id===p.id&&!/^you$/i.test(player.name)?' (you)':'')+(won(player)?' ★':'')+'</strong><small>'+
    (teams?'T'+player.team+' · ':'')+esc(clans[player.faction].name)+(player.bot?' · Bot':'')+'</small></div></div>'
  showModal('<style>'+reportStyle+'</style><section class="rp" aria-labelledby="rp-title">'+
    '<header>'+I(won(p)?'Trophy':'Flag')+'<div><h2 id="rp-title" tabindex="-1">'+title+'</h2><p>'+subtitle+'</p></div>'+
    '<div class="rp-stamp"><strong>'+formatTime(g.tick)+'</strong><small>'+esc(maps[g.map])+' · '+
    (teams?esc(g.format):'Free-for-all')+'</small></div></header>'+
    (!end?'<p class="rp-caption">Your results so far. All players’ stats unlock when the battle ends.</p>':'')+
    (failed?'<p class="rp-caption">Browser storage is unavailable. This report was not saved.</p>':'')+
    '<div class="rp-nav" role="group" aria-label="Battle reports">'+sections.map((name,i)=>
      '<button type="button" aria-pressed="'+(i===0)+'">'+name+'</button>').join('')+'</div>'+
    '<div id="rp-body"></div><footer>'+button('final-deeds','Clan deeds · '+deedCount(p)+'/3','ShieldCheck')+
    button('exit','Main menu','LogOut')+(!session&&!stored?button('again','Play again','RotateCcw',watch?'outline':'gold'):'')+
    (stored?button('spectate','Match history','ChevronLeft','gold'):
      button('spectate',end?'View map':'Spectate','Eye',watch?'gold':'outline'))+'</footer></section>',resume,true)
  const panel=dialog.querySelector('#rp-body')
  const tabs=[...dialog.querySelectorAll('.rp-nav button')]
  const render=section=>{
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===section)))
    if(section==='Progression') progress(panel,rows,identity,formatTime,p)
    else if(section==='Charts') chart(panel,players,points,formatTime,'pop')
    else {
      const military=section==='Military',economy=section==='Economy'
      let columns,caption=''
      if(military){
        columns={'Troops trained':'troops','Units slain':'kills','Units lost':'lost','Damage dealt':'damage',
          'Buildings razed':player=>number(player.buildings),'Buildings lost':'razed','Powers':'powers','Spells':'spells'}
        caption='Losses count enemy kills only. Troops include scouts and exclude villagers, monks and traders.'
      }else if(economy){
        columns={Food:'food',Wood:'wood',Gold:'gold',Stone:'stone',Trade:'trade',Bonuses:'bonus',Stolen:'stolen','Total income':'earned'}
        caption='The first four columns show villager harvests. Bonuses include clan, research and relic income. Starting supplies and refunds are excluded.'
      }else{
        columns={Age:player=>roman[player.age],'Peak pop.':'peak','Units trained':'units','Units slain':'kills','Units lost':'lost',
          'Buildings built':'completed','Resources gathered':'gathered'}
      }
      panel.innerHTML=table(rows,identity,columns)+(caption?'<p class="rp-caption">'+caption+'</p>':'')+'<div class="rp-mini"></div>'
      chart(panel.querySelector('.rp-mini'),players,points,formatTime,military?'army':economy?'earned':'pop',true)
    }
    panel.scrollTop=0
  }
  tabs.forEach(b=>b.onclick=()=>render(b.textContent))
  render('Summary')
  dialog.querySelector('#rp-title').focus({preventScroll:true})
  dialog.querySelector('#final-deeds').onclick=()=>showDeeds(p,results,'Results',!!session&&!end)
  dialog.querySelector('#exit').onclick=leave
  if(!session&&!stored)dialog.querySelector('#again').onclick=retry
  dialog.querySelector('#spectate').onclick=resume
}
