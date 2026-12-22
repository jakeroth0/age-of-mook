// Shared by the room relay and both desktop entry points. Only an integer
// travels over the wire. Never read arbitrary player text as a voice line.
// Keep the numbered slots stable. See docs/TAUNTS.md for the player guide.
import {friendTaunts} from './friend-taunts.js'
import {clipUrl} from './recordings.js'
import {fetchPCM} from './soundscape.js'
import {deskFor,speaker} from './mixer.js'
import {periodLines} from './period-lines.js'
const groups = [
  ['Banter', {
    1: 'Aye, I’m in.',
    2: 'No deal.',
    3: 'Good luck, you magnificent Mooks!',
    4: 'Everybody got their boots on?',
    5: 'Oh, this is gonna be good!',
    6: 'I’ve aged twice waiting for this.',
    7: 'Double bell!',
    8: 'A crown for last place. Wear it proudly.',
    9: 'Ooh, now we’re talking!',
    10: 'Lovely town. Where do I park the ram?',
    11: 'Ha ha ha! Oh, my sides!',
    12: 'Early rush! They’re on my workers!',
    13: 'Three cheers for the clan! Hooray!',
    14: 'Ring the bell and let us loose!',
    15: 'Anybody home? Give me a ping.',
    16: 'Oh no. Anything but that!',
    17: 'Just the crickets.',
    18: 'Ouch. We all felt that one.',
    19: 'Was that the Wi-Fi’s strategy?',
    20: 'Point that cannon somewhere else!',
    21: 'I’m thinning the ranks in your backyard.',
    22: 'This throne has a snack tray.',
    23: 'Have mercy! I’ve got one spear!',
    24: 'After all the bagels I gave you?',
    25: 'Missed you. Brought the catapults.',
    26: 'Oh, that hit the spot.',
    27: 'Love the place. I’ll move in Tuesday.',
    28: 'That wasn’t on the map.',
    29: 'Go raid somebody your own size!',
    30: 'Raiders, saddle up!',
    31: 'I’d make that trade twice.',
    32: 'Go on then. Take your best shot.',
    33: 'Did everybody just see that?',
    34: 'My Monument! The paint was still wet!',
    35: 'Somebody clip that play!',
    36: 'Two hours of planning for that ending?',
    37: 'You should see what’s left of their castle.',
    38: 'Oki da! Hup, hup!',
    39: 'Moo-ka-loo! Join the clan!',
    40: 'Good game. That was a fine battle.',
    41: 'Good game! I’m retiring undefeated.',
    42: 'Good game! Same map again?'
  }],
  ['Economy', {
    43: 'Need food. My pantry’s empty!',
    44: 'Need wood. Down to my last plank.',
    45: 'Need gold. The troops want paying.',
    46: 'Need stone for defenses.',
    47: 'Can anyone spare some resources?'
  }],
  ['Objectives', {
    48: 'Go for Conquest. Target their Town Centers!',
    49: 'Let’s hold all three Sacred Sites!',
    50: 'Let’s win with a Monument.',
    51: 'I’m bringing a relic home.',
    52: 'Guard the monastery! Protect our relics!',
    53: 'I’m starting a Monument.',
    54: 'Cover my Monument until the clock runs out!'
  }],
  ['Tactics', {
    55: 'They’re lining up for a rush.',
    56: 'They’re fortifying their base.',
    57: 'Their economy is booming. Raid now!',
    58: 'I found their trade route.',
    59: 'Let’s attack together on my ping.',
    60: 'Wait for me. My army’s still moving.',
    61: 'Buy me another minute.',
    62: 'I need reinforcements on my flank!',
    63: 'Help! My town is under attack!',
    64: 'Stand fast. Hold this line!',
    65: 'Keep them off this ground!',
    66: 'Enemy infantry coming in!',
    67: 'Enemy cavalry! Brace for a charge!',
    68: 'Incoming arrows. Watch their ranged units!',
    69: 'Enemy at the water’s edge!',
    70: 'Enemy siege spotted. Spread out!',
    71: 'I’m scouting their base.',
    72: 'Can you scout their side?',
    73: 'Their scout is headed your way.',
    74: 'Train some infantry at the barracks.',
    75: 'Get cavalry out of the stables.',
    76: 'We need more ranged troops.',
    77: 'Send a patrol to the shore.',
    78: 'Bring up more siege engines.',
    79: 'Train archers to counter their spears.',
    80: 'Train spears to stop their cavalry.',
    81: 'Send riders after their archers.',
    82: 'Set up defenses at the crossing.',
    83: 'Get riders behind their siege!'
  }],
  ['Attack', {
    84: 'Attack the navy blue army!',
    85: 'Attack the scarlet army!',
    86: 'Attack the gold mine!',
    87: 'Attack the lime green army!',
    88: 'Attack the teal army!',
    89: 'Attack the purple army!',
    90: 'Attack the orange army!',
    91: 'Attack the pink army!'
  }],
  ['Defend', {
    92: 'Defend the navy blue army!',
    93: 'Defend the scarlet army!',
    94: 'Defend the gold mine!',
    95: 'Defend the lime green army!',
    96: 'Defend the teal army!',
    97: 'Defend the purple army!',
    98: 'Defend the orange army!',
    99: 'Defend the pink army!'
  }],
  ['Field orders', {
    100: 'Retreat! Fall back to safety!',
    101: 'Wall off this route.',
    102: 'Open this wall. We need a gate!',
    103: 'Bring builders to my ping.',
    104: 'Can we clear this building out of the way?'
  }],
  ['Bragging rights', {
    105: 'Overpowered! I demand an inspection.',
    106: 'Fine flock. Are those sheep your cavalry?',
    107: 'I saved a picture of your army. Want it?',
    108: 'That went from picnic to siege in a hurry.',
    109: 'Bows up! Let ’em fly!',
    110: 'Make way for the finest army on the field!',
    111: 'The mill’s on fire. Breakfast is ready.',
    112: 'You know the tutorial is free, right?',
    113: 'A pleasure crossing swords with you.',
    114: 'Where did that even come from?',
    115: 'A low whistle.',
    116: 'The tide’s running my way now!',
    117: 'Deep water for a little fish.',
    118: 'Candy or catapults. Your choice.',
    119: 'Mook-a, mook-a, come on over!',
    120: 'Aww, look at the tiny army!',
    121: 'Team? Did I march into the wrong battle?',
    122: 'Found you! Smile for the camera.'
  }],
  ['Northern banter', {
    123: 'We came to raid. Who packed the fishing rods?',
    124: 'The tide took your flank. I took the rest.',
    125: 'That shield wall could use a few more shields.',
    126: 'Somebody tell the bards I won this one.',
    127: 'The pipes are playing. Run while you can!',
    128: 'I can hardly believe my own eyes!',
    129: 'I’ve had fiercer fights over the last bagel.',
    130: 'Your castle would make a lovely fishing lodge.',
    131: 'We crossed a whole ocean for one gold mine?',
    132: 'The high ground suits me. How’s the view?',
    133: 'Your mouse is fine. Try a little practice.',
    134: 'We audited your economy. The numbers were hilarious.'
  }],
  ['Friends',Object.fromEntries(friendTaunts.map((line,index)=>[135+index,line]))]
]

