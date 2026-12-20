// Both command panels and the handbook issue the same orders. No direct
// mutation of gameplay state, even during a paused solo skirmish.
import {showModal,dialog,I,clans,badge,esc} from './common.js'
import {PATHS,RESEARCH} from './paths.js'
import {TYPES,cost,statsFor} from './sim.js'
import {researchError,hasPath} from './progression.js'
import {cameo} from './roster.js'
import {isLandmark,landmarkType,landmarkChoices} from './landmarks.js'
import {davisRank,davisRanks,davisTaxes} from './davis.js'

const roman=['','I','II','III','IV']
const next=[null,null,'age','age3','age4']
const icons={food:'Wheat',wood:'Logs',stone:'Mountain',gold:'Coins',armor:'Shield',plates:'ShieldCheck',speed:'Timer',tower:'Castle',siege:'Target',archer:'BowArrow',ranged:'BowArrow',melee:'Swords',spear:'Sword',rider:'Flag'}
const unlocks=[
  '', '',
  'Guards, rams, Blacksmith, Workshop, Market, Monastery and stone defenses',
  'Castles, crossbows and elite training. Military damage +25% and trade +50%.',
  'University, field drills and advanced siege research'
]
const schools=['barracks','range','stable','workshop','blacksmith','university','mill','mine','lumber','market']
const effects={
  speed:'Training and research finish sooner.',tower:'Affects Town Centers, towers and castles.',
  plates:'Reduces incoming ranged damage to troops.',armor:'Reduces incoming melee damage to troops.',
  melee:'Affects spearmen, guards and riders.',ranged:'Affects archers and crossbows.'
}
const full=(p,key)=>Object.entries(cost(p,key)).filter(([,v])=>v>0)
const affordable=(p,key)=>full(p,key).every(([r,v])=>p[r]>=v)
const price=(p,key)=>full(p,key).map(([r,v])=>'<span title="'+r+'" class="'+(p[r]<v?'tt-low':'')+'">'+I(icons[r])+v+'</span>').join('')+
  '<span title="'+(isLandmark(key)?'Build time with one villager':'Base duration')+'">'+I('Clock3')+statsFor(p,key).time/10+'s</span>'
const reason=(p,key)=>'Need '+full(p,key).filter(([r,v])=>p[r]<v).map(([r,v])=>(v-p[r])+' '+r).join(' and ')
const tab=(id,label,active)=>'<button type="button" data-page="'+id+'" aria-pressed="'+active+'">'+label+'</button>'

