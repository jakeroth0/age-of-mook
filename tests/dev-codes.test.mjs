import {test} from 'node:test'
import assert from 'node:assert/strict'
import {examples, encodePreset, decodePreset} from '../public/game/dev-codes.js'
import {minimums, normalizeTuning} from '../public/game/tuning.js'

test('preset codes round-trip all 84 settings at both limits and standard rules',()=>{
  const max=Object.fromEntries(Object.keys(minimums).map(id=>[id,250]))
  for(const values of [{},minimums,max]){
    const text=encodePreset(values)
    assert.ok(text.length<2000)
    assert.deepEqual(decodePreset(' '+text+'\n'),values)
  }
  const code=encodePreset({name:'Private name','archer.cost':130,'spear.hp':100,'power.husky.stun':0})
  assert.equal(code,'AOM1[archer.cost=130,power.husky.stun=0]')
})

test('an invalid or truncated code rejects the entire draft',()=>{
  const invalid=[null,{},'', 'AOM1','AOM2[]','AOM1[spear.hp=130','AOM1['+' '.repeat(2050)+']']
  for(const item of ['spear.hp=99','unknown=101','__proto__=0','constructor=1','toString=10',
    'archer.cost=25.1','worker.time=24','counter.antiSiege=251','power.josh.heal=-2',''])
    invalid.push('AOM1[spear.hp=120,'+item+']')
  for(const text of invalid)assert.throws(()=>decodePreset(text))
})

test('example presets use supported settings and can be shared without losing changes',()=>{
  for(const {values} of examples){
    assert.deepEqual(normalizeTuning(values),values)
    assert.deepEqual(decodePreset(encodePreset(values)),values)
  }
})
