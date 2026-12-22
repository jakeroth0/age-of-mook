// The hands-on tutorial. This file holds the calm battlefield it is played on
// and the lesson itself, without a page. A step is finished when the result is
// there in the game, however the player got it, so nothing depends on one
// particular button and work done early counts.
import {createSandbox} from './sandbox.js'
import {place,clean,updateSight,canBuild,command,plotMap,statsFor} from './sim.js'
import {planWall} from './wall-plan.js'
import {isFence} from './defenses.js'
import {X,Y} from './camera.js'

const N=80,plenty=1000
const cell=(x,y)=>Math.floor(x)+N*Math.floor(y)
const inside=(x,y)=>x>=0&&y>=0&&x<N&&y<N
const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const soldiers=['spear','archer','rider','siege']
const building=e=>Array.isArray(e.queue)
const free=[...Array(441)].map((_,i)=>({dx:i%21-10,dy:Math.floor(i/21)-10})).sort((a,b)=>a.dx**2+a.dy**2-b.dx**2-b.dy**2)

// Tall things hide whatever stands behind them. A phone never turns the
// camera, so what counts as behind is the same for everyone.
const tall={keep:[154,128],wood:[43,66],house:[65,57],barracks:[150,110]}
function hidden(g,p,width=60){
  let count=0
  for(const e of g.entities){
    const size=tall[e.type]
    if(!size)continue
    const across=Math.abs(e.x-e.y-p.x+p.y)*X,below=(e.x+e.y-p.x-p.y)*Y
    if(below>0&&below<size[1]&&across<(size[0]+width)*.45)count++
  }
  return count
}
// Nearest open tiles around a point. Nobody is placed on top of anybody else.
function openings(g,at,count,clear=.9){
  const found=[]
  for(const {dx,dy} of free){
    const x=Math.floor(at.x)+dx+.5,y=Math.floor(at.y)+dy+.5
    if(!inside(x,y)||g.blocked[cell(x,y)]||g.tiles[cell(x,y)]!=='grass')continue
    if(g.entities.some(e=>Math.abs(e.x-x)<clear&&Math.abs(e.y-y)<clear))continue
    found.push({x,y})
    if(found.length===count)break
  }
  return found
}
function recruit(g,p,type,at,count){
  return openings(g,at,count).map(({x,y})=>{
    g.players[p].pop++
    return place(g,type,p,x,y).id
  })
}

