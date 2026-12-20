import { test } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import {periodLines} from '../public/game/period-lines.js'
import { TAUNTS, isTaunt, parseTaunt, tauntList, playTaunt, stopTaunts } from '../public/game/taunts.js'

test('all 148 numbered lines agree across chat, relay and the picker', () => {
  const rows = tauntList()
  assert.equal(rows.length, 148)
  assert.equal(rows.filter(row=>row.category==='Friends').length,14)
  assert.match(TAUNTS[148],/Fore!/)
  assert.equal(new Set(Object.values(TAUNTS)).size, rows.length)
  for (const [i, {id, text, category}] of rows.entries()) {
    assert.equal(id, i + 1)
    assert.ok(isTaunt(id))
    assert.equal(TAUNTS[id], text)
    assert.equal(parseTaunt(' /' + id + ' '), id)
    assert.ok(category.length > 0 && text.length > 0 && text.length <= 64)
  }
  assert.match(TAUNTS[112], /tutorial/i)
  assert.match(TAUNTS[134], /economy/i)
  for (let id = 84; id <= 91; ++id)
    assert.equal(TAUNTS[id].replace('Attack', 'Defend'), TAUNTS[id + 8])
})

test('the taunt book lists the exact chat command for each line', () => {
  const guide = readFileSync(new URL('../docs/TAUNTS.md', import.meta.url), 'utf8')
  const lines = guide.split(/\r?\n/).filter(line => line.startsWith('| `/'))
  assert.deepEqual(lines, tauntList().map(({id, text}) => '| `/' + id + '` | ' + text + ' |'))
})

test('a chat message can only trigger a complete, valid slash command', () => {
  for (const message of ['112', '1/2', '/0112', '/0', '/149', '/9999', 'attack /2', '/112!', '/1 2',
    '/1.2', '/12 more', '/-3', '//112', '/1\n/2', '/constructor', '/__proto__', null, {}, 112]) {
    assert.equal(parseTaunt(message), null)
  }
  for (const bad of ['112', 0, -1, null, false, undefined, 12.5, 149, [112], NaN, Infinity, 'toString']) {
    assert.equal(isTaunt(bad), false)
    assert.equal(playTaunt(bad), false)
  }
  assert.equal(playTaunt(112), false, 'headless hosts need no audio or DOM')
})

function mockGlobals(t, overrides) {
  for (const [key, value] of Object.entries(overrides)) {
    const old = Object.getOwnPropertyDescriptor(globalThis, key)
    Object.defineProperty(globalThis, key, {value, configurable:true})
    t.after(() => {
      stopTaunts()
      if (old) Object.defineProperty(globalThis, key, old)
      else delete globalThis[key]
    })
  }
}

test('the spoken script keeps all numbers and alternates offline English voices',t=>{
  assert.deepEqual(Object.keys(periodLines),Object.keys(TAUNTS))
  for(const id of [7,17,112,115])assert.equal(periodLines[id],TAUNTS[id])
  const spoken=[]
  const voices=['Microsoft David','Microsoft Zira'].map(name=>({name,lang:'en-US',localService:true}))
  mockGlobals(t,{
    document:{hidden:false},
    speechSynthesis:{getVoices:()=>voices,speak:line=>spoken.push(line),cancel(){}},
    SpeechSynthesisUtterance:class {constructor(text){this.text=text}}
  })
  playTaunt(1);playTaunt(2);stopTaunts()
  assert.equal(spoken[0].voice,voices[1])
  assert.equal(spoken[1].voice,voices[0])
  assert.equal(spoken[0].text,periodLines[1])
  assert.equal(spoken[1].text,periodLines[2])
})

test('reads only fixed lines in local English voices and never queues stale speech', t => {
  const spoken = []
  let cancelled = 0
  const local = {lang:'en-US', localService:true}
  const synth = {
    getVoices:() => [{lang:'en-US',localService:false}, {lang:'fr',localService:true}, local],
    speak:line => spoken.push(line),
    cancel() { ++cancelled; spoken.at(-1).onerror() }
  }
  mockGlobals(t, {
    document:{hidden:false},
    speechSynthesis:synth,
    SpeechSynthesisUtterance:class { constructor(text) { this.text = text } }
  })
  assert.equal(playTaunt(112, .45), true)
  const first = spoken[0]
  assert.equal(first.text, TAUNTS[112])
  assert.equal(first.voice, local)
  assert.equal(first.volume, .45)
  assert.equal(playTaunt(63, 5), true)
  assert.equal(cancelled, 1)
  assert.equal(spoken[1].volume, 1)
  first.onend()
  stopTaunts()
  assert.equal(cancelled, 2)
  for (const volume of [0, -1, NaN, Infinity, 'loud']) assert.equal(playTaunt(1, volume), false)
  document.hidden = true
  assert.equal(playTaunt(1), false)
  document.hidden = false
  synth.getVoices = () => [{lang:'en',localService:false}]
  assert.equal(playTaunt(1), false)
  assert.equal(spoken.length, 2)
})

test('bells, crickets, whistle and missing voices play cancellable synthesized cues', t => {
  const started = [], stopped = new Set()
  const param = { setValueAtTime(){}, exponentialRampToValueAtTime(){} }
  class AudioContext {
    state = 'running'
    currentTime = 0
    createGain() { return { gain:param, connect(){}, disconnect(){} } }
    createOscillator() {
      return { frequency:param, connect(){}, disconnect(){},
        start() { started.push(this) },
        stop(time) { if (time === undefined) stopped.add(this) }
      }
    }
  }
  mockGlobals(t, {AudioContext})
  for(const [id, count] of [[7,4], [17,12], [115,2], [112,2]]) {
    const before = started.length
    assert.equal(playTaunt(id, .5), true)
    assert.equal(started.length - before, count)
    assert.equal(stopped.size, before)
  }
  stopTaunts()
  assert.equal(stopped.size, started.length)
  for (const osc of started) osc.onended()
})
