import {$,app,badge,clans,dialog,fullControl,guide,hideModal,I,sfx,soundControl} from './common.js'
import {roster} from './roster.js'
import {menuNavigation,openSettings} from './settings.js'

const pages={
  home:[
    ['solo','Swords','Single Player'],
    ['multi','UsersRound','Multiplayer'],
    ['learn','BookOpen','Learn'],
    ['history','Clock3','Match History'],
    ['settings','Settings','Settings']
  ],
  // A phone also gets the hands-on tutorial. A mouse goes straight to the book.
  learn:[
    ['tutorial','Pointer','Play the Tutorial','Hands on. About two minutes.'],
    ['guide','BookOpen','How to Play','Rules, controls and clans.']
  ],
  solo:[
    ['skirmish','Swords','Skirmish','Face the AI, alone or on a team.'],
    ['practice','Hammer','Sandbox','Place armies and control the clock.']
  ],
  multi:[
    ['team','UsersRound','Friends vs Computers','Team up online against AI rivals.'],
    ['host','Swords','Custom Game','Create a room for up to six players.'],
    ['join','Link','Join by Code','Enter a six-character room code.']
  ]
}

const welcome=['tutorial','Pointer','New here?','Learn the basics · 2 min']
export function frontMenu({page,focus,current,color,setup,touch=false,fresh=false}){
  const back=()=>{sfx('cancel');draw('home',page)}
  const actions={
    solo:()=>draw('solo'),multi:()=>draw('multi'),back,
    learn:()=>touch?draw('learn'):guide(),guide:()=>guide(),settings:openSettings,
    history:async()=>{
      const {showHistory}=await import('./results.js')
      if(panel.isConnected&&!dialog.open)showHistory()
    }
  }
  app.innerHTML='<div class="hall front-hall">'+
    '<div class="front-tools">'+soundControl()+fullControl()+
      '<button id="front-clan" aria-haspopup="dialog">'+badge(current)+'<span>'+clans[current].name+'<small>Clan roster</small></span></button></div>'+
    '<div class="front-panel">'+
      '<h1 aria-label="Age of Mook"><span>Age <em>of</em></span><strong>Mook</strong></h1>'+
      '<nav aria-label="Main menu" class="front-nav"></nav></div></div>'
  const panel=$('.front-hall'),nav=$('.front-nav')
  menuNavigation(nav,'[data-front]')
  $('#front-clan').onclick=()=>roster(current,hideModal,false,color)
  function draw(next,target){
    page=next
    const title=pages.home.find(([id])=>id===page)?.[2]
    nav.setAttribute('aria-label',title||'Main menu')
    const items=fresh&&page==='home'?[welcome,...pages.home]:pages[page]
    nav.innerHTML=(title?'<h2>'+title+'</h2>':'')+items.map(([id,icon,label,hint])=>
      '<button data-front="'+id+'"'+(id===welcome[0]&&page==='home'?' class="welcome"':'')+(hint?' aria-label="'+label+'" aria-describedby="hint-'+id+'"':'')+'>'+
      I(icon)+'<span>'+label+(hint?'<small id="hint-'+id+'">'+hint+'</small>':'')+'</span></button>'
    ).join('')+(title?'<button data-front="back" aria-keyshortcuts="Escape"><kbd aria-hidden="true">Esc</kbd>Back</button>':'')
    const rows=Array.from(nav.querySelectorAll('button'))
    function select(row){
      for(const b of rows)b.classList.toggle('highlight',b===row)
    }
    for(const row of rows){
      const id=row.dataset.front
      row.onfocus=()=>select(row)
      row.onpointerenter=()=>select(row)
      row.onclick=()=>{
        if(id!=='back')sfx('select')
        if(actions[id])actions[id]()
        else setup(id)
      }
    }
    nav.onpointerleave=()=>select(rows.includes(document.activeElement)?document.activeElement:rows[0])
    panel.onpointerdown=e=>{if(!e.target.closest('button'))e.preventDefault()}
    panel.onkeydown=e=>{
      if(e.defaultPrevented||e.altKey||e.ctrlKey||e.metaKey||dialog.open)return
      if((e.key==='Escape'||e.key==='ArrowLeft')&&title){
        e.preventDefault()
        if(!e.repeat)back()
        return
      }
      if(e.key==='ArrowRight'&&pages[e.target.dataset.front]){
        e.preventDefault()
        if(!e.repeat)e.target.click()
      }else if(e.key==='Enter'&&e.repeat)e.preventDefault()
    }
    const first=rows.find(row=>row.dataset.front===target)||rows[0]
    first.focus({preventScroll:true})
  }
  draw(page,focus)
}
