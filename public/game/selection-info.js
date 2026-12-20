import {I} from './icons.js'
import {statsFor,TYPES} from './sim.js'
import {duties} from './lineups.js'

// Specialists move with their parent class but have their own weapons and portraits.
const kind=e=>e.variant||e.type
const roles={
  worker:'Gatherer & builder',scout:'Recon cavalry',monk:'Relic carrier',trader:'Trade caravan',
  spear:'Anti-cavalry',guard:'Heavy infantry',archer:'Ranged infantry',crossbow:'Armor piercing',
  planeswalker:'Blink wizard',rider:'Melee cavalry',siege:'Artillery',ram:'Building siege',behemoth:'Heavy artillery',
  keep:'Civic defense',tower:'Ranged defense',castle:'Fortification'
}
const number=n=>Math.round(n*100)/100

function attributes(e,esc){
  const type=kind(e),role=roles[type]
  if(!role||e.progress<1)return ''
  const t=statsFor(e),moving=t.kind==='unit',stats=[]
  function add(icon,value,description){
    const tip=esc(description)
    stats.push('<span role="img" aria-label="'+tip+'" data-tip="'+tip+'">'+I(icon)+value+'</span>')
  }
  if(t.damage){
    const ranged=TYPES[type].range>2
    const damage=Math.round(t.damage+2*(e.garrison?.length||0))
    add(ranged?'BowArrow':'Sword',damage,(ranged?'Ranged':'Melee')+' attack · '+damage+' damage every '+t.delay/10+'s before matchup bonuses and armor')
    add('Crosshair',number(t.range),'Attack range · '+number(t.range)+(number(t.range)===1?' tile':' tiles'))
  }
  // Only military units benefit from the armor upgrades in armoredHit().
  if(moving&&t.damage&&e.type!=='worker'){
    const melee=(t.armor||0)+(e.bonuses?.armor||0)
    const ranged=(t.plates||0)+(e.bonuses?.plates||0)
    add('ShieldHalf',melee+'/'+ranged,'Armor · '+melee+' melee / '+ranged+' ranged')
  }else add('ScanEye',t.sight,'Line of sight · '+t.sight+' tiles')
  if(moving)add('Navigation',number(t.speed),'Movement · '+number(t.speed)+' tiles per second before temporary boosts')
  else add('Clock3',t.delay/10+'s','Attack interval · '+t.delay/10+'s')
  const help=[type==='guard'?'Protect your archers on the front line.':duties[type],t.sight+' tiles of sight'].filter(Boolean).join(' · ')
  return '<div class="selection-stats"><b data-tip="'+esc(help)+'">'+esc(role)+'</b>'+stats.join('')+'</div>'
}

export function selectionInfo({pid,label,miniature,esc,selection,listen,at,select}){
  listen(selection,'click',ev=>{
    const chip=ev.target.closest('button[data-kind]')
    if(!chip)return
    const list=at(),match=e=>kind(e)===chip.dataset.kind
    if(!list.every(e=>e.p===pid)||!list.some(match))return
    select(list.filter(e=>ev.shiftKey?!match(e):match(e)))
  })
  function button({e,count}){
    const name=count+' × '+label(e)
    const tip=esc(name+' · Click to select only this type. Shift-click to remove it.')
    return '<button type="button" data-member="'+e.id+'" data-kind="'+kind(e)+'" data-tip="'+tip+'" aria-label="'+tip+'">'+
      miniature(kind(e))+'<b>'+count+'</b></button>'
  }
  // Rebuild only when battle.js invalidates its selection stamp. Health,
  // orders and production continue to update in place on each refresh.
  return list=>{
    if(!list.length)return ''
    const e=list[0],owned=list.every(u=>u.p===pid),groups=new Map()
    if(owned)for(const u of list){
      const key=kind(u)
      if(!groups.has(key))groups.set(key,{e:u,count:0})
      groups.get(key).count++
    }
    const mixed=groups.size>1,multiple=list.length>1,building=TYPES[e.type].kind==='building'
    const noun=list.every(u=>TYPES[u.type].kind==='unit')?'units':list.every(u=>TYPES[u.type].kind==='building')?'buildings':'selected'
    const title=esc(mixed?list.length+' '+noun:(multiple?list.length+' × ':'')+label(e))
    const portrait=mixed
      ?'<div class="selection-types" role="group" aria-label="Selected types">'+[...groups.values()].map(button).join('')+'</div>'
      :'<div class="selection-portrait">'+miniature(kind(e))+(owned&&(!building||!multiple)?attributes(e,esc):'')+'</div>'
    const queue=owned&&building&&!multiple?'<button id="site-jobs" hidden></button>':''
    return '<div class="selection-card"><h3 data-tip="'+title+'">'+title+'</h3>'+portrait+
      '<div class="details"><div class="health"><i></i></div><p id="state"></p>'+
      (multiple?'':'<p id="queue"></p>')+queue+'</div></div>'
  }
}