const rows = Object.freeze(groups.flatMap(([category, lines]) =>
  Object.entries(lines).map(([id, text]) => Object.freeze({ id: Number(id), text, category }))))
export const TAUNTS = Object.freeze(Object.fromEntries(rows.map(({id, text}) => [id, text])))
export const isTaunt = id => Number.isInteger(id) && Object.hasOwn(TAUNTS, id)
export const tauntList = () => rows

// A whole command only. Do not reinterpret scores, URLs or ordinary chat.
export function parseTaunt(text) {
  if (typeof text !== 'string') return null
  const match = /^\/([1-9]\d{0,2})$/.exec(text.trim())
  const id = match && Number(match[1])
  return isTaunt(id) ? id : null
}

// Chromium populates its available voices asynchronously after the first
// lookup. Prime the list early so the first slash command can speak too.
if (typeof window !== 'undefined') {
  try { globalThis.speechSynthesis?.getVoices() } catch {}
}
// An iPhone lets a page speak on its own only after it has spoken once
// during a tap. An empty line on the first tap is enough.
const nav = globalThis.navigator
if (/iP(hone|ad|od)/.test(nav?.userAgent) || /Mac/.test(nav?.platform) && nav?.maxTouchPoints > 1)
  globalThis.document?.addEventListener?.('touchend', () => {
    try {
      const line = new SpeechSynthesisUtterance(' ')
      line.volume = 0
      speechSynthesis.speak(line)
    } catch {}
  }, {once:true, passive:true, capture:true})
let speech, context, recording
const notes = new Set()
globalThis.document?.addEventListener?.('visibilitychange',()=>{
  if(document.hidden)stopTaunts()
})
export function stopTaunts() {
  // Mark it stale before cancelling so the error handler cannot play a cue.
  if(recording){
    const old=recording
    recording=null
    old.onended=old.onerror=null
    old.pause()
  }
  if (speech) {
    speech = null
    try { globalThis.speechSynthesis?.cancel() } catch {}
  }
  for (const node of notes) {
    try { node.stop() } catch {}
  }
  notes.clear()
}

