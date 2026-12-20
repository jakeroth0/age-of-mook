// Show only public race data. A rival's Monument stays hidden until scouted.
import {I,esc,dialog,showModal,notice,sfx} from './common.js'
import {objectivesStatus} from './objectives.js'

const clock=n=>[Math.floor(n/60),n%60].map(v=>String(v).padStart(2,'0')).join(':')
const goal=kind=>kind==='relics'?'Relics':'Monument'
const label=(g,u)=>g.format==='ffa'?u.name:'Team '+u.team

export function victoryText(g,p){
  if(!g.objectives)return ''
  if(g.winner===-1&&g.races?.length)return 'Rival sides completed their objectives at the same time.'
  if(g.winner===null||g.winner<0||!g.victoryKind)return ''
  const u=g.players[g.winner]
  const side=g.format==='ffa'&&p.id===u.id?'You':esc(label(g,u))
  return side+(g.victoryKind==='relics'?' held three relics':' defended a Monument')+' for two minutes.'
}

export function victoryTracker(g,p,button,interrupt,resume,online){
  if(!g.objectives)return ()=>{}
  let stamp='',previous=new Set()
  const relics=()=>g.players.reduce((n,player)=>n+(!player.dead&&player.team===p.team?player.relics:0),0)
  const owner=row=>g.players[row.pid]
  const raceLabel=row=>label(g,owner(row))+' · '+goal(row.kind)
  button.onclick=()=>{
    interrupt()
    showModal('<div class="victory-details"><h2>Open victory</h2><p class="summary">'+
      (online?'The match continues while you read.':'Battle paused.')+'</p><div id="objectives-list"></div>'+
      '<h3>'+I('Castle')+' Conquest</h3><p>Destroy all rival Town Centers. Protect your own to stay in the fight.</p>'+
      '<h3>'+I('Trophy')+' Relics</h3><p>Hold at least three of the five relics for two minutes. Your allies’ relics count too. Send monks to bring them to a Town Center or monastery. Destroy a rival’s store to free the relics inside.</p>'+
      '<h3>'+I('Crown')+' Monument</h3><p>In Age IV, select villagers and choose Defense, then Monument. Protect the completed building for two minutes. Each allied Monument keeps its own countdown. Only the oldest appears here.</p></div>',resume)
    stamp=''
    update()
  }
  function update(){
    const rows=objectivesStatus(g),lead=rows[0],held=relics()
    const key=[held,...rows.map(r=>r.pid+r.kind+r.remaining)].join('/')
    if(stamp===key)return
    stamp=key
    const names=new Set(rows.map(row=>owner(row).team+'-'+row.kind))
    const started=rows.find(row=>!previous.has(owner(row).team+'-'+row.kind))
    if(started&&g.winner===null){
      notice(raceLabel(started)+' · '+clock(started.remaining)+' to victory',3700)
      sfx(owner(started).team===p.team?'ready':'alert')
    }else if(previous.size>names.size&&g.winner===null)notice('Victory countdown interrupted.')
    previous=names
    button.classList.toggle('urgent',!!lead&&owner(lead).team!==p.team)
    button.classList.toggle('leading',!!lead&&owner(lead).team===p.team)
    const team=lead&&owner(lead).team===p.team?'Your side':lead?label(g,owner(lead)):''
    button.setAttribute('aria-label','Open victory objectives, '+(lead?raceLabel(lead)+' '+clock(lead.remaining):held+' of 3 relics'))
    button.innerHTML=I('Trophy')+(lead?'<em>'+esc(team)+'</em>':'')+'<span>'+(lead?goal(lead.kind):'Relics')+'</span><b>'+
      (lead?clock(lead.remaining):held+'/3')+'</b>'+(rows.length>1?'<small>+'+(rows.length-1)+'</small>':'')
    const detail=dialog.querySelector('#objectives-list')
    if(!detail)return
    detail.innerHTML='<p>Your side holds '+held+' of 5 relics.</p>'+rows.map(row=>
      '<div style="--player:'+owner(row).color+'"><b>'+esc(raceLabel(row))+'</b><strong>'+clock(row.remaining)+'</strong></div>').join('')
  }
  return update
}
