import test from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,TYPES} from '../public/game/sim.js'
import * as touch from '../public/game/touch-gestures.js'
globalThis.window??={innerWidth:390,innerHeight:664}
globalThis.document??={addEventListener(){},querySelector(){},hasFocus:()=>true}
const {fieldSelection}=await import('../public/game/controls.js')
const {touchGestures,tapIntent}=touch

const worker={id:1,p:0,x:60,y:70,unit:true}
const scout={id:2,p:0,x:100,y:120,unit:true}
const other={id:3,p:0,x:180,y:240,unit:true}
const town={id:4,p:0,x:80,y:85,producer:true,progress:.2}
const enemy={id:5,p:1,x:70,y:75,unit:true}
const food={id:6,p:-1}
const farm={id:7,p:0}
const tree={id:8,p:-1,type:'wood'}
const hall={id:9,p:0,x:200,y:200,type:'keep',hp:2800,maxHp:2800}

function setup(){
  const handlers={},actions=[],captures=[]
  const map={clientWidth:400,clientHeight:300,setPointerCapture:id=>captures.push(id)}
  const state={tool:'',selected:[],queue:false,busy:false,target:null,done:'',menu:false}
  const ui={wallStart:null,wallAnchor:null,build:null},dragbox={style:{},hidden:true}
  const camera={x:0,y:0,zoom:1}
  const point=(x,y)=>({x:camera.x+x/camera.zoom,y:camera.y+y/camera.zoom})
  const world={camera,point,
    screen:(x,y)=>({x:(x-camera.x)*camera.zoom,y:(y-camera.y)*camera.zoom}),
    hit:(x,y)=>state.pick?state.pick(x,y):state.target}
  const field={
    reset(){state.reset=true},
    click:(target,ev)=>actions.push(['select',target,ev.shiftKey]),
    box:(list,ev)=>actions.push(['box',list,ev.shiftKey])
  }
  const input=touchGestures({
    listen:(node,event,handler)=>{assert.equal(node,map);handlers[event]=handler},
    map,mapPos:ev=>({x:ev.clientX-30,y:ev.clientY-15}),world,field,dragbox,ui,
    zoom(f,x,y){
      const a=point(x,y)
      camera.zoom*=f
      const b=point(x,y)
      camera.x+=a.x-b.x
      camera.y+=a.y-b.y
    },
    pan:(x,y)=>{camera.x+=x/camera.zoom;camera.y+=y/camera.zoom},
    mine:()=>[worker,scout,other,town],unit:e=>!!e.unit,spriteSize:()=>({height:25}),
    mode:()=>state.tool,lineBuild:type=>type==='wall'||type==='palisade',
    at:()=>state.selected,rallyEligible:e=>!!e.producer,pid:0,
    click:(q,ev)=>actions.push(['tap',q,ev,ui.wallStart]),
    goTo:(...args)=>actions.push(['rally',...args]),point:q=>{state.preview=q},
    shift:()=>state.queue,blocked:()=>state.busy,intent:()=>state.done,
    closeMenu:()=>{const open=state.menu;state.menu=false;return open}
  })
  const send=(event,x=100,y=80,id=1,options={})=>{
    const ev={clientX:x+30,clientY:y+15,pointerId:id,pointerType:'touch',timeStamp:100,cancelable:true,
      preventDefault(){this.prevented=true},stopImmediatePropagation(){this.stopped=true},...options}
    handlers[event](ev)
    return ev
  }
  const tap=(x=100,y=80,duration=50)=>{
    send('pointerdown',x,y)
    send('pointerup',x,y,1,{timeStamp:100+duration})
    return actions.at(-1)
  }
  return {send,tap,actions,state,camera,world,ui,dragbox,captures,map,cancel:input.cancel}
}

test('only real touches enter the gesture path, using canvas coordinates and the current queue flag',()=>{
  const {send,state,actions,captures}=setup()
  for(const pointerType of ['mouse','pen']){
    for(const name of ['pointerdown','pointermove','pointerup','pointercancel']){
      const ev=send(name,40,40,1,{pointerType})
      assert.ok(!ev.stopped&&!ev.prevented)
    }
  }
  assert.deepEqual(actions,[])
  assert.deepEqual(captures,[])
  state.selected=[worker]
  state.target=food
  state.queue=true
  const ev=send('pointerdown',44,83,12)
  assert.ok(ev.prevented&&ev.stopped)
  assert.deepEqual(captures,[12])
  send('pointermove',47,82,12)
  send('pointerup',47,82,12)
  assert.deepEqual(actions,[['tap',{x:47,y:82},{button:0,pointerType:'touch',shiftKey:true},null]])
  assert.equal(state.preview,null)
})

