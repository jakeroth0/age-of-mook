// A wall is one drag, or a click at each end. These rules serve the mouse and
// touch alike, so exercise them against a real match and the real camera.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,place,tick,vision} from '../public/game/sim.js'
import {isometric,X,Y} from '../public/game/camera.js'
import {wallTool} from '../public/game/wall-tool.js'
import {touchGestures} from '../public/game/touch-gestures.js'

const spot=(x,y=40)=>({x:x+.5,y:y+.5})
const cell=({x,y})=>Math.floor(x)+80*Math.floor(y)

function setup(){
  const g=createGame({seed:42,players:[{faction:'mooks'},{faction:'burd'}]}),p=g.players[0]
  g.entities=g.entities.filter(e=>e.p>=0)
  g.blocked.fill(0);g.tiles.fill('grass');vision(g,0).fill(2)
  Object.assign(p,{food:1000,gold:1000,age:2})
  const worker=g.entities.find(e=>e.type==='worker'&&e.p===0)
  // The unturned battlefield camera, with its focus in the middle of 400 pixels.
  const camera={x:40,y:40,zoom:1},{sx,sy,inverse}=isometric()
  const world={camera,hit:()=>null,
    screen:(x,y)=>({x:200+(sx(x,y)-sx(camera.x,camera.y))*camera.zoom,y:200+(sy(x,y)-sy(camera.x,camera.y))*camera.zoom}),
    point:(u,v)=>inverse(((u-200)/camera.zoom+sx(camera.x,camera.y))/X,((v-200)/camera.zoom+sy(camera.x,camera.y))/Y)
  }
  const ui={selected:[worker.id],build:'palisade',wallStart:null,wallAnchor:null,mouse:null,append:false}
  const said=[],heard=[]
  let armed=true
  const tool=wallTool({g,pid:0,ui,world,armed:()=>armed,fog:()=>vision(g,0),
    cancelDrag:()=>{ui.wallStart=null},refresh(){},sfx:name=>heard.push(name)})
  // The same three outcomes as a click or a release on the battlefield.
  function choose(pos,append=false){
    const plan=tool.choose(tool.point(pos),append)
    if(plan.reason){said.push(plan.reason);return}
    if(plan.step==='start'||plan.anchor){tool.mark(plan.point);return}
    if(plan.busy){said.push(plan.busy);return}
    const err=command(g,0,{kind:'build',type:ui.build,ids:[worker.id],x:ui.wallStart.x,y:ui.wallStart.y,x2:plan.end.x,y2:plan.end.y,append})
    assert.equal(err,undefined)
    ui.wallStart=null
    ui.wallAnchor=append?{x:plan.point.x,y:plan.point.y}:null
    if(!append)armed=false
    return plan
  }
  const built=()=>g.entities.filter(e=>e.type==='palisade').map(cell).sort((a,b)=>a-b)
  return {g,p,ui,world,camera,worker,tool,choose,said,heard,built,armed:()=>armed,arm(){armed=true;ui.wallStart=ui.wallAnchor=null}}
}
const row=(from,to,y=40)=>Array.from({length:Math.abs(to-from)+1},(_,i)=>cell(spot(Math.min(from,to)+i,y)))

test('the first click only marks an end, and the second one builds the wall and puts the tool away',()=>{
  const {p,ui,choose,built,armed}=setup()
  choose(spot(38))
  assert.deepEqual(ui.wallAnchor,spot(38))
  assert.deepEqual(built(),[])
  assert.equal(p.food,1000)
  choose(spot(43))
  assert.deepEqual(built(),row(38,43))
  assert.equal(p.food,1000-6*8)
  assert.deepEqual([ui.wallAnchor,armed()],[null,false])
})

test('one drag builds the whole line, and a drag that ends where it began is only a click',()=>{
  const {ui,choose,built,arm}=setup()
  ui.wallStart=spot(38)
  choose(spot(41))
  assert.deepEqual(built(),row(38,41))
  arm()
  ui.wallStart={x:45.2,y:40.3}
  choose({x:45.8,y:40.6})
  assert.equal(built().length,4)
  assert.deepEqual(ui.wallAnchor,spot(45))
  // Choosing the start again asks for a single section.
  choose(spot(45))
  assert.deepEqual(built(),[...row(38,41),cell(spot(45))])
})

test('Shift or Queue chains corners from the end of each line',()=>{
  const {ui,choose,built,armed}=setup()
  for(const at of [spot(36),spot(39),spot(39,43)])choose(at,true)
  assert.deepEqual(built(),[...row(36,39),...[41,42,43].map(y=>cell(spot(39,y)))].sort((a,b)=>a-b))
  assert.deepEqual([ui.wallAnchor,armed()],[spot(39,43),true])
})

