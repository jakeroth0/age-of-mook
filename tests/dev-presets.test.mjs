import {test} from 'node:test'
import assert from 'node:assert/strict'
import {sections,normalizeTuning,readPresets,savePreset,deletePreset} from '../public/game/balance.js'
import {minimums} from '../public/game/tuning.js'
import {TYPES,POWERS,powerFor,statsFor,cost} from '../public/game/sim.js'

test('all 84 slider values describe real options, with defaults obtained from stock game stats',()=>{
  const fields=sections.flatMap(s=>s.fields)
  assert.equal(fields.length,84)
  assert.deepEqual(fields.filter(f=>f.id.startsWith('economy.')).map(f=>[f.id,f.base]),[['economy.food',72],['economy.gold',60]])
  assert.deepEqual(fields.map(f=>f.id).sort(),Object.keys(minimums).sort())
  const all=Object.fromEntries(fields.map(f=>[f.id,200]))
  assert.deepEqual(normalizeTuning(all),all)
  assert.deepEqual(normalizeTuning(Object.fromEntries(fields.map(f=>[f.id,100]))),{})
  for(const s of sections)for(const f of s.fields){
    assert.ok(f.min<=100 && f.max>=100 && Number.isFinite(f.base),f.id)
    assert.equal(normalizeTuning({[f.id]:-10})[f.id],f.min)
    assert.equal(normalizeTuning({[f.id]:500})[f.id],f.max)
    const stat=f.id.split('.').at(-1)
    const factor=['cd','stun','duration','time','delay'].includes(stat)?10:1
    if(s.tab==='Units'){
      const base=TYPES[s.id],player={faction:'mooch',age:1,tuning:all}
      if(stat==='cost'){
        const price=cost(player,s.id)
        for(const [r,n] of Object.entries(price))assert.equal(n,2*(base[r]||0))
      }else{
        assert.equal(f.base*factor,base[stat])
        assert.equal(statsFor(player,s.id)[stat],2*base[stat],f.id)
      }
    }else if(s.tab==='Powers'){
      const base=POWERS[s.id][stat]
      assert.equal(f.base*factor,base)
      assert.equal(powerFor({faction:s.id,tuning:all})[stat],2*base,f.id)
    }
  }
})
function storage(t){
  const old=Object.getOwnPropertyDescriptor(globalThis,'localStorage')
  const data=new Map()
  Object.defineProperty(globalThis,'localStorage',{configurable:true,value:{
    getItem:k=>data.get(k), setItem:(k,v)=>data.set(k,v)
  }})
  t.after(()=>{
    if(old)Object.defineProperty(globalThis,'localStorage',old)
    else delete globalThis.localStorage
  })
  return data
}
test('eight device presets are isolated, with named replacement and deletion',t=>{
  storage(t)
  const draft={'power.josh.haste':0,'spear.damage':201.2,'worker.hp':100}
  assert.ok(savePreset('   ',draft))
  assert.equal(savePreset(' Draft ',draft),'')
  draft['spear.damage']=25
  assert.deepEqual(readPresets(),[{name:'Draft',values:{'power.josh.haste':0,'spear.damage':201}}])
  for(let i=1;i<8;i++)assert.equal(savePreset('Trial '+i,{}),'')
  assert.ok(savePreset('Too many',{}))
  assert.equal(savePreset('DRAFT',draft),'')
  assert.equal(readPresets().length,8)
  assert.equal(readPresets()[0].values['spear.damage'],25)
  assert.equal(deletePreset('draft'),'')
  assert.equal(savePreset('New trial',{}),'')
})
test('corrupt or inaccessible device storage leaves the game usable',t=>{
  const data=storage(t)
  data.set('aom.dev.presets.v1','not valid')
  assert.deepEqual(readPresets(),[])
  data.set('aom.dev.presets.v1','[null,{},{"name":"edited","values":{"__proto__":{},"spear.delay":"12","spear.hp":999}}]')
  assert.deepEqual(readPresets(),[{name:'edited',values:{'spear.hp':250}}])
  localStorage.setItem=()=>{throw new Error('No space')}
  assert.match(savePreset('New',{}),/unavailable/)
  assert.match(deletePreset('edited'),/unavailable/)
  assert.equal(readPresets().length,1)
})

for(const legacy of ['mw.dev.presets.v1','mw.dave.presets.v1'])
test(legacy+' presets load until the first Dev Mode write and stay deleted afterwards',t=>{
  const data=storage(t)
  const old=[{name:'Original',values:{'spear.damage':150}}]
  data.set(legacy,JSON.stringify(old))
  assert.deepEqual(readPresets(),old)
  assert.equal(savePreset('New',{'worker.hp':60}),'')
  assert.deepEqual(JSON.parse(data.get('aom.dev.presets.v1')),[...old,{name:'New',values:{'worker.hp':60}}])
  assert.equal(deletePreset('Original'),'')
  assert.equal(deletePreset('New'),'')
  assert.deepEqual(readPresets(),[])
  assert.deepEqual(JSON.parse(data.get(legacy)),old)
})