// A corner of an ordinary map, seen the way every match starts. The rival has
// a real town far away that never moves, and a small camp close by.
export function createLesson({faction='mooks',color,map='campus',seed=20}={}){
  const rival=['burd','mooch','salmon'].find(name=>name!==faction)
  const g=createSandbox({landmarks:true,map,seed,difficulty:'easy',format:'ffa',players:[
    {name:'You',bot:false,faction,color},{name:'Camp',bot:false,faction:rival}]},{ai:false,reveal:false})
  const home=g.entities.find(e=>e.p===0&&e.type==='keep')
  const own=type=>g.entities.filter(e=>e.p===0&&e.type===type)
  for(const p of g.players)p.food=p.gold=plenty
  // Some villagers look for food as usual. The others wait to be sent.
  const workers=own('worker'),near=kind=>e=>g.entities.filter(n=>n.p===-1&&n.type===kind)
    .reduce((best,n)=>Math.min(best,dist(n,e)),Infinity)
  const byFood=[...workers].sort((a,b)=>near('food')(a)-near('food')(b)||a.id-b.id)
  const waiting=byFood.slice(-2)
  for(const w of waiting)w.order=null
  // The camp stands inside the town's sight, out of reach of its arrows and
  // out of sight of the soldiers, so nothing starts before the player says so.
  const middle=Math.atan2(N/2-home.y,N/2-home.x)
  let spot,score=Infinity
  for(let turn=-1;turn<=1;turn+=.1)for(let far=9.75;far<=11.5;far+=.25){
    const x=Math.floor(home.x+far*Math.cos(middle+turn))+.5,y=Math.floor(home.y+far*Math.sin(middle+turn))+.5
    let cost=Math.abs(turn)*6+Math.abs(far-10.25)
    for(let dx=-3;dx<=3;dx++)for(let dy=-3;dy<=3;dy++){
      const i=inside(x+dx,y+dy)?cell(x+dx,y+dy):-1
      if(i<0||g.blocked[i]||g.tiles[i]!=='grass')cost+=Math.abs(dx)<3&&Math.abs(dy)<3?40:4
    }
    for(const e of g.entities)if(e.type!=='wood'&&dist(e,{x,y})<5)cost+=12
    if(cost<score){score=cost;spot={x,y}}
  }
  // Fell the odd tree that would stand in the picture.
  for(const e of g.entities)if(e.type==='wood'&&dist(e,spot)<4.5)e.hp=e.amount=0
  clean(g)
  const hut=place(g,'house',1,spot.x,spot.y)
  hut.hp=hut.maxHp=150
  const guards=recruit(g,1,'spear',{x:spot.x+1.5*Math.cos(middle+Math.PI),y:spot.y+1.5*Math.sin(middle+Math.PI)},3)
  for(const id of guards)Object.assign(g.ids[id],{hp:30,maxHp:30,order:{kind:'hold'}})
  // The player's soldiers wait on open ground, where they and the camp fit on
  // one screen. They hold still until they get an order. So does the scout,
  // who otherwise picks fights with whoever comes close.
  const clear=statsFor(g.players[0],'archer').range+3.6
  let yard=home
  score=Infinity
  for(let dx=-8;dx<=8;dx++)for(let dy=-8;dy<=8;dy++){
    const at={x:home.x+dx,y:home.y+dy},far=dist(at,home)
    if(far<3.4||far>8.5||!inside(at.x,at.y)||dist(at,spot)<clear)continue
    let cost=Math.hypot((at.x-at.y-spot.x+spot.y)*X,(at.x+at.y-spot.x-spot.y)*Y)/20+hidden(g,at,90)*4
    for(let a=-2;a<=2;a++)for(let b=-2;b<=2;b++){
      const i=inside(at.x+a,at.y+b)?cell(at.x+a,at.y+b):-1
      if(i<0||g.blocked[i]||g.tiles[i]!=='grass')cost+=3
    }
    for(const e of g.entities)if(dist(e,at)<2.3)cost+=3
    if(cost<score){score=cost;yard=at}
  }
  const army=[...recruit(g,0,'spear',yard,5),...recruit(g,0,'archer',yard,4)]
  for(const scout of own('scout'))Object.assign(scout,openings(g,yard,1)[0])
  for(const e of [...own('scout'),...army.map(id=>g.ids[id])])e.order={kind:'hold'}
  updateSight(g)
  return {g,stage:{home:home.id,star:waiting[0]?.id,camp:{x:spot.x,y:spot.y,ids:[hut.id,...guards]},army,born:g.next}}
}

