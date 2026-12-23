import {test} from 'node:test'
import assert from 'node:assert/strict'
import {mkdtempSync,readFileSync,rmSync,statSync,writeFileSync} from 'node:fs'
import {tmpdir} from 'node:os'
import {join} from 'node:path'
import {pathToFileURL} from 'node:url'
import {clips} from '../public/game/audio-pack.js'
import {createSoundscape,findMark,parts,seamless} from '../public/game/soundscape.js'
import {buildPack,knownName} from '../scripts/audio-pack.mjs'
import {deskFor,ceiling} from '../public/game/mixer.js'
import {createEarshot} from '../public/game/earshot.js'
import {cues,loops,mark,lead,wrap} from '../public/game/sound-bank.js'
import {createGame,command,place,tick,updateSight} from '../public/game/sim.js'
import {clans} from '../public/game/lineups.js'

const file=path=>new URL('../'+path,import.meta.url)
const settle=async()=>{for(let i=0;i<4;i++)await new Promise(ok=>setImmediate(ok))}

// A speaker that writes down what it is asked to play. Every bank decodes to
// two minutes of silence with the blip that marks its beginning.
function speakers({late=0}={}){
  const sources=[],rate=1000
  const param=value=>({value,events:[],setValueAtTime(v,t){this.events.push([v,t])},
    setTargetAtTime(v,t){this.value=v;this.events.push([v,t])},cancelScheduledValues(){}})
  const node=extra=>({connect(to){this.output=to;return to},disconnect(){this.gone=true},...extra})
  const ctx={
    currentTime:1,state:'running',destination:{},sources,
    createGain:()=>node({gain:param(1)}),
    createStereoPanner:()=>node({pan:param(0)}),
    createBiquadFilter:()=>node({frequency:param(350),Q:param(1)}),
    createWaveShaper:()=>node(),
    createDynamicsCompressor:()=>node({threshold:param(0),knee:param(0),ratio:param(0),attack:param(0),release:param(0)}),
    async decodeAudioData(bytes){
      const id=new Uint8Array(bytes)[0],data=new Float32Array(id?500:120*rate)
      if(!id)data[Math.round((mark+late)*rate)]=.8
      return {id,sampleRate:rate,length:data.length,duration:data.length/rate,numberOfChannels:1,getChannelData:()=>data}
    },
    createBuffer(channels,length,hz){
      const data=new Float32Array(length)
      return {id:'loop',sampleRate:hz,length,duration:length/hz,numberOfChannels:channels,getChannelData:()=>data}
    },
    createBufferSource(){
      const source=node({playbackRate:param(1),start(...args){this.startAt=args},stop(at){this.stopAt=at??ctx.currentTime}})
      sources.push(source)
      return source
    }
  }
  return ctx
}
function theater(t,{saved={},limit,late,pack={}}={}){
  for(const key of Object.keys(clips))delete clips[key]
  Object.assign(clips,pack)
  const ctx=speakers({late}),loads=[]
  const state=createSoundscape({read:(k,d)=>saved[k]??d,save:(k,v)=>{saved[k]=v},limit,
    load:async url=>{loads.push(url);return new ArrayBuffer(8)}})
  t.after(()=>{state.stop();for(const key of Object.keys(pack))delete clips[key]})
  return {ctx,state,loads,saved}
}
const recording=id=>'data:audio/mpeg;base64,'+btoa(String.fromCharCode(id))
const playing=ctx=>ctx.sources.filter(s=>s.startAt&&!s.loop&&!s.stopAt)

test('nothing is downloaded or decoded before a match starts',async t=>{
  const {ctx,state,loads}=theater(t)
  state.attach(ctx)
  state.impact('hit');state.say('worker');state.surround({wind:{level:1}})
  await settle()
  assert.deepEqual(loads,[])
  assert.equal(ctx.sources.length,0)
  state.start()
  await settle()
  assert.deepEqual(loads.sort(),['battle','foley','peace','voices'].map(n=>'/audio/'+n+'.mp3'))
})

