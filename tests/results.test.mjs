import { test } from 'node:test'
import assert from 'node:assert/strict'
import { createGame, command, tick, TYPES } from '../public/game/sim.js'
import { counters, timeline, sampleReport, reportPlayers,saveReport,readReports,clearReports } from '../public/game/results-data.js'
import { battleReport, reportCasualty, incomeRate, battleWindow } from '../public/game/results-data.js'
import { playerScore, scoreBreakdown } from '../public/game/score.js'

const match=(n=2)=>createGame({seed:42,format:n===6?'3v3':'ffa',players:
  ['mooks','davis','husky','josh','burd','mooch'].slice(0,n).map(faction=>({name:faction,faction}))})
const advance=(g,n)=>{for(let i=0;i<n;i++)tick(g)}
const issue=(g,id,c)=>assert.equal(command(g,id,c),undefined)
const own=(g,type,id=0)=>g.entities.filter(e=>e.type===type&&e.p===id)
const row=(g,id=0)=>timeline(g).at(-1).rows[id]

test('report counts the starting army once, excludes refunds and separates harvests from passive income',()=>{
  const g=match(),p=g.players[0],keep=own(g,'keep')[0]
  const opening=p.food+p.gold
  assert.equal(row(g).stock,opening)
  assert.equal(row(g).workers,5)
  assert.equal(row(g).army,1)
  assert.equal(row(g).earned,0)
  issue(g,0,{kind:'train',id:keep.id,type:'worker'})
  issue(g,0,{kind:'cancel',id:keep.id})
  advance(g,103)
  assert.deepEqual(timeline(g).map(s=>s.tick),[0,50,100,103])
  assert.equal(counters(p).units,0)
  assert.equal(counters(p).bonus,15)
  assert.ok(row(g).gathered>0)
  assert.equal(row(g).earned,row(g).gathered+15)
  assert.equal(row(g).earned,p.food+p.gold-opening)
  assert.equal(row(g).gathered,row(g).food+row(g).gold)
  assert.equal(row(g).stock,p.food+p.gold)
  assert.ok(!('wood' in row(g))&&!('stone' in row(g)))
  assert.equal(row(g,1).earned,row(g,1).gathered)
})

test('production, shelter, completed age times and milestone records replay identically',()=>{
  function play(){
    const g=match(),p=g.players[0],id=own(g,'keep')[0].id
    Object.assign(p,{food:2000,gold:2000})
    issue(g,0,{kind:'train',id,type:'worker'})
    issue(g,0,{kind:'train',id,type:'worker'})
    advance(g,2*TYPES.worker.time)
    assert.equal(own(g,'worker').length,7)
    issue(g,0,{kind:'target',target:id,ids:own(g,'worker').map(u=>u.id)})
    issue(g,0,{kind:'train',id,type:'age',branch:1})
    advance(g,TYPES.age.time-1)
    assert.equal(counters(p).ages[2],null)
    tick(g)
    assert.equal(counters(p).ages[2],g.tick)
    assert.equal(counters(p).units,2)
    assert.equal(counters(p).troops,0)
    assert.equal(counters(p).peak,8)
    assert.equal(row(g).workers,7)
    assert.equal(Object.values(g.sheltered).length,7)
    assert.deepEqual(counters(p).events.map(e=>e.kind),['trained','age'])
    const second=g.tick
    issue(g,0,{kind:'train',id,type:'age3',branch:0})
    advance(g,TYPES.age3.time-1)
    assert.equal(counters(p).ages[3],null)
    tick(g)
    assert.deepEqual(counters(p).ages,[null,0,second,g.tick])
    assert.equal(row(g).age,3)
    assert.deepEqual(counters(p).events.map(e=>e.kind),['trained','age','age'])
    const state=structuredClone(g)
    const points=timeline(g)
    assert.deepEqual(g,state)
    return [points,counters(p)]
  }
  assert.deepEqual(play(),play())
})

