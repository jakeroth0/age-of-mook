import {test} from 'node:test'
import assert from 'node:assert/strict'
import {command,createGame,place,tick,TYPES} from '../public/game/sim.js'
import {clearStep,movementGrid} from '../public/game/defenses.js'

const tile=e=>Math.floor(e.y)*80+Math.floor(e.x)
const match=(map='campus')=>createGame({map,seed:42,players:[{faction:'burd'},{faction:'husky'}]})
const issue=(g,u,order)=>assert.equal(command(g,u.p,{ids:[u.id],...order}),undefined)
const advance=(g,count,check=()=>{})=>{for(let i=0;i<count;i++){tick(g);check()}}

// Leave every diagonal exit open. An eight-neighbor shortcut, a stale
// distance field or an unchecked displacement could escape through a corner.
function surround(g,x,y){
  return [[1,0],[0,1],[-1,0],[0,-1]].map(([dx,dy])=>
    place(g,'palisade',0,x+dx,y+dy))
}

test('diagonal wall joins stay sealed under crowd pressure and reopen after a breach',()=>{
  const g=match(),x=35.5,y=35.5
  const walls=surround(g,x,y)
  const workers=[[-1,-1],[-1,1],[1,-1],[1,1]].map(([dx,dy])=>{
    const u=place(g,'worker',1,x+.45*dx,y+.45*dy)
    const to={x:x+dx,y:y+dy}
    assert.equal(g.blocked[tile(to)],0)
    issue(g,u,{kind:'move',...to})
    return u
  })
  for(let i=0;i<5;i++)workers.push(place(g,'worker',1,x,y))
  advance(g,40,()=>assert.ok(workers.every(w=>tile(w)===tile({x,y}))))
  walls[0].hp=0
  tick(g)
  const unit=workers[3]
  issue(g,unit,{kind:'move',x:x+1,y:y+1})
  advance(g,30)
  assert.equal(tile(unit),tile({x:x+1,y:y+1}))
})

test('a wall touching a real shoreline and a building leaves no corner route',()=>{
  const g=match(),x=25.5,y=39.5
  assert.equal(g.tiles[tile({x:x-1,y})],'water')
  const south=place(g,'wall',0,x,y+1)
  place(g,'palisade',0,x,y-1)
  place(g,'barracks',0,x+2,y)
  const w=place(g,'worker',1,x,y)
  const move={kind:'move',x,y:y+3}
  issue(g,w,move)
  advance(g,28,()=>assert.equal(tile(w),tile({x,y})))
  south.hp=0
  tick(g)
  issue(g,w,move)
  advance(g,28)
  assert.equal(tile(w),tile(move))
})

test('a solid Stadium Woods tree seals a wall until a villager clears it',()=>{
  const g=match('woods'),x=26.5,y=32.5
  const tree=g.entities.find(e=>e.x===x-1&&e.y===y)
  assert.ok(tree?.solid)
  place(g,'palisade',0,x,y-1)
  place(g,'wall',0,x,y+1)
  place(g,'house',0,x+1,y)
  const w=place(g,'worker',1,x,y),move={kind:'move',x:x-2,y}
  issue(g,w,move)
  advance(g,25,()=>assert.equal(tile(w),tile({x,y})))
  issue(g,w,{kind:'target',target:tree.id})
  advance(g,20)
  assert.ok(!g.ids[tree.id])
  issue(g,w,move)
  advance(g,25)
  assert.equal(tile(w),tile(move))
})

