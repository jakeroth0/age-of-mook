// The hands-on tutorial without a page: the field it is played on, and when
// each step is and is not finished. Time is passed in, so nothing waits.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createLesson,createTutor,housePlot,wallPlot,lessonSteps,pace} from '../public/game/first-steps.js'
import {command,tick,canBuild,place,clean,statsFor,plotMap} from '../public/game/sim.js'
import {planWall} from '../public/game/wall-plan.js'

const dist=(a,b)=>Math.hypot(a.x-b.x,a.y-b.y)
const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)
// A player with a finger, reduced to what the tutorial can see.
function lesson(options){
  const {g,stage}=createLesson(options),tutor=createTutor(g,stage)
  const view={now:0,selected:[],mode:'',build:null,catalog:false,anchored:false,moved:0,zoomed:0}
  let state=tutor.update(view)
  const mine=type=>g.entities.filter(e=>e.p===0&&e.type===type)
  const run=(ms=100)=>{for(let i=0;i<ms/100;i++){view.now+=100;tick(g);state=tutor.update(view)}return state}
  const order=cmd=>assert.equal(command(g,0,cmd),undefined)
  // Look again, or wait for the praise to pass and the next step to begin.
  const see=()=>run(100),next=()=>{while(state.phase==='done')run(100);return state}
  return {g,stage,tutor,view,mine,run,order,see,next,step:()=>state.step,cue:()=>state.cue?.id,get state(){return state},
    home:()=>g.ids[stage.home],gold:()=>g.entities.filter(e=>e.type==='gold').sort((a,b)=>dist(a,g.ids[stage.home])-dist(b,g.ids[stage.home]))[0]}
}
const reach={look:s=>{s.view.moved=4},
  gold:s=>{const [w]=s.mine('worker').filter(e=>!e.order);s.view.selected=[w.id];s.order({kind:'target',ids:[w.id],target:s.gold().id})},
  letgo:s=>{s.view.selected=[]},
  train:s=>{s.view.selected=[s.stage.home];s.order({kind:'train',id:s.stage.home,type:'worker'})},
  house:s=>{const at=housePlot(s.g,s.home(),s.stage.camp),w=s.mine('worker')[0];s.view.selected=[w.id];s.order({kind:'build',type:'house',ids:[w.id],...at})},
  wall:s=>{const {from,to}=wallPlot(s.g,s.home(),s.stage.camp),w=s.mine('worker')[0]
    s.order({kind:'build',type:'palisade',ids:[w.id],x:from.x,y:from.y,x2:to.x,y2:to.y})}}
const play=(s,...steps)=>{for(const step of steps){assert.equal(s.step(),step);reach[step](s);s.see();assert.equal(s.state.phase,'done',step);s.next()}}

test('nobody attacks anybody for three minutes, whichever clan is learning',()=>{
  for(const faction of ['mooks','burd','mooch','salmon','husky','josh','davis']){
    const {g,stage}=createLesson({faction}),home=g.ids[stage.home]
    const health=()=>g.entities.filter(e=>e.p>=0).map(e=>e.id+':'+e.hp).join()
    const before=health()
    for(let i=0;i<1800;i++)tick(g)
    assert.equal(health(),before,faction)
    assert.equal(g.fx.length,0,faction)
    assert.equal(g.winner,null)
    assert.ok(g.players.every(p=>!p.bot))
    // In sight of the town and out of reach of its arrows.
    assert.equal(g.masks[0][cell(stage.camp)],2)
    assert.ok(dist(home,stage.camp)>statsFor(home).range+2)
    assert.ok(g.players[1].faction!==faction)
  }
})