test('kills, damage and losses exclude overkill and the rest of a forfeiting army',()=>{
  const g=match(),p=g.players[0],foe=g.players[1]
  const target=own(g,'scout',1)[0],keep=own(g,'keep')[0]
  Object.assign(target,{x:keep.x+4,y:keep.y,hp:2})
  issue(g,0,{kind:'power',x:target.x,y:target.y})
  assert.equal(counters(p).damage,2)
  assert.equal(p.kills,1)
  assert.equal(counters(foe).lost,1)
  assert.equal(counters(p).powers,1)
  assert.equal(battleReport(g),null)
  advance(g,50)
  issue(g,1,{kind:'surrender'})
  assert.equal(counters(foe).lost,1)
  assert.equal(foe.pop,0)
  assert.equal(row(g,1).pop,0)
  assert.equal(row(g,1).army,0)
  assert.deepEqual(timeline(g).map(s=>s.tick),[0,50])
  assert.equal(counters(foe).events.at(-1).kind,'out')
  const {fights}=battleReport(g)
  assert.equal(fights.length,1)
  assert.equal(fights[0].x,target.x)
  assert.deepEqual(fights[0].rows.map(row=>[row.kills,row.lost]),[[1,0],[0,1]])
})

test('battle clusters preserve map position, duration and both sides of local losses without changing state',()=>{
  const g=match(),a=g.players[0],b=g.players[1]
  const casualty=(p,x,y,props={})=>{
    const before=structuredClone(g)
    reportCasualty(g,p,{p:1-p.id,x,y,...props})
    assert.deepEqual(g,before)
  }
  casualty(a,10,12,{type:'worker'})
  g.tick=25
  casualty(b,12,10,{type:'spear'})
  casualty(b,11,11,{queue:[]})
  casualty(a,50,66)
  g.tick=185
  casualty(a,11,11)
  assert.equal(battleReport(g),null)
  issue(g,1,{kind:'surrender'})
  const {fights,terrain,starts}=battleReport(g)
  assert.equal(terrain.length,6400)
  assert.equal(starts.length,2)
  assert.equal(fights.length,3)
  assert.deepEqual(fights[0],{size:3,start:0,end:25,x:11,y:11,rows:[
    {kills:1,lost:1,workers:0,buildings:1},{kills:1,lost:1,workers:1,buildings:0}
  ]})
})

test('battle comparisons use elapsed time, rolling earnings and global population changes',()=>{
  const points=[0,150,300,450,600,750,900,975].map((tick,i)=>({tick,rows:[
    {earned:Math.min(600,tick),pop:20-i,army:10-i,workers:10}
  ]}))
  assert.equal(incomeRate(points,0,0),0)
  assert.equal(incomeRate(points,1,0),600)
  assert.equal(incomeRate(points,6,0),300)
  assert.equal(incomeRate(points,7,0),267)
  assert.deepEqual(battleWindow(points,{start:450,end:600}),
    {start:1,end:6,rows:[{pop:-5,army:-5,workers:0,rate:-300}]})
})

test('early elimination hides other players until the team result is final',()=>{
  const g=match(6),me=g.players[0],lineup=[...g.players].sort((a,b)=>a.team-b.team)
  issue(g,0,{kind:'surrender'})
  assert.deepEqual(reportPlayers(g,me,lineup),[me])
  for(const id of [1,3,5])issue(g,id,{kind:'surrender'})
  assert.equal(g.players[g.winner].team,me.team)
  assert.deepEqual(reportPlayers(g,me,lineup),lineup)
})

test('long games decimate old points while retaining the start and exact ending',()=>{
  const g=match()
  for(let i=1;i<=2160;i++){
    g.tick=i*50
    sampleReport(g)
  }
  g.tick+=3
  const history=timeline(g)
  assert.ok(history.length<=361)
  assert.equal(history[0].tick,0)
  assert.equal(history.at(-1).tick,g.tick)
  assert.ok(history.every((v,i)=>!i||v.tick>history[i-1].tick))
})

function reportStorage(t){
  const original=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const storage=new Map([['other','kept']])
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)
  }})
  t.after(()=>{if(original)Object.defineProperty(globalThis,'localStorage',original);else delete globalThis.localStorage})
  return storage
}

