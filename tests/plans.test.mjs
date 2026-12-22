// Building beyond the edge of sight, and what a foundation is before anybody
// has started on it. The preview and the match have to agree about both.
import {test} from 'node:test'
import assert from 'node:assert/strict'
import {createGame,command,tick,place,vision,buildSite,plotMap,updateSight,TYPES} from '../public/game/sim.js'
import {movementGrid,plot} from '../public/game/defenses.js'
import {placementInfo} from '../public/game/placement.js'
import {survey,homeSite,buildPlan,housing} from '../public/game/town-plan.js'
import {createAutoHelp} from '../public/game/auto-help.js'
import {stateDigest} from '../public/game/network.js'

const cell=e=>Math.floor(e.x)+80*Math.floor(e.y)
const spot=(x,y=40)=>({x:x+.5,y:y+.5})
const hidden=/Something is in the way out there/

// An open field with one villager per side and nothing else in the way.
function field(players=[{faction:'mooks'},{faction:'burd'}],options={}){
  const g=createGame({seed:42,players,...options})
  g.entities=g.entities.filter(e=>e.type==='keep'||e.type==='worker')
  g.ids=Object.fromEntries(g.entities.map(e=>[e.id,e]))
  g.tiles.fill('grass');g.blocked.fill(0)
  for(const e of g.entities)if(e.type==='keep')for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)g.blocked[cell(e)+x+80*y]=1
  for(const e of g.entities)if(e.type==='worker')Object.assign(e,{order:null,pending:[]})
  for(const p of g.players)Object.assign(p,{food:2000,gold:2000,age:2})
  const [worker,helper]=g.entities.filter(e=>e.p===0&&e.type==='worker')
  Object.assign(worker,spot(38,38));Object.assign(helper,spot(12,20))
  const issue=(cmd,pid=0)=>command(g,pid,cmd)
  const build=(type,at,extra={})=>issue({kind:'build',type,ids:[worker.id],...at,...extra})
  const preview=(type,mouse,extra={})=>placementInfo(g,0,{selected:[worker.id],build:type,mouse,...extra},vision(g,0))
  const run=(n,check=()=>{})=>{for(let i=0;i<n;i++){tick(g);check()}}
  // Everything has been explored and has gone dark again.
  for(const mask of g.masks)mask.fill(1)
  updateSight(g)
  return {g,p:g.players[0],foe:g.players[1],worker,helper,issue,build,preview,run,mask:vision(g,0),
    all:(type,pid=0)=>g.entities.filter(e=>e.type===type&&e.p===pid)}
}

test('explored ground can be built on out of sight, and unexplored ground cannot',()=>{
  const {g,p,mask,build,preview,run,all}=field(),site=spot(60,30)
  assert.equal(mask[cell(site)],1)
  assert.equal(preview('house',site).reason,undefined)
  assert.equal(build('house',site),undefined)
  assert.equal(p.food,2000-65)
  // A villager walks out of town and finishes it there.
  run(400)
  assert.equal(all('house')[0].progress,1)
  assert.equal(mask[cell(site)],2)
  // One black tile under a corner is enough to refuse a larger building.
  const camp=spot(60,50)
  mask[cell(camp)-81]=0
  assert.equal(preview('barracks',camp).reason,'Not explored yet. Send a scout.')
  assert.ok(build('barracks',camp))
  assert.equal(preview('house',camp).reason,undefined)
  assert.equal(g.entities.some(e=>e.type==='barracks'),false)
})

test('the preview keeps a hidden building to itself, and running into it costs nothing',()=>{
  const {g,p,mask,build,preview}=field(),site=spot(60,30)
  for(const type of ['barracks','farm']){
    const e=place(g,type,1,site.x,site.y)
    assert.equal(mask[cell(site)],1)
    const plan=preview('house',site)
    assert.deepEqual([plan.reason,plan.point.ok],[undefined,true])
    const before=structuredClone(g)
    assert.match(build('house',site),hidden)
    assert.deepEqual(g,before)
    // In plain view the same spot is refused at once, with a reason.
    mask.fill(2)
    assert.match(preview('house',site).reason,/^Blocked by/)
    mask.fill(1)
    e.hp=0;tick(g)
  }
  // An army waiting in the fog is neither revealed nor a reason to refuse.
  place(g,'rider',1,site.x,site.y)
  assert.equal(build('house',site),undefined)
  assert.equal(p.food,2000-65)
})

