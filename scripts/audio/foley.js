// The working town and the battlefield, built from noise, springs and tubes.
// scripts/web-audio.mjs renders every sound here once and packs them into
// public/audio/foley.mp3. The game itself only plays that file. Every name can
// also be replaced by a recording, see docs/AUDIO.md.
export const rate=32000

// Name: [takes, seconds]. The order is the order of rendering.
export const cues={
  hammer:[3,.42],chop:[3,.5],pick:[3,.5],harvest:[3,.46],
  complete:[1,1.7],clash:[6,.62],bow:[4,.42],shot:[3,.8],'arrow-land':[3,.42],hooves:[3,.95],
  boom:[3,.9],cannon:[3,1.7],'siege-land':[3,1.4],ram:[2,.9],
  crumble:[2,1.7],collapse:[2,2],'collapse-large':[2,3.7],'tree-fall':[2,1.9],company:[3,2],
  raid:[1,3],age:[1,3.9],victory:[1,5.2],defeat:[1,5],birds:[5,1.5]
}
// Name: [seconds, seconds of overlap that hide the seam].
export const loops={wind:[9,1.2],water:[7,.6],fire:[5,.5],crowd:[8,1]}

// Partials of things that ring: [ratio, level, seconds to fade by two thirds].
const bodies={
  steel:[[1,.42,.17],[1.507,.62,.21],[2.24,.9,.17],[2.98,.7,.13],[3.94,.6,.1],[5.33,.42,.07],[6.7,.26,.045]],
  plate:[[1,.9,.05],[1.42,.8,.06],[2.31,.7,.045],[3.3,.5,.03],[4.9,.3,.02]],
  bell:[[.5,.22,.5],[1,1,.62],[1.19,.34,.36],[2,.5,.3],[2.74,.3,.2],[4.07,.2,.12]]
}
const brass={
  horn:[1,.86,.66,.46,.33,.22,.15,.1,.06],
  trumpet:[.72,1,.94,.8,.64,.5,.38,.28,.2,.14,.1,.07]
}

// White noise is the raw material of most of it. One strip serves everything.
let strip
function noiseStrip(c){
  if(strip)return strip
  strip=c.createBuffer(1,rate*4,rate)
  const data=strip.getChannelData(0)
  let state=73621
  for(let i=0;i<data.length;i++){
    state=Math.imul(state,1664525)+1013904223>>>0
    data[i]=state/2147483648-1
  }
  return strip
}

