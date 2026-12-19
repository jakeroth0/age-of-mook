import { test } from 'node:test'
import assert from 'node:assert/strict'
import { ARMIES, PALETTE, defaultColor, resolveColors, colorName } from '../public/game/colors.js'
import { createGame, tick } from '../public/game/sim.js'
import { clans } from '../public/game/lineups.js'

test('the six defaults follow the clan through every seat, including bots',()=>{
  const expected={mooks:'#a3e635',burd:'#183b78',mooch:'#f58224',salmon:'#14b8a6',husky:'#f472b6',josh:'#974be3'}
  assert.deepEqual(ARMIES,expected)
  assert.deepEqual(Object.keys(clans),Object.keys(expected))
  assert.deepEqual(PALETTE.map(colorName),['Lime green','Navy blue','Orange','Teal','Pink','Purple'])
  const players=Object.keys(expected).map(faction=>({name:faction,faction,bot:true}))
  for(let n=0;n<6;n++){
    players.push(players.shift())
    const g=createGame({players})
    for(const p of g.players){
      assert.equal(p.color,expected[p.faction])
      assert.equal(p.color,clans[p.faction].accent)
      assert.equal(defaultColor(p.faction),p.color)
    }
  }
})

test('a manual pick can displace a default without stealing other clans’ colors',()=>{
  const players=Object.keys(ARMIES).map(faction=>({faction}))
  players[0].color=ARMIES.burd
  assert.deepEqual(resolveColors(players),[ARMIES.burd,ARMIES.mooks,...PALETTE.slice(2)])
  players[0].color='#xxxxxx'
  assert.deepEqual(resolveColors(players),PALETTE)
  players[0].faction='josh'
  assert.deepEqual(resolveColors(players),[ARMIES.josh,...PALETTE.slice(1,5),ARMIES.mooks])
  const repeated=PALETTE.map(()=>({faction:'husky'}))
  repeated[3].color=ARMIES.husky
  const shared=resolveColors(repeated)
  assert.equal(shared[3],ARMIES.husky)
  assert.deepEqual(new Set(shared),new Set(PALETTE))
})

test('color overrides change no production, team, RNG, map or combat state',()=>{
  const players=Object.keys(ARMIES).map((faction,i)=>({name:faction,faction,bot:!!i}))
  const original=createGame({players,format:'3v3'})
  const dyed=createGame({players:players.map((p,i)=>({...p,color:PALETTE[5-i]})),format:'3v3'})
  for(let n=0;n<100;n++){tick(original);tick(dyed)}
  assert.deepEqual(dyed.players.map(p=>p.color),PALETTE.toReversed())
  dyed.players.forEach((p,i)=>p.color=original.players[i].color)
  assert.deepEqual(dyed,original)
})
