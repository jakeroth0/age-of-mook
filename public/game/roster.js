import {showDeeds} from './deed-ui.js'
import {quakeReady} from './quake-art.js'
import {musterReady} from './muster.js'
import {PATHS,RESEARCH} from './paths.js'
import {$,dialog,clans,showModal,hideModal,clanSound,sfx,I,badge} from './common.js'
import {defaultColor} from './colors.js'
import {currency,food,drawResource} from './currency.js'
import {unitName,unitTip} from './lineups.js'
import {cost,statsFor,TYPES,POWERS} from './sim.js'
import {spriteSize,drawSprite,drawEffect} from './sprites.js'
import {drawCombat} from './combatfx.js'

const units=['worker','scout','spear','archer','rider','siege','monk','trader']
const specialists=['guard','crossbow','ram']
const quakeShot={type:'faultfire',eType:'siege',sourceId:1,targetId:5,tick:6,flight:4,duration:16,radius:2.1}
const requiredAge=t=>TYPES[t].minAge||(['siege','monk','trader'].includes(t)?2:1)
const school={behemoth:'Workshop · Age III',guard:'Barracks · Age II',crossbow:'Archery Range · Age III',ram:'Workshop · Age II',worker:'Town Center',monk:'Monastery or TC · Age II',scout:'Town Center',spear:'Barracks',archer:'Archery Range',rider:'Stable',siege:'Workshop · Age II',trader:'Market · Age II'}
const sampleShot={
  josh:{siege:'crag',behemoth:'faultfire'},mooks:{archer:'pulse'},burd:{archer:'round'},mooch:{siege:'cookie'},
  salmon:{archer:'note'},husky:{spear:'rope',archer:'disc',siege:'boulder'},davis:{siege:'golf'}
}
export function cameo(el,type,faction,age=1,color=defaultColor(faction)){
  if(!el)return
  if(!el.dataset?.painted && el.dataset){el.dataset.painted="1";(type==='behemoth'?quakeReady:musterReady).then(()=>{if(el.isConnected)cameo(el,type,faction,age,color)})}
  const ctx=el.getContext('2d'),e={p:0,type,id:1,faction,age,hit:-100,progress:1,queue:[]}
  const {width,height,radius}=spriteSize(e)
  const scale=Math.min(el.width/(width+9),el.height/(height+radius*.54+5))
  ctx.clearRect(0,0,el.width,el.height)
  ctx.save();ctx.translate(el.width/2,el.height/2+scale*(height-radius*.4)/2);ctx.scale(scale,scale)
  drawSprite(ctx,e,color,0,false,5);ctx.restore()
}
const detail=(n,v)=>'<div><small>'+n+'</small><b>'+v+'</b></div>'
export function roster(f,close=hideModal,running=false,color=defaultColor(f),player=null,preview=null){
  const c=clans[f],power=POWERS[f]
  const opponent=color===defaultColor('davis')?defaultColor('burd'):'#ed685c'
  const schoolUnits=f==='josh'?[...specialists,'behemoth']:specialists
  let unit=preview?.unit||c.featured,age=preview?.age||1
  const button=(t)=>'<button data-unit="'+t+'"><canvas width="180" height="138"></canvas><span></span><small>'+TYPES[t].name+'</small></button>'
  showModal('<div class="book"><div class="book-title">'+badge(f)+'<div><small>Clan roster</small><h2>'+c.name+'</h2></div><button id="roster-deeds" class="action outline">'+I('ShieldCheck')+'Clan deeds</button></div>'+
    (running?'<p class="alert">The online battle continues.</p>':'')+'<p class="story">'+c.bio+' <strong>'+c.economy+'</strong></p><div class="eras"><small>Unit preview</small><div class="tabs"><button data-era="1">Age I</button><button data-era="2">Age II</button><button data-era="3">Age III</button><button data-era="4">Age IV</button></div></div>'+
    '<div class="squad">'+units.map(button).join('')+'</div><div class="squad specialists">'+schoolUnits.map(button).join('')+'</div><div class="troop"><div class="sample"><canvas width="564" height="292" aria-label="Unit preview"></canvas></div><div id="kit" aria-live="polite"></div></div>'+
    '<div class="age-rule"></div>'+
    '<div class="preview-power"><div><h3>'+I(c.icon)+' '+power.name+'</h3><p>'+power.desc+'</p></div><button id="try-power" class="action outline">'+I('Play')+'Try power</button></div></div>',close)
  $('#roster-deeds').onclick=()=>showDeeds(player||{faction:f,color},
    ()=>roster(f,close,running,color,player,{unit,age}),'Roster',running)
  const cv=$('.sample canvas'),ctx=cv.getContext('2d')
  function sample(powerCast=false){
    const e={p:0,type:unit,id:1,faction:f,age,hit:6,progress:1,queue:[]}
    const start=performance.now()
    const shot=f==='mooks'&&unit==='siege'&&age>=3?'bagel':sampleShot[f]?.[unit]||({archer:'arrow',crossbow:'arrow',siege:'stone'})[unit]||'hit'
    const play=t=>{
      if(!cv.isConnected||sample.last!==start)return
      const dt=(t-start)/1000
      const quake=shot==='faultfire'&&!powerCast
      const progress=dt/(quake?2.2:1.65)
      if(progress>=1){sample();return}
      ctx.setTransform(2,0,0,2,0,0);ctx.clearRect(0,0,282,146)
      const size=spriteSize(e),s=quake?.92:Math.min(2.24,106/size.height,114/size.width)
      if(quake){
        // Show actual scale, timing and release pose against a foot soldier.
        ctx.save();ctx.translate(76,100);ctx.scale(s,s)
        drawSprite(ctx,e,color,dt,false,dt*10)
        ctx.save();ctx.translate(140,0)
        drawSprite(ctx,{type:'spear',flip:true,id:5,hit:-100},opponent,dt,false,20)
        ctx.restore()
        drawCombat(ctx,quakeShot,dt*10-e.hit,140,0,12,true,true)
        ctx.restore()
        if(!matchMedia('(prefers-reduced-motion:reduce)').matches)requestAnimationFrame(play)
        return
      }
      if(unit==='worker'&&!powerCast){
        ctx.save();ctx.translate(196,108);ctx.scale(2,2)
        drawSprite(ctx,{type:'food',id:3},color,dt)
        drawResource(ctx,f,'food',0,-14,30);ctx.restore()
        ctx.save();ctx.translate(95+8*Math.sin(dt*7.6),112);ctx.scale(2.4,2.4)
        drawSprite(ctx,e,color,dt,false,Math.floor(dt*10)%8+3)
        ctx.restore()
        if(!matchMedia('(prefers-reduced-motion:reduce)').matches)requestAnimationFrame(play)
        return
      }
      if(unit==='monk'&&!powerCast){
        const carrying=progress>.5
        const u=.5-.5*Math.cos(progress*Math.PI*2)
        if(!carrying){
          ctx.save();ctx.translate(223,113);ctx.scale(1.65,1.65)
          drawSprite(ctx,{type:'relic',id:3},color,dt);ctx.restore()
        }
        ctx.save();ctx.translate(59+134*u,118);ctx.scale(2.35,2.35)
        drawSprite(ctx,{...e,flip:carrying,carrying},color,dt,true,20)
        ctx.restore()
        if(!matchMedia('(prefers-reduced-motion:reduce)').matches)requestAnimationFrame(play)
        return
      }
      if(unit==='trader'&&!powerCast){
        // A full out-and-back trip. The cargo swaps over at the stall.
        const returning=progress>.5
        const u=.5-.5*Math.cos(progress*Math.PI*2)
        ctx.save();ctx.translate(235,110);ctx.scale(1.22,1.22)
        drawSprite(ctx,{type:'post',id:2},color,dt);ctx.restore()
        ctx.save();ctx.translate(47+128*u,118);ctx.scale(1.82,1.82)
        drawSprite(ctx,{...e,flip:returning,order:{kind:'trade',returning}},color,dt,true,20)
        ctx.restore()
        if(!matchMedia('(prefers-reduced-motion:reduce)').matches)requestAnimationFrame(play)
        return
      }
      const melee=shot==='hit'||shot==='rope'
      const x=powerCast?141:melee?97+Math.sin(Math.min(1,progress*1.36)*Math.PI)*39:68
      const y=120
      if(!powerCast){
        const target={p:1,type:shot==='rope'||unit==='ram'?'tower':unit==='crossbow'?'rider':'spear',id:5,flip:true,hit:-100,hp:100,maxHp:100,queue:[],progress:1}
        ctx.save();ctx.translate(212,y);ctx.scale(target.type==='tower'?1.1:1.78,target.type==='tower'?1.1:1.78)
        drawSprite(ctx,target,opponent,dt,false,20);ctx.restore()
      }
      ctx.save();ctx.translate(x,y);ctx.scale(s,s)
      drawSprite(ctx,e,color,dt,!powerCast&&progress<.3&&melee,powerCast?20:progress<.25?10:Math.floor(progress*20)+1);ctx.restore()
      const strike=(progress-.25)/.42
      if(powerCast){
        ctx.save();ctx.translate(141,90);ctx.scale(.66,.66);drawEffect(ctx,{type:f,radius:3,p:0},color,progress);ctx.restore()
      }else if(strike>=0&&strike<1){
        ctx.save();ctx.translate(x,y);const z=unit==='siege'?1.05:1.52;ctx.scale(z,z);drawEffect(ctx,{type:shot,eType:unit,charge:unit==='rider'&&f==='burd',radius:unit==='siege'?2.1:0,p:0},color,strike,(212-x)/z,0);ctx.restore()
      }
      if(!powerCast&&matchMedia('(prefers-reduced-motion:reduce)').matches)return
      requestAnimationFrame(play)
    }
    sample.last=start
    play(start)
  }
  function update(){
    const player={faction:f,age},stats=statsFor(player,unit),price=cost(player,unit)
    for(const b of dialog.querySelectorAll('[data-era]'))b.setAttribute('aria-selected',String(+b.dataset.era===age))
    for(const b of dialog.querySelectorAll('[data-unit]')){
      const t=b.dataset.unit
      b.setAttribute('aria-pressed',String(t===unit))
      b.querySelector('span').textContent=unitName(f,t,age)
      b.querySelector('small').textContent=unitName(f,t,age)===TYPES[t].name?['','Age I','Age II','Age III'][requiredAge(t)]:TYPES[t].name
      cameo(b.querySelector('canvas'),t,f,age,color)
    }
    const source=f==='mooks'&&unit==='siege'&&age>=3?'Workshop · Age III':school[unit]
    const schoolAge={spear:1,archer:1,rider:2,siege:3}[unit]
    const alternate=f==='mooks'&&age>=schoolAge?' · Free at a Military School':''
    const names={gold:currency(f).ticker,food:food(f).name,wood:'wood'}
    const costs=Object.entries(price).filter(([,v])=>v>0).map(([k,v])=>v+' '+names[k]).join(' · ')
    const paths=PATHS[f][age]
    const benefits=age===4?'<b>Age IV</b> Research advanced army and defense upgrades at the University.'
      : age===3
      ? '<b>Age III</b> Military attacks deal 25% more damage. Trade routes earn 50% more '+names.gold+' per return.'
      : age===1?'<b>Age I</b> '+c.highlight
      : '<b>Age II</b> '+(c.age||'Build workshops for siege engines and markets for traders.')
    $('.age-rule').innerHTML=benefits+(paths?'<div class="roster-paths">'+paths.map(b=>'<span><b>'+b.name+'</b> '+b.desc+(b.unlock?'<small>'+RESEARCH[b.unlock].name+' · '+TYPES[RESEARCH[b.unlock].building].name+'</small>':'')+'</span>').join('')+'</div>':'')
    $('#kit').innerHTML='<h3>'+unitName(f,unit,age)+'</h3><p class="supply">'+source+' · '+costs+alternate+'</p><p>'+unitTip(f,unit,age)+'</p>'+
      '<div class="numbers">'+detail('HP',stats.hp)+(unit==='trader'?detail('Trade',age>=3?'+50%':'Base'):detail('Hit',Math.round(stats.damage))+detail('Range',stats.range))+detail('Sight',stats.sight)+detail('Speed',+stats.speed.toFixed(2))+'</div>'
    sample()
  }
  for(const b of dialog.querySelectorAll('[data-unit]'))b.onclick=()=>{
    unit=b.dataset.unit
    age=Math.max(requiredAge(unit),age)
    if(f==='josh'&&['rider','scout'].includes(unit))clanSound('tony')
    else if(f==='josh'&&unit==='behemoth')clanSound('faultfire')
    else if(f==='josh'&&unit==='siege')clanSound('crag')
    else if(unit==='archer'&&f==='salmon')clanSound('note')
    else if(unit==='siege'&&f==='mooch')clanSound('cookie')
    else if(unit==='siege'&&f==='davis')clanSound('golf')
    else if(unit==='rider'&&f==='burd')clanSound('charge')
    else sfx('tap')
    update()
  }
  for(const b of dialog.querySelectorAll('[data-era]'))b.onclick=()=>{
    age=+b.dataset.era
    if(age<requiredAge(unit))unit=c.featured
    if(f==='salmon'&&age===2)clanSound('glasses')
    else sfx('tap')
    update()
  }
  $('#try-power').onclick=()=>{sample(true);clanSound(f)}
  update()
}
