// Build the sounds the browser downloads. The town and battlefield cues in
// scripts/audio/foley.js are drawn with Web Audio in headless Chromium, then
// packed into one MP3 with the score and the voices beside it.
//   node scripts/web-audio.mjs            every file
//   node scripts/web-audio.mjs cues       only the cues and their index
//   node scripts/web-audio.mjs cues out   also write each cue to out/ as WAV
// Needs FFmpeg with libmp3lame, and Playwright with Chromium for the cues.
import {createRequire} from 'node:module'
import {createServer} from 'node:http'
import {execFileSync} from 'node:child_process'
import {mkdirSync,readFileSync,writeFileSync,statSync} from 'node:fs'
import {join,resolve} from 'node:path'
import {fileURLToPath} from 'node:url'

const root=fileURLToPath(new URL('../',import.meta.url))
const [part='all',folder]=process.argv.slice(2)
const audio=name=>join(root,'public/audio',name)

// An MP3 decoder may add a few hundredths of a second of silence in front,
// and browsers disagree about removing it. Each file starts with a short
// blip. The game finds it and measures everything else from there.
const mark=.05,lead=.2
function blip(out,rate){
  const length=Math.round(rate*.002),at=Math.round(rate*mark)
  for(let i=-length;i<=length;i++)
    out[at+i]=.8*Math.cos(Math.PI/2*i/length)**2*Math.cos(2*Math.PI*2600*i/rate)
}
// Loops also need a little of their own end in front and their own start
// behind, so the seam never touches the edge of the encoding.
const wrap=.25
function encode(samples,rate,name,quality){
  execFileSync('ffmpeg',['-v','error','-y','-f','f32le','-ar',String(rate),'-ac','1','-i','-',
    '-map_metadata','-1','-fflags','+bitexact','-flags:a','+bitexact','-id3v2_version','0',
    '-c:a','libmp3lame','-compression_level','0','-q:a',String(quality),audio(name)],
    {input:Buffer.from(samples.buffer,samples.byteOffset,samples.byteLength),maxBuffer:1<<28})
  console.log(name.padEnd(12)+(statSync(audio(name)).size/1000).toFixed(0).padStart(6)+' kB  '+(samples.length/rate).toFixed(1)+' s')
}

function wav(samples,rate){
  const head=Buffer.alloc(44),bytes=samples.length*4
  head.write('RIFF');head.writeUInt32LE(36+bytes,4);head.write('WAVEfmt ',8);head.writeUInt32LE(16,16)
  head.writeUInt16LE(3,20);head.writeUInt16LE(1,22);head.writeUInt32LE(rate,24);head.writeUInt32LE(rate*4,28)
  head.writeUInt16LE(4,32);head.writeUInt16LE(32,34);head.write('data',36);head.writeUInt32LE(bytes,40)
  return Buffer.concat([head,Buffer.from(samples.buffer,samples.byteOffset,bytes)])
}

// The score and the voices stay the way scripts/audio/*.py wrote them. The
// Windows game embeds those PCM files, and they are the fallback in a browser.
function music(){
  const rate=22050
  for(const [name,loop] of [['peace',true],['battle',true],['voices',false]]){
    const raw=readFileSync(audio(name+'.pcm')),pcm=new Int16Array(raw.buffer,raw.byteOffset,raw.length/2)
    const edge=loop?Math.round(wrap*rate):0,start=Math.round(lead*rate)
    const out=new Float32Array(start+edge*2+pcm.length+Math.round(.1*rate))
    blip(out,rate)
    for(let i=-edge;i<pcm.length+edge;i++)out[start+edge+i]=pcm[(i+pcm.length)%pcm.length]/32768
    encode(out,rate,name+'.mp3',loop?3:4)
  }
}

