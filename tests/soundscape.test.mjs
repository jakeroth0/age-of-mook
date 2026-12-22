import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import { handler } from '../offline/server.mjs'
import { createSoundscape, replyTo, fetchPCM } from '../public/game/soundscape.js'

const files = {}
for (const name of ['peace','battle','voices','war']) {
  files['/audio/'+name+'.pcm'] = await readFile(new URL('../public/audio/'+name+'.pcm',import.meta.url))
}
const nextTurn = () => new Promise(resolve=>setImmediate(resolve))
// What is left of a sound once it has passed every fader on the desk.
const reaches = source=>{
  let level=1
  for(let node=source.output;node;node=node.output)level*=node.gain?.value??1
  return +level.toFixed(6)
}
const load = async url=>Uint8Array.from(files[url]).buffer
const bank = (options={}) => {
  const saved = options.saved || {}
  return createSoundscape({read:(k,d)=>saved[k]??d,save:(k,v)=>{saved[k]=v},load:options.load||load})
}

// Observe Web Audio scheduling without an audio device, timer or DOM.
function context(){
  return {
    currentTime:13, destination:{}, sources:[],
    createBuffer(channels,length,rate) {
      assert.equal(channels,1)
      assert.equal(rate,22050)
      const data = new Float32Array(length)
      return {data,getChannelData:()=>data}
    },
    createBufferSource(){
      const source={
        connect(gain){this.output=gain},
        start(...args){this.startArgs=args},
        stop(){this.stopped=true}
      }
      this.sources.push(source)
      return source
    },
    createGain(){
      return {
        connect(to){this.output=to},disconnect(){this.disconnected=true},
        gain:{setTargetAtTime(value,at,time){this.value=value;this.at=at;this.time=time}}
      }
    }
  }
}

test('the four real PCM banks have the expected length and serve identical bytes offline and on LAN',async()=>{
  const serve=handler(fileURLToPath(new URL('../public',import.meta.url)))
  for(const [url,raw] of Object.entries(files)){
    assert.equal(raw.length,(url.endsWith('voices.pcm')?48:url.endsWith('war.pcm')?21:32)*44100)
    const data='data:application/octet-stream;base64,'+raw.toString('base64')
    assert.deepEqual(Buffer.from(await fetchPCM(data)),raw)
    let status,headers,result
    await serve({method:'GET',url},{setHeader(){},writeHead(code,h){status=code;headers=h},end(b){result=b}})
    assert.equal(status,200)
    assert.equal(headers['Content-Type'],'application/octet-stream')
    assert.deepEqual(result,raw)
  }
})

test('music stays synchronized across combat, cooldown, visibility and independent volume changes',async()=>{
  const saved={music:'bad',voices:'90'}, state=bank({saved}), ctx=context()
  state.attach(ctx)
  assert.equal(ctx.sources.length,0)
  state.start()
  await nextTurn()
  assert.equal(ctx.sources.length,2)
  const [a,b]=ctx.sources
  assert.equal(a.loop,true)
  assert.equal(b.loop,true)
  assert.deepEqual(a.startArgs,b.startArgs)
  assert.ok(a.startArgs[0]>ctx.currentTime)
  assert.equal(a.buffer.data.length,32*22050)
  assert.equal(a.buffer.data[11213],files['/audio/peace.pcm'].readInt16LE(11213*2)/32768)
  const mix=()=>[reaches(a),reaches(b)]
  assert.deepEqual(mix(),[.35,0])
  state.update(12,true)
  assert.deepEqual(mix(),[0,.35])
  state.update(60,true)
  state.update(129,false)
  assert.deepEqual(mix(),[0,.35])
  state.adjust('music',52)
  assert.deepEqual(mix(),[0,.52])
  state.update(130,false)
  assert.deepEqual(mix(),[.52,0])
  state.hide(true)
  state.say('scout')
  assert.deepEqual(mix(),[0,0])
  state.hide(false)
  assert.deepEqual(mix(),[.52,0])
  assert.equal(ctx.sources.length,2)
  state.stop()
  assert.ok(ctx.sources.every(s=>s.stopped&&s.output.disconnected))
  assert.equal(bank({saved}).volume('music'),52)
  assert.equal(bank({saved}).volume('voices'),90)
})

test('all eight unit classes use 3 actions and 2 alternating voiced variations, one second per slot',async()=>{
  const ctx=context(), state=bank()
  state.attach(ctx)
  state.start()
  await nextTurn()
  let slot=0
  for(const role of ['worker','scout','spear','archer','rider','siege','monk','trader']){
    for(const action of [0,1,2])for(let n=0;n<2;n++){
      state.say(role,action)
      const last=ctx.sources.at(-1)
      assert.deepEqual(last.startArgs,[ctx.currentTime,slot,1])
      const clip=last.buffer.data.subarray(slot*22050,(slot+1)*22050)
      assert.ok(clip.some(x=>Math.abs(x)>.05))
      last.onended()
      ctx.currentTime++
      slot++
    }
  }
  state.say('worker',0)
  assert.equal(ctx.sources.at(-1).startArgs[1],0)
  state.stop()
})