// Where the ring asks for a house. Found when it is needed, since the player
// may have built something there already.
export function housePlot(g,home,avoid){
  let best,score=Infinity
  for(let dx=-8;dx<=8;dx++)for(let dy=-8;dy<=8;dy++){
    const x=home.x+dx,y=home.y+dy,far=Math.hypot(dx,dy)
    if(far<4||far>8||!inside(x,y)||!canBuild(g,0,'house',x,y))continue
    let cost=far+(avoid?6/Math.max(1,dist({x,y},avoid)):0)+hidden(g,{x,y})*12
    for(const [a,b] of [[1,0],[-1,0],[0,1],[0,-1]])if(!inside(x+a,y+b)||g.blocked[cell(x+a,y+b)])cost+=5
    for(const e of g.entities){const d=dist(e,{x,y});if(d<2.6)cost+=(2.6-d)*3}
    if(cost<score){score=cost;best={x,y}}
  }
  return best
}
// A short straight wall on clear ground, close to the edge of the explored
// land so the player can see where building ends.
export function wallPlot(g,home,avoid,length=6){
  let best,score=Infinity
  const mask=g.masks[0],plots=plotMap(g,0,'palisade')
  for(let dx=-11;dx<=11;dx++)for(let dy=-11;dy<=11;dy++)for(const [u,v] of [[1,0],[0,1]]){
    const from={x:home.x+dx,y:home.y+dy},to={x:from.x+u*(length-1),y:from.y+v*(length-1)}
    const mid={x:(from.x+to.x)/2,y:(from.y+to.y)/2},far=dist(mid,home)
    if(far<6||far>11||!inside(from.x,from.y)||!inside(to.x,to.y))continue
    if(avoid&&dist(mid,avoid)<6.5)continue
    let cost=Math.abs(far-8.5)*2
    let dark=0
    for(let a=-5;a<=5;a++)for(let b=-5;b<=5;b++)if(inside(mid.x+a,mid.y+b)&&!mask[cell(mid.x+a,mid.y+b)])dark++
    cost-=Math.min(dark,24)*.2
    if(cost>=score)continue
    const plan=planWall(from,to,plots)
    if(plan.reason||plan.detour||plan.joins.length||plan.points.length!==length)continue
    // Leave room for the villager to stand beside every section.
    if(plan.points.some(p=>g.entities.some(e=>dist(e,p)<1.6)))cost+=6
    cost+=plan.points.reduce((n,p)=>n+hidden(g,p,30),0)*2
    if(cost<score){score=cost;best={from,to}}
  }
  return best
}

// Keep the field playable whatever happens. Nobody runs out of anything here.
export function tend(g,stage){
  const p=g.players[0],home=g.ids[stage.home]
  for(const r of ['food','gold'])if(p[r]<plenty/3)p[r]=plenty
  if(!home)return
  const own=g.entities.filter(e=>e.p===0&&e.hp>0),next=g.next
  // A villager sent to the Town Center takes shelter there. Let them out.
  if(home.garrison?.length&&!own.some(e=>e.type==='worker'))command(g,0,{kind:'unload',id:home.id})
  else if(!own.some(e=>e.type==='worker'))recruit(g,0,'worker',{x:home.x-3,y:home.y+1},2)
  if(stage.camp.ids.some(id=>g.ids[id])&&own.filter(e=>soldiers.includes(e.type)).length<4)
    recruit(g,0,'spear',{x:home.x+3,y:home.y-2},6)
  // Whoever arrives this way was not trained by the player.
  if(g.next!==next)stage.born=g.next
}

// What each step asks for. "cue" picks the next small move from the state of
// the game, so a player can take a detour and still find the way back.
//   say   one short sentence      more  a second, quieter line
//   help  the same thing in more detail, for somebody who is stuck
//   at    what the ring marks: a unit, a tile, a line or a button
//   show  something on the field to look at meanwhile
const button=selector=>({button:selector})
const cancel={id:'cancel',say:'Tap Cancel to go back.',help:'Cancel is at the bottom left.',at:button('#orders [data-act="cancel"]')}
const letGo=(id,say)=>({id,say,help:'The {x} button is above Army. It lets go of whatever is selected.',at:{release:true}})
const pickVillager=say=>({id:'pick',say,help:'The button with the hammer, on the left side.',at:button('#touch-vil')})

