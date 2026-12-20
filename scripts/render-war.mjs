// Render a 48 kHz stereo WAV from a timed, already visibility-filtered list of
// gameplay events. node scripts/render-war.mjs events.json gameplay.wav
// {"duration":20,"battleStart":3,"events":[{"at":3.1,"key":"rider","pan":-0.5,"count":6}]}
// Time is in seconds, pan is -1 (left) to +1 (right). Event keys include
// spear, rider, hit, arrow, round, siege, stone and keys from clansound.js.
import {readFileSync, writeFileSync} from 'node:fs'
import {warDirector} from '../public/game/soundscape.js'
import {playClanSound} from '../public/game/clansound.js'

const [input,output]=process.argv.slice(2)
const {duration,battleStart=0,battleEnd=duration,events}=JSON.parse(readFileSync(input,'utf8'))
if(!Number.isFinite(duration)||duration<=0||duration>600)throw Error('Expected duration in seconds (up to 600)')
const read=name=>{
  const data=readFileSync(new URL('../public/audio/'+name+'.pcm',import.meta.url))
  return Float32Array.from(new Int16Array(data.buffer,data.byteOffset,data.length/2),v=>v/32768)
}
const peace=read('peace'),battle=read('battle'),war=read('war')
const rate=48000,size=Math.round(duration*rate),mix=new Float32Array(size*2)
const linear=(data,x)=>{const i=Math.floor(x);return data[i]+(data[(i+1)%data.length]-data[i])*(x-i)}
const bound=x=>Math.min(1,Math.max(0,x))
for(let i=0;i<size;i++){
  const t=i/rate,x=t*22050%peace.length
  const w=bound(Math.min((t-battleStart)/1.2,(battleEnd-t)/2.2))
  const mon=.35*(linear(peace,x)*Math.sqrt(1-w)+linear(battle,x)*Math.sqrt(w))
  mix[i*2]=mix[i*2+1]=mon
}
let clip
const ctx={destination:{},createWaveShaper:()=>({connect(){}}),
  createBuffer:(_,length,rate)=>{
    const data=new Float32Array(length)
    return {getChannelData:()=>data,data,rate}
  },
  createBufferSource:()=>({connect(){},start(){clip=this.buffer}})
}
function place(samples,hz,at,trim,pan,limit=false){
  const off=Math.round(at*rate),left=Math.cos((pan+1)*Math.PI/4),right=Math.sin((pan+1)*Math.PI/4)
  const length=Math.min(size-off,Math.floor(samples.length*rate/hz))
  for(let i=0;i<length;i++){
    const x=linear(samples,i*hz/rate)
    const sample=trim*(limit?.19*Math.tanh(x/.19):x)*bound((length-1-i)/400)
    mix[(off+i)*2]+=left*sample
    mix[(off+i)*2+1]+=right*sample
  }
}
const direct=warDirector(),next=new Map()
let takes=0
for(const {at,key,pan=0,count=1} of events.sort((a,b)=>a.at-b.at)){
  if(!(at>=0&&at<duration))continue
  const x=Math.max(-.8,Math.min(.8,pan))
  direct(at,key,x,count,(lane,start,len,trim,pos)=>{
    place(war.subarray(start*22050,(start+len)*22050),22050,at,trim*(lane==='company'?.8:1),pos)
    takes++
  })
  if(at<(next.get(key)??0))continue
  clip=null
  playClanSound(ctx,key)
  if(!clip)continue
  next.set(key,at+(key==='note'?.2:key==='tony'?2.4:.9))
  place(clip.data,clip.rate,at,1.28,x,true)
  takes++
}
const wav=Buffer.alloc(44+mix.length*2)
wav.write('RIFF');wav.writeUInt32LE(wav.length-8,4);wav.write('WAVEfmt ',8)
wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(2,22)
wav.writeUInt32LE(rate,24);wav.writeUInt32LE(4*rate,28);wav.writeUInt16LE(4,32)
wav.writeUInt16LE(16,34);wav.write('data',36);wav.writeUInt32LE(mix.length*2,40)
let peak=0
for(let i=0;i<mix.length;i++){
  const t=(i>>1)/rate
  const s=.89*Math.tanh(mix[i]*2.42)*bound(Math.min(t/.057,(duration-t)/.75))
  peak=Math.max(peak,Math.abs(s))
  wav.writeInt16LE(Math.round(32767*s),44+2*i)
}
writeFileSync(output,wav)
console.log('Rendered '+duration+' seconds, '+takes+' cues, peak '+(20*Math.log10(peak)).toFixed(1)+' dB')
