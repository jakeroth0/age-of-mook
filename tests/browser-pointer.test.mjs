import test from 'node:test'
import assert from 'node:assert/strict'

globalThis.window={innerWidth:1440,innerHeight:900}
globalThis.document={addEventListener(){},querySelector(){},hasFocus:()=>true}
const {edgeScrolling,fieldSelection}=await import('../public/game/controls.js')

function camera(){
  const events={},steps=[]
  let busy=false
  const edge=edgeScrolling({
    listen:(node,name,handler,options)=>{
      if(name==='pointermove'){
        assert.equal(node,window)
        assert.equal(options.capture,true)
      }
      events[name]=handler
    },
    blocked:()=>busy,
    pan:(x,y)=>steps.push([x,y])
  })
  const move=(clientX,clientY,extra)=>events.pointermove({clientX,clientY,pointerType:'mouse',buttons:0,...extra})
  const step=(now=performance.now())=>{edge.update(20,now);return steps.pop()}
  return {events,move,step,block:value=>{busy=value}}
}

test('edge scrolling crosses the HUD and uses all four edges of the current viewport',()=>{
  const {move,step,events}=camera()
  for(const [x,y,dx,dy] of [[720,2,0,-1],[720,899,0,1],[0,350,-1,0],[1438,360,1,0]]){
    move(x,y,{target:{id:'hud'}})
    events.pointerout({pointerType:'mouse',relatedTarget:{id:'button'}})
    assert.deepEqual(step(),[8.8*dx,8.8*dy])
    assert.deepEqual(step(),[8.8*dx,8.8*dy])
    move(720,450)
    assert.equal(step(),undefined)
  }
  move(1439,899)
  assert.ok(Math.abs(Math.hypot(...step())-8.8)<.001)
  events.resize()
  assert.equal(step(),undefined)
  window.innerHeight=1080
  move(720,899)
  assert.equal(step(),undefined)
  move(720,1079)
  assert.deepEqual(step(),[0,8.8])
  window.innerHeight=900
})

test('holding against browser chrome keeps scrolling until the cursor returns to the play area',()=>{
  const {events,move,step}=camera()
  for(const [y,dy] of [[1,-8.8],[898,8.8]]){
    move(620,y)
    const start=performance.now()
    for(let dt=0;dt<1000;dt+=20)assert.deepEqual(step(start+dt),[0,dy])
    events.pointerout({pointerType:'mouse',relatedTarget:null})
    for(let dt=1000;dt<4000;dt+=20)assert.deepEqual(step(start+dt),[0,dy])
    events.pointerover({pointerType:'mouse',clientX:620,clientY:500,relatedTarget:null})
    assert.equal(step(),undefined)
  }
  // A quick push may skip the strip in the last pointermove.
  move(620,40)
  events.pointerout({pointerType:'mouse',clientX:620,clientY:-2,relatedTarget:null})
  assert.deepEqual(step(performance.now()+3000),[0,-8.8])
  move(620,500)
  assert.equal(step(),undefined)
})

test('an off-page edge hold stops on focus loss or a drag and cannot resume by itself',t=>{
  const {events,move,step}=camera()
  let focused=true
  t.mock.method(document,'hasFocus',()=>focused)
  move(620,899)
  events.pointerout({pointerType:'mouse',relatedTarget:null})
  focused=false
  assert.equal(step(),undefined)
  focused=true
  assert.equal(step(),undefined)
  move(620,899)
  events.pointerout({pointerType:'mouse',buttons:1,relatedTarget:null})
  assert.equal(step(),undefined)
})

test('drags, touch, menus, chat and loss of focus interrupt scrolling until a fresh mouse move',t=>{
  const {move,step,events,block}=camera()
  for(const event of ['pointerdown','pointercancel','blur','visibilitychange']){
    move(400,1)
    events[event]()
    assert.equal(step(),undefined)
  }
  for(const options of [{buttons:1},{buttons:2},{pointerType:'touch'},{pointerType:'pen'}]){
    move(400,1,options)
    assert.equal(step(),undefined)
  }
  move(400,1)
  block(true)
  assert.equal(step(),undefined)
  move(400,1)
  block(false)
  assert.equal(step(),undefined)
  t.mock.method(document,'hasFocus',()=>false)
  move(400,1)
  assert.equal(step(),undefined)
})

function selection(){
  const units=['spear','spear','spear','spear','archer','spear','barracks','barracks','gold']
    .map((type,id)=>({type,id,p:id===5?1:id===8?-1:0}))
  units[2].variant='guard'
  let selected=[]
  const field=fieldSelection({
    pid:0,at:()=>selected,mine:()=>units.filter(u=>u.p===0),inView:u=>u.id!==3,
    select:list=>{selected=list;field.reset()}
  })
  return {
    click:(id,ev={})=>field.click(units[id],ev),
    box:(ids,ev={})=>field.box(ids.map(i=>units[i]),ev),
    ids:()=>selected.map(u=>u.id)
  }
}

test('Ctrl-click and double-click select visible matching units or buildings, keeping variants distinct',()=>{
  const {click,ids}=selection()
  click(0,{ctrlKey:true})
  assert.deepEqual(ids(),[0,1])
  click(2,{metaKey:true})
  assert.deepEqual(ids(),[2])
  click(1);click(1)
  assert.deepEqual(ids(),[0,1])
  click(6);click(6)
  assert.deepEqual(ids(),[6,7])
  click(5,{ctrlKey:true})
  assert.deepEqual(ids(),[5])
  click(8)
  assert.deepEqual(ids(),[8])
})

test('single Shift-click toggles, while Shift-box and Shift-double-click add overlapping sets',()=>{
  const {click,box,ids}=selection(),shift={shiftKey:true}
  click(4);click(4,shift)
  assert.deepEqual(ids(),[])
  click(4);click(1,shift)
  box([0,1],shift)
  assert.deepEqual(ids(),[4,1,0])
  box([0],shift)
  assert.deepEqual(ids(),[4,1,0])
  click(0,shift);click(0,shift)
  assert.deepEqual(ids(),[4,1,0])
  click(2,{...shift,ctrlKey:true})
  assert.deepEqual(ids(),[4,1,0,2])
  click(undefined,shift);click(5,shift);box([],shift)
  assert.deepEqual(ids(),[4,1,0,2])
  click(undefined)
  assert.deepEqual(ids(),[])
  click(5);click(0,shift)
  assert.deepEqual(ids(),[0])
})
