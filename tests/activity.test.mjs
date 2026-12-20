import {test} from 'node:test'
import assert from 'node:assert/strict'
import {battleActivity, productionRows, raidTracker} from '../public/game/activity.js'
import {createGame, command, tick, schoolTime, TYPES} from '../public/game/sim.js'
import {PATHS} from '../public/game/paths.js'
import {unitName} from '../public/game/lineups.js'

test('global queue keeps orders, age paths and progress local to the player',()=>{
  const g=createGame({seed:42,map:'valley',players:[{faction:'mooks'},{faction:'josh'}]})
  Object.assign(g.players[0],{food:5000,gold:5000,wood:5000})
  const keep=pid=>g.entities.find(e=>e.type==='keep'&&e.p===pid)
  const train=(pid,type,branch)=>assert.equal(command(g,pid,{kind:'train',id:keep(pid).id,type,branch}),undefined)
  const rows=()=>productionRows(g,0,job=>job.type==='age'?PATHS.mooks[2][job.branch].name:unitName('mooks',job.type))
  train(1,'worker')
  assert.deepEqual(rows(),[])
  train(0,'worker')
  train(0,'age',1)
  train(0,'scout')
  const [first]=rows()
  assert.equal(first.id,keep(0).id)
  assert.deepEqual(first.jobs,[unitName('mooks','worker'),'Age II · '+PATHS.mooks[2][1].name,unitName('mooks','scout')])
  assert.equal(first.kind,'Training')
  assert.equal(first.progress,0)
  const time=keep(0).queue[0].total
  for(let i=0;i<time;i++){
    if(i===time/2)assert.equal(rows()[0].progress,50)
    tick(g)
  }
  assert.equal(rows()[0].kind,'Age II')
  assert.deepEqual(rows()[0].jobs,first.jobs.slice(1))
  g.winner=0
  assert.deepEqual(rows(),[])
})

test('separate schools and research show live timers, bonus speed and stalls without changing simulation',()=>{
  const p={productionBonus:20,pop:6,reserved:1,cap:12}
  const school={id:1,type:'school',autoType:'spear',autoLeft:schoolTime('spear')/2,p:0,hp:100,progress:1}
  const mill={id:3,type:'mill',p:0,hp:100,progress:1,queue:[{type:'tools',left:120,total:120}]}
  const g={players:[p],winner:null,entities:[school,{...school,id:2,paused:true},mill,
    {...mill,id:4,hp:0},{...mill,id:5,progress:0.5},{...mill,id:6,p:1}]}
  const rows=()=>productionRows(g,0,job=>TYPES[job.type].name)
  const original=structuredClone(g)
  assert.deepEqual(rows().map(r=>[r.id,r.kind,r.progress,r.state]),[
    [1,'Auto',50,'19s'],[2,'Auto',50,'Paused'],[3,'Research',0,'10s']
  ])
  assert.deepEqual(g,original)
  p.cap=7
  assert.equal(rows()[0].state,'Pop full')
  p.cap=12
  school.autoLeft=0
  assert.equal(rows()[0].state,'Exit blocked')
  mill.stun=2
  assert.equal(rows()[2].state,'Stunned')
})