test('the bank covers every cue once, without overlaps, and stays small enough for a phone',()=>{
  assert.deepEqual(Object.keys(cues).sort(),Object.keys(parts).sort())
  const spans=[...Object.values(cues).flat(),...Object.values(loops).map(([at,length])=>[at-wrap,length+2*wrap])].sort((a,b)=>a[0]-b[0])
  let end=lead
  for(const [at,length] of spans){
    assert.ok(at>=end-1e-6,'a cue at '+at+' s starts before the last one ends')
    end=at+length+.05
  }
  const size=name=>statSync(file('public/audio/'+name+'.mp3')).size
  const total=['foley','voices','peace','battle'].reduce((sum,name)=>sum+size(name),0)
  assert.ok(total<2e6,'browsers download '+total+' bytes')
  const guide=readFileSync(file('docs/AUDIO.md'),'utf8')
  for(const name of [...Object.keys(cues).map(n=>'effect-'+n),...Object.keys(loops).map(n=>'ambience-'+n)])
    assert.ok(guide.includes('`'+name+'`'),name+' is missing from docs/AUDIO.md')
})

test('a decoder that keeps the silence of the encoder does not shift the sounds',async t=>{
  for(const late of [0,.026,.05]){
    const {ctx,state}=theater(t,{late})
    state.attach(ctx);state.start()
    await settle()
    const music=ctx.sources.filter(s=>s.loop)
    assert.equal(music.length,2)
    for(const s of music){
      assert.ok(Math.abs(s.loopStart-(lead+wrap+late))<.0011)
      assert.ok(Math.abs(s.loopEnd-s.loopStart-32)<1e-9)
    }
    state.play('raid')
    const [at,offset,length]=ctx.sources.at(-1).startAt
    assert.equal(at,1)
    assert.ok(Math.abs(offset-cues.raid[0][0]-late)<.0011)
    assert.equal(length,cues.raid[0][1])
  }
  // A recording without a blip is taken as it is.
  assert.equal(findMark({sampleRate:1000,getChannelData:()=>new Float32Array(3000).fill(.1)}),0)
})

test('four hundred soldiers never get more places on stage than there are',async t=>{
  for(const limit of [26,15]){
    const {ctx,state}=theater(t,{limit})
    state.attach(ctx);state.start()
    await settle()
    const kinds=['hit','arrow','round','stone','bagel','rider','ram','cookie','faultfire']
    for(let tick=0;tick<60;tick++){
      for(let i=0;i<400;i++)state.impact(kinds[(i*7+tick)%kinds.length],Math.sin(i),1,{gain:.2+.8*((i*37)%101)/101,flight:.2})
      ctx.currentTime+=.1
      for(const s of ctx.sources)if(s.startAt&&!s.loop&&s.onended&&ctx.currentTime>s.startAt[0]+s.startAt[2]){const end=s.onended;s.onended=null;end()}
      const {playing,most}=state.stats()
      assert.ok(playing<=limit&&most<=limit)
    }
    const {started,skipped}=state.stats()
    assert.ok(started>150,'the fight is still busy')
    assert.ok(skipped>started*5,'most of the crowd stays silent')
  }
})

test('a loud sound takes the place of the faintest one, never the other way around',async t=>{
  const {ctx,state}=theater(t,{limit:3})
  state.attach(ctx);state.start()
  await settle()
  const from=ctx.sources.length
  assert.ok(state.play('hammer',{gain:.5}))
  assert.ok(state.play('chop',{gain:.3}))
  assert.ok(state.play('clash',{gain:1}))
  assert.equal(state.play('birds',{gain:.1}),false)
  assert.ok(state.play('cannon'))
  const [hammer,chop,clash,cannon]=ctx.sources.slice(from)
  assert.ok(chop.stopAt>ctx.currentTime,'the axe fades out instead of clicking off')
  assert.ok(!hammer.stopAt&&!clash.stopAt&&!cannon.stopAt)
  assert.equal(state.stats().playing,3)
})

test('voices, the horn and a new age make room for themselves, and the deepest wish wins',async t=>{
  const {ctx,state}=theater(t)
  state.attach(ctx);state.start()
  await settle()
  const desk=deskFor(ctx),music=desk.input('music').output.gain,effects=desk.input('effects').output.gain
  const last=param=>param.events.slice(-2).map(([v])=>v)
  state.say('spear',2)
  assert.deepEqual(last(music),[.5,1])
  assert.deepEqual(last(effects),[.66,1])
  assert.equal(desk.input('voices').output.gain.events.length,0,'a voice never ducks itself')
  ctx.currentTime+=.2
  assert.ok(state.signal('age'))
  const [down,up]=music.events.slice(-2)
  assert.equal(down[0],.14)
  assert.ok(up[1]>ctx.currentTime+2.5,'the music waits for the fanfare to end')
  // A soldier answering during the fanfare cannot bring the music back early.
  ctx.currentTime+=.5
  state.say('archer',1)
  const again=music.events.slice(-2)
  assert.equal(again[0][0],.14)
  assert.equal(again[1][1],up[1])
})