test('a wall leaves out the sections that meet something unseen and says how many',()=>{
  const {g,p,worker,build,preview,all}=field(),start=spot(55,30),end=spot(65,30)
  place(g,'barracks',1,60.5,30.5)
  const plan=preview('palisade',end,{wallStart:start})
  assert.deepEqual([plan.reason,plan.points.length,plan.detour],[undefined,11,false])
  assert.equal(build('palisade',start,{x2:end.x,y2:end.y}),undefined)
  assert.deepEqual(all('palisade').map(e=>Math.floor(e.x)),[55,56,57,58,62,63,64,65])
  assert.equal(p.food,2000-8*8)
  const [news]=g.fx.filter(fx=>fx.type==='notice')
  assert.deepEqual([news.p,news.reason,news.count],[0,'gap',3])
  assert.equal(worker.order.target,all('palisade')[0].id)
  // With nothing left of it, the wall is refused and nobody pays.
  const food=p.food
  assert.match(build('palisade',spot(59,30),{x2:61.5,y2:30.5}),hidden)
  assert.equal(p.food,food)
})

test('a plan blocks nobody, and a rival can neither see nor hit it',()=>{
  const {g,mask,build,issue,run,all}=field()
  const line={x2:50.5,y2:34.5}
  assert.equal(build('palisade',spot(30,34),line),undefined)
  assert.equal(all('palisade').length,21)
  // Its villagers are far away and stay there.
  for(const w of all('worker'))Object.assign(w,{x:12.5,y:20.5,stun:1000})
  const walls=all('palisade'),rider=place(g,'rider',1,40.5,30.5),ram=place(g,'ram',1,41.5,32.5)
  g.players[1].pop+=2
  assert.ok(walls.every(e=>e.plan&&!g.blocked[cell(e)]&&movementGrid(g,1)[cell(e)]===0))
  // It sees nothing for its owner either.
  updateSight(g)
  assert.ok(walls.every(e=>mask[cell(e)]===1))
  assert.match(issue({kind:'target',ids:[ram.id],target:walls[10].id},1),/Scout/)
  assert.match(issue({kind:'target',ids:[ram.id],target:walls[10].id,append:true},1),/visible target/)
  assert.equal(issue({kind:'attackMove',ids:[rider.id,ram.id],x:40.5,y:37.5},1),undefined)
  run(70)
  assert.ok(rider.y>36&&ram.y>36,'both cross the line without stopping')
  assert.ok(walls.every(e=>e.hp===Math.round(e.maxHp*.12)))
  assert.equal(g.fx.some(fx=>fx.sourceId===ram.id),false)
})

test('the first villager on the spot makes it solid and visible to everyone nearby',()=>{
  const {g,worker,build,issue,run,all}=field()
  Object.assign(worker,spot(40,32))
  assert.equal(build('barracks',spot(40,35)),undefined)
  const b=all('barracks')[0],rider=place(g,'rider',1,46.5,35.5)
  assert.ok(b.plan)
  run(3)
  assert.equal(b.plan,null)
  assert.ok(b.progress>0)
  for(let y=-1;y<=1;y++)for(let x=-1;x<=1;x++)assert.equal(g.blocked[cell(b)+x+80*y],1)
  assert.equal(issue({kind:'target',ids:[rider.id],target:b.id},1),undefined)
  const before=b.hp
  issue({kind:'stop',ids:[worker.id]})
  run(40)
  assert.ok(b.hp<before)
})

