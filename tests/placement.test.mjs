import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,vision,statsFor,buildSite,districtCount,tick} from '../public/game/sim.js'
import {colorView} from '../public/game/colors.js'
import {placementInfo,selectionInfo} from '../public/game/placement.js'
import {cardBox} from '../public/game/placement-hud.js'
import {representativeTrails} from '../public/game/world.js'

const cell=({x,y})=>Math.floor(x)+80*Math.floor(y)
const spot=(x=40,y=40)=>({x:x+.5,y:y+.5})
function setup(faction='josh'){
  const g=createGame({seed:42,players:[{faction},{faction:'burd'}]})
  const p=g.players[0],mask=vision(g,0)
  Object.assign(p,{food:1000,gold:1000})
  g.entities=g.entities.filter(e=>e.p>=0)
  mask.fill(2);g.blocked.fill(0);g.tiles.fill('grass')
  const worker=g.entities.find(e=>e.type==='worker'&&e.p===0)
  const keep=g.entities.find(e=>e.type==='keep'&&e.p===0)
  const add=(type,x,y,props={})=>{
    const e={type,...spot(x,y),p:0,progress:1,hp:200,id:g.next++,...props}
    g.entities.push(e);g.ids[e.id]=e
    return e
  }
  const preview=(build,mouse=spot(),extra={})=>placementInfo(g,0,{selected:[worker.id],build,mouse,...extra},mask)
  const build=(type,point=spot(),extra={})=>command(g,0,{kind:'build',type,ids:[worker.id],...point,...extra})
  const select=e=>selectionInfo(g,0,e,mask)
  return {g,p,mask,worker,keep,add,preview,build,select}
}

test('defensive ranges use owner stats before placement and after selection',()=>{
  const {g,p,preview,build,select,keep,mask}=setup()
  const plan=preview('tower')
  assert.equal(plan.reason,undefined)
  assert.equal(plan.range,8.5)
  assert.deepEqual(plan.price,[{name:'Man Cakes',total:80,need:0},{name:'Castar',total:65,need:0}])
  assert.equal(build('tower'),undefined)
  assert.deepEqual([p.food,p.gold],[920,935])
  const tower=g.entities.at(-1)
  assert.equal(select(tower).range,plan.range)
  tower.progress=1
  assert.equal(select(tower).range,statsFor(p,'tower').range)
  const site=spot(36,36)
  assert.match(preview('castle',site).reason,/Age III/)
  p.age=3
  assert.equal(preview('castle',site).range,9)
  assert.equal(build('castle',site),undefined)
  assert.equal(select(g.entities.at(-1)).range,9)
  p.faction='husky'
  assert.equal(preview('tower',spot(32,32)).range,7)
  for(p.age=1;p.age<=3;p.age++)assert.equal(select(keep).range,5.5+p.age)
  assert.equal(select(g.entities.find(e=>e.p===1&&e.type==='keep')),undefined)
  mask[cell(keep)]=1
  assert.equal(select(keep),undefined)
})

test('a rejected footprint explains visible terrain but never identifies hidden blockers',()=>{
  const {g,mask,add,preview,build}=setup()
  const rival=add('keep',41,40,{p:1})
  const site=spot(),idx=cell(site)
  assert.match(preview('tower').reason,/Town Center/)
  // Out of sight, the preview has nothing to say about it. The order fails.
  mask[cell(rival)]=1
  assert.equal(preview('tower').reason,undefined)
  assert.match(build('tower'),/Something is in the way out there/)
  // A corner of its footprint in plain view is known to be solid.
  g.blocked[idx]=1
  assert.equal(preview('tower').reason,'Something is in the way')
  g.blocked[idx]=0
  mask[idx]=0
  assert.equal(preview('tower').reason,'Not explored yet. Send a scout.')
  const blocked=preview('mill')
  assert.equal(blocked.blockedRadius,7)
  assert.equal(blocked.gather,undefined)
  rival.hp=0
  mask[idx]=2
  g.blocked[idx]=1
  for(const [tile,reason] of [['water',/^Water/],['cliff',/^Cliffs/],['forest',/^Thick forest/]]){
    g.tiles[idx]=tile
    assert.match(preview('tower').reason,reason)
    // The lay of the land is remembered under the fog.
    mask[idx]=1
    assert.match(preview('tower').reason,reason)
    mask[idx]=2
  }
  g.tiles[idx]='bridge';g.blocked[idx]=0
  assert.match(preview('tower').reason,/bridge/)
  assert.match(preview('tower',spot(80)).reason,/map/)
  assert.match(preview('tower',spot(38),{selected:[]}).reason,/villager/)
})