test('routing around walkable ore seals a crossing even after the vein is exhausted',()=>{
  const g=match(),x=35.5,y=34.5
  // Leave a ten-cell causeway between two shores, with gold in the middle.
  for(let i=0;i<80;i++)if(i<=30||i>=41){
    g.tiles[34*80+i]='water'
    g.blocked[34*80+i]=1
  }
  const ore=place(g,'gold',-1,x,y,100)
  const enemy=place(g,'worker',1,x,y-3)
  issue(g,enemy,{kind:'move',x,y:y+3})
  advance(g,35)
  assert.ok(enemy.y>y+2)
  const builder=place(g,'worker',0,31.5,y-3)
  g.masks[0].fill(2)
  issue(g,builder,{kind:'build',type:'palisade',x:30.5,y,x2:41.5,y2:y})
  assert.equal(g.blocked[tile(ore)],0)
  const walls=g.entities.filter(b=>b.type==='palisade')
  // Nobody is held up by sections that are still on paper.
  assert.ok(walls.every(b=>b.plan&&!g.blocked[tile(b)]))
  for(let i=0;i<400&&walls.some(b=>b.progress<1);i++)tick(g)
  const blocked=()=>assert.ok(enemy.y>y+2)
  issue(g,enemy,{kind:'move',x,y:y-3})
  advance(g,60,blocked)
  assert.ok(walls.some(b=>b.y!==y))
  assert.ok(walls.every(b=>b.progress===1))
  ore.hp=ore.amount=0
  tick(g)
  issue(g,enemy,{kind:'move',x,y:y-3})
  advance(g,40,blocked)
})

test('Fish Hook cannot pull a unit through the shared corner of two wall tiles',()=>{
  const g=match(),x=35.5,y=35.5
  place(g,'wall',0,x+1,y)
  place(g,'palisade',0,x,y+1)
  const w=place(g,'worker',1,x+.45,y+.45)
  const target={x:x+4,y:y+4}
  place(g,'worker',0,target.x,target.y)
  advance(g,3)
  assert.equal(clearStep(movementGrid(g,g.players[1].team),w,target.x,target.y),false)
  assert.equal(command(g,0,{kind:'power',...target}),undefined)
  assert.ok(w.stun>0)
  assert.equal(tile(w),tile({x,y}))
})

test('attack-move crosses a sealed wall only after a segment has actually fallen',()=>{
  const g=match(),x=35.5,y=35.5
  const walls=surround(g,x,y)
  const rider=place(g,'rider',1,x,y)
  issue(g,rider,{kind:'attackMove',x:x+6,y})
  for(let i=0;i<250&&walls.every(b=>b.hp>0);i++){
    tick(g)
    if(walls.every(b=>b.hp>0))assert.equal(tile(rider),tile({x,y}))
  }
  const breach=walls.find(b=>!g.ids[b.id])
  assert.ok(breach)
  issue(g,rider,{kind:'move',x:x+6,y})
  for(let i=0;i<10&&tile(rider)===tile({x,y});i++)tick(g)
  assert.equal(tile(rider),tile(breach))
})

test('a rally just short of a wall cannot round a scout onto or through its tile',()=>{
  for(const vertical of [true,false]){
    const g=match(),b=place(g,'keep',0,35.5,35.5)
    // A scout spawns at (33.5,37.5). The final fraction of its move is
    // less than one step and within half a simulation rounding unit.
    const axis=vertical?'x':'y',edge=vertical?42:46
    const point={x:33.5,y:37.5,[axis]:edge-.000001}
    for(let i=0;i<80;i++)g.blocked[vertical?edge+80*i:i+80*edge]=1
    place(g,'wall',1,vertical?edge+.5:point.x,vertical?point.y:edge+.5)
    assert.equal(command(g,0,{kind:'rally',id:b.id,...point}),undefined)
    const id=g.next
    assert.equal(command(g,0,{kind:'train',id:b.id,type:'scout'}),undefined)
    advance(g,TYPES.scout.time)
    const scout=g.ids[id]
    const safe=()=>assert.ok(scout[axis]<edge,'entered wall at '+scout.x+','+scout.y)
    advance(g,19,safe)
    assert.equal(tile(scout),tile(point))
    issue(g,scout,{kind:'move',...point,[axis]:edge+1.5})
    advance(g,10,safe)
  }
})