function studio(seconds,seed,chips={}){
  const c=new OfflineAudioContext(1,Math.ceil(seconds*rate),rate)
  const bus=c.createGain(),strips=noiseStrip(c)
  let state=seed*2654435761>>>0
  const rnd=(from=0,to=1)=>{
    state=Math.imul(state,1664525)+1013904223>>>0
    return from+(to-from)*state/4294967296
  }
  // Evenly spread in pitch rather than in hertz.
  const pitch=(from,to)=>from*(to/from)**rnd()
  const volume=(at,level,attack,tau,hold=0)=>{
    const g=c.createGain()
    g.gain.setValueAtTime(0,0)
    g.gain.setValueAtTime(0,at)
    g.gain.linearRampToValueAtTime(level,at+attack)
    g.gain.setTargetAtTime(0,at+attack+hold,tau)
    return g
  }
  const run=(source,at,length)=>{source.start(at);source.stop(Math.min(seconds,at+length))}
  // A band of noise that sweeps while it fades.
  function air(at,length,level,{type='bandpass',from,to=from,q=.8,attack=.0015,hold=0,into=bus}){
    if(at>=seconds)return
    const n=c.createBufferSource(),f=c.createBiquadFilter(),g=volume(at,level,attack,Math.max(.002,(length-attack-hold)/5),hold)
    n.buffer=strips;n.loop=true
    f.type=type;f.Q.value=q
    f.frequency.setValueAtTime(from,at)
    if(to!==from)f.frequency.exponentialRampToValueAtTime(to,at+length)
    n.connect(f);f.connect(g);g.connect(into)
    n.start(at,rnd(0,3.5));n.stop(Math.min(seconds,at+length*1.3+.02))
  }
  function tone(at,hz,level,tau,{to=hz,bend=.05,type='sine',attack=.0012,hold=0,into=bus}={}){
    if(at>=seconds)return
    const o=c.createOscillator(),g=volume(at,level,attack,tau,hold)
    o.type=type
    o.frequency.setValueAtTime(hz,at)
    if(to!==hz)o.frequency.exponentialRampToValueAtTime(to,at+bend)
    o.connect(g);g.connect(into)
    run(o,at,attack+hold+tau*7)
  }
  function strike(at,hz,level,kind,ring=1){
    for(const [ratio,gain,tau] of bodies[kind]){
      const f=hz*ratio*rnd(.985,1.015)
      if(f<rate*.45)tone(at,f,level*gain*rnd(.7,1)*.5,tau*ring)
    }
  }
  // Drop a chip of wood, stone or steel. Speed changes its size.
  function drop(kind,at,level,speed=1,into=bus){
    if(at>=seconds)return
    const n=c.createBufferSource(),g=c.createGain(),list=chips[kind]
    n.buffer=list[Math.floor(rnd()*list.length)]
    n.playbackRate.value=speed*rnd(.96,1.04)
    g.gain.value=level
    n.connect(g);g.connect(into);n.start(at)
  }
  // The bulk of a falling house is buried under the rest of it.
  let buried
  function under(){
    if(!buried){
      buried=c.createBiquadFilter()
      buried.type='lowpass';buried.frequency.value=1800;buried.Q.value=.3
      const lift=c.createGain()
      lift.gain.value=1.7
      buried.connect(lift);lift.connect(bus)
    }
    return buried
  }
  // Loose material on the move: thousands of grains, each a tick of noise.
  // weight(t) from 0 to 1 says how much of it is falling at that moment.
  function rubble(at,length,level,weight,{from=240,to=3400,grains=520,into=bus,size=.007}={}){
    const b=c.createBuffer(1,Math.ceil(length*rate),rate),data=b.getChannelData(0)
    for(let i=0;i<grains;i++){
      const t=rnd(0,length),loud=weight(t/length)*rnd()**2.6
      if(loud<.004)continue
      const hz=pitch(from,to),tau=size*(from/hz)**.35*rnd(.5,1.9),k=1-Math.exp(-6.2832*hz/rate)
      const begin=Math.floor(t*rate),count=Math.min(data.length-begin,Math.floor(tau*6*rate)),fall=Math.exp(-1/(tau*rate))
      let slow=0,slower=0,env=loud*Math.sqrt(hz/from)
      for(let j=0;j<count;j++){
        slow+=k*(rnd(-1,1)-slow)
        slower+=k*.45*(slow-slower)
        data[begin+j]+=(slow-slower)*env*Math.min(1,j/6)
        env*=fall
      }
    }
    const n=c.createBufferSource(),g=c.createGain()
    n.buffer=b;g.gain.value=level;n.connect(g);g.connect(into);n.start(at)
  }
  // Weight without pitch. The low end is noise, the way earth sounds, with
  // enough above 200 Hz to come through a phone speaker.
  function boom(at,hz,level,tau){
    tone(at,hz*2.6,level*.8,tau*.5,{to:hz,bend:.05,attack:.002})
    air(at,tau*5,level*1.5,{type:'lowpass',from:hz*9,to:hz*2.4,q:.6,attack:.003})
    air(at,tau*2.6,level*.8,{from:hz*13,to:hz*5,q:.5,attack:.002})
  }
  function reeds(at,hz,length,level,{kind='horn',players=3,bright=1,attack=.05,release=.09}){
    const real=new Float32Array(brass[kind].length+1),imag=Float32Array.from([0,...brass[kind]])
    const wave=c.createPeriodicWave(real,imag)
    const open=c.createBiquadFilter(),g=c.createGain()
    open.type='lowpass';open.Q.value=.9
    // A brass bell opens up as the player leans into the note.
    open.frequency.setValueAtTime(hz*1.6,at)
    open.frequency.linearRampToValueAtTime(hz*6.5*bright,at+attack*1.7)
    open.frequency.setTargetAtTime(hz*4.2*bright,at+attack*1.7,.25)
    g.gain.setValueAtTime(0,0);g.gain.setValueAtTime(0,at)
    g.gain.linearRampToValueAtTime(level,at+attack)
    g.gain.setTargetAtTime(level*.8,at+attack,.12)
    g.gain.setTargetAtTime(0,at+length,release)
    for(let i=0;i<players;i++){
      const o=c.createOscillator(),sway=c.createOscillator(),depth=c.createGain()
      o.setPeriodicWave(wave)
      o.frequency.setValueAtTime(hz*.965,at)
      o.frequency.exponentialRampToValueAtTime(hz,at+attack*.9)
      o.detune.value=(i-(players-1)/2)*7+rnd(-2,2)
      sway.frequency.value=rnd(4.6,5.6)
      depth.gain.setValueAtTime(0,at);depth.gain.linearRampToValueAtTime(6,at+Math.max(.3,length*.6))
      sway.connect(depth);depth.connect(o.detune)
      const share=c.createGain();share.gain.value=1/players
      o.connect(share);share.connect(open)
      run(o,at,length+release*7);run(sway,at,length+release*7)
    }
    open.connect(g);g.connect(bus)
    air(at,.09,level*.12,{from:hz*5,q:.8,attack:.02})
  }
  function pluck(at,hz,level,tau=.34){
    for(let n=1;n<=8&&hz*n<rate*.45;n++)
      tone(at,hz*n*(1+.0004*n*n),level*Math.sin(n*.9)/n,tau/(1+.55*(n-1)),{attack:.002})
    air(at,.012,level*.5,{from:hz*4,q:.7})
  }
  // Finish the room, the drive and the render. A short outdoor space keeps
  // the parts of one event together. It is far smaller than a hall.
  // Presence lifts the middle of a heavy sound, the part of it that the
  // small speaker of a phone can still move.
  async function print({wet=.16,tail=.32,dull=4200,drive=0,low=34,presence=0}={}){
    let last=bus
    if(drive){
      const push=c.createGain(),shape=c.createWaveShaper()
      push.gain.value=drive/3
      shape.curve=Float32Array.from({length:1025},(_,i)=>Math.tanh(3*(i/512-1))/Math.tanh(3))
      bus.connect(push);push.connect(shape);last=shape
    }
    const cut=c.createBiquadFilter()
    cut.type='highpass';cut.frequency.value=low
    last.connect(cut)
    let end=cut
    if(presence){
      end=c.createBiquadFilter()
      end.type='peaking';end.frequency.value=950;end.Q.value=.55;end.gain.value=presence
      cut.connect(end)
    }
    end.connect(c.destination)
    if(wet){
      const size=Math.ceil(tail*rate),echo=c.createBuffer(1,size,rate),data=echo.getChannelData(0)
      let energy=0
      for(let i=0;i<size;i++){
        const t=i/rate
        data[i]=i<rate*.006?0:rnd(-1,1)*Math.exp(-6.2*t/tail)
        energy+=data[i]**2
      }
      const room=c.createConvolver(),soft=c.createBiquadFilter(),amount=c.createGain()
      room.normalize=false;room.buffer=echo
      soft.type='lowpass';soft.frequency.value=dull
      amount.gain.value=wet/Math.sqrt(energy)
      end.connect(soft);soft.connect(room);room.connect(amount);amount.connect(c.destination)
    }
    return c.startRendering()
  }
  return {c,bus,rnd,pitch,air,tone,strike,drop,under,rubble,boom,reeds,pluck,volume,run,strips,print}
}