test('station snapping, ground bonuses and game costs agree for every resource',()=>{
  for(const [type,station] of [['gold','mine'],['food','mill'],['deer','mill']]){
    const {g,add,preview,build,p}=setup('burd')
    const node=add(type,40,40,{p:-1})
    const plan=preview(station,node)
    const {x,y}=plan.point
    assert.deepEqual({x,y,node:node.id},buildSite(g,0,station,node.x,node.y))
    assert.equal(plan.gather.gains,1)
    assert.equal(plan.price[0].total,40)
    assert.equal(plan.price[0].name,'Tuna Steaks')
    assert.equal(build(station,spot()),undefined)
    const b=g.entities.at(-1)
    assert.deepEqual([b.x,b.y,b.resourceId,p.food],[x,y,node.id,960])
  }
})

test('mill distinguishes new resources, upgraded overlap, own farms, and unseen nodes',()=>{
  const {g,add,mask,preview,select}=setup('salmon')
  const food=add('food',40,47,{p:-1})
  const farm=add('farm',43,40)
  add('farm',38,40,{p:1})
  add('mill',47,40,{upgraded:true})
  add('food',40,48,{p:-1})
  add('wood',40,43,{p:-1})
  const hidden=add('deer',37,40,{p:-1})
  mask[cell(hidden)]=1
  const plan=preview('mill')
  assert.equal(plan.price[0].total,35)
  const {gains,covered,bonus,nodes}=plan.gather
  assert.deepEqual([gains,covered,bonus],[1,1,15])
  assert.deepEqual(nodes,[{e:food,improved:true},{e:farm,improved:false}])
  const mill=add('mill',40,40)
  const selected=select(mill).gather
  assert.equal(selected.planned,false)
  assert.equal(selected.nodes.length,2)
  mill.upgraded=true
  assert.equal(select(mill).gather.bonus,30)
  const plot=preview('farm')
  assert.equal(plot.mill,30)
  assert.deepEqual({x:plot.point.x,y:plot.point.y},buildSite(g,0,'farm',40.5,40.5))
})

test('farms snap on rejection too, and a busy planter needs a new worker or Shift',()=>{
  const {add,preview,build}=setup()
  add('mill',40,40)
  assert.equal(build('farm'),undefined)
  const blocked=preview('farm',{x:40.36,y:38.96})
  assert.match(blocked.reason,/Farm/)
  assert.deepEqual([blocked.point.x,blocked.point.y],[40.5,38.5])
  assert.match(preview('farm').reason,/villager/)
  assert.equal(preview('farm',spot(),{append:true}).reason,undefined)
  assert.equal(build('farm',spot(),{append:true}),undefined)
})

