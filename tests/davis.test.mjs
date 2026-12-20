import {test} from 'node:test'
import assert from 'node:assert/strict'
import {davisRank,davisTaxes,davisBuildRate,davisTrainingRate,davisDefense,davisSiege} from '../public/game/davis.js'
import {finishUpgrade,hasPath,researchError,missingPathBuilding} from '../public/game/progression.js'
import {landmarkError} from '../public/game/landmarks.js'
import {PATHS,RESEARCH} from '../public/game/paths.js'
import {createGame,command,place,statsFor,tick,TYPES} from '../public/game/sim.js'
import {counters} from '../public/game/results-data.js'

const cadet=()=>({id:0,faction:'davis',age:1,paths:{},twins:{},research:{}})
const field=()=>({landmarks:true,tick:30,entities:[]})
const rates=p=>[davisBuildRate(p),davisTrainingRate(p),davisDefense(p),davisSiege(p)]
const finish=(g,p,type,branch,second=false)=>finishUpgrade(g,p,{type,branch},null,second)

test('Davis pairs finished out of order unlock research and cumulative ranks without advancing twice',()=>{
  const g=field(),p=cadet(),twins=p.twins
  assert.deepEqual(rates(p),[1.25,1,1,1])
  finish(g,p,'age',1)
  finish(g,p,'age3',0)
  finish(g,p,'age4',1)
  const other=PATHS.davis[2][0].unlock
  assert.match(researchError(g,p,other),/path/)
  assert.equal(davisRank(p),0)
  g.tick=500
  finish(g,p,'age3',1,true)
  assert.deepEqual(rates(p),[1.25,1.2,1,1])
  finish(g,p,'age',0,true)
  assert.deepEqual(rates(p),[1.25,1.2,1.25,1])
  assert.equal(p.age,4)
  assert.equal(p.ageTick,30)
  assert.equal(p.paths[2],1)
  assert.equal(p.twins,twins)
  assert.equal(hasPath(p,2,0),true)
  assert.equal(hasPath(p,2,1),true)
  assert.equal(researchError(g,p,other),undefined)
  assert.equal(missingPathBuilding(p,t=>t!==RESEARCH[other].building),RESEARCH[other].building)
  assert.equal(p.bonuses.speed,PATHS.davis[2][0].value)
  assert.equal(p.bonuses.food,PATHS.davis[2][1].value)
  finish(g,p,'age4',0,true)
  assert.equal(davisRank(p),3)
  assert.deepEqual(rates(p),[1.25,1.2,1.25,1.2])
})

test('same branch, missing primary and repeated secondary cannot grant promotions or bonuses',()=>{
  const g=field(),p=cadet()
  finish(g,p,'age',0,true)
  assert.equal(p.bonuses,undefined)
  finish(g,p,'age',0)
  const initial=p.bonuses
  finish(g,p,'age',0,true)
  assert.equal(p.bonuses,initial)
  assert.equal(davisRank(p),0)
  assert.match(landmarkError(g,p,'landmark2a'),/completed/)
  assert.equal(landmarkError(g,p,'landmark2b'),undefined)
  finish(g,p,'age',1,true)
  const paired=p.bonuses
  finish(g,p,'age',1,true)
  assert.equal(p.bonuses,paired)
  assert.equal(davisRank(p),1)
  assert.match(landmarkError(g,p,'landmark2b'),/completed/)
})

test('Quartermaster counts nearby finished military sites once and caps payments at four',()=>{
  const g=field(),p=cadet()
  function add(type,x,extra={}){
    const e={type,p:p.id,x,y:10,hp:20,progress:1,...extra}
    g.entities.push(e)
    return e
  }
  add('keep',10)
  add('barracks',18)
  add('range',18.01)
  add('house',12)
  add('range',12,{p:1})
  add('stable',14,{hp:0})
  add('workshop',16,{progress:.5})
  assert.equal(davisTaxes(g,p),1)
  const center=add('landmark2a',22)
  assert.equal(davisTaxes(g,p),2)
  center.hp=0
  assert.equal(davisTaxes(g,p),1)
  add('landmark3b',22,{p:1})
  add('landmark4a',22,{progress:.9})
  assert.equal(davisTaxes(g,p),1)
  for(const type of ['stable','workshop','range','barracks','range'])add(type,7)
  assert.equal(davisTaxes(g,p),4)
  assert.equal(davisTaxes({...g,landmarks:false},p),0)
  assert.equal(davisTaxes(g,{...p,dead:true}),0)
})

test('other clans and legacy Davis replays retain the one-path rules and ordinary rates',()=>{
  for(const p of [{...cadet(),faction:'burd'},{...cadet(),twins:undefined}]){
    const g=field()
    finish(g,p,'age',0)
    const normal=p.bonuses
    finish(g,p,'age',1,true)
    assert.equal(p.bonuses,normal)
    assert.deepEqual(rates(p),[1,1,1,1])
    assert.match(landmarkError(g,p,'landmark2b'),/chosen/)
  }
})

test('a live academy pays once per ten seconds and newly promoted Cadets train faster',()=>{
  const g=createGame({seed:42,landmarks:true,players:[{faction:'davis'},{faction:'davis'}]})
  const [p,other]=g.players
  const own=t=>g.entities.filter(e=>e.p===p.id&&e.type===t)
  const keep=own('keep')[0]
  const step=n=>{for(let i=0;i<n;i++)tick(g)}
  assert.equal(command(g,p.id,{kind:'stop',ids:own('worker').map(e=>e.id)}),undefined)
  const initial=p.gold
  const site=place(g,'barracks',p.id,keep.x+5,keep.y)
  assert.equal(statsFor(site).time,Math.ceil(TYPES.barracks.time/1.25))
  step(99)
  assert.equal(p.gold,initial)
  step(1)
  assert.equal(p.gold,initial+1)
  assert.equal(counters(p).bonus,1)
  site.hp=0
  step(100)
  assert.equal(p.gold,initial+1)
  finish(g,p,'age',1)
  finish(g,p,'age',0,true)
  assert.equal(command(g,p.id,{kind:'train',id:keep.id,type:'worker'}),undefined)
  const job=keep.queue[0],start=job.left
  step(10)
  // Drill Field grants 16%, Corporal adds another 20%.
  assert.equal(start-job.left,13)
  assert.equal(davisRank(other),0)
  finish(g,p,'age3',0)
  finish(g,p,'age3',1,true)
  assert.equal(statsFor(keep).damage,TYPES.keep.damage*1.25)
  assert.equal(statsFor(other,'keep').damage,TYPES.keep.damage)
  finish(g,p,'age4',0)
  const siege=statsFor(p,'siege').damage
  finish(g,p,'age4',1,true)
  assert.equal(statsFor(p,'siege').damage,siege*1.2)
})