test('the ceiling is transparent at normal levels and never reaches full scale',()=>{
  const curve=ceiling(),at=x=>curve[Math.round((x/2+1)/2*(curve.length-1))]
  for(const x of [0,.1,-.4,.8,-.83])assert.ok(Math.abs(at(x)-x)<.002)
  for(const x of [-2,-1.3,1,1.6,2])assert.ok(Math.abs(at(x))<=.96)
  assert.ok(curve.every((v,i)=>!i||v>=curve[i-1]))
})

test('any cue or loop can be replaced by name, with several takes in turn',async t=>{
  const {ctx,state}=theater(t,{pack:{
    'effect-hammer':recording(7),'effect-clash-1':recording(8),'effect-clash-2':recording(9),
    'ambience-fire':recording(10),'effect-chop':'https://example.com/chop.mp3'
  }})
  state.attach(ctx);state.start()
  await settle()
  const heard=name=>{ctx.currentTime+=2;assert.ok(state.play(name));return ctx.sources.at(-1).buffer.id}
  assert.equal(heard('hammer'),7)
  assert.deepEqual([heard('clash'),heard('clash'),heard('clash')],[8,9,8])
  assert.equal(heard('chop'),0,'an address on the network is ignored')
  state.surround({fire:{level:1},wind:{level:.5}})
  const [wind,fire]=ctx.sources.slice(-2)
  assert.equal(wind.buffer.id,0)
  assert.equal(fire.buffer.id,'loop')
  assert.ok(wind.loop&&fire.loop)
})

test('a recorded loop loses its silent ends and joins without a step',()=>{
  const hz=1000,data=Float32Array.from({length:6000},(_,i)=>i<40||i>5960?0:Math.sin(i*.31)*.4)
  const loop=seamless(speakers(),{sampleRate:hz,length:6000,numberOfChannels:1,getChannelData:()=>data})
  const out=loop.getChannelData(0),step=Math.max(...out.map((v,i)=>Math.abs(v-out.at(i-1))))
  assert.equal(out.length,6000-120-1000)
  assert.ok(step<.2,'no jump, also not from the last sample to the first')
  assert.ok(Math.max(...out.slice(0,60).map(Math.abs))>.2,'sound from the first moment')
})

test('the pack builder accepts known names, keeps older recordings and refuses mistakes',async t=>{
  const folder=mkdtempSync(join(tmpdir(),'pack-')),output=join(folder,'audio-pack.js')
  t.after(()=>rmSync(folder,{recursive:true}))
  const mp3=n=>Buffer.concat([Buffer.from([255,251,144,0]),Buffer.alloc(500,n)])
  for(const name of ['effect-cannon','effect-arrow-land-2','ambience-fire','unit-planeswalker-1-3','taunt-112','music-battle'])assert.ok(knownName(name),name)
  for(const name of ['effect-cannons','effect-cannon-9','ambience-rain','unit-worker-3','taunt-149','notes'])assert.ok(!knownName(name),name)
  writeFileSync(join(folder,'effect-ram.mp3'),mp3(1))
  assert.deepEqual((await buildPack(folder,output)).added,['effect-ram'])
  rmSync(join(folder,'effect-ram.mp3'))
  writeFileSync(join(folder,'taunt-112.mp3'),mp3(2))
  assert.equal((await buildPack(folder,output)).total,2)
  const {clips:made}=await import(pathToFileURL(output).href)
  assert.deepEqual(Object.keys(made),['effect-ram','taunt-112'])
  assert.match(made['taunt-112'],/^data:audio\/mpeg;base64,/)
  writeFileSync(join(folder,'effect-boing.mp3'),mp3(3))
  await assert.rejects(buildPack(folder,output),/No sound is called effect-boing/)
  rmSync(join(folder,'effect-boing.mp3'))
  writeFileSync(join(folder,'effect-raid.mp3'),'not audio at all'.repeat(60))
  await assert.rejects(buildPack(folder,output),/not an MP3/)
})