test('Mooch district projection counts only completed eligible buildings and uses the real 12-tile boundary',()=>{
  const {g,add,preview,select,keep}=setup('mooch')
  g.starts[0]=spot()
  add('worker',41,43)
  add('wall',42,40);add('gate',43,40)
  add('house',44,41,{p:1});add('house',46,41,{hp:0});add('house',48,41,{progress:.5})
  add('house',40,53);add('house',40,52);add('house',40,49)
  assert.equal(districtCount(g,0),2)
  assert.equal(select(keep).district.count,2)
  assert.equal(preview('palisade').district,undefined)
  const third=preview('house',spot(52,40)).district
  assert.deepEqual([third.count,third.projected,third.bonus,third.qualifies],[2,3,10,true])
  assert.equal(preview('house',spot(53,40)).district.projected,2)
  for(let i=0;i<3;i++)add('house',40,45-i*2)
  const sixth=preview('tower',spot(52,40))
  assert.equal(sixth.range,7)
  assert.equal(sixth.district.bonus,20)
  assert.equal(districtCount(g,0),5)
})

test('wall budgets, terrain, queue limits and finished gate upgrades match command outcomes',()=>{
  const {g,p,worker,preview,build}=setup()
  const start=spot(),end=spot(42),idx=cell(spot(41))
  const wall=()=>preview('palisade',end,{wallStart:start,append:true})
  const issue=()=>build('palisade',start,{x2:end.x,y2:end.y,append:true})
  assert.match(preview('wall').reason,/Age II/)
  assert.equal(preview('palisade',spot(63),{wallStart:start}).points.length,24)
  // Past the queue limit, offer the longest wall along the same line.
  const long=preview('palisade',spot(70),{wallStart:start})
  assert.equal(long.reason,undefined)
  assert.deepEqual([long.limited,long.points.length,long.end],[true,24,spot(63)])
  assert.equal(preview('palisade',spot(63),{wallStart:start}).limited,undefined)
  worker.pending=Array(22).fill({kind:'move',...spot()})
  assert.match(wall().reason,/queue full/)
  assert.ok(issue())
  worker.pending=[]
  g.tiles[idx]='bridge'
  const bend=wall()
  assert.equal(bend.detour,true)
  assert.equal(bend.points.length,3)
  assert.ok(bend.points.every(pt=>pt.ok&&cell(pt)!==idx))
  const peer=structuredClone(g)
  assert.equal(command(peer,0,{kind:'build',ids:[worker.id],type:'palisade',...start,x2:end.x,y2:end.y,append:true}),undefined)
  assert.deepEqual(peer.entities.slice(-3).map(cell),bend.points.map(cell))
  assert.equal(peer.blocked[idx],0)
  g.tiles[idx]='grass'
  p.food=14
  assert.equal(wall().price[0].total,24)
  assert.match(wall().reason,/10 more Man Cakes/)
  assert.ok(wall().points.every(pt=>!pt.ok))
  assert.ok(issue());assert.equal(p.food,14)
  p.food=100
  assert.equal(wall().reason,undefined)
  assert.equal(issue(),undefined);assert.equal(p.food,76)
  const segment=g.entities.find(e=>e.type==='palisade'&&cell(e)===idx)
  assert.ok(segment.plan)
  assert.equal(preview('gate',segment).point.replace,segment.id)
  assert.equal(preview('gate',segment).reason,undefined)
  Object.assign(worker,spot(41,39))
  for(let i=0;i<300&&segment.progress<1;i++)tick(g)
  assert.equal(segment.progress,1);assert.equal(g.fences[idx],segment.id)
  p.age=2;p.food=100
  assert.match(preview('stonegate',segment).reason,/stone wall/)
  assert.equal(preview('gate',segment).point.replace,segment.id)
  assert.equal(build('gate',spot(41)),undefined)
  assert.equal(segment.type,'gate')
})

test('small plots sit flush against each other and larger footprints without overlap',()=>{
  const {g,preview,build}=setup('mooks')
  for(const [type,x] of [['house',36],['house',37],['barracks',39],['tower',41],['mill',42],['mine',43]]){
    const point=spot(x)
    assert.equal(preview(type,point).reason,undefined)
    assert.equal(build(type,point,{append:true}),undefined)
    assert.ok(preview('house',point).reason)
    assert.ok(build('house',point))
  }
  // Six plans hold their ground, and still let everyone through.
  assert.equal(g.entities.filter(e=>e.plan).length,6)
  for(let x=36;x<=43;x++)assert.equal(g.blocked[cell(spot(x))],0)
  assert.ok(preview('barracks',spot(44)).reason)
  assert.equal(preview('barracks',spot(45)).reason,undefined)
})

