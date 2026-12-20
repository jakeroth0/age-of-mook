import {test} from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {DEEDS} from '../public/game/deeds.js'
import {createGame, command, tick, TYPES} from '../public/game/sim.js'

test('the seven Rust stories and 21 event positions use the LAN catalog',()=>{
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/deeds.mjs',import.meta.url)),'--check'])
  assert.equal(Object.keys(DEEDS).length,7)
  assert.equal(new Set(Object.values(DEEDS).flatMap(book=>book.goals.map(g=>g.id))).size,21)
})

// Give both seats the same clan. Only the player who earned a deed may see it.
// Use real foundations, recruits and orders. Move the attacker to the firing
// line for one hit so an unrelated skirmish cannot unlock a second deed.
function match(faction){
  const g=createGame({seed:42,players:[{faction},{faction}]})
  const [p,rival]=g.players
  const get=(type,pid=0)=>g.entities.find(e=>e.p===pid&&e.type===type)
  const workers=pid=>g.entities.filter(e=>e.p===pid&&e.type==='worker').map(e=>e.id)
  for(const side of g.players)assert.equal(command(g,side.id,{kind:'stop',ids:workers(side.id)}),undefined)
  Object.assign(p,{food:5000,wood:5000,gold:5000})
  const issue=c=>assert.equal(command(g,0,c),undefined,JSON.stringify(c))
  const step=n=>{for(let i=0;i<n;i++)tick(g)}
  function check(...ids){
    const earned=DEEDS[faction].goals.filter((goal,i)=>p.deeds&(1<<i)).map(goal=>goal.id)
    assert.deepEqual(earned,ids)
    assert.equal(rival.deeds,0)
  }
  const sites=[[19.5,13.5],[10.5,21.5],[9.5,9.5]]
  function build(type){
    const [x,y]=sites.shift()
    issue({kind:'build',type,x,y,ids:workers(0)})
    const b=get(type)
    for(let i=0;i<200&&b.progress<1;i++)tick(g)
    assert.equal(b.progress,1)
    return b
  }
  function train(type){
    const site={spear:'barracks',guard:'barracks',archer:'range',crossbow:'range',rider:'stable',siege:'workshop',ram:'workshop',age:'keep',age3:'keep'}[type]
    const b=get(site)||build(site)
    issue({kind:'train',id:b.id,type})
    step(TYPES[type].time)
    assert.equal(b.queue.length,0)
    return g.entities.findLast(e=>e.p===0&&(e.variant||e.type)===type)
  }
  function hit(u,unit=false){
    const target=get(unit?'scout':'keep',1)
    const {x,y}=u, hp=target.hp
    target.stun=100
    Object.assign(u,{x:target.x-(unit?1:2),y:target.y,stun:3})
    step(3)
    issue({kind:'target',ids:[u.id],target:target.id})
    tick(g)
    assert.ok(target.hp<hp,'expected a hit by '+(u.variant||u.type))
    assert.equal(u.hit,g.tick)
    issue({kind:'stop',ids:[u.id]})
    Object.assign(u,{x,y})
  }
  function power(victim=get('scout',1)){
    const {x,y}=victim
    Object.assign(victim,{x:19,y:19})
    issue({kind:'power',x:19,y:19})
    Object.assign(victim,{x,y})
  }
  check()
  return {p,rival,get,issue,step,check,build,train,hit,power}
}

test('Heron earns a free graduate and a real Burp hit, then needs a bombard rather than a catapult',()=>{
  const {check,build,step,power,train,hit}=match('mooks')
  const school=build('school')
  step(school.autoLeft-1)
  check()
  step(1)
  check('graduate')
  power()
  check('graduate','burp')
  train('age')
  const gun=train('siege')
  hit(gun)
  check('graduate','burp')
  train('age3')
  hit(gun)
  check('graduate','burp','bagel')
})

test('Burd earns a hook, Oil & Gas on advancing and a charged knight hit',()=>{
  const {check,power,train,hit}=match('burd')
  power()
  check('hook')
  train('age')
  check('hook','oil')
  const rider=train('rider')
  hit(rider)
  check('hook','oil','charge')
})

test('Mooch needs a Pride Guard, actual stolen food and Cookie Maw artillery',()=>{
  const {check,rival,train,hit,step}=match('mooch')
  train('age')
  hit(train('guard'))
  check()
  hit(train('spear'))
  check('pride')
  const camel=train('rider')
  rival.food=0
  hit(camel)
  check('pride')
  step(10)
  rival.food=1
  hit(camel)
  assert.equal(rival.food,0)
  check('pride','heist')
  hit(train('ram'))
  check('pride','heist')
  hit(train('siege'))
  check('pride','heist','cookie')
})

test('Salmon earns a Bard note and Glasses On, and only the evolved rider qualifies',()=>{
  const {train,check,hit}=match('salmon')
  const rider=train('rider')
  hit(rider)
  check()
  hit(train('archer'))
  check('music')
  train('age')
  check('music','glasses')
  hit(rider)
  check('music','glasses','king')
})

test('Husky needs a real Flash target, a climbing strike on a structure and a Rockfall shot',()=>{
  const {check,power,step,train,hit}=match('husky')
  power()
  check('flash')
  const pike=train('spear')
  hit(pike,true)
  check('flash')
  step(10)
  hit(pike)
  check('flash','climb')
  train('age')
  hit(train('siege'))
  check('flash','climb','peanut')
})

test('Josh earns Tony, Coconut Charge on a Tony Pack rider and a Crag Titan shot',()=>{
  const {check,get,power,hit,train}=match('josh')
  hit(get('scout'))
  check('tony')
  power(train('rider'))
  check('tony','coconut')
  train('age')
  hit(train('siege'))
  check('tony','coconut','titan')
})

test('Only the Iron Archer and Long Drive earn Davis training and artillery deeds',()=>{
  const {check,train,hit,power}=match('davis')
  train('age')
  train('age3')
  train('crossbow')
  hit(train('ram'))
  check()
  train('archer')
  check('practice')
  power()
  check('practice','birdie')
  hit(train('siege'))
  check('practice','birdie','drive')
})

test('an empty cast or Coconut Charge on only the starting party earns nothing',()=>{
  for(const clan of ['mooks','burd','husky','josh','davis']){
    const {check,issue}=match(clan)
    issue({kind:'power',x:14.5,y:14.5})
    check()
  }
})