test('production strip focuses active buildings, counts overflow orders and opens the regular queue',t=>{
  // Model the small set of DOM operations used by the activity panel.
  function element(){
    const parts={},attrs={}
    return {
      dataset:{},children:[],textContent:'',classList:{toggle(){}},style:{setProperty(){}},
      set innerHTML(html){this.children=Array.from(html.matchAll(/<(?:strong|small|span|i|b|em)>/g),element)},
      append(...nodes){this.children.push(...nodes)},
      contains(node){return node===this||this.children.includes(node)},
      querySelector(key){return parts[key]??=element()},
      setAttribute(k,v){attrs[k]=String(v)},
      getAttribute(k){return attrs[k]}
    }
  }
  globalThis.window=element()
  globalThis.document={createElement:element}
  t.after(()=>{delete globalThis.window;delete globalThis.document})
  const board=element(),bar=board.querySelector('.shortcuts'),field=board.querySelector('.fieldview')
  const job=type=>({type,total:100,left:50})
  const site=(id,type,...jobs)=>({id,type,queue:jobs.map(job),p:0,hp:100,progress:1})
  const entities=[site(12,'keep','worker','scout'),site(18,'mill','tools'),site(21,'stable','rider')]
  const g={players:[{cap:50,pop:4}],winner:null,tick:1,fx:[],entities,ids:Object.fromEntries(entities.map(e=>[e.id,e]))}
  const selected=[]
  const update=battleActivity({board,mini:{parentElement:element()},pid:0,g,listen:(el,key,fn)=>el[key]=fn,
    select:(...args)=>selected.push(args),queueName:job=>TYPES[job.type].name,binding:()=>'Unbound'})
  update()
  const [first,second,more]=board.querySelector('#work-strip').children
  const panel=field.children[0],toggle=bar.children[0]
  assert.equal(first.children[1].textContent,'Villager')
  assert.equal(first.children[2].textContent,'5s')
  assert.equal(first.children[3].style.width,'50%')
  assert.equal(second.dataset.job,'tools')
  assert.equal(more.textContent,'+2')
  assert.match(first.dataset.tip,/Town Center.*Villager/)
  second.click()
  assert.deepEqual(selected,[[[entities[1]],false,true]])
  more.click()
  assert.equal(panel.hidden,false)
  assert.equal(panel.querySelector('div').children.length,3)
  assert.equal(toggle.getAttribute('aria-expanded'),'true')
  board.pointerdown({target:more})
  more.click()
  assert.equal(panel.hidden,true)
  toggle.click()
  assert.equal(more.getAttribute('aria-expanded'),'true')
  first.click()
  assert.equal(panel.hidden,true)
  entities[0].queue=[]
  entities[1].stun=2
  update()
  assert.equal(more.textContent,'All')
  assert.equal(first.children[2].textContent,'Stunned')
  second.click()
  assert.deepEqual(selected.at(-1),[[entities[2]],false,true])
  g.winner=0
  update()
  assert.ok(first.hidden&&second.hidden&&more.hidden)
})

test('nearby hits share a raid, favor vulnerable workers, ignore enemy hits and expire on the game clock',()=>{
  const signals=[],track=raidTracker()
  const g={players:[{}],winner:null,tick:0,fx:[],entities:[
    {p:1,type:'worker',x:20,y:35,hurt:0},
    {p:0,type:'spear',x:3,y:4,hurt:0},
    {p:0,type:'worker',x:6,y:9,hurt:0,order:{kind:'gather',resource:'gold'}}
  ]}
  const read=()=>track(g,0,point=>signals.push(point))
  assert.deepEqual(read().map(r=>[r.label,r.x,r.y]),[['Gold miners',6,9]])
  assert.deepEqual(signals,[{x:6,y:9}])
  assert.equal(read().length,1)
  g.tick=5
  g.entities[1].hurt=5
  assert.equal(read()[0].label,'Gold miners')
  g.tick=25
  g.entities.push({p:0,type:'keep',hurt:25,x:4,y:7})
  assert.equal(read()[0].label,'Town Center')
  assert.equal(signals.length,1)
  g.tick=94
  assert.equal(read().length,1)
  g.tick=95
  assert.deepEqual(read(),[])
})

test('raid tracker catches one-hit deaths and bounds markers and sounds across distant attacks',()=>{
  const track=raidTracker(),signals=[]
  const g={players:[{}],winner:null,tick:50,fx:[],entities:[{p:0,type:'keep',x:23,y:45,hurt:15}]}
  const read=()=>track(g,0,point=>signals.push(point))
  assert.deepEqual(read(),[])
  g.fx.push({p:0,type:'death',eType:'worker',x:8,y:9,tick:50},{p:1,type:'death',eType:'keep',x:48,y:3,tick:50})
  assert.equal(read()[0].label,'Villagers')
  for(let i=1;i<=3;i++){
    g.tick+=10
    g.entities.push({p:0,type:'mill',x:8+i*15,y:9,hurt:g.tick})
    read()
  }
  assert.deepEqual(read().map(r=>r.x),[53,38,23])
  assert.deepEqual(signals,[{x:8,y:9},{x:53,y:9}])
  g.players[0].dead=true
  assert.deepEqual(read(),[])
})