test('repeat Shift clicks project different nearest plots before a multiplayer reply',()=>{
  const {g,p,worker,preview,build}=setup()
  const raw={x:40.91,y:40.5},pendingOrders=[]
  const next=g.next
  for(let i=0;i<5;i++){
    const plan=preview('house',raw,{append:true,pendingOrders})
    assert.equal(plan.reason,undefined)
    assert.equal(plan.snapped,i!==0)
    if(i===1)assert.deepEqual([plan.point.x,plan.point.y],[41.5,40.5])
    const point=plan.snapped?plan.point:raw
    pendingOrders.push({kind:'build',type:'house',ids:[worker.id],append:true,
      x:point.x,y:point.y,tiles:plan.points})
  }
  assert.equal(new Set(pendingOrders.map(o=>cell(o.tiles[0]))).size,5)
  assert.deepEqual([g.next,p.food,worker.pending.length],[next,1000,0])
  for(const {x,y,tiles} of pendingOrders){
    assert.equal(build('house',{x,y},{append:true}),undefined)
    assert.deepEqual([g.entities.at(-1).x,g.entities.at(-1).y],[tiles[0].x,tiles[0].y])
  }
  assert.equal(p.food,675)
  assert.equal(worker.pending.length,4)
  assert.ok(preview('house',raw).reason)
  assert.ok(preview('house',raw,{append:true}).snapped)
})

test('a single builder can finish all twelve rapidly queued houses without getting boxed out',()=>{
  const {g,p,worker,preview,build}=setup()
  Object.assign(worker,{x:34.5,y:35.5})
  const pendingOrders=[],raw={x:40.9,y:40.5}
  for(let i=0;i<12;i++){
    const plan=preview('house',raw,{append:true,pendingOrders})
    assert.equal(plan.reason,undefined)
    pendingOrders.push({kind:'build',type:'house',ids:[worker.id],append:true,tiles:plan.points})
  }
  assert.equal(p.food,1000)
  for(const o of pendingOrders)assert.equal(build('house',o.tiles[0],{append:true}),undefined)
  const houses=g.entities.filter(e=>e.type==='house')
  assert.equal(houses.length,12)
  for(let n=0;n<1600&&houses.some(e=>e.progress<1);n++)tick(g)
  assert.ok(houses.every(e=>e.progress===1))
})

test('pending wall orders, unit purchases and duplicate gates reserve the right resources and space',()=>{
  const {p,preview,keep,worker,add,build,g}=setup('mooks')
  const school=add('school',50,42)
  const tiles=[spot(),spot(41),spot(42)]
  const pendingOrders=[
    {kind:'train',id:keep.id,type:'worker'},
    {kind:'train',id:school.id,type:'spear'},
    {kind:'build',ids:[worker.id],type:'palisade',tiles,append:true}
  ]
  p.food=100
  const plan=preview('house',spot(),{pendingOrders,append:true})
  assert.equal(plan.snapped,true)
  assert.equal(plan.price[0].need,29)
  assert.match(plan.reason,/29 more/)
  assert.equal(p.food,100)
  const line=preview('palisade',spot(45),{wallStart:spot(42),pendingOrders,append:true})
  assert.deepEqual(line.points.map(pt=>pt.ok),[true,true,true])
  assert.deepEqual(line.joins,[spot(42)])
  assert.equal(line.price[0].total,24)
  p.food=500
  worker.pending=Array(21).fill({kind:'move'})
  assert.match(preview('house',spot(44),{pendingOrders,append:true}).reason,/queue full/)
  assert.equal(build('palisade',spot()),undefined)
  g.entities.at(-1).progress=1
  const gate=preview('gate')
  assert.equal(gate.reason,undefined)
  assert.ok(preview('gate',spot(),{append:true,pendingOrders:[{kind:'build',type:'gate',tiles:gate.points}]}).reason)
})

