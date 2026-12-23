import {I,badge,clans,dialog,esc,maps,matchTypes,showModal,hideModal,notice} from './common.js'
import {showDeeds,deedCount} from './deed-ui.js'
import {TYPES,POWERS} from './sim.js'
import {PATHS} from './paths.js'
import {landmarkInfo} from './landmarks.js'
import {ageFor} from './progression.js'
import {counters,timeline,reportPlayers,saveReport,readReports,clearReports,battleReport,battleWindow,incomeRate,loadNetworkReport} from './results-data.js'
import {routes} from './campus.js'
import {roll} from './relief.js'
import {matchMessages} from './communications.js'
import {scoreBreakdown,scoreGuide} from './score.js'
import {reportStyle} from './results-style.js'

const roman=['','I','II','III','IV']
const number=n=>n.toLocaleString('en-US',{maximumFractionDigits:0})
const sections=['Progression','Overview','Timeline','Statistics']
const metrics={
  pop:'Population',army:'Military units',workers:'Villagers',structures:'Buildings standing',
  rate:'Income per minute',earned:'Total income',gathered:'Resources gathered',stock:'Resources in reserve',
  food:'Food gathered',gold:'Gold gathered',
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

// Keep original seat IDs when we sort by team. Snapshot rows are in lobby order.
function table(rows,identity,columns,{teams=false,stars=false}={}){
  const cells=Object.entries(columns).map(([name,source])=>{
    const values=rows.map(({player,u})=>typeof source==='function'?source(player,u):u[source])
    const numeric=values.every(Number.isFinite)
    const low=name.endsWith('lost')
    const best=numeric?(low?Math.min:Math.max)(...values):null
    return {name,values,best,mark:stars&&numeric&&new Set(values).size>1,low}
  })
  return '<div class="rp-table"><table><thead><tr>'+(teams?'<th scope="col">Team</th>':'')+
    '<th scope="col">Player</th>'+cells.map(({name})=>'<th scope="col">'+name+'</th>').join('')+
    '</tr></thead><tbody>'+rows.map(({player},i)=>
      '<tr '+accent(player)+' class="'+(teams&&i&&player.team!==rows[i-1].player.team?'rp-divider':'')+'">'+
      (teams?'<td class="rp-team">'+player.team+'</td>':'')+'<th scope="row">'+identity(player)+'</th>'+
      cells.map(({values,mark,best,low},k)=>{
        const value=values[i],leader=mark&&value===best
        const bar=k===0&&best?' class="rp-score" style="--score:'+100*value/best+'%"':''
        return '<td'+bar+'>'+(Number.isFinite(value)?number(value):value)+
          (leader?'<span class="rp-star" title="'+(low?'Lowest':'Highest')+' in match">★</span>':'')+'</td>'
      }).join('')+'</tr>').join('')+'</tbody></table></div>'
}

function statistics(panel,rows,identity,teams,view,formatTime){
  const stamp=age=>(p,u)=>u.ages[age]===null?'—':formatTime(u.ages[age])
  const sections={
    'Total score':[{ 'Total score':'total',Military:'military',Economy:'economy',Technology:'technology',Society:'society'},scoreGuide],
    Military:[{Score:'military','Units killed':'kills','Units lost':'lost','Buildings razed':p=>p.buildings,
      'Buildings lost':'razed','Largest army':'maxArmy','Troops trained':'troops','Damage dealt':'damage'},
      'The largest army is the highest recorded troop count. Troops include scouts and exclude villagers, monks and traders.'],
    Economy:[{Score:'economy',Food:'food',Gold:'gold',Trade:'trade',Bonuses:'bonus',Stolen:'stolen','Total income':'earned'},
      'Food and gold count villager harvests. Bonuses include clan, research and relic income. Starting supplies and refunds are excluded.'],
    Technology:[{Score:'technology','Age II':stamp(2),'Age III':stamp(3),Upgrades:'upgrades',Powers:'powers',Spells:'spells'},
      'Age times mark the completion of each age. Open Progression for landmarks and other milestones.'],
    Society:[{Score:'society','Peak pop.':'peak','Most villagers':'maxWorkers','Units trained':'units','Buildings built':'completed',
      'Relics held':'relics',Deeds:p=>deedCount(p)},'Society rewards population at the end of the match and buildings completed.']
  }
  const names=Object.keys(sections)
  panel.innerHTML='<div class="rp-statistics"><div class="rp-categories" role="group" aria-label="Statistics category">'+
    names.map(name=>'<button>'+name+'</button>').join('')+'</div><div class="rp-stats"></div></div>'
  const buttons=[...panel.querySelectorAll('.rp-categories button')]
  function display(name){
    view.category=name
    const [columns,caption]=sections[name]
    buttons.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===name)))
    panel.querySelector('.rp-stats').innerHTML=table(rows,identity,columns,{teams,stars:true})+
      '<p class="rp-caption"><span>★</span> Best in column</p><p class="rp-caption">'+esc(caption)+'</p>'
  }
  buttons.forEach(b=>b.onclick=()=>display(b.textContent))
  display(view.category||names[0])
}

