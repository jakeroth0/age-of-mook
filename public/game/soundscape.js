// This mixer is local to the player. It does not draw from the game RNG or
// change simulation state, even when a track is unavailable.
import {clips} from './audio-pack.js'

// Never resolve an optional recording as a file path or network request.
export function clipUrl(key) {
  const url=clips[key]
  return typeof url==='string'&&/^data:audio\/(?:mpeg|mp3);base64,/.test(url)?url:null
}

// Match the attack level of one-shot recordings before the normal distance,
// voice and effect controls. Preserve the balance across stereo channels.
export function balanceEffect(buffer) {
  if(!buffer?.numberOfChannels)return
  const data=Array.from({length:buffer.numberOfChannels},(_,i)=>buffer.getChannelData(i))
  let peak=0,energy=0
  for(const channel of data)for(const v of channel){
    peak=Math.max(peak,Math.abs(v))
    energy+=v*v
  }
  if(peak<.001)return
  const rms=Math.sqrt(energy/(data.length*buffer.length))
  const gain=Math.min(42,.78/peak,.088/rms)
  for(const channel of data)for(let i=0;i<channel.length;i++)channel[i]*=gain
}

const files = {
  peace:'/audio/peace.pcm',
  battle:'/audio/battle.pcm',
  war:'/audio/war.pcm',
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
  const frames = (name==='voices' ? 48 : name==='war' ? 21 : 32) * rate
  if (bytes.byteLength !== frames*2) throw Error('Invalid '+name+' audio length')
  const pcm = new DataView(bytes)
  const buffer = ctx.createBuffer(1,frames,rate)
  const samples = buffer.getChannelData(0)
  for (let i=0;i<frames;i++) samples[i] = pcm.getInt16(2*i,true)/32768
  return buffer
}

// Three alternating takes per family in war.pcm. The response from the
// whole company uses longer clips and the same mute as individual voices.
// [offset in seconds, length, minimum gap in seconds, trim]
export const warClips={
  clash:[0,1,.31,.65],bow:[3,1,.42,.46],shot:[6,1,.5,.62],
  boom:[9,1,.82,.53],hooves:[12,1,.76,.46],company:[15,2,3,.34]
}
const weapons={
  hit:'clash',spear:'clash',ram:'clash',rope:'clash',guard:'clash',
  arrow:'bow',archer:'bow',crossbow:'bow',disc:'bow',pulse:'bow',note:'bow',
  round:'shot',stone:'boom',siege:'boom',bagel:'boom',boulder:'boom',golf:'boom',
  faultfire:'boom',crag:'boom',cookie:'boom',rider:'hooves',scout:'hooves',charge:'hooves'
}

// The capture tool and battle view use the same scheduling code. Only visible
// events enter here. Timing uses the audio clock and never modifies game RNG.
export function warDirector(){
  let until=0,size=0
  const next=new Map(), takes=new Map()
  return (now,type,pan,count,emit)=>{
    if(!Object.hasOwn(weapons,type))return
    function play(key,position){
      const [base,duration,delay,trim]=warClips[key]
      if(now<(next.get(key)??0))return
      const n=takes.get(key)||0
      next.set(key,now+delay)
      takes.set(key,(n+1)%3)
      emit(key,base+duration*n,duration,trim,position)
    }
    const at=Math.min(.8,Math.max(-.8,pan))
    play(weapons[type],at)
    if(type==='rider'||type==='charge')play('clash',at*.82)
    if(now>=until){size=0;until=now+.75}
    size+=count
    if(size>=3)play('company',at*.5)
  }
}

const speakingRole=u=>u.variant==='planeswalker'?u.variant:u.type

// A route can contain many Shift-clicks. Acknowledge its first order, then
// let the quiet placement sounds confirm the remaining points.
export function routeReplies(){
  let previous='',held=false
  function response(cmd,target,units){
    const next=replyTo(cmd,target,units)
    if(!next)return
    const key=cmd.ids.join(',')+'/'+next.join('/')
    if(cmd.append&&previous===key&&held)return
    previous=key
    held=true
    return next
  }
  response.release=()=>{held=false}
  return response
}

// Playback order is local to this client. If recordings arrive after launch,
// the next acknowledgement uses them without restarting the match.
export function takeSelector(hasClip){
  const turns=new Map()
  return (type,action)=>{
    const stem='unit-'+type+'-'+action
    const choices=hasClip(stem)?[stem]:[]
    for(let i=1;i<=8;i++){
      const key=stem+'-'+i
      if(hasClip(key))choices.push(key)
    }
    if(!choices.length)return stem
    const turn=turns.get(stem)||0
    turns.set(stem,turn+1)
    return choices[turn%choices.length]
  }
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
    if (speaker) return [speakingRole(speaker),2]
  } else if (cmd.kind==='attackMove') {
    const speaker=list.find(u=>u.type!=='monk'&&u.type!=='trader')
    return speaker ? [speakingRole(speaker),2] : [speakingRole(list[0]),1]
  } else if (['move','patrol','hold','stop'].includes(cmd.kind)) return [speakingRole(list[0]),1]
}