test('the ring asks for spots that really work and can be seen',()=>{
  const {g,stage}=createLesson(),home=g.ids[stage.home]
  const plot=housePlot(g,home,stage.camp)
  assert.ok(canBuild(g,0,'house',plot.x,plot.y))
  // Not behind the Town Center, where the roof would cover it.
  const across=Math.abs(plot.x-plot.y-home.x+home.y)*33,above=(home.x+home.y-plot.x-plot.y)*17
  assert.ok(above<=0||across>90,'house at '+plot.x+','+plot.y)
  const {from,to}=wallPlot(g,home,stage.camp)
  const plan=planWall(from,to,plotMap(g,0,'palisade'))
  assert.equal(plan.points.length,6)
  assert.ok(!plan.reason&&!plan.detour&&(from.x===to.x||from.y===to.y))
  assert.ok(dist({x:(from.x+to.x)/2,y:(from.y+to.y)/2},stage.camp)>6)
  assert.ok(stage.army.length>=8)
  for(const id of stage.army)assert.ok(dist(g.ids[id],home)<11)
})

test('every step waits for the real thing and nothing less',()=>{
  const s=lesson()
  assert.equal(s.cue(),'look')
  s.view.moved=2.9;s.run(800)
  assert.equal(s.state.phase,'do')
  s.view.moved=3;s.see()
  assert.equal(s.state.phase,'done')
  assert.ok(s.state.praise)
  s.next()

  // A villager, then gold. A scout or a villager on food is not it.
  assert.equal(s.step(),'gold');assert.equal(s.cue(),'villager')
  const waiting=s.g.ids[s.state.cue.at.id]
  assert.equal(waiting.type,'worker');assert.equal(waiting.order,null)
  s.view.selected=[s.mine('scout')[0].id];s.see()
  assert.equal(s.cue(),'villager')
  s.view.selected=[waiting.id];s.see()
  assert.equal(s.cue(),'ore');assert.equal(s.g.ids[s.state.cue.at.id].type,'gold')
  s.order({kind:'target',ids:[waiting.id],target:s.g.entities.find(e=>e.type==='food').id});s.see()
  assert.equal(s.state.phase,'do')
  s.order({kind:'target',ids:[waiting.id],target:s.state.cue.at.id});s.see()
  assert.equal(s.state.phase,'done');s.next()

  // Letting go means nothing is selected any more, however it was done.
  assert.equal(s.step(),'letgo');s.run(700)
  assert.equal(s.state.phase,'do');assert.deepEqual(s.state.cue.at,{release:true})
  s.view.selected=[];s.see()
  assert.equal(s.state.phase,'done');s.next()

  assert.equal(s.step(),'train');assert.equal(s.cue(),'town');assert.equal(s.state.cue.at.id,s.stage.home)
  // A tap on the Town Center would send this villager into shelter.
  s.view.selected=[waiting.id];s.see();assert.equal(s.cue(),'first')
  s.view.selected=[s.stage.home];s.see();assert.equal(s.cue(),'worker')
  s.order({kind:'train',id:s.stage.home,type:'scout'});s.see()
  assert.equal(s.state.phase,'do')
  s.order({kind:'train',id:s.stage.home,type:'worker'});s.see()
  assert.equal(s.state.phase,'done');s.next()

  assert.equal(s.step(),'house');assert.equal(s.cue(),'pick')
  s.view.selected=[waiting.id];s.see();assert.equal(s.cue(),'card')
  s.view.mode='build';s.view.build='house';s.see();assert.equal(s.cue(),'plot')
  const {tile}=s.state.cue.at
  assert.equal(s.state.phase,'do')
  s.order({kind:'build',type:'house',ids:[waiting.id],x:tile.x,y:tile.y});s.view.mode='';s.see()
  assert.equal(s.state.phase,'done');s.next()

  assert.equal(s.step(),'wall');assert.equal(s.cue(),'plans')
  s.view.catalog=true;s.see();assert.equal(s.cue(),'palisade')
  s.view.catalog=false;s.view.mode='build';s.view.build='palisade';s.see();assert.equal(s.cue(),'line')
  assert.match(s.state.cue.more,/explored.*Striped/)
  const {from,to}=s.state.cue.at.line
  s.view.anchored=true;s.see();assert.equal(s.cue(),'end');assert.deepEqual(s.state.cue.at.tile,to)
  // One post is not a wall yet.
  s.order({kind:'build',type:'palisade',ids:[waiting.id],x:from.x,y:from.y});s.see()
  assert.equal(s.state.phase,'do')
  s.order({kind:'build',type:'palisade',ids:[waiting.id],x:from.x,y:from.y,x2:to.x,y2:to.y})
  s.view.mode='';s.view.anchored=false;s.see()
  assert.equal(s.state.phase,'done');s.next()

  assert.equal(s.step(),'army');assert.equal(s.cue(),'army')
  s.view.selected=[...s.stage.army];s.see();assert.equal(s.cue(),'attack')
  s.view.mode='attackMove';s.see();assert.equal(s.cue(),'target')
  const camp=s.g.ids[s.state.cue.at.id]
  assert.equal(camp.p,1)
  s.run(1500);assert.equal(s.state.phase,'do')
  s.order({kind:'attackMove',ids:s.stage.army,x:camp.x,y:camp.y});s.view.mode='';s.see()
  assert.equal(s.cue(),'march')
  const sent=s.view.now
  while(s.state.phase==='do'&&s.view.now-sent<30000)s.run(100)
  assert.equal(s.state.phase,'done')
  assert.ok(s.view.now-sent<12000,'the camp fell after '+(s.view.now-sent)+' ms')
  s.next()
  assert.equal(s.state.phase,'over')
  assert.equal(s.g.winner,null,'a lesson has no result to save')
})

