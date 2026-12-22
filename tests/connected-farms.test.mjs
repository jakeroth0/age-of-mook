import test from 'node:test'
import assert from 'node:assert/strict'
import { createGame, tick, command, buildSite, TYPES } from '../public/game/sim.js'
import { farmer } from '../public/game/harvest.js'

function setup(faction='husky'){
  const g=createGame({seed:42,map:'valley',players:[{faction},{faction:'josh'}]})
  const p=g.players[0], own=t=>g.entities.filter(e=>e.p===0&&e.type===t)
  const workers=()=>own('worker'), ids=()=>workers().map(e=>e.id)
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  const advance=n=>{for(let i=0;i<n;i++)tick(g)}
  const site={x:14.5,y:20.5}, preview=(x=site.x,y=site.y)=>buildSite(g,0,'farm',x,y)
  const farm=(options={})=>{
    const id=g.next
    issue({kind:'build',type:'farm',ids:ids(),...site,...options})
    return g.ids[id]
  }
  const mill=()=>{
    const id=g.next
    issue({kind:'build',type:'mill',ids:ids(),...site})
    advance(160)
    assert.equal(g.ids[id].progress,1)
    return g.ids[id]
  }
  issue({kind:'stop',ids:ids()})
  Object.assign(p,{gold:1000,food:1000})
  return {g,p,workers,ids,issue,advance,site,preview,farm,mill,own}
}

test('eight farms join a mill clockwise, share edges without gaps and remain walkable',()=>{
  const {g,p,workers,ids,issue,advance,preview,farm,mill,site,own}=setup()
  for(let n=0;n<3;n++)issue({kind:'train',type:'worker',id:own('keep')[0].id})
  advance(3*TYPES.worker.time)
  assert.equal(workers().length,8)
  const center=mill(),before=g.blocked.slice(),gold=p.gold,pop=p.pop,cap=p.cap
  const plots=[]
  for(const [dx,dy] of [[0,-2],[2,-2],[2,0],[2,2],[0,2],[-2,2],[-2,0],[-2,-2]]){
    const x=center.x+dx,y=center.y+dy
    assert.deepEqual(preview(),{x,y})
    const e=farm({append:true})
    assert.deepEqual([e.x,e.y],[x,y])
    assert.equal(e.hp,38)
    plots.push(e)
  }
  assert.equal(new Set(plots.map(e=>workers().find(w=>w.order?.target===e.id).id)).size,8)
  assert.equal(preview(),null)
  assert.ok(command(g,0,{kind:'build',type:'farm',ids:ids(),...site}))
  assert.equal(p.gold,gold-8*TYPES.farm.gold)
  assert.equal(p.pop,pop)
  assert.equal(p.cap,cap)
  assert.deepEqual(g.blocked,before)
  advance(160)
  for(const e of plots){
    const u=farmer(g,e)
    assert.equal(e.progress,1)
    assert.equal(e.hp,320)
    assert.equal(u.order.kind,'gather')
    assert.equal(u.order.resource,'food')
    assert.ok(Math.hypot(u.x-e.x,u.y-e.y)<=.55)
    assert.equal(buildSite(g,0,'house',e.x,e.y),null)
  }
  assert.equal(p.pop,pop)
  assert.deepEqual(g.blocked,before)
})

test('snap to the mill or a neighboring plot, skip obstacles and reject unexplored ground before charging',()=>{
  const {g,p,preview,mill,site,farm,ids,issue,advance}=setup()
  const {x,y}=site
  mill()
  const north={x,y:y-2}
  assert.deepEqual(preview(x+.95,y),north)
  assert.deepEqual(preview(x-1.7,y+.34),{x:x-2,y})
  const corner=Math.floor(x)+1+80*(Math.floor(y)-3)
  for(const [layer,obstacle] of [[g.masks[0],0],[g.tiles,'bridge'],[g.blocked,1]]){
    const v=layer[corner];layer[corner]=obstacle
    assert.notDeepEqual(preview(),north)
    assert.equal(preview(x,y-2),null)
    layer[corner]=v
  }
  issue({kind:'move',ids:ids(),x:x-5,y})
  advance(45)
  issue({kind:'build',type:'house',ids:ids(),...north})
  assert.deepEqual(preview(),{x:x+2,y:y-2})
  const outer=farm({x:x+4})
  assert.deepEqual([outer.x,outer.y],[x+4,y])
  assert.deepEqual(preview(x+6.3,y+.3),{x:x+6,y})
  assert.equal(preview(79.9,79.9),null)
  assert.equal(preview(60.5,60.5),null)
  assert.equal(buildSite(g,1,'farm',x,y),null)
  p.gold=TYPES.farm.gold-1
  const count=g.next
  assert.ok(command(g,0,{kind:'build',type:'farm',ids:ids(),...site}))
  assert.equal(g.next,count)
  assert.equal(p.gold,TYPES.farm.gold-1)
})

test('repeated placements leave active planters alone and never charge for an unstaffed plot',()=>{
  const {g,p,workers,issue,advance,farm,mill,site}=setup()
  const [a,b,c]=workers()
  mill()
  const first=farm({ids:[a.id]})
  issue({kind:'move',ids:[b.id],x:site.x+3,y:site.y})
  const second=farm({ids:[a.id,b.id,c.id]})
  assert.equal(a.order.target,first.id)
  assert.equal(b.order.kind,'move')
  assert.equal(c.order.target,second.id)
  const gold=p.gold,next=g.next
  assert.ok(command(g,0,{kind:'build',type:'farm',ids:[a.id,c.id],...site}))
  assert.equal(p.gold,gold)
  assert.equal(g.next,next)
  issue({kind:'stop',ids:[a.id]})
  issue({kind:'target',target:first.id,ids:[b.id,c.id]})
  advance(180)
  assert.equal(farmer(g,first),b)
  assert.equal(farmer(g,second),c)
})

test('Shift can queue two plots for a single worker and honors previous movement',()=>{
  const {workers,issue,advance,farm,mill,g}=setup()
  const [a,b]=workers(),ids=[a.id,b.id]
  mill()
  issue({kind:'move',ids,x:14.5,y:24.5})
  const first=farm({ids,append:true})
  assert.equal(a.pending.length+b.pending.length,1)
  const second=farm({ids,append:true})
  assert.ok([a,b].every(u=>u.pending.length===1&&u.order.kind==='move'))
  const third=farm({ids:[a.id],append:true})
  assert.equal(a.pending.length,2)
  advance(380)
  assert.ok([first,second,third].every(e=>e.progress===1))
  assert.equal(farmer(g,third),a)
  assert.equal([first,second].filter(e=>farmer(g,e)===b).length,1)
  assert.equal(a.pending.length,0)
})