test('score samples match the HUD at each tick and archived categories sum to the final score',t=>{
  const storage=reportStorage(t)
  const g=match(),p=g.players[0],r=counters(p)
  const scores=()=>g.players.map(player=>playerScore(player,counters(player)))
  const opening=scores()
  Object.assign(p,{kills:3,buildings:1,age:2})
  Object.assign(r,{upgrades:2,completed:4,razed:3,food:105,gold:42,bonus:5,trade:14,stolen:2})
  g.tick=50
  sampleReport(g)
  const midway=scores()
  assert.deepEqual(scoreBreakdown(p,r),{military:60,economy:16,technology:80,society:70,total:226})
  g.tick=53
  r.completed++
  issue(g,1,{kind:'surrender'})
  const points=timeline(g)
  assert.deepEqual(points.map(s=>s.rows.map(row=>row.score)),[opening,midway,scores()])
  assert.equal(saveReport(g,p,false,points),true)
  const [report]=readReports()
  assert.deepEqual(report.points,points)
  const expected={military:60,economy:16,technology:80,society:80,total:236}
  assert.deepEqual(scoreBreakdown(report.p,report.rows[0].u),expected)

  const key=Array.from(storage.keys()).find(k=>k!=='other')
  const items=JSON.parse(storage.get(key))
  const vectors=items[0].points.flatMap(point=>point.slice(1))
  vectors[0].pop()
  storage.set(key,JSON.stringify(items))
  assert.deepEqual(readReports(),[]) // A mix of old and new widths is invalid.
  for(const vector of vectors.slice(1))vector.pop()
  storage.set(key,JSON.stringify(items))
  const [legacy]=readReports()
  assert.ok(legacy.points.every(s=>s.rows.every(row=>row.score===undefined)))
  assert.deepEqual(scoreBreakdown(legacy.p,legacy.rows[0].u),expected)
})

test('history retains the five most recent finished reports once, no chat, tokens or unrelated storage',t=>{
  const storage=reportStorage(t)
  for(let i=1;i<=6;i++){
    const g=match(6),p=g.players[2]
    p.token='private-test-token'
    g.chat=['private-test-chat']
    reportCasualty(g,p,{p:1,type:'worker',x:21,y:22})
    issue(g,p.id,{kind:'surrender'})
    saveReport(g,p,true,timeline(g))
    advance(g,i*10)
    for(const id of [1,3,5])issue(g,id,{kind:'surrender'})
    assert.equal(saveReport(g,p,true,timeline(g)),true)
    saveReport(g,p,true,timeline(g))
    assert.equal(readReports().length,Math.min(i,5))
  }
  const reports=readReports()
  assert.deepEqual(reports.map(r=>r.g.tick),[60,50,40,30,20])
  const r=reports[0]
  assert.ok(r.won(r.p))
  assert.equal(r.p.id,2)
  assert.deepEqual(r.rows.map(row=>row.player.id),[0,2,4,1,3,5])
  assert.equal(r.points[0].rows[2].pop,6)
  assert.equal(r.points.at(-1).rows[2].pop,0)
  assert.equal(r.field.fights[0].rows[1].workers,1)
  assert.equal(r.field.fights[0].rows[2].kills,1)
  assert.equal(r.field.fights[0].x,21)
  const key=Array.from(storage.keys()).find(k=>k!=='other')
  assert.doesNotMatch(storage.get(key),/private-test/)
  const items=JSON.parse(storage.get(key))
  delete items[0].field // legacy report
  items[1].field.fights[0][2]='"><img>'
  items[2].field.terrain='invalid'
  storage.set(key,JSON.stringify(items))
  assert.equal(readReports().length,3)
  assert.equal(readReports()[0].field,null)
  items[0].players[0].color='red;background:url(example)'
  items[1].points[0][1][0]='<img>'
  items[2].players[0].faction='constructor'
  items[3]=null
  storage.set(key,JSON.stringify(items))
  assert.equal(readReports().length,1)
  storage.set(key,'{oops')
  assert.deepEqual(readReports(),[])
  assert.ok(clearReports())
  assert.deepEqual([...storage],[['other','kept']])
})