test('sentences are short enough to read at a glance',()=>{
  const {g,stage}=createLesson(),seen=new Map()
  const own=g.entities.filter(e=>e.p===0),workers=own.filter(e=>e.type==='worker'),troops=stage.army.map(id=>g.ids[id])
  for(const step of lessonSteps({g,stage})){
    assert.ok(step.praise.split(' ').length<=9,step.praise)
    for(const selected of [[],workers.slice(0,1),[g.ids[stage.home]],troops])for(const [mode,build] of [['',null],['build','house'],['build','palisade'],['attackMove',null],['power',null]])
      for(const catalog of [false,true])for(const marching of [false,true]){
        const v={selected,own,mode,build,catalog,anchored:catalog,facts:{marching},workers:selected.filter(e=>e.type==='worker'),troops:selected.filter(e=>stage.army.includes(e.id))}
        const cue=step.cue(v)
        seen.set(step.id+':'+cue.id,cue)
      }
  }
  assert.ok(seen.size>=18,[...seen.keys()].join())
  for(const [id,{say,help}] of seen){
    assert.ok(say.split(/\s+/).length<=9&&say.length<=42,id+': '+say)
    assert.ok(help&&help.split(/\s+/).length<=13,id+': '+help)
  }
})

test('work done early counts and is not asked for again',()=>{
  const s=lesson()
  for(const step of ['gold','train','house','wall'])reach[step](s)
  s.view.selected=[]
  s.run(500)
  assert.equal(s.step(),'look')
  s.view.zoomed=.3;s.see();s.next()
  assert.equal(s.step(),'army')
  assert.deepEqual([...s.state.passed],['look','gold','letgo','train','house','wall'])
  // Even the fight itself.
  const t=lesson()
  for(const id of t.stage.camp.ids)t.g.ids[id].hp=0
  clean(t.g)
  play(t,'look','gold','letgo','train','house','wall')
  assert.equal(t.state.phase,'over')
})