test('friends step off a site as the work starts, on the side that leads home',()=>{
  const players=['mooks','burd','husky','davis'].map(faction=>({faction}))
  const {g,p,worker,helper,build,run,all}=field(players,{format:'2v2'})
  const ally=g.players.find(q=>q.id&&q.team===p.team)
  // The villager stands in the middle of the plot, next to an ally's archer.
  Object.assign(worker,spot(40,30))
  const archer=place(g,'archer',ally.id,40.9,30.2)
  assert.equal(build('barracks',spot(40,30)),undefined)
  run(1)
  const b=all('barracks')[0]
  assert.equal(b.plan,null)
  for(const u of [worker,archer]){
    assert.equal(g.blocked[cell(u)],0)
    assert.ok(Math.max(Math.abs(u.x-b.x),Math.abs(u.y-b.y))<2.5)
  }
  run(200)
  assert.equal(b.progress,1)
  // A ring around the Town Center, closed by somebody who starts out standing
  // on it, with more villagers dozing on the line.
  const {x,y}=g.starts[0],r=3,corner=(a,c)=>({x:x+a*r,y:y+c*r})
  Object.assign(helper,{x:x+r+.3,y:y+.4,order:null,pending:[]})
  const crowd=all('worker').filter(w=>w!==worker)
  assert.ok(crowd.length===4&&crowd.every(w=>Math.max(Math.abs(Math.floor(w.x)+.5-x),Math.abs(Math.floor(w.y)+.5-y))===r))
  const ring=[[1,-1],[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,c])=>corner(a,c))
  for(let i=1;i<ring.length;i++){
    const [a,c]=[ring[i-1],ring[i]]
    assert.equal(command(g,0,{kind:'build',type:'palisade',ids:[helper.id],x:a.x,y:a.y,x2:c.x,y2:c.y,append:i>1}),undefined)
  }
  const walls=all('palisade')
  assert.equal(walls.length,24)
  const inside=w=>Math.max(Math.abs(w.x-x),Math.abs(w.y-y))<r-.5
  let crossed=0
  for(let i=0;i<2000&&walls.some(e=>e.progress<1);i++){tick(g);if(i>20&&!inside(helper))crossed++}
  assert.ok(walls.every(e=>e.progress===1))
  assert.equal(crossed,0,'the builder never leaves town')
  assert.ok(crowd.every(inside),'and nobody is locked out')
})

test('an enemy on the site holds the work up, and a long wait returns the money',()=>{
  const {g,p,worker,build,run,all}=field()
  Object.assign(worker,spot(40,33))
  assert.equal(build('house',spot(40,35)),undefined)
  const b=all('house')[0],rider=place(g,'rider',1,40.5,35.5)
  Object.assign(rider,{stun:40})
  worker.maxHp=worker.hp=100000
  run(30)
  assert.ok(b.plan.wait&&b.progress===0&&g.blocked[cell(b)]===0)
  Object.assign(rider,{x:60.5,y:60.5,stun:0})
  run(5)
  assert.ok(!b.plan&&b.progress>0)
  // The next one parks for good.
  const food=p.food
  assert.equal(build('house',spot(44,35)),undefined)
  const next=all('house')[1]
  Object.assign(rider,{x:44.5,y:35.5,stun:100000})
  run(40)
  assert.ok(next.plan.wait)
  run(120)
  assert.equal(g.ids[next.id],undefined)
  assert.equal(p.food>=food,true)
  assert.equal(worker.order?.target===next.id,false)
})

test('somebody else building there first ends the plan with a full refund',()=>{
  const {g,p,worker,build,run,all}=field()
  Object.assign(worker,spot(20,35))
  assert.equal(build('house',spot(60,35)),undefined)
  assert.equal(build('house',spot(62,35),{append:true}),undefined)
  assert.equal(p.food,2000-130)
  place(g,'house',1,60.5,35.5)
  const plan=all('house')[0]
  for(let i=0;i<400&&g.ids[plan.id];i++)tick(g)
  assert.equal(g.ids[plan.id],undefined)
  assert.equal(g.blocked[cell(spot(60,35))],1,'the rival building keeps its ground')
  assert.ok(g.fx.some(fx=>fx.type==='notice'&&fx.reason==='taken'&&fx.paid.food===65))
  run(120)
  assert.equal(all('house')[0].progress,1,'the next job in the queue goes ahead')
})