test('canceling lets go of the start first, then leaves the rest to the tool itself',()=>{
  const {ui,tool,choose,heard}=setup()
  assert.equal(tool.back(),false)
  choose(spot(38))
  assert.equal(tool.back(),true)
  assert.deepEqual([ui.wallAnchor,ui.wallStart],[null,null])
  assert.deepEqual(heard,['tap','cancel'])
  assert.equal(tool.back(),false)
  // A line still being dragged goes the same way.
  ui.wallStart=spot(38)
  assert.equal(tool.back(),true)
  assert.equal(ui.wallStart,null)
})

test('an interrupted drag keeps its start, but never one that could not hold a wall',()=>{
  const {g,ui,tool,choose,built}=setup()
  tool.hold(null)
  assert.equal(ui.wallAnchor,null)
  g.tiles[cell(spot(30))]='bridge'
  tool.hold(spot(30))
  assert.equal(ui.wallAnchor,null)
  tool.hold(spot(38))
  assert.deepEqual(ui.wallAnchor,spot(38))
  // The start already chosen wins over a later stray drag.
  tool.hold(spot(50))
  assert.deepEqual(ui.wallAnchor,spot(38))
  choose(spot(40))
  assert.deepEqual(built(),row(38,40))
})

test('a line past the limit builds the 24 sections that fit',()=>{
  const {choose,built,p}=setup()
  choose(spot(20))
  const plan=choose(spot(60))
  assert.equal(plan.limited,true)
  assert.deepEqual(built(),row(20,43))
  assert.equal(p.food,1000-24*8)
})

test('a refused line keeps its start and says why, and nobody standing on the ground rules it out',()=>{
  const {p,ui,worker,choose,said,built}=setup()
  p.food=20
  choose(spot(38));choose(spot(44))
  assert.match(said.at(-1),/36 more Bagels/)
  assert.deepEqual(ui.wallAnchor,spot(38))
  p.food=1000
  choose(spot(39))
  assert.deepEqual(built(),row(38,39))
  Object.assign(worker,{...spot(50),order:null,pending:[]})
  ui.wallAnchor=null
  const quiet=said.length
  choose(spot(50));choose(spot(50))
  assert.equal(said.length,quiet)
  assert.deepEqual(built(),[...row(38,39),cell(spot(50))])
})

test('aiming at the face of a wall joins it at either end without paying again',()=>{
  const {g,p,ui,world,camera,tool,choose,built,arm}=setup()
  choose(spot(38));choose(spot(41));arm()
  const face=(at,up)=>{const q=world.screen(at.x,at.y);return world.point(q.x,q.y-up*camera.zoom)}
  for(const zoom of [.6,1,1.8]){
    camera.zoom=zoom
    assert.notEqual(cell(face(spot(41),18)),cell(spot(41)))
    assert.deepEqual(tool.point(face(spot(41),18)),{x:41.5,y:40.5})
    // Open ground well above the wall is still open ground.
    const clear=face(spot(41),60)
    assert.deepEqual(tool.point(clear),clear)
  }
  // Their own plans stay known in the fog. A rival's wall there is a secret.
  vision(g,0)[cell(spot(41))]=1
  assert.deepEqual(tool.point(face(spot(41),18)),{x:41.5,y:40.5})
  const {id}=place(g,'palisade',1,55.5,40.5)
  assert.deepEqual(tool.point(face(spot(55),18)),spot(55))
  vision(g,0)[cell(spot(55))]=1
  const hidden=face(spot(55),18)
  assert.equal(tool.point(hidden),hidden)
  g.ids[id].hp=0;tick(g)
  vision(g,0).fill(2)
  camera.zoom=1
  const before=p.food
  choose(face(spot(41),18))
  assert.deepEqual(ui.wallAnchor,spot(41))
  choose(spot(41,43))
  assert.equal(p.food,before-3*8)
  assert.equal(built().length,7)
  // A stretch that is already solid is free and moves the start along it.
  arm()
  choose(spot(38));choose(spot(41))
  assert.deepEqual(ui.wallAnchor,spot(41))
  assert.equal(built().length,7)
})