test('any road leads on: a detour gets its own directions',()=>{
  const s=lesson()
  play(s,'look')
  s.view.mode='power';s.see();assert.equal(s.cue(),'cancel')
  s.view.mode='';s.see();assert.equal(s.cue(),'villager')
  play(s,'gold')
  // A tap on the ground sent them away instead. The way out is the same.
  s.order({kind:'move',ids:s.view.selected,x:20,y:20});s.see();assert.equal(s.cue(),'letgo')
  play(s,'letgo','train')
  const [w]=s.mine('worker')
  s.view.selected=[w.id];s.view.mode='build';s.view.build='palisade';s.see();assert.equal(s.cue(),'cancel')
  // Any building teaches the same thing as a house.
  s.view.build='mill';s.see();assert.equal(s.cue(),'plot')
  const at=housePlot(s.g,s.home());s.order({kind:'build',type:'mill',ids:[w.id],...at});s.view.mode='';s.see()
  assert.equal(s.state.phase,'done');s.next()
  play(s,'wall')
  // Soldiers sent the wrong way are asked for again once they arrive.
  s.view.selected=[...s.stage.army]
  s.order({kind:'move',ids:s.stage.army,x:9,y:9});s.see();assert.equal(s.cue(),'attack')
  // A plain move next to the camp starts the fight just as well.
  s.order({kind:'move',ids:s.stage.army,x:s.stage.camp.x-2,y:s.stage.camp.y});s.see();assert.equal(s.cue(),'march')
  s.run(20000);assert.equal(s.state.phase,'over')
})

test('losing units, resources or patience never ends the lesson',()=>{
  const s=lesson()
  play(s,'look')
  const first=s.state.cue.at.id
  s.g.ids[first].hp=0;clean(s.g);s.see()
  assert.notEqual(s.state.cue.at.id,first);assert.equal(s.g.ids[s.state.cue.at.id].type,'worker')
  for(const w of s.mine('worker'))w.hp=0
  clean(s.g);s.run(1200)
  assert.ok(s.mine('worker').length>=1)
  assert.equal(s.g.ids[s.state.cue.at.id].type,'worker')
  play(s,'gold','letgo')
  // Everybody hides in the Town Center. They are let out again.
  s.order({kind:'target',ids:s.mine('worker').map(w=>w.id),target:s.stage.home});s.run(9000)
  assert.ok(s.mine('worker').length>=1&&!s.home().garrison.length)
  s.g.players[0].food=s.g.players[0].gold=0;s.run(1200)
  assert.ok(s.g.players[0].food>500&&s.g.players[0].gold>500)
  play(s,'train','house','wall')
  for(const id of s.stage.army)s.g.ids[id].hp=0
  clean(s.g);s.run(1200)
  const fresh=s.mine('spear')
  assert.ok(fresh.length>=4)
  s.view.selected=fresh.map(e=>e.id);s.see();assert.equal(s.cue(),'attack')
  s.order({kind:'attackMove',ids:s.view.selected,x:s.stage.camp.x,y:s.stage.camp.y});s.run(25000)
  assert.equal(s.state.phase,'over')
})

test('help grows with time, starts over with every new cue and can be skipped',()=>{
  const s=lesson()
  s.run(pace.nudge-300);assert.equal(s.state.help,0)
  s.run(500);assert.equal(s.state.help,1);assert.ok(s.state.cue.help)
  s.run(pace.offer-pace.nudge);assert.equal(s.state.help,2)
  s.tutor.skip(s.view.now);s.see()
  assert.equal(s.state.phase,'done')
  s.tutor.skip(s.view.now);s.next()
  assert.equal(s.step(),'gold');assert.equal(s.state.help,0)
  s.run(pace.nudge);assert.equal(s.state.help,1)
  s.view.selected=[s.mine('worker')[0].id];s.see()
  assert.equal(s.cue(),'ore');assert.equal(s.state.help,0)
  // Somebody who skips everything still reaches the end.
  for(let i=0;i<9&&s.state.phase!=='over';i++){s.tutor.skip(s.view.now);s.see();s.next()}
  assert.equal(s.state.phase,'over')
})

test('the field survives whatever land it is given',()=>{
  for(const map of ['campus','pond','woods','valley','river','isles'])for(const seed of [3,20,77]){
    const {g,stage}=createLesson({map,seed}),home=g.ids[stage.home]
    for(let i=0;i<300;i++)tick(g)
    assert.ok([...stage.army,...stage.camp.ids].every(id=>g.ids[id]?.hp===g.ids[id]?.maxHp),map+' '+seed)
    assert.ok(housePlot(g,home,stage.camp)&&wallPlot(g,home,stage.camp),map+' '+seed)
    assert.equal(g.masks[0][cell(stage.camp)],2)
  }
})
