import {QUEUE_LIMIT} from './queue-limit.js'
// Both command panels and the handbook issue the same orders. No direct
// mutation of gameplay state, even during a paused solo skirmish.
import {showModal,dialog,I,clans,badge,esc,classicKeys} from './common.js'
import {actionFor,binding,gridKey,textEntry} from './keymap.js'
import {foodIcon,currencyIcon} from './currency.js'
import {PATHS,RESEARCH} from './paths.js'
import {TYPES,cost,statsFor} from './sim.js'
import {researchError,hasPath} from './progression.js'
import {cameo} from './roster.js'
import {isLandmark,landmarkType,landmarkChoices} from './landmarks.js'
import {davisRank,davisRanks,davisTaxes} from './davis.js'

const roman=['','I','II','III']
const next=[null,null,'age','age3']
const icons={food:'Wheat',wood:'Logs',stone:'Mountain',gold:'Coins',armor:'Shield',plates:'ShieldCheck',speed:'Timer',tower:'Castle',siege:'Target',archer:'BowArrow',ranged:'BowArrow',melee:'Swords',spear:'Sword',rider:'Flag'}
const unlocks=[
  '', '',
  'Guards, rams, Blacksmith, Workshop, Market, Monastery and stone defenses',
  'Castles, crossbows and elite training. Troops gain health and damage. Trade +50%.',
]
const schools=['barracks','range','stable','workshop','blacksmith','mill','mine','market']
const effects={
  speed:'Training and research finish sooner.',tower:'Affects Town Centers, towers and castles.',
  plates:'Reduces incoming ranged damage to troops.',armor:'Reduces incoming melee damage to troops.',
  melee:'Affects spearmen, guards and riders.',ranged:'Affects archers and crossbows.'
}
const full=(p,key)=>Object.entries(cost(p,key)).filter(([,v])=>v>0)
const affordable=(p,key)=>full(p,key).every(([r,v])=>p[r]>=v)
const resource=(p,r)=>r==='food'?foodIcon(p.faction):r==='gold'?currencyIcon(p.faction):I(icons[r])
const price=(p,key)=>full(p,key).map(([r,v])=>'<span title="'+r+'" class="'+(p[r]<v?'tt-low':'')+'">'+resource(p,r)+v+'</span>').join('')+
  '<span title="'+(isLandmark(key)?'Build time with one villager':'Base duration')+'">'+I('Clock3')+statsFor(p,key).time/10+'s</span>'
const reason=(p,key)=>'Need '+full(p,key).filter(([r,v])=>p[r]<v).map(([r,v])=>Math.ceil(v-p[r])+' '+r).join(' and ')
const tab=(id,label,active)=>'<button type="button" data-page="'+id+'" aria-pressed="'+active+'">'+label+'</button>'