test('open ground lets go of a building, and only something worth collecting moves its rally point',()=>{
  const {state,tap}=setup()
  state.selected=[town]
  // A tree hides plenty of open ground on a small screen.
  for(const target of [null,tree]){
    state.target=target
    assert.deepEqual(tap(),['select',null,false])
  }
  state.target=food
  assert.deepEqual(tap(),['rally',{x:100,y:80},food,false,false])
  state.target=worker
  assert.deepEqual(tap(),['select',worker,false])
  // With a villager in the selection the ground is a destination again.
  state.target=null
  state.selected.push(worker)
  assert.equal(tap()[0],'tap')
  state.selected=[town]
  for(const tool of ['rally','attackMove','power','garrison','move','spell']){
    state.tool=tool
    assert.equal(tap()[0],'tap')
  }
})

test('after a finished queue the next tap lets go, unless it picks something of yours',()=>{
  const {state,tap}=setup()
  state.selected=[worker]
  state.done='queue'
  for(const target of [null,food,tree,enemy]){
    state.target=target
    assert.deepEqual(tap(),['select',null,false],target?.type)
  }
  for(const target of [scout,town,farm,hall]){
    state.target=target
    assert.deepEqual(tap(),['select',target,false])
  }
  // A near miss still counts, but not on the unit the player is leaving.
  state.target=null
  state.pick=(x,y)=>y===72?scout:null
  assert.deepEqual(tap(),['select',scout,false])
  state.pick=(x,y)=>y===72?worker:null
  assert.deepEqual(tap(),['select',null,false])
  // Tools the player arms meanwhile keep their aim.
  state.tool='move'
  assert.equal(tap()[0],'tap')
})

test('villagers with a job keep it when the player taps open ground, and can be given another',()=>{
  const {state,tap}=setup()
  state.selected=[worker]
  state.done='work'
  assert.deepEqual(tap(),['select',null,false])
  for(const target of [food,enemy,town,farm,{...hall,hp:900}]){
    state.target=target
    assert.equal(tap()[0],'tap')
  }
  // A sound Town Center has nothing to offer but shelter.
  state.target=hall
  assert.deepEqual(tap(),['select',hall,false])
  state.done=''
  assert.equal(tap()[0],'tap')
})

test('a tap beside the open building menu closes it and gives no order',()=>{
  const {state,tap,actions}=setup()
  state.selected=[worker]
  state.menu=true
  tap()
  assert.deepEqual(actions,[])
  assert.equal(tap()[0],'tap')
})

test('hold to inspect without issuing an order or moving on empty terrain',()=>{
  const {state,tap}=setup()
  state.selected=[worker]
  for(const target of [farm,town,enemy,null]){
    state.target=target
    assert.equal(tap()[0],'tap')
    assert.deepEqual(tap(30,80,500),['select',target,false])
  }
  state.pick=(x,y)=>y===72?scout:null
  state.selected=[]
  assert.deepEqual(tap(),['select',scout,false])
  state.pick=(x,y)=>y===72?enemy:null
  assert.equal(tap()[0],'tap')
  // Clearing the selection has to work in the middle of a queue as well.
  state.pick=null
  state.queue=true
  state.selected=[worker]
  assert.deepEqual(tap(30,80,500),['select',null,false])
})

test('pan never fires a tap, including a swipe coalesced into the release event',()=>{
  const {send,actions,camera}=setup()
  send('pointerdown',125,70)
  send('pointermove',128,70)
  assert.equal(camera.x,0)
  send('pointermove',150,80)
  send('pointerup',155,85)
  assert.deepEqual(camera,{x:-30,y:-15,zoom:1})
  send('pointerdown',155,85)
  send('pointerup',125,70)
  assert.deepEqual(camera,{x:0,y:0,zoom:1})
  assert.deepEqual(actions,[])
})

test('pinch tracks a moving midpoint, abandons wall previews, and allows one-finger panning after release',()=>{
  const {send,actions,state,ui,camera,world}=setup()
  state.tool='build'
  ui.build='wall'
  send('pointerdown',80,50,2)
  send('pointermove',100,50,2)
  assert.deepEqual(ui.wallStart,{x:80,y:50})
  send('pointerdown',200,50,3)
  assert.equal(ui.wallStart,null)
  send('pointermove',300,50,3)
  assert.equal(camera.zoom,2)
  assert.deepEqual(world.point(200,50),{x:150,y:50})
  send('pointerup',100,50,2)
  send('lostpointercapture',100,50,2)
  send('pointermove',320,50,3)
  assert.deepEqual(world.point(220,50),{x:150,y:50})
  send('pointerup',320,50,3)
  assert.deepEqual(actions,[])
})

test('box mode selects owned troops intersecting a reverse drag, and Queue never adds to a selection',()=>{
  const {send,actions,state,dragbox}=setup()
  state.tool='box'
  state.queue=true
  send('pointerdown',105,100)
  send('pointermove',50,35)
  assert.equal(dragbox.hidden,false)
  assert.deepEqual(dragbox.style,{left:'50px',top:'35px',width:'55px',height:'65px'})
  send('pointerup',50,35)
  assert.deepEqual(actions,[['box',[worker,scout],false]])
  assert.ok(dragbox.hidden)
})

