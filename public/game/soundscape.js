// This mixer is local to the player. It does not draw from the game RNG or
// change simulation state, even when a track is unavailable.
const files = {
  peace:'/audio/peace.pcm',
  battle:'/audio/battle.pcm',
  voices:'/audio/voices.pcm'
}
const rate = 22050
const units = ['worker','scout','spear','archer','rider','siege','monk','trader']

export async function fetchPCM(url) {
  // The skirmish bundle embeds data URLs. Decode them directly on file://
  // so no fetch, HTTP server or network permission is needed there.
  if (url.startsWith('data:')) {
    const data = atob(url.slice(url.indexOf(',') + 1))
    const bytes = new Uint8Array(data.length)
    for (let i=0;i<data.length;i++) bytes[i] = data.charCodeAt(i)
    return bytes.buffer
  }
  const response = await fetch(url)
  if (!response.ok) throw Error('Missing game audio')
  return response.arrayBuffer()
}

function decode(ctx,name,bytes) {
  const frames = (name==='voices' ? 48 : 32) * rate
  if (bytes.byteLength !== frames*2) throw Error('Invalid '+name+' audio length')
  const pcm = new DataView(bytes)
  const buffer = ctx.createBuffer(1,frames,rate)
  const samples = buffer.getChannelData(0)
  for (let i=0;i<frames;i++) samples[i] = pcm.getInt16(2*i,true)/32768
  return buffer
}

// Short percussive cues are generated once, then shared by all units.
// A fixed local noise stream keeps audio independent of simulation state.
const weapons = {hit:'clash',arrow:'bow',round:'shot',stone:'boom',bagel:'boom',boulder:'boom'}
const interval = {clash:.32,bow:.32,shot:.45,boom:.72}
function synth(ctx,key) {
  const duration = key==='boom' ? .56 : .23
  const buffer = ctx.createBuffer(1,Math.round(duration*rate),rate)
  const data = buffer.getChannelData(0)
  let seed = 1251, low = 0
  for (let i=0;i<data.length;i++) {
    seed = (Math.imul(seed,1664525)+1013904223)>>>0
    const t=i/rate, noise=seed/2147483648-1
    const tone=hz=>Math.sin(2*Math.PI*t*hz)
    low+=(noise-low)*.14
    const transient=noise*Math.exp(-65*t)
    const wave = key==='boom' ? (tone(99-59*t)+low*4)*Math.exp(-9*t)+transient
      : key==='clash' ? (tone(1160)+.62*tone(1722)+.62*tone(3165))*Math.exp(-23*t)+transient*2
      : key==='shot' ? (3*noise+tone(440-390*t))*Math.exp(-31*t)
      : (tone(760+1900*t)+2*low)*Math.exp(-19*t)
    data[i] = wave*(key==='boom'?.104:key==='bow'?.047:.069)*Math.min(1,t*500,(data.length-1-i)/180)
  }
  return buffer
}

// Only the unit actually responding to a group order should speak.
export function replyTo(cmd,target,list) {
  if (!list.length) return
  if (cmd.kind==='target'||cmd.kind==='build') {
    const deposit = ['keep','monastery'].includes(target?.type)&&list.some(u=>u.carrying&&u.p===target.p)
    const job = cmd.kind==='build' ? 'worker'
      : target?.type==='relic'||deposit ? 'monk'
      : target?.type==='post'||target?.type==='market'&&list.every(u=>u.type==='trader') ? 'trader'
      : target?.p<0||target?.p===list[0].p ? 'worker' : null
    const speaker = job ? list.find(u=>u.type===job) : list.find(u=>u.type!=='monk'&&u.type!=='trader')
    if (speaker) return [speaker.type,2]
  } else if (cmd.kind==='attackMove') {
    const speaker=list.find(u=>u.type!=='monk'&&u.type!=='trader')
    return speaker ? [speaker.type,2] : [list[0].type,1]
  } else if (['move','patrol','hold','stop'].includes(cmd.kind)) return [list[0].type,1]
}