test('only the latest order waits behind an active line, muting cancels it, and replay starts cleanly',async()=>{
  const ctx=context(), state=bank()
  state.attach(ctx)
  state.start()
  await nextTurn()
  state.say('worker')
  state.say('scout',1)
  state.say('rider',2)
  assert.equal(ctx.sources.length,3)
  ctx.sources[2].onended()
  assert.equal(ctx.sources.length,4)
  assert.equal(ctx.sources[3].startArgs[1],28)
  state.say('worker',2)
  state.adjust('voices',0)
  assert.ok(ctx.sources[3].stopped)
  assert.equal(ctx.sources[3].onended,null)
  assert.equal(reaches(ctx.sources[0]),.35)
  state.say('worker')
  assert.equal(ctx.sources.length,4)
  state.attach(null)
  assert.ok(ctx.sources[0].stopped&&ctx.sources[1].stopped)
  state.adjust('voices',75)
  const other=context()
  state.attach(other)
  state.say('trader')
  assert.equal(other.sources.length,3)
  assert.ok(Math.abs(reaches(other.sources[2])-.75*1.05)<1e-6)
  state.stop()
  assert.ok(other.sources.every(s=>s.stopped))
})

test('exiting while loading, offline failures, and malformed PCM do not start stray audio',async()=>{
  const ctx=context(), state=bank()
  state.attach(ctx)
  state.start()
  state.say('monk')
  state.stop()
  await nextTurn()
  assert.equal(ctx.sources.length,0)
  const missing=bank({load:async name=>{
    if(name.endsWith('voices.pcm'))throw Error('Offline')
    return new ArrayBuffer(0)
  }})
  missing.attach(ctx)
  missing.start()
  await nextTurn()
  missing.say('monk')
  assert.equal(ctx.sources.length,0)
})

test('worker, monk and trade jobs speak for mixed groups, while combat and movement choose a suitable responder',()=>{
  const squad=['archer','monk','worker','trader'].map(type=>({type,p:0}))
  const act=(kind,type,p=-1,list=squad)=>replyTo({kind},{type,p},list)
  assert.deepEqual(act('build'),['worker',2])
  assert.deepEqual(act('target','wood'),['worker',2])
  assert.deepEqual(act('target','relic'),['monk',2])
  assert.deepEqual(act('target','post'),['trader',2])
  assert.deepEqual(act('target','market',2,[squad[3]]),['trader',2])
  assert.deepEqual(act('target','market',1),['archer',2])
  assert.deepEqual(act('attackMove'),['archer',2])
  assert.deepEqual(act('move'),['archer',1])
  assert.deepEqual(act('patrol'),['archer',1])
  assert.equal(act('train'),undefined)
})

test('a massed volley triggers one effect per weapon family, and hidden or muted battles stay quiet',async()=>{
  const state=bank(), ctx=context()
  state.attach(ctx)
  state.start()
  await nextTurn()
  for(let i=0;i<1200;i++)state.impact('arrow')
  assert.equal(ctx.sources.length,3)
  for(const effect of ['hit','golf','stone','round','bagel','boulder','death'])state.impact(effect)
  assert.equal(ctx.sources.length,6)
  for(const s of ctx.sources.slice(2))assert.ok(s.buffer.data.some(x=>Math.abs(x)>.02))
  ctx.currentTime++
  state.impact('arrow')
  assert.equal(ctx.sources.length,7)
  state.hide(true)
  state.impact('arrow')
  state.attach(null)
  state.impact('stone')
  assert.equal(ctx.sources.length,7)
})

test('the three magic schools, Quakehorn and Davis use distinct, bounded clips on the clan bus',async()=>{
  const {playClanSound}=await import('../public/game/clansound.js')
  const ctx=context()
  ctx.createWaveShaper=()=>({connect(){}})
  ctx.createBuffer=(_,n,rate)=>{
    assert.equal(rate,32000)
    const data=new Float32Array(n)
    return {data,getChannelData:()=>data}
  }
  for(const key of ['emberRune','groveRune','frostRune','faultfire','faultfire','davis','golf','golf'])playClanSound(ctx,key)
  const clips=ctx.sources.map(s=>s.buffer.data)
  assert.equal(new Set(clips).size,6)
  assert.equal(clips[3],clips[4])
  assert.equal(clips[6],clips[7])
  assert.ok(clips[5].length>clips[6].length)
  for(const pcm of clips){
    assert.ok(pcm.every(v=>Math.abs(v)<.7))
    assert.ok(pcm.some(v=>Math.abs(v)>.03))
    assert.equal(pcm.at(-1),0)
  }
})

test('battlefield voices require a company, obey voice mute, and pan with the fighters',async()=>{
  const state=bank(),ctx=context(),pans=[]
  ctx.createStereoPanner=()=>{const p={pan:{},connect(to){this.output=to},disconnect(){}};pans.push(p);return p}
  state.attach(ctx);state.start();await nextTurn()
  state.impact('rider',-.7,1)
  assert.equal(ctx.sources.length,4)
  assert.equal(pans[0].pan.value,-.7)
  state.impact('hit',-.6,2)
  const choir=ctx.sources[4]
  assert.deepEqual(choir.startArgs,[13,15,2])
  assert.ok(Math.abs(pans[2].pan.value+.3)<1e-4)
  state.adjust('voices',0)
  assert.equal(reaches(choir),0)
  ctx.currentTime=17
  state.impact('hit',.7,180)
  assert.equal(ctx.sources.length,6)
  assert.equal(ctx.sources.at(-1).startArgs[1],1)
  assert.equal(pans.at(-1).pan.value,.7)
  state.stop()
})
