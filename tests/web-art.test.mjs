import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createCanvas,loadImage,Path2D} from '@napi-rs/canvas'
import {realmFrames,REALM_ROW} from '../public/game/realm-frames.js'
import {resourceFrames} from '../public/game/resource-sheet.js'
import {preloads} from '../scripts/preloads.mjs'

const read=path=>readFileSync(new URL('../'+path,import.meta.url))
const settle=()=>new Promise(done=>setTimeout(done,0))
globalThis.document={createElement:()=>createCanvas(1,1)}
globalThis.Path2D=Path2D

test('the page preloads exactly the modules the menu imports',()=>{
  const html=read('offline/index.html').toString()
  assert.equal(html.match(/  <link rel="modulepreload"[^>]+>\n/g).join(''),preloads(),'Run node scripts/preloads.mjs')
  assert.ok(!html.includes('/game/battle.js"'))
})

test('single-clan sheets match their row of the shared sheet',async()=>{
  const whole=await loadImage(read('public/realms.webp'))
  for(const [i,clan] of Object.keys(realmFrames).entries()){
    const row=await loadImage(read('public/realms/'+clan+'.webp'))
    assert.deepEqual([row.width,row.height],[whole.width,REALM_ROW])
    const [x,y,w,h]=realmFrames[clan].castle
    const pixels=(image,top)=>{
      const c=createCanvas(w,h).getContext('2d')
      c.fillStyle='#6b8241';c.fillRect(0,0,w,h)
      c.drawImage(image,x,top,w,h,0,0,w,h)
      return c.getImageData(0,0,w,h).data
    }
    const a=pixels(whole,y),b=pixels(row,y-i*REALM_ROW)
    let error=0
    for(let k=0;k<a.length;k++)error+=(a[k]-b[k])**2
    assert.ok(Math.sqrt(error/a.length)<4,clan+' needs node scripts/web-art.mjs')
  }
})

test('a match downloads only the clans it shows and recovers from a missing sheet',async()=>{
  const asked=[]
  let missing=''
  globalThis.mookBrowser=true
  globalThis.Image=class {
    set src(url){
      asked.push(url)
      if(url.startsWith(missing||' '))queueMicrotask(()=>this.onerror())
      else loadImage(read('public'+url)).then(image=>{
        this.image=image;this.width=image.width;this.height=image.height;this.onload()
      })
    }
  }
  const {loadRealm,drawRealm}=await import('../public/game/realms.js')
  const {loadResources}=await import('../public/game/currency.js')
  await settle()
  const sheets=()=>asked.filter(url=>/realms|goods|quake/.test(url))
  assert.deepEqual(sheets(),[])
  const c=createCanvas(8,8).getContext('2d')
  // The first draw starts the download and reports that the art is not ready.
  assert.equal(drawRealm(c,{type:'keep',faction:'mooks',progress:1},'#a3e635',0),false)
  assert.equal(drawRealm(c,{type:'keep',faction:'mooks',progress:1},'#a3e635',0),false)
  await loadRealm('mooks');await loadResources('burd')
  assert.deepEqual(sheets(),['/realms/mooks.webp','/goods/burd-gold.webp'])
  missing='/realms/'
  await loadRealm('josh')
  assert.deepEqual(sheets().slice(2),['/realms/josh.webp','/realms.webp'])
  for(const url of Object.values(resourceFrames))assert.ok(read('public'+url).length)
})