test('snapping respects explored ground, map bounds and intentionally placed defenses',()=>{
  const {mask,preview,add}=setup()
  add('house',40,40)
  const shift=type=>preview(type,spot(),{append:true})
  assert.ok(shift('wall').reason)
  // A wall can start from the house itself, free of charge. A gate cannot.
  assert.deepEqual([shift('palisade').anchor,shift('palisade').price],[true,[]])
  assert.ok(shift('gate').reason)
  mask[cell(spot())]=0
  assert.equal(shift('house').reason,'Not explored yet. Send a scout.')
  assert.match(preview('house',spot(80),{append:true}).reason,/map/)
  mask.fill(0)
  mask[cell(spot())]=2
  mask[cell(spot(47))]=2
  assert.ok(shift('house').reason)
  mask[cell(spot(43))]=1
  assert.deepEqual([shift('house').point.x,shift('house').point.y],[43.5,40.5])
})

test('farm rings and resource clicks retain native snapping through pending builds',()=>{
  const {preview,add,worker}=setup()
  const mill=add('mill',40,40)
  const farm=preview('farm',mill)
  const pendingOrders=[{kind:'build',ids:[worker.id],type:'farm',tiles:farm.points}]
  const second=preview('farm',mill,{append:true,pendingOrders})
  assert.equal(second.reason,undefined)
  assert.equal(second.snapped,false)
  assert.deepEqual([second.point.x,second.point.y],[42.5,38.5])
  const node=add('gold',50,40,{p:-1})
  const mine=preview('mine',node,{append:true,pendingOrders})
  assert.equal(mine.snapped,false)
  assert.equal(mine.point.node,node.id)
})

test('large armies keep one central order trail per formation, capped at four, respecting fog',()=>{
  const {g,add,mask}=setup()
  const troops=Array.from({length:25},(_,i)=>add('worker',20+i%5,20+Math.floor(i/5)))
  const ids=troops.map(e=>e.id)
  const trails=()=>representativeTrails(g,new Set(ids),0,mask)
  assert.equal(command(g,0,{kind:'move',ids,...spot()}),undefined)
  assert.deepEqual([...trails()],[ids[12]])
  troops.forEach((e,i)=>e.pending=[{kind:'move',...spot(20+(i%5)*10)}])
  assert.equal(trails().size,4)
  const foe=add('worker',39,39,{p:1})
  troops.forEach(e=>{e.order={kind:'attack',target:foe.id};e.pending=[]})
  assert.equal(trails().size,1)
  mask[cell(foe)]=1
  assert.equal(trails().size,0)
})

test('floating hint stays readable at each edge without covering the cursor',()=>{
  for(const [w,h] of [[1360,610],[370,245]]){
    for(const x of [0,w/2,w])for(const y of [0,h/2,h]){
      const bw=208,bh=71
      const box=cardBox({x,y},{width:48,height:58,radius:23},w,h,bw,bh,1)
      assert.ok(box.x>=0&&box.y>=0&&box.x+bw<=w&&box.y+bh<=h)
      assert.ok(x<box.x||x>box.x+bw||y<box.y||y>box.y+bh)
    }
  }
})

test('on a phone the card clears the finger, the thumb buttons and the wall being drawn',()=>{
  const size={width:48,height:58,radius:23},w=390,h=652,bw=172,bh=72
  for(const zoom of [.6,.78,1.2])for(const x of [90,195,300])for(const y of [140,300,520]){
    const at={x,y},box=cardBox(at,size,w,h,bw,bh,zoom,at,{touch:true})
    assert.ok(box.x>=62&&box.x+bw<=w-62&&box.y>=50&&box.y+bh<=h-54)
    assert.ok(box.x>x+20||box.x+bw<x-20||box.y>y+20||box.y+bh<y-20,'under the finger')
  }
  // A line drawn upward runs back below the finger, so the card goes above.
  const at={x:195,y:300},from={x:195,y:440}
  const box=cardBox(at,size,w,h,bw,bh,.78,at,{touch:true,from})
  assert.ok(box.y+bh<at.y||box.x>at.x+10||box.x+bw<at.x-10)
})

