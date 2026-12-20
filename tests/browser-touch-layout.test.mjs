import test from 'node:test'
import assert from 'node:assert/strict'
import {touchLayout,touchPlans} from '../public/game/touch-hud.js'
import {TYPES} from '../public/game/sim.js'

test('touch controls only replace desktop controls in a touch browser',t=>{
  for(const name of ['mookBrowser','matchMedia']){
    const old=Object.getOwnPropertyDescriptor(globalThis,name)
    t.after(()=>{if(old)Object.defineProperty(globalThis,name,old);else delete globalThis[name]})
  }
  globalThis.mookBrowser=false
  globalThis.matchMedia=()=>({matches:true})
  assert.equal(touchLayout(),false)
  globalThis.mookBrowser=true
  assert.equal(touchLayout(),true)
  globalThis.matchMedia=()=>({matches:false})
  assert.equal(touchLayout(),false)
})

test('the touch build menu exposes the normal construction set and respects eligibility',()=>{
  const all=touchPlans(()=>true)
  assert.equal(new Set(all).size,all.length)
  for(const type of all)assert.equal(TYPES[type].kind,'building',type)
  assert.deepEqual(all.filter(t=>['house','farm','mine','barracks','school','monastery','workshop','monument'].includes(t)),
    ['house','farm','mine','barracks','school','monastery','workshop','monument'])
  const regular=touchPlans(type=>!['school','monument'].includes(type))
  assert.deepEqual(regular.sort(),['house','farm','mill','mine','barracks','tower','palisade','gate',
    'range','stable','blacksmith','market','wall','stonegate','monastery','workshop','castle'].sort())
})
