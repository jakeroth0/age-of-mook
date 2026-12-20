import {test} from 'node:test'
import assert from 'node:assert/strict'
import {queueStacks,queueSummary,stripTiles} from '../public/game/queue-view.js'
import {routeReplies,takeSelector} from '../public/game/soundscape.js'
import {nextWallStart,wallTiles} from '../public/game/defenses.js'

test('ordered batches preserve the build sequence while global tiles count the same troop at one site',()=>{
  const jobs=['spear','spear','guard','spear'].map(type=>({type}))
  const name=j=>j.type
  assert.equal(queueSummary(queueStacks(jobs,name)),'spear ×2 → guard → spear')
  assert.equal(queueSummary(queueStacks(jobs,name),1),'spear ×2 → +2 more')
  const stacks=queueStacks(jobs,name,true)
  const tiles=stripTiles([{stacks,id:1,state:'8s',progress:20},{stacks:stacks.slice(0,1),id:2,state:'2s',progress:80}])
  assert.deepEqual(tiles.map(s=>[s.id,s.type,s.count,s.state,s.progress]),[
    [1,'spear',3,'8s',20],[2,'spear',3,'2s',80],[1,'guard',1,'Queued',0]
  ])
})

test('one reply per Shift route, including planned work, and independent unit voices',()=>{
  const respond=routeReplies()
  const move={kind:'move',ids:[15],append:true}
  const scout=[{type:'scout'}]
  assert.deepEqual(respond(move,null,scout),['scout',1])
  for(let i=1;i<=18;i++)assert.equal(respond(move,null,scout),undefined)
  respond.release()
  assert.deepEqual(respond(move,null,scout),['scout',1])
  const build={kind:'build',ids:[16],append:true}
  assert.deepEqual(respond(build,null,[{type:'worker'}]),['worker',2])
  assert.equal(respond(build,null,[{type:'worker'}]),undefined)
  assert.deepEqual(respond(move,null,[{type:'archer',variant:'planeswalker'}]),['planeswalker',1])
  assert.deepEqual(respond({...move,append:false},null,scout),['scout',1])
})

test('the local mixer cycles through all loaded recordings before repeating a reply',()=>{
  const keys=['unit-scout-1','unit-scout-1-1','unit-scout-1-2','unit-planeswalker-1-1']
  const pick=takeSelector(key=>keys.includes(key))
  assert.equal(pick('scout',1),keys[0])
  assert.equal(pick('planeswalker',1),keys[3])
  assert.equal(pick('scout',1),keys[1])
  assert.equal(pick('scout',1),keys[2])
  assert.equal(pick('scout',1),keys[0])
  assert.equal(pick('worker',0),'unit-worker-0')
})

test('each chained wall skips the paid corner and duplicate clicks leave it unchanged',()=>{
  const anchor={x:5.5,y:8.5}
  assert.equal(nextWallStart(anchor,anchor),null)
  for(const end of [{x:7.3,y:9.9},{x:5.5,y:14.5},{x:4,y:4},{x:4,y:8}]){
    const start=nextWallStart(anchor,end)
    const tiles=wallTiles(start.x,start.y,end.x,end.y)
    assert.ok(tiles.length>0)
    assert.ok(!tiles.some(p=>p.x===anchor.x&&p.y===anchor.y))
    assert.deepEqual(tiles.at(-1),{x:Math.floor(end.x)+.5,y:Math.floor(end.y)+.5})
  }
})