export function createSoundscape({read,save,load=fetchPCM}) {
  const level = (key,initial)=>{
    const n = Number(read(key,initial))
    return Number.isFinite(n)&&n>=0&&n<=100 ? Math.round(n) : initial
  }
  const volume = {music:level('music',35),voices:level('voices',80)}
  const buffers = {}, waiting = {}, hits = new Map()
  const variants = new Uint8Array(units.length*3)
  let ctx, active=false, hidden=false, battle=false, until=0
  let tracks, voice, pending

  function stopVoice() {
    pending = null
    if (!voice) return
    voice.source.onended = null
    voice.source.stop()
    voice.gain.disconnect()
    voice = null
  }
  function endCues() {
    stopVoice()
    for (const {source,gain} of hits.values()) {
      source.stop()
      gain.disconnect()
    }
    hits.clear()
  }
  function silence() {
    endCues()
    if (!tracks) return
    for (const {source,gain} of tracks) {
      source.stop()
      gain.disconnect()
    }
    tracks = null
  }
  function mix(time) {
    if (!tracks) return
    const amount = hidden ? 0 : volume.music/100
    tracks[0].gain.gain.setTargetAtTime(battle ? 0 : amount,ctx.currentTime,time)
    tracks[1].gain.gain.setTargetAtTime(battle ? amount : 0,ctx.currentTime,time)
  }
  function channel(buffer,amount) {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = amount
    source.connect(gain)
    gain.connect(ctx.destination)
    return {source,gain}
  }
  function playReply() {
    if (!pending||voice||!ctx||!active||hidden||!buffers.voices||!volume.voices) return
    const {index,time} = pending
    pending = null
    if (ctx.currentTime-time>1.25) return
    const offset = index*2 + variants[index]
    variants[index] ^= 1
    const line = channel(buffers.voices, volume.voices/100)
    voice = line
    line.source.onended = ()=>{
      line.gain.disconnect()
      if (voice!==line) return
      voice = null
      playReply()
    }
    // One second per line. Limit the playback window to a single slot.
    line.source.start(ctx.currentTime,offset,1)
  }
  function ready() {
    if (!ctx||!active||hidden) return
    if (!tracks&&buffers.peace&&buffers.battle&&volume.music) {
      tracks = [channel(buffers.peace,0),channel(buffers.battle,0)]
      const start = ctx.currentTime + .035
      for (const {source} of tracks) {
        source.loop = true
        source.start(start)
      }
      mix(.3)
    }
    playReply()
  }
  function loadBank(name) {
    if (buffers[name]||waiting[name]) return
    const owner = ctx
    waiting[name] = load(files[name]).then(bytes=>{
      buffers[name] = decode(owner,name,bytes)
      ready()
    }).catch(()=>{}).finally(()=>{delete waiting[name]})
  }
  function prepare() {
    if (!ctx||!active||hidden) return
    if (volume.voices) loadBank('voices')
    if (volume.music) {loadBank('peace');loadBank('battle')}
    ready()
  }

  return {
    attach(context) {
      if (ctx===context) return
      silence()
      ctx=context
      prepare()
    },
    start() {
      active=true
      battle=false
      until=0
      prepare()
    },
    stop() {
      active=false
      silence()
    },
    hide(value) {
      hidden=value
      if (hidden) endCues()
      else prepare()
      mix(.04)
    },
    volume:key=>volume[key],
    adjust(key,n) {
      if (!Object.hasOwn(volume,key)||!Number.isFinite(n)) return
      volume[key] = Math.round(Math.max(0,Math.min(100,n)))
      save(key,volume[key])
      if (key==='music') mix(.035)
      else if (!volume.voices) stopVoice()
      else if (voice) voice.gain.gain.setTargetAtTime(volume.voices/100,ctx.currentTime,.035)
      prepare()
    },
    update(tick,fighting) {
      // Avoid switching back to the peaceful track between every volley.
      if (fighting) until=tick+70
      if (battle===(tick<until)) return
      battle=tick<until
      mix(battle ? .52 : 1.1)
    },
    impact(type) {
      if (!ctx||!active||hidden||!Object.hasOwn(weapons,type)) return
      const key=weapons[type], now=ctx.currentTime
      if (now<(hits.get(key)?.next??0)) return
      buffers[key]??=synth(ctx,key)
      const cue=channel(buffers[key],1)
      cue.next=now+interval[key]
      hits.set(key,cue)
      cue.source.onended=()=>cue.gain.disconnect()
      cue.source.start()
    },
    say(type,action=0) {
      const unit=units.indexOf(type)
      if (!active||hidden||!ctx||!volume.voices||unit<0||![0,1,2].includes(action)) return
      // Only retain the most recent acknowledgement during a burst of clicks.
      pending={index:unit*3+action,time:ctx.currentTime}
      playReply()
    }
  }
}