// Chips of raw material. Everything that breaks, lands or gets hit is built
// from a handful of these at different sizes, so a falling keep is a few
// hundred light nodes instead of thousands.
const modes={
  // [lowest partial, spread of ratios, fade of the lowest, how much faster the high ones fade]
  wood:[235,[1,1.47,2.09,2.56,3.24,4.12,5.05,6.3,7.9,9.7],.036,.95],
  stone:[610,[1,1.33,1.86,2.41,3.1,3.94,5.1,6.7],.0125,.62],
  steel:[1050,[1,1.51,1.53,2.24,2.27,2.98,3.94,4.02,5.33,6.7,8.2],.15,.62]
}
const chipSizes={wood:5,stone:5,snap:4,steel:4}
async function chip(kind,n){
  const s=studio(kind==='steel'?.7:.3,7001+n*131+kind.length*977)
  if(kind==='snap'){
    // Fibres let go one after another in a few hundredths of a second.
    const count=6+n
    for(let i=0;i<count;i++){
      const at=.001+.07*(i/count)**1.4+s.rnd(0,.004),level=s.rnd(.35,1)*(i<2?1:.8)
      s.air(at,.007,level,{from:s.pitch(2400,6800),q:.6,attack:.0004})
      s.air(at,.024,level*.9,{from:s.pitch(700,1900),q:3.5,attack:.0005})
    }
    s.air(0,.05,.5,{from:900,to:420,q:.7})
    return s.print({wet:.1,tail:.12})
  }
  const [low,ratios,fade,damping]=modes[kind],hz=low*[1,1.17,.87,1.31,.78][n]
  const hit=(at,level)=>{
    for(const ratio of ratios){
      const f=hz*ratio*s.rnd(.965,1.035)
      if(f<rate*.46)s.tone(at,f,level*.34*ratio**-.42*s.rnd(.35,1),fade/ratio**damping*s.rnd(.7,1.25),{attack:.0005})
    }
    const [top,length,loud]=kind==='wood'?[2300,.03,1]:kind==='stone'?[3900,.018,1.1]:[6200,.012,.8]
    s.air(at,length,level*loud,{from:top,to:top*.4,q:.45,attack:.0004})
    if(kind!=='steel')s.air(at,length*2.4,level*.7,{from:hz*2.2,to:hz*1.2,q:.7,attack:.0006})
  }
  hit(.0005,1)
  // Nothing real touches only once.
  if(kind!=='steel')hit(s.rnd(.009,.019),s.rnd(.16,.4))
  return s.print({wet:0,low:kind==='wood'?90:140})
}
let chips
function material(){
  return chips??=(async()=>{
    const made={}
    for(const [kind,count] of Object.entries(chipSizes)){
      made[kind]=[]
      for(let n=0;n<count;n++){
        const buffer=await chip(kind,n),data=buffer.getChannelData(0)
        let peak=.001
        for(const v of data)peak=Math.max(peak,Math.abs(v))
        for(let i=0;i<data.length;i++)data[i]*=.8/peak
        made[kind].push(buffer)
      }
    }
    return made
  })()
}

// Early in the interval more often than late, the way rubble settles.
const settling=(s,from,to)=>from+(to-from)*s.rnd()**1.7

// Dry timber under more load than it can carry. It slips and sticks, a small
// crack at a time, and drops in pitch as it gives way.
function groan(s,at,hz,length,level){
  let t=at
  while(t<at+length){
    const u=(t-at)/length,k=hz*(1.25-.5*u)*s.rnd(.94,1.06)
    s.tone(t,k*2.1,level*.5*Math.sin(Math.PI*Math.min(.98,u+.1)),.012,{attack:.001})
    s.air(t,.014,level*Math.sin(Math.PI*Math.min(.98,u+.1)),{from:k*4.4,q:3,attack:.0008})
    t+=1/(hz*(.36-.2*u))*s.rnd(.8,1.25)
  }
}
function drum(s,at,level){
  s.tone(at,96,level,.16,{to:73.4,bend:.04,attack:.003})
  s.air(at,.09,level*1.5,{type:'lowpass',from:700,to:170})
}

