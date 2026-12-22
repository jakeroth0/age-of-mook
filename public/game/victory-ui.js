// Show only public race data. A rival's Monument stays hidden until scouted.
import {I,esc,dialog,showModal,notice,sfx} from './common.js'
import {objectivesStatus} from './objectives.js'
import {siteCount,siteGold} from './sites.js'
import {conquestSite} from './landmarks.js'

const clock=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':')
const goal=kind=>kind==='sites'?'Sacred Sites':'Monument'
const label=(g,u)=>g.format==='ffa'?u.name:g.format==='coop'?u.bot?'The computers':'Your team':'Team '+u.team

// The small silhouettes remain readable against the battlefield at 17px.
const marks={
  conquest:'M4 21V10L2 8V3H6V6H10V3H14V6H18V3H22V8L20 10V21H15V17A3 3 0 0 0 9 17V21ZM4 11H20',
  monument:'M2 21H22M5 20V17H19V20M8 17L9 6L12 2L15 6L16 17M9 6H15M12 10V14',
  sites:'M12 2L16 8L12 14L8 8ZM12 14V18M7 13C0 14 0 20 12 21C24 20 24 14 17 13M3 7H5M19 7H21'
}
function objective(kind,name,value,tip,side='',dots=''){
  const icon='<svg aria-hidden="true" viewBox="0 0 24 24"><path d="'+marks[kind]+'"/></svg>'
  return '<span class="victory-row '+side+'" data-tip="'+esc(tip)+'"><small>'+(kind==='conquest'?'':'OR')+'</small>'+
    icon+'<span>'+name+'</span>'+dots+'<b>'+value+'</b></span>'
}

// The compact layout keeps the original single summary and countdown.
export const victoryStyle=`
#victory-clock .victory-goals,#victory-clock.conquest-only{display:none}
@media(min-width:1000px) and (min-height:610px){
  .battle .fieldview #victory-clock{
    display:block;position:absolute;left:0;top:5px;transform:none;width:264px;max-width:none;
    padding:2px 0;box-shadow:none;border:0;border-radius:0;text-align:left;
    font:700 13px/1.1 'DM Sans',sans-serif;color:#fff8e7;text-shadow:0 1px 3px #03101e;
    background:linear-gradient(90deg,#07192bf0,#10243cd9 64%,#10243cba 88%,transparent);
  }
  .battle .fieldview #victory-clock>:not(.victory-goals){display:none}
  #victory-clock .victory-goals{display:block}
  #victory-clock .victory-row{
    display:flex;align-items:center;gap:5px;padding:0 25px 0 5px;height:24px;
  }
  #victory-clock .victory-row+.victory-row{border-top:1px solid transparent;border-image:linear-gradient(90deg,transparent,#dab97548 25%,#dab97525 78%,transparent) 1}
  #victory-clock .victory-row:hover{background:linear-gradient(90deg,#a4bee923,transparent)}
  #victory-clock .victory-row small{color:#d8bc87;width:16px;flex:none;font-size:10px;text-align:center}
  #victory-clock .victory-row svg{width:17px;height:17px;fill:#e4bf741c;stroke:#eaca8c;stroke-width:1.75;stroke-linejoin:round;stroke-linecap:round}
  #victory-clock .victory-row b{margin-left:auto;font-size:12px;color:#e6d3aa}
  #victory-clock .victory-row.rival b{color:#ffb09f}
  #victory-clock .victory-row.friendly b{color:#a4ecc5}
  #victory-clock .site-owners{display:flex;gap:2px;align-items:center;flex:none}
  #victory-clock .site-owners i{height:7px;width:7px;border-radius:50%;border:1px solid #e1d9b9bc;background:var(--owner,#081321)}
  #victory-clock:not(.conquest-only)~#production-list{top:88px;max-height:calc(100% - 106px)}
}
`

