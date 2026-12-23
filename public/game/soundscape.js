// What this player hears. It is local to one device. It never draws from the
// match's random numbers or changes the simulation, even when a file is missing.
import {clipUrl,recordings,takesOf} from './recordings.js'
import {deskFor,faders} from './mixer.js'
import {cues,loops,mark,lead,wrap,rate as cueRate} from './sound-bank.js'
export {clipUrl}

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

// Lay the end of a recording over its beginning. Any steady sound becomes a
// loop without an edge, and the silence an MP3 has at both ends disappears.
export function seamless(ctx,buffer,overlap=1) {
  const hz=buffer.sampleRate,edge=Math.round(.06*hz)
  const fade=Math.min(Math.round(overlap*hz),Math.floor((buffer.length-2*edge)/3))
  const size=buffer.length-2*edge-fade
  if(fade<1)return buffer
  const out=ctx.createBuffer(buffer.numberOfChannels,size,hz)
  for(let c=0;c<buffer.numberOfChannels;c++){
    const from=buffer.getChannelData(c).subarray(edge),to=out.getChannelData(c)
    to.set(from.subarray(0,size))
    for(let i=0;i<fade;i++){
      const u=Math.PI/2*i/fade
      to[i]=from[i]*Math.sin(u)+from[size+i]*Math.cos(u)
    }
  }
  return out
}

