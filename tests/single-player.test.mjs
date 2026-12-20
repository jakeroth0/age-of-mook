import {test} from 'node:test'
import assert from 'node:assert/strict'
import {computerSeats,commonDifficulty,soloPlayers} from '../public/game/single-player.js'
import {POP_LIMIT,clean,command,createGame,place,tick,updateSight} from '../public/game/sim.js'

const choices=['easy','standard','hard','hard','easy'].map(difficulty=>({difficulty,faction:''}))
const human={name:'You',bot:false,faction:'mooks'}

test('free-for-all supports one through five opponents and reserves later clan choices',()=>{
  const picks=structuredClone(choices)
  picks[2].faction='burd'
  for(let count=1;count<=5;count++){
    const rows=computerSeats(picks,'ffa',count,1)
    assert.equal(commonDifficulty(rows),count===1?'easy':'mixed')
    const players=soloPlayers(human,rows,()=>0)
    assert.equal(players.length,count+1)
    assert.equal(new Set(players.map(p=>p.faction)).size,players.length)
    if(count>=3)assert.equal(players[3].faction,'burd')
    const game=createGame({players})
    assert.equal(new Set(game.players.map(p=>p.team)).size,players.length)
    assert.deepEqual(game.players.slice(1).map(p=>p.difficulty),picks.slice(0,count).map(row=>row.difficulty))
  }
  assert.equal(picks[0].faction,'')
})

test('team previews agree with the live match for every side and preserve seat choices',()=>{
  for(const [format,teams,size] of [['2v2',2,2],['3v3',2,3],['2v2v2',3,2]]){
    for(let team=1;team<=teams;team++){
      const rows=computerSeats(choices,format,1,team)
      const players=soloPlayers({...human,team},rows,()=>0.5)
      const g=createGame({format,players})
      assert.equal(g.players.length,teams*size)
      assert.equal(g.players.filter(p=>p.team===team&&p.bot).length,size-1)
      assert.deepEqual(g.players.map(p=>p.team),[team,...rows.map(p=>p.team)])
      assert.deepEqual(g.players.slice(1).map(p=>p.difficulty),choices.slice(0,rows.length).map(row=>row.difficulty))
    }
  }
  assert.ok(choices.every(row=>!Object.hasOwn(row,'team')))
})

test('mixed AI opponents and an ally actually start training on different schedules',()=>{
  const rows=computerSeats(choices,'2v2',1,1)
  for(const row of rows)row.faction='burd'
  const players=soloPlayers({...human,team:1},rows)
  const game=createGame({format:'2v2',players,difficulty:'hard'})
  assert.equal(new Set(game.players.map(p=>p.name)).size,4)
  assert.equal(new Set(game.players.map(p=>p.color)).size,4)
  const starts=[]
  for(let i=0;i<30;i++){
    tick(game)
    for(const keep of game.entities.filter(e=>e.type==='keep')){
      if(keep.queue[0]?.type==='worker')starts[keep.p]??=game.tick
    }
  }
  // Each AI has its existing seat offset, with Easy, Standard and Hard
  // deciding every 36, 20 and 12 ticks respectively.
  assert.deepEqual(starts.slice(1),[30,7,4])
})

test('LAN-style seats keep the global preset, ignore invalid overrides and replay identically',()=>{
  const players=[{...human,difficulty:'easy'},{name:'Bot',bot:true,faction:'davis'}]
  const config={players,seed:1432,difficulty:'hard'}
  const normal=createGame(config)
  const malformed=createGame({...config,players:[human,{...players[1],difficulty:'constructor'}]})
  const solo=createGame({...config,players:[human,{...players[1],difficulty:'hard'}]})
  assert.ok(normal.players.every(p=>!Object.hasOwn(p,'difficulty')))
  for(let i=0;i<150;i++){
    tick(normal);tick(malformed);tick(solo)
  }
  delete solo.players[1].difficulty
  assert.deepEqual(normal,malformed)
  assert.deepEqual(normal,solo)
})

test('sandbox guards apply only when activated after game creation',()=>{
  const config={players:[human,{name:'Other',faction:'burd'}],sandbox:{reveal:true}}
  const normal=createGame(config)
  assert.ok(!normal.sandbox)
  assert.ok(normal.masks[0].includes(0))
  command(normal,1,{kind:'surrender'})
  assert.equal(normal.winner,0)

  const g=createGame(config)
  g.sandbox={reveal:true,ai:false}
  updateSight(g)
  assert.ok(g.masks[0].every(value=>value===2))
  assert.ok(g.masks[1].includes(0))
  assert.match(command(g,0,{kind:'surrender'}),/sandbox/)
  const keep=g.entities.find(e=>e.type==='keep'&&e.p===1)
  const target=place(g,'spear',1,keep.x+2,keep.y)
  g.players[1].pop++
  assert.equal(command(g,0,{kind:'power',x:keep.x,y:keep.y}),undefined)
  assert.ok(target.hp<target.maxHp)
  assert.equal(keep.hp,keep.maxHp)
  g.sandbox.reveal=false
  updateSight(g)
  assert.ok(g.masks[0].some(value=>value!==2))
  const house=place(g,'house',0,21.5,21.5)
  house.hp=0
  g.players[1].dead=true
  clean(g)
  assert.equal(g.players[0].cap,POP_LIMIT)
  assert.equal(g.winner,null)
})