const recipes={
  hammer(s,n){
    const size=[1.12,.98,1.26][n]
    s.drop('wood',0,1,size)
    s.drop('wood',.001,.75,size*.55)
    s.air(0,.05,.5,{type:'lowpass',from:900,to:240})
    // The nail answers the hammer, dulled by the board around it.
    s.air(.0005,.012,.5,{from:3300,q:1.1,attack:.0004})
    s.strike(.001,[2350,2600,2150][n],.05,'plate',.5)
    return s.print({wet:.18,tail:.26,dull:3400})
  },
  chop(s,n){
    const size=[.72,.82,.64][n]
    s.drop('wood',0,1.2,size)
    s.drop('wood',.004,.55,size*1.9)
    s.drop('snap',.002,[.3,.24,.36][n],[.7,.8,.62][n])
    s.air(0,.09,.7,{type:'lowpass',from:800,to:180})
    // Leaves shiver a moment after the blow.
    s.rubble(.05,.42,.24,t=>Math.sin(Math.PI*Math.min(1,t*1.4))**2*.7,{from:2400,to:7000,grains:110,size:.006})
    return s.print({wet:.24,tail:.36})
  },
  pick(s,n){
    // Iron bites into rock with a short, dull ring and throws off chips.
    s.drop('stone',0,1.1,[.5,.58,.44][n]);s.drop('stone',.003,.7,.95)
    s.strike(0,[1480,1640,1330][n],.34,'plate',.9)
    s.drop('steel',0,.2,[1,1.12,.9][n])
    s.air(0,.03,.7,{from:2100,to:900,q:.5,attack:.0005})
    for(let i=0;i<5;i++)s.drop('stone',s.rnd(.05,.36),s.rnd(.05,.2),s.pitch(.9,1.9))
    s.rubble(.02,.4,.4,t=>(1-t)**2.4,{from:700,to:3800,grains:70})
    return s.print({wet:.15,tail:.3,dull:4200})
  },
  harvest(s,n){
    const long=[.24,.28,.2][n]
    s.air(0,long+.09,.5,{from:1500,to:4600,q:.9,attack:long*.75})
    // Stalks part along the edge of the blade.
    s.rubble(0,.45,1,t=>Math.exp(-(((t*.45-long*.7)/.1)**2)),{from:1000,to:5200,grains:520,size:.011})
    s.air(long*.6,.16,.22,{from:900,to:480,q:.7,attack:.05})
    return s.print({wet:.08,tail:.2,dull:6000,low:180})
  },
  complete(s){
    s.drop('wood',0,.5,1.4);s.drop('wood',.13,.62,1.5)
    for(const [at,hz,level] of [[.27,587.33,.62],[.37,880,.58],[.47,1174.66,.66]])s.pluck(at,hz,level,.42)
    s.pluck(.47,293.66,.5,.5)
    s.strike(.47,1174.66,.3,'bell',.8)
    s.reeds(.45,440,.42,.13,{kind:'horn',players:2,bright:.8,attack:.07,release:.14})
    return s.print({wet:.24,tail:.7,dull:5000,low:90})
  },
  clash(s,n){
    const metal=(at,hz,level,ring=1)=>{
      s.air(at,.014,level*.95,{from:5400,q:.5})
      s.strike(at,hz,level*.55,'steel',ring)
      s.drop('steel',at,level*.8,hz/1050*1.2)
    }
    const shield=(at,size,level)=>{
      s.drop('wood',at,level,size)
      s.air(at,.06,level*.9,{from:1300,to:320,q:.5})
    }
    if(n===0)metal(0,1110,1,.95)
    if(n===1){shield(0,.82,1.2);metal(.004,1420,.4,.5)}
    if(n===2){
      // A blade turned aside by mail and padding.
      s.strike(0,540,.5,'plate',1.1)
      s.drop('steel',0,.4,.7)
      s.air(0,.05,.75,{from:2100,to:700,q:.6})
      s.rubble(0,.24,.8,t=>(1-t)**2,{from:2600,to:8000,grains:80,size:.005})
    }
    if(n===3){metal(0,1290,.8,.6);metal(.135,985,.95,.9)}
    if(n===4){
      s.air(0,.2,.4,{from:3100,to:7200,q:4,attack:.12})
      metal(.15,1490,.85,1.1)
    }
    if(n===5){shield(0,.66,1.3);s.drop('steel',.002,.24,.62);s.air(.06,.1,.12,{from:900,q:.5})}
    return s.print({wet:.12,tail:.3,dull:5600})
  },
  bow(s,n){
    const arrows=[1,2,1,3][n]
    for(let i=0;i<arrows;i++){
      const at=i*s.rnd(.036,.06),level=1-.2*i
      // The string stops dead with a dull slap.
      s.air(at,.058,1.05*level,{type:'lowpass',from:s.rnd(600,720),to:520,q:-3,attack:.0025})
      s.drop('wood',at+.003,.08*level,s.rnd(1.1,1.4))
      // Feathers beat the air as the shaft leaves the bow.
      s.air(at,.37,1.42*level,{from:s.rnd(2900,3400),to:3700,q:1.9,attack:.048})
      s.air(at+.02,.3,.3*level,{from:1500,to:900,q:1,attack:.06})
    }
    return s.print({wet:.05,tail:.3,dull:4600,low:100})
  },
  shot(s,n){
    // Black powder: a flat crack, the breath behind it, then the field answers.
    s.air(0,.03,1.6,{from:2600,to:900,q:.35,attack:.0004})
    s.air(0,.16,1.5,{type:'lowpass',from:2400,to:300,q:.5,attack:.0008})
    s.tone(0,[150,136,168][n],.8,.03,{to:58,bend:.05,attack:.001})
    s.air(.012,.42,.42,{from:1500,to:380,q:.4,attack:.01})
    for(const [at,level] of [[.085,.3],[.15,.2],[.23,.12]])s.air(at+s.rnd(0,.014),.16,level,{type:'lowpass',from:1300,to:320,attack:.006})
    s.rubble(.02,.5,.14,t=>(1-t)**2,{from:1800,to:6000,grains:70,size:.005})
    return s.print({wet:.34,tail:.6,dull:3000,drive:1.8,low:45})
  },
  'arrow-land'(s,n){
    s.air(0,.075,.4,{from:3400,to:1500,q:1.4,attack:.05})
    const at=.062
    if(n===1){
      // Turf takes the point and gives nothing back.
      s.air(at,.07,1.3,{type:'lowpass',from:1100,to:180})
      s.rubble(at,.2,.7,t=>(1-t)**3,{from:400,to:2400,grains:60})
    }else{
      s.drop('wood',at,1.2,[.86,0,1.24][n]);s.drop('wood',at+.002,.7,[.5,0,.66][n])
      s.air(at,.05,.8,{type:'lowpass',from:1500,to:260,attack:.0008})
      s.air(at,.014,.4,{from:2600,q:.7,attack:.0005})
    }
    // The shaft keeps trembling.
    const g=s.volume(at+.004,.045,.004,.04),o=s.c.createOscillator(),shake=s.c.createOscillator(),depth=s.c.createGain()
    o.type='triangle';o.frequency.value=[142,118,166][n];shake.frequency.value=33;depth.gain.value=.55
    const wave=s.c.createGain();wave.gain.value=.45
    shake.connect(depth);depth.connect(wave.gain);o.connect(wave);wave.connect(g);g.connect(s.bus)
    s.run(o,at,.3);s.run(shake,at,.3)
    return s.print({wet:.12,tail:.24,dull:3600,low:80})
  },
  hooves(s,n){
    // A gallop is three quick beats and a breath. Two riders, never in step.
    // The clop is the hollow of the hoof: a narrow puff of noise, not a note.
    const stride=[.485,.46,.5][n],beats=[[0,.7],[.2,.85],[.36,1],[.5,.6]]
    for(let horse=0;horse<2;horse++)for(let k=0;k<2;k++)for(const [i,[beat,force]] of beats.entries()){
      const at=horse*.13+k*stride+beat*stride+s.rnd(0,.016),level=(horse?.5:1)*force*s.rnd(.8,1.1)
      if(at>.87)continue
      const hz=390*s.rnd(.88,1.12)*(i%2?1.2:1)
      s.air(at,.0612,1.7*level,{from:hz*2.1,q:2.1,attack:.0012})
      // The weight of the horse behind it.
      s.air(at,.113,.86*level,{type:'lowpass',from:420,q:-3,attack:.003})
    }
    // Bits and stirrups.
    for(let i=0;i<4;i++)s.drop('steel',s.rnd(.04,.8),s.rnd(.004,.014),s.pitch(1.6,2.4))
    return s.print({wet:.03,tail:.2,dull:2800,low:60})
  },
  boom(s,n){
    // The rope lets go, the arm swings and slams against its stop.
    const stop=[.2,.24,.17][n]
    s.drop('wood',0,.6,[.62,.55,.7][n]);s.drop('snap',.004,.1,.55)
    s.air(.02,stop+.16,.9,{from:200,to:760,q:1,attack:stop*.8})
    s.boom(stop,[60,54,68][n],.6,.07)
    s.drop('wood',stop,1.4,[.4,.36,.46][n]);s.drop('wood',stop+.012,.9,.64)
    s.air(stop,.09,.7,{type:'lowpass',from:1200,to:220})
    for(let i=0;i<7;i++)s.drop('wood',stop+s.rnd(.05,.42),s.rnd(.05,.24),s.pitch(.5,1.1))
    return s.print({wet:.2,tail:.4,drive:1.1,presence:5})
  },
  cannon(s,n){
    // The bombard. Most of it is air pushed out of the way.
    s.air(0,.04,1.6,{from:1900,to:500,q:.35,attack:.0006})
    s.air(0,.5,1.7,{type:'lowpass',from:1700,to:130,q:.5,attack:.0015,hold:.02})
    s.tone(0,[118,104,130][n],1.3,.11,{to:36,bend:.13,attack:.002})
    s.air(.01,1.1,.8,{type:'lowpass',from:420,to:90,q:.6,attack:.02,hold:.05})
    // The shout rolls off the hills, twice.
    for(const [at,level] of [[.21,.34],[.47,.2],[.8,.1]])s.air(at+s.rnd(0,.03),.5,level,{type:'lowpass',from:620,to:140,attack:.05})
    // The carriage jumps back and settles.
    s.drop('wood',.05,.5,.42);s.drop('wood',.3+s.rnd(0,.05),.3,.5)
    return s.print({wet:.42,tail:1.2,dull:1900,drive:2,low:32,presence:8})
  },
  'siege-land'(s,n){
    s.boom(0,[58,52,66][n],1.1,.14)
    s.air(0,.07,1.2,{from:1900,to:520,q:.4,attack:.0008})
    s.drop('stone',0,1.1,.3);s.drop('wood',.006,.9,.36);s.drop('snap',.014,.4,.6)
    s.air(.004,.6,.9,{type:'lowpass',from:900,to:160,attack:.006,hold:.03})
    s.rubble(.02,1.2,1,t=>Math.exp(-3.6*t),{grains:300,from:160,to:1500,size:.013})
    for(let i=0;i<24;i++){
      const at=settling(s,.05,1.05)
      s.drop(i%3?'stone':'wood',at,.8*Math.exp(-2.1*at)*s.rnd(.25,1),s.pitch(.3,1.1))
    }
    // Clods and grit rain back down.
    s.air(.1,1,.08,{from:2200,to:900,q:.4,attack:.2})
    return s.print({wet:.24,tail:.6,dull:3000,drive:1.4,presence:4})
  },
  ram(s,n){
    // An oak trunk shod with iron meets a gate that does not want to open.
    s.boom(0,[64,57][n],.8,.09)
    s.drop('wood',0,1.4,[.34,.3][n]);s.drop('wood',.006,1.1,.52);s.drop('wood',.02,.5,.8)
    s.strike(0,[310,270][n],.22,'plate',2.4)
    s.air(0,.12,.9,{type:'lowpass',from:1100,to:170})
    for(let i=0;i<9;i++)s.drop(i%4?'wood':'snap',s.rnd(.05,.55),s.rnd(.05,.26),s.pitch(.6,1.4))
    // The gate rattles on its hinges.
    for(let i=0;i<4;i++)s.drop('steel',.07+i*.075+s.rnd(0,.02),.07*.8**i,.55)
    return s.print({wet:.26,tail:.5,dull:3000,drive:1.2,presence:8})
  },
  crumble(s,n){
    s.drop('stone',0,1,.28);s.drop('stone',.03,.9,.4);s.drop('stone',.07,.7,.24)
    s.air(0,1.4,1.2,{type:'lowpass',from:520,to:150,attack:.04,hold:.12})
    s.rubble(0,1.6,1.1,t=>Math.min(1,t*7)*Math.exp(-2.5*t),{grains:420,from:130,to:1000,size:.018})
    for(let i=0;i<58;i++){
      const at=settling(s,.02,1.3)
      s.drop('stone',at,1.05*Math.exp(-1.35*at)*s.rnd(.2,1),s.pitch(.2,.8),i%4?s.under():s.bus)
    }
    s.air(.06,1.4,.06,{from:2000,to:900,q:.4,attack:.2})
    return s.print({wet:.3,tail:.6,dull:2400,drive:1.5})
  },
  collapse(s,n){
    const fall=[.4,.34][n]
    // Beams complain, then one lets go and takes the rest along.
    for(const [at,hz,length] of [[0,210,.16],[.13,168,.2]])groan(s,at,hz*[1,1.12][n],length,.3)
    s.drop('snap',0,.4,.5);s.drop('wood',.002,.9,.62);s.drop('snap',s.rnd(.12,.16),.36,.42);s.drop('snap',s.rnd(.24,.3),.5,.48)
    s.boom(fall,[70,78][n],.7,.12)
    s.air(fall-.05,1.1,1.25,{type:'lowpass',from:850,to:170,attack:.03,hold:.1})
    s.rubble(fall-.08,1.6,.9,t=>Math.min(1,t*7)*Math.exp(-3.1*t),{grains:360,from:140,to:1100,size:.017})
    for(let i=0;i<66;i++){
      const at=fall-.06+settling(s,0,1.2)
      s.drop(i%16===15?'snap':i%5===4?'stone':'wood',at,1.2*Math.exp(-1.6*Math.max(0,at-fall))*s.rnd(.2,1),s.pitch(.28,1),i%4?s.under():s.bus)
    }
    s.air(fall,1.4,.08,{from:1500,to:600,q:.4,attack:.2})
    return s.print({wet:.26,tail:.6,dull:3000,drive:1.3,presence:4})
  },
  'collapse-large'(s,n){
    for(const [at,hz,length] of [[0,150,.3],[.22,118,.34]])groan(s,at,hz*[1,.9][n],length,.34)
    s.drop('wood',0,.7,.46);s.drop('snap',.01,.3,.42);s.drop('stone',.09,1,.26);s.drop('snap',.2,.4,.42);s.drop('wood',.34,.8,.4)
    s.air(0,3.1,1.5,{type:'lowpass',from:480,to:120,attack:.5,hold:.9})
    const falls=n?[.5,.86,1.5]:[.56,1.02,1.42]
    falls.forEach((at,i)=>{
      s.boom(at,[48,55,44][i],.95-.12*i,.2)
      s.drop('wood',at,1.4,.26);s.drop('stone',at+.012,1.4,.2)
      s.air(at,.5,.7,{type:'lowpass',from:900,to:150,attack:.006})
    })
    s.rubble(.2,3.2,1.1,t=>Math.min(1,t*4.5)*Math.exp(-2.6*Math.max(0,t-.2)),{grains:900,from:110,to:900,size:.024})
    for(let i=0;i<96;i++){
      const at=.28+settling(s,0,2.4),level=1.25*Math.exp(-.95*Math.max(0,at-.6))*s.rnd(.2,1)
      s.drop(i%20===0?'snap':i%5<3?'stone':'wood',at,level,s.pitch(.17,.72),i%5?s.under():s.bus)
    }
    // A last timber gives up long after the dust has started to clear.
    s.drop('wood',2.55+n*.2,.42,.5);s.drop('stone',2.66+n*.2,.3,.44)
    s.air(.4,3,.09,{from:1600,to:600,q:.4,attack:.5})
    return s.print({wet:.38,tail:1.1,dull:2400,drive:1.4,presence:5})
  },
  'tree-fall'(s,n){
    // Fibres tear, the crown comes over with a rush and the trunk lands.
    const land=.93
    groan(s,.02,[122,108][n],.5,.2)
    for(const [i,at] of [0,.12,.21,.33,.41,.47,.52].entries())s.drop('snap',at+s.rnd(0,.02),s.rnd(.3,.62)*(i%3?1:1.3),s.pitch(.38,.8))
    s.drop('wood',.34,.5,.4)
    s.air(.3,.75,1,{from:600,to:2300,q:.5,attack:.55})
    s.rubble(.25,.95,.8,t=>t**1.5,{from:1300,to:5200,grains:420,size:.01})
    s.boom(land,[62,55][n],1,.11)
    s.drop('wood',land,1.4,.28);s.drop('wood',land+.02,.9,.44);s.drop('snap',land+.01,.5,.5)
    s.rubble(land,.85,.9,t=>Math.exp(-4*t),{from:800,to:4600,grains:320,size:.01})
    for(let i=0;i<14;i++)s.drop(i%3?'snap':'wood',land+settling(s,.01,.6),s.rnd(.08,.4),s.pitch(.5,1.2))
    return s.print({wet:.24,tail:.5,dull:3400,low:45})
  },
  async company(s,n,voices){
    // The captain first, then everybody within earshot of him. They borrow
    // the voices of the game, from deep to boyish, over a rough open yell.
    const calls=[17,16,29,35,23,22,28,34],throats=await yells()
    const shout=(k,at,speed,level,into=s.bus)=>{
      const line=voices[calls[k%8]],v=s.c.createBufferSource(),g=s.c.createGain()
      if(!line)return
      v.buffer=line.buffer;v.playbackRate.value=speed;g.gain.value=level
      v.connect(g);g.connect(into);v.start(at,line.offset,line.length)
    }
    const far=s.c.createBiquadFilter()
    far.type='lowpass';far.frequency.value=2600;far.connect(s.bus)
    shout([0,2,6][n],0,[.96,1.08,.9][n],1.3)
    for(let i=0;i<44;i++)shout(i+n*3,.12+.62*s.rnd()**1.3,s.pitch(.82,1.42),s.rnd(.16,.6),i%3?far:s.bus)
    for(let i=0;i<16;i++){
      const v=s.c.createBufferSource(),g=s.c.createGain()
      v.buffer=throats[(i+n)%8];v.playbackRate.value=s.pitch(.8,1.25);g.gain.value=s.rnd(.04,.13)
      v.connect(g);g.connect(far);v.start(.15+.6*s.rnd())
    }
    for(let i=0;i<8;i++)s.drop(i%2?'steel':'wood',s.rnd(.1,1.5),s.rnd(.02,.07),s.pitch(.8,1.4))
    return s.print({wet:.36,tail:.9,dull:3000,drive:1.4,low:120,presence:5})
  },
  raid(s){
    // Two rising calls. Anyone in the fields knows to run for the walls.
    for(const [at,hz,length] of [[0,146.83,.42],[.46,220,1.5]]){
      s.reeds(at,hz,length,.9,{players:3,bright:1.5,attack:.055,release:.13})
      s.reeds(at+.018,hz*2,length*.97,.34,{players:2,bright:1,attack:.07,release:.12})
    }
    s.reeds(.48,146.83,1.42,.42,{players:2,bright:1.1,attack:.08,release:.15})
    return s.print({wet:.4,tail:1.5,dull:3400,drive:1.15,low:80})
  },
  age(s){
    const lead=[[0,440,.1],[.15,440,.1],[.3,440,.1],[.45,587.33,.34],[.86,440,.1],[1.01,587.33,.1],[1.16,659.26,.1]]
    for(const [at,hz,length] of lead){
      s.reeds(at,hz,length,.6,{kind:'trumpet',players:4,bright:1.25,attack:.028,release:.05})
      s.reeds(at,hz/2,length,.62,{players:3,bright:1.7,attack:.03,release:.06})
    }
    for(const [hz,level,kind] of [[739.99,.34,'trumpet'],[587.33,.42,'trumpet'],[440,.5,'horn'],[293.66,.62,'horn'],[146.83,.5,'horn']])
      s.reeds(1.31,hz,1.25,level,{kind,players:4,bright:1.5,attack:.04,release:.2})
    for(const [at,level] of [[0,.18],[.45,.28],[1.16,.18],[1.31,.4]])drum(s,at,level)
    s.air(1.31,1.5,.07,{type:'highpass',from:4600,attack:.003})
    return s.print({wet:.3,tail:1.5,dull:4600,drive:1.05,low:70})
  },
  victory(s){
    // The whole company of trumpets, in the key of the fanfare for a new age.
    const melody=[[0,440,.2],[.26,440,.08],[.4,587.33,.4],[.88,739.99,.22],[1.16,659.26,.12],[1.32,587.33,.12],[1.48,659.26,.42]]
    for(const [at,hz,length] of melody){
      s.reeds(at,hz,length,.62,{kind:'trumpet',players:4,bright:1.35,attack:.028,release:.06})
      s.reeds(at,hz*.75,length,.3,{kind:'trumpet',players:3,bright:1.1,attack:.03,release:.06})
      s.reeds(at,hz/2,length,.5,{players:3,bright:1.6,attack:.03,release:.07})
    }
    for(const [hz,level,kind] of [[1174.66,.18,'trumpet'],[880,.34,'trumpet'],[739.99,.4,'trumpet'],[587.33,.46,'horn'],[440,.46,'horn'],[293.66,.6,'horn'],[146.83,.55,'horn']])
      s.reeds(2.02,hz,1.9,level,{kind,players:4,bright:1.5,attack:.045,release:.3})
    for(const [at,level] of [[0,.4],[.4,.3],[.88,.3],[1.48,.4],[1.75,.14],[1.84,.18],[1.93,.24],[2.02,.6],[2.6,.2],[2.9,.24],[3.2,.3]])drum(s,at,level)
    s.air(2.02,2.2,.09,{type:'highpass',from:4400,attack:.003})
    return s.print({wet:.34,tail:1.7,dull:4600,drive:1.1,low:62})
  },
  defeat(s){
    // Low horns settle a step at a time while a bell counts the losses.
    const chords=[[0,[146.83,174.61,220,293.66],.92],[1,[130.81,174.61,220,261.63],.92],[2,[116.54,146.83,174.61,233.08],2]]
    for(const [at,notes,length] of chords)for(const [i,hz] of notes.entries())
      s.reeds(at,hz,length,[.6,.42,.38,.44][i],{players:4,bright:.8,attack:.12,release:.28})
    for(const at of [0,2])s.strike(at,220,.5,'bell',3)
    for(const [at,level] of [[0,.34],[1,.26],[2,.42],[3,.16]])drum(s,at,level)
    return s.print({wet:.42,tail:1.9,dull:2600,low:62,presence:5})
  },
  birds(s,n){
    // Songbirds sing in quick curves, never in held notes.
    function chirp(at,length,from,to,level,{mid,shake=0,speed=30}={}){
      const o=s.c.createOscillator(),g=s.c.createGain(),f=o.frequency
      f.setValueAtTime(from,at)
      if(mid)f.exponentialRampToValueAtTime(mid,at+length*.4)
      f.exponentialRampToValueAtTime(to,at+length)
      g.gain.setValueAtTime(0,0);g.gain.setValueAtTime(0,at)
      g.gain.linearRampToValueAtTime(level,at+length*.25)
      g.gain.exponentialRampToValueAtTime(level*.03,at+length)
      g.gain.linearRampToValueAtTime(0,at+length+.004)
      if(shake){
        const l=s.c.createOscillator(),d=s.c.createGain()
        l.frequency.value=speed;d.gain.value=shake
        l.connect(d);d.connect(f);s.run(l,at,length)
      }
      o.connect(g);g.connect(s.bus);s.run(o,at,length+.01)
      s.tone(at,from*2,level*.07,length*.2,{to:to*2,bend:length,attack:length*.3})
    }
    if(n===0)for(const [i,at] of [0,.11,.2,.33,.42,.52,.66].entries())chirp(at,.05,6100-i%3*500,3300,.8-.05*i,{mid:4300+i%2*500})
    if(n===1)for(const [i,at] of [0,.09,.27,.36,.62,.7,.78].entries()){
      chirp(at,.045,3300,5600-i%2*900,.7);chirp(at+.045,.03,5400,3900,.4)
    }
    if(n===2)for(let i=0;i<13;i++)chirp(i*.068,.056,i%2?3150:4250,i%2?3650:3700,.35+.4*Math.sin(Math.PI*(i+1)/14))
    if(n===3)for(const [i,[at,long,from,mid,to]] of [[0,.09,2900,4200,3300],[.12,.06,4600,3900,3000],[.24,.12,2700,3300,4900],[.42,.05,5200,4400,3600],[.49,.05,5000,4300,3500],[.56,.05,4800,4200,3400],[.7,.16,3100,4500,2600]].entries())
      chirp(at,long,from,to,.75-.04*i,{mid,shake:i===6?160:60,speed:46})
    // A dove, somewhere behind the mill.
    if(n===4)for(const [at,long,hz] of [[0,.16,455],[.24,.42,560],[.8,.26,470],[1.12,.26,465]]){
      chirp(at,long,hz*.93,hz*.95,.7,{mid:hz,shake:16,speed:24})
      s.air(at,long,.1,{from:hz,q:7,attack:long*.3})
    }
    return s.print({wet:.5,tail:.9,dull:6200,low:300})
  }
}