export function lessonSteps({g,stage}){
  const camp=()=>stage.camp.ids.some(id=>g.ids[id])
  const idleHand=v=>{
    const star=g.ids[stage.star]
    if(star&&star.p===0)return star
    return v.own.find(e=>e.type==='worker'&&!e.order)||v.own.find(e=>e.type==='worker')
  }
  const ore=v=>{
    const from=v.workers[0]||idleHand(v)||g.ids[stage.home]
    let best,far=Infinity
    for(const e of g.entities)if(e.type==='gold'&&g.masks[0][cell(e.x,e.y)]&&dist(e,from)<far){best=e;far=dist(e,from)}
    return best
  }
  let plot,line
  return [
    {id:'look',praise:'Now put your town to work.',
      done:v=>v.moved>=3||v.zoomed>=.16,
      cue:()=>({id:'look',say:'Drag to look around. Pinch to zoom.',help:'Slide one finger across the map.',at:{swipe:true}})},
    {id:'gold',praise:'They mine until you say otherwise.',
      done:v=>v.facts.mining,
      cue(v){
        if(v.mode)return cancel
        if(v.workers.length)return {id:'ore',say:'Now tap the gold to mine it.',help:'The gold is inside the ring. One quick tap.',at:{id:ore(v)?.id}}
        return {id:'villager',say:'Tap a villager.',help:'The villager is inside the ring. One quick tap.',at:{id:idleHand(v)?.id}}
      }},
    {id:'letgo',praise:'Nothing selected. The work goes on.',
      done:v=>!v.selected.length&&!v.mode,
      cue:v=>v.mode?cancel:letGo('letgo','Tap {x} to let go. They keep mining.')},
    {id:'train',praise:'More villagers, more of everything.',
      done:v=>v.facts.trained,
      cue(v){
        if(v.mode)return cancel
        if(v.selected.some(e=>e.id===stage.home))return {id:'worker',say:'Tap Villager to train another one.',
          help:'The first button at the bottom.',at:button('#orders [data-type="worker"]')}
        // With a villager in hand, a tap on the Town Center means shelter.
        if(v.workers.length)return letGo('first','First tap {x} to let go.')
        return {id:'town',say:'Tap your Town Center.',help:'The big building inside the ring.',at:{id:stage.home}}
      }},
    {id:'house',praise:'It goes up on its own.',
      done:v=>v.facts.housed,
      cue(v){
        if(v.mode==='build'&&!isFence(v.build)){
          plot=plot&&canBuild(g,0,'house',plot.x,plot.y)?plot:housePlot(g,g.ids[stage.home],stage.camp)
          return {id:'plot',say:'Tap clear ground to build it.',help:'The grass inside the ring. One quick tap.',at:{tile:plot}}
        }
        if(v.mode)return cancel
        if(!v.workers.length)return pickVillager('Tap Villager to pick one.')
        return {id:'card',say:'Tap House.',help:'The House button at the bottom.',at:button('#orders [data-type="house"]')}
      }},
    {id:'wall',praise:'Walls hold on to cliffs and water too.',
      done:v=>v.facts.walled,
      cue(v){
        if(v.mode==='build'&&isFence(v.build)){
          line=line&&g.masks[0][cell(line.from.x,line.from.y)]&&canBuild(g,0,'palisade',line.from.x,line.from.y)?line:
            wallPlot(g,g.ids[stage.home],stage.camp)
          const more='You can build anywhere you have explored. Striped ground is unexplored.'
          return v.anchored?{id:'end',say:'Now tap where the wall ends.',more,help:'Anywhere in a straight line from the start.',at:{tile:line?.to}}:
            {id:'line',say:'Draw a line with your finger.',more,help:'Put a finger on one end and slide to the other.',at:{line}}
        }
        if(v.mode)return cancel
        if(!v.workers.length)return pickVillager('Tap Villager again.')
        return v.catalog?{id:'palisade',say:'Tap Palisade, a wooden wall.',help:'The Palisade button is inside the ring.',at:button('#orders [data-type="palisade"]')}:
          {id:'plans',say:'Tap Build to see everything.',help:'The Build button at the bottom left.',at:button('#orders [data-act="buildMenu"]')}
      }},
    {id:'army',praise:'The camp has fallen!',
      done:()=>!camp(),
      cue(v){
        if(v.troops.length&&v.mode==='attackMove')return {id:'target',say:'Tap the enemy camp.',help:'The hut inside the ring. One quick tap.',at:{id:stage.camp.ids.find(id=>g.ids[id]),camp:true}}
        if(v.facts.marching)return {id:'march',say:'Watch them win.',help:'Your soldiers are on their way.',at:null,patient:true}
        if(v.mode&&v.mode!=='box')return cancel
        const troop=v.own.find(e=>stage.army.includes(e.id))||v.own.find(e=>soldiers.includes(e.type)),show=troop&&{id:troop.id}
        if(v.troops.length)return {id:'attack',say:'Tap Attack.',help:'The red button at the bottom.',at:button('#army-attack'),show}
        return {id:'army',say:'Tap Army to pick every soldier.',help:'The Army button is at the bottom right.',at:button('#army'),show}
      }}
  ]
}

