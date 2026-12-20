import { test } from 'node:test'
import assert from 'node:assert/strict'
import { execFileSync } from 'node:child_process'
import { mkdtempSync, rmSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { inflateRawSync, crc32 } from 'node:zlib'
import { Script } from 'node:vm'
import { privateAddress, roomAddress } from '../offline/address.mjs'

test('desktop accepts private LAN addresses and game links, never arbitrary navigation', () => {
  for (const ip of ['10.1.1.4', '172.16.0.15', '172.31.255.4', '192.168.0.64', '100.127.64.8']) {
    const link='http://'+ip+':8080/?room=H2JT56'
    assert.ok(privateAddress(ip))
    assert.equal(roomAddress(ip,'h2jt56'),link)
    assert.equal(roomAddress('http://'+ip+':8080/',' H2JT56 '),link)
    assert.equal(roomAddress(link,''),link)
    assert.throws(()=>roomAddress(link,'ABCDEF'),/do not match/)
  }
  for (const address of ['172.32.0.1', '100.128.0.1','192.168.2.256','010.0.0.1','127.0.0.1','host',
    '192.168.1.1:3000','10.1.2.3@elsewhere','192.168.0.1/a','10.1.1.1/?room=ABCDEF#abc']){
    assert.throws(()=>roomAddress(address,'ABCDEF'),/private IPv4/)
  }
  assert.throws(()=>roomAddress('10.0.1.5',''),/six-character/)
})

// The packer emits ZIP32 entries with known sizes in the local headers.
function unpack(bytes) {
  const files = new Map()
  let i=0
  while(bytes.readUInt32LE(i)===0x04034b50) {
    const size=bytes.readUInt32LE(i+18), len=bytes.readUInt16LE(i+26)
    const name=bytes.subarray(i+30,i+30+len).toString()
    const start=i+30+len+bytes.readUInt16LE(i+28)
    const file=inflateRawSync(bytes.subarray(start,start+size))
    assert.equal(crc32(file),bytes.readUInt32LE(i+14),name)
    assert.ok(name.startsWith('Age-of-Mook/') && !name.includes('..'))
    files.set(name.slice('Age-of-Mook/'.length),file)
    i=start+size
  }
  assert.equal(bytes.readUInt32LE(i),0x02014b50)
  assert.equal(bytes.readUInt16LE(bytes.length-12),files.size)
  return files
}

// Check the files that the player receives. A loose source file in the ZIP
// is only useful if the LAN entry point can load it and the offline game
// already includes it without an extra network or file request.
function verifyDevMode(files, html, script) {
  const lan=files.get('public/index.html').toString()
  const style=html.match(/<style>([\s\S]*?)<\/style>/)?.[1] || ''
  for (const name of ['dev.css','sparring.css']) {
    const css=files.get('public/game/'+name)?.toString().trim()
    assert.ok(css, 'LAN package lacks '+name)
    assert.ok(lan.includes('href="/game/'+name+'"'), 'Missing LAN stylesheet link for '+name)
    // The offline stylesheet embeds the Drillfield scene in the duel.
    const embedded=css.replaceAll('/valley.webp','data:image/webp;base64,'+files.get('public/valley.webp').toString('base64'))
    assert.ok(style.includes(embedded), 'Offline skirmish lacks '+name)
  }
  const reached=new Set(['public/index.html'])
  for (const file of reached) {
    const code=files.get(file)?.toString()
    assert.ok(code, 'Missing LAN dependency '+file)
    for (const [,path] of code.matchAll(/(?:from\s*|import\s*\(?\s*)['"](?:\.\/|\/game\/)([\w.-]+\.js)['"]/g)) {
      reached.add('public/game/'+path)
    }
  }
  for (const name of ['lab','dev','sparring','balance','tuning','duel']) {
    assert.ok(reached.has('public/game/'+name+'.js'), 'LAN entry cannot reach '+name)
  }
  for (const marker of ['dev-title','Test matchup','spar-results','aom.dev.presets.','antiSiege','leftMax','rightMax']) {
    assert.ok(script.includes(marker), 'Offline editor lacks '+marker)
  }
  assert.ok(files.get('README.txt').toString().includes('HOW TO USE DEV MODE'))
}

test('desktop ZIP bundles offline code, Dev Mode, both platform launchers and a complete LAN host', t=>{
  const temp=mkdtempSync(join(tmpdir(),'mook-desktop-'))
  t.after(()=>rmSync(temp,{recursive:true,force:true}))
  const out=join(temp,'Age-of-Mook.zip')
  execFileSync(process.execPath,[fileURLToPath(new URL('../scripts/bundle-lan.mjs', import.meta.url)),out])
  const files=unpack(readFileSync(out))
  for(const ext of ['cmd','command']){
    assert.match(files.get('Play-Age-of-Mook.'+ext).toString(),/Age-of-Mook\.html/)
    assert.match(files.get('Host-Age-of-Mook.'+ext).toString(),/server\.mjs --open/)
  }
  for(const name of ['README.txt','server.mjs','relay.mjs','address.mjs','public/index.html','public/game/main.js','public/game/colors.js']){
    assert.ok(files.get(name)?.length,name)
  }
  // The packaged relay lives one directory above its location in the source.
  assert.match(files.get('relay.mjs').toString(),/from ['"]\.\/public\/game\/colors\.js['"]/)
  const html=files.get('Age-of-Mook.html').toString()
  for (const page of [html,files.get('public/index.html').toString()]) {
    assert.ok(page.includes('<title>Age of Mook</title>'))
    assert.match(page, /<meta name="description" content="[^"]*Age of Mook/)
  }
  assert.ok(files.get('public/game/main.js').toString().includes('aria-label="Age of Mook"'))
  assert.ok(files.get('README.txt').toString().includes('https://age-of-mook.dampgrass5.chatgpt.site'))
  assert.ok(!/<(?:img|link|script)\b[^>]*(?:src|href)="(?!data:)/.test(html))
  assert.ok(!html.includes('type="module"'))
  for(const file of ['muster.webp','realms.webp','clans.webp','valley.webp','tony.webp','davis.webp','quake.webp','relic.webp','favicon.svg','fonts/Cinzel.woff2','game/macros.css']){
    assert.ok(html.includes(files.get('public/'+file).toString('base64')),file)
  }
  const script=html.match(/<script>([\s\S]*?)<\/script>/)?.[1]
  assert.ok(script?.includes('https://age-of-mook.dampgrass5.chatgpt.site/'))
  assert.ok(script.includes('Join LAN'))
  assert.ok(!script.includes('import('))
  verifyDevMode(files,html,script)
  // Smoke-test startup and the routing buttons with inert DOM stand-ins.
  // The VM has no connection, browser, canvas or network implementation.
  const elements = new Map()
  const element=selector=>{
    if (!elements.has(selector)) elements.set(selector,{
      querySelector:child=>element(selector+' '+child), querySelectorAll:()=>[], classList:{toggle(){}}, setAttribute(){}, focus(){}, showModal(){}, close(){},
      parentElement:{classList:{toggle(){}}}, value:'', dataset:{}, innerHTML:'', style:{}
    })
    return elements.get(selector)
  }
  let capture
  const document={
    querySelector:s=>['#view-units canvas','#nickname','#team'].includes(s) ? null : element(s),
    addEventListener(type,listener,option){if(type==='click'&&option===true)capture=listener}
  }
  const location={href:'file:///Age-of-Mook.html', hash:'', assign(url){this.href=url}}
  new Script(script).runInNewContext({document,location,URL,URLSearchParams,requestAnimationFrame(){},window:{}})
  assert.ok(element('#app').innerHTML.includes('aria-label="Age of Mook"'))
  assert.ok(element('#app').innerHTML.includes('Choose your clan'))
  assert.ok(element('#setup-controls').innerHTML.includes('Start battle'))
  const palette=element('#army-picker').innerHTML
  assert.ok(palette.includes('Army color'))
  assert.equal([...palette.matchAll(/class="army-swatch"/g)].length,7)
  assert.match(palette,/data-color="#a3e635"[^>]+aria-pressed="true"/)
  assert.match(palette,/data-color="auto"[^>]+aria-pressed="true"/)
  assert.ok(element('#app').innerHTML.includes('Dev Mode'), 'Dev Mode missing from skirmish setup')
  assert.equal(element('#dev-mode').hidden,false)
  assert.equal(typeof element('#dev-mode').onclick,'function')
  capture({target:{closest:id=>id==='#multi'},stopImmediatePropagation(){}})
  assert.ok(element('#dialog').innerHTML.includes('Host LAN'))
  element('#open-online').onclick()
  assert.equal(location.href,'https://age-of-mook.dampgrass5.chatgpt.site/#multiplayer')
  element('#web-code').value='h33p4y'
  element('#web-connect').onsubmit({preventDefault(){}})
  assert.equal(location.href,'https://age-of-mook.dampgrass5.chatgpt.site/?room=H33P4Y')
  element('#lan-join').onclick()
  element('#lan-address').value='10.1.1.4'
  element('#lan-code').value='h33p4y'
  element('#lan-connect').onsubmit({preventDefault(){}})
  assert.equal(location.href,'http://10.1.1.4:8080/?room=H33P4Y')
})