// Slow random movement, one new target per step, as a list of [time, 0 to 1].
function wander(s,seconds,step){
  const path=[[0,s.rnd()]]
  for(let t=step;t<seconds;t+=step*s.rnd(.6,1.4))path.push([t,s.rnd()])
  return path
}
function follow(param,path,[low,high]){
  for(const [t,v] of path)t?param.linearRampToValueAtTime(low+(high-low)*v,t):param.setValueAtTime(low+(high-low)*v,0)
}
function bed(s,{type='bandpass',hz,q=.7,level,seconds,step=1,range=[.6,1],drift,path}){
  const n=s.c.createBufferSource(),f=s.c.createBiquadFilter(),g=s.c.createGain(),trim=s.c.createGain()
  n.buffer=s.strips;n.loop=true;f.type=type;f.frequency.value=hz;f.Q.value=q;trim.gain.value=level
  follow(g.gain,path||wander(s,seconds,step),range)
  if(drift)follow(f.frequency,path||wander(s,seconds,step*1.3),drift)
  n.connect(f);f.connect(g);g.connect(trim);trim.connect(s.bus);n.start(0,s.rnd(0,3.5))
}
// Many tiny events are cheaper as samples than as a graph of nodes.
function sprinkle(s,seconds,draw){
  const b=s.c.createBuffer(1,Math.ceil(seconds*rate),rate),data=b.getChannelData(0)
  draw(data)
  const n=s.c.createBufferSource()
  n.buffer=b
  return n
}