function networkView(panel,players,identity,network){
  if(!network?.length){
    panel.innerHTML='<p class="rp-caption" role="status">'+(network?
      'No network reports are available for this match. Players may have sharing turned off.':
      'Waiting for final network reports…')+'</p>'
    return
  }
  const humans=players.filter(p=>!p.bot).map(player=>({player,u:network.find(r=>r.seat===player.id)}))
  const value=key=>(p,u)=>u?.[key]==null?'—':number(u[key])
  const pair=(a,b)=>(p,u)=>value(a)(p,u)+' / '+value(b)(p,u)
  const timing={
    Report:(p,u)=>!u?'No data':u.finished?'Final':'Partial',
    'Ping (ms)':pair('ping_ms','ping_p95'),'Order (ms)':pair('order_ms','order_p95'),
    'Relay (ms)':pair('relay_ms','relay_p95'),'Jitter P95 (ms)':value('jitter_p95'),
    'Buffer (ms)':value('buffer_ms'),FPS:pair('fps','fps_low'),
    Reconnects:value('reconnects'),Desyncs:value('desyncs')
  }
  const samples={
    'Ping samples':value('ping_samples'),Orders:value('orders'),'Peer batches':value('peer_batches'),
    'HTTP samples':value('http_samples'),'Sync checks':value('checks'),'Socket drops':value('socket_drops'),
    'Sent (KB)':(p,u)=>u?.up_bytes==null?'—':number(u.up_bytes/1000),
    'Received (KB)':(p,u)=>u?.down_bytes==null?'—':number(u.down_bytes/1000),
    'Ticks/s':(p,u)=>u?.tick_tenths==null?'—':(u.tick_tenths/10).toFixed(1)
  }
  panel.innerHTML='<section class="rp-network"><div class="rp-tools"><h3>Match #'+network[0].match_id+'</h3>'+
    '<span class="rp-caption">'+network.length+' of '+humans.length+' players reported</span></div>'+
    table(humans,identity,timing)+
    '<p class="rp-caption"><span>Ping, order and relay</span> show median / 95th percentile in milliseconds. FPS shows median / 10th percentile.</p>'+
    '<p class="rp-caption">Ping measures a round trip. Order measures input to local simulation. Relay measures how long the server took to forward another player’s orders, excluding internet travel.</p>'+
    (network.some(r=>!r.finished)?'<p class="rp-caption">Partial reports include samples through the player’s last update.</p>':'')+
    '<details><summary>Samples and traffic</summary>'+table(humans,identity,samples)+'</details></section>'
}