test('loops fade out before they stop, and each family follows its own slider',async t=>{
  const {ctx,state,saved}=theater(t)
  state.attach(ctx);state.start()
  await settle()
  state.surround({fire:{level:.8,pan:-.4}})
  const fire=ctx.sources.at(-1)
  assert.equal(fire.output.output.pan.value,-.4)
  state.surround({})
  assert.equal(fire.output.gain.value,0)
  assert.ok(!fire.stopAt)
  ctx.currentTime+=5
  state.surround({})
  assert.ok(fire.stopAt)
  assert.deepEqual(state.stats().beds,[])
  state.adjust('ambience',0)
  state.surround({fire:{level:1}})
  assert.deepEqual(state.stats().beds,[])
  state.adjust('effects',0)
  const count=ctx.sources.length
  state.impact('hit',0,1);assert.equal(state.play('hammer'),false)
  assert.equal(ctx.sources.length,count)
  assert.deepEqual([saved.ambience,saved.effects],[0,0])
  assert.equal(state.volume('music'),35)
})

test('a phone call or a locked screen leaves no backlog of battle noise',async t=>{
  const {ctx,state}=theater(t)
  state.attach(ctx);state.start()
  await settle()
  const count=ctx.sources.length
  ctx.state='interrupted'
  for(let i=0;i<50;i++){state.impact('stone',0,1);state.surround({wind:{level:1}});state.play('hammer')}
  assert.equal(ctx.sources.length,count)
  ctx.state='running'
  state.impact('stone',0,1)
  assert.equal(playing(ctx).length,2,'one throw and one landing')
})

const recorder=()=>{
  const log=[]
  return {log,sound:{
    play:(name,at)=>{log.push([name,at]);return true},
    impact:(type,pan,size,at)=>{log.push(['impact '+type,{pan,...at}])},
    signal:name=>{log.push(['signal '+name]);return true},
    surround:levels=>{log.push(['surround',levels])},update(){}
  }}
}
// A flat view of twenty by twenty tiles.
const view=(x,y,zoom=1)=>({camera:{x,y,zoom},size:()=>({clientWidth:1000,clientHeight:1000}),
  screen:(a,b)=>({x:500+(a-x)*50,y:500+(b-y)*50})})
const field=(entities,fx=[])=>({tick:50,fx,entities,ids:Object.fromEntries(entities.map(e=>[e.id,e])),
  tiles:Array(6400).fill('grass'),players:[{dead:false,faction:'mooks'},{dead:false,faction:'burd'}]})
const thing=(id,type,x,y,more)=>({id,p:0,type,x,y,hp:100,maxHp:100,progress:1,hit:-100,hurt:-100,...more})
const listen=(g,world,sound)=>createEarshot({g,pid:0,world,sound,clanSound(){},sfx(){},clans})

test('buildings crash by size, walls crumble, and a cancelled foundation is silent',()=>{
  const names=type=>{
    const {log,sound}=recorder(),e=thing(1,type,40,40),g=field([e]),ears=listen(g,view(40,40),sound),fog=new Uint8Array(6400).fill(2)
    ears.tick(fog)
    g.tick++;e.hp=0;e.hurt=g.tick
    g.entities=[];g.ids={};g.fx=[{type:'death',eType:type,p:0,x:40,y:40,tick:g.tick}]
    ears.tick(fog)
    return log.filter(([n])=>n!=='surround'&&n!=='birds').map(([n])=>n)
  }
  assert.deepEqual(names('keep'),['collapse-large'])
  assert.deepEqual(names('house'),['collapse'])
  assert.deepEqual(names('wall'),['crumble'])
  const {log,sound}=recorder(),site=thing(1,'barracks',40,40,{progress:.1}),g=field([site]),ears=listen(g,view(40,40),sound),fog=new Uint8Array(6400).fill(2)
  ears.tick(fog)
  site.hp=0;g.entities=[];g.tick++
  g.fx=[{type:'death',eType:'barracks',p:0,x:40,y:40,tick:g.tick}]
  ears.tick(fog)
  assert.ok(!log.some(([n])=>/coll|crumb/.test(n)))
})