// Browsers play the MP3 of each bank. The larger PCM files are what the
// Windows game embeds. Here they only step in when an MP3 cannot be used.
const files = {
  peace:['/audio/peace.mp3','/audio/peace.pcm',32],
  battle:['/audio/battle.mp3','/audio/battle.pcm',32],
  voices:['/audio/voices.mp3','/audio/voices.pcm',48],
  cues:['/audio/foley.mp3'],
  war:[null,'/audio/war.pcm',21]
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

function decodePCM(ctx,name,bytes) {
  const frames = files[name][2] * rate
  if (bytes.byteLength !== frames*2) throw Error('Invalid '+name+' audio length')
  const pcm = new DataView(bytes)
  const buffer = ctx.createBuffer(1,frames,rate)
  const samples = buffer.getChannelData(0)
  for (let i=0;i<frames;i++) samples[i] = pcm.getInt16(2*i,true)/32768
  return buffer
}
// Decode at the rate of the recording. At the 48 kHz of a phone the same
// sounds would take up to twice the memory without gaining anything.
async function decodeAt(ctx,bytes,hz) {
  const Offline=globalThis.OfflineAudioContext
  if(Offline)try{return await new Offline(1,1,hz).decodeAudioData(bytes.slice(0))}catch{}
  return ctx.decodeAudioData(bytes)
}
// Some browsers leave the silence that every MP3 encoder adds in front. Find
// the blip at the start of the file and measure from there.
export function findMark(buffer) {
  const data=buffer.getChannelData(0),end=Math.min(data.length,Math.round((lead-.02)*buffer.sampleRate))
  let at=0
  for(let i=1;i<end;i++)if(Math.abs(data[i])>Math.abs(data[at]))at=i
  return Math.abs(data[at])>.3?at/buffer.sampleRate-mark:0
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

// The capture tool and the plain sound bank use the same scheduling code. Only
// visible events enter here. Timing uses the audio clock, never the game RNG.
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

// The full set of cues. Every one is equally loud in the file, so this table
// is the whole balance of the battlefield.
// Name: [level, most at once, shortest gap in seconds, rank]
// A place on stage goes to the louder sound. Rank breaks ties in favor of
// what a player must not miss.
export const parts={
  clash:[.5,6,.045,2],bow:[.3,5,.05,2],shot:[.5,4,.06,2],'arrow-land':[.17,4,.05,1],
  hooves:[.3,2,.4,1],boom:[.42,3,.09,3],cannon:[.95,3,.08,5],'siege-land':[.72,4,.08,5],
  ram:[.62,2,.16,4],crumble:[.62,3,.12,5],collapse:[.8,3,.12,6],'collapse-large':[1.25,2,.25,8],
  'tree-fall':[.42,2,.2,3],company:[.42,1,6,3],
  hammer:[.36,3,.1,1],chop:[.38,3,.11,1],pick:[.32,3,.11,1],harvest:[.2,2,.2,1],
  complete:[.55,1,.7,7],birds:[.2,1,1.5,0],
  raid:[.72,1,3,9],age:[.66,1,3,9],victory:[.8,1,3,9],defeat:[.8,1,3,9]
}
// What leaves the hand and what it sounds like where it lands.
const launch={
  hit:'clash',spear:'clash',rope:'clash',guard:'clash',rider:'clash',scout:'clash',charge:'clash',ram:'ram',
  arrow:'bow',archer:'bow',crossbow:'bow',disc:'bow',pulse:'bow',note:'bow',round:'shot',
  stone:'boom',siege:'boom',boulder:'boom',golf:'boom',crag:'boom',cookie:'boom',bagel:'cannon'
}
const landing={bow:'arrow-land',shot:'arrow-land',boom:'siege-land',cannon:'siege-land'}
const ambience={wind:.26,water:.4,fire:.5,crowd:.4}
const faderOf=name=>name==='company'?'voices':name==='birds'?'ambience':'effects'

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

export function createSoundscape({read,save,load=fetchPCM,limit=26}) {
  const level = (key,initial)=>{
    const n = Number(read(key,initial))
    return Number.isFinite(n)&&n>=0&&n<=100 ? Math.round(n) : initial
  }
  const volume = Object.fromEntries(Object.entries(faders).map(([key,initial])=>[key,level(key,initial)]))
  // Name: {buffer,takes:[[start, seconds],...]}, or null once nothing can be loaded.
  const banks = {}, waiting = {}, hits = new Map()
  const own = new Map()
  const chooseTake=takeSelector(clipUrl)
  const variants = new Uint8Array(units.length*3)
  const stage = new Set(), beds = new Map(), turns = new Map(), rests = new Map()
  const count = {started:0,skipped:0,most:0}
  let ctx, desk, active=false, hidden=false, battle=false, until=0
  let tracks, voice, pending, direct=warDirector(), mustered=0, ranks=0

  function stopVoice() {
    pending = null
    if (!voice) return
    voice.source.onended = null
    voice.source.stop()
    voice.gain.disconnect()
    voice = null
  }
  function release(cue) {
    cue.gain.disconnect()
    cue.panner?.disconnect()
  }
  function endCues() {
    stopVoice()
    for (const cue of [...hits.values(),...stage,...beds.values()]) {
      cue.source.onended = null
      cue.source.stop()
      release(cue)
    }
    hits.clear();stage.clear();beds.clear();rests.clear()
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
  // The slider of the music sits on the desk. The tracks only trade places.
  function mix(time) {
    if (!tracks) return
    const amount = hidden ? 0 : 1
    tracks[0].gain.gain.setTargetAtTime(battle ? 0 : amount,ctx.currentTime,time)
    tracks[1].gain.gain.setTargetAtTime(battle ? amount : 0,ctx.currentTime,time)
  }
  function channel(buffer,amount,pan,output) {
    const source = ctx.createBufferSource(), gain = ctx.createGain()
    source.buffer = buffer
    gain.gain.value = amount
    source.connect(gain)
    const panner=pan!==undefined&&ctx.createStereoPanner?.()
    if(panner){
      panner.pan.value=pan
      gain.connect(panner)
      panner.connect(output)
    }else gain.connect(output)
    return {source,gain,panner:panner||undefined}
  }
  function playReply() {
    if (!pending||voice||!ctx||!active||hidden||!volume.voices) return
    const {index,time,key} = pending
    const custom=banks[key]
    if (waiting[key]||(!custom&&!banks.voices)) return
    pending = null
    if (ctx.currentTime-time>1.25) return
    const slot = index*2 + variants[index]
    variants[index] ^= 1
    const {buffer,takes}=custom||banks.voices
    const line = channel(buffer,1,undefined,desk.input('voices'))
    voice = line
    line.source.onended = ()=>{
      line.gain.disconnect()
      if (voice!==line) return
      voice = null
      playReply()
    }
    desk.duck('voice',custom?buffer.duration||1:1)
    // Only the bundled bank has one-second slots. A recording is a
    // standalone take, so allow it to finish before the next response.
    if(custom)line.source.start(ctx.currentTime)
    else line.source.start(ctx.currentTime,...takes[slot])
  }
  function ready() {
    if (!ctx||!active||hidden) return
    if (!tracks&&banks.peace&&banks.battle&&volume.music) {
      const start = ctx.currentTime + .035
      tracks = [banks.peace,banks.battle].map(({buffer,takes:[[from,length]]})=>{
        const track=channel(buffer,0,undefined,desk.input('music')),{source}=track
        source.loop = true
        if(from){
          source.loopStart=from
          source.loopEnd=from+length
          source.start(start,from)
        }else source.start(start)
        return track
      })
      mix(.3)
    }
    playReply()
  }
  // Whole banks and single recordings share one queue. A bad file only
  // loses itself, everything else remains usable.
  function fetchBank(name,recording) {
    if (banks[name]!==undefined||waiting[name]) return waiting[name]
    const owner=ctx,[mp3,pcm,seconds]=files[name]||[]
    async function bundled() {
      if(mp3)try{
        const buffer=await decodeAt(owner,await load(mp3),name==='cues'?cueRate:rate)
        const shift=findMark(buffer)
        if(name==='cues')return {buffer,shift}
        if(name==='voices')return {buffer,takes:Array.from({length:seconds},(_,i)=>[lead+shift+i,1])}
        return {buffer,takes:[[lead+wrap+shift,seconds]]}
      }catch{}
      if(!pcm)return null
      const buffer=decodePCM(owner,name,await load(pcm))
      return {buffer,takes:name==='voices'?Array.from({length:seconds},(_,i)=>[i,1]):[[0,seconds]]}
    }
    async function recorded() {
      let buffer=await owner.decodeAudioData(await fetchPCM(recording))
      if(name.startsWith('effect-'))balanceEffect(buffer)
      if(name.startsWith('ambience-'))buffer=seamless(owner,buffer)
      return {buffer,takes:[[0,buffer.duration]]}
    }
    waiting[name]=(recording?recorded().catch(bundled):bundled()).catch(()=>null).then(bank=>{
      banks[name]=bank
      delete waiting[name]
      // Without the cues, use the plain bank of six weapon sounds.
      if(name==='cues'&&!bank)fetchBank('war')
      ready()
    })
    return waiting[name]
  }
  function gather() {
    if (!ctx||!active||hidden) return
    if (volume.effects||volume.ambience||volume.voices) {
      fetchBank('cues')
      for(const name of [...Object.keys(parts),...Object.keys(warClips)])
        for(const key of takesOf('effect-'+name))fetchBank(key,clipUrl(key))
      for(const name of Object.keys(loops)){
        const key='ambience-'+name
        if(clipUrl(key))fetchBank(key,clipUrl(key))
      }
    }
    if (volume.voices) {
      fetchBank('voices')
      for(const unit of units)for(let n=0;n<3;n++){
        const key='unit-'+unit+'-'+n
        if(clipUrl(key))fetchBank(key,clipUrl(key))
      }
    }
    if (volume.music)for(const name of ['peace','battle'])fetchBank(name,clipUrl('music-'+name))
    ready()
  }
  let packed=false
  function prepare() {
    if (!ctx||!active||hidden) return
    if(packed){gather();return}
    recordings().then(()=>{
      packed=true
      for(const name of Object.keys(parts))own.set(name,takesOf('effect-'+name))
      gather()
    })
  }
  // A context that a phone call or a locked screen has stopped keeps its
  // clock still. Anything started now would all sound at once afterward.
  const listening=()=>!!ctx&&!hidden&&(!ctx.state||ctx.state==='running')

  // A recording from the pack replaces every built-in take of the same name.
  function takeOf(name) {
    const recorded=(own.get(name)||[]).filter(key=>banks[key]),turn=turns.get(name)||0
    if(recorded.length){
      turns.set(name,turn+1)
      const {buffer,takes}=banks[recorded[turn%recorded.length]]
      return [buffer,...takes[0]]
    }
    const list=banks.cues&&cues[name]
    if(!list)return
    // Never the same take twice in a row, and no fixed rota to pick out.
    let n=Math.floor(Math.random()*list.length)
    if(n===turn-1&&list.length>1)n=(n+1)%list.length
    turns.set(name,n+1)
    const [start,length]=list[n]
    return [banks.cues.buffer,start+banks.cues.shift,length]
  }
  const remaining=(cue,now)=>cue.loud*Math.max(0,Math.min(1,1-(now-cue.at)/cue.length))
  function hush(cue,now) {
    stage.delete(cue)
    cue.source.onended=null
    cue.gain.gain.setTargetAtTime(0,now,.008)
    cue.source.stop(now+.05)
    cue.source.onended=()=>release(cue)
  }
  // Play one cue now or a moment later. Returns true if it found a place.
  function play(name,{gain=1,pan=0,rate=1,delay=0,far=false}={}) {
    if (!listening()||!Object.hasOwn(parts,name)) return false
    const [trim,most,gap,rank]=parts[name],now=ctx.currentTime,at=now+delay
    const loud=trim*gain,fader=faderOf(name)
    if(loud<.012||!volume[fader])return false
    if(at<(rests.get(name)??-1)){count.skipped++;return false}
    const take=takeOf(name)
    if(!take)return false
    const family=[...stage].filter(cue=>cue.name===name)
    const quietest=list=>list.reduce((a,b)=>remaining(b,now)+b.rank*.02<remaining(a,now)+a.rank*.02?b:a)
    let out
    if(family.length>=most)out=quietest(family)
    else if(stage.size>=limit)out=quietest([...stage])
    if(out){
      if(remaining(out,now)+out.rank*.02>loud+rank*.02){count.skipped++;return false}
      hush(out,now)
    }
    const [buffer,start,length]=take
    const cue=channel(buffer,loud,pan,far&&fader==='effects'?desk.distant:desk.input(fader))
    Object.assign(cue,{name,loud,rank,at,length:length/rate})
    if(cue.source.playbackRate)cue.source.playbackRate.value=rate
    stage.add(cue)
    rests.set(name,at+gap)
    count.started++
    count.most=Math.max(count.most,stage.size)
    cue.source.onended=()=>{stage.delete(cue);release(cue)}
    cue.source.start(at,start,length)
    return true
  }
  // Six weapon sounds from the PCM bank, for a browser without the cues.
  function plain(type,pan,size) {
    direct(ctx.currentTime,type,pan,size,(key,offset,seconds,trim,x)=>{
      const custom=banks['effect-'+key]
      if(!custom&&!banks.war)return
      if(!(key==='company'?volume.voices:volume.effects))return
      // Only one slot per family. Crossfade a ringing tail into the next
      // strike instead of hard-stopping a waveform or spawning a new bus.
      const old=hits.get(key)
      if(old){
        old.gain.gain.setTargetAtTime(0,ctx.currentTime,.006)
        old.source.stop(ctx.currentTime+.035)
      }
      const cue=channel((custom||banks.war).buffer,trim,x,desk.input(key==='company'?'voices':'effects'))
      hits.set(key,cue)
      cue.source.onended=()=>{
        release(cue)
        if(hits.get(key)===cue)hits.delete(key)
      }
      if(custom)cue.source.start(ctx.currentTime)
      else cue.source.start(ctx.currentTime,offset,seconds)
    })
  }

  return {
    attach(context) {
      if (ctx===context) return
      silence()
      ctx=context
      desk=ctx&&deskFor(ctx)
      if(desk)for(const key of Object.keys(volume))desk.level(key,volume[key],0)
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
      if(ctx)mix(.04)
    },
    volume:key=>volume[key],
    adjust(key,n) {
      if (!Object.hasOwn(volume,key)||!Number.isFinite(n)) return
      volume[key] = Math.round(Math.max(0,Math.min(100,n)))
      save(key,volume[key])
      desk?.level(key,volume[key])
      if(key==='voices'&&!volume.voices)stopVoice()
      prepare()
    },
    update(tick,fighting) {
      // Avoid switching back to the peaceful track between every volley.
      if (fighting) until=tick+70
      if (battle===(tick<until)) return
      battle=tick<until
      if(ctx)mix(battle ? .52 : 1.1)
    },
    play,
    // One attack: the weapon, what it hits after "flight" seconds, and the
    // cry of the company when several fight at once.
    impact(type,pan=0,size=0,{gain=1,flight=.35,target,far}={}) {
      if (!active||!listening()) return
      if(!banks.cues){plain(type,pan,size);return}
      const name=launch[type],x=Math.min(.8,Math.max(-.8,pan))
      if(!name&&type!=='faultfire')return
      const spread=()=>Math.random()*.085,tune=()=>.94+Math.random()*.12
      // Steel on a wall is masons' work, not a duel.
      const blow=name==='clash'&&target?target==='timber'?'chop':'pick':name
      if(name)play(blow,{gain:gain*(blow===name?1:1.2),pan:x,rate:(blow===name?1:.82)*tune(),delay:spread(),far})
      if(type==='rider'||type==='charge')play('hooves',{gain,pan:x,far})
      const end=name?landing[name]:'siege-land'
      if(end)play(end,{gain,pan:x,rate:tune(),delay:flight+spread(),far})
      const now=ctx.currentTime
      if(now>=mustered){ranks=0;mustered=now+.75}
      ranks+=size
      if(ranks>=3)play('company',{gain,pan:x*.5,far})
    },
    // Something the player has to hear. It also works on the report screen.
    signal(name,{gain=1}={}) {
      if(!play(name,{gain}))return false
      const cue=[...stage].at(-1)
      desk.duck(name==='raid'?'alert':'fanfare',cue.length*.8)
      return true
    },
    // Name: {level, pan}, from 0 to 1 and -1 to 1. Called a few times a second.
    surround(levels) {
      if (!active||!listening()) return
      const now=ctx.currentTime
      for(const name of Object.keys(loops)){
        const {level=0,pan=0}=levels[name]||{},recorded=banks['ambience-'+name]
        let bed=beds.get(name)
        const wanted=volume.ambience>0&&level>.015
        if(!bed){
          if(!wanted||!recorded&&!banks.cues)continue
          bed=channel((recorded||banks.cues).buffer,0,pan,desk.input('ambience'))
          const {source}=bed
          source.loop=true
          if(recorded)source.start(now,Math.random()*(recorded.buffer.duration||0))
          else{
            const start=loops[name][0]+banks.cues.shift,length=loops[name][1]
            source.loopStart=start
            source.loopEnd=start+length
            source.start(now,start+Math.random()*length)
          }
          beds.set(name,bed)
        }
        if(wanted)bed.quiet=undefined
        else if(now-(bed.quiet??=now)>4){
          bed.source.stop()
          release(bed)
          beds.delete(name)
          continue
        }
        bed.gain.gain.setTargetAtTime(wanted?ambience[name]*level:0,now,.7)
        bed.panner?.pan.setTargetAtTime?.(pan,now,.5)
      }
    },
    say(type,action=0) {
      const unit=units.indexOf(type==='planeswalker'?'monk':type)
      if (!active||hidden||!ctx||!volume.voices||unit<0||![0,1,2].includes(action)) return
      // Only retain the most recent acknowledgement during a burst of clicks.
      const key=chooseTake(type,action)
      if(clipUrl(key))fetchBank(key,clipUrl(key))
      pending={index:unit*3+action,time:ctx.currentTime,key}
      playReply()
    },
    settled:async()=>{await recordings();while(Object.keys(waiting).length)await Promise.all(Object.values(waiting))},
    stats:()=>({...count,playing:stage.size,beds:[...beds.keys()]})
  }
}