test('gentle pans do not flip the placement card, and snapping keeps the original cursor clear',()=>{
  const size={width:58,height:80,radius:25}
  const locate=(x,cursor)=>cardBox({x,y:310},size,1360,660,211,105,1.16,cursor)
  for(let i=0;i<30;i++)assert.ok(locate(680+i/10).x>680)
  assert.ok(locate(680,{x:780,y:284}).x<680)
})

test('the local grid fits the snapped farm, snapped camps and the end of a wall',async()=>{
  const {gridEdges}=await import('../public/game/build-grid.js')
  const {preview,add,mask}=setup()
  const mill=add('mill',40,40)
  const farm=preview('farm',mill)
  assert.equal(farm.point.y,mill.y-2)
  const node=add('gold',33,36,{p:-1})
  const mine=preview('mine',node)
  assert.notEqual(cell(mine.point),cell(node))
  const wall=preview('palisade',spot(32,30),{wallStart:spot(22,30)})
  assert.ok(wall.points.length>2)
  for(const {point} of [farm,mine,wall]){
    const rows=new Set(),columns=new Set()
    gridEdges(point,mask,(a,b,x,y,level)=>{
      assert.ok(level>0&&level<=6)
      assert.equal(Math.abs(x-a)+Math.abs(y-b),1)
      if(x===a)columns.add(x-point.x)
      else rows.add(y-point.y)
    })
    const extent=point.type==='farm'?1:.5
    for(const set of [rows,columns])for(const offset of [-extent,extent])assert.ok(set.has(offset))
  }
  mask.fill(1)
  let edges=0
  gridEdges(farm.point,mask,()=>edges++)
  assert.ok(edges>0,'explored ground is as good as ground in sight')
  mask.fill(0)
  gridEdges(farm.point,mask,()=>assert.fail('grid on unexplored land'))
})

test('a wall reuses true barriers, detours around passable resources, and previews the same order on replay',()=>{
  for(const type of ['palisade','wall']){
    const {g,p,worker,preview,build,add}=setup()
    p.age=2
    const start=spot(35),end=spot(46)
    const water=spot(37),tree=add('wood',46,40,{solid:true,p:-1})
    const ore=add('gold',40,40,{p:-1})
    g.tiles[cell(water)]='water'
    for(const pt of [tree,water,start])g.blocked[cell(pt)]=1
    const anchor=preview(type,start,{append:true})
    assert.equal(anchor.anchor,true)
    assert.deepEqual(anchor.price,[])
    const plan=preview(type,end,{wallStart:start})
    assert.equal(plan.reason,undefined)
    assert.equal(plan.detour,true)
    assert.deepEqual(plan.joins,[start,water,end])
    assert.ok(plan.points.every(pt=>!g.blocked[cell(pt)]&&cell(pt)!==cell(ore)))
    const peer=structuredClone(g),extra={x2:end.x,y2:end.y}
    const resource=type==='palisade'?'food':'gold'
    const before=p[resource]
    assert.equal(build(type,start,extra),undefined)
    assert.equal(p[resource],before-plan.price[0].total)
    assert.deepEqual(g.entities.slice(-plan.points.length).map(cell),plan.points.map(cell))
    assert.equal(command(peer,0,{kind:'build',type,...start,...extra,ids:[worker.id]}),undefined)
    assert.deepEqual(g,peer)
  }
})