test('a wall starts on the last explored tile when the click lands just past it',()=>{
  const {g,ui,tool,choose,said,built}=setup()
  const seen=vision(g,0)
  for(let y=0;y<80;y++)for(let x=0;x<34;x++)seen[x+80*y]=0
  assert.deepEqual(tool.point({x:32.9,y:40.4}),spot(34))
  choose({x:32.9,y:40.4})
  assert.deepEqual(ui.wallAnchor,spot(34))
  // The other end is not pulled about. The line itself stops at the edge.
  assert.deepEqual(tool.point({x:32.9,y:46.4}),{x:32.9,y:46.4})
  choose(spot(37))
  assert.deepEqual(built(),row(34,37))
  ui.wallAnchor=null
  choose({x:28.5,y:40.5})
  assert.equal(said.at(-1),'Not explored yet. Send a scout.')
})

test('small slips count as clicks, more so for a finger and close up',()=>{
  const {ui,camera,tool}=setup()
  assert.deepEqual([tool.slop(false),tool.slop(true)],[12,16])
  camera.zoom=2
  assert.deepEqual([tool.slop(false),tool.slop(true)],[24,24])
  camera.zoom=.5
  assert.deepEqual([tool.slop(false),tool.slop(true)],[7,16])
  // Once the start is set the far end follows the pointer sooner.
  ui.wallAnchor=spot(38)
  assert.deepEqual([tool.slop(false),tool.slop(true)],[5,9])
})

test('fingers draw walls by the same rules, and a pinch or a panel keeps the start',()=>{
  const match=setup(),{ui,world,tool,choose,built,arm}=match,handlers={}
  const map={clientWidth:400,clientHeight:400,setPointerCapture(){}}
  let top=map,clock=0,preview=null
  map.ownerDocument={elementFromPoint:()=>top}
  touchGestures({map,listen:(_,event,fn)=>{handlers[event]=fn},mapPos:e=>({x:e.clientX,y:e.clientY}),world,
    pan(){},zoom(){},field:{reset(){},click(){},box(){}},dragbox:{style:{}},mine:()=>[],unit:()=>false,spriteSize:()=>({height:20}),
    mode:()=>match.armed()?'build':'',ui,lineBuild:type=>type==='palisade',at:()=>[],rallyEligible:()=>false,goTo(){},pid:0,
    click:(q,ev)=>choose(world.point(q.x,q.y),ev.shiftKey),point:q=>{preview=q},
    wallPoint:q=>tool.point(world.point(q.x,q.y)),keepStart:tool.hold,lineSlop:()=>tool.slop(true)})
  const send=(event,at,id=1)=>handlers[event]({clientX:at.x,clientY:at.y,pointerId:id,pointerType:'touch',timeStamp:clock,
    cancelable:true,preventDefault(){},stopImmediatePropagation(){}})
  const px=at=>world.screen(at.x,at.y)
  const swipe=(a,b,ms=300)=>{send('pointerdown',px(a));clock+=ms;send('pointermove',px(b));return ()=>send('pointerup',px(b))}
  const tap=(at,roll=0)=>{const q=px(at);send('pointerdown',q);send('pointermove',{x:q.x+roll,y:q.y});send('pointerup',{x:q.x+roll,y:q.y})}

  const lift=swipe(spot(38),spot(42))
  assert.deepEqual([ui.wallStart,preview],[{x:38.5,y:40.5},px(spot(42))])
  assert.deepEqual(built(),[])
  lift()
  assert.deepEqual(built(),row(38,42))

  // A thumb that rolls fifteen pixels still chose the tile it first touched.
  arm();tap(spot(36,37),15)
  assert.deepEqual(ui.wallAnchor,spot(36,37))
  tap(spot(38,37))
  assert.deepEqual(built(),[...row(36,38,37),...row(38,42)])

  // A second finger moves the camera. The wall waits with its start in place.
  arm();swipe(spot(36,43),spot(39,43));send('pointerdown',{x:300,y:300},2)
  assert.deepEqual([ui.wallAnchor,ui.wallStart,preview],[spot(36,43),null,null])
  send('pointerup',{x:300,y:300},2);send('pointerup',px(spot(39,43)))
  assert.equal(built().length,8)
  // Two fingers landing almost together were always meant as a pinch.
  arm();swipe(spot(36,43),spot(39,43),40);send('pointerdown',{x:300,y:300},2)
  assert.equal(ui.wallAnchor,null)
  send('pointerup',{x:300,y:300},2);send('pointerup',px(spot(39,43)))

  // Let go over a button, or have the phone take the touch away.
  for(const end of [done=>{top={};done();top=map},()=>send('pointercancel',px(spot(39,43)))]){
    arm();end(swipe(spot(36,43),spot(39,43)))
    assert.deepEqual(ui.wallAnchor,spot(36,43))
    assert.equal(built().length,8)
  }
  tap(spot(39,43))
  assert.equal(built().length,12)
})