export function victoryText(g,p){
  if(!g.objectives)return ''
  if(g.winner===-1&&g.races?.length)return 'Rival sides completed their objectives at the same time.'
  if(g.winner===null||g.winner<0||!g.victoryKind)return ''
  const u=g.players[g.winner]
  const side=g.format==='ffa'&&p.id===u.id?'You':esc(label(g,u))
  return side+(g.victoryKind==='sites'?' held all three Sacred Sites':' defended a Monument')+' for two minutes.'
}

export function victoryTracker(g,p,button,interrupt,resume,online,center){
  if(!button)return ()=>{}
  const sites=g.sites||[],rivals=g.players.filter(u=>u.team!==p.team)
  const conquest=g.landmarks?
    'Destroy each rival’s Town Center and all their completed age landmarks. Keep at least one of yours standing. Foundations do not count.':
    'Destroy all rival Town Centers. Protect your own to stay in the fight.'
  button.classList.toggle('conquest-only',!g.objectives)
  let stamp='',previous=new Set(),standing=0
  let owners=sites.map(s=>s.owner)
  const owner=row=>g.players[row.pid]
  const raceLabel=row=>label(g,owner(row))+' · '+goal(row.kind)
  function goals(rows,held,defeated,stage,tip){
    let html=objective('conquest',g.landmarks?'Landmarks':'Conquest',defeated+' / '+rivals.length+' defeated',tip)
    if(g.objectives){
      const dots='<span class="site-owners">'+sites.map(s=>{
        const u=g.players[s.owner]
        return u?'<i style="--owner:'+esc(u.color)+'"></i>':'<i></i>'
      }).join('')+'</span>'
      // objectivesStatus lists the first deadline first. Every active
      // countdown remains accessible in the full objectives dialog.
      for(const kind of ['monument','sites']){
        const row=rows.find(r=>r.kind===kind),friendly=row&&owner(row).team===p.team
        const value=row?(friendly?'Ours ':'Rival ')+clock(row.remaining):kind==='sites'?held+' / 3':stage
        const tip=row?raceLabel(row)+' · Hold for two minutes to win. Click for all countdowns.':
          kind==='sites'?'Claim Sacred Sites with monks. Each pays '+siteGold+' gold per second. Hold all three for two minutes to win.':
          'Build a Monument in Age III and defend it for two minutes.'
        html+=objective(kind,goal(kind),value,tip,row?(friendly?'friendly':'rival'):'',kind==='sites'?dots:'')
      }
    }
    return '<span class="victory-goals">'+html+'</span>'
  }
  button.onclick=()=>{
    interrupt()
    showModal('<div class="victory-details"><h2>'+(g.objectives?'Open victory':'Conquest')+'</h2><p class="summary">'+
      (online?'The match continues while you read.':'Battle paused.')+'</p><div id="objectives-list"></div>'+
      '<h3>'+I('Castle')+' '+(g.landmarks?'Landmarks':g.objectives?'Conquest':'Town Centers')+'</h3><p>'+conquest+'</p>'+
      (g.objectives?
      '<h3>'+I('Trophy')+' Sacred Sites</h3><p>Hold all three sites as a team for two minutes to win. An empty-handed monk claims a neutral circle in five seconds and can then leave. <b>Every site you own pays '+siteGold+' gold per second.</b></p>'+
      '<p>Troops or monks can neutralize a rival site in five uncontested seconds to reset the timer. Bud Light relics earn gold only.</p>'+
      '<h3>'+I('Crown')+' Monument</h3><p>In Age III, select villagers and choose Monument from Age III or Defense. Defend it for two minutes after completion. Each has its own timer.</p>':'')+'</div>',resume)
    stamp=''
    update()
  }
  function update(){
    const rows=objectivesStatus(g),lead=rows[0],held=g.objectives?siteCount(g,p):0
    const defeated=rivals.filter(u=>u.dead).length
    // Never report the count or position of a rival's hidden landmarks.
    let count=0
    if(g.landmarks)for(const b of g.entities)if(b.p===p.id&&b.hp>0&&conquestSite(g,b))count++
    const own=g.objectives&&p.monument?g.ids[p.monument]:null
    const stage=own?.progress<1?Math.floor(100*own.progress)+'%':p.age<3?'Age III':'0 / 1'
    const key=[defeated,count,stage,held,...sites.map(s=>s.owner),...rows.map(r=>r.pid+r.kind+r.remaining)].join('/')
    if(stamp===key)return
    stamp=key
    const defense=g.landmarks?'Your landmarks standing · '+count:''
    const tip=defense?defense+'. '+conquest:conquest
    if(!g.objectives)button.dataset.tip=tip
    const names=new Set(rows.map(row=>owner(row).team+'-'+row.kind))
    const started=rows.find(row=>!previous.has(owner(row).team+'-'+row.kind))
    const changed=sites.findIndex((s,i)=>s.owner!==owners[i])
    owners=sites.map(s=>s.owner)
    if(count<standing&&count>0&&g.winner===null){
      notice(count===1?'Defend your last landmark!':'Landmark lost. You have '+count+' left.',3700)
      sfx('alert')
    }else if(started&&g.winner===null){
      notice(raceLabel(started)+' · '+clock(started.remaining)+' to victory',3700)
      sfx(owner(started).team===p.team?'ready':'alert')
    }else if(previous.size>names.size&&g.winner===null)notice('Victory countdown interrupted.')
    else if(changed>=0&&g.winner===null){
      const side=g.players[owners[changed]]
      const who=side?.team===p.team?'Your side':side&&label(g,side)
      notice('Sacred Site '+(changed+1)+' · '+(who?who+' took control':'Neutral'))
    }
    standing=count
    previous=names
    button.classList.toggle('urgent',!!lead&&owner(lead).team!==p.team)
    button.classList.toggle('leading',!!lead&&owner(lead).team===p.team)
    const team=lead&&owner(lead).team===p.team?'Your side':lead?label(g,owner(lead)):''
    const progress=defeated+' of '+rivals.length+(rivals.length===1?' rival':' rivals')+' defeated'
    const accessible=['Open victory objectives',progress]
    if(defense)accessible.push(defense)
    if(g.objectives)accessible.push(held+' of 3 Sacred Sites',...rows.map(row=>raceLabel(row)+' '+clock(row.remaining)))
    button.setAttribute('aria-label',accessible.join(', '))
    const compact=g.objectives?I('Trophy')+(lead?'<em>'+esc(team)+'</em>':'')+'<span>'+(lead?goal(lead.kind):'Sacred Sites')+'</span><b>'+
      (lead?clock(lead.remaining):held+'/3')+'</b>'+(rows.length>1?'<small>+'+(rows.length-1)+'</small>':''):''
    button.innerHTML=compact+goals(rows,held,defeated,stage,tip)
    const detail=dialog.querySelector('#objectives-list')
    if(!detail)return
    if(!g.objectives){detail.textContent=defense?progress+'. '+defense:progress;return}
    const focus=detail.contains(document.activeElement)&&document.activeElement.dataset.site
    detail.innerHTML=(defense?'<p>'+defense+'</p>':'')+'<p>Your side holds '+held+' of 3 Sacred Sites. Select a site to view it.</p>'+g.sites.map((s,i)=>{
      const player=g.players[s.owner]
      return '<button type="button" data-site="'+i+'" style="--player:'+(player?.color||'#baa477')+'"><b>Site '+(i+1)+'</b><strong>'+esc(player?label(g,player):'Neutral')+'</strong>'+I('ChevronRight')+'</button>'
    }).join('')+rows.map(row=>
      '<div style="--player:'+owner(row).color+'"><b>'+esc(raceLabel(row))+'</b><strong>'+clock(row.remaining)+'</strong></div>').join('')
    for(const jump of detail.querySelectorAll('button[data-site]')){
      if(focus===jump.dataset.site)jump.focus({preventScroll:true})
      jump.onclick=()=>{
        const s=g.sites[Number(jump.dataset.site)]
        resume()
        center(s.x,s.y)
      }
    }
  }
  return update
}