test('wall joins distinguish friendly gates from gates an enemy can use',()=>{
  const {g,add,preview,mask}=setup()
  const pt=spot(39),i=cell(pt)
  const gate=add('gate',39,40)
  g.fences={[i]:gate.id}
  g.blocked[i]=1
  const plan=()=>preview('palisade',spot(43),{wallStart:spot(35)})
  assert.deepEqual(plan().joins,[pt])
  gate.p=1
  const route=plan()
  assert.ok(route.detour&&!route.reason)
  assert.equal(route.joins.length,0)
  assert.ok(route.points.every(p=>cell(p)!==i))
  // Out of sight, a rival's gate is nobody's business.
  mask[i]=1
  assert.deepEqual([plan().detour,plan().points.length],[false,9])
})

test('a long span over water consumes only new sections and an impossible route spends nothing',()=>{
  const {g,p,build,preview}=setup()
  const start=spot(26),end=spot(52)
  for(let x=34;x<37;x++)g.blocked[cell(spot(x))]=1
  const plan=preview('palisade',end,{wallStart:start})
  assert.equal(plan.points.length,24)
  assert.equal(plan.price[0].total,24*8)
  for(let y=0;y<80;y++)g.tiles[cell(spot(43,y))]='bridge'
  const before=structuredClone(g)
  assert.match(build('palisade',start,{x2:end.x,y2:end.y}),/No way through/)
  assert.deepEqual(g,before)
  assert.equal(p.food,1000)
})

test('the team-color renderer can convert a pending wall immediately and reserves both purchases once',()=>{
  const {g,p,mask,worker}=setup()
  const ids=[worker.id],mouse=spot(41)
  p.food=48
  const pendingOrders=[{kind:'build',ids,type:'palisade',tiles:[spot(),mouse,spot(42)]}]
  const preview=()=>placementInfo(colorView(g,0),0,{selected:ids,build:'gate',mouse,pendingOrders},mask)
  assert.equal(preview().price[0].need,1)
  assert.match(preview().reason,/Need 1 more/)
  p.food=49
  const gate=preview()
  assert.equal(gate.reason,undefined)
  assert.ok(gate.point.replace)
  assert.equal(gate.price[0].total,25)
  pendingOrders.push({kind:'build',type:'gate',ids,tiles:gate.points})
  assert.ok(preview().reason)
  assert.equal(p.food,49)
  assert.equal(g.blocked[cell(mouse)],0)
  assert.equal(g.ids[gate.point.replace],undefined)
  assert.equal(g.fences?.[cell(mouse)],undefined)
})

test('gates preserve an active wall job, invested work, damage and the queue with or without Shift',()=>{
  for(const append of [false,true]){
    const {g,p,worker,build}=setup()
    Object.assign(worker,{x:40.5,y:39.5})
    const first=spot(),last=spot(45)
    assert.equal(build('palisade',first,{x2:last.x,y2:last.y}),undefined)
    const pieces=g.entities.slice(-6)
    for(let n=0;n<5;n++)tick(g)
    const initial=pieces[0],spent=Math.round(initial.progress*statsFor(initial).time)
    assert.ok(spent>0&&initial.progress<1)
    initial.hp-=7
    const before=structuredClone(worker),food=p.food
    assert.equal(build('gate',first,{append}),undefined)
    assert.equal(initial.type,'gate')
    assert.equal(Math.round(initial.progress*statsFor(initial).time),spent)
    assert.equal(build('gate',last,{append}),undefined)
    assert.deepEqual(worker,before)
    assert.equal(p.food,food-50)
    assert.equal(pieces.at(-1).type,'gate')
    const peer=structuredClone(g)
    assert.ok(build('gate',last,{append}))
    assert.deepEqual(g,peer)
    for(let i=0;i<350;i++){tick(g);tick(peer)}
    assert.deepEqual(g,peer)
    assert.ok(pieces.every(e=>e.progress===1))
    assert.equal(initial.hp,initial.maxHp-7)
  }
})
