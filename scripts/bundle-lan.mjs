// Build the downloadable edition with Node 24. No platform-specific archive tools.
//   node scripts/bundle-lan.mjs [output.zip] [--windows-runtime path/to/node-v24.24.0-win-x64]
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'
import { dirname, resolve, posix } from 'node:path'
import { crc32, deflateRawSync } from 'node:zlib'
import ts from 'typescript'
import { buildSync } from 'esbuild'

const root = fileURLToPath(new URL('../', import.meta.url))
const out = process.argv[2] ? resolve(process.argv[2]) : resolve(root,'outputs/Age-of-Mook.zip')
if (!out.toLowerCase().endsWith('.zip')) throw new Error('Choose a .zip output file.')
const windows = process.argv[3] === '--windows-runtime'
if (process.argv[3] && (!windows || !process.argv[4])) throw new Error('Expected --windows-runtime and an extracted Node directory.')
const read = name => readFileSync(resolve(root,name))
const files = new Map()
// Keep personal source notes and development links in the private repository.
files.set('CLANS.md', Buffer.from(read('docs/CLANS.md').toString().split('## Keeping the characters consistent')[0]))
for (const name of ['README.txt','Play-Age-of-Mook.command','Play-Age-of-Mook.cmd','Host-Age-of-Mook.command','Host-Age-of-Mook.cmd','server.mjs','address.mjs']) {
  const bytes = read('offline/' + name)
  files.set(name, name.endsWith('.cmd') ? Buffer.from(bytes.toString().replace(/\r?\n/g,'\r\n')) : bytes)
}
const relay = ts.transpileModule(read('db/relay.ts').toString(), {
  compilerOptions:{module:ts.ModuleKind.ESNext,target:ts.ScriptTarget.ES2022},
  reportDiagnostics:true
})
if (relay.diagnostics?.length) throw new Error(relay.diagnostics.map(d=>d.messageText).join(' '))
// The relay moves from db/ to the archive root alongside public/.
files.set('relay.mjs', Buffer.from(relay.outputText.replaceAll('../public/game/','./public/game/')))