export const selectionStyle=`
.battle #selected:has(>.selection-card){display:block;padding:0}
.battle #selected .selection-card{
  width:100%;height:100%;min-width:0;container-type:size;overflow:hidden;
  display:grid;grid-template-rows:auto minmax(0,1fr) auto;text-align:center;
  padding:clamp(4px,.68vh,9px) 4px;color:white;
  background:radial-gradient(ellipse at 25% 45%,#35557380,transparent 68%),#10243c;
  box-shadow:inset 1px 0 #dab97559,inset -1px 0 #dab97559;
}
.battle #selected .selection-card h3{
  margin:0;padding-bottom:2px;font:700 clamp(12px,min(7.3cqw,14cqh),19px)/1.2 var(--title);
  color:#f4d697;letter-spacing:.02em;text-transform:uppercase;border-bottom:1px solid #dab97552;
}
.battle #selected .selection-portrait{display:flex;align-items:center;justify-content:center;min-height:0}
.battle #selected .selection-portrait>canvas{
  display:block;min-width:0;width:100%;height:100%;object-fit:contain;filter:drop-shadow(0 3px 2px #0006);
}
.battle #selected .selection-portrait:has(.selection-stats)>canvas{width:42%}
.battle #selected .selection-stats{
  display:grid;grid-template-columns:1fr 1fr;align-items:center;width:58%;row-gap:clamp(2px,3cqh,6px);
  font-size:clamp(11px,6.2cqw,16px);line-height:1.12;font-weight:700;
}
.battle #selected .selection-stats b{
  grid-column:1/-1;font:400 clamp(10px,5.8cqw,15px)/1.1 'DM Sans',sans-serif;color:#c9d9e9;
}
.battle #selected .selection-stats span{display:flex;align-items:center;justify-content:center;gap:.18em;white-space:nowrap}
.battle #selected .selection-stats svg{width:1em;height:1em;color:#dab975;flex:none}
.battle #selected .selection-stats [data-tip]:hover{color:#ffe6a8}
.battle #selected .selection-card .details{grid-row:3}
.battle #selected .selection-card .health{width:96%;height:clamp(3px,4cqh,7px);margin:3px auto 4px}
.battle #selected .selection-card p{font-size:clamp(11px,5.8cqw,15px);line-height:1.18}
.battle #selected .selection-card #state{font-weight:700}
.battle #selected .selection-types{
  display:grid;min-height:0;grid-template-columns:repeat(auto-fit,minmax(max(29px,15cqw),1fr));grid-auto-rows:minmax(27px,1fr);
  margin:3px 0;gap:2px;overflow-y:auto;scrollbar-width:thin;touch-action:pan-y;
}
.battle #selected .selection-types button{
  position:relative;min-width:0;min-height:0;padding:0;background:#0a1b2c99;border:1px solid #dab97578;
}
.battle #selected .selection-types button:is(:hover,:focus-visible){background:#31567b;border-color:#f5ce87}
.battle #selected .selection-types canvas{position:absolute;inset:0;display:block;width:100%;height:100%;object-fit:contain}
.battle #selected .selection-types b{
  position:absolute;bottom:0;right:0;font-size:clamp(11px,6cqw,16px);line-height:1.1;color:#fff4d5;background:#071829e6;padding:0 3px;
}
@container (max-width:155px){
  .battle #selected .selection-portrait:has(.selection-stats)>canvas{width:37%}
  .battle #selected .selection-stats{width:63%}
  .battle #selected .selection-card h3{font-size:11px}
}
@media(max-width:999px),(max-height:609px){
  .battle #selected .selection-card{padding:2px 0;background:transparent;box-shadow:none}
  .battle #selected .selection-card h3{font-size:12px;border:0}
  .battle #selected .selection-card:not(:has(.selection-types)){grid-template-rows:auto 0 auto;align-content:center}
  .battle #selected .selection-portrait{display:none}
  .battle #selected .selection-card .health{margin:2px auto}
  .battle #selected .selection-types{margin:0}
}
`