test('the assistant counts its own plans as taken ground and is never told about a rival plan',()=>{
  const {g,p,foe,worker,build,run,all}=field()
  Object.assign(worker,{x:g.starts[0].x+4,y:g.starts[0].y+4})
  const first=homeSite(survey(g,p),'house')
  assert.equal(build('house',first),undefined)
  const own=survey(g,p)
  assert.equal(own.buildings.filter(b=>b.type==='house').length,1)
  assert.ok(own.builders.has(all('house')[0].id))
  const next=homeSite(own,'house')
  assert.ok(Math.max(Math.abs(next.x-first.x),Math.abs(next.y-first.y))>=1)
  assert.ok(buildPlan(own,'barracks').site)
  // The rival looks straight at it.
  g.masks[1].fill(2)
  assert.equal(survey(g,foe).foeSites.some(b=>b.type==='house'),false)
  const before=stateDigest(g)
  run(60)
  assert.ok(all('house')[0].progress>0)
  g.masks[1].fill(2)
  assert.equal(survey(g,foe).foeSites.some(b=>b.type==='house'),true)
  // Two copies of a match that disagree about a plan are noticed at once.
  const peer=structuredClone(g)
  assert.equal(stateDigest(g),stateDigest(peer))
  peer.ids[all('house')[0].id].plan={since:0,size:0}
  assert.notEqual(stateDigest(g),stateDigest(peer))
  assert.notEqual(before,stateDigest(g))
})

test('Auto-help finishes what it can see, and never trickles villagers out to a plan in the dark',()=>{
  const {g,p,worker,build,issue,run,all}=field()
  Object.assign(worker,{x:g.starts[0].x+4,y:g.starts[0].y+4})
  p.food=p.gold=0
  const sent=[],helper=createAutoHelp(g,0,cmd=>{sent.push(cmd);issue(cmd)})
  const help=n=>run(n,()=>helper.tick())
  const afford=()=>{p.food=65;p.gold=0}
  afford();assert.equal(build('house',spot(60,50)),undefined)
  issue({kind:'stop',ids:[worker.id]})
  const [far]=all('house')
  help(300)
  assert.equal(sent.some(cmd=>cmd.target===far.id),false)
  assert.ok(far.plan)
  // It does not count as a house on the way either.
  assert.equal(housing(survey(g,p)).going.length,0)
  p.food=p.gold=0
  afford();assert.equal(issue({kind:'build',type:'house',ids:[worker.id],...homeSite(survey(g,p),'house')}),undefined)
  issue({kind:'stop',ids:[worker.id]})
  help(300)
  assert.equal(all('house')[1].progress,1)
})

test('canceling a plan returns the full price, and a wall goes back in one piece',()=>{
  const {g,p,worker,helper,build,issue,run,all}=field()
  const cancel=e=>issue({kind:'cancel',id:e.id})
  assert.equal(build('barracks',spot(60,30)),undefined)
  assert.ok(issue({kind:'cancel',id:all('barracks')[0].id},1),'only the owner can')
  assert.equal(cancel(all('barracks')[0]),undefined)
  assert.deepEqual([p.food,p.gold,worker.order,g.fx.some(fx=>fx.type==='death')],[2000,2000,null,false])
  // Two strokes, with a gate in the first. Only the first one goes.
  assert.equal(build('palisade',spot(55,30),{x2:62.5,y2:30.5}),undefined)
  assert.equal(build('palisade',spot(55,40),{x2:58.5,y2:40.5,append:true}),undefined)
  assert.equal(build('gate',spot(58,30)),undefined)
  assert.equal(p.food,2000-12*8-25)
  assert.equal(all('gate')[0].plan.line,all('palisade')[0].plan.line)
  assert.equal(cancel(all('gate')[0]),undefined)
  assert.equal(p.food,2000-4*8)
  assert.deepEqual(all('palisade').map(e=>Math.floor(e.y)),[40,40,40,40])
  run(1)
  assert.ok(worker.order.target===all('palisade')[0].id&&worker.pending.length===3)
  // Work that has begun is not a plan any more.
  Object.assign(helper,spot(55,39))
  issue({kind:'target',ids:[helper.id],target:all('palisade')[0].id})
  run(3)
  assert.ok(all('palisade')[0].progress>0)
  assert.ok(cancel(all('palisade')[0]))
  assert.equal(cancel(all('palisade')[1]),undefined)
  assert.equal(all('palisade').length,1)
})

