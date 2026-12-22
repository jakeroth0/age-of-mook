// One mixing desk for each AudioContext. Four faders meet in a gentle
// compressor, then a limiter and a soft ceiling. A quiet town passes through
// untouched. A 400-soldier fight gets denser instead of louder, and never
// reaches the clipping point of the phone or the sound card.
export const faders={music:35,voices:80,effects:80,ambience:60}

// Level of each family at 100 on its slider, matched by measuring full mixes.
const trim={music:1,voices:1.05,effects:1,ambience:1.5}

// What steps back, and how far, while somebody has something to say.
// A spoken line is short. The horn and a new age deserve a little more room.
const ducks={
  voice:{music:.5,effects:.66,ambience:.6},
  alert:{music:.36,effects:.8,ambience:.55},
  fanfare:{music:.14,effects:.6,ambience:.4}
}

// Browsers add makeup gain to their compressor. These two values cancel it
// for the settings below, so everything under the threshold keeps its level.
const glueTrim=.669,limitTrim=.8155

// The one context this page plays through, once a tap has started it. On a
// phone a second one would stay silent until another tap, so chat uses it too.
let live=null
export const speaker=()=>live?.state==='running'?live:null
export const plugIn=ctx=>{live=ctx}

const desks=new WeakMap()
export function deskFor(ctx){
  let desk=desks.get(ctx)
  if(!desk){
    desk=build(ctx)
    desks.set(ctx,desk)
  }
  return desk
}

// Straight up to .84, then a rounded shoulder that ends just under full
// scale. The input is halved first, so peaks of twice full scale still fit.
export function ceiling(size=4097){
  return Float32Array.from({length:size},(_,i)=>{
    const x=2*(2*i/(size-1)-1),over=Math.abs(x)-.84
    return over<=0?x:Math.sign(x)*(.84+.12*Math.tanh(over/.12))
  })
}

function build(ctx){
  const gain=(value,to)=>{
    const node=ctx.createGain()
    node.gain.value=value
    node.connect(to)
    return node
  }
  function squeeze(settings,to){
    const node=ctx.createDynamicsCompressor()
    for(const [key,value] of Object.entries(settings))node[key].value=value
    node.connect(to)
    return node
  }
  let glue=ctx.destination,out=ctx.destination
  // Very old browsers, and the tests, simply get the four faders.
  if(ctx.createDynamicsCompressor&&ctx.createWaveShaper){
    const top=ctx.createWaveShaper()
    top.curve=ceiling()
    top.connect(ctx.destination)
    const limiter=squeeze({threshold:-4,knee:3,ratio:20,attack:.002,release:.12},gain(.5,top))
    out=gain(limitTrim,limiter)
    glue=squeeze({threshold:-20,knee:18,ratio:2.5,attack:.012,release:.25},gain(glueTrim,out))
  }
  // Voices skip the first compressor. The battle can't push them down.
  const buses={}
  for(const key of Object.keys(faders)){
    const duck=gain(1,key==='voices'?out:glue)
    buses[key]={fader:gain(0,duck),duck,until:0,depth:1}
  }
  // Taunts have a slider of their own in the chat box.
  const speech=gain(1,out)
  // Fights beyond the edge of the screen lose their bite as well as their level.
  const distant=ctx.createBiquadFilter?.()
  if(distant){
    distant.type='lowpass'
    distant.frequency.value=1500
    distant.Q.value=.4
    distant.connect(buses.effects.fader)
  }
  const now=()=>ctx.currentTime
  return {
    speech,
    input:key=>buses[key].fader,
    distant:distant||buses.effects.fader,
    level(key,percent,time=.035){
      const value=trim[key]*percent/100,{gain:param}=buses[key].fader
      if(time)param.setTargetAtTime(value,now(),time)
      else param.value=value
    },
    // Overlapping requests keep the deepest cut and the latest ending.
    duck(kind,seconds){
      const t=now(),end=t+seconds
      for(const [key,depth] of Object.entries(ducks[kind])){
        const bus=buses[key],{gain:param}=bus.duck
        if(bus.until<=t)bus.depth=1
        bus.depth=Math.min(bus.depth,depth)
        bus.until=Math.max(bus.until,end)
        param.cancelScheduledValues?.(t)
        param.setTargetAtTime(bus.depth,t,.04)
        param.setTargetAtTime(1,bus.until,.24)
      }
    }
  }
}
