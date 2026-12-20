import test from 'node:test'
import assert from 'node:assert/strict'
import {touchGestures} from '../public/game/touch-gestures.js'

const worker={id:1,p:0,x:60,y:70,unit:true}
const scout={id:2,p:0,x:100,y:120,unit:true}
const other={id:3,p:0,x:180,y:240,unit:true}
const town={id:4,p:0,x:80,y:85,producer:true,progress:.2}
const enemy={id:5,p:1,x:70,y:75,unit:true}
const food={id:6,p:-1}
const farm={id:7,p:0}

function setup(){
  const handlers={},actions=[],captures=[]
  const map={clientWidth:400,clientHeight:300,setPointerCapture:id=>captures.push(id)}
  const state={tool:'',selected:[],queue:false,busy:false,target:null}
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
    shift:()=>state.queue,blocked:()=>state.busy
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

test('taps rally unfinished producers, while friendly taps and armed tools keep their usual behavior',()=>{
  const {state,tap}=setup()
  state.selected=[town]
  assert.deepEqual(tap(),['rally',{x:100,y:80},null,false,false])
  state.target=food
  assert.deepEqual(tap(),['rally',{x:100,y:80},food,false,false])
  state.target=worker
  assert.equal(tap()[0],'tap')
  state.target=null
  state.selected.push(worker)
  assert.equal(tap()[0],'tap')
  state.selected=[town]
  for(const tool of ['rally','attackMove','power','garrison','move','spell']){
    state.tool=tool
    assert.equal(tap()[0],'tap')
  }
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

test('box mode selects owned troops intersecting a reverse drag and honors queued selection',()=>{
  const {send,actions,state,dragbox}=setup()
  state.tool='box'
  state.queue=true
  send('pointerdown',105,100)
  send('pointermove',50,35)
  assert.equal(dragbox.hidden,false)
  assert.deepEqual(dragbox.style,{left:'50px',top:'35px',width:'55px',height:'65px'})
  send('pointerup',50,35)
  assert.deepEqual(actions,[['box',[worker,scout],true]])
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