test('villagers are heard on the beat of their work, two at a time and only on screen',()=>{
  const {log,sound}=recorder(),crew=[],fog=new Uint8Array(6400).fill(2)
  for(let i=0;i<9;i++)crew.push(thing(i+1,'worker',36+i,40,{hit:50,order:{kind:'gather',resource:'gold',target:99}}))
  crew.push(thing(20,'worker',70,40,{hit:50,order:{kind:'build',target:98}}),thing(21,'worker',40,41,{hit:49,order:{kind:'build',target:98}}))
  const g=field(crew),ears=listen(g,view(40,40),sound)
  ears.tick(fog)
  const work=log.filter(([n])=>['pick','hammer','chop','harvest'].includes(n))
  assert.deepEqual(work.map(([n])=>n),['pick','pick'])
  assert.ok(work.every(([,at])=>at.gain>.4&&Math.abs(at.pan)<.2),'the nearest ones')
})

test('a burning building crackles from its own side, and a fight in the fog stays secret',()=>{
  const {log,sound}=recorder(),fog=new Uint8Array(6400).fill(2)
  const fire=thing(1,'house',34,40,{hp:20}),smoke=thing(2,'house',46,40,{hp:60}),g=field([fire,smoke])
  g.tick=51
  listen(g,view(40,40),sound).tick(fog)
  const [,levels]=log.find(([n])=>n==='surround')
  assert.ok(levels.fire.level>.2&&levels.fire.pan<-.3)
  assert.equal(levels.crowd,undefined)
  const hidden=recorder(),h=field([],[{type:'hit',eType:'spear',p:1,x:41,y:40,tick:50},{type:'hit',eType:'spear',p:0,x:39,y:40,tick:50}])
  fog.fill(1)
  listen(h,view(40,40),hidden.sound).tick(fog)
  assert.equal(hidden.log.filter(([n])=>n.startsWith('impact')).length,1,'only our own blow')
})

test('distance, zoom and the edge of the screen shape every blow',()=>{
  const fog=new Uint8Array(6400).fill(2)
  const blow=(x,zoom=1)=>{
    const {log,sound}=recorder()
    listen(field([],[{type:'hit',eType:'spear',p:0,x,y:40,tick:50}]),view(40,40,zoom),sound).tick(fog)
    return log.find(([n])=>n.startsWith('impact'))?.[1]
  }
  const center=blow(40),side=blow(48),beyond=blow(54),gone=blow(66)
  assert.ok(center.gain>side.gain&&side.gain>beyond.gain&&beyond.gain>0)
  assert.equal(center.pan,0)
  assert.ok(side.pan>.5&&beyond.far&&!side.far)
  assert.equal(gone,undefined)
  assert.ok(blow(40,.5).gain<center.gain*.8)
})

test('listening to a match never changes it',()=>{
  const staged=()=>{
    const g=createGame({seed:11,map:'river',players:[{faction:'mooks'},{faction:'burd'}]}),home=g.starts[0]
    const army=[[],[]]
    for(let i=0;i<24;i++)for(const p of [0,1])
      army[p].push(place(g,['spear','archer','rider','siege'][i%4],p,home.x+(p?8:3)+i%5*.6,home.y+3+Math.floor(i/5)*.7).id)
    updateSight(g)
    command(g,0,{kind:'attackMove',ids:army[0],x:home.x+9,y:home.y+4})
    command(g,1,{kind:'attackMove',ids:army[1],x:home.x+1,y:home.y+2})
    return {g,home}
  }
  const {g:heard,home}=staged(),{g:unheard}=staged(),{log,sound}=recorder()
  const ears=createEarshot({g:heard,pid:0,world:view(home.x+5,home.y+3),sound,clanSound(){},sfx(){},clans})
  for(let i=0;i<240;i++){
    tick(heard);tick(unheard)
    ears.tick(heard.masks[0])
    ears.alarm(home,4)
  }
  assert.ok(log.filter(([n])=>n.startsWith('impact')).length>40,'there was something to hear')
  assert.equal(log.filter(([n])=>n==='signal raid').length,1,'one horn in twenty-four seconds')
  assert.equal(JSON.stringify(heard),JSON.stringify(unheard))
})
