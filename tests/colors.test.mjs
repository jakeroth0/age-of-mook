import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARMIES, PALETTE, defaultColor, resolveColors, colorName } from '../public/game/colors.js'
import { createGame, tick } from '../public/game/sim.js'
import { clans } from '../public/game/lineups.js'

test('all seven defaults follow their clan through each of six seats, including bots',()=>{
  const expected={mooks:'#a3e635',burd:'#183b78',mooch:'#f58224',salmon:'#14b8a6',husky:'#f472b6',josh:'#974be3',davis:'#dc3545'}
  assert.deepEqual(ARMIES,expected)
  assert.deepEqual(Object.keys(clans),Object.keys(expected))
  assert.deepEqual(PALETTE.map(colorName),['Lime green','Navy blue','Orange','Teal','Pink','Purple','Scarlet'])
  const players=Object.keys(expected).map(faction=>({name:faction,faction,bot:true}))
  for(let n=0;n<players.length;n++){
    players.push(players.shift())
    const g=createGame({players:players.slice(0,6)})
    assert.equal(g.players.length,6)
    for(const p of g.players){
      assert.equal(p.color,expected[p.faction])
      assert.equal(p.color,clans[p.faction].accent)
      assert.equal(defaultColor(p.faction),p.color)
    }
  }
})

test('a manual pick can displace a default without stealing other clans’ colors',()=>{
  const players=Object.keys(ARMIES).slice(0,6).map(faction=>({faction}))
  players[0].color=ARMIES.burd
  assert.deepEqual(resolveColors(players),[ARMIES.burd,ARMIES.mooks,...PALETTE.slice(2,6)])
  players[0].color='#xxxxxx'
  assert.deepEqual(resolveColors(players),PALETTE.slice(0,6))
  players[0].faction='josh'
  assert.deepEqual(resolveColors(players),[ARMIES.josh,...PALETTE.slice(1,5),ARMIES.mooks])
  const repeated=players.map(()=>({faction:'davis'}))
  repeated[3].color=ARMIES.davis
  const shared=resolveColors(repeated)
  assert.equal(shared[3],ARMIES.davis)
  assert.deepEqual(new Set(shared),new Set([ARMIES.davis,...PALETTE.slice(0,5)]))
})

test('color overrides change no production, team, RNG, map or combat state',()=>{
  const players=Object.keys(ARMIES).slice(-6).map((faction,i)=>({name:faction,faction,bot:!!i}))
  const overrides=PALETTE.toReversed().slice(0,6)
  const original=createGame({players,format:'3v3'})
  const dyed=createGame({players:players.map((p,i)=>({...p,color:overrides[i]})),format:'3v3'})
  for(let n=0;n<100;n++){tick(original);tick(dyed)}
  assert.deepEqual(dyed.players.map(p=>p.color),overrides)
  dyed.players.forEach((p,i)=>p.color=original.players[i].color)
  assert.deepEqual(dyed,original)
})