async function cues(){
  const {chromium}=createRequire(process.env.PLAYWRIGHT||import.meta.url)('playwright')
  const server=createServer((q,r)=>{
    const page=q.url==='/',file=q.url==='/foley.js'?'scripts/audio/foley.js':q.url==='/voices.pcm'?'public/audio/voices.pcm':null
    if(!page&&!file){r.writeHead(404);r.end();return}
    r.writeHead(200,{'content-type':page?'text/html':file.endsWith('.js')?'text/javascript':'application/octet-stream'})
    r.end(page?'<!doctype html>':readFileSync(join(root,file)))
  }).listen(0,'127.0.0.1')
  await new Promise(ok=>server.on('listening',ok))
  const browser=await chromium.launch()
  try{
    const page=await browser.newPage()
    page.on('pageerror',e=>{throw e})
    await page.goto('http://127.0.0.1:'+server.address().port)
    const list=await page.evaluate(async()=>{
      const {cues,loops,rate}=await import('/foley.js')
      return {rate,cues:Object.entries(cues).map(([name,[takes]])=>[name,takes]),loops:Object.keys(loops)}
    })
    const draw=(name,take)=>page.evaluate(async([name,take])=>{
      const {renderFoley}=await import('/foley.js')
      if(!window.voices){
        const pcm=new Int16Array(await (await fetch('/voices.pcm')).arrayBuffer())
        const buffer=new AudioBuffer({length:pcm.length,sampleRate:22050,numberOfChannels:1}),data=buffer.getChannelData(0)
        for(let i=0;i<pcm.length;i++)data[i]=pcm[i]/32768
        window.voices=Array.from({length:48},(_,i)=>({buffer,offset:i,length:1}))
      }
      const data=(await renderFoley(name,take,window.voices)).getChannelData(0),bytes=new Uint8Array(data.buffer,data.byteOffset,data.byteLength)
      let text=''
      for(let i=0;i<bytes.length;i+=32768)text+=String.fromCharCode(...bytes.subarray(i,i+32768))
      return btoa(text)
    },[name,take]).then(text=>{const b=Buffer.from(text,'base64');return new Float32Array(b.buffer.slice(b.byteOffset,b.byteOffset+b.length))})
    const {rate}=list,index={cues:{},loops:{}},pieces=[]
    let at=lead
    const place=(samples,before,after)=>{
      pieces.push([Math.round((at+before)*rate),samples])
      const start=at+before
      at=Math.ceil((start+samples.length/rate+after)*200)/200
      return start
    }
    if(folder)mkdirSync(resolve(folder),{recursive:true})
    const save=(name,samples)=>{if(folder)writeFileSync(join(resolve(folder),name+'.wav'),wav(samples,rate))}
    const round=x=>+x.toFixed(4)
    for(const [name,takes] of list.cues){
      index.cues[name]=[]
      for(let take=0;take<takes;take++){
        const samples=level(await draw(name,take),rate)
        save(name+'-'+take,samples)
        index.cues[name].push([round(place(samples,0,.06)),round(samples.length/rate)])
      }
    }
    for(const name of list.loops){
      const samples=level(await draw(name,0),rate),edge=Math.round(wrap*rate)
      save(name+'-0',samples)
      const whole=new Float32Array(samples.length+2*edge)
      for(let i=0;i<whole.length;i++)whole[i]=samples[(i-edge+samples.length)%samples.length]
      index.loops[name]=[round(place(whole,0,.06)+wrap),round(samples.length/rate)]
    }
    const out=new Float32Array(Math.round((at+.1)*rate))
    blip(out,rate)
    for(const [start,samples] of pieces)out.set(samples,start)
    encode(out,rate,'foley.mp3',process.env.QUALITY||4)
    const line=([name,v])=>"  "+(/^\w+$/.test(name)?name:"'"+name+"'")+':'+JSON.stringify(v)
    writeFileSync(join(root,'public/game/sound-bank.js'),
      '// Generated by scripts/web-audio.mjs. Where each sound sits in public/audio/foley.mp3.\n'+
      'export const mark='+mark+',lead='+lead+',wrap='+wrap+',rate='+rate+'\n'+
      '// Name: one [start, length] in seconds for each take.\n'+
      'export const cues={\n'+Object.entries(index.cues).map(line).join(',\n')+'\n}\n'+
      'export const loops={\n'+Object.entries(index.loops).map(line).join(',\n')+'\n}\n')
  }finally{await browser.close();server.close()}
}

// Every cue leaves here equally loud to the ear, measured the way broadcasters
// do (ITU-R BS.1770, loudest 0.4 seconds), with room above its peak. How loud
// each one plays in the game is decided in one table, in soundscape.js.
function level(samples,rate){
  const shelf=biquad('shelf',1681.97,.7072,rate),cut=biquad('cut',38.135,.5003,rate)
  const heard=cut(shelf(samples)),size=Math.min(heard.length,Math.round(.4*rate))
  let sum=0,best=0,peak=0
  for(let i=0;i<heard.length;i++){
    sum+=heard[i]**2-(i>=size?heard[i-size]**2:0)
    if(i>=size-1)best=Math.max(best,sum)
    peak=Math.max(peak,Math.abs(samples[i]))
  }
  // Short cues are spread over the full 0.4 seconds, as the ear does.
  const loudness=-.691+10*Math.log10(best/(.4*rate)+1e-12)
  const gain=Math.min(10**((-19-loudness)/20),.8/peak)
  return samples.map(v=>v*gain)
}
function biquad(kind,hz,q,rate){
  const w=2*Math.PI*hz/rate,c=Math.cos(w),a=Math.sin(w)/(2*q)
  let b
  if(kind==='cut')b=[(1+c)/2,-(1+c),(1+c)/2,1+a,-2*c,1-a]
  else{
    const g=10**(3.99984/40),s=2*Math.sqrt(g)*a
    b=[g*((g+1)+(g-1)*c+s),-2*g*((g-1)+(g+1)*c),g*((g+1)+(g-1)*c-s),(g+1)-(g-1)*c+s,2*((g-1)-(g+1)*c),(g+1)-(g-1)*c-s]
  }
  const [b0,b1,b2,a0,a1,a2]=b
  return x=>{
    const y=new Float64Array(x.length)
    let x1=0,x2=0,y1=0,y2=0
    for(let i=0;i<x.length;i++){
      const v=(b0*x[i]+b1*x1+b2*x2-a1*y1-a2*y2)/a0
      x2=x1;x1=x[i];y2=y1;y1=v;y[i]=v
    }
    return y
  }
}

if(part!=='cues')music()
if(part!=='music')await cues()
