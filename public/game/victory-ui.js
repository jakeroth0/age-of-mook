// Show only public race data. A rival's Monument stays hidden until scouted.
import {I,esc,dialog,showModal,notice,sfx} from './common.js'
import {objectivesStatus} from './objectives.js'
import {siteCount} from './sites.js'

const clock=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':')
const goal=kind=>kind==='sites'?'Sacred Sites':'Monument'
const label=(g,u)=>g.format==='ffa'?u.name:'Team '+u.team

export function victoryText(g,p){
  if(!g.objectives)return ''
  if(g.winner===-1&&g.races?.length)return 'Rival sides completed their objectives at the same time.'
  if(g.winner===null||g.winner<0||!g.victoryKind)return ''
  const u=g.players[g.winner]
  const side=g.format==='ffa'&&p.id===u.id?'You':esc(label(g,u))
  return side+(g.victoryKind==='sites'?' held all three Sacred Sites':' defended a Monument')+' for two minutes.'
}

export function victoryTracker(g,p,button,interrupt,resume,online,center){
  if(!g.objectives)return ()=>{}
  let stamp='',previous=new Set()
  let owners=g.sites.map(s=>s.owner)
  const owner=row=>g.players[row.pid]
  const raceLabel=row=>label(g,owner(row))+' · '+goal(row.kind)
  button.onclick=()=>{
    interrupt()
    showModal('<div class="victory-details"><h2>Open victory</h2><p class="summary">'+
      (online?'The match continues while you read.':'Battle paused.')+'</p><div id="objectives-list"></div>'+
      '<h3>'+I('Castle')+' Conquest</h3><p>Destroy all rival Town Centers. Protect your own to stay in the fight.</p>'+
      '<h3>'+I('Trophy')+' Sacred Sites</h3><p>Hold all three sites as a team for two minutes. An empty-handed monk claims a neutral circle in five seconds and can then leave.</p>'+
      '<p>Troops or monks can neutralize a rival site in five uncontested seconds to reset the timer. Bud Light relics earn gold only.</p>'+
      '<h3>'+I('Crown')+' Monument</h3><p>In Age III, select villagers and choose Monument from Age III or Defense. Defend it for two minutes after completion. Each has its own timer.</p></div>',resume)
    stamp=''
    update()
  }
  function update(){
    const rows=objectivesStatus(g),lead=rows[0],held=siteCount(g,p)
    const key=[held,...g.sites.map(s=>s.owner),...rows.map(r=>r.pid+r.kind+r.remaining)].join('/')
    if(stamp===key)return
    stamp=key
    const names=new Set(rows.map(row=>owner(row).team+'-'+row.kind))
    const started=rows.find(row=>!previous.has(owner(row).team+'-'+row.kind))
    const changed=g.sites.findIndex((s,i)=>s.owner!==owners[i])
    owners=g.sites.map(s=>s.owner)
    if(started&&g.winner===null){
      notice(raceLabel(started)+' · '+clock(started.remaining)+' to victory',3700)
      sfx(owner(started).team===p.team?'ready':'alert')
    }else if(previous.size>names.size&&g.winner===null)notice('Victory countdown interrupted.')
    else if(changed>=0&&g.winner===null){
      const side=g.players[owners[changed]]
      const who=side?.team===p.team?'Your side':side&&label(g,side)
      notice('Sacred Site '+(changed+1)+' · '+(who?who+' took control':'Neutral'))
    }
    previous=names
    button.classList.toggle('urgent',!!lead&&owner(lead).team!==p.team)
    button.classList.toggle('leading',!!lead&&owner(lead).team===p.team)
    const team=lead&&owner(lead).team===p.team?'Your side':lead?label(g,owner(lead)):''
    button.setAttribute('aria-label','Open victory objectives, '+(lead?raceLabel(lead)+' '+clock(lead.remaining):held+' of 3 Sacred Sites'))
    button.innerHTML=I('Trophy')+(lead?'<em>'+esc(team)+'</em>':'')+'<span>'+(lead?goal(lead.kind):'Sacred Sites')+'</span><b>'+
      (lead?clock(lead.remaining):held+'/3')+'</b>'+(rows.length>1?'<small>+'+(rows.length-1)+'</small>':'')
    const detail=dialog.querySelector('#objectives-list')
    if(!detail)return
    const focus=detail.contains(document.activeElement)&&document.activeElement.dataset.site
    detail.innerHTML='<p>Your side holds '+held+' of 3 Sacred Sites. Select a site to view it.</p>'+g.sites.map((s,i)=>{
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