export function openTree({g,pid,building,send,close,online,placeLandmark,sited=false}){
  const p=g.players[pid]
  const owned=type=>g.entities.filter(b=>b.type===type&&b.p===pid&&b.hp>0&&b.progress===1)
  const selectedSite=type=>owned(type).sort((a,b)=>Number(a.queue.length>=QUEUE_LIMIT)-Number(b.queue.length>=QUEUE_LIMIT)||Number(b===building)-Number(a===building)||a.queue.length-b.queue.length||a.id-b.id)[0]
  const sites=new Set(schools)
  let school=sites.has(building?.type)?building.type:'barracks'
  let page=sites.has(building?.type)?'research':'ages'
  const schoolTech=k=>Object.entries(RESEARCH).filter(([,spec])=>spec.building===k&&(!spec.faction||(spec.faction===p.faction&&hasPath(p,spec.age,spec.branch))))
  let timer,previewAge=null
  const ageNow=()=>Math.min(p.age+1,3)
  const pathKeys=classicKeys&&g.landmarks?['Q','W'].map(gridKey):[]
  const treeKey=binding('tree')
  function finish(){clearInterval(timer);close()}
  showModal('<div class="tt-tree"><div class="book-title">'+badge(p.faction)+
    '<div><small>'+esc(clans[p.faction].name)+' · <span class="tt-current"></span></small><h2>Tech tree</h2></div></div>'+
    '<div class="tt-money"></div><div class="tt-nav" role="group" aria-label="Tech tree"></div>'+
    '<div class="tt-content"></div><div class="tt-foot">'+
    (online?I('Play')+'Live match · The battle continues while you choose.':I('Pause')+'Paused · Queue an order or close to resume.')+
    (treeKey==='Unbound'?'':'<span class="tt-close-key"><kbd>'+esc(treeKey)+'</kbd> Close</span>')+'</div></div>',finish)
  const root=dialog.querySelector('.tt-tree')
  const content=root.querySelector('.tt-content')
  const nav=root.querySelector('.tt-nav')
  const resources=['food','gold']
  const money=root.querySelector('.tt-money')
  money.innerHTML=resources.map(k=>'<span title="'+k+'">'+resource(p,k)+'<strong></strong></span>').join('')
  nav.innerHTML=tab('ages',g.landmarks?'Landmarks':'Age choices',false)+tab('research','Research',false)+tab('buildings','Buildings',false)

  function landmarkPanel(){
    const davis=p.faction==='davis',rank=davis?davisRank(p):0
    const options=landmarkChoices(g,p)
    const builders=g.entities.some(e=>e.p===pid&&e.type==='worker'&&e.hp>0&&!e.sheltered)
    const projects=g.entities.filter(b=>b.p===pid&&isLandmark(b.type)&&b.progress<1&&b.hp>0)
    const project=age=>projects.find(b=>[0,1].some(i=>b.type===landmarkType(age,i)))
    const available=age=>[0,1].some(i=>options.includes(landmarkType(age,i)))
    const n=previewAge??ageNow(),done=p.age>=n,busy=project(n)
    const ages=[2,3].map(age=>{
      const site=project(age)
      const status=site?'Building · '+Math.floor(site.progress*100)+'%':p.age>=age?
        (available(age)?'Second path open':'Established'):p.age===age-1?'Choose a landmark':'Requires Age '+roman[age-1]
      return '<button data-age="'+age+'" aria-pressed="'+(age===n)+'"><b>Age '+roman[age]+'</b><small>'+status+'</small></button>'
    }).join('')
    const priceRow=busy?I('Hammer')+' Under construction':done&&!available(n)?I('Check')+' Complete':price(p,landmarkType(n,0))
    const cards=PATHS[p.faction][n].map((opt,i)=>{
      const key=landmarkType(n,i),extra=RESEARCH[opt.unlock]
      const placed=busy?.type===key,chosen=done&&hasPath(p,n,i)
      const valid=options.includes(key)&&builders&&affordable(p,key)
      const message=placed?'Under construction':chosen?'Completed':!options.includes(key)?(busy?'Building other path':done?'Closed':'Requires Age '+roman[n-1]):
        !builders?'Train or release a villager':!affordable(p,key)?reason(p,key):done?'Place second landmark':'Place landmark'
      const shortcut=pathKeys[i]
      return '<button class="tt-choice tt-path'+(chosen||placed?' tt-picked':'')+'" data-landmark="'+key+'" '+(valid?'':'disabled')+
        (shortcut?' aria-keyshortcuts="'+esc(shortcut)+'"':'')+'>'+
        (shortcut?'<kbd aria-hidden="true">'+esc(shortcut)+'</kbd>':'')+
        '<span class="tt-art"><canvas width="320" height="280" data-unit="'+key+'" aria-hidden="true"></canvas></span>'+
        '<b>'+esc(opt.name)+'</b><span class="tt-bonus">'+I(icons[opt.effect])+esc(opt.desc)+'</span>'+
        '<span class="tt-unlock">Unlocks '+esc(extra.name)+' · '+esc(TYPES[extra.building].name)+'<span>'+esc(extra.desc)+'</span></span>'+
        '<small>'+message+(valid?I('ChevronRight'):chosen?I('Check'):'')+'</small></button>'
    }).join('')
    const promotion=davis?'<p class="tt-rank"><b>'+esc(davisRanks[rank].name)+'</b> · '+davisTaxes(g,p)+' Medals / 10s · '+
      (rank<2?'Complete a pair for '+esc(davisRanks[rank+1].name)+' · '+esc(davisRanks[rank+1].bonus):'Both pairs complete')+'</p>':''
    const hint=busy?'Assign more villagers to speed up construction.':available(n)?
      (sited?'Pick a landmark and your villagers start it near home. ':'Pick a landmark, then click open ground. ')+(davis?'Build both landmarks to earn a promotion.':'Finishing one closes the other path.'):''
    return '<div class="tt-steps"><div class="tt-age-switch" role="group" aria-label="View age">'+ages+'</div>'+
      '<div class="tt-price">'+priceRow+'</div></div><div class="tt-paths">'+cards+'</div>'+
      '<p class="tt-grants"><b>Age '+roman[n]+'</b> '+unlocks[n]+'</p>'+promotion+
      (hint?'<p class="tt-hint">'+hint+'</p>':'')
  }

  // Live resource changes can update prices while a keyboard user is
  // comparing technologies. Keep their place, including inside long lists.
  function render(html){
    if(html===lastPanel)return
    lastPanel=html
    const active=document.activeElement
    const key=content.contains(active)&&active.matches('button')?
      ['age','landmark','t','branch','school'].filter(k=>active.dataset[k]!=null)
        .map(k=>'[data-'+k+'="'+active.dataset[k]+'"]').join(''):''
    content.innerHTML=html
    content.querySelectorAll('canvas').forEach(cv=>cameo(cv,cv.dataset.unit,p.faction,p.age,p.color))
    if(key){
      const match=content.querySelector(key)
      const focus=match&&!match.disabled?match:nav.querySelector('[aria-pressed=true]')
      focus.focus({preventScroll:true})
    }
  }
  let lastPanel=''
  function paint(){
    if(!root.isConnected)return clearInterval(timer)
    const scroll=dialog.scrollTop
    root.querySelector('.tt-current').textContent='Age '+roman[p.age]
    resources.forEach((k,i)=>{money.children[i].lastElementChild.textContent=Math.floor(p[k])})
    for(const button of nav.children)button.setAttribute('aria-pressed',String(button.dataset.page===page))
    let html
    if(page==='ages'&&g.landmarks){
      html=landmarkPanel()
    }else if(page==='ages'){
      const tc=selectedSite('keep')
      const project=tc?.queue.find(q=>next.includes(q.type))
      html='<div class="tt-ages">'+[2,3].map(n=>{
        const type=next[n],chosen=p.paths[n],due=n===p.age+1,done=n<=p.age
        const busy=project?.type===type
        const status=done?'Established':busy?'Advancing':due?'Choose one':'Requires Age '+roman[n-1]
        const blocked=!due||!tc||project||!affordable(p,type)||tc.queue.length>=QUEUE_LIMIT
        return '<section class="tt-era '+(due?'tt-focus':'')+'"><div class="tt-era-head"><small>'+status+'</small><h3>Age '+roman[n]+'</h3></div><div class="tt-price">'+(done?I('Check')+' Complete':price(p,type))+'</div>'+
          PATHS[p.faction][n].map((opt,i)=>{
            const extra=RESEARCH[opt.unlock]
            const picked=chosen===i||busy&&project.branch===i
            const message=picked?(done?'Chosen':'Queued'):done||busy?'Closed':!due?'Locked':!tc?'No Town Center':tc.queue.length>=QUEUE_LIMIT?'Queue full':affordable(p,type)?'Choose and advance':reason(p,type)
            return (i?'<div class="tt-or">or</div>':'')+'<button class="tt-choice '+(picked?'tt-picked':'')+'" data-t="'+type+'" data-branch="'+i+'" '+(blocked?'disabled':'')+' title="'+(effects[opt.effect]||opt.desc)+' · '+extra.name+' gives '+extra.desc+'"><b>'+I(icons[opt.effect])+opt.name+'</b><span>'+opt.desc+'</span><span class="tt-unlock">'+I('Plus')+extra.name+' · '+TYPES[extra.building].name+'</span><small>'+message+'</small></button>'
          }).join('')+'<p>'+unlocks[n]+'</p></section>'
      }).join('')+'</div><p class="tt-hint">Each choice grants a permanent bonus and unlocks one exclusive technology. Research it separately at the building shown.</p>'
    }else if(page==='research'){
      const b=selectedSite(school)
      const available=schoolTech(school)
      const chosen=available.filter(([id])=>p.research[id]).length
      const summary=!available.length?'Select a '+TYPES[school].name+' on the battlefield to research Improved Tools.':
        b?chosen+' of '+available.length+' complete · '+b.queue.length+'/'+QUEUE_LIMIT+' orders queued':'Build a '+TYPES[school].name+' to research here.'
      html='<div class="tt-columns"><div class="tt-schools" role="group" aria-label="Research buildings">'+schools.map(k=>{
        const list=schoolTech(k)
        return '<button data-school="'+k+'" aria-pressed="'+(school===k)+'">'+TYPES[k].name+'<span>'+(list.length?list.filter(([id])=>p.research[id]).length+'/'+list.length:'Local')+'</span></button>'
      }).join('')+'</div><div class="tt-list"><div class="tt-heading"><canvas width="200" height="155" data-unit="'+school+'"></canvas><div><h3>'+TYPES[school].name+'</h3><p>'+summary+'</p></div></div><div class="tt-techs">'+available.map(([key,t])=>{
        const done=!!p.research[key]
        const err=researchError(g,p,key)||(!b?'Building required':b.queue.length>=QUEUE_LIMIT?'Queue full':!affordable(p,key)?reason(p,key):'')
        return '<button class="tt-choice '+(done?'tt-picked':'')+'" data-t="'+key+'" '+(err?'disabled':'')+' title="'+(effects[t.effect]||t.desc)+'"><b>'+I(icons[t.effect])+' '+t.name+'</b><span>'+t.desc+'</span><div class="tt-price">'+(done?I('Check')+' Complete':price(p,key))+'</div><small>'+(done?'Researched':err||'Research in Age '+roman[p.age])+'</small></button>'
      }).join('')+'</div><p class="tt-hint">Clan research applies to current and future units. Improved Tools is a separate local upgrade at each gathering site.</p></div></div>'
    }else{
      const groups=[['Age I',['keep','house','mill','mine','farm','barracks','range','stable','tower','palisade','gate',...(p.faction==='mooks'?['school']:[])]],['Age II',['market','monastery','workshop','blacksmith','wall','stonegate']],['Age III',['castle',...(g.objectives?['monument']:[])]]]
      html=groups.map(([label,entries],i)=>'<section class="tt-buildings"><h3>'+label+'</h3><div>'+entries.map(k=>{
        const built=owned(k).length
        return '<button data-school="'+k+'" '+(sites.has(k)?'':'disabled')+'><canvas width="180" height="140" data-unit="'+k+'"></canvas><b>'+TYPES[k].name+'</b><small>'+(built?built+' built':p.age<i+1?'Locked':k==='keep'?'Capital':'Available')+(sites.has(k)?' · Tech ›':'')+'</small></button>'
      }).join('')+'</div></section>').join('')
    }
    render(html)
    if(online)dialog.scrollTop=scroll
  }
  root.onclick=ev=>{
    const target=ev.target.closest('button')
    if(!target||target.disabled)return
    const {page:which,school:place,t,branch}=target.dataset
    if(target.dataset.age){
      previewAge=Number(target.dataset.age)
      paint()
    }else if(target.dataset.landmark&&g.landmarks&&placeLandmark){
      const key=target.dataset.landmark
      finish()
      placeLandmark(key)
    }else if(which||place){
      page=which||'research';if(place)school=place
      if(which==='ages')previewAge=null
      paint()
      if(which)dialog.scrollTop=0
      else if(place){
        root.querySelector('.tt-schools [aria-pressed=true]').focus({preventScroll:true})
        root.querySelector('.tt-list').scrollIntoView({block:'nearest'})
      }
    }else if(t){
      const site=selectedSite(branch!=null?'keep':RESEARCH[t]?.building)
      if(!site)return paint()
      const cmd={kind:'train',id:site.id,type:t}
      if(branch!=null)cmd.branch=Number(branch)
      if(send(cmd))finish()
    }
  }
  function keydown(ev){
    if(textEntry(ev))return
    if(actionFor(ev)==='tree'){
      ev.preventDefault()
      ev.stopPropagation()
      finish()
      return
    }
    if(ev.altKey||ev.metaKey||ev.ctrlKey)return
    if(page==='ages'&&pathKeys.length&&!ev.shiftKey){
      const index=pathKeys.findIndex(key=>ev.code==='Key'+key)
      if(index!==-1){
        ev.preventDefault()
        ev.stopPropagation()
        // Index both cards, even when the left path is unavailable.
        const choice=content.querySelectorAll('[data-landmark]')[index]
        if(!ev.repeat&&choice&&!choice.disabled)choice.click()
        return
      }
    }
    const group=ev.target.closest('.tt-nav,.tt-age-switch,.tt-schools,.tt-paths')
    if(!group)return
    const keys=group.matches('.tt-schools')?['ArrowUp','ArrowDown']:['ArrowLeft','ArrowRight']
    if(!keys.includes(ev.key))return
    const choices=[...group.querySelectorAll('button:enabled')]
    if(!choices.length)return
    ev.preventDefault()
    const index=choices.indexOf(ev.target)+(ev.key===keys[0]?-1:1)
    const nextButton=choices[(index+choices.length)%choices.length]
    nextButton.focus()
    if(!group.matches('.tt-paths'))nextButton.click()
  }
  root.onkeydown=keydown
  dialog.querySelector('#close').onkeydown=keydown
  paint()
  nav.querySelector('[aria-pressed=true]').focus({preventScroll:true})
  if(online)timer=setInterval(()=>{
    if(!root.isConnected||!dialog.open)return clearInterval(timer)
    if(!root.matches(':active'))paint()
  },1000)
}