test('a wall into unexplored land stops at the last explored tile',()=>{
  const {g,p,mask,build,preview,all}=field(),start=spot(50,30)
  for(let y=0;y<80;y++)for(let x=58;x<80;x++)mask[x+80*y]=0
  const plan=preview('palisade',spot(66,30),{wallStart:start})
  assert.deepEqual([plan.reason,plan.edge,plan.points.length,plan.end],[undefined,true,8,spot(57,30)])
  // The match ends it in the same place, even for a raw order.
  assert.equal(build('palisade',start,{x2:66.5,y2:30.5}),undefined)
  assert.deepEqual(all('palisade').map(e=>Math.floor(e.x)),[50,51,52,53,54,55,56,57])
  assert.equal(p.food,2000-64)
  assert.equal(preview('palisade',spot(70,30)).reason,'Not explored yet. Send a scout.')
  assert.equal(build('palisade',spot(70,30),{x2:50.5,y2:33.5}),'Not explored yet. Send a scout.')
  // Solid ground further out is still a good place to end.
  for(let y=0;y<80;y++){g.tiles[56+80*y]='cliff';g.blocked[56+80*y]=1}
  assert.deepEqual(preview('palisade',spot(66,45),{wallStart:spot(50,45)}).joins,[spot(56,45)])
})

test('loose trees never stop a building or a wall, and come down when the work starts',()=>{
  const {g,p,worker,build,preview,run,all}=field()
  const trees=[]
  for(let y=33;y<=37;y++)for(let x=36;x<=46;x++)trees.push(place(g,'wood',-1,x+.5,y+.5,240))
  const grove=y=>trees.filter(e=>Math.floor(e.y)===y&&e.hp>0).length
  const plan=preview('palisade',spot(48,35),{wallStart:spot(34,35)})
  assert.deepEqual([plan.reason,plan.detour,plan.points.length],[undefined,false,15])
  assert.equal(build('palisade',spot(34,35),{x2:48.5,y2:35.5}),undefined)
  assert.deepEqual(all('palisade').map(cell),Array.from({length:15},(_,i)=>cell(spot(34+i,35))))
  assert.equal(grove(35),11,'nothing falls before a villager gets there')
  Object.assign(worker,spot(33,33))
  const {food,gold}=p
  run(700)
  assert.ok(all('palisade').every(e=>e.progress===1))
  assert.deepEqual([33,34,35,36,37].map(grove),[11,0,0,0,11])
  assert.deepEqual([p.food-food,p.gold-gold],[p.food-food,0],'and nobody gathers from them')
  assert.equal(preview('barracks',spot(40,31)).reason,undefined)
  // An oak that blocks the way is an obstacle like any wall.
  const oak=place(g,'wood',-1,50.5,50.5,42)
  oak.solid=true;g.blocked[cell(oak)]=1
  assert.match(preview('house',spot(50,50)).reason,/^Blocked by Tree/)
  assert.deepEqual(preview('palisade',spot(52,50),{wallStart:spot(48,50)}).joins,[spot(50,50)])
})

test('a site nobody can walk to is refused before anything is paid',()=>{
  const {g,p,worker,mask,build,preview}=field()
  for(let y=0;y<80;y++){g.tiles[50+80*y]='water';g.blocked[50+80*y]=1}
  assert.equal(preview('house',spot(60,30)).reason,'Your villagers cannot get there')
  assert.equal(build('house',spot(60,30)),'Your villagers cannot get there')
  assert.equal(p.food,2000)
  // A gap that is still black might be a way through. Nobody says it is not.
  mask[50+80*70]=0
  assert.equal(preview('house',spot(60,30)).reason,undefined)
  assert.equal(build('house',spot(60,30)),undefined)
  for(let i=0;i<300&&worker.order;i++)tick(g)
  assert.ok(g.fx.some(fx=>fx.type==='notice'&&fx.reason==='far'))
})