// A yell on an open vowel. Half of it is breath, so it never quite sings.
const vowels=[[730,1090,2440],[570,840,2410],[660,1720,2410],[780,1250,2600]]
function yell(n){
  const seconds=1.5,s=studio(seconds,8803+n*57),{c}=s,length=[1.25,.7,1.05,.5,1.35,.85,1.15,.6][n]
  const hz=[176,224,262,196,247,158,294,204][n],g=c.createGain()
  g.gain.setValueAtTime(0,0);g.gain.linearRampToValueAtTime(.9,.06)
  g.gain.setValueAtTime(.9,length*.5);g.gain.linearRampToValueAtTime(0,length)
  const breath=c.createGain(),air=c.createBufferSource()
  air.buffer=s.strips;air.loop=true;breath.gain.value=1.1;air.connect(breath);s.run(air,0,length)
  // The folds of the throat: a saw with its top taken off and a pitch that
  // never holds still.
  const throat=c.createBiquadFilter(),sources=[breath,throat]
  throat.type='lowpass';throat.frequency.value=1500
  const o=c.createOscillator()
  o.type='sawtooth'
  for(let t=0;t<length;t+=.03){
    const u=t/length,f=hz*(.8+.42*Math.sin(Math.PI*Math.min(1,u*1.25+.1)))*s.rnd(.965,1.035)
    t?o.frequency.linearRampToValueAtTime(f,t):o.frequency.setValueAtTime(f,0)
  }
  o.connect(throat);s.run(o,0,length)
  for(const [k,f] of vowels[n%4].entries()){
    const b=c.createBiquadFilter(),w=c.createGain()
    b.type='bandpass';b.frequency.value=f;b.Q.value=[5,6,7][k];w.gain.value=[1,.8,.5][k]
    for(const source of sources)source.connect(b)
    b.connect(w);w.connect(g)
  }
  g.connect(s.bus)
  return s.print({wet:.2,tail:.4,low:120})
}

