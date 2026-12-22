import {test} from 'node:test'
import assert from 'node:assert/strict'
import {clips} from '../public/game/audio-pack.js'
import {clipUrl,createSoundscape} from '../public/game/soundscape.js'
import {recordings} from '../public/game/recordings.js'
import {playTaunt,stopTaunts} from '../public/game/taunts.js'

// Tiny stand-ins carry a numeric take ID to the fake decoder. No audio
// device, external files or network service is involved.
const data=id=>'data:audio/mpeg;base64,'+btoa(String.fromCharCode(id))
const loaded=()=>new Promise(resolve=>setImmediate(resolve))
// What is left of a sound once it has passed every fader on the desk.
const reaches=source=>{
  let level=1
  for(let node=source.output;node;node=node.output)level*=node.gain?.value??1
  return +level.toFixed(6)
}

function pack(t,items){
  const old={...clips}
  for(const key of Object.keys(clips))delete clips[key]
  Object.assign(clips,items)
  t.after(()=>{
    for(const key of Object.keys(clips))delete clips[key]
    Object.assign(clips,old)
  })
}

function mixer(t,available=false){
  const sources=[],loads=[]
  const context={
    currentTime:4,destination:{},
    async decodeAudioData(buffer){
      const id=new Uint8Array(buffer)[0]
      if(!id)throw Error('Bad recording')
      return {id}
    },
    createBuffer(_,n){return {getChannelData:()=>new Float32Array(n)}},
    createBufferSource(){
      const node={connect(gain){this.output=gain},start(...args){this.startAt=args},stop(){this.stopped=true}}
      sources.push(node)
      return node
    },
    createGain(){
      return {connect(to){this.output=to},disconnect(){},gain:{setTargetAtTime(v){this.value=v}}}
    }
  }
  const state=createSoundscape({
    read:(_,fallback)=>fallback,save(){},load:async key=>{
      loads.push(key)
      if(!available)throw Error('No PCM bank')
      const duration=key.endsWith('voices.pcm')?48:key.endsWith('war.pcm')?21:32
      return new ArrayBuffer(duration*44100)
    }
  })
  state.attach(context)
  state.start()
  t.after(()=>state.stop())
  return {state,sources,loads,context}
}

test('music independently falls back from a broken recording and still crossfades, hides and mutes',async t=>{
  pack(t,{'music-peace':data(1),'music-battle':data(0),'unit-worker-1':'https://invalid.example/no.mp3'})
  assert.equal(clipUrl('unit-worker-1'),null)
  const {state,sources,loads}=mixer(t,true)
  await loaded()
  const [peace,battle]=sources
  assert.equal(peace.buffer.id,1)
  assert.equal(battle.buffer.id,undefined)
  assert.deepEqual(peace.startAt,battle.startAt)
  assert.ok(peace.loop&&battle.loop)
  // Each bank asks for its MP3 first and falls back to the plain PCM file.
  assert.deepEqual(loads.sort(),['battle.mp3','battle.pcm','foley.mp3','voices.mp3','voices.pcm','war.pcm'].map(f=>'/audio/'+f))
  const gains=()=>[reaches(peace),reaches(battle)]
  assert.deepEqual(gains(),[.35,0])
  state.update(12,true)
  assert.deepEqual(gains(),[0,.35])
  state.hide(true)
  assert.deepEqual(gains(),[0,0])
  state.hide(false)
  state.adjust('music',25)
  state.update(82,false)
  assert.deepEqual(gains(),[.25,0])
  state.say('worker',1)
  assert.deepEqual(sources.at(-1).startAt,[4,2,1])
})

test('both optional soundtracks, 24 complete unit takes and all six effects work even without PCM',async t=>{
  const roles=['worker','scout','spear','archer','rider','siege','monk','trader']
  const effects={clash:'hit',bow:'arrow',shot:'round',boom:'stone',hooves:'scout',company:'hit'}
  const media={'music-peace':data(31),'music-battle':data(32)}
  for(const [i,role] of roles.entries())for(let n=0;n<3;n++)media['unit-'+role+'-'+n]=data(3*i+n+1)
  Object.keys(effects).forEach((key,i)=>{media['effect-'+key]=data(40+i)})
  pack(t,media)
  const {state,sources,context}=mixer(t)
  await loaded()
  assert.deepEqual(sources.map(s=>s.buffer.id),[31,32])
  state.update(10,true)
  assert.equal(reaches(sources[1]),.35)
  state.adjust('voices',55)
  const line=.55*1.05
  for(const [i,role] of roles.entries())for(let n=0;n<3;n++){
    state.say(role,n)
    const node=sources.at(-1)
    assert.equal(node.buffer.id,3*i+n+1)
    assert.deepEqual(node.startAt,[context.currentTime])
    assert.ok(Math.abs(reaches(node)-line)<1e-6)
    node.onended()
  }
  Object.entries(effects).forEach(([key,type],i)=>{
    context.currentTime+=4
    state.impact(type,0,key==='company'?3:0)
    assert.equal(sources.at(-1).buffer.id,40+i)
    assert.deepEqual(sources.at(-1).startAt,[context.currentTime])
  })
  state.adjust('voices',0)
  assert.equal(reaches(sources.at(-1)),0)
  const count=sources.length
  state.say('worker')
  state.hide(true)
  state.impact('arrow')
  assert.equal(sources.length,count)
})

test('a recorded taunt respects volume, cancellation and local speech fallback',async t=>{
  pack(t,{'taunt-112':data(112),'taunt-7':data(7),'taunt-1':'file:///invalid.mp3'})
  const spoken=[],played=[]
  class Audio{
    constructor(url){this.url=url;played.push(this)}
    play(){return Promise.resolve()}
    pause(){this.paused=true}
  }
  await recordings()
  const mocks={Audio,SpeechSynthesisUtterance:class{constructor(text){this.text=text}},
    speechSynthesis:{getVoices:()=>[{lang:'en',localService:true}],speak:t=>spoken.push(t),cancel(){}}}
  for(const [key,value] of Object.entries(mocks)){
    const previous=Object.getOwnPropertyDescriptor(globalThis,key)
    Object.defineProperty(globalThis,key,{value,configurable:true})
    t.after(()=>{if(previous)Object.defineProperty(globalThis,key,previous);else delete globalThis[key]})
  }
  assert.equal(playTaunt(112,0),false)
  assert.equal(playTaunt(112,.42),true)
  assert.equal(played[0].url,data(112))
  assert.equal(played[0].volume,.42)
  const stale=played[0].onerror
  playTaunt(7)
  assert.ok(played[0].paused)
  stale()
  assert.equal(spoken.length,0)
  stopTaunts()
  assert.ok(played[1].paused)
  playTaunt(112,.5)
  played[2].onerror()
  assert.equal(spoken.length,1)
  assert.equal(spoken[0].volume,.5)
  playTaunt(1)
  assert.equal(played.length,3)
  assert.equal(spoken.length,2)
  stopTaunts()
})