test('on a phone a tap beside a good spot takes it, but never across a wall or a river',()=>{
  const {g,preview}=field(),touch=(type,x,y)=>preview(type,{x,y},{touch:true})
  for(let y=0;y<80;y++){g.tiles[50+80*y]='water';g.blocked[50+80*y]=1}
  Object.assign(g.entities.find(e=>e.p===0&&e.type==='worker'),spot(45,30))
  assert.deepEqual([preview('house',{x:50.2,y:30.5}).reason,preview('house',{x:50.2,y:30.5}).snapped],['Water is in the way',false])
  const shore=touch('house',50.2,30.5)
  assert.deepEqual([shore.reason,shore.snapped,shore.point.x],[undefined,true,49.5])
  // Berries on this bank leave no room by the water. The far bank is close
  // enough, but the finger was on this side.
  const berries=place(g,'food',-1,48.5,30.5,900)
  assert.deepEqual([touch('house',50.2,30.5).reason,touch('house',50.2,30.5).snapped],['Water is in the way',false])
  berries.x=47.5
  const beside=touch('house',48.6,30.5)
  assert.deepEqual([beside.reason,beside.point.x,beside.point.y],[undefined,49.5,30.5])
  // Too far from anything good, it says why instead.
  for(let y=26;y<=34;y++)for(let x=42;x<=49;x++)if(!g.entities.some(e=>cell(e)===x+80*y))place(g,'food',-1,x+.5,y+.5,900)
  assert.match(touch('house',46.5,30.5).reason,/^Blocked by/)
})

test('the picture on the ground matches the sites the match accepts, tile for tile',()=>{
  for(const [map,seed] of [['valley',3],['campus',7],['woods',11],['isles',5]]){
    const g=createGame({map,seed,objectives:true,players:[{faction:'josh'},{faction:'husky'},{faction:'burd'}]})
    const p=g.players[0],mask=vision(g,0)
    Object.assign(p,{age:3,food:9000,gold:9000})
    // A patchwork of sight, memory and black.
    for(let i=0;i<6400;i++)mask[i]=[2,2,1,1,2,1,0][(Math.floor(i%80/9)*3+Math.floor(i/80/7)*5)%7]
    const builder=g.entities.find(e=>e.p===0&&e.type==='worker')
    command(g,0,{kind:'build',type:'barracks',ids:[builder.id],...buildSite(g,0,'barracks',22,22)||spot(22,22)})
    for(const type of ['house','barracks','palisade','mill','farm']){
      const plots=plotMap(g,0,type),r=Math.floor(TYPES[type].radius)
      let open=0,shut=0
      for(let y=0;y<80;y++)for(let x=0;x<80;x++){
        const site=buildSite(g,0,type,x+.5,y+.5)
        // Mills and farms have their own snapping. Compare exact sites only.
        const exact=!!site&&!site.node&&site.x===x+.5&&site.y===y+.5
        let free=true
        for(let b=-r;b<=r;b++)for(let a=-r;a<=r;a++)
          if(x+a<0||y+b<0||x+a>79||y+b>79||plots[x+a+80*(y+b)]!==plot.free)free=false
        if(type==='farm'&&!exact&&free)continue
        assert.equal(exact,free,[map,type,x,y].join(' '))
        free?open++:shut++
      }
      assert.ok(open>200&&shut>200,map+' '+type)
    }
  }
})

test('plans replay identically on a restored peer, and computers never wait on one forever',()=>{
  const g=createGame({seed:9,map:'river',landmarks:true,objectives:true,difficulty:'hard',
    players:[{faction:'mooks',bot:true},{faction:'josh',bot:true},{faction:'davis',bot:true}]})
  for(let i=0;i<2400;i++)tick(g)
  const peer=structuredClone(g)
  let oldest=0
  for(let i=0;i<4000&&g.winner===null;i++){
    tick(g);tick(peer)
    for(const e of g.entities)if(e.plan)oldest=Math.max(oldest,g.tick-e.plan.since)
  }
  assert.deepEqual(g.players,peer.players)
  assert.deepEqual(g.entities,peer.entities)
  assert.ok(oldest<=960,'a plan waited '+oldest+' ticks')
  // Out of reach for good, the site is given up and paid back.
  const p=g.players.find(q=>!q.dead),{food}=p
  const lost=place(g,'house',p.id,40.5,2.5,0,0)
  // More than a computer can spend again in the same breath.
  lost.plan.paid={food:5000,gold:0};lost.plan.since=g.tick-900
  for(const w of g.entities)if(w.p===p.id)w.stun=200
  for(let i=0;i<40&&g.ids[lost.id];i++)tick(g)
  assert.equal(g.ids[lost.id],undefined)
  assert.ok(p.food>=food+4000)
})