test('dragged buildings, walls and powers preview and commit once on release, never on cancellation',()=>{
  const {send,actions,state,camera,ui,cancel}=setup()
  for(const [tool,build] of [['build','wall'],['build','palisade'],['build','house'],['power',null],['spell',null]]){
    state.tool=tool
    ui.build=build
    send('pointerdown',90,65)
    send('pointermove',210,150)
    assert.deepEqual(state.preview,{x:210,y:150})
    assert.equal(actions.length,0)
    send('pointerup',210,150)
    const start=build==='wall'||build==='palisade'?{x:90,y:65}:null
    assert.deepEqual(actions.pop(),['tap',{x:210,y:150},{pointerType:'touch',button:0,shiftKey:false},start])
    assert.equal(ui.wallStart,null)
    assert.equal(state.preview,null)
    assert.deepEqual(camera,{x:0,y:0,zoom:1})
  }
  state.tool='build'
  ui.build='wall'
  for(const interrupt of [()=>send('pointercancel'),()=>send('lostpointercapture'),cancel,()=>{state.busy=true}]){
    send('pointerdown',20,30)
    send('pointermove',200,200)
    interrupt()
    send('pointerup',200,200)
    state.busy=false
    assert.equal(ui.wallStart,null)
    assert.deepEqual(actions,[])
  }
  send('pointerdown',20,30)
  send('pointerup',410,200)
  assert.deepEqual(actions,[])
})

test('queued walls retain the previous corner, and releases over HUD controls cannot place structures',()=>{
  const {send,actions,state,map,ui}=setup()
  state.tool='build'
  state.queue=true
  ui.build='wall'
  ui.wallAnchor={x:8,y:10}
  map.ownerDocument={elementFromPoint:()=>({id:'mini'})}
  send('pointerdown',100,50)
  send('pointerup',150,75)
  assert.deepEqual(actions,[])
  map.ownerDocument.elementFromPoint=()=>map
  send('pointerdown',100,50)
  send('pointerup',150,75)
  assert.deepEqual(ui.wallAnchor,{x:8,y:10})
  assert.deepEqual(actions,[['tap',{x:150,y:75},{pointerType:'touch',button:0,shiftKey:true},null]])
})

// Taps on a real match, ten pixels to a tile. Ground and resources are orders
// for selected units, like on the battle screen.
function match(){
  const g=createGame({seed:2891,map:'valley',players:[{faction:'salmon'},{faction:'husky'}]})
  const handlers={},map={clientWidth:800,clientHeight:800,setPointerCapture(){}}
  const unit=e=>TYPES[e.type].kind==='unit',mine=()=>g.entities.filter(e=>e.p===0)
  let picked=[],queued=false,now=0
  const at=()=>picked.map(id=>g.ids[id]).filter(Boolean)
  const intent=tapIntent?.({at,pid:0})
  const field=fieldSelection({pid:0,at,mine,inView:()=>true,select(list){intent?.fresh();picked=list.map(e=>e.id)}})
  const world={point:(x,y)=>({x:x/10,y:y/10}),screen:(x,y)=>({x:x*10,y:y*10}),
    hit:(x,y)=>g.entities.find(e=>Math.hypot(e.x-x/10,e.y-y/10)<.6)||null}
  const order=cmd=>{
    assert.equal(command(g,0,cmd),undefined)
    intent?.sent(cmd)
  }
  touchGestures({map,field,world,mine,unit,at,pid:0,ui:{},dragbox:{},listen:(node,event,f)=>{handlers[event]=f},
    mapPos:ev=>({x:ev.clientX,y:ev.clientY}),spriteSize:()=>({height:0}),mode:()=>'',lineBuild:()=>false,
    rallyEligible:()=>false,point(){},pan(){},zoom(){},goTo(){},shift:()=>queued,intent:intent?.state,
    click(q,ev){
      const e=world.hit(q.x,q.y),ids=at().filter(unit).map(u=>u.id),{x,y}=world.point(q.x,q.y)
      if(ids.length&&(!e||e.p<0))order({ids,append:ev.shiftKey,...(e?{kind:'target',target:e.id}:{kind:'move',x,y})})
      else field.click(e,ev)
    }})
  return {g,at,order,
    tap(x,y){
      const ev={clientX:x*10,clientY:y*10,pointerId:1,pointerType:'touch',timeStamp:now+=900,preventDefault(){},stopImmediatePropagation(){}}
      handlers.pointerdown(ev)
      handlers.pointerup({...ev,timeStamp:now+=60})
    },
    pick(e){this.tap(e.x,e.y);assert.deepEqual(at(),[e])},
    queue(on){queued=on;return intent?.queue(on)}
  }
}
const plan=e=>[e.order,...e.pending].map(o=>o.kind==='move'?[o.x,o.y]:o.kind)