let throats
const yells=()=>throats??=Promise.all(Array.from({length:8},(_,n)=>yell(n)))

const scenery={
  wind(s,seconds){
    // One gust moves everything: it gets louder and higher together.
    const gust=wander(s,seconds,1.5),second=wander(s,seconds,1.9)
    bed(s,{type:'lowpass',hz:140,q:.4,level:1.5,seconds,range:[.35,1],path:gust})
    bed(s,{hz:300,q:3.2,level:.9,seconds,range:[.12,1],drift:[240,430],path:gust})
    bed(s,{hz:480,q:9,level:.8,seconds,range:[0,1],drift:[360,640],path:gust})
    bed(s,{hz:760,q:14,level:.42,seconds,range:[0,1],drift:[540,900],path:second})
    // Grass and leaves, only in the strongest ones.
    bed(s,{hz:2600,q:.8,level:.016,seconds,range:[-.3,1],path:second})
    return s.print({wet:0,low:70})
  },
  water(s,seconds){
    const drops=sprinkle(s,seconds,data=>{
      for(let i=0;i<seconds*34;i++){
        const start=Math.floor(s.rnd()*data.length),hz=s.pitch(330,1250),tau=s.rnd(.008,.026)
        const level=s.rnd()**3*.5,rise=s.rnd(1,5),size=Math.min(data.length-start,Math.floor(tau*6*rate))
        let phase=0
        for(let k=0;k<size;k++){
          const t=k/rate
          phase+=6.2832*hz*(1+rise*t)/rate
          data[start+k]+=level*Math.sin(phase)*Math.exp(-t/tau)*Math.min(1,k/30)
        }
      }
    })
    drops.connect(s.bus);drops.start()
    bed(s,{hz:620,q:.6,level:.8,seconds,step:.55,range:[.45,1],drift:[480,860]})
    bed(s,{hz:1500,q:.8,level:.5,seconds,step:.4,range:[.4,1],drift:[1150,2000]})
    bed(s,{hz:3600,q:.6,level:.16,seconds,step:.35,range:[.4,1]})
    bed(s,{type:'lowpass',hz:240,level:.3,seconds,step:.9,range:[.3,1]})
    return s.print({wet:.12,tail:.3,low:110})
  },
  fire(s,seconds){
    const crackle=sprinkle(s,seconds,data=>{
      // Sparks come in little flurries with quiet between them.
      for(let i=0,at=0;i<seconds*11;i++){
        at+=-Math.log(1-s.rnd()*.98)*(i%6?.045:.32)
        const start=Math.floor(at%seconds*rate),level=s.rnd()**2*1.5+.05
        const hz=s.pitch(1300,4600),tau=s.rnd(.0007,.003),size=Math.min(data.length-start,Math.floor(tau*7*rate))
        for(let k=0;k<size;k++){
          const t=k/rate
          data[start+k]+=level*Math.exp(-t/tau)*(.5*Math.sin(6.2832*hz*t)+.8*s.rnd(-1,1))
        }
      }
    })
    crackle.connect(s.bus);crackle.start()
    // Now and then a log splits.
    for(let i=0;i<seconds*1.3;i++)s.drop('snap',s.rnd(0,seconds-.2),s.rnd(.2,.8),s.pitch(.8,1.7))
    const flicker=wander(s,seconds,.16)
    bed(s,{type:'lowpass',hz:150,level:2.4,seconds,range:[.35,1],path:flicker})
    bed(s,{hz:330,q:.7,level:.75,seconds,range:[.3,1],path:flicker})
    bed(s,{hz:1100,q:.4,level:.07,seconds,step:.5,range:[.6,1]})
    return s.print({wet:.08,tail:.25,low:50})
  },
  async crowd(s,seconds,voices){
    const {c}=s,throats=await yells()
    const shout=(buffer,speed,level,offset,length)=>{
      const n=c.createBufferSource(),g=c.createGain()
      n.buffer=buffer;n.playbackRate.value=speed;g.gain.value=level
      n.connect(g);g.connect(s.bus);n.start(s.rnd(0,seconds-.5),offset,length)
    }
    // Hundreds of men too far away to make out a word.
    for(let i=0;i<140;i++)shout(throats[i%8],s.pitch(.72,1.4),s.rnd()**2.4*.8+.04,0,1.5)
    // The clan's own voices, shuffled in pitch and depth.
    for(let i=0;i<24&&voices.length;i++){
      const line=voices[Math.floor(s.rnd()*voices.length)]
      shout(line.buffer,s.pitch(1,1.6),s.rnd()**2.4*.5+.04,line.offset||0,Math.min(1.2,line.length))
    }
    // Steel, shields and hooves, a field away.
    const far=c.createBiquadFilter()
    far.type='lowpass';far.frequency.value=3400;far.connect(s.bus)
    for(let i=0;i<70;i++)s.drop(i%3?'steel':'wood',s.rnd(0,seconds-.3),s.rnd(.04,.2),s.pitch(.7,1.5),far)
    return s.print({wet:1.1,tail:.9,dull:3200,low:330})
  }
}