function progress(panel,rows,identity,formatTime,view,open){
  const columns={}
  for(const age of [2,3])columns['Age '+roman[age]]=(p,u)=>{
    const stamp=u.ages[age]
    return stamp===null?'—':'<button data-time="'+stamp+'" title="Inspect this age on the timeline">'+formatTime(stamp)+'</button><small>'+esc(pathName(p,age)||'')+'</small>'
  }
  columns.Upgrades='upgrades'
  columns.Deeds=p=>deedCount(p)+'/3'
  panel.innerHTML=table(rows,identity,columns)+
    '<div class="rp-tools"><h3>Milestones</h3><select aria-label="Milestones for player">'+
    options(Object.fromEntries(rows.map(({player:p})=>[p.id,p.name])),view.milestones)+'</select></div>'+
    '<ol class="rp-events"></ol>'
  const picker=panel.querySelector('select')
  const events=panel.querySelector('ol')
  picker.onchange=()=>{
    view.milestones=Number(picker.value)
    const {player,u}=rows.find(r=>r.player.id===view.milestones)
    events.style.setProperty('--ink',player.color)
    events.innerHTML='<li><time>00:00</time>Age I · Town Center</li>'+
      u.events.map(event=>'<li><button data-time="'+event.tick+'" title="Inspect this moment on the timeline">'+formatTime(event.tick)+'</button>'+esc(eventLabel(player,event))+'</li>').join('')
    events.scrollTop=0
  }
  panel.onclick=ev=>{
    const target=ev.target.closest('[data-time]')
    if(!target)return
    view.focus=null
    view.moment=Number(target.dataset.time)
    view.ages=true
    view.hidden.delete(view.milestones)
    open('Timeline')
  }
  picker.onchange()
}