export function openTree({g,pid,building,send,close,online,placeLandmark}){
  const p=g.players[pid]
  const owned=type=>g.entities.filter(b=>b.type===type&&b.p===pid&&b.hp>0&&b.progress===1)
  const selectedSite=type=>owned(type).sort((a,b)=>Number(a.queue.length>=6)-Number(b.queue.length>=6)||Number(b===building)-Number(a===building)||a.queue.length-b.queue.length||a.id-b.id)[0]
  const sites=new Set(schools)
  let school=sites.has(building?.type)?building.type:'barracks'
  let page=sites.has(building?.type)?'research':'ages'
  const schoolTech=k=>Object.entries(RESEARCH).filter(([,spec])=>spec.building===k&&(!spec.faction||(spec.faction===p.faction&&hasPath(p,spec.age,spec.branch))))
  let timer
  function finish(){clearInterval(timer);close()}
  showModal('<div class="tt-tree"><div class="book-title">'+badge(p.faction)+'<div><small>'+esc(clans[p.faction].name)+' &nbsp; / &nbsp; Age '+roman[p.age]+'</small><h2>Clan council</h2></div></div><div class="tt-money"></div><div class="tt-nav"></div><div class="tt-content"></div><div class="tt-foot">'+(online?'Live match · The battle continues while you choose.':'Paused · Queue an order or close to resume.')+'</div></div>',finish)
  const root=dialog.querySelector('.tt-tree')
  const content=root.querySelector('.tt-content')
  const nav=root.querySelector('.tt-nav')
  function landmarkPanel(){
    const davis=p.faction==='davis',rank=davis?davisRank(p):0
    const options=landmarkChoices(g,p)
    const builders=g.entities.some(e=>e.p===pid&&e.type==='worker'&&e.hp>0)
    const projects=g.entities.filter(b=>b.p===pid&&isLandmark(b.type)&&b.progress<1&&b.hp>0)
    const intro=davis?'<p class="tt-hint"><b>'+esc(davisRanks[rank].name)+'</b> · '+davisTaxes(g,p)+' Medals / 10s · '+
      (rank<3?'Next pair earns '+esc(davisRanks[rank+1].name)+' · '+esc(davisRanks[rank+1].bonus):'All three pairs complete')+'</p>':''
    return intro+'<div class="tt-ages">'+[2,3,4].map(n=>{
      const due=p.age===n-1,done=p.age>=n
      const available=[0,1].some(i=>options.includes(landmarkType(n,i)))
      const busy=projects.find(b=>[0,1].some(i=>b.type===landmarkType(n,i)))
      const status=busy?'Building · '+Math.floor(busy.progress*100)+'%':done?(available?'Pair available':'Established'):due?'Choose a landmark':'Requires Age '+roman[n-1]
      return '<section class="tt-era '+(due?'tt-focus':'')+'"><div class="tt-era-head"><small>'+status+'</small><h3>Age '+roman[n]+'</h3></div><div class="tt-price">'+
        (busy?I('Hammer')+' Paid':done&&!available?I('Check')+' Complete':price(p,landmarkType(n,0)))+'</div>'+PATHS[p.faction][n].map((opt,i)=>{
          const key=landmarkType(n,i),extra=RESEARCH[opt.unlock]
          const placed=busy?.type===key,chosen=done&&hasPath(p,n,i)
          const valid=options.includes(key)&&builders&&affordable(p,key)
          const message=placed?'Under construction':chosen?'Completed':!options.includes(key)?(busy?'Building other path':done?'Closed':'Locked'):
            !builders?'Train a villager':!affordable(p,key)?reason(p,key):done?'Place second landmark':'Place landmark'
          return (i?'<div class="tt-or">'+(davis&&done?'and':'or')+'</div>':'')+
            '<button class="tt-choice '+(chosen||placed?'tt-picked':'')+'" data-landmark="'+key+'" '+(valid?'':'disabled')+' title="'+esc(extra.name+' · '+extra.desc)+'">'+
            '<b>'+I(icons[opt.effect])+esc(opt.name)+'</b><span>'+esc(opt.desc)+'</span><span class="tt-unlock">'+I('Plus')+esc(extra.name)+' · '+TYPES[extra.building].name+'</span><small>'+message+'</small></button>'
        }).join('')+'<p>'+unlocks[n]+'</p></section>'
    }).join('')+'</div><p class="tt-hint">Choose a path and click clear ground. Selected villagers build it, or up to three are chosen for you. Finish construction to advance. '+(davis?'Build both paths of an age to earn a promotion.':'The other path closes once you advance.')+'</p>'
  }
  function paint(){
    if(!root.isConnected)return clearInterval(timer)
    const scroll=dialog.scrollTop
    const money=root.querySelector('.tt-money')
    money.innerHTML=['food','wood','gold','stone'].map(k=>'<span title="'+k+'">'+I(icons[k])+Math.floor(p[k])+'</span>').join('')
    nav.innerHTML=tab('ages','Age choices',page==='ages')+tab('research','Research',page==='research')+tab('buildings','Buildings',page==='buildings')
    if(page==='ages'&&g.landmarks){
      content.innerHTML=landmarkPanel()
    }else if(page==='ages'){
      const tc=selectedSite('keep')
      const project=tc?.queue.find(q=>next.includes(q.type))
      content.innerHTML='<div class="tt-ages">'+[2,3,4].map(n=>{
        const type=next[n],chosen=p.paths[n],due=n===p.age+1,done=n<=p.age
        const busy=project?.type===type
        const status=done?'Established':busy?'Advancing':due?'Choose one':'Requires Age '+roman[n-1]
        const blocked=!due||!tc||project||!affordable(p,type)||tc.queue.length>=6
        return '<section class="tt-era '+(due?'tt-focus':'')+'"><div class="tt-era-head"><small>'+status+'</small><h3>Age '+roman[n]+'</h3></div><div class="tt-price">'+(done?I('Check')+' Complete':price(p,type))+'</div>'+
          PATHS[p.faction][n].map((opt,i)=>{
            const extra=RESEARCH[opt.unlock]
            const picked=chosen===i||busy&&project.branch===i
            const message=picked?(done?'Chosen':'Queued'):done||busy?'Closed':!due?'Locked':!tc?'No Town Center':tc.queue.length>=6?'Queue full':affordable(p,type)?'Choose and advance':reason(p,type)
            return (i?'<div class="tt-or">or</div>':'')+'<button class="tt-choice '+(picked?'tt-picked':'')+'" data-t="'+type+'" data-branch="'+i+'" '+(blocked?'disabled':'')+' title="'+(effects[opt.effect]||opt.desc)+' · '+extra.name+' gives '+extra.desc+'"><b>'+I(icons[opt.effect])+opt.name+'</b><span>'+opt.desc+'</span><span class="tt-unlock">'+I('Plus')+extra.name+' · '+TYPES[extra.building].name+'</span><small>'+message+'</small></button>'
          }).join('')+'<p>'+unlocks[n]+'</p></section>'
      }).join('')+'</div><p class="tt-hint">Each choice grants a permanent bonus and unlocks one exclusive technology. Research it separately at the building shown.</p>'
    }else if(page==='research'){
      const b=selectedSite(school)
      const available=schoolTech(school)
      const chosen=available.filter(([id])=>p.research[id]).length
      content.innerHTML='<div class="tt-columns"><div class="tt-schools">'+schools.map(k=>{
        const list=schoolTech(k)
        return '<button data-school="'+k+'" aria-pressed="'+(school===k)+'">'+TYPES[k].name+'<span>'+list.filter(([id])=>p.research[id]).length+'/'+list.length+'</span></button>'
      }).join('')+'</div><div class="tt-list"><div class="tt-heading"><canvas width="200" height="155" data-unit="'+school+'"></canvas><div><h3>'+TYPES[school].name+'</h3><p>'+(b?chosen+' of '+available.length+' complete · '+b.queue.length+'/6 orders queued':'Build a '+TYPES[school].name+' to research here.')+'</p></div></div><div class="tt-techs">'+available.map(([key,t])=>{
        const done=!!p.research[key]
        const err=researchError(g,p,key)||(!b?'Building required':b.queue.length>=6?'Queue full':!affordable(p,key)?reason(p,key):'')
        return '<button class="tt-choice '+(done?'tt-picked':'')+'" data-t="'+key+'" '+(err?'disabled':'')+' title="'+(effects[t.effect]||t.desc)+'"><b>'+I(icons[t.effect])+' '+t.name+'</b><span>'+t.desc+'</span><div class="tt-price">'+(done?I('Check')+' Complete':price(p,key))+'</div><small>'+(done?'Researched':err||'Research in Age '+roman[p.age])+'</small></button>'
      }).join('')+'</div><p class="tt-hint">Clan research applies to current and future units. Improved Tools is a separate local upgrade at each gathering site.</p></div></div>'
    }else{
      const groups=[['Age I',['keep','house','mill','lumber','mine','farm','barracks','range','stable','tower','palisade','gate',...(p.faction==='mooks'?['school']:[])]],['Age II',['market','monastery','workshop','blacksmith','wall','stonegate']],['Age III',['castle']],['Age IV',['university',...(g.objectives?['monument']:[])]]]
      content.innerHTML=groups.map(([label,entries],i)=>'<section class="tt-buildings"><h3>'+label+'</h3><div>'+entries.map(k=>{
        const built=owned(k).length
        return '<button data-school="'+k+'" '+(sites.has(k)?'':'disabled')+'><canvas width="180" height="140" data-unit="'+k+'"></canvas><b>'+TYPES[k].name+'</b><small>'+(built?built+' built':p.age<i+1?'Locked':k==='keep'?'Capital':'Available')+(sites.has(k)?' · Tech ›':'')+'</small></button>'
      }).join('')+'</div></section>').join('')
    }
    content.querySelectorAll('canvas').forEach(cv=>cameo(cv,cv.dataset.unit,p.faction,p.age,p.color))
    if(online)dialog.scrollTop=scroll
  }
  root.onclick=ev=>{
    const target=ev.target.closest('button')
    if(!target||target.disabled)return
    const {page:which,school:place,t,branch}=target.dataset
    if(target.dataset.landmark&&g.landmarks&&placeLandmark){
      const key=target.dataset.landmark
      finish()
      placeLandmark(key)
    }else if(which||place){
      page=which||'research';if(place)school=place
      paint()
      if(which)dialog.scrollTop=0
      else if(place)root.querySelector('.tt-list').scrollIntoView({block:'nearest'})
    }else if(t){
      const site=selectedSite(branch!=null?'keep':RESEARCH[t]?.building)
      if(!site)return paint()
      const cmd={kind:'train',id:site.id,type:t}
      if(branch!=null)cmd.branch=Number(branch)
      if(send(cmd))finish()
    }
  }
  paint()
  if(online){
    let last=''
    timer=setInterval(()=>{
      if(!root.isConnected||!dialog.open)return clearInterval(timer)
      const stamp=[p.food,p.wood,p.gold,p.stone,p.age,Object.keys(p.research).length,g.entities.length].join('/')
      if(last!==stamp&&!root.matches(':active')){last=stamp;paint()}
    },1000)
  }
}
