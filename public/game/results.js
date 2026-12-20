import {I,badge,clans,dialog,esc,maps,showModal,hideModal,notice} from './common.js'
import {showDeeds,deedCount} from './deed-ui.js'
import {TYPES,POWERS} from './sim.js'
import {PATHS} from './paths.js'
import {landmarkInfo} from './landmarks.js'
import {ageFor} from './progression.js'
import {counters,timeline,reportPlayers,saveReport,readReports,clearReports,battleReport,battleWindow,incomeRate} from './results-data.js'
import {routes} from './campus.js'
import {playerScore,scoreGuide} from './score.js'
import {reportStyle} from './results-style.js'

const roman=['','I','II','III','IV']
const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:0})
const sections=['Summary','Military','Economy','Progression','Charts','Battles']
const metrics={
  pop:'Population',army:'Military units',workers:'Villagers',structures:'Buildings standing',
  rate:'Income per minute',earned:'Total income',gathered:'Resources gathered',stock:'Resources in reserve',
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
    case 'site':return 'First sacred site captured'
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

function progress(panel,rows,identity,formatTime,me,view,open){
  const columns={}
  for(const age of [2,3,4])columns['Age '+roman[age]]=(p,u)=>{
    const stamp=u.ages[age]
    return stamp===null?'—':'<button data-time="'+stamp+'" title="Inspect this age in Charts">'+formatTime(stamp)+'</button><small>'+esc(pathName(p,age))+'</small>'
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
      u.events.map(event=>'<li><button data-time="'+event.tick+'" title="Inspect this moment in Charts">'+formatTime(event.tick)+'</button>'+esc(eventLabel(player,event))+'</li>').join('')
    events.scrollTop=0
  }
  panel.onclick=ev=>{
    const target=ev.target.closest('[data-time]')
    if(!target)return
    view.focus=null
    view.moment=Number(target.dataset.time)
    view.ages=true
    open('Charts')
  }
  picker.onchange()
}

// The same inspector drives the summary sparklines and the full graphs.
// Time is elapsed simulation time, including an irregular ending sample.
function chart(panel,players,points,formatTime,metric,compact=false,view={},open){
  const last=points.length-1,duration=points[last].tick||1
  const x=t=>100*t/duration
  const hidden=new Set()
  const fights=view.fights||[],focus=view.focus
  const band=compact?' rp-compact':' rp-full'
  const quick={pop:'Population',army:'Military units',rate:'Income / min',workers:'Villagers'}
  panel.innerHTML='<div class="rp-chart'+band+'"><div class="rp-tools">'+
    (!compact?'<div class="rp-quick">'+Object.entries(quick).map(([id,label])=>
      '<button type="button" data-stat="'+id+'">'+label+'</button>').join('')+'</div>':'')+
    '<select aria-label="Chart metric">'+options(metrics,metric)+'</select>'+
    '<label>Time <output></output></label></div>'+
    '<div class="rp-plot"><div class="rp-graph"><div class="rp-lines"></div><div class="rp-cursor"></div>'+
    '<input type="range" min="0" max="'+last+'" value="'+last+'" aria-label="Inspect match time">'+
    '</div><div class="rp-legend">'+players.map(p=>'<button type="button" data-series="'+p.id+'" '+accent(p)+
      ' aria-pressed="true" title="Toggle '+esc(p.name)+'"><i></i>'+(compact?'':badge(p.faction))+
      '<span>'+esc(p.name)+'</span><b></b></button>').join('')+
    (compact?'':'<div class="rp-options"><label><input type="checkbox" class="rp-ages"> Age markers</label>'+
      '<label><input type="checkbox" class="rp-patterns"> Line patterns</label></div>')+'</div></div>'+
    (!compact&&fights.length?'<div class="rp-battle-strip"></div>':'')+'</div>'
  const get=s=>panel.querySelector(s)
  const select=get('select'),lines=get('.rp-lines'),cursor=get('.rp-cursor'),slider=get('input')
  const time=get('output'),keys=[...panel.querySelectorAll('[data-series]')]
  const shortcuts=panel.querySelectorAll('[data-stat]'),patterns=get('.rp-patterns'),ages=get('.rp-ages')
  const nearest=tick=>points.reduce((best,pt,i)=>Math.abs(pt.tick-tick)<Math.abs(points[best].tick-tick)?i:best,0)
  let maximum,selection=focus?nearest(focus.end):view.moment===undefined?last:nearest(view.moment)
  const value=(i,p)=>select.value==='rate'?incomeRate(points,i,p.id):points[i].rows[p.id][select.value]
  const y=(i,p)=>100-100*value(i,p)/maximum
  const label=n=>select.value==='age'&&n?roman[n]:number(n)
  const show=i=>{
    selection=i
    slider.value=String(i)
    time.textContent=formatTime(points[i].tick)
    slider.setAttribute('aria-valuetext',time.textContent)
    cursor.style.left=x(points[i].tick)+'%'
    cursor.innerHTML=players.filter(p=>!hidden.has(p.id)).map(p=>
      '<i style="top:'+y(i,p)+'%;--ink:'+esc(p.color)+'"></i>').join('')
    keys.forEach((key,k)=>{key.querySelector('b').textContent=hidden.has(players[k].id)?'—':label(value(i,players[k]))})
  }
  const draw=()=>{
    view.metric=select.value
    shortcuts.forEach(b=>b.setAttribute('aria-pressed',String(select.value===b.dataset.stat)))
    const visible=players.filter(p=>!hidden.has(p.id))
    const peak=Math.max(1,...visible.map(p=>Math.max(...points.map((_,i)=>value(i,p)))))
    const count=compact?2:5
    const unit=10**Math.max(0,Math.floor(Math.log10(peak/count)))
    const step=[1,1.5,2,2.5,3,4,5,6,8,10].map(n=>Math.ceil(n*unit)).find(n=>n*count>=peak)
    maximum=select.value==='age'?4:Math.ceil(peak/step)*step
    const interval=select.value==='age'?(compact?2:1):step
    let grid=''
    for(let n=0;n<=maximum;n+=interval)grid+='<div style="top:'+(100-100*n/maximum)+'%"><small>'+label(n)+'</small></div>'
    const space=Math.max(3,Math.floor(lines.clientWidth/80))
    const period=[10,20,50,100,150,200,300,450,600,1200,1800,3000,6000,12000,18000].find(n=>n*space>=duration)||Math.ceil(duration/space)
    for(let t=0;t<duration*.96;t+=period){
      if(t&&duration-t<period*.65)break
      grid+='<span style="left:'+x(t)+'%"><time>'+formatTime(t)+'</time></span>'
    }
    if(duration>=10)grid+='<span style="left:100%"><time>'+formatTime(duration)+'</time></span>'
    if(focus)grid+='<em class="rp-window" style="left:'+x(focus.start)+'%;width:'+x(focus.end-focus.start)+'%"></em>'
    if(ages?.checked){
      // Separate simultaneous age labels but keep their true horizontal time.
      const used=[]
      for(const p of visible)for(const age of [2,3,4]){
        const stamp=view.rows.find(r=>r.player===p).u.ages[age]
        if(stamp===null)continue
        const position=x(stamp),height=y(nearest(stamp),p)
        const offsets=[0,-1,1,-2,2,-3,3,-4,4,-5,5,-6,6]
        const offset=offsets.find(n=>{
          const top=height/100*lines.clientHeight+n*22
          return top>=0&&top<=lines.clientHeight&&used.every(s=>
            Math.abs(s.position-position)*lines.clientWidth>2400||Math.abs(s.top-top)>=21)
        })??0
        used.push({position,top:height/100*lines.clientHeight+offset*22})
        const text=esc(p.name)+' · Age '+roman[age]+' · '+formatTime(stamp)
        grid+='<button class="rp-epoch" title="'+text+'" aria-label="'+text+'" data-tick="'+stamp+'" style="--ink:'+esc(p.color)+
          ';left:'+position+'%;top:calc('+height+'% + '+offset*22+'px)">'+roman[age]+'</button>'
      }
    }
    lines.innerHTML=grid+'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+visible.map(p=>{
      const d=points.map((pt,i)=>(i?(select.value==='age'?'H'+x(pt.tick)+'V':'L'+x(pt.tick)+' '):'M0 ')+y(i,p)).join(' ')
      const pattern=patterns?.checked?['none','9 4','3 3','12 4 2 4','16 4','5 3 2 3'][p.id]:'none'
      return '<path '+accent(p)+' d="'+d+'" stroke-dasharray="'+pattern+'"/>'
    }).join('')+'</svg>'
    lines.querySelectorAll('[data-tick]').forEach(b=>b.onclick=()=>show(nearest(Number(b.dataset.tick))))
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
  shortcuts.forEach(b=>b.onclick=()=>{select.value=b.dataset.stat;draw()})
  if(patterns){
    patterns.checked=!!view.patterns
    patterns.onchange=()=>{view.patterns=patterns.checked;draw()}
    ages.checked=!!view.ages
    ages.onchange=()=>{view.ages=ages.checked;draw()}
  }
  select.onchange=draw
  slider.oninput=()=>show(Number(slider.value))
  slider.onpointermove=ev=>{
    if(ev.pointerType!=='mouse'&&!ev.buttons)return
    const r=slider.getBoundingClientRect()
    const i=nearest((ev.clientX-r.left)/r.width*duration)
    if(i!==selection)show(i)
  }
  if(get('.rp-battle-strip')){
    const major=[...fights].sort((a,b)=>b.size-a.size).slice(0,4)
    if(focus&&!major.includes(focus))major[major.length-1]=focus
    get('.rp-battle-strip').innerHTML='<span>'+I('Swords')+' Key battles</span>'+
      major.sort((a,b)=>a.start-b.start).map(f=>'<button data-fight="'+fights.indexOf(f)+'" aria-pressed="'+(focus===f)+'">'+
      '<time>'+formatTime(f.start)+'</time>'+locationName(f)+'<b>'+f.size+' lost</b></button>').join('')
    panel.querySelectorAll('[data-fight]').forEach(b=>{
      const fight=fights[b.dataset.fight]
      b.onclick=()=>{view.focus=fight;open('Battles')}
      b.onmouseenter=()=>show(nearest(fight.end))
      b.onfocus=b.onmouseenter
    })
  }
  draw()
}

