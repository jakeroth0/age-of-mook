// Short, original mono cues. Render a cue only once per AudioContext so a
// volley of projectiles doesn't create a graph full of short-lived oscillators.
import {deskFor} from './mixer.js'
const mixers = new WeakMap()
const rate = 32000, tau = Math.PI * 2, sin = Math.sin
const melody = [392,493.88,587.33,739.99,659.26,587.33,493.88,440]
const length = { mooks:1.03, burd:1.35, mooch:1.47, salmon:1.58, husky:.91,
  josh:1.24, davis:1.26, golf:.49, tony:.45, crag:1.13, note:.42, glasses:.95, pumpjack:1.05, charge:.58, cookie:.33,
  faultfire:1.52, emberRune:1.18, groveRune:1.18, frostRune:1.18 }

function render(ctx, key, index) {
  const sound = ctx.createBuffer(1,Math.ceil(rate * length[key]),rate)
  const pcm = sound.getChannelData(0)
  let state = 197131 + index
  const noise = () => ((state = (Math.imul(state,1664525)+1013904223)>>>0)/2147483648)-1

  function voice(at, duration, amplitude, wave, attack=.005, decay=0, fade=.04) {
    const start = Math.round(at*rate)
    const n = Math.min(pcm.length-start, Math.floor(duration*rate))
    for(let i=0;i<n;i++) {
      const t=i/rate, u=i/n
      const envelope = Math.min(1,t/attack,(n-1-i)/(rate*fade)) * Math.exp(-decay*u)
      pcm[start+i] += amplitude*envelope*wave(t,u)
    }
  }
  // A swept band of noise, from the thud of a hoof to the snap of a shutter.
  function burst(at,dur,vol,from,to,decay=2,attack=.001) {
    let a=0,b=0
    voice(at,dur,vol,(_,u)=>{
      const f=tau*(from+(to-from)*u)/rate
      const v=noise()*.24 + 1.78*Math.cos(f)*a - .7921*b
      const y=v-b
      b=a; a=v
      return y
    },attack,decay,Math.min(.08,dur*.32))
  }
  function tone(at,dur,vol,hz,end=hz,decay=2) {
    voice(at,dur,vol,t=>sin(tau*t*(hz+(end-hz)*t/(2*dur))),.003,decay)
  }
  function piano(at,hz,vol,dur) {
    voice(at,dur,vol,(t,u)=>{
      const a=tau*t*hz
      return .66*sin(a)+.31*sin(a*1.002)+(.44*sin(a*2.003)+.18*sin(a*3.01))*Math.exp(-3*u)
        +.12*sin(a*5.04)*Math.exp(-9*u)
    },.0028,3.6,.09)
    burst(at,.024,vol*.34,2500,720,4)
  }
  function horn(at,hz,dur,vol) {
    voice(at,dur,vol,(t,u)=>{
      const a=tau*hz*t-.95*(1-Math.exp(-t*85))+.065*sin(tau*5*t)
      return sin(a)+(.48*sin(2*a)+.27*sin(3*a)+.17*sin(4*a))*(1-.5*u)
    },.022,.3,Math.min(.1,dur*.33))
  }

  switch(key) {
    case 'mooks': {
      // An electronic windup followed by a rough, falling glottal rumble.
      for(let i=0;i<4;i++) tone(i*.032,.064,.048,470*1.33**i,580*1.33**i)
      burst(.118,.21,.13,230,80,2)
      let phase=0
      voice(.112,.89,.146,(t,u)=>{
        const pitch=54+57*(1-u)**2+17*sin(9*t)+8*sin(43*t)+5*sin(137*t)
        phase += tau*pitch/rate
        const vowel=sin(phase)+.62*sin(2*phase)+.45*sin(4*phase)+.18*sin(7*phase)
        return Math.tanh(vowel*1.5+noise()*.13)*(.84+.16*sin(94*t+2*sin(22*t)))
      },.02,.24,.18)
      burst(.14,.76,.095,720,175,.7,.026)
      tone(.81,.12,.03,380,91)
      break
    }
    case 'burd':
      burst(0,.4,.105,430,3400,1,.055)
      for(let i=0;i<11;i++) burst(.015+i*.013+i*i*.0018,.025,.09,4150-i*130,1100,3)
      horn(.23,293.66,.155,.066)
      horn(.404,392,.149,.073)
      horn(.581,523.25,.64,.071)
      horn(.6,392,.63,.034)
      burst(1,.32,.043,2200,710,2,.024)
      break
    case 'mooch':
      // Two whistles and a rising bank of cheering voices.
      burst(0,1.46,.108,420,880,.75,.22)
      burst(.05,1.25,.06,1650,2300,1,.28)
      for(let i=0;i<12;i++) {
        const hz=350+noise()*138
        voice(.04+i*.015,1.15,.009,(t,u)=>sin(tau*hz*t*(1.32-.32*u)+2*sin(18*t+i)),.19,.32,.45)
      }
      for(const [at,d] of [[.046,.19],[.302,.43]]){
        voice(at,d,.041,(t,u)=>sin(tau*(1810-90*u)*t+1.5*sin(147*t))*(.8+.2*sin(274*t)),.011,.3,.056)
      }
      for(let i=0;i<12;i++)burst(.45+i*.072,.058,.066,1850,670,3)
      break
    case 'salmon':
      [261.63,329.63,392,493.88,587.33,783.99].forEach((f,i)=>piano(i*.093,f,.081,1.1))
      piano(.486,130.81,.066,1.03)
      break
    case 'note': piano(0,melody[index],.044,.41);break
    case 'husky':
      for(const [at,f] of [[0,1550],[.046,3700],[.138,980]]) {
        burst(at,.054,.16,f,410,3)
        tone(at,.043,.08,f*.36,95,3)
      }
      burst(.14,.51,.102,5600,380,.6,.136)
      for(let i=0;i<4;i++) tone(.215+i*.073,.42,.041,780*1.26**i)
      break
    case 'josh':
      // Two hollow shells, struck in an accelerating, slightly lopsided trot.
      for(const at of [0,.24,.453,.645,.816]){
        for(const [delay,hz] of [[0,383],[.072,536]]){
          const t=at+delay
          burst(t,.033,.126,3150,720,3.6)
          tone(t,.111,.112,hz,hz*.92,4.1)
          tone(t,.072,.056,hz*2.34,hz*2.25,4.7)
        }
      }
      horn(.25,329.63,.139,.054)
      horn(.465,493.88,.124,.061)
      horn(.653,659.26,.485,.067)
      tone(.865,.372,.026,987.77)
      break
    case 'davis':
    case 'golf':
      // A rushing downswing, a steel face striking the ball, then its flight.
      burst(0,.115,.15,420,2850,.65,.079)
      burst(.081,.063,.23,4100,920,3.7)
      tone(.082,.085,.124,325,132,4)
      tone(.082,.198,.066,2310,2210,5)
      tone(.083,.141,.028,3575,3160,5)
      burst(.089,.385,.057,2850,490,1.7,.02)
      if(key==='davis'){
        // A cadet bugle signals the whole line to fire.
        horn(.14,293.66,.179,.068)
        horn(.324,440,.17,.066)
        horn(.503,587.33,.675,.074)
        for(let i=0;i<6;i++){
          const at=.5+i*.11
          burst(at,.095,.091,1680,260,2)
          tone(at,.155,.073,225+45*sin(i),66,3)
        }
      }
      break
    case 'tony':
      // Bristly double yip with a fast pitch rise and a short breathy release.
      for(const [at,dur,hz] of [[0,.136,976],[.208,.191,897]]){
        let phase=0
        voice(at,dur,.071,(t,u)=>{
          const bend=.94+.35*Math.sin(Math.PI*Math.min(1,u*1.92))-.45*u
          phase+=tau*hz* (bend+.04*sin(164*t)+.055*noise())/rate
          return Math.tanh(sin(phase)+.58*sin(2*phase)+.33*sin(3*phase))*(.84+.16*sin(226*t))
        },.007,.56,.041)
        burst(at,dur,.064,2900,680,1.6,.004)
      }
      break
    case 'crag': {
      let phase=0
      voice(0,1.08,.081,(t,u)=>{
        phase+=tau*(56+39*(1-u)**2+6*sin(32*t)+3*sin(73*t))/rate
        return (sin(phase)+.61*sin(phase*2.03)+.39*sin(phase*3.09))*(.79+.21*sin(62*t))
      },.061,.44,.29)
      burst(0,1.12,.088,376,84,.98,.06)
      for(const at of [0,.096,.233,.47,.521,.754,.94]){
        burst(at,.13,.066,1040+noise()*280,163,3)
        tone(at,.15,.06,175,51,3.4)
      }
      break
    }
    case 'glasses':
      [659.26,987.77,1318.51,1975.53].forEach((f,i)=>{
        tone(i*.082,.67,.051,f,f,3.8)
        tone(i*.082,.31,.022,f*2.67,f*2.69,4)
      })
      break
    case 'pumpjack':
      // A slow upstroke, a valve opening and the beam seating on the return.
      burst(0,.4,.072,310,680,.3,.12)
      tone(.05,.32,.054,79,116,.7)
      for(const at of [.36,.86]){
        burst(at,.072,.13,1780,210,3)
        tone(at,.16,.1,166,59,3.7)
        tone(at+.014,.14,.043,792,648,4)
      }
      burst(.4,.43,.079,1260,240,.3,.052)
      tone(.46,.41,.052,108,56,.7)
      break
    case 'charge':
      for(const at of [0,.081,.193,.252,.386]){
        burst(at,.119,.113,440,120,3)
        tone(at,.1,.087,140,61,3)
      }
      horn(.055,220,.149,.039)
      horn(.225,329.63,.331,.051)
      break
    case 'faultfire': {
      let p=0
      voice(0,1.46,.103,(t,u)=>{
        p+=tau*(45+92*Math.max(0,sin(3.8*u))+9*sin(39*t))/rate
        return Math.tanh(sin(p)+.58*sin(2.08*p)+.44*sin(3.06*p))*(.8+.2*sin(63*t))
      },.093,.47,.32)
      burst(.23,1.23,.124,1950,110,1.4,.07)
      tone(.32,1.18,.105,110,33,2)
      break
    }
    case 'emberRune':
      burst(0,.63,.1,2460,165,1.6,.05)
      ;[659,494,330,165].forEach((hz,i)=>tone(i*.049,.93,.076,hz,hz*.97,3))
      break
    case 'groveRune':
      [293.66,440,554.37,659.26].forEach((hz,i)=>piano(i*.087,hz,.067,.89))
      break
    case 'frostRune':
      [880,1318.51,1760,1244.51].forEach((hz,i)=>tone(i*.061,.97,.056,hz,hz,3))
      burst(0,.48,.055,520,3500,1.9,.015)
      break
    case 'cookie':
      for(const at of [0,.022,.055,.108,.143,.204]){
        burst(at,.073,.107,2800+noise()*1600,810,3.5)
        burst(at,.063,.079,640,160,3)
      }
      break
  }
  return sound
}

export function playClanSound(ctx,key) {
  if(!ctx || !Object.hasOwn(length,key)) return
  let mix=mixers.get(ctx)
  if(!mix) {
    // Bound the whole clan bus, including simultaneous powers and notes.
    const limiter=ctx.createWaveShaper()
    limiter.curve=Float32Array.from({length:2049},(_,i)=>.19*Math.tanh((i-1024)/(1024*.19)))
    // The capture tool has no desk, only a tape.
    limiter.connect(ctx.createGain?deskFor(ctx).input('effects'):ctx.destination)
    mix={limiter,buffers:new Map(),next:0}
    mixers.set(ctx,mix)
  }
  const index=key==='note'?(mix.next++ % melody.length):0
  const id=key+index
  if(!mix.buffers.has(id)) mix.buffers.set(id,render(ctx,key,index))
  const source=ctx.createBufferSource()
  source.buffer=mix.buffers.get(id)
  source.connect(mix.limiter)
  source.onended=()=>source.disconnect()
  source.start()
}
