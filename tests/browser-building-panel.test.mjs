import test from 'node:test'
import assert from 'node:assert/strict'
import {distributeTraining,siteStudies} from '../public/game/building-panel.js'
import {PATHS,RESEARCH} from '../public/game/paths.js'

const site=(id,...times)=>({id,queue:times.map(left=>({type:'spear',left}))})

test('a batch balances training between finished sites without changing simulation queues',()=>{
  const a=site(1,80),b=site(2,21)
  assert.deepEqual(distributeTraining([a,b],5),[2,1,2,1,2])
  assert.deepEqual([a,b],[site(1,80),site(2,21)])
  assert.deepEqual(distributeTraining([],5),[])
})

test('rapid taps account for outgoing train orders and stop at 30 per site',()=>{
  const a=site(1,...Array(29).fill(10)),b=site(2,...Array(29).fill(30))
  const pending=[{id:1,kind:'train'},{id:2,kind:'build'},{id:3,kind:'train'}]
  assert.deepEqual(distributeTraining([a,b],5,pending),[2])
  assert.deepEqual(distributeTraining([a],1,pending),[])
})

test('research keys expose every local technology and leave Quakehorn on Z',()=>{
  const buildings=new Set(Object.values(RESEARCH).map(r=>r.building))
  for(const faction of Object.keys(PATHS)){
    for(const type of buildings){
      const grid=siteStudies(type,faction)
      const expected=Object.keys(RESEARCH).filter(id=>{
        const r=RESEARCH[id]
        return r.building===type&&(!r.faction||r.faction===faction)
      })
      assert.deepEqual(Object.values(grid),expected)
      assert.ok(Object.keys(grid).every(slot=>['A','S','D','Z','X','C'].includes(slot)))
    }
  }
  assert.equal(siteStudies('workshop','josh').Z,undefined)
  assert.equal(siteStudies('barracks','mooks').A,'veteranSpear')
  assert.equal(siteStudies('barracks','mooks').S,'mooksPath0')
})