test('three queued orders survive the tap that lets go of the villager',()=>{
  const m=match(),villager=m.g.entities.find(e=>e.p===0&&e.type==='worker')
  m.order({kind:'stop',ids:[villager.id]})
  m.pick(villager)
  const stops=[[19.2,24.4],[22.1,21.3],[25.3,17.2]]
  m.queue(true)
  for(const [x,y] of stops)m.tap(x,y)
  m.queue(false)
  assert.deepEqual(plan(villager),stops)
  m.tap(20.3,19.1)
  assert.deepEqual(plan(villager),stops,'the tap must not replace the route')
  assert.deepEqual(m.at(),[])
  // Nothing is selected any more, so further taps cannot disturb it either.
  m.tap(23.4,23.2)
  assert.deepEqual(plan(villager),stops)
  // Picked again, the villager follows the next tap as usual.
  m.pick(villager)
  m.tap(20.3,19.1)
  assert.deepEqual(plan(villager),[[20.3,19.1]])
})

test('soldiers and scouts follow every tap, villagers stay on a job once they have one',()=>{
  const m=match(),find=type=>m.g.entities.find(e=>e.p===0&&e.type===type)
  const scout=find('scout'),villager=find('worker')
  m.pick(scout)
  for(const spot of [[19.2,24.4],[22.1,21.3]]){
    m.tap(...spot)
    assert.deepEqual(plan(scout),[spot])
    assert.deepEqual(m.at(),[scout])
  }
  const gold=m.g.entities.filter(e=>e.type==='gold').sort((a,b)=>Math.hypot(a.x-villager.x,a.y-villager.y)-Math.hypot(b.x-villager.x,b.y-villager.y))[0]
  m.pick(villager)
  m.tap(19.2,24.4)
  assert.deepEqual(plan(villager),[[19.2,24.4]])
  m.tap(gold.x,gold.y)
  assert.deepEqual([villager.order.kind,villager.order.target],['gather',gold.id])
  m.tap(22.1,21.3)
  assert.deepEqual([villager.order.kind,villager.order.target],['gather',gold.id])
  assert.deepEqual(m.at(),[])
})

test('what the next tap means follows the orders that really went out',t=>{
  let now=1000
  t.mock.method(performance,'now',()=>now)
  const villagers=[{id:1,p:0,type:'worker'},{id:2,p:0,type:'worker'}],spear={id:3,p:0,type:'spear'}
  let list=villagers
  const intent=tapIntent({at:()=>list,pid:0}),build={kind:'build',ids:[1,2]}
  assert.equal(intent.state(),'')
  // Switching Queue on and off without adding anything changes nothing.
  assert.equal(intent.queue(true),false)
  assert.equal(intent.queue(false),false)
  assert.equal(intent.state(),'')
  intent.sent(build)
  assert.equal(intent.state(),'work')
  intent.queue(true)
  assert.equal(intent.state(),'','while Queue is on, every tap adds an order')
  assert.equal(intent.queue(false),false)
  assert.equal(intent.state(),'work')
  intent.queue(true)
  intent.sent({...build,append:true})
  assert.equal(intent.queue(false),true)
  assert.equal(intent.state(),'queue')
  // A helper, a building or a power gives this selection nothing new to do.
  intent.sent({kind:'move',ids:[44]})
  intent.sent({kind:'train',id:9})
  intent.sent({kind:'power'})
  assert.equal(intent.state(),'queue')
  intent.sent({kind:'move',ids:[1,2]})
  assert.equal(intent.state(),'')
  intent.sent({kind:'target',ids:[1],target:6})
  assert.equal(intent.state(),'work')
  intent.sent({kind:'target',ids:[1],target:5},true)
  assert.equal(intent.state(),'','villagers in a fight can still be told to run')
  intent.sent(build)
  intent.fresh()
  assert.equal(intent.state(),'')
  list=[...villagers,spear]
  intent.sent({kind:'target',ids:[1,2,3],target:6})
  assert.equal(intent.state(),'','troops go wherever the next tap points')
  // Once the work is done there is nothing left to protect. A route that was
  // queued on purpose still ends with the tap the player was promised.
  list=villagers
  intent.sent(build)
  now+=2000
  assert.equal(intent.state(),'work','the order may still be on its way')
  now+=1000
  assert.equal(intent.state(),'')
  villagers[1].order={kind:'build',target:9}
  assert.equal(intent.state(),'work')
  delete villagers[1].order
  intent.queue(true)
  intent.sent({...build,append:true})
  intent.queue(false)
  now+=9000
  assert.equal(intent.state(),'queue')
})
