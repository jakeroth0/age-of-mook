import test from 'node:test'
import assert from 'node:assert/strict'
import {colorView,toggleTeamColors} from '../public/game/colors.js'
import {createGame,tick} from '../public/game/sim.js'

const players=['mooks','mooch','salmon','burd'].map(faction=>({faction,name:faction}))
const colors=g=>g.players.map(p=>p.color)

test('team colors are local to the viewer and never affect match data',()=>{
  const g=createGame({format:'2v2',players})
  const saved=JSON.stringify(g)
  const a=colorView(g,0),b=colorView(g,1)
  assert.deepEqual(colors(a),colors(g))
  assert.equal(toggleTeamColors(g,0),true)
  assert.deepEqual(colors(a),['#4099ff','#f04451','#ffd344','#f04451'])
  assert.deepEqual(colors(b),colors(g))
  toggleTeamColors(g,1)
  assert.deepEqual(colors(b),['#f04451','#4099ff','#f04451','#ffd344'])
  assert.ok(JSON.stringify(g)===saved)
  tick(g)
  assert.equal(a.tick,g.tick)
  assert.equal(a.entities,g.entities)
  assert.equal(a.players[0].age,g.players[0].age)
  assert.equal(toggleTeamColors(g,0),false)
  assert.equal(colorView(g,0),a)
  assert.deepEqual(colors(a),colors(g))
  assert.notDeepEqual(colors(b),colors(g))
})

test('free-for-all team colors show every other seat as an opponent',()=>{
  const g=createGame({format:'ffa',players})
  toggleTeamColors(g,3)
  assert.deepEqual(colors(colorView(g,3)),['#f04451','#f04451','#f04451','#4099ff'])
})