// Lay the end of the render over its beginning. The loop then has no edge.
function closeLoop(buffer,seconds,overlap){
  const from=buffer.getChannelData(0),size=Math.round(seconds*rate),fade=Math.round(overlap*rate)
  const out=new AudioBuffer({length:size,sampleRate:rate,numberOfChannels:1}),data=out.getChannelData(0)
  data.set(from.subarray(0,size))
  for(let i=0;i<fade;i++){
    const u=Math.PI/2*i/fade
    data[i]=from[i]*Math.sin(u)+from[size+i]*Math.cos(u)
  }
  return out
}

// voices: [{buffer,offset,length}], only used by the crowd.
export async function renderFoley(name,take=0,voices=[]){
  const chips=await material()
  if(Object.hasOwn(cues,name)){
    const [,seconds]=cues[name],seed=101+17*Object.keys(cues).indexOf(name)+977*take
    const buffer=await recipes[name](studio(seconds,seed,chips),take,voices)
    // Close every tail softly, whatever is still ringing at the end.
    const data=buffer.getChannelData(0),fade=Math.min(data.length,Math.round(rate*.06))
    for(let i=1;i<=fade;i++)data[data.length-i]*=(i-1)/fade
    return buffer
  }
  const [seconds,overlap]=loops[name],whole=seconds+overlap
  return closeLoop(await scenery[name](studio(whole,4099+Object.keys(loops).indexOf(name)*31,chips),whole,voices),seconds,overlap)
}