export function createSoundscape({read,save,load=fetchPCM}) {
  const level = (key,initial)=>{
    const n = Number(read(key,initial))
    return Number.isFinite(n)&&n>=0&&n<=100 ? Math.round(n) : initial
  }
  const volume = {music:level('music',35),voices:level('voices',80)}
  const buffers = {}, waiting = {}, hits = new Map()
  const chooseTake=takeSelector(clipUrl)
  const variants = new Uint8Array(units.length*3)
  let ctx, active=false, hidden=false, battle=false, until=0
  let tracks, voice, pending, direct=warDirector()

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
    for (const {source,gain,panner} of hits.values()) {
      source.stop()
      gain.disconnect()
      panner?.disconnect()
    }
    hits.clear()
    direct=warDirector()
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
  function channel(buffer,amount,pan) {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = amount
    source.connect(gain)
    const panner=pan!==undefined&&ctx.createStereoPanner?.()
    if(panner){
      panner.pan.value=pan
      gain.connect(panner)
      panner.connect(ctx.destination)
    }else gain.connect(ctx.destination)
    return {source,gain,panner:panner||undefined}
  }
  function playReply() {
    if (!pending||voice||!ctx||!active||hidden||!volume.voices) return
    const {index,time,key} = pending
    const custom=buffers[key]
    if (waiting[key]||(!custom&&!buffers.voices)) return
    pending = null
    if (ctx.currentTime-time>1.25) return
    const offset = index*2 + variants[index]
    variants[index] ^= 1
    const line = channel(custom||buffers.voices, volume.voices/100)
    voice = line
    line.source.onended = ()=>{
      line.gain.disconnect()
      if (voice!==line) return
      voice = null
      playReply()
    }
    // Only the bundled PCM bank has one-second slots. A recording is a
    // standalone take, so allow it to finish before the next response.
    if(custom)line.source.start(ctx.currentTime)
    else line.source.start(ctx.currentTime,offset,1)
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
  function loadBank(name,key=name) {
    if (buffers[name]!==undefined||waiting[name]) return
    const recording=clipUrl(key)
    if(!recording&&!files[name])return
    const owner = ctx
    // Fall back independently. A bad peace track shouldn't discard a good
    // battle track, and the ordinary voice and effect banks remain usable.
    const fallback=async()=>files[name]?decode(owner,name,await load(files[name])):null
    const request=recording?fetchPCM(recording).then(bytes=>owner.decodeAudioData(bytes)).catch(fallback):fallback()
    waiting[name] = request.then(buffer=>{
      if(recording&&name.startsWith('effect-'))balanceEffect(buffer)
      buffers[name] = buffer
    }).catch(()=>{}).finally(()=>{
      delete waiting[name]
      ready()
    })
  }
  function prepare() {
    if (!ctx||!active||hidden) return
    loadBank('war')
    for(const key of Object.keys(warClips))loadBank('effect-'+key)
    if (volume.voices) {
      loadBank('voices')
      for(const unit of units)for(let n=0;n<3;n++)loadBank('unit-'+unit+'-'+n)
    }
    if (volume.music) {loadBank('peace','music-peace');loadBank('battle','music-battle')}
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
      else {
        if(!volume.voices)stopVoice()
        else if(voice)voice.gain.gain.setTargetAtTime(volume.voices/100,ctx.currentTime,.035)
        hits.get('company')?.gain.gain.setTargetAtTime(warClips.company[3]*volume.voices/100,ctx.currentTime,.018)
      }
      prepare()
    },
    update(tick,fighting) {
      // Avoid switching back to the peaceful track between every volley.
      if (fighting) until=tick+70
      if (battle===(tick<until)) return
      battle=tick<until
      mix(battle ? .52 : 1.1)
    },
    impact(type,pan=0,count=0) {
      if (!ctx||!active||hidden) return
      direct(ctx.currentTime,type,pan,count,(key,offset,seconds,trim,x)=>{
        const custom=buffers['effect-'+key]
        if(!custom&&!buffers.war)return
        const level=key==='company'?trim*volume.voices/100:trim
        if(!level)return
        // Only one slot per family. Crossfade a ringing tail into the next
        // strike instead of hard-stopping a waveform or spawning a new bus.
        const old=hits.get(key)
        if(old){
          old.gain.gain.setTargetAtTime(0,ctx.currentTime,.006)
          old.source.stop(ctx.currentTime+.035)
        }
        const cue=channel(custom||buffers.war,level,x)
        hits.set(key,cue)
        cue.source.onended=()=>{
          cue.gain.disconnect()
          cue.panner?.disconnect()
          if(hits.get(key)===cue)hits.delete(key)
        }
        if(custom)cue.source.start(ctx.currentTime)
        else cue.source.start(ctx.currentTime,offset,seconds)
      })
    },
    say(type,action=0) {
      const unit=units.indexOf(type==='planeswalker'?'monk':type)
      if (!active||hidden||!ctx||!volume.voices||unit<0||![0,1,2].includes(action)) return
      // Only retain the most recent acknowledgement during a burst of clicks.
      const key=chooseTake(type,action)
      if(clipUrl(key))loadBank(key)
      pending={index:unit*3+action,time:ctx.currentTime,key}
      playReply()
    }
  }
}