const locationName=f=>['Northwest','North','Northeast','West','Center','East','Southwest','South','Southeast'][
  Math.floor(f.y*3/80)*3+Math.floor(f.x*3/80)]
const delta=v=>v?'<span class="'+(v>0?'rp-gain':'rp-loss')+'">'+(v>0?'+':'−')+number(Math.abs(v))+'</span>':'—'

// Paint the actual 80×80 map, including the opening tree cover. All texture
// comes from coordinates, never the simulation RNG. Draw once per visit.
function drawField(canvas,field,map){
  const c=canvas.getContext('2d'),tiles=field.terrain
  const dot=(x,y,r,color)=>{
    c.fillStyle=color;c.beginPath();c.arc(x,y,r,0,Math.PI*2);c.fill()
  }
  const light=c.createLinearGradient(0,0,800,800)
  light.addColorStop(0,'#56634b');light.addColorStop(.53,'#7b8057');light.addColorStop(1,'#455447')
  c.fillStyle=light;c.fillRect(0,0,800,800)
  for(let i=0;i<tiles.length;i++){
    const x=i%80*10,y=Math.floor(i/80)*10
    const wave=Math.sin(x/33+y/74)+Math.cos(y/30-x/56)
    dot(x,y,12+(i*107%7),wave>0?'#adac6709':'#242b2712')
    if(tiles[i]==='s')dot(x+5,y+5,10,'#b2a67984')
  }
  for(const kind of ['roads','trails']){
    c.lineWidth=kind==='roads'?6:3
    c.strokeStyle=kind==='roads'?'#c5a879a8':'#cfb88676'
    c.lineJoin='round'
    for(const path of routes[map]?.[kind]||[]){
      c.beginPath()
      for(const [x,y] of path)c.lineTo(x*10,y*10)
      c.stroke()
    }
  }
  // Paint the shoreline as one continuous body, then add scattered ripples.
  for(const [radius,ink] of [[9,'#91a295'],[8,'#48798b'],[7,'#2a556b']]){
    for(let i=0;i<tiles.length;i++)if(tiles[i]==='w')dot(i%80*10+5,Math.floor(i/80)*10+5,radius,ink)
  }
  for(let i=0;i<tiles.length;i++){
    const x=i%80*10+5,y=Math.floor(i/80)*10+5
    if(tiles[i]==='w'&&Math.cos(i*87)>.32){
      c.fillStyle='#90cfdd55';c.fillRect(x-5,y+Math.sin(i)*4,4+i%8,1.4)
    }
    if(tiles[i]==='b'){c.fillStyle='#d0ab73';c.fillRect(x-5,y-5,10,10)}
    if(tiles[i]==='t'){
      const r=5+(i*113%6)
      dot(x+2,y+4,r+1,'#14271dbb');dot(x,y,r,'#284434')
      dot(x-2,y-3,r*.72,i%2?'#406343':'#47683e')
      dot(x-3,y-5,r*.4,'#a6bb7a77')
    }
  }
  const shade=c.createRadialGradient(400,400,120,400,400,515)
  shade.addColorStop(0,'#101e2400');shade.addColorStop(1,'#07131cc2')
  c.fillStyle=shade;c.fillRect(0,0,800,800)
  for(let n=1;n<8;n++){
    c.fillStyle='#f4e5b525';c.fillRect(0,n*100,800,1);c.fillRect(n*100,0,1,800)
  }
  for(const {x,y,size} of field.fights){
    const r=Math.min(95,20+12*Math.sqrt(size))
    const heat=c.createRadialGradient(x*10,y*10,0,x*10,y*10,r)
    heat.addColorStop(0,'#ffb337e8');heat.addColorStop(.35,'#ed582f85');heat.addColorStop(1,'#af2b1800')
    c.fillStyle=heat;c.fillRect(x*10-r,y*10-r,r*2,r*2)
  }
}
function battles(panel,players,points,field,map,formatTime,view,open){
  const {fights}=view,duration=points.at(-1).tick||1
  const percent=n=>100*n/duration
  const at=([x,y])=>'left:'+x*1.25+'%;top:'+y*1.25+'%'
  const describe=f=>formatTime(f.start)+' · '+locationName(f)+' · '+f.size+' lost'
  const biggest=Math.max(1,...fights.map(f=>f.size))
  view.focus??=fights.find(f=>f.size===biggest)
  panel.innerHTML='<div class="rp-battles"><section><div class="rp-map">'+
    '<canvas aria-label="Battle locations in '+esc(maps[map])+'" width="800" height="800"></canvas>'+
    players.map(p=>'<span class="rp-town" style="--ink:'+esc(p.color)+';'+at(field.starts[p.id])+'" title="'+esc(p.name)+'">'+I('Castle')+'</span>').join('')+
    field.sites.map(pos=>'<i class="rp-site" style="'+at(pos)+'" title="Sacred site"></i>').join('')+
    '<div class="rp-pins"></div></div><div class="rp-key">'+I('Castle')+' Town Centers'+
    (field.sites.length?'<i></i> Sacred sites':'')+'<b></b> Losses</div></section>'+
    '<section class="rp-impact"></section></div>'
  drawField(panel.querySelector('canvas'),field,map)
  const impact=panel.querySelector('.rp-impact')
  if(!fights.length){
    impact.innerHTML='<h3>Peaceful finish</h3><p>No units or buildings fell to an enemy.</p>'
    return
  }
  const item=f=>'<option value="'+fights.indexOf(f)+'">'+describe(f)+'</option>'
  impact.innerHTML='<div class="rp-tools"><button aria-label="Previous battle">'+I('ChevronLeft')+'</button>'+
    '<select aria-label="Battle location and time">'+fights.map(item).join('')+'</select>'+
    '<button aria-label="Next battle">'+I('ChevronRight')+'</button>'+
    '<button class="rp-view">View in charts '+I('ChevronRight')+'</button></div>'+
    '<div class="rp-details" aria-live="polite"></div>'+
    '<div class="rp-bands" aria-label="Battle timeline">'+fights.map((f,i)=>
      '<button data-fight="'+i+'" title="'+describe(f)+'" aria-label="'+describe(f)+'" style="left:'+percent(f.start)+'%;height:'+
      (20+80*f.size/biggest)+'%"></button>').join('')+'</div>'+
    '<div class="rp-range"><span>00:00</span>Battle timeline<span>'+formatTime(duration)+'</span></div>'
  const picker=impact.querySelector('select')
  const [back,next,graphs]=impact.querySelectorAll('.rp-tools button')
  const show=i=>{
    const f=view.focus=fights[i]
    const window=battleWindow(points,f)
    picker.value=String(i)
    back.disabled=!i
    next.disabled=i===fights.length-1
    const total=key=>f.rows.reduce((sum,r)=>sum+r[key],0)
    const times=(a,b)=>formatTime(a)+(formatTime(a)===formatTime(b)?'':' – '+formatTime(b))
    impact.querySelector('.rp-details').innerHTML='<h3>'+I('Swords')+' '+locationName(f)+' <time>'+times(f.start,f.end)+'</time></h3>'+
      '<div class="rp-battle-totals"><span><b>'+total('lost')+'</b> Unit losses</span><span><b>'+total('workers')+'</b> Villagers lost</span>'+
      '<span><b>'+total('buildings')+'</b> Buildings lost</span></div>'+
      '<div class="rp-table"><table><thead><tr><th scope="col">Player</th><th scope="col">Kills</th><th scope="col">Lost</th>'+
      '<th scope="col">Δ Pop.</th><th scope="col">Δ Army</th><th scope="col">Δ Vils</th><th scope="col">Δ Income/min</th></tr></thead>'+
      '<tbody>'+players.map(p=>{
        const r=f.rows[p.id],d=window.rows[p.id]
        return '<tr '+accent(p)+'><th scope="row"><strong>'+esc(p.name)+'</strong></th><td>'+r.kills+'</td><td>'+r.lost+'</td>'+
          '<td>'+delta(d.pop)+'</td><td>'+delta(d.army)+'</td><td>'+delta(d.workers)+'</td><td>'+delta(d.rate)+'</td></tr>'
      }).join('')+'</tbody></table></div><p class="rp-caption">Kills and unit losses here. Δ shows changes across the map from '+
      formatTime(points[window.start].tick)+' to '+formatTime(points[window.end].tick)+'. Income uses the last minute of earnings.</p>'
    // Favor the selected fight, then large distinct clusters. Every fight,
    // including repeat visits to one location, remains in the time picker.
    const pins=[f]
    for(const candidate of [...fights].sort((a,b)=>b.size-a.size)){
      if(pins.length>=10)break
      if([...field.starts,...field.sites].some(([x,y])=>Math.hypot(candidate.x-x,candidate.y-y)<5.5))continue
      if(pins.every(pin=>Math.hypot(pin.x-candidate.x,pin.y-candidate.y)>7))pins.push(candidate)
    }
    panel.querySelector('.rp-pins').innerHTML=pins.map(pin=>
      '<button data-fight="'+fights.indexOf(pin)+'" title="'+describe(pin)+'" aria-label="'+describe(pin)+'" style="'+
      at([pin.x,pin.y])+'">'+pin.size+'</button>').join('')
    panel.querySelectorAll('[data-fight]').forEach(b=>{
      b.setAttribute('aria-pressed',String(Number(b.dataset.fight)===i))
      b.onclick=()=>show(Number(b.dataset.fight))
    })
  }
  picker.onchange=()=>show(Number(picker.value))
  back.onclick=()=>show(picker.selectedIndex-1)
  next.onclick=()=>show(picker.selectedIndex+1)
  graphs.onclick=()=>open('Charts')
  show(fights.indexOf(view.focus))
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
  stored=false,points=timeline(g),rows,field=battleReport(g)}){
  const end=g.winner!==null,players=stored?rows.map(row=>row.player):reportPlayers(g,p,lineup)
  rows??=players.map(player=>({player,u:{...points.at(-1).rows[player.id],...counters(player)}}))
  const view={metric:'pop',fights:field?.fights||[],rows}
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
    '<div class="rp-nav" role="group" aria-label="Battle reports">'+sections.filter(name=>name!=='Battles'||field).map((name,i)=>
      '<button type="button" aria-pressed="'+(i===0)+'">'+name+'</button>').join('')+'</div>'+
    '<div id="rp-body"></div><footer>'+button('final-deeds','Clan deeds · '+deedCount(p)+'/3','ShieldCheck')+
    button('exit','Main menu','LogOut')+(!session&&!stored?button('again','Play again','RotateCcw',watch?'outline':'gold'):'')+
    (stored?button('spectate','Match history','ChevronLeft','gold'):
      button('spectate',end?'View map':'Spectate','Eye',watch?'gold':'outline'))+'</footer></section>',resume,true)
  const panel=dialog.querySelector('#rp-body')
  const tabs=[...dialog.querySelectorAll('.rp-nav button')]
  const render=section=>{
    panel.onclick=null
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===section)))
    if(section==='Progression') progress(panel,rows,identity,formatTime,p,view,render)
    else if(section==='Charts') chart(panel,players,points,formatTime,view.metric,false,view,render)
    else if(section==='Battles') battles(panel,players,points,field,g.map,formatTime,view,render)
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
        columns={Score:(player,u)=>'<b title="'+esc(scoreGuide)+'">'+number(playerScore(player,u))+'</b>',Age:player=>roman[player.age],'Peak pop.':'peak','Units trained':'units','Units slain':'kills','Units lost':'lost',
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