function assets(dir) {
  for (const item of readdirSync(resolve(root,dir),{withFileTypes:true}).sort((a,b)=>a.name.localeCompare(b.name,'en'))) {
    if (item.name.startsWith('.')) continue
    const path = posix.join(dir,item.name)
    // Only the hosted page asks for single-clan copies of realms.webp.
    if (path === 'public/realms') continue
    if (item.isDirectory()) assets(path)
    else if (item.isFile()) files.set(path,read(path))
    else throw new Error('Unexpected public asset: ' + path)
  }
}
assets('public')
files.set('public/index.html', read('offline/index.html'))
files.set('public/style.css', read('app/globals.css'))
for (const [path, bytes] of files) {
  if (!bytes.length) throw new Error('Empty file: ' + path)
  if (!path.startsWith('public/')) continue
  if (path.endsWith('.pcm')) continue
  const content=bytes.toString()
  let refs=[]
  if (path.endsWith('.html')) refs=content.matchAll(/(?:src|href)="([^"]+)"/g)
  if (path.endsWith('.css')) refs=content.matchAll(/url\(['"]?([^'")]+)/g)
  if (path.endsWith('.js')) refs=content.matchAll(/(?:from\s*|import\(\s*)['"](\.\.?\/[^'"]+)['"]/g)
  for (const [,ref] of refs) {
    const target=ref.startsWith('/') ? 'public'+ref : posix.join(posix.dirname(path),ref)
    if (!files.has(target)) throw new Error('Missing dependency in '+path+' -> '+target)
  }
}


// Single-file skirmish: file:// cannot import the LAN edition's ES modules.
// Inline the full game including lazy modules, images, fonts and help styles.
const mime = {pcm:'application/octet-stream', svg:'image/svg+xml', webp:'image/webp', ttf:'font/ttf', woff2:'font/woff2', css:'text/css'}
const embed = (path) => {
  const bytes = files.get('public'+path)
  const type = mime[path.split('.').pop()]
  if (!bytes || !type) throw new Error('Cannot embed '+path)
  return 'data:'+type+';base64,'+bytes.toString('base64')
}
const sheet = ['public/style.css','public/game/keymap.css','public/game/dev.css','public/game/sparring.css','public/game/communications.css','public/game/hall.css','public/game/council.css','public/game/field.css','public/game/production.css'].map(key=>files.get(key).toString())
  .concat(read('offline/desktop.css').toString()).join('\n')
  .replace(/url\(['"]?(\/[^'")]+)['"]?\)/g, (_,path)=>"url('"+embed(path)+"')")
const client = buildSync({
  entryPoints:[resolve(root,'offline/desktop.js')], write:false, bundle:true,
  define:{ AOM_WINDOWS: JSON.stringify(windows) },
  format:'iife', platform:'browser', target:'es2022', minify:true
}).outputFiles[0].text
  .replaceAll('/muster.webp',embed('/muster.webp'))
  .replaceAll('/realms.webp',embed('/realms.webp'))
  .replace(/\/goods\/[a-z-]+\.webp/g,path=>embed(path))
  .replaceAll('/wildlife.webp',embed('/wildlife.webp'))
  .replaceAll('/projectiles.webp',embed('/projectiles.webp'))
  .replaceAll('/quake.webp',embed('/quake.webp'))
  .replaceAll('/tony.webp',embed('/tony.webp'))
  .replaceAll('/davis.webp',embed('/davis.webp'))
  .replaceAll('/relic.webp',embed('/relic.webp'))
  .replaceAll('/audio/peace.pcm',embed('/audio/peace.pcm'))
  .replaceAll('/audio/battle.pcm',embed('/audio/battle.pcm'))
  .replaceAll('/audio/war.pcm',embed('/audio/war.pcm'))
  .replaceAll('/audio/voices.pcm',embed('/audio/voices.pcm'))
  .replaceAll('/favicon.svg',embed('/favicon.svg'))
  .replaceAll('/game/macros.css',embed('/game/macros.css'))
if (/<\/script/i.test(client) || /<\/style/i.test(sheet)) throw new Error('Unexpected closing tag in desktop bundle.')
const desktop = files.get('public/index.html').toString()
  .replace(/<link rel="(?:preload|modulepreload|stylesheet)"[^>]+>\s*/g, '')
  .replaceAll('/favicon.svg',embed('/favicon.svg'))
  .replace('</head>',()=>'<style>'+sheet+'</style>\n</head>')
  .replace(/<script type="module">[\s\S]*?<\/script>/,()=>'<script>'+client+'</script>')
if (/<(?:link|img|script)\b[^>]*(?:src|href)="\//.test(desktop)) throw new Error('Non-embedded desktop asset.')
files.set('Age-of-Mook.html',Buffer.from(desktop))

// The Windows pack contains a portable host. Keep its entire web root under
// Game so it can't serve the runtime, the launchers or the local database.
if (windows) {
  const runtime = resolve(process.argv[4])
  const executable = readFileSync(resolve(runtime,'node.exe'))
  // Official win-x64/node.exe in https://nodejs.org/dist/v24.24.0/SHASUMS256.txt
  if (createHash('sha256').update(executable).digest('hex') !==
      '48d1892809ac34d21aed7b21b3fbf6d6a4273b34a6637215e02f2d8fcefcb38e')
    throw new Error('Use the official Node v24.24.0 Windows x64 archive.')
  const license = readFileSync(resolve(runtime,'LICENSE'))
  if (!license.length) throw new Error('Missing Node license')
  const crlf = data => Buffer.from(data.toString().replace(/\r?\n/g,'\r\n'))
  const bundled = new Map(files)
  files.clear()
  files.set('START HERE.txt', crlf(read('offline/windows/START HERE.txt')))
  files.set('Host-Age-of-Mook.cmd', crlf(read('offline/windows/Host-Age-of-Mook.cmd')))
  for (const name of ['Play-Age-of-Mook.cmd','Age-of-Mook.html']) files.set(name, bundled.get(name))
  for (const [name,data] of bundled) {
    if (name.startsWith('public/') || name.endsWith('.mjs')) files.set('Game/'+name, data)
  }
  files.set('Game/node.exe', executable)
  files.set('Game/LICENSE.txt', license)
  files.set('Game/CLANS.txt', crlf(bundled.get('CLANS.md')))
  const guide = bundled.get('README.txt').toString()
    .replace(/START HERE[\s\S]*?\nMOOK DAVIS/, 'See START HERE.txt in the game folder for Windows setup.\n\nMOOK DAVIS')
    .replace(/ONLINE   \/[\s\S]*?\nYOUR FIRST BATTLE/, 'YOUR FIRST BATTLE')
    .replaceAll('CLANS.md','CLANS.txt')
  files.set('Game/Guide.txt', crlf(guide))
}

// ZIP32 using Node's DEFLATE and CRC32. Set the Unix mode explicitly so
// the Mac launcher remains executable even on a Windows build machine.
const body=[], directory=[]
let offset=0
const now=new Date()
const time=(now.getHours()<<11)|(now.getMinutes()<<5)|(now.getSeconds()>>1)
const date=((now.getFullYear()-1980)<<9)|((now.getMonth()+1)<<5)|now.getDate()
function u16(value) { const b=Buffer.alloc(2);b.writeUInt16LE(value);return b }
function u32(value) { const b=Buffer.alloc(4);b.writeUInt32LE(value);return b }
for(const [name,data] of files) {
  const file=Buffer.from('Age-of-Mook/'+name)
  const packed=deflateRawSync(data,{level:9})
  const common=Buffer.concat([u16(20),u16(0x800),u16(8),u16(time),u16(date),u32(crc32(data)),
    u32(packed.length),u32(data.length),u16(file.length),u16(0)])
  const header=Buffer.concat([u32(0x04034b50),common,file])
  body.push(header,packed)
  const mode=name.endsWith('.command')?0o100755:0o100644
  directory.push(Buffer.concat([u32(0x02014b50),u16(0x0314),common,
    u16(0),u16(0),u16(0),u32(mode*65536),u32(offset),file]))
  offset+=header.length+packed.length
}
const central=Buffer.concat(directory)
const end=Buffer.concat([u32(0x06054b50),u16(0),u16(0),u16(files.size),u16(files.size),
  u32(central.length),u32(offset),u16(0)])
const archive=Buffer.concat([...body,central,end])
mkdirSync(dirname(out),{recursive:true})
writeFileSync(out,archive)
console.log('Created '+out+' ('+files.size+' files, '+archive.length+' bytes)')