// One place decides what is on screen. Times are in milliseconds and passed
// in, so the lesson runs the same in a test as on a phone.
export const pace={praise:1350,quick:450,nudge:9000,offer:21000}
export function createTutor(game,stage){
  const g=game,steps=lessonSteps({g,stage}),facts={mining:false,trained:false,housed:false,walled:false,marching:false}
  const passed=new Set()
  let index=0,phase='do',until=0,key='',since=0,checked=-Infinity
  let out={phase,index,total:steps.length,cue:null,help:0,praise:'',step:steps[0].id}
  function look(view){
    const own=g.entities.filter(e=>e.p===0&&e.hp>0)
    const selected=view.selected.map(id=>g.ids[id]).filter(Boolean)
    const mine=selected.filter(e=>e.p===0)
    const gold=e=>e.type==='worker'&&e.order?.kind==='gather'&&e.order.resource==='gold'
    if(own.some(gold))facts.mining=true
    const home=g.ids[stage.home]
    if(home?.queue?.some(job=>job.type==='worker')||own.some(e=>e.type==='worker'&&e.id>=stage.born))facts.trained=true
    if(own.some(e=>building(e)&&!isFence(e.type)&&e.id>=stage.born))facts.housed=true
    if(own.filter(e=>isFence(e.type)&&e.id>=stage.born).length>1)facts.walled=true
    const camp=stage.camp
    facts.marching=own.some(e=>soldiers.includes(e.type)&&(camp.ids.includes(e.foe)||
      ['attack','attackMove','move'].includes(e.order?.kind)&&dist(e.order,camp)<6))
    return {...view,own,selected,facts,workers:mine.filter(e=>e.type==='worker'),troops:mine.filter(e=>soldiers.includes(e.type))}
  }
  function next(now){
    index++
    phase=index<steps.length?'do':'over'
    key='';since=now
  }
  function finish(now,quick=false){
    passed.add(steps[index].id)
    phase='done';until=now+(quick?pace.quick:pace.praise)
  }
  function update(view){
    const {now}=view
    if(now-checked>=1000){checked=now;tend(g,stage)}
    const v=look(view)
    if(phase==='done'&&now>=until){
      next(now)
      // Whatever has been done along the way needs no lesson any more.
      while(phase==='do'&&steps[index].done(v)){passed.add(steps[index].id);next(now)}
    }
    if(phase==='do'&&steps[index].done(v))finish(now)
    const step=steps[Math.min(index,steps.length-1)]
    let cue=null,help=0
    if(phase==='do'){
      cue=step.cue(v)
      const name=step.id+':'+cue.id
      if(key!==name){key=name;since=now}
      const waited=now-since
      help=waited>=pace.offer?2:waited>=pace.nudge?1:0
      if(cue.patient)help=waited>=pace.offer?2:0
    }
    return out={phase,index,total:steps.length,cue,help,praise:phase==='done'?step.praise:'',step:step.id,passed}
  }
  return {update,
    // Move on without the praise. Nothing later depends on a skipped step.
    skip(now){if(phase==='do')finish(now,true)},
    get state(){return out}}
}