// The inspector follows simulation ticks, including a short last sample.
function chart(panel,players,points,formatTime,view,open,compact=false){
  const {hidden,fights,focus}=view
  const last=points.length-1,duration=points[last].tick||1
  const x=t=>100*t/duration
  const available=points[0].rows[players[0].id].score===undefined?metrics:{score:'Total score',...metrics}
  const toggle=(name,label)=>'<label><input type="checkbox" class="rp-'+name+'" '+(view[name==='fights'?'showFights':name]?'checked':'')+'>'+label+'</label>'
  panel.innerHTML='<div class="rp-chart '+(compact?'rp-compact':'rp-full')+'"><div class="rp-tools">'+
    '<select aria-label="Chart metric">'+options(available,view.metric)+'</select>'+
    (compact?'<button class="rp-expand">Timeline '+I('ChevronRight')+'</button>':
      '<div class="rp-symbols"><span><b>II</b> Age II</span><span><b>III</b> Age III</span>'+
      (fights.length?'<span>'+I('Swords')+' Battle</span>':'')+'<span>'+I('Skull')+' Defeat</span></div>')+
    '<output aria-label="Selected time"></output></div>'+
    '<div class="rp-graph"><div class="rp-lines"></div><div class="rp-cursor"></div>'+
    '<input type="range" min="0" max="'+last+'" value="'+last+'" aria-label="Inspect match time">'+
    '<div class="rp-marks"></div></div>'+
    '<div class="rp-filters"><div>'+(compact?'':'<h4>Players</h4>')+
    '<div class="rp-legend">'+players.map(p=>'<button type="button" data-series="'+p.id+'" '+accent(p)+
      ' aria-pressed="'+!hidden.has(p.id)+'" title="Toggle '+esc(p.name)+'"><i></i>'+
      '<span>'+esc(p.name)+'</span><b></b></button>').join('')+'</div></div>'+
    (compact?'':'<div class="rp-options"><h4>Events</h4>'+
      toggle('ages','Age change')+(fights.length?toggle('fights','Battle'):'')+
      toggle('defeats','Defeat')+toggle('patterns','Line patterns')+'</div>')+'</div></div>'
  const get=s=>panel.querySelector(s)
  const select=get('select'),lines=get('.rp-lines'),cursor=get('.rp-cursor'),slider=get('input')
  const time=get('output'),keys=[...panel.querySelectorAll('[data-series]')],marks=get('.rp-marks')
  const nearest=tick=>points.reduce((best,pt,i)=>Math.abs(pt.tick-tick)<Math.abs(points[best].tick-tick)?i:best,0)
  let maximum,selection=view.moment===undefined?last:nearest(view.moment)
  const value=(i,p)=>select.value==='rate'?incomeRate(points,i,p.id):points[i].rows[p.id][select.value]
  const y=(i,p)=>100-100*value(i,p)/maximum
  const label=n=>select.value==='age'&&n?roman[n]:number(n)
  const show=i=>{
    selection=i
    view.moment=points[i].tick
    slider.value=String(i)
    time.textContent=formatTime(points[i].tick)
    slider.setAttribute('aria-valuetext',time.textContent)
    cursor.style.left=x(points[i].tick)+'%'
    cursor.innerHTML=players.filter(p=>!hidden.has(p.id)).map(p=>
      '<i style="top:'+y(i,p)+'%;--ink:'+esc(p.color)+'"></i>').join('')
    keys.forEach((key,k)=>{key.querySelector('b').textContent=hidden.has(players[k].id)?'—':label(value(i,players[k]))})
  }
  function drawEvents(visible){
    if(compact)return
    let html=''
    const width=lines.clientWidth,height=lines.clientHeight,used=[]
    // Stack simultaneous labels vertically, preserving their true time on the x-axis.
    const pin=(p,stamp,content,title,attr)=>{
      const position=x(stamp),line=height*y(nearest(stamp),p)/100
      let top=Math.max(0,line-12)
      for(let n=0;n<=height/10+2;n++){
        const test=Math.max(0,line-12)+(n%2?1:-1)*Math.ceil(n/2)*21
        if(test>=0&&test<=height&&used.every(s=>Math.abs(s.position-position)*width>2450||Math.abs(s.top-test)>=20)){
          top=test;break
        }
      }
      used.push({position,top})
      const text=esc(title+' · '+formatTime(stamp))
      html+='<button '+attr+' title="'+text+'" aria-label="'+text+'" style="--ink:'+esc(p.color)+
        ';left:'+position+'%;top:'+100*top/Math.max(1,height)+'%">'+content+'</button>'
    }
    for(const {player:p,u} of view.rows){
      if(hidden.has(p.id))continue
      if(view.ages)for(const age of [2,3]){
        const stamp=u.ages[age]
        if(stamp!==null)pin(p,stamp,roman[age],p.name+' · Age '+roman[age],'class="rp-epoch" data-tick="'+stamp+'"')
      }
      const out=u.events.find(e=>e.kind==='out')
      if(view.defeats&&out)pin(p,out.tick,I('Skull'),p.name+' · Defeated','class="rp-defeat" data-tick="'+out.tick+'"')
    }
    // Mark the biggest fights for the visible players. The map lists every recorded clash.
    if(view.showFights)for(const f of view.major){
      const losses=p=>f.rows[p.id].lost+f.rows[p.id].buildings
      const victim=visible.reduce((a,b)=>losses(a)>=losses(b)?a:b)
      if(losses(victim))pin(victim,f.start,I('Swords'),locationName(f)+' · '+f.size+' lost · View battle',
        'data-fight="'+fights.indexOf(f)+'" aria-pressed="'+(focus===f)+'"')
    }
    marks.innerHTML=html
    marks.querySelectorAll('[data-tick]').forEach(b=>b.onclick=()=>show(nearest(Number(b.dataset.tick))))
    marks.querySelectorAll('[data-fight]').forEach(b=>b.onclick=()=>{
      view.focus=fights[b.dataset.fight]
      open('Battles')
    })
  }
  const draw=()=>{
    view.metric=select.value
    const visible=players.filter(p=>!hidden.has(p.id))
    const peak=Math.max(1,...visible.map(p=>Math.max(...points.map((_,i)=>value(i,p)))))
    const count=compact?2:5
    const unit=10**Math.max(0,Math.floor(Math.log10(peak/count)))
    const step=[1,1.5,2,2.5,3,4,5,6,8,10].map(n=>Math.ceil(n*unit)).find(n=>n*count>=peak)
    maximum=select.value==='age'?3:Math.ceil(peak/step)*step
    const interval=select.value==='age'?1:step
    let grid=''
    for(let n=0;n<=maximum;n+=interval)grid+='<div style="top:'+(100-100*n/maximum)+'%"><small>'+label(n)+'</small></div>'
    const span=Math.max(1,Math.min(6,Math.floor(lines.clientWidth/78),Math.floor(duration/10)))
    for(let k=0;k<=span;k++){
      if(k&&duration<10)break
      grid+='<span style="left:'+100*k/span+'%"><time>'+formatTime(duration*k/span)+'</time></span>'
    }
    if(focus)grid+='<em class="rp-window" style="left:'+x(focus.start)+'%;width:'+x(focus.end-focus.start)+'%"></em>'
    lines.innerHTML=grid+'<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true">'+visible.map(p=>{
      const d=points.map((pt,i)=>(i?(select.value==='age'?'H'+x(pt.tick)+'V':'L'+x(pt.tick)+' '):'M0 ')+y(i,p)).join(' ')
      const pattern=view.patterns?['none','9 4','3 3','12 4 2 4','16 4','5 3 2 3'][p.id]:'none'
      return '<path '+accent(p)+' d="'+d+'" stroke-dasharray="'+pattern+'"/>'
    }).join('')+'</svg>'
    drawEvents(visible)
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
  if(compact)get('.rp-expand').onclick=()=>open('Timeline')
  else for(const key of ['ages','showFights','defeats','patterns']){
    const box=get('.rp-'+(key==='showFights'?'fights':key))
    if(box)box.onchange=()=>{view[key]=box.checked;draw()}
  }
  select.onchange=draw
  slider.oninput=()=>show(Number(slider.value))
  slider.onpointermove=ev=>{
    if(ev.pointerType!=='mouse'&&!ev.buttons)return
    const r=slider.getBoundingClientRect()
    const i=nearest((ev.clientX-r.left)/r.width*duration)
    if(i!==selection)show(i)
  }
  draw()
  // Keep the spacing of labels and markers correct when leaving fullscreen.
  const resize=new ResizeObserver(draw)
  resize.observe(lines)
  view.dispose=()=>resize.disconnect()
}

const locationName=f=>['Northwest','North','Northeast','West','Center','East','Southwest','South','Southeast'][
  Math.floor(f.y*3/80)*3+Math.floor(f.x*3/80)]
const delta=v=>v?'<span class="'+(v>0?'rp-gain':'rp-loss')+'">'+(v>0?'+':'−')+number(Math.abs(v))+'</span>':'—'

// Paint the actual 80×80 map, including the opening tree cover. All texture
// comes from coordinates, never the simulation RNG. Draw once per visit.
// Deep forest as a mat of uneven crowns, and rock as a relief lit from the
// upper left: how many neighbors are rock too tells how high a tile lies.
function heights(c,tiles,dot){
  const each=(kind,draw)=>{
    for(let i=0;i<tiles.length;i++)if(tiles[i]===kind)draw(i,i%80*10+5,Math.floor(i/80)*10+5)
  }
  const at=(x,y)=>x<0||y<0||x>79||y>79||tiles[y*80+x]==='c'?1:0
  const high=(x,y)=>{
    let n=0
    for(let b=-2;b<=2;b++)for(let a=-2;a<=2;a++)n+=at(x+a,y+b)
    return n
  }
  each('f',(i,x,y)=>dot(x+2.5,y+3.5,10,'#0e1d16b8'))
  each('f',(i,x,y)=>dot(x,y,8.6,'#1a3022'))
  each('f',(i,x,y)=>{
    if(roll(i,31)<.3)return
    const r=4.6+roll(i,32)*4.4,a=x+roll(i,33)*7-3.5,b=y+roll(i,34)*7-3.5,autumn=roll(i,35)<.03
    dot(a+1.2,b+1.8,r,'#12241a');dot(a,b,r*.9,autumn?'#7d5a28':i%2?'#2c4a33':'#335239')
    dot(a-r*.24,b-r*.3,r*.52,autumn?'#b98a3c':'#4a6b40')
  })
  each('c',(i,x,y)=>dot(x+3,y+4.5,10,'#11160fc4'))
  each('c',(i,x,y)=>dot(x,y,9,'#4b443a'))
  each('c',(i,x,y)=>{
    const a=i%80,b=Math.floor(i/80)
    const light=Math.max(-1,Math.min(1,(high(a+1,b)-high(a-1,b)+high(a,b+1)-high(a,b-1))*.085+roll(i,36)*.7-.35))
    const tone=[134,123,107].map((v,k)=>Math.round(light>0?v+([205,195,174][k]-v)*light:v+(v-[66,59,51][k])*light))
    c.fillStyle='rgb('+tone+')'
    c.beginPath()
    for(let k=0;k<6;k++){
      const turn=k*1.047+roll(i,40+k)*.7,r=5.2+roll(i,50+k)*4.6
      c.lineTo(x+Math.cos(turn)*r,y+Math.sin(turn)*r)
    }
    c.fill()
  })
}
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
  heights(c,tiles,dot)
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
    '<button class="rp-view">Timeline '+I('ChevronRight')+'</button></div>'+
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
  graphs.onclick=()=>{view.moment=view.focus.end;open('Timeline')}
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
      (r.online?'Multiplayer':'Skirmish')+' · '+esc(matchTypes[r.g.format])+
      (r.network.length?' · Match #'+r.network[0].match_id:'')+'</small></span>'+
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
// The sidebar belongs to this viewer only. Archived games contain match events
// but no messages. An eliminated player sees only their own events until the end.
function matchLog(side,view,formatTime,open,chat){
  const events=[]
  for(const {player:p,u} of view.rows){
    for(const event of u.events){
      if(!['age','out','site','relic'].includes(event.kind))continue
      const label=event.kind==='age'?'reached Age '+roman[ageFor[event.type]]:
        event.kind==='out'?'was eliminated':event.kind==='site'?'captured a sacred site':'secured a Bud Light'
      events.push({tick:event.tick,p,html:'<strong '+accent(p)+'>'+esc(p.name)+'</strong> '+label})
    }
  }
  for(const fight of view.major)events.push({tick:fight.start,fight,
    html:'<strong>'+locationName(fight)+' battle</strong> · '+fight.size+' lost'})
  events.sort((a,b)=>a.tick-b.tick)
  side.innerHTML='<div class="rp-side-head"><h3>Match log</h3>'+ (chat?'<button aria-pressed="false">Chat</button>':'')+'</div>'+
    '<div class="rp-log">'+events.map(({tick,html},i)=>'<button data-index="'+i+'"><time>'+formatTime(tick)+
    '</time><span>'+html+'</span></button>').join('')+'</div>'+
    (chat?'<div class="rp-chat" hidden>'+chat+'</div>':'')
  const log=side.querySelector('.rp-log')
  if(!events.length)log.innerHTML='<p>No age changes, battles or eliminations recorded.</p>'
  log.onclick=e=>{
    const button=e.target.closest('[data-index]')
    if(!button)return
    const {fight,tick,p}=events[button.dataset.index]
    view.focus=fight
    view.moment=tick
    if(p)view.hidden.delete(p.id)
    open(fight?'Battles':'Timeline')
  }
  if(chat){
    const toggle=side.querySelector('.rp-side-head button'),history=side.querySelector('.rp-chat')
    toggle.onclick=()=>{
      log.hidden=!log.hidden
      history.hidden=!log.hidden
      toggle.setAttribute('aria-pressed',String(log.hidden))
      if(log.hidden)history.scrollTop=history.scrollHeight
    }
  }
}

export function showReport({g,p,lineup,won,teams,title,subtitle,watch,session,button,resume,retry,leave,results,formatTime,
  stored=false,points=timeline(g),rows,field=battleReport(g),network}){
  const end=g.winner!==null,players=stored?rows.map(row=>row.player):reportPlayers(g,p,lineup)
  rows??=players.map(player=>({player,u:{...points.at(-1).rows[player.id],...counters(player)}}))
  rows=rows.map(({player,u})=>({player,u:{...u,...scoreBreakdown(player,u),
    maxArmy:Math.max(...points.map(t=>t.rows[player.id].army)),
    maxWorkers:Math.max(...points.map(t=>t.rows[player.id].workers))}}))
  const fights=field?.fights||[]
  const view={metric:'pop',fights,rows,hidden:new Set(),milestones:p.id,ages:true,showFights:true,defeats:true,
    major:[...fights].sort((a,b)=>b.size-a.size).slice(0,6)}
  const failed=!stored&&saveReport(g,p,!!session,points)===false
  const pendingNetwork=!stored&&end&&session?.networkReports&&loadNetworkReport(g,()=>session.networkReports())
  const pages=pendingNetwork||network?.length?[...sections,'Network']:sections
  const identity=player=>'<div class="rp-player" title="'+esc(player.name+' · '+clans[player.faction].name)+'">'+badge(player.faction)+'<div><strong>'+
    esc(player.name)+(player.id===p.id&&!/^you$/i.test(player.name)?' (you)':'')+
    (won(player)?'<span title="Winner" aria-label="Winner">'+I('Crown')+'</span>':'')+'</strong><small>'+
    esc(clans[player.faction].name)+(player.bot?' · Bot':'')+'</small></div></div>'
  showModal('<style>'+reportStyle+'</style><section class="rp" aria-labelledby="rp-title">'+
    '<header><h2 id="rp-title" tabindex="-1">'+title+'</h2>'+
    '<div class="rp-nav" role="group" aria-label="Battle reports">'+pages.map(name=>
      '<button type="button">'+name+'</button>').join('')+'</div>'+
    '<div class="rp-stamp">'+esc(maps[g.map])+' · '+esc(matchTypes[g.format]||'Free-for-all')+'<time>'+formatTime(g.tick)+'</time></div></header>'+
    (!end?'<p class="rp-caption">Your results so far. All players’ stats unlock when the battle ends.</p>':'')+
    (failed?'<p class="rp-caption">Browser storage is unavailable. This report was not saved.</p>':'')+
    '<div class="rp-frame"><div id="rp-body"></div><aside aria-label="Match log"></aside></div>'+
    '<footer>'+(!session&&!stored?button('again','Play again','RotateCcw',watch?'outline':'gold'):'')+
    button('exit','Main menu','LogOut')+(stored?button('spectate','Match history','ChevronLeft','gold'):
      button('spectate',end?'View map':'Spectate','Eye',watch?'gold':'outline'))+
    (field?button('rp-map','Battle map','MapPinned'):'')+
    button('final-deeds','Clan deeds · '+deedCount(p)+'/3','ShieldCheck')+'</footer></section>',resume,true)
  const panel=dialog.querySelector('#rp-body'),side=dialog.querySelector('.rp-frame aside')
  const tabs=[...dialog.querySelectorAll('.rp-nav button')]
  const mapButton=dialog.querySelector('#rp-map')
  const render=section=>{
    view.dispose?.()
    panel.onclick=null
    side.hidden=section==='Battles'||section==='Network'
    panel.dataset.section=section
    mapButton?.setAttribute('aria-pressed',String(section==='Battles'))
    tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.textContent===section)))
    if(section==='Progression')progress(panel,rows,identity,formatTime,view,render)
    else if(section==='Timeline')chart(panel,players,points,formatTime,view,render)
    else if(section==='Battles')battles(panel,players,points,field,g.map,formatTime,view,render)
    else if(section==='Statistics')statistics(panel,rows,identity,teams,view,formatTime)
    else if(section==='Network')networkView(panel,players,identity,network)
    else{
      const columns={Score:'total',Age:player=>roman[player.age],'Peak pop.':'peak','Units trained':'units',
        'Units killed':'kills','Units lost':'lost','Buildings built':'completed','Gathered':'gathered'}
      panel.innerHTML=table(rows,identity,columns,{teams})+'<div class="rp-mini"></div>'
      chart(panel.querySelector('.rp-mini'),players,points,formatTime,view,render,true)
    }
    panel.scrollTop=0
    panel.parentElement.scrollTop=0
  }
  matchLog(side,view,formatTime,render,session&&end?matchMessages(session):'')
  side.querySelector('.rp-log').insertAdjacentHTML('afterbegin','<p class="rp-ending">'+
    (stored&&end&&g.winner>=0?I('Crown')+' '+(teams?'Team '+players.find(won).team:esc(players.find(won).name))+' won.<br>':'')+subtitle+'</p>')
  tabs.forEach(b=>b.onclick=()=>render(b.textContent))
  if(mapButton)mapButton.onclick=()=>render('Battles')
  render('Overview')
  if(pendingNetwork)pendingNetwork.then(data=>{
    network=data
    if(panel.isConnected&&panel.dataset.section==='Network')networkView(panel,players,identity,network)
  })
  dialog.querySelector('#rp-title').focus({preventScroll:true})
  const finish=fn=>()=>{view.dispose?.();fn()}
  dialog.querySelector('#final-deeds').onclick=finish(()=>showDeeds(p,results,'Results',!!session&&!end))
  dialog.querySelector('#exit').onclick=finish(leave)
  if(!session&&!stored)dialog.querySelector('#again').onclick=finish(retry)
  dialog.querySelector('#spectate').onclick=finish(resume)
}