// Original cues for nonverbal calls, also used if a device has no local voice.
function cue(id, volume) {
  try {
    const Audio = globalThis.AudioContext || globalThis.webkitAudioContext
    let ctx = speaker(), output
    if (ctx) output = deskFor(ctx).speech
    else {
      if (!Audio) return false
      if (!context || context.state === 'closed') context = new Audio()
      ctx = context
      output = ctx.destination
      if (ctx.state !== 'running') ctx.resume().catch(() => {})
    }
    function note(at, hz, end, length, gain) {
      const osc = ctx.createOscillator(), level = ctx.createGain()
      const t = ctx.currentTime + at, off = t + length
      osc.frequency.setValueAtTime(hz, t)
      osc.frequency.exponentialRampToValueAtTime(end, off)
      level.gain.setValueAtTime(.0001, t)
      level.gain.exponentialRampToValueAtTime(Math.max(.0001, volume * gain), t + .008)
      level.gain.exponentialRampToValueAtTime(.0001, off)
      osc.connect(level)
      level.connect(output)
      notes.add(osc)
      osc.onended = () => { notes.delete(osc); osc.disconnect(); level.disconnect() }
      osc.start(t)
      osc.stop(off + .01)
    }
    if (id === 7) {
      for (const at of [0, .27]) {
        note(at, 880, 880, .84, .068)
        note(at, 2085, 2085, .32, .017)
      }
    } else if (id === 17) {
      for (const at of [0, .42, .84]) for (let i = 0; i < 4; i++)
        note(at + .047 * i, 3260, 3660, .044, .021)
    } else if (id === 115) {
      note(0, 760, 1490, .27, .065)
      note(.28, 1370, 490, .72, .082)
    } else {
      const hz = [392, 440, 494, 523, 587, 659, 698][id % 7]
      note(0, hz, hz, .18, .075)
      note(.095, hz * 1.5, hz * 1.5, .32, .065)
    }
    return true
  } catch { return false }
}

// Keep speech local, even when the browser offers online voices. An error or
// missing voice never blocks chat. A new taunt replaces an unfinished one.
export function playTaunt(id, volume = 1) {
  if (!isTaunt(id) || !Number.isFinite(volume) || volume <= 0 || globalThis.document?.hidden) return false
  volume = Math.min(1, volume)
  stopTaunts()
  const url=clipUrl('taunt-'+id),shared=speaker()
  if(url&&shared){
    // A phone only lets the context that a tap has started play a call that
    // arrives on its own. It also keeps the battle quiet underneath.
    const line=recording={pause(){try{this.source?.stop()}catch{}}}
    fetchPCM(url).then(bytes=>shared.decodeAudioData(bytes)).then(buffer=>{
      if(recording!==line)return
      const desk=deskFor(shared),source=shared.createBufferSource(),gain=shared.createGain()
      source.buffer=buffer
      gain.gain.value=volume
      source.connect(gain);gain.connect(desk.speech)
      source.onended=()=>{gain.disconnect();if(recording===line)recording=null}
      line.source=source
      desk.duck('voice',buffer.duration)
      source.start()
    }).catch(()=>{
      if(recording!==line)return
      recording=null
      if(!globalThis.document?.hidden)defaultCall(id,volume)
    })
    return true
  }
  if(url&&globalThis.Audio){
    try{
      const audio=new globalThis.Audio(url)
      audio.volume=volume
      recording=audio
      audio.onended=()=>{if(recording===audio)recording=null}
      const failed=()=>{
        if(recording!==audio)return
        recording=null
        if(!globalThis.document?.hidden)defaultCall(id,volume)
      }
      audio.onerror=failed
      audio.play()?.catch(failed)
      return true
    }catch{recording=null}
  }
  return defaultCall(id,volume)
}

function defaultCall(id,volume){
  if (id === 7 || id === 17 || id === 115) return cue(id, volume)
  try {
    const synth = globalThis.speechSynthesis
    const voices = synth?.getVoices().filter(v => v.localService && /^en(?:-|_|$)/i.test(v.lang))
    if (!voices?.length || !globalThis.SpeechSynthesisUtterance) return cue(id, volume)
    const line = new globalThis.SpeechSynthesisUtterance(periodLines[id]||TAUNTS[id])
    const preferred=id%2?/\b(Hazel|Susan|Zira|Sonia|Serena|Kate)\b/i:/\b(George|David|Mark|Daniel|Ryan)\b/i
    const uk=voices.filter(v=>/^en[-_]GB/i.test(v.lang))
    const pick=list=>list.find(v=>preferred.test(v.name||''))
    line.voice=pick(uk)||pick(voices)||voices[(id-1)%voices.length]
    line.lang = line.voice.lang
    line.volume = volume
    line.pitch = id === 112 ? .9 : id === 11 ? 1.3 : 1
    line.rate = id === 112 ? .94 : id >= 43 && id <= 104 ? 1.17 : 1.04
    line.onend = () => { if (speech === line) speech = null }
    line.onerror = () => {
      if (speech !== line) return
      speech = null
      if (!globalThis.document?.hidden) cue(id, volume)
    }
    speech = line
    const ctx = speaker()
    // About fifteen letters a second, at the pace of a town crier.
    if (ctx) deskFor(ctx).duck('voice', .6 + line.text.length / 15)
    synth.speak(line)
    return true
  } catch {
    speech = null
    return cue(id, volume)
  }
}
